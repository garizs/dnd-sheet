import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catalog } from "../../src/data/catalog";
import { derive } from "../../src/rules/derive";
import { ITEM_EFFECTS } from "../../src/rules/itemEffects";
import { classFeatures } from "@garizs/dnd-core/progression";
import { changes, delta, describe as text, flatten, lostHeroes, print, stateChanges, type Tree } from "./compare";
import { installPage } from "./dom";
import { freeze } from "./freeze";
import type { Level } from "./program";
import { archived, files } from "./archive";
import index from "../../data/snapshot/index.json";
import tableData from "../../data/snapshot/tables.json";

// Full comparison is a separate command, npm run snapshot:check, and the search for
// unnoticed formulas is npm run snapshot:holes. Here: the set of stored heroes is
// complete, the program repeats itself, presses the buttons and notices a change.
const stored = Object.fromEntries(files.map(file => [file, archived(file)]));
const tables: Record<string, Tree> = tableData;

// React looks for a page while it is being loaded, so the program is loaded after the page.
let program: typeof import("./program"), scenes: typeof import("./scenes"), states: typeof import("./states"), read: typeof import("./read");
let all: (Level & { file: string; level: string; c: ReturnType<typeof program.restore> })[];
let unfreeze: () => void;
beforeAll(async () => {
  unfreeze = freeze();
  installPage();
  [program, scenes, states, read] = await Promise.all([import("./program"), import("./scenes"), import("./states"), import("./read")]);
  all = Object.entries(stored).flatMap(([file, levels]) => Object.entries(levels).map(([level, x]) => ({ file, level, ...x, c: program.restore(x.hero) })));
}, 60_000);
afterAll(() => unfreeze());

const missing = (ids: Iterable<string>, used: Iterable<string | null | undefined>) => { const have = new Set(used); return [...ids].filter(id => !have.has(id)); };

