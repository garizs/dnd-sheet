import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { answer, installPage, isDialog, send, walk } from "../../tools/snapshot/dom";
import { originExchange } from "@garizs/dnd-core/spellOrigins";
import { catalog, type Catalog } from "../data/catalog";
import { sheetBook } from "../rules/sheetBook";
import { catalogFor } from "../data/personal";
import { blankCharacter, cloneHero, type Character } from "../rules/character";
import { derive } from "../rules/derive";
import { grantedChoices, matchesGrant, optionalFeature } from "../rules/featureOptions";
import { selectableSpell } from "../rules/spellselection";
import { assertSupplement, type HeroSupplement } from "../rules/supplement";
import type { Feature } from "../rules/types";
import { normalizeCharacter, parseCharacterImport } from "../state/saves";
import { LevelUp as HomeLevelUp } from "../ui/LevelUp";
import { checkSupplementScope, heroSupplement, needsBooks, ownBooks } from "./heroSupplement";

// The rows come from the local catalogue. Only ids are compared here: no text of a book belongs in this file.
const files = ["spells", "classes", "subclasses", "features", "races", "subraces", "traits", "feats", "backgrounds"] as const;

/** What the table ships: the rows of the SRD without a single reference to another book, as tools/build-data.mjs --srd-only writes them. */
function srdOnly(): Record<typeof files[number], unknown[]> {
  const srd = <T extends { source?: string }>(rows: Record<string, T>) => Object.values(rows).filter(row => row.source === "srd");
  const known = <T extends string | null>(ids: T[], rows: Record<string, { source?: string }>) => ids.filter(id => !id || rows[id]?.source === "srd");
  const levels = <T extends { features: string[] }>(rows: T[]) => rows.map(row => ({ ...row, features: known(row.features, catalog.features) }));
  return {
    spells: srd(catalog.spells).map(({ added = [], ...row }) => ({ ...row, classes: row.classes.filter(id => !added.includes(id)) })),
    classes: srd(catalog.classes).map(row => ({ ...row, subclasses: known(row.subclasses, catalog.subclasses), levels: levels(row.levels) })),
    subclasses: srd(catalog.subclasses).map(row => ({ ...row, spells: row.spells.filter(s => !s.feature || catalog.features[s.feature].source === "srd"),
      levels: levels(row.levels) })),
    features: srd(catalog.features).map(row => ({ ...row,
      ...(row.choice?.options && { choice: { ...row.choice, options: known(row.choice.options, catalog.features) } }),
      ...(row.invocations && { invocations: known(row.invocations, catalog.features) }) })),
    races: srd(catalog.races).map(row => ({ ...row, subraces: known(row.subraces, catalog.subraces) })),
    subraces: srd(catalog.subraces), traits: srd(catalog.traits), feats: srd(catalog.feats), backgrounds: srd(catalog.backgrounds),
  };
}

async function program() {
  const [data, personal, rules, options, spells, saves, books, growth, level, editor, changes, book] = await Promise.all([
    import("../data/catalog"), import("../data/personal"), import("../rules/derive"), import("../rules/featureOptions"),
    import("../rules/spellselection"), import("../state/saves"), import("./heroSupplement"),
    import("../rules/levelUp"), import("../ui/LevelUp"), import("../ui/Editor"), import("../ui/Editor.model"), import("../rules/sheetBook"),
  ]);
  return { ...data, ...personal, ...rules, ...options, ...spells, ...saves, ...books, ...growth, ...level, ...editor, ...changes, ...book };
}
const home = { catalog, catalogFor, sheetBook, derive, grantedChoices, matchesGrant, optionalFeature, selectableSpell, normalizeCharacter,
  checkSupplementScope, heroSupplement, needsBooks, ownBooks };
type Table = Awaited<ReturnType<typeof program>>;
type Program = Pick<Table, keyof typeof home>;
let table: Table;

beforeAll(async () => {
  const rows = srdOnly();
  for (const file of files) vi.doMock(`../data/gen/${file}.json`, () => ({ default: rows[file] }));
  vi.resetModules();
  table = await program();
});
afterAll(() => {
  for (const file of files) vi.doUnmock(`../data/gen/${file}.json`);
  vi.doUnmock("../data/acts");
  vi.resetModules();
});

type Class = [classId: string, subclassId: string | null, level: number];
function hero(classes: Class[], change: Partial<Character> = {}): Character {
  return { ...blankCharacter(), classes: classes.map(([classId, subclassId, level]) => ({ classId, subclassId, level, hpRolls: [] })), ...change };
}
const written = (c: Character, growth: boolean) => JSON.parse(JSON.stringify({ ...c, supplement: heroSupplement(c, { growth }) })) as Character;
/** Home, file, table: the table checks the file as it checks any other. */
const brought = (c: Character, growth = true) => table.normalizeCharacter(written(c, growth), true);
const grown = (c: Character, subclassId = c.classes[0].subclassId, level = 20): Character =>
  ({ ...c, classes: [{ ...c.classes[0], subclassId, level }, ...c.classes.slice(1)] });
