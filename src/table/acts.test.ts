import { afterEach, describe, expect, it, vi } from "vitest";
import { ACTS } from "../data/acts";
import { actCards } from "../rules/acts";
import { blankCharacter, type Character } from "../rules/character";
import { availableSlots } from "../rules/combat";
import { derive } from "../rules/derive";
import { installTableSession, useStore } from "../state/store";
import { applyCard, blocked } from "../ui/Acts";
import { combatAttacks } from "../ui/tabs/CombatTab";
import { installTableActs } from "./bridge";
import { installTableRolls } from "./rolls";

const initial = useStore.getState();
const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanup.splice(0)) close();
  useStore.setState(initial);
});

function connect(c: Character, local = structuredClone(c)) {
  useStore.setState({ chars: { [local.id]: local }, currentId: local.id });
  const send = vi.fn<Parameters<typeof installTableActs>[0]>();
  const change = vi.fn();
  const read = vi.fn(() => c);
  const disconnect = installTableActs(send);
  cleanup.push(disconnect, installTableSession({ id: c.id, read, change }));
  const sheet = derive(c);
  const cards = actCards(c, sheet, ACTS);
  const smite = vi.fn<Parameters<typeof combatAttacks>[3]>();
  return { send, change, disconnect, read, sheet, cards, smite, ...combatAttacks(c, sheet, cards, smite) };
}

describe("table abilities", () => {
  it("checks confirmed resources and sends only the card id, then requests dice once on acceptance", () => {
    const c = blankCharacter();
    const local = structuredClone(c);
    local.turn = { bonus: "Уже потрачено" };
    local.used["second-wind"] = 1;
    const { sheet, cards, send, change } = connect(c, local);
    const request = vi.fn<Parameters<typeof installTableRolls>[0]["request"]>();
    cleanup.push(installTableRolls({ request }));
    const card = cards.find((k) => k.key === "second-wind")!;
    applyCard(c, sheet, card);
    expect(send).toHaveBeenCalledExactlyOnceWith({ kind: "abilities", cards: [{ id: card.id }] }, expect.any(Function));
    expect(request).not.toHaveBeenCalled();
    expect(useStore.getState().notice).toBeNull();
    const confirm = send.mock.calls[0][1];
    confirm({});
    confirm({});
    expect(request).toHaveBeenCalledExactlyOnceWith("1d10+1", "normal", expect.any(Function));
    expect(change).not.toHaveBeenCalled();
    expect(useStore.getState().chars[c.id]).toBe(local);
    expect(c.used["second-wind"]).toBeUndefined();
    expect(useStore.getState().notice).toBeNull();
  });

  it("rejects a spent use even if the offline copy has a full counter", () => {
    const c = blankCharacter();
    const { sheet, cards, read, send } = connect(c);
    const latest = structuredClone(c);
    latest.used["second-wind"] = 1;
    read.mockReturnValue(latest);
    applyCard(c, sheet, cards.find((k) => k.key === "second-wind")!);
    expect(send).not.toHaveBeenCalled();
    expect(useStore.getState().lastRoll).toBeNull();
  });

  it("enforces shared per-turn counters, including Action Surge with a remaining charge", () => {
    const c = blankCharacter();
    c.classes[0].level = 17;
    const { sheet, cards, send } = connect(c);
    const surge = cards.find((k) => k.addsAction)!;
    c.turn = { once: { [surge.key]: 1 } };
    expect(blocked(surge, c, sheet)).toMatch(/уже было/);
    applyCard(c, sheet, surge);
    expect(send).not.toHaveBeenCalled();
    c.turn = {};
    applyCard(c, sheet, surge);
    expect(send).toHaveBeenCalledOnce();
    send.mock.calls[0][1]({});
    expect(c.turn).toEqual({});
    expect(useStore.getState().notice).toBeNull();
  });

  it("never falls back to a local spend or undo when a request fails or the registration changes", () => {
    const c = blankCharacter();
    const { sheet, cards, send, disconnect, change } = connect(c);
    const wind = cards.find((k) => k.key === "second-wind")!;
    send.mockImplementationOnce(() => { throw new Error("Связь потеряна"); });
    applyCard(c, sheet, wind);
    expect(useStore.getState().notice?.text).toContain("Связь потеряна");
    expect(useStore.getState().notice?.action).toBeUndefined();
    const remount = installTableActs(send);
    cleanup.push(remount);
    disconnect();
    applyCard(c, sheet, wind);
    expect(send).toHaveBeenCalledTimes(2);
    remount();
    send.mock.calls[1][1]({});
    expect(useStore.getState().lastRoll).toBeNull();
    expect(change).not.toHaveBeenCalled();
  });
});

