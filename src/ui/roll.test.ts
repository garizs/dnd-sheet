import { afterEach, describe, expect, it, vi } from "vitest";
import { blankCharacter } from "../rules/character";
import { calc, derive } from "../rules/derive";
import { dice, parseDice } from "../rules/dice";
import { useStore } from "../state/store";
import { installTableRolls, rollCheck, rollDamage, rollFree, type TableRollResult } from "./roll";
import { healCharacter } from "../rules/vitals";

const original = useStore.getState();
let disconnect: (() => void) | undefined;
afterEach(() => {
  disconnect?.();
  disconnect = undefined;
  useStore.setState(original);
});

describe("rollCheck context", () => {
  it("rolls one die after cancellation and records both reasons in the result", () => {
    const pushRoll = vi.fn();
    useStore.setState({ rollMode: "advantage", pushRoll });
    const c = blankCharacter();
    c.exhaustion = 3;
    c.conditions = ["poisoned"];
    const result = rollCheck("Spell attack", calc([{ label: "INT", value: 3 }]), { context: { character: c, sheet: derive(c), kind: "attack", ability: "int" }, note: "Test note" });
    expect(result?.mode).toBe("normal");
    expect(result?.rolls).toHaveLength(1);
    expect(pushRoll).toHaveBeenCalledOnce();
    const saved = pushRoll.mock.calls[0][0];
    expect(saved.faces).toHaveLength(1);
    expect(saved.note).toContain("Test note");
    expect(saved.note).toContain("Истощение");
    expect(saved.note).toContain("Отравлен");
    expect(saved.note).toContain("отменяют");
  });
});

describe("mixed weapon damage", () => {
  it.each([false, true])("separates equal dice and flat bonuses on one roll (crit %s)", crit => {
    const factor = crit ? 2 : 1;
    const result = rollDamage("Кинжал", parseDice("1d6+3"), {
      crit, maxDice: true, damageType: "piercing", criticalExtra: dice(1, 6),
      extraDamage: [{ expr: parseDice("3d6+2"), label: "психическая энергия" }, { expr: parseDice("4"), label: "огонь" }],
    });
    const base = (factor + Number(crit)) * 6 + 3;
    const psychic = factor * 18 + 2;
    expect(result?.total).toBe(base + psychic + 4);
    const { lastRoll, history } = useStore.getState();
    expect(history).toHaveLength(1);
    expect(lastRoll?.damageType).toBeUndefined();
    expect(lastRoll?.parts).toEqual([
      { label: `колющий · ${factor + Number(crit)}к6 + 3`, value: base },
      { label: `психическая энергия · ${factor * 3}к6 + 2`, value: psychic },
      { label: "огонь · 4", value: 4 },
    ]);
  });
});

describe("Brutal Critical damage", () => {
  it("doubles the base dice and adds the critical extra die once", () => {
    const pushRoll = vi.fn();
    useStore.setState({ pushRoll });
    const result = rollDamage("Greataxe", parseDice("1d12+3"), { crit: true, criticalExtra: dice(1, 12), maxDice: true });
    expect(result?.terms).toEqual([{ d: 12, sign: 1, rolls: [12, 12, 12] }]);
    expect(result?.flat).toBe(3);
    expect(result?.total).toBe(39);
    expect(pushRoll.mock.calls[0][0].crit).toBe(true);
    expect(pushRoll.mock.calls[0][0].faces).toHaveLength(3);
  });

  it("ignores the critical extra die on an ordinary hit", () => {
    const pushRoll = vi.fn();
    useStore.setState({ pushRoll });
    const result = rollDamage("Greataxe", parseDice("1d12+3"), { criticalExtra: dice(1, 12), maxDice: true });
    expect(result?.terms).toEqual([{ d: 12, sign: 1, rolls: [12] }]);
    expect(result?.total).toBe(15);
    expect(pushRoll.mock.calls[0][0].faces).toHaveLength(1);
  });
});

function connect() {
  const request = vi.fn<Parameters<typeof installTableRolls>[0]["request"]>();
  disconnect = installTableRolls({ request });
  return request;
}