const size = (s?: HeroSupplement) => new TextEncoder().encode(JSON.stringify(s)).length;
const spellsOf = (cat: Catalog, classId: string) => cat.spellList.filter(s => s.classes.includes(classId)).map(s => s.id);
const ofClass = (id: string) => catalog.classes[id].subclasses.filter(sub => catalog.subclasses[sub].source !== "ua").sort();

/** Everything the sheet can offer this hero, by id. */
function offers(program: Program, c: Character) {
  const cat = program.catalogFor(c), sheet = program.derive(c);
  const free = (id: string) => cat.features[id]?.source !== "ua" && cat.subclasses[id]?.source !== "ua";
  const optionsOf = (f: Feature) => [...f.choice?.options ?? [], ...f.invocations ?? []].filter(id => !!id && free(id));
  // An option not chosen yet has options and spells of its own.
  const features = new Set(sheet.features.map(row => row.feature));
  for (const f of features) for (const id of optionsOf(f)) features.add(cat.features[id!] ?? { ...f, id: "missing " + id, choice: null, invocations: null });
  const [entry] = c.classes, before: Character = { ...c, classes: [{ ...entry, level: entry.level - 1 }] };
  const exchange = originExchange(c, before, cat);
  return {
    subclasses: cat.classes[entry.classId].subclasses.filter(free).sort(),
    features: sheet.features.map(row => row.feature.id).sort(),
    granted: cat.subclasses[entry.subclassId!].spells.map(row => [row.level, row.feature, row.spell].join(" ")).sort(),
    optional: Object.values(cat.features).filter(f => program.optionalFeature(f) && f.class === entry.classId && free(f.id)).map(f => f.id).sort(),
    options: Object.fromEntries([...features].map(f => [f.id, optionsOf(f).sort()])),
    lists: sheet.casting.map(caster => cat.spellList.filter(s => program.selectableSpell(s, c, caster)).map(s => s.id).sort()),
    grants: [...features].sort((a, b) => a.id.localeCompare(b.id)).flatMap(f => program.grantedChoices(f)).map(g => cat.spellList.filter(s => program.matchesGrant(g, s, c)).map(s => s.id).sort()),
    swaps: exchange?.rows.map(row => exchange.options(row.key).map(s => s.id).sort()),
    feats: Object.keys(cat.feats).sort(),
    cards: [...[...features].map(f => f.id), ...Object.keys(cat.feats).map(id => "feat:" + id)].filter(key => program.sheetBook().of("skill", "skill:" + key.replace(/^feat:/,""))).sort(),
  };
}