describe("snapshot · the stored heroes", () => {
  it("has every class and subclass at levels 1, 5, 11 and 20 and three multiclass heroes", () => {
    expect(catalog.classList).toHaveLength(13);
    for (const cls of catalog.classList) {
      expect(cls.subclasses.length).toBeGreaterThan(0);
      const early = cls.subclasses.some(id => catalog.subclasses[id].levels.some(l => l.level === 1));
      if (!early) expect(stored[cls.id + "/base"]["1"].hero.classes).toMatchObject([{ classId: cls.id, level: 1, subclassId: null }]);
      for (const id of cls.subclasses) for (const level of early ? [1, 5, 11, 20] : [5, 11, 20])
        expect(stored[cls.id + "/" + id]?.[level]?.hero.classes, id + " " + level).toMatchObject([{ classId: cls.id, subclassId: id, level }]);
    }
    const mixed = Object.entries(stored).filter(([file]) => file.startsWith("multiclass/"));
    expect(mixed).toHaveLength(3);
    for (const [file, levels] of mixed) expect(Object.keys(levels), file).toEqual(["5", "11", "20"]);
  });

  it("keeps a list of all heroes, extra ones too, and names whoever is lost", () => {
    expect(index).toEqual(Object.fromEntries(Object.entries(stored).map(([file, levels]) => [file, Object.keys(levels)])));
    expect(lostHeroes(index, stored)).toEqual([]);
    const { "wizard/base": _, ...rest } = stored;
    const { 5: __, ...levels } = stored["wizard/evocation"];
    expect(lostHeroes(index, { ...rest, "wizard/evocation": levels })).toEqual([{ file: "wizard/base", level: "1" }, { file: "wizard/evocation", level: "5" }]);
  });

  it("takes every race, background, feat, spell, weapon, armor and item with numbers at least once", () => {
    const barbarian = program.restore(stored["barbarian/battlerager"]["11"].hero);
    const equipped = states.STATES.find(k => k.id === "rage spikes")!;
    const items = all.flatMap(({ c }) => c.inventory);
    // SCAG 121. Доспех добавлен после записи архива.
    expect(equipped.on(barbarian, derive(barbarian))).toBe(true);
    const hammer = states.STATES.find(k => k.id === "hammer of thunderbolts")!;
    expect(hammer.on(barbarian, derive(barbarian))).not.toBe(false);
    items.push(...barbarian.inventory);
    const races = catalog.raceList.flatMap(r => [r.id + "/null", ...r.subraces.map(s => r.id + "/" + s)]);
    expect(missing(races, all.map(({ c }) => c.raceId + "/" + c.subraceId))).toEqual([]);
    expect(missing(Object.keys(catalog.backgrounds), all.map(({ c }) => c.backgroundId))).toEqual([]);
    expect(all.some(({ c }) => c.customBackground)).toBe(true);
    expect(missing(Object.keys(catalog.feats), all.flatMap(x => x.sheet.feats as string[] ?? []))).toEqual([]);
    const spells = all.flatMap(x => Object.values((x.sheet.magic as Tree | undefined)?.spells ?? {}).flatMap(list => Object.keys(list as Tree).map(k => k.replace(" (own use)", ""))));
    expect(missing(Object.keys(catalog.spells), spells)).toEqual([]);
    expect(missing(catalog.equipmentList.filter(e => e.weapon?.dice || e.armor).map(e => e.id), items.map(i => i.baseId))).toEqual([]);
    expect(missing(Object.keys(ITEM_EFFECTS).filter(id => catalog.magicItems[id]), items.map(i => i.magicId))).toEqual([]);
  });

  it("chooses every option of a feature and of a race at least once", () => {
    const features = all.flatMap(({ c }) => classFeatures(c, catalog).features.map(f => f.feature.id));
    const options = Object.values(catalog.features).flatMap(f => f.invocations ?? (f.choice?.kind === "feature" ? f.choice.options ?? [] : [])).filter((id): id is string => !!id && !!catalog.features[id]);
    expect(missing(options, features)).toEqual([]);
    for (const t of Object.values(catalog.traits)) {
      const asked = t.options ?? t.spellOptions ?? t.profChoice?.from;
      if (asked?.length && all.some(({ c }) => c.choices[t.id])) expect(missing(asked, all.flatMap(({ c }) => c.choices[t.id] ?? [])), t.id).toEqual([]);
    }
    expect(all.flatMap(({ c }) => c.choices["draconic-ancestry"] ?? [])).toEqual(expect.arrayContaining(["draconic-ancestry-silver", "draconic-ancestry-red", "draconic-ancestry-green", "draconic-ancestry-white"]));
  });

  it("meets every feature that somebody can have, replaced by an optional one or not", () => {
    // Four old notes "Circle Spells" belong to no level in the data.
    const orphans = Object.values(catalog.features).filter(f => f.subclass ? !catalog.subclasses[f.subclass]?.levels.some(l => l.features.includes(f.id)) : false).map(f => f.id);
    const seen = all.flatMap(x => x.sheet.features as string[]);
    const given = [...Object.values(catalog.subclasses).flatMap(s => s.levels.flatMap(l => l.features)), ...catalog.classList.flatMap(c => c.levels.flatMap(l => l.features))];
    expect(missing(new Set(given), seen).filter(id => !orphans.includes(id))).toEqual([]);
  });

  it("shows for every subclass a number or an ability the class does not have without it", () => {
    for (const cls of catalog.classList) for (const id of cls.subclasses) {
      const levels = Object.values(stored[cls.id + "/" + id]);
      expect(levels.some(x => program.subclassEffect(x.hero).length), id).toBe(true);
    }
  }, 60_000);

  it("follows every subclass level by level", () => {
    for (const cls of catalog.classList) for (const id of cls.subclasses) {
      const { steps } = stored[cls.id + "/" + id]["20"];
      expect(Object.keys(steps!).map(Number), id).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
      expect(Object.values(steps!).every(step => Object.keys(step).length), id).toBe(true);
    }
  });

  it("switches on every state and opens every screen for somebody", () => {
    const used = new Set(all.flatMap(x => Object.keys(x.states))), opened = new Set(all.flatMap(x => Object.keys(x.ui)));
    expect(states.STATES.map(s => s.id).filter(id => !used.has(id))).toEqual([]);
    expect(new Set(states.STATES.map(s => s.id)).size).toBe(states.STATES.length);
    expect(all.filter(x => program.isSample(x.file, x.level))).toHaveLength(catalog.classList.length + 9);
    // A state without a button of its own adds nothing to the screen of a rested hero.
    expect(scenes.OWN.filter(id => !opened.has(id))).toEqual([]);
    expect(missing(Object.keys(catalog.spells).map(id => "spell:" + id), all.flatMap(x => Object.keys(x.ui.rested ?? {}))).filter(id => castable(id.slice(6)))).toEqual([]);
  });

  it("knows every beast, spell, weapon and item of the catalogue", () => {
    expect(Object.keys(tables.beasts)).toHaveLength(89);
    expect(missing(Object.keys(catalog.spells), Object.keys(tables.spells))).toEqual([]);
    expect(tables.beasts.wolf).toContain("dice 2d4+2");
    expect(tables.spells.fireball).toMatch(/^action; range 150ft; for instant; VSM; level 3, school evocation/);
    expect(tables["magic items"]["wand-of-magic-missiles"]).toContain("charges 7");
  });

  it("keeps identifiers and numbers only, no captions and no text", () => {
    for (const [file, levels] of Object.entries({ ...stored, tables })) {
      const body = print(levels);
      expect(body.match(/[а-яё]+/i)?.[0], file).toBeUndefined();
      expect(body.match(/~[0-9a-f]{8}/)?.[0], file).toBeUndefined();
    }
  });
});
/** A spell cast for minutes is not offered in a fight. */
const castable = (id: string) => /^(?:action|bonus|reaction)/.test(String(tables.spells[id]));