describe("table attacks", () => {
  it("uses the confirmed pool, then batches on-hit cards before rolling damage", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "monk", level: 5, subclassId: "open-hand", hpRolls: [] }];
    c.turn = { pool: { label: "Шквал ударов", left: 1, kind: "unarmed" } };
    const { sheet, cards, send, attack, change } = connect(c);
    attack(sheet.attacks.find((a) => a.uid === "unarmed")!);
    expect(send).toHaveBeenCalledExactlyOnceWith({ kind: "attack", attackId: "unarmed" }, expect.any(Function));
    expect(useStore.getState().lastRoll).toBeNull();
    send.mock.calls[0][1]({ from: "pool" });
    const roll = useStore.getState().lastRoll!;
    expect(roll.note).toContain("Шквал ударов");
    const ids = [cards.find((k) => k.key === "stunning-strike")!.id, cards.find((k) => k.on === "hit-pool-unarmed")!.id];
    expect(roll.riders?.map((r) => r.id)).toEqual(expect.arrayContaining(ids));
    roll.followUp!.run(false, ids);
    expect(send.mock.calls[1][0]).toEqual({ kind: "abilities", cards: ids.map((id) => ({ id })) });
    expect(useStore.getState().lastRoll).toBe(roll);
    send.mock.calls[1][1]({});
    expect(useStore.getState().lastRoll?.label).toContain("Урон");
    expect(useStore.getState().notice).toBeNull();
    expect(change).not.toHaveBeenCalled();
    expect(c.turn.pool?.left).toBe(1);
  });

  it.each(["spell", "pact"] as const)("uses the chosen %s slot and rechecks the projection before Divine Smite", (source) => {
    const c = blankCharacter();
    c.classes = [
      { classId: "paladin", level: 5, subclassId: null, hpRolls: [] },
      { classId: "warlock", level: 5, subclassId: null, hpRolls: [] },
    ];
    const local = structuredClone(c);
    local.pactUsed = 2;
    local.slotsUsed = [...derive(c).slots];
    const { sheet, send, attack, smite, finishDamage, read, change } = connect(c, local);
    attack(sheet.attacks[0]);
    send.mock.calls[0][1]({ from: "action", n: 2 });
    const roll = useStore.getState().lastRoll!;
    expect(roll.note).toContain("Атака 2 из 2");
    expect(roll.riders?.find((r) => r.id === "divine-smite#0")?.disabled).toBe(false);
    roll.followUp!.run(true, ["divine-smite#0"]);
    const hit = smite.mock.calls[0][0]!;
    const slot = availableSlots(c, sheet).find((s) => s.source === source && s.level >= 2)!;
    read.mockReturnValueOnce(local);
    finishDamage(hit, slot);
    expect(send).toHaveBeenCalledOnce();
    expect(useStore.getState().lastRoll).toBe(roll);
    finishDamage(hit, slot, true);
    expect(send.mock.calls[1][0]).toEqual({ kind: "abilities", cards: [{ id: "divine-smite#0", slot: source === "pact" ? "pact" : slot.level }] });
    expect(useStore.getState().lastRoll).toBe(roll);
    send.mock.calls[1][1]({});
    const damage = useStore.getState().lastRoll!;
    expect(damage.crit).toBe(true);
    expect(damage.faces?.filter((f) => f.d === 8)).toHaveLength((slot.level + 2) * 2);
    expect(change).not.toHaveBeenCalled();
    expect(useStore.getState().chars[c.id]).toBe(local);
  });

  it("discards stale follow-ups and keeps normal offline attacks available after disconnect", () => {
    const c = blankCharacter();
    const { sheet, attack, send } = connect(c);
    attack(sheet.attacks[0]);
    send.mock.calls[0][1]({ from: "action", n: 1 });
    const last = useStore.getState().lastRoll!;
    for (const close of cleanup.splice(0)) close();
    last.followUp!.run(false, []);
    expect(useStore.getState().lastRoll).toBe(last);
    attack(sheet.attacks[0]);
    expect(useStore.getState().chars[c.id].turn?.attacks).toBe(1);
    useStore.getState().lastRoll!.followUp!.run(false, []);
    expect(useStore.getState().lastRoll!.label).toContain("Урон");
  });
});