describe("a hero on a table that knows only the SRD", () => {
  it("has nothing of its own there: otherwise this file proves nothing", () => {
    expect([...table.catalog.spellList, ...Object.values(table.catalog.features), ...Object.values(table.catalog.subclasses)]
      .some(row => row.source !== "srd")).toBe(false);
    expect(table.catalog.classes.artificer).toBeUndefined();
  });

  it.each(Object.keys(catalog.classes))("%s of level 1 brings every road to level 20", classId => {
    const c = brought(hero([[classId, null, 1]]));
    expect(c.supplement!.growth).toBe(1);
    for (const subclassId of ofClass(classId)) {
      const next = grown(c, subclassId), all = offers(home, { ...next, supplement: undefined });
      expect(offers(table, next), subclassId).toEqual(all);
      // The same subclass already chosen at home: it comes alone, the rest is as complete.
      const { subclasses: _, ...chosen } = offers(table, grown(brought(hero([[classId, subclassId, 3]]))));
      expect(chosen, subclassId).toEqual({ ...all, subclasses: undefined });
    }
  });

  it("fighter 2 without a subclass chooses any of them, the playtest ones excepted", () => {
    const c = brought(hero([["fighter", null, 2]])), cat = table.catalogFor(c);
    expect(cat.classes.fighter.subclasses.toSorted()).toEqual(ofClass("fighter"));
    for (const id of ofClass("fighter")) {
      const levels = catalog.subclasses[id].levels.flatMap(row => row.features);
      expect(levels.length && levels.filter(feature => !cat.features[feature]), id).toEqual([]);
    }
    const playtest = Object.values(catalog.subclasses).find(row => row.source === "ua")!;
    expect(brought(hero([[playtest.class, null, 2]])).supplement!.subclasses).not.toHaveProperty(playtest.id);
    const chosen = brought(hero([[playtest.class, playtest.id, 3]]));
    expect(table.derive(grown(chosen)).features.filter(row => row.feature.subclass === playtest.id).map(row => row.feature.id))
      .toEqual(playtest.levels.flatMap(row => row.features));
  });

  it("four classes fit in one file", () => {
    const c = hero([["fighter", null, 1], ["rogue", null, 1], ["wizard", null, 1], ["warlock", null, 1]]), books = heroSupplement(c, { growth: true })!;
    assertSupplement(books, c);
    expect(books.growth).toBe(1);
    expect(size(books)).toBeLessThan(1024 * 1024);
    expect(brought(c).supplement).toEqual(books);
  });

  it("too much for one file comes as before, and the table says so", () => {
    const c = hero(Object.keys(catalog.classes).map(id => [id, null, 1])), books = heroSupplement(c, { growth: true })!;
    expect(books).toEqual(heroSupplement(c));
    expect(books).not.toHaveProperty("growth");
    expect(table.needsBooks(brought(hero([["rogue", "swashbuckler", 5]]), false))).toBe(true);
  });

  it("rogue 5 with a subclass of another book has its later features with their cards", () => {
    const c = brought(hero([["rogue", "swashbuckler", 5]]));
    const later = catalog.subclasses.swashbuckler.levels.filter(row => row.level > 5);
    expect(later.map(row => row.level)).toEqual([9, 13, 17]);
    for (const id of later.flatMap(row => row.features)) {
      expect(c.supplement!.features[id]?.id).toBe(id);
      expect(c.supplement!.acts[id], id).toBeUndefined();
      if (later.some(row => row.level <= 12 && row.features.includes(id))) {
        expect(table.sheetBook().of("skill","skill:" + id)?.id).toBe(id);
      }
    }
    expect(Object.keys(c.supplement!.subclasses)).toEqual(["swashbuckler"]);
  });

  it("artificer 3 has the class and the whole list of spells, those of the SRD too", () => {
    const c = brought(hero([["artificer", "alchemist", 3]])), cat = table.catalogFor(c);
    expect(spellsOf(cat, "artificer").toSorted()).toEqual(spellsOf(catalog, "artificer").toSorted());
    expect(cat.classes.artificer.subclasses).toEqual(["alchemist"]);
    expect(table.derive(c).casting[0].classId).toBe("artificer");
  });

  it("the options of another book are on offer before the choice", () => {
    const paladin = brought(hero([["paladin", null, 1]])), sorcerer = brought(hero([["sorcerer", null, 3]]));
    expect(table.catalogFor(paladin).features["paladin-fighting-style"].choice!.options).toContain("fighting-style-blessed-warrior");
    const metamagic = table.derive(grown(sorcerer, "draconic", 10)).features.find(row => row.feature.id === "metamagic-2")!;
    expect(metamagic.feature.choice!.options).toContain("metamagic-transmuted-spell");
  });

  it("a feat of another book is taken at level 4", () => {
    const next = { ...grown(brought(hero([["fighter", "champion", 3]])), "champion", 4), asi: { "fighter:4": { kind: "feat" as const, featId: "sentinel" } } };
    expect(table.catalog.feats.sentinel).toBeUndefined();
    expect(table.derive(next).feats.map(row => row.id)).toEqual(["sentinel"]);
    // The file the table writes then carries it too.
    expect(table.heroSupplement(next)!.feats.sentinel.id).toBe("sentinel");
  });

  it("a race of another book brings the traits it opens later", () => {
    const c = brought(hero([["fighter", null, 1]], { raceId: "aasimar-mpmm" }));
    expect(Object.keys(c.supplement!.traits)).toEqual(expect.arrayContaining(["mpmm-celestial-revelation", ...catalog.traits["mpmm-celestial-revelation"].options!]));
  });

  it("writes the same data back, and home needs none of it", () => {
    for (const c of [hero([["druid", null, 1]]), hero([["bard", "swords", 6], ["warlock", null, 2]]), hero([["wizard", "evocation", 9]])]) {
      const there = brought(c);
      expect(table.heroSupplement(there, { growth: true })).toEqual(there.supplement);
      // At home the same file passes the same check.
      expect(normalizeCharacter(JSON.parse(JSON.stringify(there)), true).supplement).toEqual(there.supplement);
      expect(ownBooks(there.supplement!)).toBeUndefined();
      expect(table.ownBooks(there.supplement!)).toEqual(there.supplement);
    }
  });

  it("keeps the subclass chosen at the table and leaves the rest of them behind", () => {
    const next = grown(brought(hero([["fighter", null, 2]])), "samurai", 3), books = table.heroSupplement(next, { growth: true })!;
    expect(Object.keys(books.subclasses)).toEqual(["samurai"]);
    expect(() => table.normalizeCharacter(JSON.parse(JSON.stringify({ ...next, supplement: books })), true)).not.toThrow();
  });
});

