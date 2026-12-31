import { describe, expect, it } from "vitest";
import { catalogFor } from "../data/personal";
import { blankCharacter, type Character } from "../rules/character";
import { readHeroFile, writeHeroFile } from "../table/heroFile";
import { heroSupplement } from "../table/heroSupplement";
import { parseCharacterImport } from "./saves";

const last = {
  id: "roll-1", label: "Бросок атаки", dice: "1к20", total: 17, at: 1,
  parts: [{ label: "Бонус", value: 6 }], faces: [{ d: 20, v: 11 }],
};
// «Сохранить героя» of earlier builds: the hero as he is, with the books he uses. Such files are read for good.
const personalHeroJson = (c: Character) => JSON.stringify({ ...c, supplement: heroSupplement(c) });
const roundTrip = (c: Character) => parseCharacterImport(personalHeroJson(c)).characters[0];

describe("personal file of an earlier build", () => {
  it("retains personal fields", () => {
    const extras = {
      notes: "Заметка игрока",
      story: { allies: "Огненный рыцарь", history: "Дорога через западные ворота" },
      appearance: { hair: "Серебристые" },
      xp: 540,
      inventory: [{ uid: "knife", baseId: "dagger", qty: 1, equipped: true, attuned: false,
        magicId: null, custom: null, notes: "Отдать кузнецу", stats: { magical: true, extraDamage: [{ dice: "3d6", type: "psychic" }] } }],
      startingGear: { uids: ["knife"], gp: 3 },
      resourceHistory: [{ at: 10, label: "Оборона", changes: [{ id: "ki", name: "Ци", from: 3, to: 2 }] }],
      resourceEffects: {
        createdSlots: [1,0,0,0,0,0,0,0,0], ally: { source: "Бард", die: 8, expires: 400, unfailing: true, result: {before: 11, face: 3} },
        granted: [{ target: "Союзник", die: 8, expires: 500 }], pending: "inspiration",
        portents: [{ face: 7, spent: true }, { face: 7, spent: false }],
      },
      ready: { trigger: "Враг рядом", response: "Атака", attackId: "knife" },
      profiles: { paladin: { weapon: "knife", events: [{ at: 123, text: "Священное оружие" }] } },
      spellSets: [{ id: "boss", classId: "cleric", name: "Против босса", goal: "Один сильный враг", spells: ["bane", "borrowed-knowledge"] },
        { id: "talk", classId: "wizard", name: "Разговоры", spells: [] }],
      companions: { wolf: { name: "Серый", hp: 3, max: 8, ac: 12, action: "Рывок", order: "Догнать", phase: "done" } },
      vitals: {
        elapsed: 4, events: [{ at: 4, label: "Ход", changes: ["Щит"] }],
        effects: [{ id: "shield", target: "self", slot: 1, remaining: 6 }],
      },
    } satisfies Partial<Character>;
    const c = { ...blankCharacter(), name: "Орион", ...extras };
    expect(parseCharacterImport(personalHeroJson(c)).characters[0]).toMatchObject(extras);
    // The file of today carries the same, except what belongs to the turn.
    const { ready: _ready, ...carried } = extras, { hero } = readHeroFile(writeHeroFile(c));
    expect(hero).toMatchObject(carried);
    expect(hero).not.toHaveProperty("ready");
  });

  it("retains a paid attack and the frozen damage without rolling again", () => {
    const c: Character = { ...blankCharacter(), pendingAttack: {
      uid: "knife", mode: "normal", payment: { from: "action", n: 1, of: 2, label: "Атака" },
      last: { ...last, applied: ["smite"] },
      damage: { name: "Кинжал", expr: { dice: [{ d: 4, n: 1 }], flat: 3 }, extra: [], crit: false, parts: [], note: "" },
    } };
    expect(roundTrip(c).pendingAttack).toEqual(c.pendingAttack);
  });

  it("retains the stage and spent slot of an unfinished spell", () => {
    const c: Character = { ...blankCharacter(),
      classes: [{ classId: "wizard", level: 1, subclassId: null, hpRolls: [] }],
      spells: [{ id: "magic-missile", classId: "wizard", prepared: true }],
      pendingSpell: {
        spellId: "magic-missile", classId: "wizard", access: "wizard", source: "spell", slot: 1,
        target: "other", targets: ["Враг"], stage: "damage", number: 2, outcomes: ["4"], last,
      },
    };
    c.slotsUsed[0] = 1;
    expect(roundTrip(c)).toMatchObject({ pendingSpell: c.pendingSpell, slotsUsed: c.slotsUsed });
  });

  // Before C-08 a file held the PDF page and no damage for this spell.
  it("opens a file saved with older book entries and keeps the local ones", () => {
    const c: Character = { ...blankCharacter(), classes: [{ classId: "wizard", level: 1, subclassId: null, hpRolls: [] }],
      spells: [{ id: "chromatic-orb", classId: "wizard", prepared: true }] };
    const file = JSON.parse(personalHeroJson(c));
    expect(file.supplement).toMatchObject({ pages: "print", spells: { "chromatic-orb": { src: "phb:287" } } });
    const old = structuredClone(file);
    delete old.supplement.pages;
    Object.assign(old.supplement.spells["chromatic-orb"], { src: "phb:288", dmg: null });
    const [opened] = parseCharacterImport(JSON.stringify(old)).characters;
    expect(opened.supplement).toMatchObject({ pages: "print", spells: { "chromatic-orb": { src: "phb:287", dmg: null } } });
    expect(catalogFor(opened).spells["chromatic-orb"].dmg).toHaveLength(1);
    expect(parseCharacterImport(JSON.stringify(opened)).characters[0].supplement).toEqual(opened.supplement);
    expect(JSON.parse(personalHeroJson(opened)).supplement).toEqual(file.supplement);
    for (const foreign of [{ source: "xge", src: "xge:165" }, { en: "Another Orb" }]) {
      const bad = structuredClone(file);
      Object.assign(bad.supplement.spells["chromatic-orb"], foreign);
      expect(() => parseCharacterImport(JSON.stringify(bad))).toThrow(/конфликтует/);
    }
  });

  it("continues to import early v1 single files, backups and device snapshots", () => {
    const old = { v: 1, name: "Орион", classes: [{ classId: "fighter", level: 1 }], notes: "Прежняя запись", hp: { current: 7 } };
    for (const file of [old, { format: "dnd-sheet-backup", version: 1, characters: [old] },
      { state: { chars: { a: { ...old, id: "a" } }, currentId: "a" }, version: 0 }]) {
      const { characters, quarantined } = parseCharacterImport(JSON.stringify(file));
      expect(quarantined).toHaveLength(0);
      expect(characters).toHaveLength(1);
      expect(roundTrip(characters[0])).toMatchObject({ ...old, slotsUsed: Array(9).fill(0) });
    }
  });

  it("rejects damaged personal fields instead of silently paying or discarding them", () => {
    const hero = blankCharacter();
    for (const corrupt of [{ pendingSpell: { stage: "oops" } }, { pendingAttack: { uid: "x" } },
      { companions: { wolf: { hp: -1 } } }, { vitals: { elapsed: -1 } }, { resourceHistory: [{ changes: 42 }] }]) {
      expect(() => parseCharacterImport(JSON.stringify({ ...hero, ...corrupt }))).toThrow();
    }
  });
});
