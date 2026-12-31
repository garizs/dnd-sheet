import { afterEach, describe, expect, it, vi } from "vitest";
import { blankCharacter } from "../rules/character";
import { heroSupplement } from "../table/heroSupplement";
import { heroProfile } from "../table/profile";
import { SAVE_KEY } from "./saves";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

async function loadStore(initial: string | null = null, options: { readFails?: boolean; writeFails?: boolean } = {}) {
  let value = initial;
  let failWrite = options.writeFails;
  const getItem = vi.fn(() => { if (options.readFails) throw new Error("SecurityError"); return value; });
  const setItem = vi.fn((_key: string, data: string) => { if (failWrite) throw new Error("QuotaExceededError"); value = data; });
  vi.stubGlobal("window", { localStorage: { getItem, setItem } });
  vi.resetModules();
  const store = await import("./store");
  return { ...store, getItem, setItem, value: () => value, enableWrites: () => { failWrite = false; } };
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

describe("who rolls away from the table", () => {
  it.each([[true, false], [true, true], [false, false]])("is remembered after a reload and for another hero: %s, %s", async (physicalDice, ownTotals) => {
    const one = { ...blankCharacter(), id: "one" }, two = { ...blankCharacter(), id: "two" };
    const env = await loadStore(JSON.stringify({ state: { currentId: "one", chars: { one, two } } }));
    // A save made before the setting existed: the sheet rolls, and the save is not written over.
    expect(env.useStore.getState()).toMatchObject({ physicalDice: false, ownTotals: false });
    expect(env.setItem).not.toHaveBeenCalled();
    env.useStore.setState({ physicalDice, ownTotals });
    env.useStore.getState().select("two");
    expect(env.useStore.getState()).toMatchObject({ currentId: "two", physicalDice, ownTotals });
    const again = await loadStore(env.value());
    expect(again.useStore.getState()).toMatchObject({ currentId: "two", physicalDice, ownTotals });
    again.useStore.getState().select(null);
    again.useStore.getState().select("one");
    expect(again.useStore.getState()).toMatchObject({ currentId: "one", physicalDice, ownTotals });
  });
  it("falls back to the sheet when the saved setting is damaged", async () => {
    const env = await loadStore(JSON.stringify({ state: { chars: {}, physicalDice: "yes", ownTotals: 1 } }));
    expect(env.useStore.getState()).toMatchObject({ physicalDice: false, ownTotals: false });
  });
});

describe("the hero of a table", () => {
  const thing = (uid: string, notes?: string) => ({ uid, baseId: "longsword", magicId: null, custom: null, qty: 1, equipped: false, attuned: false, ...(notes && { notes }) });
  const saved = (env: Awaited<ReturnType<typeof loadStore>>) => JSON.parse(env.value()!).state;

  it("lives in the memory: neither he nor his rolls get into the storage, and the other heroes go on", async () => {
    const reserve = { ...blankCharacter(), id: "two", name: "Запасной" };
    const env = await loadStore(JSON.stringify({ state: { currentId: null, chars: { two: reserve } } }));
    const now = () => env.useStore.getState();
    env.seatHero({ ...blankCharacter(), id: "one", name: "Мира со стола" });
    now().select("one");
    now().pushRoll({ label: "Бросок Миры", dice: "к20", parts: [], total: 17 });
    now().writeNotes("one", "Дневник Миры");
    now().update("two", c => { c.name = "Друид"; });
    expect(now().chars.one).toMatchObject({ name: "Мира со стола", notes: "Дневник Миры" });
    expect(saved(env).chars).toEqual({ two: expect.objectContaining({ name: "Друид" }) });
    expect(saved(env).currentId).toBeNull();
    expect(env.value()).not.toMatch(/Мира|Миры/);
    env.leaveTable();
    expect(now()).toMatchObject({ seated: null, currentId: null });
    expect(Object.keys(now().chars)).toEqual(["two"]);
  });

  it("covers the one of this device with the same number and leaves him as he was", async () => {
    const home = { ...blankCharacter(), id: "one", name: "Мира", notes: "Дома", hp: { current: 9, temp: 0, maxOverride: null } };
    const env = await loadStore(JSON.stringify({ state: { currentId: "one", chars: { one: home } } }));
    const now = () => env.useStore.getState();
    env.seatHero({ ...home, notes: "За столом", hp: { ...home.hp, current: 2 } });
    env.seatHero({ ...home, notes: "За столом", hp: { ...home.hp, current: 1 } });
    now().writeNotes("one", "Новая запись за столом");
    now().markHint("anything");
    expect(saved(env).chars).toEqual({ one: home });
    expect(env.ownHeroes(now())).toEqual({ one: home });
    env.leaveTable();
    expect(now().chars.one).toEqual(home);
    // Once the table has everything, nothing is left here.
    env.seatHero({ ...home, notes: "За столом" });
    env.forgetHome("one");
    expect(saved(env).chars).toEqual({});
    env.leaveTable();
    expect(now().chars).toEqual({});
  });

  it("changes through the one door only, and a refusal is said while the number stays", async () => {
    const hero = { ...blankCharacter(), id: "one" }, other = { ...blankCharacter(), id: "two" };
    const env = await loadStore(JSON.stringify({ state: { chars: { two: other } } }));
    const now = () => env.useStore.getState(), mutate = (c: typeof hero) => { c.hp.current = 6; };
    env.seatHero(hero);
    now().update("one", mutate);
    expect(now().refusal?.text).toBe("Ждём стол");
    const commit = vi.fn(async (edit: (c: typeof hero) => void) => { edit(structuredClone(hero)); return undefined as string | undefined; }), session = { id: "one", commit };
    const stale = env.installTableSession(session), close = env.installTableSession(session);
    stale();
    const accepted = now().update("one", c => { mutate(c); return c.hp.current; });
    expect(commit).toHaveBeenCalledExactlyOnceWith(expect.any(Function), undefined);
    expect(await accepted).toEqual({ made: 6 });
    commit.mockResolvedValueOnce("Нет связи.");
    expect(await now().update("one", mutate)).toEqual({ refusal: "Нет связи." });
    await vi.waitFor(() => expect(now().refusal?.text).toBe("Нет связи."));
    expect(now().chars.one).toBe(hero);
    now().update("two", c => { c.name = "Друид"; });
    expect(commit).toHaveBeenCalledTimes(2);
    expect(saved(env).chars.two.name).toBe("Друид");
    close();
  });

  it("writes only the texts of an edit and wipes them too", async () => {
    const hero = { ...blankCharacter(), id: "one", updatedAt: 1000, notes: "Старая запись", story: { history: "Дорога", ideals: "Свобода" },
      inventory: [thing("sword", "Меч отца"), thing("spare", "Запасной")] };
    const env = await loadStore(JSON.stringify({ state: { currentId: hero.id, chars: { one: hero } } }));
    const { writeTexts, writeNotes } = env.useStore.getState(), now = () => env.useStore.getState().chars.one;
    writeTexts("one", c => {
      c.notes = "";
      c.story = { history: "Дорога на запад" };
      c.hp.current = 99;
      c.name = "Другая";
      // The thing itself stays, and its note with it.
      c.inventory.pop();
    });
    expect(now()).toEqual({ ...hero, notes: "", story: { history: "Дорога на запад" }, updatedAt: expect.any(Number) });
    const same = now();
    writeTexts("one", c => { c.hp.current = 3; });
    expect(now()).toBe(same);
    writeNotes("one", "Новая запись");
    writeNotes("one", "", "sword");
    expect(now().notes).toBe("Новая запись");
    expect(now().inventory).toEqual([thing("sword"), thing("spare", "Запасной")]);
    expect(now().updatedAt).toBeGreaterThan(1000);
  });

  it("keeps one catalogue of the books through every number of the table", async () => {
    const env = await loadStore(), { catalogFor } = await import("../data/personal");
    const { projectResources } = await import("../table/resources"), { projectRest, planRest } = await import("../rules/rest"), { derive } = await import("../rules/derive");
    const bare = { ...blankCharacter(), id: "one", classes: [{ classId: "rogue", subclassId: "swashbuckler", level: 5, hpRolls: [] }] };
    const hero = { ...bare, supplement: heroSupplement(bare, { growth: true })! }, books = catalogFor(hero), sheet = derive(hero);
    env.useStore.setState({ chars: { one: hero }, currentId: "one" });
    const profile = heroProfile(hero);
    const projected = projectResources(hero, { ...profile, self: "figure", turn: null,
      token: { id: "figure", kind: "hero", inspiration: false, health: profile.hp, slots: { levels: [] } } });
    const rested = projectRest(hero, sheet, planRest(hero, sheet, "long")).next;
    env.useStore.getState().update("one", c => { c.hp.current = 3; });
    for (const next of [projected, rested, env.useStore.getState().chars.one]) expect(catalogFor(next)).toBe(books);
  });
});
