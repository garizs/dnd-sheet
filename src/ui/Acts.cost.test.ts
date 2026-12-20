import { expect, it } from "vitest";
import { blankCharacter } from "../rules/character";
import type { ActCard } from "../rules/acts";
import { derive } from "../rules/derive";
import { abilityReceipt, blocked, costText, spendCost } from "./Acts";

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

it("names a temporary slot when the ordinary bank at that level is empty", () => {
  const c = blankCharacter();
  c.classes = [{classId:"sorcerer",level:3,subclassId:"draconic",hpRolls:[]}];
  c.resourceEffects = {createdSlots:[0,1,0,0,0,0,0,0,0]};
  c.slotsUsed[1] = 2;
  const k = {...card, id:"test:slot", key:"test:slot", cost:{slot:2,label:"Ячейка II"}};
  expect(spendCost(c, derive(c), k)).toBe("созданная ячейка 2 уровня");
  expect(c.slotsUsed[1]).toBe(2);
  expect(c.resourceEffects.createdSlots?.[1]).toBe(0);
});

it("shows the actual spend before applying a card with a variable-cost rule", () => {
  const c = blankCharacter();
  const k = { ...card, key: "flexible-casting-creating-spell-slots",
    cost: { res: "sorcery-points", n: 2, label: "2–7 ед. чародейства", left: 6, max: 6 } };
  expect(costText(k)).toContain("кнопка спишет 2, остальное вручную");
  expect(spendCost(c, derive(c), k)).toContain("2 из запаса");
  expect(c.used["sorcery-points"]).toBe(2);
});

it("reports the actual last charge once when an ability and a resource have the same name", () => {
  const before = blankCharacter();
  const after = structuredClone(before);
  const name = "Оружие дыхания";
  const k = { ...card, key: "trait:breath-weapon", name,
    cost: { res: "breath-weapon", n: 1, label: name, left: 1, max: 1 } };
  const spent = spendCost(after, derive(before), k);
  expect(abilityReceipt(k, spent, before, after)).toBe("1/1 → 0/1");
  expect(abilityReceipt(k, "1 ци", before, after)).toBe("−1 ци");
  for (const change of [{n:0}, {unlimited:true}]) {
    const free = {...k, cost: {...k.cost, ...change}};
    expect(abilityReceipt(free, name, before, before)).toBeNull();
  }
});
