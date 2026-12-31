import { describe, expect, it } from "vitest";
import { blankCharacter } from "../rules/character";
import { derive } from "../rules/derive";
import { assignGroup, editedElsewhere, expiredBuild, finishEditing, overLevel, rollAbilityGroup } from "./Editor.model";

describe("Личная правка", () => {
  it("growth-17 · remove exactly one lowest die and assign equal groups by index", () => {
    expect(rollAbilityGroup([1, 1, 5, 6])).toEqual({ faces: [1, 1, 5, 6], dropped: 0, value: 12 });
    const assigned = assignGroup(assignGroup({}, "str", 0), "dex", 1);
    expect(assigned).toEqual({ str: 0, dex: 1 });
    expect(assignGroup(assigned, "str", 1)).toEqual({ str: 1, dex: 0 });
    expect(assignGroup(assigned, "con", 0)).toEqual({ con: 0, dex: 1 });
  });

  it("growth-13 · decline leaves the original alone, acceptance clears only mechanical leftovers", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "fighter", level: 4, subclassId: "champion", hpRolls: [] }];
    c.asi["fighter:4"] = { kind: "asi", abilities: { str: 2 } };
    c.base.con = 14;
    c.hp.current = 31;
    c.hitDiceUsed = { 10: 4 };
    const draft = structuredClone(c);
    draft.classes[0].level = 3;
    c.notes = "Вылечить попутчика.";
    c.money.gp = 38;
    const original = structuredClone(c);
    expect(expiredBuild(draft, derive(draft)).summary).toContain("Улучшение");
    expect(original).toEqual(c);
    finishEditing(c, draft, false);
    expect(c.classes[0].level).toBe(3);
    expect(derive(c).scores.str.value).toBe(derive(original).scores.str.value - 2);
    expect(c.asi).toEqual({});
    expect(c.notes).toBe(original.notes);
    expect(c.money.gp).toBe(38);
    expect(c.hitDiceUsed[10]).toBe(3);
    expect(c.hp.current).toBe(28);
  });

  it("refuses a draft of another character", () => {
    const c = blankCharacter();
    const original = structuredClone(c);
    expect(finishEditing(c, { ...c, id: "other", name: "Чужой герой" }, false)).toBeUndefined();
    expect(c).toEqual(original);
  });

  it("at the table the hits, the expenses and the items of the last minute are safe, twice in a row", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "wizard", level: 5, subclassId: "evocation", hpRolls: [] }];
    c.base.con = 14;
    c.hp.current = 32;
    const draft = structuredClone(c), live = structuredClone(c);
    draft.base.con = 16;
    draft.name = "Мира";
    Object.assign(live, { exhaustion: 4, slotsUsed: [3, 1, 0, 0, 0, 0, 0, 0, 0], money: { ...c.money, gp: 9 },
      inventory: [{ uid: "1", baseId: "club", magicId: null, custom: null, equipped: true, attuned: false, qty: 1 }] });
    live.hp.current = 9;
    expect(editedElsewhere(c, draft, live)).toBe(false);
    for (let i = 0; i < 2; i++) {
      finishEditing(live, draft, false);
      // Exhaustion 4 halves the maximum: 32 → 16, 37 → 18.
      expect(live.hp.current).toBe(11);
      expect(live).toMatchObject({ name: "Мира", base: { con: 16 }, exhaustion: 4, slotsUsed: [3, 1, 0, 0, 0, 0, 0, 0, 0], money: { gp: 9 }, inventory: [{ uid: "1" }] });
      expect(editedElsewhere(c, draft, live)).toBe(false);
    }
    live.raceId = "elf";
    expect(editedElsewhere(c, draft, live)).toBe(true);
  });

  it("a level above the one the GM has given locks the editor, a trade of levels does not", () => {
    const c = blankCharacter(), career = (...levels: [string, number][]) =>
      ({ ...c, classes: levels.map(([classId, level]) => ({ classId, level, subclassId: null, hpRolls: [] })) });
    expect(overLevel(career(["rogue", 5], ["fighter", 1]), 5)).toBe(true);
    expect(overLevel(career(["rogue", 4], ["fighter", 1]), 5)).toBe(false);
    expect(overLevel(career(["rogue", 3]), 5)).toBe(false);
    expect(overLevel(career(["rogue", 20]))).toBe(false);
  });
});

it("Вестник бури. Среда до нового уровня варвара, смена класса и откат уровня. XGE RU, с. 14", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "barbarian", level: 6, subclassId: "storm-herald", hpRolls: [] }];
  const draft = structuredClone(c);
  draft.profiles = { warrior: { terrain: "sea" } };
  c.profiles = { warrior: { bonds: ["sword"] } };
  finishEditing(c, draft, false);
  expect(c.profiles.warrior).toEqual({ terrain: "sea", terrainLevel: 6, bonds: ["sword"] });
  const change = structuredClone(c);
  change.profiles!.warrior!.terrain = "desert";
  change.name = "Арка";
  finishEditing(c, change, false);
  expect(c.name).toBe("Арка");
  expect(c.profiles.warrior?.terrain).toBe("sea");
  change.classes.push({ classId: "fighter", level: 1, subclassId: null, hpRolls: [] });
  finishEditing(c, change, false);
  expect(c.profiles.warrior?.terrain).toBe("sea");
  change.classes[0].level = 7;
  finishEditing(c, change, false);
  expect(c.profiles.warrior).toMatchObject({ terrain: "desert", terrainLevel: 7 });
  const previous = structuredClone(c);
  change.classes[0].level = 6;
  change.profiles!.warrior!.terrain = "tundra";
  finishEditing(c, change, false);
  expect(c.profiles.warrior).toMatchObject({ terrain: "desert", terrainLevel: 6 });
  const concurrent = structuredClone(c);
  concurrent.profiles!.warrior!.terrain = "sea";
  expect(editedElsewhere(previous, change, concurrent)).toBe(true);
  change.classes[0].subclassId = "berserker";
  finishEditing(c, change, false);
  expect(c.profiles.warrior).toEqual({ bonds: ["sword"] });
});
