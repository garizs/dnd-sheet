import { describe, expect, it } from "vitest";
import { blankCharacter } from "./character";
import { availableSlots, concentrationDC, divineSmiteDice, isStable, resolveConcentrationSave, resolveDeathSave, setRage, spendSlot, stabilize, takeDamage } from "./combat";
import { derive } from "./derive";
import { rollExpr } from "./dice";
import { attackStep, newTurn } from "./turn";
import { undoChanges } from "./undo";
import { actCards } from "./acts";
import { ACTS } from "../data/acts";
import { applyCard, blocked } from "../ui/Acts";
import { useStore } from "../state/store";

// PHB 2014 pp. 7, 203. The 2014 DC has no upper cap.
it.each([[1, 10], [20, 10], [21, 10], [22, 11], [101, 50]])("sets concentration DC for %i damage to %i", (damage, dc) => {
  expect(concentrationDC(damage)).toBe(dc);
});

describe("2014 death saving throws and stabilization", () => {
  // PHB 2014 pp. 197–198. Mirrors the authoritative table's boundary cases.
  it.each([[17, 43, 0], [17, 44, 3], [0, 1, 1], [0, 23, 1], [0, 24, 3]])(
    "takes %i HP and 3 temp through %i damage to %i failures", (current, damage, fail) => {
      const c = blankCharacter();
      c.hp.current = current;
      c.hp.temp = 3;
      if (!current) stabilize(c);
      takeDamage(c, damage, 24);
      expect(c.hp.current).toBe(0);
      expect(c.hp.temp).toBe(Math.max(0, 3 - damage));
      expect(c.deathSaves.fail).toBe(fail);
      expect(isStable(c)).toBe(false);
    },
  );
  it("the third success resets both counters and damage then causes only one new failure", () => {
    const c = blankCharacter();
    c.deathSaves = { ok: 2, fail: 2 };
    resolveDeathSave(c, 10);
    expect(c.deathSaves).toEqual({ ok: 0, fail: 0, stable: true });
    resolveDeathSave(c, 1);
    expect(c.deathSaves.fail).toBe(0);
    takeDamage(c, 1, 20);
    expect(isStable(c)).toBe(false);
    expect(c.deathSaves.fail).toBe(1);
  });

  it("Medicine stabilization and old saves with three successes both clear old failures", () => {
    const c = blankCharacter();
    c.deathSaves = { ok: 1, fail: 2 };
    stabilize(c);
    expect(c.deathSaves).toEqual({ ok: 0, fail: 0, stable: true });
    c.deathSaves = { ok: 3, fail: 2 };
    takeDamage(c, 1, 20);
    expect(c.deathSaves.fail).toBe(1);
  });

  it("temporary hit points at zero do not prevent a failure or loss of stability", () => {
    const c = blankCharacter();
    c.hp.temp = 10;
    stabilize(c);
    takeDamage(c, 1, 20);
    expect(c.hp.temp).toBe(9);
    expect(c.deathSaves.fail).toBe(1);
    expect(isStable(c)).toBe(false);
  });

  it("critical damage at zero causes two failures and massive damage kills outright", () => {
    const c = blankCharacter();
    takeDamage(c, 1, 20, true);
    expect(c.deathSaves.fail).toBe(2);
    c.hp.current = 5;
    c.concentration = "bless";
    takeDamage(c, 25, 20);
    expect(c.deathSaves.fail).toBe(3);
    expect(c.concentration).toBeNull();
  });

  it("natural 20 restores 1 HP, resets saves and removes stability", () => {
    const c = blankCharacter();
    c.deathSaves = { ok: 1, fail: 2 };
    resolveDeathSave(c, 20);
    expect(c.hp.current).toBe(1);
    expect(c.deathSaves).toEqual({ ok: 0, fail: 0 });
  });
});

