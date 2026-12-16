import { afterEach, describe, expect, it, vi } from "vitest";
import { blankCharacter } from "../rules/character";
import { SAVE_KEY } from "./saves";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

async function loadStore(initial: string | null = null, options: { readFails?: boolean; writeFails?: boolean } = {}) {
  let value = initial;
  let failWrite = options.writeFails;
  const getItem = vi.fn(() => { if (options.readFails) throw new Error("SecurityError"); return value; });
  const setItem = vi.fn((_key: string, data: string) => { if (failWrite) throw new Error("QuotaExceededError"); value = data; });
  vi.stubGlobal("window", { localStorage: { getItem, setItem } });
  vi.resetModules();
  const { useStore, installTableSession, commitTableResources } = await import("./store");
  return { useStore, installTableSession, commitTableResources, getItem, setItem, value: () => value, enableWrites: () => { failWrite = false; } };
}

describe("store persistence boundary", () => {
  it("rejects invalid single-hero imports atomically and leaves saved data intact", async () => {
    const hero = blankCharacter();
    const initial = JSON.stringify({ state: { chars: { [hero.id]: hero } } });
    const env = await loadStore(initial);
    expect(() => env.useStore.getState().importFile('{"v":1,"classes":[null]}')).toThrow();
    expect(() => env.useStore.getState().importCharacter({ v: 1, classes: [null] })).toThrow();
    expect(Object.values(env.useStore.getState().chars)).toEqual([hero]);
    expect(env.value()).toBe(initial);
    expect(env.setItem).not.toHaveBeenCalled();
  });
  it("starts safely with a damaged current hero and retains the quarantine after later edits", async () => {
    const broken = { v: 1, classes: [null] };
    const env = await loadStore(JSON.stringify({ state: { chars: { broken }, currentId: "broken" } }));
    expect(env.useStore.getState().currentId).toBeNull();
    expect(env.useStore.getState().quarantined[0].raw).toEqual(broken);
    expect(env.setItem).not.toHaveBeenCalled();
    env.useStore.getState().createCharacter();
    const saved = JSON.parse(env.value()!);
    expect(saved.state.quarantined[0].raw).toEqual(broken);
    expect(Object.values(saved.state.chars)).toHaveLength(1);
  });
  it("adds imported heroes with fresh IDs without replacing an existing hero", async () => {
    const hero = blankCharacter();
    const env = await loadStore(JSON.stringify({ state: { chars: { [hero.id]: hero } } }));
    env.useStore.getState().importFile(JSON.stringify(hero));
    const heroes = Object.values(env.useStore.getState().chars);
    expect(heroes).toHaveLength(2);
    expect(new Set(heroes.map((c) => c.id)).size).toBe(2);
    expect(env.useStore.getState().chars[hero.id]).toEqual(hero);
  });
  it("keeps changes in memory on quota failure and lets the user retry", async () => {
    const env = await loadStore(null, { writeFails: true });
    const id = env.useStore.getState().createCharacter();
    expect(env.useStore.getState().chars[id]).toBeDefined();
    expect(env.useStore.getState().storageError).toContain("Не удалось сохранить");
    expect(env.value()).toBeNull();
    env.enableWrites();
    env.useStore.getState().retrySave();
    expect(env.useStore.getState().storageError).toBeNull();
    expect(JSON.parse(env.value()!).state.chars[id]).toBeDefined();
    expect(env.setItem).toHaveBeenLastCalledWith(SAVE_KEY, expect.any(String));
  });
  it("never overwrites unreadable storage, including on explicit save retry", async () => {
    const env = await loadStore("inaccessible precious data", { readFails: true });
    env.useStore.getState().createCharacter();
    env.useStore.getState().retrySave();
    expect(Object.values(env.useStore.getState().chars)).toHaveLength(1);
    expect(env.useStore.getState().storageReadBlocked).toBe(true);
    expect(env.setItem).not.toHaveBeenCalled();
    expect(env.value()).toBe("inaccessible precious data");
  });
});