describe("snapshot · the program", () => {
  const pick = (file: string, level: string, hero = stored[file][level].hero) => program.numbers(file, level, hero);

  it("Клинок душ. Слепок видит подставленные кости, TCE RU, с. 64–65", () => {
    for (const [level, die] of [["5", "1d8"], ["11", "1d10"]] as const) {
      const { hero, sheet } = stored["rogue/soulknife"][level];
      for (const recorded of [sheet]) {
        const by = flatten(recorded), prefix = "acts/soulknife-";
        expect(by.get(prefix + "psionic-power#0")).toContain(", " + die);
        expect(by.get(prefix + "psionic-power#1")).toContain("check " + die);
        expect(by.get(prefix + "psionic-power#2")).toContain(", " + die);
        if (level === "5") expect(by.has(prefix + "soul-blades#0")).toBe(false);
        else expect(by.get(prefix + "soul-blades#0")).toContain("check " + die);
      }
      const live = read.readHero(program.restore(hero));
      expect(flatten(live).get("resources/soulknife-psionic-energy")).toContain(die.slice(1));
      expect(live.owned).toContain("skill:soulknife-psionic-power");
      expect((live.owned as string[]).includes("skill:soulknife-soul-blades")).toBe(level === "11");
      expect(JSON.stringify(live.acts)).toContain("skill:soulknife-psionic-power");
    }
  });

  it("keeps the feature id for short invocation names and the owner id for book effects", () => {
    const spell = (file: string, path: string) =>
      flatten(stored[file]["11"].sheet).get("magic/spells/" + path);
    for (const [file, path, feature] of [
      ["multiclass/paladin-cleric-warlock","warlock/eldritch-blast","eldritch-invocation-repelling-blast"],
      ["warlock/fiend","warlock/eldritch-blast","eldritch-invocation-agonizing-blast"],
      ["cleric/arcana","cleric/chill-touch","arcana-potent-spellcasting"],
    ]) {
      const live = read.readHero(program.restore(stored[file]["11"].hero));
      expect(live.owned, file).toContain("skill:" + feature);
      expect(flatten(live).has("magic/spells/" + path + "/level"),path).toBe(true);
    }
    expect(spell("multiclass/paladin-cleric-warlock", "warlock/eldritch-blast")).toMatch(/; eldritch-invocation-repelling-blast$/);
    expect(spell("warlock/fiend", "warlock/eldritch-blast")).toMatch(/; eldritch-invocation-agonizing-blast$/);
    expect(spell("cleric/arcana", "cleric/chill-touch")).toMatch(/; arcana-potent-spellcasting$/);
  });

  it("gives the same answer again, whatever was computed before", () => {
    const first = JSON.stringify(pick("wizard/bladesinging", "11"));
    pick("artificer/alchemist", "20");
    expect(JSON.stringify(pick("wizard/bladesinging", "11"))).toBe(first);
    expect(Date.now()).toBe(Date.UTC(2026, 0, 1));
  }, 60_000);

  it("names the changed number and its parts", () => {
    const before: Tree = { ac: "18 = chain-mail 16 + shield 2", attacks: { mace: { hit: "5 = str 3 + prof 2" } }, resist: ["fire", "cold"] };
    const after: Tree = { ac: "19 = chain-mail 16 + shield 2 + style-defense 1", attacks: {}, resist: ["cold", "poison"] };
    expect(changes(before, before)).toEqual([]);
    expect(changes(before, after).map(c => c.path + ": " + text(c))).toEqual([
      "ac: 18 = chain-mail 16 + shield 2 → 19 = chain-mail 16 + shield 2 + style-defense 1",
      "resist: было fire → стало poison",
      "attacks/mace/hit: 5 = str 3 + prof 2 → нет",
    ]);
  });

  it("stores a state as a difference and one null for a lost branch", () => {
    const base: Tree = { ac: "10", attacks: { mace: { hit: "5", damage: "1d6" }, unarmed: { hit: "2" } } };
    expect(delta(base, { ac: "12", attacks: { unarmed: { hit: "2" } } })).toEqual({ ac: "12", "attacks/mace": null });
    expect([...flatten(base).keys()]).toEqual(["ac", "attacks/mace/hit", "attacks/mace/damage", "attacks/unarmed/hit"]);
    expect(JSON.parse(print(base))).toEqual(base);
  });

  it("reports a state by its real values and only once", () => {
    const parent = (id: string) => id === "rage reckless" ? "rage" : undefined;
    const level = (ac: string, states: Record<string, Tree>) => ({ sheet: { ac, speed: "30", mace: { hit: "5", damage: "1d6" } }, states });
    const old = level("15", { shield: { ac: "20" }, rage: { "mace/damage": "1d6+2" }, "rage reckless": { adv: "yes" }, form: { mace: null } });
    const say = (next: typeof old) => stateChanges(old, next, parent).map(c => c.path + ": " + text(c));
    expect(say(old)).toEqual([]);
    // The hero became stronger everywhere: that is one change of the hero, not five.
    expect(say(level("16", { shield: { ac: "21" }, rage: { "mace/damage": "1d6+2" }, "rage reckless": { adv: "yes" }, form: { mace: null } }))).toEqual(["states/shield/ac: 20 → 21"]);
    // A state that stopped working shows the number it has now.
    expect(say(level("15", { shield: {}, rage: { "mace/damage": "1d6+3" }, "rage reckless": { adv: "yes" }, form: {} }))).toEqual([
      "states/shield/ac: 20 → 15", "states/rage/mace/damage: 1d6+2 → 1d6+3", "states/form/mace/hit: нет → 5", "states/form/mace/damage: нет → 1d6"]);
    expect(say(level("15", { shield: { ac: "20" }, rage: { "mace/damage": "1d6+2" }, form: { mace: null }, haste: {} }))).toEqual(["states/rage reckless: было → нет", "states/haste: нет → появилось"]);
  });

  it("notices a changed rule and a lost field of a save", () => {
    const { hero, sheet: archived } = stored["barbarian/berserker"]["11"];
    const { sheet } = pick("barbarian/berserker", "11");
    for (const key of ["hpMax", "ac", "speed", "initiative", "prof"])
      expect(parseInt(String(sheet[key])), key).toBe(parseInt(String(archived[key])));
    const paths = (edit: (h: typeof hero) => void) => {
      const other = structuredClone(hero);
      edit(other);
      return changes({ sheet }, { sheet: pick("barbarian/berserker", "11", other).sheet }).map(c => c.path);
    };
    expect(paths(() => {})).toEqual([]);
    expect(paths(h => { h.base!.con += 2; })).toEqual(expect.arrayContaining(["sheet/scores/con", "sheet/saves/con", "sheet/hpMax", "sheet/table/hp/max"]));
    expect(paths(h => { delete h.asi; })).toContain("sheet/feats");
  }, 60_000);

  it("compares every field of the profile for the table with the sheet", () => {
    const sheet = { economy: "action", mod: 5, save: { ability: "dex", dc: 17 }, offHand: true };
    expect(read.differs("fireball", sheet, sheet)).toEqual([]);
    expect(read.differs("fireball", { ...sheet, economy: "bonus", mod: 6, save: { ability: "str", dc: 17 }, offHand: false }, sheet)).toEqual([
      "fireball economy bonus", "fireball mod 6", 'fireball save {"ability":"str","dc":17}', "fireball offHand false"]);
    expect(read.differs("fireball", { ...sheet, range: 150 } as typeof sheet, sheet)).toEqual(["fireball range 150"]);
    expect(read.differs("light", { mod: 5 }, undefined)).toEqual(['light new {"mod":5}']);
  });
});

