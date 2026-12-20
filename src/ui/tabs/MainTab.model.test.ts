import { describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "../../rules/character";
import { derive } from "../../rules/derive";
import { questionTarget, passiveCheck, skillOrder } from "./MainTab.model";

function monk(): Character {
  return {
    ...blankCharacter(),
    classes: [{ classId: "monk", level: 5, subclassId: "open-hand", hpRolls: [] }],
    base: { str: 11, dex: 13, con: 13, int: 9, wis: 15, cha: 9 },
    asi: { "monk:4": { kind: "asi", abilities: { dex: 2 } } },
    skills: ["acrobatics", "insight"],
  };
}

describe("Лист", () => {
  it("сортирует по значениям, сохраняя порядок характеристик при равенстве", () => {
    const c = monk();
    expect(skillOrder(derive(c))).toEqual(["dex", "wis", "con", "str", "int", "cha"]);
    c.base.cha = 10;
    expect(skillOrder(derive(c))).toEqual(["dex", "wis", "con", "str", "cha", "int"]);
  });

  it("не повторяет бонус навыка и не суммирует одинаковые помехи", () => {
    const c = monk();
    const sheet = derive(c);
    expect(passiveCheck(c, sheet, "insight").result.value).toEqual(16);
    for (const [adv, dis, score] of [[false, false, 13], [true, false, 18], [false, true, 8], [true, true, 13]] as const) {
      expect(passiveCheck(c, sheet, "perception", adv, dis).result.value).toEqual(score);
    }
    c.conditions = ["poisoned"];
    c.exhaustion = 1;
    const dis = passiveCheck(c, derive(c), "perception", false, true);
    expect(dis.reasons).toHaveLength(2);
    expect(dis.result.value).toBe(8);
    const cancelled = passiveCheck(c, derive(c), "perception", true);
    expect(cancelled.cancelled).toBe(true);
    expect(cancelled.result.value).toBe(13);
  });

  it("ведёт к источнику умения, отдельно к улучшению характеристик", () => {
    const c = monk();
    c.asi = {};
    const sheet = derive(c);
    expect(sheet.warnings.map(w => questionTarget(w.text, sheet))).toEqual([
      { type: "feature", id: "monk-starting-tools" }, { type: "editor" },
    ]);
    c.choices = { "monk-starting-tools#0": ["flute"] };
    expect(derive(c).warnings.map(w => questionTarget(w.text, sheet))).toEqual([{ type: "editor" }]);
  });
});