describe("a file saved before the SRD of the sheet knew all of its choices", () => {
  const blank: HeroSupplement = { version: 1, pages: "print", spells: {}, classes: {}, subclasses: {}, features: {}, feats: {},
    races: {}, subraces: {}, traits: {}, backgrounds: {}, acts: {} };
  /** Such a file names the starting tools as rows of the PHB, and says of a druid that he has the land of the circle. */
  const earlier = (c: Character, growth: boolean, classId: string) => {
    const file = written(c, growth), s = file.supplement ??= structuredClone(blank);
    if (classId === "druid") s.circleChoice = true;
    else s.features[classId + "-starting-tools"] = { ...catalog.features[classId + "-starting-tools"], source: "phb" };
    return file;
  };
  const choices = { "bard-starting-tools#0": ["lute", "drum", "flute"], "bonus-proficiencies#0": ["arcana", "nature", "medicine"],
    "monk-starting-tools#0": ["flute"], "circle-of-the-land": ["circle-of-the-land-forest"] };
  const row = (program: Program, c: Character) => {
    const { features, owners, profs } = program.derive(c);
    return { features: features.map(f => f.feature.id), choices: owners.map(o => [o.id, o.effects.map(e => e.k)]), profs: [...profs].sort() };
  };

  it.each([["bard", "lore"], ["bard", "swords"], ["monk", "open-hand"], ["monk", "kensei"], ["druid", "land"], ["bard", null], ["monk", null], ["druid", null]] as const)(
    "%s %s opens at home and at the table with every choice", (classId, subclassId) => {
      const c = hero([[classId, subclassId, subclassId ? 5 : 1]], { choices }), bare = row(home, c);
      for (const growth of [true, false]) for (const program of [home, table]) {
        // Only a druid who may still choose the land was written down so, and only in a file of all his levels.
        if (classId === "druid" && !subclassId && !growth) continue;
        const text = JSON.stringify(earlier(c, growth, classId));
        // From a file, and from the memory of the device, where nobody checks what the hero uses.
        for (const check of [true, false]) {
          const opened = program.normalizeCharacter(JSON.parse(text), check);
          expect(opened.supplement?.features ?? {}).not.toHaveProperty(classId + "-starting-tools");
          expect(row(program, opened)).toEqual(bare);
          const again = JSON.parse(JSON.stringify({ ...opened, supplement: program.heroSupplement(opened, { growth }) }));
          expect(row(program, program.normalizeCharacter(again, true))).toEqual(bare);
        }
      }
    });

  it("the choices written in such a file count", () => {
    const bard = table.normalizeCharacter(earlier(hero([["bard", "lore", 3]], { choices }), false, "bard"), true);
    expect(row(table, bard).profs).toEqual(expect.arrayContaining(["lute", "drum", "flute", "skill-arcana", "skill-nature", "skill-medicine"]));
  });

  it("a hero of the SRD alone keeps no empty book data", () => {
    expect(home.normalizeCharacter(earlier(hero([["bard", "lore", 3]]), false, "bard"), true)).not.toHaveProperty("supplement");
  });

  it("does not take the name of such a row for another one, nor the land for a fighter", () => {
    const bard = earlier(hero([["bard", "lore", 3]]), false, "bard"), fighter = hero([["fighter", "champion", 3]]);
    bard.supplement!.features["bard-starting-tools"].en = "Any tool";
    for (const program of [home, table]) {
      expect(() => program.normalizeCharacter(structuredClone(bard), true)).toThrow("конфликтует");
      for (const growth of [true, false]) {
        expect(() => program.normalizeCharacter(earlier(fighter, growth, "druid"), true)).toThrow("не относятся к выбранному герою");
      }
      expect(() => program.normalizeCharacter({ ...hero([["bard", "lore", 3]]), supplement: blank }, true)).toThrow("не относятся к выбранному герою");
    }
  });
});