describe("2014 Flurry of Blows", () => {
  function monk() {
    const c = blankCharacter();
    c.hp.current = 20;
    c.classes = [{ classId: "monk", level: 5, subclassId: null, hpRolls: [] }];
    const sheet = derive(c);
    return { c, sheet, card: actCards(c, sheet, ACTS).find((a) => a.key === "flurry-of-blows")! };
  }

  it("does not open a Flurry if the monk was knocked out during the Attack action", () => {
    const { c, card } = monk();
    c.turn = { action: "Атака", attacks: 2 };
    c.hp.current = 0;
    expect(blocked(card, c, derive(c))).toContain("без сознания");
    expect(c.used.ki).toBeUndefined();
    expect(c.turn.bonus).toBeUndefined();
  });

  it("requires a completed Attack action, not Dodge or a single attack of Extra Attack", () => {
    const { c, sheet, card } = monk();
    expect(blocked(card, c, sheet)).toMatch(/Атака/);
    c.turn = { action: "Уклонение" };
    expect(blocked(card, c, sheet)).toMatch(/Атака/);
    c.turn = {};
    attackStep(c.turn, 2, "weapon");
    expect(blocked(card, c, sheet)).toMatch(/Атака/);
    attackStep(c.turn, 2, "weapon");
    expect(blocked(card, c, sheet)).toBeNull();
    c.turn.action = "Атака, Уклонение";
    expect(blocked(card, c, sheet)).toMatch(/Атака/);
    c.turn.action = "Атака";
    c.turn.outsideTurn = true;
    expect(blocked(card, c, sheet)).toMatch(/Атака/);
  });

  it("spends one ki and grants exactly two unarmed strikes; weapon rolls leave them intact", () => {
    const { c, sheet, card } = monk();
    c.turn = { action: "Атака", attacks: 2 };
    useStore.setState({ chars: { [c.id]: c } });
    applyCard(c, sheet, card);
    const applied = structuredClone(useStore.getState().chars[c.id]);
    expect(applied.used.ki).toBe(1);
    expect(applied.turn!.pool).toMatchObject({ left: 2, kind: "unarmed" });
    expect(attackStep(applied.turn!, 2, "weapon").from).toBe("none");
    expect(applied.turn!.pool!.left).toBe(2);
    expect(attackStep(applied.turn!, 2, "unarmed").from).toBe("pool");
    expect(attackStep(applied.turn!, 2, "unarmed").from).toBe("pool");
    expect(attackStep(applied.turn!, 2, "unarmed").from).toBe("none");
  });
});

describe("2014 Divine Smite", () => {
  it.each([[1, 2], [2, 3], [3, 4], [4, 5], [5, 5], [9, 5]])("uses the actual level %i slot for %i d8", (level, count) => {
    expect(divineSmiteDice(level).dice).toEqual([{ n: count, d: 8 }]);
    expect(divineSmiteDice(level, true).dice).toEqual([{ n: count + 1, d: 8 }]);
  });

  it("doubles all damage dice on a critical hit, including the undead/fiend bonus", () => {
    expect(rollExpr(divineSmiteDice(4, true), { crit: true, maxDice: true }).total).toBe(96);
  });

  it("chooses an explicit slot source and level, including Pact Magic, and cannot spend an exhausted slot", () => {
    const c = blankCharacter();
    c.classes = [
      { classId: "paladin", level: 5, subclassId: null, hpRolls: [] },
      { classId: "warlock", level: 5, subclassId: null, hpRolls: [] },
    ];
    const sheet = derive(c);
    c.slotsUsed[0] = sheet.slots[0];
    const slots = availableSlots(c, sheet);
    expect(slots.some((s) => s.source === "spell" && s.level === 1)).toBe(false);
    const pact = slots.find((s) => s.source === "pact")!;
    expect(pact.level).toBe(3);
    expect(spendSlot(c, sheet, pact)).toBe(true);
    expect(c.pactUsed).toBe(1);
    expect(c.slotsUsed[1]).toBe(0);
    const regular = slots.find((s) => s.source === "spell" && s.level === 2)!;
    expect(spendSlot(c, sheet, regular)).toBe(true);
    expect(c.slotsUsed[1]).toBe(1);
    c.pactUsed = sheet.pact!.count;
    expect(spendSlot(c, sheet, pact)).toBe(false);
  });
});

