import { describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { advance, applyLevel, cannotAddClass } from "./levelUp";

// Exercise rules and persisted hero data only. Roll presentation and
// confirmation dialogs have separate browser scenarios.
const hero = (...classes: [string, number, string?][]) => {
  const c = blankCharacter();
  c.classes = classes.map(([classId, level, sub]) => ({ classId, level, subclassId: sub ?? null, hpRolls: [] }));
  c.base = { str: 15, dex: 13, con: 13, int: 15, wis: 13, cha: 17 };
  c.hp.current = derive(c).hpMax.value;
  return c;
};
const pool = (c: Character, id: string) => derive(c).resources.find(r => r.id === id)!;
const item = (c: Character, id: string) => c.inventory.push({
  uid: id, baseId: id, magicId: null, custom: null, equipped: true, attuned: false, qty: 1,
});

describe("MX · multiclass states and payments · 2014", () => {

  it("MX-11 · first Unarmored Defense only, including its own shield restriction", () => {
    for (const [first, second] of [["monk", "barbarian"], ["barbarian", "monk"]]) {
      const c = hero([first, 1], [second, 1]);
      c.base.con = 17; // DEX +2, WIS +2, CON +4
      const sub = first === "monk";
      const s = derive(c);
      expect(s.features.filter(f => f.feature.id.endsWith("unarmored-defense")).map(f => f.classId)).toEqual([first]);
      expect(s.ac.value).toBe(sub ? 14 : 16);
      item(c, "shield");
      expect(derive(c).ac.value).toBe(sub ? 14 : 18);
      c.inventory[0].equipped = false;
      expect(derive(c).ac).toEqual(s.ac);
    }
  });

  it("MX-12 · each third-caster rounds down separately in a shared slot pool", () => {
    const c = hero(["fighter", 4, "eldritch-knight"], ["rogue", 4, "arcane-trickster"]);
    const s = derive(c);
    expect([s.level, s.prof.value]).toEqual([8, 3]);
    expect(s.slots.slice(0, 3)).toEqual([3, 0, 0]);
    expect(s.casting.map(k => [k.classId, k.list, k.maxLevel, k.cantrips, k.known])).toEqual([
      ["fighter", "wizard", 1, 2, 4], ["rogue", "wizard", 1, 3, 4],
    ]);
    expect(s.pact).toBeNull();
  });

  it("MX-16 · qualifying Pact Magic leaves a lone subclass caster’s three I slots", () => {
    const c = hero(["fighter", 4, "eldritch-knight"]);
    c.base.cha = 11;
    expect(cannotAddClass(c, derive(c), "warlock")).toBeTruthy();
    expect(() => advance(c, "warlock")).toThrow();
    c.base.cha = 12;
    const next = advance(c, "warlock");
    next.classes[1].subclassId = "fiend";
    expect(applyLevel(c, next, derive(c), derive(next))).toBe(true);
    const s = derive(c);
    expect(s.slots.slice(0, 3)).toEqual([3, 0, 0]);
    expect(s.pact).toEqual({ count: 1, level: 1 });
    expect(s.level).toBe(5);
  });

  it("MX-18 · two level-six drafts diverge and only the accepted one survives", () => {
    const c = hero(["bard", 4, "lore"], ["warlock", 1, "fiend"]);
    const original = structuredClone(c);
    const bard = advance(c, "bard");
    const warlock = advance(c, "warlock");
    expect(pool(bard, "bardic-inspiration")).toMatchObject({ max: 4, die: "к8", reset: "short" });
    expect(derive(bard).slots.slice(0, 4)).toEqual([4, 3, 2, 0]);
    expect(derive(bard).pact).toEqual({ level: 1, count: 1 });
    expect(pool(warlock, "bardic-inspiration")).toMatchObject({ max: 4, die: "к6", reset: "long" });
    expect(derive(warlock).slots.slice(0, 4)).toEqual([4, 3, 0, 0]);
    expect(derive(warlock).pact).toEqual({ level: 1, count: 2 });
    expect(c).toEqual(original);
    const before = derive(c);
    expect(applyLevel(c, bard, before, derive(bard))).toBe(true);
    expect(applyLevel(c, warlock, before, derive(warlock))).toBe(false);
    expect(c.classes.map(e => e.level)).toEqual([5, 1]);
    expect(derive(c).pact).toEqual({ level: 1, count: 1 });
    expect(derive(c).features.some(e => e.feature.id === "eldritch-invocations")).toBe(false);
  });
});