describe("a file with book data", () => {
  const change = (c: Character, edit: (s: any) => void, growth = true) => {
    const file = written(c, growth);
    edit(file.supplement);
    return () => table.normalizeCharacter(file, true);
  };
  const outside = "не относятся к выбранному герою";

  it("lets in nothing of another class", () => {
    const c = hero([["fighter", null, 2]]), foreign = catalog.features["assassin-assassinate"];
    expect(change(c, () => {})).not.toThrow();
    expect(change(c, s => { s.features[foreign.id] = foreign; })).toThrow(outside);
    expect(change(c, s => { s.subclasses.assassin = catalog.subclasses.assassin; })).toThrow(outside);
    expect(change(c, s => { s.classes.artificer = catalog.classes.artificer; })).toThrow(outside);
    expect(change(c, s => { (s.classSpells ??= []).push({ spell: "sunbeam", classId: "cleric" }); })).toThrow(outside);
    expect(change(c, s => { (s.granted ??= []).push({ subclass: "land", spell: "web", level: 3 }); })).toThrow(outside);
    // A single class does not justify the lists of the others.
    expect(change(hero([["barbarian", null, 2]]), s => { s.spells["chromatic-orb"] = catalog.spells["chromatic-orb"]; })).toThrow(outside);
  });

  it("links only an option of the same choice to a feature of the SRD", () => {
    const c = hero([["fighter", null, 2]]), style = "fighter-fighting-style-interception";
    expect(change(c, s => { s.links.push({ owner: "second-wind", id: style }); })).toThrow(outside);
    expect(change(c, s => { s.links.push({ owner: "paladin-fighting-style", id: style }); })).toThrow(outside);
    expect(change(c, s => { s.links.push({ owner: "fighter-fighting-style", id: "samurai-fighting-spirit" }); })).toThrow(outside);
  });

  it("without `growth` reads as before: the selected options are there, the others are not", () => {
    const c = brought(hero([["paladin", null, 2]], { choices: { "paladin-fighting-style": ["fighting-style-interception"] } }), false);
    expect(c.supplement).not.toHaveProperty("links");
    const { options } = table.catalogFor(c).features["paladin-fighting-style"].choice!;
    expect(options).toContain("fighting-style-interception");
    expect(options).not.toContain("fighting-style-blessed-warrior");
    expect(change(c, s => { s.features["fighting-style-blessed-warrior"] = catalog.features["fighting-style-blessed-warrior"]; }, false)).toThrow(outside);
    // The catalogue follows the choice, there is nothing else to follow.
    expect(table.catalogFor({ ...c, choices: {} }).features["paladin-fighting-style"].choice!.options).not.toContain("fighting-style-interception");
  });

  it("one catalogue serves every copy of the hero", () => {
    const c = brought(hero([["sorcerer", null, 3]])), copy = cloneHero(c);
    expect(copy).toEqual(c);
    expect(copy.supplement).toBe(c.supplement);
    expect([copy.classes, copy.choices, copy.hp].some((part, i) => part === [c.classes, c.choices, c.hp][i])).toBe(false);
    expect(table.catalogFor(copy)).toBe(table.catalogFor(c));
    expect(cloneHero(hero([["fighter", null, 1]]))).not.toHaveProperty("supplement");
  });

  it("says when the table cannot raise the hero", () => {
    const rogue = hero([["rogue", "swashbuckler", 5]]);
    expect(table.needsBooks(hero([["fighter", "champion", 5]]))).toBe(false);
    expect(table.needsBooks(brought(rogue, false))).toBe(true);
    expect(table.needsBooks(brought(rogue))).toBe(false);
    expect(needsBooks(rogue)).toBe(false);
    // The table does not promise what it does not have.
    expect(table.heroSupplement(brought(rogue, false), { growth: true })).not.toHaveProperty("growth");
    expect(table.heroSupplement(hero([["fighter", null, 1]]), { growth: true })).toBeUndefined();
  });
});

/** One level taken at the table, as its window does it. */
function raised(c: Character, classId: string, choose: (draft: Character) => void = () => {}) {
  const draft = table.advance(c, classId), next = cloneHero(c);
  choose(draft);
  const before = table.derive(c), sheet = table.derive(draft);
  const gained = table.levelFeatures(before, sheet, draft, classId).map(f => f.id);
  expect(table.applyLevel(next, draft, before, sheet)).toBe(true);
  return { next, gained, draft, before, sheet };
}
/** The way home: the file the table writes is read by both programs. */
function carried(c: Character) {
  const file = JSON.parse(JSON.stringify({ ...c, supplement: table.heroSupplement(c, { growth: true }) })) as Character;
  expect(table.normalizeCharacter(structuredClone(file), true).supplement).toEqual(file.supplement);
  const { supplement, ...there } = normalizeCharacter(file, true);
  expect(derive(there).features.map(row => row.feature.id)).toEqual(table.derive(c).features.map(row => row.feature.id));
  return supplement!;
}
const markup = (c: Character, more = {}) => renderToStaticMarkup(createElement(table.LevelUp, { c, before: table.derive(c), onClose() {}, ...more }));

