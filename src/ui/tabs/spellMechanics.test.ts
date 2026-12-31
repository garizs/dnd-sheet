import { expect, test } from "vitest";
import { catalog } from "../../data/catalog";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { spellSummary } from "./spellMechanics";

function hero(classId: string, level: number, ability: "wis" | "int" | "str", score: number) {
  const c = blankCharacter();
  c.classes = [{ classId, level }] as typeof c.classes;
  c.base[ability] = score;
  return derive(c);
}
const formulas = (id: string, sheet: ReturnType<typeof hero>, classId: string) =>
  spellSummary(catalog.spells[id], sheet, classId).effects.map(e => e.formula);

test("лечение показывает модификатор героя числом, а не буквами из данных (PHB 230)", () => {
  expect(formulas("cure-wounds", hero("cleric", 1, "wis", 16), "cleric")).toEqual(["1d8 + 3"]);
  expect(formulas("cure-wounds", hero("cleric", 1, "wis", 10), "cleric")).toEqual(["1d8"]);
  expect(formulas("cure-wounds", hero("cleric", 1, "wis", 8), "cleric")).toEqual(["1d8 − 1"]);
});
test("без класса заклинателя строка говорит словом", () => {
  expect(formulas("cure-wounds", hero("barbarian", 1, "str", 16), "cleric")).toEqual(["1d8 + модификатор"]);
});
test("урон заговора берётся по уровню героя (PHB 242)", () => {
  expect(formulas("fire-bolt", hero("wizard", 1, "int", 16), "wizard")).toEqual(["1d10"]);
  expect(formulas("fire-bolt", hero("wizard", 12, "int", 16), "wizard")).toEqual(["3d10"]);
});
