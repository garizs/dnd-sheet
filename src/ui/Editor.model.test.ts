import { describe, expect, it } from "vitest";
import { blankCharacter } from "../rules/character";
import { derive } from "../rules/derive";
import { assignGroup, expiredBuild, finishEditing, rollAbilityGroup } from "./Editor.model";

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
});