describe("a level taken at the table", () => {
  it("fighter 2 → 3 chooses a subclass of another book", () => {
    const c = brought(hero([["fighter", null, 2]])), shown = markup(c);
    for (const id of ofClass("fighter")) expect(shown, id).toContain(`<option value="${id}">`);
    const { next, gained } = raised(c, "fighter", draft => { draft.classes[0].subclassId = "samurai"; });
    const own = catalog.subclasses.samurai.levels[0].features;
    expect(gained).toEqual(expect.arrayContaining(own.filter(id => catalog.features[id].effects?.length)));
    expect(table.derive(next).features.map(row => row.feature.id)).toEqual(expect.arrayContaining(own));
    expect(Object.keys(carried(next).subclasses)).toEqual(["samurai"]);
  });

  it("rogue 5 with such a subclass goes on to 9", () => {
    let c = brought(hero([["rogue", "swashbuckler", 5]]));
    for (let level = 6; level <= 9; level++) {
      c = raised(c, "rogue").next;
      expect(c.classes[0]).toMatchObject({ level, subclassId: "swashbuckler" });
      const { features, hpMax } = derive({ ...c, supplement: undefined });
      expect(table.derive(c).features.map(row => row.feature.id)).toEqual(features.map(row => row.feature.id));
      expect(table.derive(c).hpMax.value).toBe(hpMax.value);
      carried(c);
    }
    expect(table.abilityImprovements(c)).toEqual([4, 8].map(level => ({ key: "rogue:" + level, label: `Плут, ${level} уровень` })));
  });

  it("wizard 4 → 5 writes a spell of another book", () => {
    const c = brought(hero([["wizard", "evocation", 4]]));
    const mine = catalog.spellList.filter(s => s.source !== "srd" && s.level === 3 && s.classes.includes("wizard")).slice(0, 2).map(s => s.id);
    expect(mine.some(id => table.catalog.spells[id])).toBe(false);
    const { next, draft, sheet } = raised(c, "wizard", x => { x.spells.push(...mine.map(id => ({ id, classId: "wizard", prepared: false }))); });
    expect(table.spellSelectionStatus(draft, sheet.casting[0], c).book).toEqual({ count: 2, limit: 2 });
    expect(next.spells.map(s => s.id)).toEqual(mine);
    expect(Object.keys(carried(next).spells)).toEqual(expect.arrayContaining(mine));
  });

  it("a second class: the own one stays with its books, the new one comes from the SRD", () => {
    const c = brought(hero([["artificer", "alchemist", 3]], { base: { str: 13, dex: 14, con: 14, int: 16, wis: 10, cha: 8 } }));
    const shown = markup(c), sheet = table.derive(c);
    expect(shown).toContain(`<option value="artificer" selected="">${catalog.classes.artificer.name} · 3 → 4`);
    expect(table.cannotAddClass(c, sheet, "fighter")).toBe("");
    expect(table.cannotAddClass(c, sheet, "bard")).toContain("ХАР 13");
    const { next } = raised(c, "fighter"), books = carried(next);
    expect(next.classes.map(e => [e.classId, e.level])).toEqual([["artificer", 3], ["fighter", 1]]);
    expect(Object.keys(books.subclasses)).toEqual(["alchemist"]);
    // The class keeps growing after that.
    expect(raised(next, "artificer").next.classes[0].level).toBe(4);
    // Another class of a book is not on offer: its data has stayed at home.
    expect(markup(brought(hero([["fighter", null, 1]])))).not.toContain('value="artificer"');
  });

  it("a class taken at the table has every choice of the SRD", () => {
    const land = hero([["druid", "land", 5]]), lore = hero([["bard", "lore", 3]]);
    expect(table.derive(land).features.map(row => row.feature.id)).toContain("circle-of-the-land");
    const own = (program: Pick<Program, "derive">) => program.derive(lore).owners.filter(o => o.effects.some(e => e.k === "skillChoice")).map(o => o.id);
    expect(own(home)).toEqual(["bonus-proficiencies"]);
    expect(own(table)).toEqual(own(home));
    const tools = (program: Pick<Program, "derive">, c: Character) => program.derive(c).owners.flatMap(o => o.effects.filter(e => e.k === "toolChoice").map(e => [o.id, e.n]));
    for (const c of [lore, hero([["monk", null, 1]]), hero([["fighter", null, 1], ["bard", null, 1]]), hero([["fighter", null, 1], ["monk", null, 1]])]) {
      expect(tools(table, c)).toEqual(tools(home, c));
    }
    expect(tools(table, lore)).toEqual([["bard-starting-tools", 3]]);
    // The Underdark is a land of the PHB alone.
    expect(table.catalog.features["circle-of-the-land"].choice!.options).toHaveLength(7);
    expect(table.catalog.features).not.toHaveProperty("circle-of-the-land-underdark");
  });

  it("the land of the circle gives a druid of the table its spells", () => {
    const c = hero([["druid", "land", 2]]);
    const { next, gained } = raised(c, "druid", draft => { draft.choices["circle-of-the-land"] = ["circle-of-the-land-forest"]; });
    expect(gained).toContain("circle-of-the-land");
    expect(table.subclassSpells(next, next.classes[0], table.catalogFor(next)).map(row => row.spell).sort()).toEqual(["barkskin", "spider-climb"]);
    carried(next);
  });

  const all15 = { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 };
  it("a druid taken at the table goes home", () => {
    const c = brought(hero([["fighter", "champion", 3]], { base: all15 }));
    let next = raised(c, "druid").next;
    carried(next);
    next = raised(next, "druid", draft => { draft.classes[1].subclassId = "land"; }).next;
    carried(next);
    carried(raised(next, "druid").next);
  });
  it("a druid whose circle is cleared in the editor goes home", () => {
    const c = brought(hero([["druid", "stars", 9]], { base: all15 })), draft = cloneHero(c), next = cloneHero(c);
    draft.classes[0].subclassId = null;
    table.finishEditing(next, draft, false);
    carried(next);
  });
  it("a hero whose class is changed to a druid in the editor goes home", () => {
    const c = brought(hero([["rogue", "swashbuckler", 5]], { base: all15 })), draft = cloneHero(c), next = cloneHero(c);
    draft.classes[0] = { classId: "druid", subclassId: null, level: 5, hpRolls: [] };
    table.finishEditing(next, draft, false);
    carried(next);
  });
  it.each([4, 6, 8])("an old file: a land druid %i of the Underdark takes a level and goes home", level => {
    const c = brought(hero([["druid", "land", level]], { base: all15, choices: { "circle-of-the-land": ["circle-of-the-land-underdark"] } }), false);
    carried(raised(c, "druid").next);
  });

  it("a backup keeps the hero that chose a subclass at the table", () => {
    const c = brought(hero([["fighter", null, 2]]));
    const { next } = raised(c, "fighter", draft => { draft.classes[0].subclassId = "samurai"; });
    const text = table.backupJson({ [next.id]: next }, []);
    for (const parse of [table.parseCharacterImport, parseCharacterImport]) {
      const back = parse(text);
      expect(back.quarantined.map(row => row.reason)).toEqual([]);
      expect(back.characters.map(row => row.classes[0].subclassId)).toEqual(["samurai"]);
      expect(back.characters[0].supplement).toMatchObject({ growth: 1, subclasses: { samurai: { id: "samurai" } } });
    }
  });
  it("a backup keeps the hero that dropped a spell of another book", () => {
    const c = brought(hero([["wizard", null, 2]], { spells: [{ id: "chromatic-orb", classId: "wizard", prepared: true }] }), false);
    const next = { ...cloneHero(c), spells: [] };
    expect(table.parseCharacterImport(table.backupJson({ [next.id]: next }, [])).quarantined).toEqual([]);
  });
  it("a broken hero does not take the backup of the others with him", () => {
    const c = brought(hero([["fighter", null, 2]])), broken = { ...brought(hero([["rogue", "swashbuckler", 5]])), id: "broken", name: "Сломан" };
    const { fireball } = catalog.spells;
    broken.supplement = { ...broken.supplement!, spells: { fireball: { ...fireball, source: "xge" } } };
    const back = table.parseCharacterImport(table.backupJson({ broken, [c.id]: c }, []));
    expect(back.characters.map(row => row.id)).toEqual([c.id]);
    expect(back.quarantined.map(row => row.name)).toEqual(["Сломан"]);
    expect(back.quarantined[0].raw).toMatchObject({ supplement: { spells: { fireball: { source: "xge" } } } });
  });

  it("the editor knows the books of the hero, and leaves them to him", () => {
    const c = brought(hero([["rogue", "swashbuckler", 5]], { asi: { "rogue:4": { kind: "feat", featId: "sentinel" } } }));
    const shown = renderToStaticMarkup(createElement(table.Editor, { c, onDone() {}, maxLevel: 5 }));
    expect(shown).toContain('<option value="swashbuckler" selected="">');
    expect(shown).toContain('<option value="sentinel" selected="">');
    expect(shown).toContain("Уровень за столом даёт мастер.");
    const draft = cloneHero(c), next = cloneHero(c);
    draft.name = "Мира";
    expect(table.finishEditing(next, draft, false)).toMatchObject({ summary: "" });
    expect(next).toEqual({ ...c, name: "Мира" });
  });

  it("without the books says so, and without the GM gives nothing", async () => {
    const missing = "данных книги нет";
    expect(markup(brought(hero([["rogue", "swashbuckler", 5]]), false))).toContain(missing);
    expect(markup(brought(hero([["rogue", "swashbuckler", 5]])))).not.toContain(missing);
    // He would grow without what his subclass gives, so there is no way on.
    const next = (c: Character) => /<button[^>]*>Далее<\/button>/.exec(markup(c))![0];
    expect(next(brought(hero([["rogue", "swashbuckler", 5]]), false))).toContain("disabled");
    expect(next(brought(hero([["rogue", "swashbuckler", 5]])))).not.toContain("disabled");
    const { TableProvider } = await import("./bridge"), c = hero([["fighter", null, 2]]);
    const at = (more = {}) => renderToStaticMarkup(createElement(TableProvider, { value: { seated: true } },
      createElement(table.LevelUp, { c, before: table.derive(c), onClose() {}, ...more })));
    expect(at()).toContain("Новый уровень за столом даёт мастер.");
    expect(at({ commit: async () => undefined })).toContain("Повысить уровень класса");
  });
});

