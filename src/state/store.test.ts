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
  const { useStore } = await import("./store");
  return { useStore, getItem, setItem, value: () => value, enableWrites: () => { failWrite = false; } };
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