describe("table session", () => {
  it.each([false, true])("persists inspiration changing from %s only after confirmation and allows offline edits", async (initial) => {
    const hero = { ...blankCharacter(), id: "one", inspiration: initial };
    const env = await loadStore(JSON.stringify({ state: { currentId: hero.id, chars: { one: hero } } }));
    const { update, chars } = env.useStore.getState();
    const change = vi.fn();
    const disconnect = env.installTableSession({ id: hero.id, read: () => chars.one, change });
    update(hero.id, (x) => { x.inspiration = !x.inspiration; });
    const confirmed = { ...hero, inspiration: !initial };
    expect(change).toHaveBeenCalledExactlyOnceWith(hero, confirmed);
    expect(env.setItem).not.toHaveBeenCalled();
    expect(env.useStore.getState().chars.one.inspiration).toBe(initial);
    const saved = env.commitTableResources(chars.one, confirmed)!;
    expect(saved.inspiration).toBe(!initial);
    expect(env.commitTableResources(saved, confirmed)).toBe(saved);
    expect(env.setItem).toHaveBeenCalledOnce();
    disconnect();

    const offline = await loadStore(env.value());
    expect(offline.useStore.getState().chars.one.inspiration).toBe(!initial);
    offline.useStore.getState().update(hero.id, (x) => { x.inspiration = !x.inspiration; });
    expect(JSON.parse(offline.value()!).state.chars.one.inspiration).toBe(initial);
  });

  it("persists only the selected hero's confirmed resources across an unclean shutdown", async () => {
    const hero = { ...blankCharacter(), id: "one", notes: "Секрет на телефоне" };
    const reserve = { ...blankCharacter(), id: "two", notes: "Другой персонаж" };
    const env = await loadStore(JSON.stringify({ state: { currentId: hero.id, chars: { one: hero, two: reserve } } }));
    const local = env.useStore.getState().chars.one;
    const projection = structuredClone(local);
    projection.hp = { current: 6, temp: 1, maxOverride: 13 };
    projection.slotsUsed[1] = 2;
    projection.pactUsed = 1;
    projection.used.ki = 2;
    projection.concentration = "darkness";
    projection.concentrationSlot = 2;
    projection.conditions = ["prone"];
    projection.turn = { action: "Действие", reaction: null, bonus: null };
    Object.assign(projection, { notes: "НЕ ЗАПИСЫВАТЬ", key: "secret", self: "seat" });
    const change = vi.fn();
    const disconnect = env.installTableSession({ id: hero.id, read: () => projection, change });
    const next = env.commitTableResources(local, projection)!;
    expect(next).not.toBe(local);
    expect(next).toMatchObject({ id: "one", hp: projection.hp, notes: hero.notes, slotsUsed: projection.slotsUsed, used: { ki: 2 } });
    expect(next).not.toHaveProperty("turn");
    expect(next).not.toHaveProperty("key");
    expect(next).not.toHaveProperty("self");
    expect(env.commitTableResources(next, projection)).toBe(next);
    expect(env.setItem).toHaveBeenCalledTimes(1);
    expect(change).not.toHaveBeenCalled();
    projection.hp.current = 1;
    projection.slotsUsed[1] = 0;
    projection.used.ki = 0;
    expect(next.hp.current).toBe(6);
    expect(next.slotsUsed[1]).toBe(2);
    expect(next.used.ki).toBe(2);
    disconnect();
    const restart = await loadStore(env.value());
    expect(restart.useStore.getState().chars.one).toEqual(next);
    expect(restart.useStore.getState().chars.two).toEqual(reserve);
    expect(restart.setItem).not.toHaveBeenCalled();
  });

  it("ignores late views for the wrong hero, previous document or unbound session", async () => {
    const hero = { ...blankCharacter(), id: "one" };
    const reserve = { ...blankCharacter(), id: "two" };
    const env = await loadStore(JSON.stringify({ state: { currentId: hero.id, chars: { one: hero, two: reserve } } }));
    const { chars, select, remove } = env.useStore.getState();
    const next = { ...hero, hp: { ...hero.hp, current: 3 } };
    const open = () => env.installTableSession({ id: hero.id, read: () => next, change: vi.fn() });
    const disconnect = open();
    expect(env.commitTableResources(chars.one, reserve)).toBeUndefined();
    expect(env.commitTableResources({ ...chars.one }, next)).toBeUndefined();
    expect(env.setItem).not.toHaveBeenCalled();
    select(reserve.id);
    expect(env.commitTableResources(chars.one, next)).toBeUndefined();
    expect(env.commitTableResources(chars.two, { ...next, id: reserve.id })).toBeUndefined();
    select(hero.id);
    disconnect();
    expect(env.commitTableResources(chars.one, next)).toBeUndefined();
    open();
    expect(env.commitTableResources(chars.one, next)).toBeDefined();
    expect(env.commitTableResources(chars.one, hero)).toBeUndefined();
    const latest = env.useStore.getState().chars.one;
    expect(latest.hp.current).toBe(3);
    remove(hero.id);
    expect(env.commitTableResources(latest, hero)).toBeUndefined();
    expect(env.useStore.getState().chars).toEqual({ two: reserve });
  });

  it("keeps the confirmed snapshot in memory on quota failure and retries without a second spend", async () => {
    const hero = { ...blankCharacter(), id: "one" };
    const initial = JSON.stringify({ state: { currentId: hero.id, chars: { one: hero } } });
    const env = await loadStore(initial, { writeFails: true });
    const local = env.useStore.getState().chars.one;
    const projection = { ...local, used: { ki: 1 } };
    const change = vi.fn();
    env.installTableSession({ id: hero.id, read: () => projection, change });
    env.commitTableResources(local, projection);
    expect(env.useStore.getState().storageError).toBeTruthy();
    expect(env.useStore.getState().chars.one.used.ki).toBe(1);
    expect(env.value()).toBe(initial);
    env.enableWrites();
    env.useStore.getState().retrySave();
    expect(env.useStore.getState().storageError).toBeNull();
    expect(JSON.parse(env.value()!).state.chars.one.used.ki).toBe(1);
    expect(change).not.toHaveBeenCalled();
  });

  it("does not replace another tab's newer heroes while receiving a table update or retrying it", async () => {
    const hero = { ...blankCharacter(), id: "one" };
    const env = await loadStore(JSON.stringify({ state: { currentId: hero.id, chars: { one: hero } } }));
    const local = env.useStore.getState().chars.one;
    const projection = { ...local, hp: { ...local.hp, current: 3 } };
    const disconnect = env.installTableSession({ id: hero.id, read: () => projection, change: vi.fn() });
    const newer = JSON.stringify({ state: { currentId: hero.id, chars: { one: hero, two: blankCharacter() } } });
    env.setItem(SAVE_KEY, newer);
    env.setItem.mockClear();
    env.commitTableResources(local, projection);
    expect(env.useStore.getState().storageError).toContain("в другом окне");
    expect(env.useStore.getState().chars.one.hp.current).toBe(3);
    disconnect();
    env.useStore.getState().select(null);
    env.useStore.getState().retrySave();
    expect(env.useStore.getState().storageError).toContain("в другом окне");
    expect(env.value()).toBe(newer);
    expect(env.setItem).not.toHaveBeenCalled();
  });

  it("always reads the latest confirmed resources and keeps both snapshots separate from local data", async () => {
    const hero = blankCharacter();
    const initial = JSON.stringify({ state: { chars: { [hero.id]: hero } } });
    const env = await loadStore(initial);
    const local = env.useStore.getState().chars[hero.id];
    const projected = { ...local, hp: { ...local.hp, current: 11 } };
    const read = vi.fn(() => projected);
    const change = vi.fn();
    env.installTableSession({ id: hero.id, read, change });
    const { update } = env.useStore.getState();
    update(hero.id, (draft) => { draft.hp.current -= 3; draft.slotsUsed[1]++; });
    const [before, after] = change.mock.calls[0];
    expect(before).toEqual(projected);
    expect(after.hp.current).toBe(8);
    expect(after.slotsUsed[1]).toBe(1);
    expect(before.slotsUsed[1]).toBe(0);
    before.slotsUsed[1] = 2;
    expect(after.slotsUsed[1]).toBe(1);
    projected.hp.current = 6;
    update(hero.id, (draft) => { draft.hp.current--; });
    expect(read).toHaveBeenCalledTimes(2);
    expect(change.mock.calls[1][0].hp.current).toBe(6);
    expect(change.mock.calls[1][1].hp.current).toBe(5);
    expect(before.hp.current).toBe(11);
    expect(env.useStore.getState().chars[hero.id]).toBe(local);
    expect(local).toEqual(hero);
    expect(env.setItem).not.toHaveBeenCalled();
    expect(env.value()).toBe(initial);
  });

  it("keeps other heroes local and ignores stale cleanup after a remount with the same session", async () => {
    const hero = { ...blankCharacter(), id: "hero" };
    const other = { ...blankCharacter(), id: "other" };
    const env = await loadStore(JSON.stringify({ state: { chars: { hero, other } } }));
    const session = { id: hero.id, read: () => hero, change: vi.fn() };
    const stale = env.installTableSession(session);
    const close = env.installTableSession(session);
    stale();
    const { update } = env.useStore.getState();
    update(hero.id, (x) => { x.hp.current = 6; });
    update(other.id, (x) => { x.name = "Друид"; });
    expect(session.change).toHaveBeenCalledTimes(1);
    expect(JSON.parse(env.value()!).state.chars.hero).toEqual(hero);
    expect(JSON.parse(env.value()!).state.chars.other.name).toBe("Друид");
    close();
    close();
    update(hero.id, (x) => { x.hp.current++; });
    expect(JSON.parse(env.value()!).state.chars.hero.hp.current).toBe(1);
    expect(session.change).toHaveBeenCalledTimes(1);
  });

  it("blocks recursive updates during read, mutation and dispatch, even if dispatch closes the session", async () => {
    const hero = { ...blankCharacter(), id: "hero" };
    const env = await loadStore(JSON.stringify({ state: { chars: { hero } } }));
    const { update } = env.useStore.getState();
    const nested = vi.fn();
    const recurse = () => update(hero.id, nested);
    const change = vi.fn(() => { recurse(); close(); recurse(); });
    const close = env.installTableSession({ id: hero.id, read: () => { recurse(); return hero; }, change });
    update(hero.id, recurse);
    expect(change).toHaveBeenCalledTimes(1);
    expect(nested).not.toHaveBeenCalled();
    expect(env.setItem).not.toHaveBeenCalled();
    update(hero.id, nested);
    expect(nested).toHaveBeenCalledTimes(1);
  });

  it("reports errors without falling back to local edits and allows recovery after a disconnect", async () => {
    const hero = { ...blankCharacter(), id: "hero" };
    const env = await loadStore(JSON.stringify({ state: { chars: { hero } } }));
    const read = vi.fn(() => hero).mockImplementationOnce(() => { throw new Error("Связь потеряна"); });
    const change = vi.fn().mockImplementationOnce(() => { throw new Error("Ход завершён"); });
    env.installTableSession({ id: hero.id, read, change });
    const attempt = () => env.useStore.getState().update(hero.id, (x) => { x.hp.temp = 3; });
    attempt();
    expect(env.useStore.getState().notice?.text).toContain("Связь потеряна");
    expect(change).not.toHaveBeenCalled();
    attempt();
    expect(env.useStore.getState().notice?.text).toContain("Ход завершён");
    attempt();
    expect(change).toHaveBeenCalledTimes(2);
    expect(change.mock.calls[1][1].hp.temp).toBe(3);
    expect(env.useStore.getState().chars.hero).toEqual(hero);
    expect(env.setItem).not.toHaveBeenCalled();
  });

  it("rejects the wrong character or a session replaced while editing", async () => {
    const hero = { ...blankCharacter(), id: "hero" };
    const env = await loadStore(JSON.stringify({ state: { chars: { hero } } }));
    const change = vi.fn();
    const { update } = env.useStore.getState();
    const session = { id: hero.id, read: () => hero, change };
    env.installTableSession({ ...session, read: () => blankCharacter() });
    const mut = vi.fn();
    update(hero.id, mut);
    expect(mut).not.toHaveBeenCalled();
    env.installTableSession(session);
    update(hero.id, (x) => { x.id = "other"; });
    update(hero.id, () => { env.installTableSession(session); });
    expect(change).not.toHaveBeenCalled();
    expect(env.setItem).not.toHaveBeenCalled();
  });
});
