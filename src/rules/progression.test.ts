import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { blankCharacter } from "./character";
import { derive } from "./derive";

describe("class progression", () => {
  for (const cls of catalog.classList) {
    it(`derives ${cls.name} with every subclass through level 20`, () => {
      for (const id of cls.subclasses) {
        const sub = catalog.subclasses[id];
        const c = blankCharacter();
        let previous = 0;
        for (let level = 1; level <= 20; level++) {
          c.classes = [{ classId: cls.id, level, subclassId: level >= sub.levels[0].level ? id : null, hpRolls: [] }];
          const sheet = derive(c);
          const label = `${id} ${level}`;
          expect(sheet.level, label).toBe(level);
          expect(sheet.prof.value, label).toBe(2 + Math.floor((level - 1) / 4));
          expect(sheet.hpMax.value, label).toBeGreaterThan(previous);
          previous = sheet.hpMax.value;
          const values = [sheet.ac.value, sheet.speed.value, ...sheet.slots, ...sheet.resources.map((r) => r.max),
            ...sheet.casting.flatMap((k) => [k.attack.value, k.dc.value, k.maxLevel])];
          expect(values.every(Number.isFinite), label).toBe(true);
          expect(sheet.warnings.filter((w) => w.text.includes("Не удалось посчитать")), label).toEqual([]);
        }
      }
    });
  }

  it("a low hit die roll still adds at least 1 HP after the Constitution modifier", () => {
    const c = blankCharacter();
    c.base.con = 6;
    c.hpMethod = "rolled";
    const first = derive(c).hpMax.value;
    c.classes[0].level = 2;
    c.classes[0].hpRolls = [null, 1];
    expect(derive(c).hpMax.value).toBe(first + 1);
  });

  it("ordinary choices and out-of-list IDs cannot grant unrelated class features", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "ranger", level: 1, subclassId: null, hpRolls: [] }];
    c.choices["favored-enemy-1-type"] = ["rage"];
    expect(derive(c).features.some(({ feature }) => feature.id === "rage")).toBe(false);
    c.classes[0].classId = "fighter";
    c.choices["fighter-fighting-style"] = ["rage"];
    expect(derive(c).features.some(({ feature }) => feature.id === "rage")).toBe(false);
  });
});
