import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { blankCharacter, type Character } from "./character";
import { assertSupplement, assertSupplementVars, type HeroSupplement } from "./supplement";

const empty = (): HeroSupplement => ({
  version: 1, spells: {}, classes: {}, subclasses: {}, features: {}, traits: {}, feats: {},
  races: {}, subraces: {}, backgrounds: {}, acts: {},
});
// Synthetic definitions only. Never paste private catalogue text into fixtures.
function sample(): HeroSupplement {
  return {
    ...empty(),
    feats: { probe: {
      id: "probe", name: "Проверка", en: "Probe", source: "phb", tr: true, src: null, prereq: [], desc: [],
      effects: [{ k: "resource", id: "probe", name: "Проверка", max: "max(1, mod.int)", reset: "long" }],
    } },
    acts: {
      "feat:probe": { economy: "action", summary: "Результат {8 + prof + mod.dex}",
        dice: { expr: "{1 + (clevel >= 10)}к6 + {mod.int}", kind: "heal" } },
    },
    classSpells: [{ spell: "spell", classId: "cls" }],
    granted: [{ spell: "spell", subclass: "sub", level: 2 }],
  };
}

const character = blankCharacter();
function reject(input: unknown) {
  expect(() => assertSupplement(input, character)).toThrow(/данные героя/);
}