// These come last: the page stays, and with it the renderer of static markup refuses dialogs.
it("a refusal of the table keeps every choice of the window", async () => {
  installPage();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const box = document.createElement("div");
  document.body.appendChild(box);
  const root = createRoot(box), page = document.body as unknown as Parameters<typeof walk>[0], onClose = vi.fn();
  const button = (name: string) => walk(page).find(e => e.nodeName === "BUTTON" && e.textContent === name)!;
  const press = (name: string) => act(async () => send("click", button(name)));

  // The table: its hero, and what it answers next.
  let held = brought(hero([["fighter", "samurai", 3]], { hp: { current: 20, temp: 0, maxOverride: null } }));
  let reply!: (problem?: string) => void;
  const commit = vi.fn((mutate: (x: Character) => void) => new Promise<string | undefined>(done => {
    reply = problem => {
      const next = cloneHero(held);
      mutate(next);
      if (!problem) held = next;
      done(problem);
    };
  }));
  const show = (hidden = false) => act(() => root.render(createElement(table.LevelUp, { c: held, before: table.derive(held), onClose, commit, hidden })));
  show();
  await press("Далее");
  await press("Черта");
  await act(async () => answer(walk(page).find(e => e.getAttribute("aria-label") === "Выберите черту")!, "sentinel"));
  await press("Далее");
  expect(page.textContent).toContain("Сейчас → После");
  expect(page.textContent).toContain("Хиты20/22 → 26/28");

  await press("Повысить уровень");
  expect(page.textContent).toContain("Ждём ответа стола");
  expect(button("Повысить уровень").hasAttribute("disabled")).toBe(true);
  await press("Повысить уровень");
  expect(commit).toHaveBeenCalledTimes(1);
  await act(async () => reply("Новый уровень за столом даёт мастер"));
  expect(onClose).not.toHaveBeenCalled();
  expect(page.textContent).toContain("Новый уровень за столом даёт мастер");
  expect(page.textContent).toContain(catalog.feats.sentinel.name);
  expect(held.classes[0].level).toBe(3);

  // A fight has the screen, and the hero is hit in it: the window comes back as it was, with the live number.
  const shown = () => walk(page).filter(isDialog).map(e => (e as unknown as HTMLDialogElement).open);
  expect(shown()).toEqual([true]);
  show(true);
  expect(shown()).toEqual([false]);
  held = { ...held, hp: { ...held.hp, current: 15 } };
  show(true);
  expect(shown()).toEqual([false]);
  show();
  expect(shown()).toEqual([true]);
  expect(page.textContent).toContain(catalog.feats.sentinel.name);
  expect(page.textContent).toContain("Хиты15/22 → 21/28");
  expect(page.textContent).not.toContain("Пересчитать");
  await press("Повысить уровень");
  expect(page.textContent).toContain("Хиты15/22 → 21/28");
  held = { ...held, hp: { ...held.hp, current: 10 } };
  const max = table.derive(held).hpMax.value;
  await act(async () => reply());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(held.classes[0].level).toBe(4);
  expect(table.derive(held).feats.map(feat => feat.id)).toEqual(["sentinel"]);
  expect(held.hp.current).toBe(10 + table.derive(held).hpMax.value - max);
  act(() => root.unmount());
});