describe("table rolls", () => {
  // PHB 2014 pp. 173, 194. The chosen physical face determines a critical hit.
  it.each([
    { natural: 17, bonus: 3, total: 20, crit: false, fumble: false },
    { natural: 20, bonus: -1, total: 19, crit: true, fumble: false },
    { natural: 1, bonus: -1, total: 0, crit: false, fumble: true },
  ])("keeps the physical d20 face $natural with modifier $bonus", ({ natural, bonus, total, crit, fumble }) => {
    const request = connect();
    const onResult = vi.fn();
    const onHit = { label: "Урон", run: vi.fn() };
    useStore.setState({ rollMode: "advantage" });
    rollCheck("Атака", calc([{ label: "Сила", value: bonus }]), { onHit, onResult });
    expect(useStore.getState().lastRoll).toBeNull();
    const resolve = request.mock.calls[0]![2];
    resolve({ kind: "physical", total, natural });
    resolve({ kind: "physical", total, natural });
    expect(onResult).toHaveBeenCalledExactlyOnceWith({
      rolls: [natural], kept: natural, bonus, total, crit, fumble, mode: "advantage",
    });
    const { lastRoll, rollMode } = useStore.getState();
    expect(rollMode).toBe("normal");
    expect(lastRoll).toMatchObject({ total, crit, fumble, followUp: onHit, dice: expect.stringContaining("Физический бросок") });
    expect(lastRoll?.faces).toBeUndefined();
  });

  it("records a signed physical sum once, preserving follow-up effects without fabricating faces", () => {
    const request = connect();
    const onResult = vi.fn();
    rollDamage("Урон", parseDice("2d6-4"), { damageType: "fire", onResult });
    expect(onResult).not.toHaveBeenCalled();
    const resolve = request.mock.calls[0]![2];
    resolve({ kind: "physical", total: -1 });
    resolve({ kind: "physical", total: -1 });
    expect(onResult).toHaveBeenCalledExactlyOnceWith({ kind: "physical", total: -1 });
    const { history } = useStore.getState();
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ total: -1, damageType: "fire", dice: expect.stringContaining("2к6") });
    expect(history[0]?.faces).toBeUndefined();
  });

  it("rejects a missing or mismatched physical face, impossible sums and stale manual replies", () => {
    const request = connect();
    const onResult = vi.fn();
    const bonus = calc([{ label: "Сила", value: 3 }]);
    for (const result of [{ total: 20 }, { total: 20, natural: 20 }, { total: 24, natural: 21 }, { total: 7.5, natural: 4.5 }]) {
      rollCheck("Атака", bonus, { onResult });
      request.mock.lastCall![2]({ kind: "physical", ...result });
    }
    rollDamage("Урон", dice(2, 6), { onResult });
    request.mock.lastCall![2]({ kind: "physical", total: 13 });
    rollCheck("Атака", bonus, { onResult });
    disconnect!();
    request.mock.lastCall![2]({ kind: "physical", total: 20, natural: 17 });
    expect(onResult).not.toHaveBeenCalled();
    expect(useStore.getState().history).toHaveLength(0);
    expect(rollCheck("Атака", bonus, { onResult })?.rolls).toHaveLength(1);
    expect(onResult).toHaveBeenCalledOnce();
  });

  it("waits for the server and preserves attack riders, critical range and the dropped face", () => {
    const request = connect();
    useStore.setState({ rollMode: "advantage" });
    const onHit = { label: "Урон", run: vi.fn() };
    const riders = [{ id: "sneak", label: "Дополнительный урон" }];
    const onResult = vi.fn();
    const r = rollCheck("Атака", calc([{ label: "Сила", value: 3 }]), { critFrom: 19, onHit, riders, onResult });
    expect(r).toBeUndefined();
    expect(useStore.getState().lastRoll).toBeNull();
    expect(onResult).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledWith("1d20+3", "advantage", expect.any(Function), { title: "Атака" });
    const resolve = request.mock.calls[0]![2];
    const reply: TableRollResult = {
      kind: "digital", formula: "1d20+3", mode: "advantage", total: 22, natural: 19,
      groups: [{ sign: 1, values: [4, 19], dropped: 0 }, { sign: 1, values: [3] }],
    };
    resolve(reply);
    resolve(reply);
    expect(onResult).toHaveBeenCalledExactlyOnceWith({
      bonus: 3, mode: "advantage", rolls: [4, 19], kept: 19, crit: true, fumble: false, total: 22,
    });
    const { lastRoll, history, rollMode } = useStore.getState();
    expect(rollMode).toBe("normal");
    expect(history).toEqual([lastRoll]);
    expect(lastRoll).toMatchObject({
      label: "Атака", total: 22, crit: true, followUp: onHit, riders,
      faces: [{ d: 20, v: 4, dropped: true }, { d: 20, v: 19, dropped: false }],
    });
    lastRoll?.followUp?.run(!!lastRoll.crit, ["sneak"]);
    expect(onHit.run).toHaveBeenCalledWith(true, ["sneak"]);
  });

  it("tells the window what is thrown and whether anybody else can be meant", () => {
    const request = connect(), about = () => request.mock.lastCall![3];
    rollDamage("Зелье лечения", parseDice("2d4+2"), { effectKind: "heal", self: true });
    expect(about()).toEqual({ title: "Зелье лечения", self: true });
    rollDamage("Зелье лечения", parseDice("2d4+2"), { effectKind: "heal" });
    expect(about()).toEqual({ title: "Зелье лечения" });
    // Loose dice are called by their formula, and the window shows it anyway.
    rollFree(parseDice("2d6+3"));
    expect(about()).toEqual({});
    rollFree(parseDice("1d6"), "Эффект · Посох");
    expect(about()).toEqual({ title: "Эффект · Посох" });
  });

  it("applies contextual disadvantage and negative modifiers before requesting a save", () => {
    const request = connect();
    const c = blankCharacter();
    c.exhaustion = 3;
    rollCheck("Спасбросок", calc([{ label: "ТЕЛ", value: -1 }]), {
      context: { character: c, sheet: derive(c), kind: "save" },
    });
    expect(request).toHaveBeenCalledWith("1d20-1", "disadvantage", expect.any(Function), { title: "Спасбросок" });
    request.mock.calls[0]![2]({
      kind: "digital", formula: "1d20-1", mode: "disadvantage", total: 0, natural: 1,
      groups: [{ sign: 1, values: [1, 18], dropped: 1 }, { sign: -1, values: [1] }],
    });
    expect(useStore.getState().lastRoll).toMatchObject({ total: 0, fumble: true, note: expect.stringContaining("Истощение") });
  });

  it("sends critical dice once and reconstructs signed free rolls without treating modifiers as dice", () => {
    const request = connect();
    const onResult = vi.fn();
    rollDamage("Урон", parseDice("1d12+3"), { crit: true, criticalExtra: dice(1, 12), damageType: "fire", onResult });
    expect(request).toHaveBeenCalledWith("3d12+3", "normal", expect.any(Function), { title: "Урон" });
    request.mock.calls[0]![2]({
      kind: "digital", formula: "3d12+3", mode: "normal", total: 12,
      groups: [{ sign: 1, values: [2, 4, 3] }, { sign: 1, values: [3] }],
    });
    expect(onResult).toHaveBeenCalledWith({ terms: [{ d: 12, sign: 1, rolls: [2, 4, 3] }], flat: 3, total: 12 });
    expect(useStore.getState().lastRoll).toMatchObject({ total: 12, damageType: "fire", crit: true });
    rollFree(parseDice("1к8-1к4-2"));
    expect(request).toHaveBeenLastCalledWith("1d8-1d4-2", "normal", expect.any(Function), {});
    request.mock.calls[1]![2]({
      kind: "digital", formula: "1d8-1d4-2", mode: "normal", total: 2,
      groups: [{ sign: 1, values: [5] }, { sign: -1, values: [1] }, { sign: -1, values: [2] }],
    });
    expect(useStore.getState().lastRoll).toMatchObject({
      total: 2, faces: [{ d: 8, v: 5, negative: false }, { d: 4, v: 1, negative: true }],
    });
    expect(rollFree(parseDice("5"))?.total).toBe(5);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each<TableRollResult>([
    { kind: "digital", formula: "1d6", mode: "normal", total: 4, groups: [{ sign: 1, values: [4] }] },
    { kind: "physical", total: 4 },
  ])("offers self-healing only after the server confirms a $kind roll", (reply) => {
    const request = connect();
    const c = blankCharacter();
    useStore.setState({ chars: { [c.id]: c } });
    const heal=vi.fn((roll:{total:number})=>healCharacter(c,derive(c),roll.total));
    rollDamage("Лечение",dice(1,6),{self:true,effectKind:"heal",onResult:heal});
    expect(useStore.getState().lastRoll).toBeNull();
    expect(heal).not.toHaveBeenCalled();
    expect(c.hp.current).toBe(0);
    request.mock.calls[0]![2](reply);
    expect(useStore.getState().lastRoll).toMatchObject({total:4,effectKind:"heal"});
    expect(heal).toHaveBeenCalledOnce();
    expect(c.hp.current).toBe(4);
  });

  it("discards stale replies after remount and never replaces failed requests with a local roll", () => {
    const request = connect();
    const closeFirst = disconnect!;
    const onResult = vi.fn();
    const reply: TableRollResult = { kind: "digital", formula: "1d6", mode: "normal", total: 5, groups: [{ sign: 1, values: [5] }] };
    rollDamage("Урон", dice(1, 6), { onResult });
    disconnect = installTableRolls({ request });
    closeFirst();
    request.mock.calls[0]![2](reply);
    rollDamage("Урон", dice(1, 6), { onResult });
    request.mock.calls[1]![2]({ ...reply, total: 7 });
    expect(useStore.getState().notice?.text).toContain("не на тот бросок");
    request.mockImplementationOnce(() => { throw new Error("Нет связи"); });
    rollDamage("Урон", dice(1, 6), { onResult });
    expect(useStore.getState().notice?.text).toContain("Нет связи");
    expect(useStore.getState().history).toHaveLength(0);
    expect(onResult).not.toHaveBeenCalled();
    disconnect();
    expect(rollDamage("Урон", dice(1, 6), { maxDice: true, onResult })?.total).toBe(6);
    expect(onResult).toHaveBeenCalledOnce();
  });
});