describe("supplement structure before installation", () => {
  it("accepts every private local definition unchanged without needing the combat catalogue", () => {
    const invalid: string[] = [];
    for (const kind of ["classes", "subclasses", "features", "feats", "races", "subraces", "traits", "backgrounds", "spells"] as const) {
      for (const row of Object.values(catalog[kind])) {
        if (row.source === "srd") continue;
        const input = { ...empty(), [kind]: { [row.id]: row } };
        const before = JSON.stringify(input);
        try {
          assertSupplement(input, character);
        } catch {
          invalid.push(kind + "/" + row.id);
        }
        expect(JSON.stringify(input)).toBe(before);
      }
    }
    expect(invalid).toEqual([]);
  });

  // VGM p. 119. A goblin hero carries the choice of Nimble Escape in his file.
  it("takes only known basic actions of a card", () => {
    const acting = (does: unknown) => ({ ...sample(), acts: { "feat:probe": { economy: "bonus", summary: "Проверка", does } } });
    for (const does of ["base:dodge", ["base:disengage", "base:hide"]]) assertSupplement(acting(does), character);
    for (const does of ["base:teleport", "constructor", ["base:hide"], ["base:hide", "rage"]]) reject(acting(does));
  });

  it("К-6. Прежняя карточка без момента читается, неизвестный момент и длительность отклоняются", () => {
    const make = (more: object) => ({ ...sample(), acts: { "feat:probe": { economy: "none", summary: "Проверка", ...more } } });
    assertSupplement(make({}), character);
    assertSupplement(make({ moment: "hit", also: ["miss"] }), character);
    reject(make({ moment: "unknown" }));
    reject(make({ moment: "hit", also: ["unknown"] }));
    reject(make({ moment: "outside", minutes: -1 }));
  });

  it("can validate saved data before character normalization", () => {
    assertSupplement(empty(), {} as Character);
    assertSupplement(sample(), character);
    assertSupplement({ ...empty(), circleChoice: true }, character);
    reject({ ...empty(), circleChoice: false });
    reject({ ...empty(), circleChoice: "true" });
  });

  it("checks actual interpolation variables too", () => {
    assertSupplementVars({ "mod.cha": -1, level: 5, martial: 0 });
    for (const value of [1e19, -1e19, Infinity, NaN]) {
      expect(() => assertSupplementVars({ "mod.cha": value })).toThrow(/данные героя/);
    }
  });

  it("rejects unknown fields and owners, SRD claims and mismatched source references", () => {
    const data = sample();
    reject({ ...data, version: 2 });
    reject({ ...data, notes: "Приватно" });
    reject({ ...data, acts: { "base:dash": data.acts["feat:probe"] } });
    reject({ ...data, acts: { "feat:absent": data.acts["feat:probe"] } });
    reject({ ...data, feats: { other: data.feats.probe } });
    reject({ ...data, classSpells: [{ spell: "spell", classId: "constructor" }] });
    reject({ ...data, granted: [{ subclass: "sub", level: 21, spell: "spell" }] });
    reject({ ...data, granted: Array.from({ length: 513 }, () => data.granted![0]) });
    for (const changes of [
      { source: "srd" }, { src: "xge:1" }, { tr: false }, { author: "Кто-то" },
      { desc: ["<script>"] }, { desc: ["\u202e"] }, { desc: ["а".repeat(8192)] },
      { effects: [{ k: "resource", id: "constructor", name: "Проверка", max: 1, reset: "long" }] },
      { effects: [{ k: "hp", script: "1" }] }, { effects: [{ k: "spellDc", value: Infinity }] },
    ]) reject({ ...data, feats: { probe: { ...data.feats.probe, ...changes } } });
  });

  it("links an option it carries to a choice it does not", () => {
    const option = { id: "style", name: "Стиль", en: "Style", source: "tce", tr: true, src: null, class: "fighter", subclass: null,
      level: 1, parent: "fighter-fighting-style", desc: [], choice: null, invocations: null, prereq: null } as HeroSupplement["features"][string];
    const data = { ...empty(), growth: 1 as const, features: { style: option } }, link = { owner: "fighter-fighting-style", id: "style" };
    assertSupplement({ ...data, links: [link] }, character);
    assertSupplement({ ...data, links: [] }, character);
    reject({ ...data, growth: 2 });
    reject({ ...data, links: [{ ...link, id: "absent" }] });
    reject({ ...data, links: [{ ...link, owner: "style" }] });
    reject({ ...data, links: [{ ...link, owner: "constructor" }] });
    reject({ ...data, links: [{ ...link, note: "Приватно" }] });
    reject({ ...data, links: Array.from({ length: 513 }, () => link) });
  });

  it("rejects unsafe keys before any record parser or overlay merge", () => {
    const data = sample();
    reject({ ...data, spells: JSON.parse('{"__proto__":{}}') });
    reject({ ...data, features: Object.create({ hidden: true }) });
    reject({ ...data, backgrounds: { prototype: {} } });
    reject({ ...data, features: { broken: { constructor: {} } } });
    const nested: unknown[] = [];
    nested.push(nested);
    reject({ ...data, classes: nested });
  });

  it("validates nested templates, dice and effects before they can be displayed, evaluated or persisted", () => {
    const data = sample();
    const checkCard = (patch: object) => reject({ ...data, acts: {
      "feat:probe": { ...data.acts["feat:probe"], ...patch },
    } });
    for (const value of [
      "constructor(1)", "constructor", "__proto__", "mod.constructor", "unknown.variable",
      "cs.rogue.bad", "clevel / 0", "1 / (level + 1)", "1.0e308", "100 * 100", "2 ** 4",
      "1 + alert(1)", "(".repeat(2000) + "1" + ")".repeat(2000),
    ]) {
      checkCard({ stats: [{ label: "Сл", value: "{" + value + "}" }] });
      checkCard({ save: { ability: "int", dc: value } });
      checkCard({ uses: { reset: "long", max: value } });
      checkCard({ cost: { res: "probe", n: value } });
      reject({ ...data, feats: { probe: { ...data.feats.probe, effects: [{ k: "initiative", value }] } } });
    }
    for (const expr of ["{1", "999999к4", "1к0", "1к9999", "60d8 + 60d8", "3к6 + alert", "{20 * level}к6",
      "9999 + {1 + mod.cha}d8", "1{2}к6", "{2}{1}к4"]) {
      checkCard({ dice: { kind: "damage", expr } });
    }
    checkCard({ stats: Array.from({ length: 4 }, () => ({ label: "Сл", value: "1" })) });
    checkCard({ min: 6, max: 4 });
    checkCard({ cost: { slot: 4 }, uses: { max: 1, reset: "short" } });
    checkCard({ economy: "bogus" });
  });
});
