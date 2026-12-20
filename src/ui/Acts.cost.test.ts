import { expect, it } from "vitest";
import { blankCharacter } from "../rules/character";
import type { ActCard } from "../rules/acts";
import { derive } from "../rules/derive";
import { blocked, costText, spendCost } from "./Acts";

const card: ActCard = {
  key: "eldritch-smite", id: "eldritch-smite", name: "Мистическая кара", source: "XGE",
  economy: "none", level: 5, cost: { slot: 1, label: "ячейка колдуна" },
  summary: "", desc: [], stats: [],
};

it("uses only a pact slot for Eldritch Smite even with normal slots left", () => {
  const c = blankCharacter();
  c.hp.current = 20;
  c.classes = [
    { classId: "wizard", level: 5, subclassId: "evocation", hpRolls: [] },
    { classId: "warlock", level: 5, subclassId: "fiend", hpRolls: [] },
  ];
  const sheet = derive(c);
  const other = [...c.slotsUsed];
  c.pactUsed = sheet.pact!.count - 1;
  expect(blocked(card, c, sheet)).toBeNull();
  expect(spendCost(c, sheet, card)).toBe("ячейка колдуна 3 уровня");
  expect(c.pactUsed).toBe(sheet.pact!.count);
  expect(blocked(card, c, sheet)).toBe("нет ячеек колдуна");
  expect(spendCost(c, sheet, card)).toBeNull();
  expect(c.slotsUsed).toEqual(other);
});

it("shows the actual spend before applying a card with a variable-cost rule", () => {
  const c = blankCharacter();
  const k = { ...card, key: "flexible-casting-creating-spell-slots",
    cost: { res: "sorcery-points", n: 2, label: "2–7 ед. чародейства", left: 6, max: 6 } };
  expect(costText(k)).toContain("кнопка спишет 2, остальное вручную");
  expect(spendCost(c, derive(c), k)).toContain("2 из запаса");
  expect(c.used["sorcery-points"]).toBe(2);
});