describe("snapshot · the buttons", () => {
  // На 20-м уровне доступно только чтение сохранённого героя. Проверяем
  // и все прежние формулы, и отказ действовать ими при повторном открытии.
  const press = async (file:string, scene:string) => {
    const { offers, enter } = await import("../../src/test/play");
    const locked = program.restore(stored[file]["20"].hero);
    expect(offers(locked)).toEqual([]);
    expect(offers(locked,true)).toEqual([]);
    expect(enter(locked)).toBe(false);
    const listening = program.restore(stored[file]["11"].hero);
    expect(enter(listening)).toBe(true);
    const menu = offers(listening);
    expect(menu.some(k => !k.reason && (k.category === "skill" || k.category === "spell"))).toBe(true);
    const expected = {
      "ranger/hunter": "skill:hunters-prey-", "rogue/scout": "skill:scout-skirmisher",
      "artificer/armorer": "skill:armorer-armor-model", "artificer/artillerist": "skill:artillerist-eldritch-cannon",
      "artificer/battle-smith": "skill:battle-smith-steel-defender", "barbarian/storm-herald": "skill:storm-herald-storm-aura",
      "druid/stars": "skill:stars-starry-form", "warlock/fathomless": "skill:fathomless-tentacle-of-the-deeps",
      "wizard/war-magic": "skill:war-magic-power-surge",
    } as Record<string,string>;
    const { view } = await import("../../src/test/play");
    const { world } = view(listening);
    expect(world.book.ownedBy(world.state.actors.self).some(id => id.startsWith(expected[file])),file).toBe(true);
    expect(menu.map(k => k.command.skill)).toEqual(offers(listening).map(k => k.command.skill));
    return JSON.stringify(stored[file]["20"].ui[scene]);
  };
  it.each([
    ["ranger/hunter", "marked target", "+ 1d6 "],
    ["rogue/scout", "sudden strike", "10d6+1d4+5 piercing"],
    ["artificer/armorer", "glimmer", "+ 1d6 lightning"],
    ["artificer/artillerist", "cannon force", "3d8 force"],
    ["artificer/battle-smith", "defender repairs", "heal 2d8+6"],
    ["barbarian/storm-herald", "rage sea", "4d6 lightning"],
    ["druid/stars", "stars archer", "2d8+"],
    ["warlock/fathomless", "tentacle", "2d8 cold"],
    ["wizard/war-magic", "power surge in a spell", "adds 10"],
  ])("%s · %s rolls %s", async (file, scene, formula) => { expect(await press(file, scene)).toContain(formula); }, 60_000);
});