it("a new class at the table says that its subclasses from books are at home", async () => {
  const line = "Подклассы из книг появятся дома: здесь их нет в программе.";
  installPage();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const page = document.body as unknown as Parameters<typeof walk>[0];
  for (const [LevelUp, program, said] of [[table.LevelUp, table, true], [HomeLevelUp, home, false]] as const) {
    const box = document.createElement("div"), root = createRoot(box);
    document.body.appendChild(box);
    const c = brought(hero([["fighter", "samurai", 3]], { base: { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 } }));
    act(() => root.render(createElement(LevelUp, { c, before: program.derive(c), onClose() {}, commit: async () => undefined })));
    expect(page.textContent).not.toContain(line);
    const choose = (id: string) => act(async () => answer(walk(page).find(e => e.getAttribute("aria-label") === "Повысить уровень класса")!, id));
    await choose("cleric");
    expect(page.textContent!.includes(line)).toBe(said);
    // It is a word, not a lock: the domain of the SRD is taken as before.
    await act(async () => answer(walk(page).find(e => e.getAttribute("aria-label") === "Подкласс")!, "life"));
    expect(walk(page).find(e => e.nodeName === "BUTTON" && e.textContent === "Далее")!.hasAttribute("disabled")).toBe(false);
    act(() => root.unmount());
    box.remove();
  }
});
