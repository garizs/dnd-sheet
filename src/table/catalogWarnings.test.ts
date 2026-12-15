import { describe, expect, it } from "vitest";
import { catalog, type Catalog } from "../data/catalog";
import { parseCharacterImport } from "../state/saves";
import { catalogWarnings } from "./catalogWarnings";

// The Windows catalog keeps SRD definitions and the standard equipment and magic item tables.
function srdOnly<T extends { source?: string }>(rows: Record<string, T>) {
  return Object.fromEntries(Object.entries(rows).filter(([, row]) => row.source === "srd"));
}
const srd: Catalog = {
  ...catalog,
  races: srdOnly(catalog.races), subraces: srdOnly(catalog.subraces), backgrounds: srdOnly(catalog.backgrounds),
  classes: srdOnly(catalog.classes), subclasses: srdOnly(catalog.subclasses), features: srdOnly(catalog.features),
  feats: srdOnly(catalog.feats), traits: srdOnly(catalog.traits), spells: srdOnly(catalog.spells),
};
const parse = (raw: unknown) => parseCharacterImport(JSON.stringify(raw));
const backup = (characters: unknown[]) => ({ format: "dnd-sheet-backup", version: 1, characters });

// Old single-hero and backup formats used by the table's browser tests.
const monk = {
  v: 1, id: "monk", name: "Кира", created: true, raceId: "human",
  classes: [{ classId: "monk", level: 5, subclassId: "open-hand" }],
  base: { str: 10, dex: 15, con: 13, int: 8, wis: 15, cha: 10 },
  hp: { current: 27 }, used: { ki: 1 }, notes: "Личная тайна Киры",
};
const mage = {
  v: 1, id: "wizard", name: "Мира", created: true, raceId: "human",
  classes: [{ classId: "wizard", level: 3, subclassId: "evocation" }],
  base: { str: 8, dex: 13, con: 14, int: 15, wis: 12, cha: 10 },
  hp: { current: 17, temp: 2 }, slotsUsed: [1, 0, 0, 0, 0, 0, 0, 0, 0],
  spells: ["fire-bolt", "burning-hands", "magic-missile", "shield", "misty-step", "shatter"]
    .map((id) => ({ id, classId: "wizard", prepared: true })),
  notes: "Личная тайна Миры",
};
const ally = {
  v: 1, id: "ally", name: "Ивар", created: true, raceId: "human",
  classes: [{ classId: "fighter", level: 1 }], hp: { current: 9 }, notes: "Личная тайна Ивара",
};

describe("catalog availability during import", () => {
  it.each([monk, mage, ally])("accepts $name with no missing entries or empty notice", (raw) => {
    const data = parse(raw);
    expect(data.characters).toMatchObject([raw]);
    expect(catalogWarnings(data, srd)).toEqual([]);
  });

  it("accepts the table's old backup, local saves, custom items and untyped legacy choices", () => {
    const data = parse(backup([{ ...ally, id: "reserve", name: "Запасной герой" }, mage]));
    expect(data.characters).toHaveLength(2);
    expect(data.quarantined).toEqual([]);
    expect(catalogWarnings(data, srd)).toEqual([]);
    const hero = {
      ...ally, customBackground: { name: "Своя", equipmentId: "acolyte" },
      choices: { "favored-enemy-1-type": ["Свой ответ"], "unknown-legacy-field": ["choice"], "feat:grappler#0": ["str"] },
      inventory: [{ custom: { name: "Медальон" } }, { baseId: "club", magicId: "weapon-1" }],
    };
    expect(catalogWarnings(parse({ state: { chars: { ally: hero } } }), srd)).toEqual([]);
  });

  it("counts missing definitions per hero, deduplicates references and never rewrites imports", () => {
    const full = {
      ...mage, raceId: "genasi", subraceId: "air-genasi", backgroundId: "criminal",
      asi: { "wizard:4": { kind: "feat", featId: "alert" } },
      spells: [...mage.spells, { id: "arcane-gate", classId: "wizard" }, { id: "armor-of-agathys", classId: "warlock" }],
      concentration: "arcane-gate",
    };
    const data = parse(backup([monk, full]));
    const before = structuredClone(data);
    expect(catalogWarnings(data)).toEqual([]);
    expect(catalogWarnings(data, srd)).toEqual([{
      hero: "Мира", summary: "Расы — 1 · Подрасы — 1 · Предыстории — 1 · Черты — 1 · Заклинания — 2",
    }]);
    expect(data).toEqual(before);
    expect(data.characters[1]).toMatchObject(full);
  });

  it("recognizes typed choices and inventory ids, ignoring quantities and custom names", () => {
    const hero = {
      ...ally, subraceId: "variant-human",
      choices: {
        "variant-human-traits#0": ["dex", "wis"], "variant-human-traits#2": ["tavern-brawler"],
        "optional:monk": ["ki-fueled-attack"], "high-elf-cantrip": ["unknown-cantrip"],
      },
      inventory: [{ baseId: "old-item", qty: 3 }, { baseId: "old-item", magicId: "old-ring" }, { custom: { name: "Свой предмет" } }],
    };
    expect(catalogWarnings(parse(hero), srd)).toEqual([{
      hero: "Ивар",
      summary: "Подрасы — 1 · Черты — 1 · Классовые умения — 1 · Заклинания — 1 · Снаряжение — 1 · Магические предметы — 1",
    }]);
  });

  it("explains a rejected subclass and preserves quarantine in mixed backups", () => {
    const unknown = { ...mage, classes: [{ classId: "wizard", level: 3, subclassId: "not-in-this-version" }] };
    const text = "\uFEFF" + JSON.stringify(unknown);
    expect(() => parseCharacterImport(text)).toThrow(/subclassId/);
    expect(catalogWarnings(text)).toEqual([{ hero: "Мира", summary: "Подклассы — 1" }]);
    const data = parse(backup([monk, unknown, { ...ally, classes: [{ classId: "missing", level: 1 }] }, null]));
    expect(catalogWarnings(data)).toEqual([
      { hero: "Мира", summary: "Подклассы — 1" }, { hero: "Ивар", summary: "Классы — 1" },
    ]);
    expect(data.characters).toMatchObject([monk]);
    expect(data.quarantined[0].raw).toEqual(unknown);
    expect(catalogWarnings("{")).toEqual([]);
    expect(catalogWarnings(parse(backup([{ v: 1, classes: [null], inventory: {}, spells: [null] }])))).toEqual([]);
  });
});