describe("undo preserves later combat changes", () => {
  it("starting rage by toggle or ability ends concentration, and ability undo preserves later damage", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "barbarian", level: 5, subclassId: null, hpRolls: [] }];
    c.hp.current = 20;
    c.concentration = "bless";
    setRage(c, true);
    expect(c.concentration).toBeNull();
    setRage(c, false);
    c.concentration = "bless";
    const sheet = derive(c);
    const rage = actCards(c, sheet, ACTS).find((a) => a.key === "rage")!;
    useStore.setState({ chars: { [c.id]: c } });
    applyCard(c, sheet, rage);
    expect(useStore.getState().chars[c.id].concentration).toBeNull();
    expect(useStore.getState().chars[c.id].toggles.rage).toBe(true);
    const undo = useStore.getState().notice!.action!.run;
    useStore.getState().update(c.id, (x) => takeDamage(x, 4, 20));
    undo();
    expect(useStore.getState().chars[c.id].concentration).toBe("bless");
    expect(useStore.getState().chars[c.id].toggles.rage).toBe(false);
    expect(useStore.getState().chars[c.id].hp.current).toBe(16);
  });
  it("a failed concentration save ends concentration and can be undone without healing damage", () => {
    const c = blankCharacter();
    c.hp.current = 20;
    c.concentration = "bless";
    takeDamage(c, 6, 20);
    expect(resolveConcentrationSave(c, 10, 10)).toBe(false);
    const before = structuredClone(c);
    expect(resolveConcentrationSave(c, 9, 10)).toBe(true);
    expect(c.concentration).toBeNull();
    const after = structuredClone(c);
    takeDamage(c, 2, 20);
    undoChanges(c, before, after);
    expect(c.concentration).toBe("bless");
    expect(c.hp.current).toBe(12);
  });
  it("undoing a new turn restores the old turn without reverting subsequent damage or notes", () => {
    const c = blankCharacter();
    c.hp.current = 20;
    c.turn = { action: "Атака", attacks: 2, bonus: "Шквал ударов" };
    const before = structuredClone(c);
    newTurn(c);
    const after = structuredClone(c);
    takeDamage(c, 6, 20);
    c.notes = "Поздняя заметка";
    undoChanges(c, before, after);
    expect(c.hp.current).toBe(14);
    expect(c.notes).toBe("Поздняя заметка");
    expect(c.turn).toEqual(before.turn);
  });

  it("undoing an ability refunds its resource and keeps later damage and other resource uses", () => {
    const c = blankCharacter();
    c.hp.current = 20;
    const before = structuredClone(c);
    c.used.ki = 1;
    c.turn = { bonus: "Шквал ударов", pool: { label: "Шквал ударов", left: 2, kind: "unarmed" } };
    const after = structuredClone(c);
    takeDamage(c, 6, 20);
    c.used.ki += 1;
    c.turn.reaction = "Отражение снарядов";
    undoChanges(c, before, after);
    expect(c.hp.current).toBe(14);
    expect(c.used.ki).toBe(1);
    expect(c.turn.reaction).toBe("Отражение снарядов");
    expect(c.turn.bonus).toBeUndefined();
  });

  it("does not overwrite an economy slot used again after the undoable operation", () => {
    const c = blankCharacter();
    c.turn = { action: "Атака", attacks: 2 };
    const before = structuredClone(c);
    newTurn(c);
    const after = structuredClone(c);
    c.turn!.action = "Уклонение";
    undoChanges(c, before, after);
    expect(c.turn!.action).toBe("Уклонение");
  });
});
