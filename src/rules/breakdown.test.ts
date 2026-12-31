import { expect, it } from "vitest";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { gearItem } from "./itemGear";

const rows = (calc: { parts: { label: string; value: number }[] }) => calc.parts.map(p => p.label + " " + p.value);

// PHB 2014, с. 14, 144, 174–175, 179.
it("Число героя раскладывается на характеристику, мастерство и вещи", () => {
  const c = blankCharacter();
  Object.assign(c, { classes: [{ classId: "rogue", subclassId: null, level: 5, hpRolls: [] }], skills: ["stealth", "perception"], raceId: "halfling" });
  Object.assign(c.base, { str: 10, dex: 16, wis: 14 });
  c.choices["expertise"] = [];
  const dex = derive(c).mods.dex;
  const s = derive(c);
  expect(rows(s.saves.dex.calc)).toEqual(["Модификатор ЛОВ " + dex, "Бонус мастерства 3"]);
  expect(rows(s.saves.wis.calc)).toEqual(["Модификатор МДР 2"]);
  expect(rows(s.skills.stealth.calc)).toEqual(["Модификатор ЛОВ " + dex, "Бонус мастерства 3"]);
  expect(rows(s.initiative)).toEqual(["Модификатор ЛОВ " + dex]);
  expect(rows(s.passive.perception)).toEqual(["Базовое значение 10", "Внимательность 5"]);
  expect(rows(s.ac)).toEqual(["Базовое значение 10", "Модификатор ЛОВ " + dex]);
  // Среднему доспеху Ловкость прибавляет не больше 2, щит идёт своей строкой.
  c.inventory = [{ ...gearItem("scale-mail"), equipped: true }, { ...gearItem("shield"), equipped: true }];
  expect(rows(derive(c).ac)).toEqual(["Чешуйчатый доспех 14", "Модификатор ЛОВ 2", "Щит 2"]);
  // PHB 78. Защита без доспехов монаха называет себя сама.
  c.classes = [{ classId: "monk", subclassId: null, level: 5, hpRolls: [] }];
  c.inventory = [];
  const monk = derive(c).ac;
  expect(monk.parts[0].label).not.toBe("Базовое значение");
  expect(monk.parts.reduce((n, p) => n + p.value, 0)).toBe(monk.value);
});
