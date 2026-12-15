import { afterEach, describe, expect, it, vi } from "vitest";
import { blankCharacter } from "../rules/character";
import { calc, derive } from "../rules/derive";
import { dice, parseDice } from "../rules/dice";
import { useStore } from "../state/store";
import { rollCheck, rollDamage } from "./roll";

const original = useStore.getState();
afterEach(() => useStore.setState(original));

describe("rollCheck context", () => {
  it("rolls one die after cancellation and records both reasons in the result", () => {
    const pushRoll = vi.fn();
    useStore.setState({ rollMode: "advantage", pushRoll });
    const c = blankCharacter();
    c.exhaustion = 3;
    c.conditions = ["poisoned"];
    const result = rollCheck("Spell attack", calc([{ label: "INT", value: 3 }]), { context: { character: c, sheet: derive(c), kind: "attack", ability: "int" }, note: "Test note" });
    expect(result.mode).toBe("normal");
    expect(result.rolls).toHaveLength(1);
    expect(pushRoll).toHaveBeenCalledOnce();
    const saved = pushRoll.mock.calls[0][0];
    expect(saved.faces).toHaveLength(1);
    expect(saved.note).toContain("Test note");
    expect(saved.note).toContain("Истощение");
    expect(saved.note).toContain("Отравление");
    expect(saved.note).toContain("отменяют");
  });
});

describe("Brutal Critical damage", () => {
  it("doubles the base dice and adds the critical extra die once", () => {
    const pushRoll = vi.fn();
    useStore.setState({ pushRoll });
    const result = rollDamage("Greataxe", parseDice("1d12+3"), { crit: true, criticalExtra: dice(1, 12), maxDice: true });
    expect(result.terms).toEqual([{ d: 12, sign: 1, rolls: [12, 12, 12] }]);
    expect(result.flat).toBe(3);
    expect(result.total).toBe(39);
    expect(pushRoll.mock.calls[0][0].crit).toBe(true);
    expect(pushRoll.mock.calls[0][0].faces).toHaveLength(3);
  });

  it("ignores the critical extra die on an ordinary hit", () => {
    const pushRoll = vi.fn();
    useStore.setState({ pushRoll });
    const result = rollDamage("Greataxe", parseDice("1d12+3"), { criticalExtra: dice(1, 12), maxDice: true });
    expect(result.terms).toEqual([{ d: 12, sign: 1, rolls: [12] }]);
    expect(result.total).toBe(15);
    expect(pushRoll.mock.calls[0][0].faces).toHaveLength(1);
  });
});
