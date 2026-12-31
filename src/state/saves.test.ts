import { describe, expect, it } from "vitest";
import { decodeSave } from "./legacyText";
import { blankCharacter } from "../rules/character";
import { isPendingSpell } from "../rules/pendingSpell";
import { backupJson, emptySavedState, normalizeCharacter, normalizeSavedState, parseCharacterImport, readSavedState, SAVE_KEY, writeSavedState, type StorageLike } from "./saves";

function memoryStorage(initial: string | null = null): StorageLike & { value: string | null } {
  return { value: initial, getItem() { return this.value; }, setItem(key, value) { expect(key).toBe(SAVE_KEY); this.value = value; } };
}

it("isolates broken history effects while preserving the hero, legacy groups and a pending physical sum", () => {
  const hero=blankCharacter();
  const original={id:"old",at:5,label:"Пламя",dice:"2к8",parts:[{label:"Огонь · 2к8",value:9}],total:9};
  const group={label:"Огонь",type:"fire",flat:0,count:2,total:9};
  const legacy={...original,id:"old-groups",groups:[group],faces:[{d:8,v:2},{d:8,v:7}]};
  const physical={...original,id:"cast",effectKind:"damage",dice:"Физический бросок · 2к8 + 1к6 + 1к8",
    formula:"2к8 + 1к6 + 1к8",total:17,parts:[{label:"Усиленная связь · 1к8",value:4}],
    applied:["Усиленная связь"],declared:[
      {label:"Огонь",type:"fire",formula:"2к8"},
      {label:"Сглаз",type:"necrotic",formula:"1к6"},
      {label:"Усиленная связь · +4",type:"fire",formula:"1к8"},
    ]};
  const pendingSpell={stage:"damage",classId:"druid",access:"flame",source:"",spellId:"produce-flame",
    target:"other",slot:0,number:1,outcomes:[],last:physical};
  const invalid=[
    {effectKind:"unknown"},{applied:[{}]},{declared:"1к8"},{declared:[null]},
    {declared:[{label:"Огонь",formula:{}}]},{declared:[{label:"Огонь",formula:"1к8",type:5}]},
    {groups:[{...group,formula:[]}]},{groups:[{...group,count:-1}]},
  ].map((field,i)=>({...original,id:"bad-"+i,...field}));
  for(const last of invalid) expect(isPendingSpell({...pendingSpell,last})).toBe(false);
  for(const last of [original,legacy,physical]) expect(isPendingSpell({...pendingSpell,last})).toBe(true);
  const storage=memoryStorage(JSON.stringify({state:{
    chars:{[hero.id]:{...hero,pendingSpell}},currentId:hero.id,history:[original,...invalid,legacy,physical],
  }}));
  const loaded=readSavedState(storage);
  expect(loaded.error).toBeNull();
  expect(writeSavedState(storage,loaded.state)).toBeNull();
  for(const state of [loaded.state,readSavedState(storage).state]){
    expect(state.currentId).toBe(hero.id);
    expect(state.quarantined).toEqual([]);
    expect(state.chars[hero.id].pendingSpell).toEqual(pendingSpell);
    expect(state.history).toEqual([original,legacy,physical]);
    expect(state.history[2].groups).toBeUndefined();
    expect(state.history[2].faces).toBeUndefined();
  }
});

describe("character import validation", () => {
  it("reads UTF-8, UTF-16 BOMs and Windows-1251 bytes before parsing", () => {
    expect(decodeSave(new TextEncoder().encode("Я ё �"))).toBe("Я ё �");
    expect(decodeSave(Uint8Array.of(255, 254, 47, 4))).toBe("Я");
    expect(decodeSave(Uint8Array.of(254, 255, 4, 47))).toBe("Я");
    expect(decodeSave(Uint8Array.of(223, 32, 184))).toBe("Я ё");
  });
  it("recovers text in legacy JSON without modifying IDs, stats, the portrait or valid Russian", () => {
    const broken = (s: string) => new TextDecoder("windows-1251").decode(new TextEncoder().encode(s));
    const original = { ...blankCharacter(), name: broken("Орион"), player: broken("Ося"),
      story: { history: broken("В пути — ёж 🧩"), ideals: "Сила и свобода" },
      inventory: [{ uid: "item1", custom: { name: broken("Фляга с водой") } }], portrait: "data:image/jpeg;base64,AAA=" };
    const text = JSON.stringify(original);
    const { characters, recovered } = parseCharacterImport(text);
    expect(recovered).toBe(true);
    expect(characters[0]).toMatchObject({ name: "Орион", player: "Ося", id: original.id,
      base: original.base, portrait: original.portrait, story: { history: "В пути — ёж 🧩", ideals: "Сила и свобода" },
      inventory: [{ uid: "item1", custom: { name: "Фляга с водой" } }] });
    expect(parseCharacterImport(text, false).characters[0].name).toBe(original.name);
    expect(parseCharacterImport(JSON.stringify(characters[0])).recovered).toBeUndefined();
  });
  it("recognizes accent-folded text, and keeps the other hero in a backup intact", () => {
    const clean = { ...blankCharacter(), name: "Ре Си", notes: "СГ РУ и РК" };
    const old = { ...blankCharacter(), name: "РћСЂРеРѕРЅ", player: "РћСГСЏ", story: { ideals: "РУРІРѕР±РѕРґР°" } };
    const { characters } = parseCharacterImport(backupJson({ clean, old }, []));
    expect(characters[0]).toMatchObject(clean);
    expect(characters[1]).toMatchObject({ name: "Орион", player: "Ося", story: { ideals: "Свобода" } });
  });
  it("rejects the class-null reproducer before it can reach the store", () => {
    expect(() => parseCharacterImport('{"v":1,"classes":[null]}')).toThrow("classes[0]");
  });
  it.each([
    { classes: undefined }, { classes: [{ classId: "invalid", level: 3 }] },
    { classes: [{ classId: "fighter", level: 4, subclassId: "evocation" }] },
    { classes: [{ classId: "fighter", level: 4 }, { classId: "fighter", level: 1 }] },
    { classes: [{ classId: "fighter", level: 15 }, { classId: "wizard", level: 6 }] },
    { customBackground: { skills: ["arcana", "arcana"] } },
    { customBackground: { languages: ["missing"] } },
    { customBackground: { tools: ["heavy-armor"] } },
    { classes: [] }, { classes: [{ classId: "fighter", level: "2" }] },
    { classes: [{ classId: "fighter", level: 0 }] }, { classes: [{ classId: "fighter", level: 999999 }] },
    { inventory: [null] }, { spells: [null] }, { choices: { style: null } },
    { asi: { "fighter:4": null } }, { asi: { "fighter:4": { kind: "asi", abilities: null } } },
    { hp: null }, { base: { str: null } }, { skills: [null] }, { turn: { pool: "bad" } },
    { story: { history: {} } }, { customBackground: { skills: null } },
    { customBackground: { skills: ["arcana", "athletics", "history"] } },
    { customBackground: { tools: ["flute", "lute"], languages: ["elvish"] } },
    { customBackground: { languages: ["toString"] } },
    { turn: { spells: [null] } }, { turn: { spells: [{ economy: "action", level: "2" }] } },
    { turn: { spells: [{ economy: "wrong", level: 1 }] } }, { turn: { spells: [{ economy: "bonus", level: 10 }] } },
    { turn: { outsideTurn: "yes" } },
    { raceId: "toString" }, { classes: [{ classId: "constructor", level: 1 }] },
  ])("rejects malformed known fields without changing the original: %j", (bad) => {
    const input = { ...blankCharacter(), ...bad };
    const before = JSON.stringify(input);
    expect(() => normalizeCharacter(input)).toThrow();
    expect(JSON.stringify(input)).toBe(before);
  });
  it("fills missing old nested fields while preserving all existing values and extensions", () => {
    const old = {
      v: 1, id: "old", name: "Старый герой", classes: [{ classId: "fighter", level: 2 }],
      hp: { current: 17 }, base: { str: 18 }, deathSaves: { ok: 1, stable: true },
      notes: "Личные заметки", customBackground: { name: "Почтальон", equipmentId: "soldier" },
      extension: { version: 5 },
    };
    const c = normalizeCharacter(old);
    expect(c.hp).toEqual({ current: 17, temp: 0, maxOverride: null });
    expect(c.base).toEqual({ str: 18, dex: 10, con: 10, int: 10, wis: 10, cha: 10 });
    expect(c.classes[0]).toMatchObject({ classId: "fighter", level: 2, subclassId: null, hpRolls: [] });
    expect(c.deathSaves).toEqual({ ok: 1, fail: 0, stable: true });
    expect(c.customBackground).toMatchObject({ name: "Почтальон", equipmentId: "soldier", skills: [] });
    expect(c).toMatchObject({ extension: old.extension, notes: old.notes });
    expect(old.hp).toEqual({ current: 17 });
  });
  it("accepts a valid current character without dropping optional or unknown fields", () => {
    const hero = { ...blankCharacter(), name: "Ария", portrait: "data:image/jpeg;base64,abc", story: { history: "История" }, turn: { once: { sneak: 1 }, outsideTurn: true, spells: [{ economy: "reaction" as const, level: 1 }] }, future: { keep: true } };
    expect(normalizeCharacter(hero)).toEqual(hero);
  });
  it("accepts BOM-prefixed files exported by mobile text editors", () => {
    expect(parseCharacterImport(`\uFEFF${JSON.stringify(blankCharacter())}`).characters).toHaveLength(1);
  });
});

it("reads a save without spell sets as before and refuses only damaged ones", () => {
  const { spellSets, ...old } = blankCharacter();
  expect(spellSets).toBeUndefined();
  expect(Object.hasOwn(normalizeCharacter(old), "spellSets")).toBe(false);
  const sets = [{ id: "a", classId: "cleric", name: "Лечение", spells: ["cure-wounds"] }];
  expect(normalizeCharacter({ ...old, spellSets: sets })).toMatchObject({ v: 1, spellSets: sets });
  expect(() => normalizeCharacter({ ...old, spellSets: [{ ...sets[0], spells: "cure-wounds" }] })).toThrow("spellSets");
});

describe("saved state recovery", () => {
  it("isolates one broken hero and keeps the healthy hero and exact source", () => {
    const healthy = { ...blankCharacter(), id: "good", name: "Живой" };
    const broken = { v: 1, name: "Сломанный", classes: [null], notes: "Не потерять" };
    const saved = normalizeSavedState({ chars: { good: healthy, broken }, currentId: "broken" });
    expect(saved.chars).toEqual({ good: healthy });
    expect(saved.currentId).toBeNull();
    expect(saved.quarantined).toHaveLength(1);
    expect(saved.quarantined[0].raw).toBe(broken);
    expect(saved.quarantined[0].reason).toContain("classes[0]");
  });
  it("preserves the quarantine through a write and a second load", () => {
    const original = { v: 1, classes: [null] };
    const storage = memoryStorage(JSON.stringify({ state: { chars: { broken: original }, currentId: "broken" }, version: 0 }));
    const first = readSavedState(storage);
    expect(writeSavedState(storage, first.state)).toBeNull();
    const second = readSavedState(storage);
    expect(second.state.quarantined).toEqual(first.state.quarantined);
    expect(second.state.quarantined[0].raw).toEqual(original);
  });
  it("keeps malformed JSON byte for byte and never writes while reading", () => {
    const raw = '{"state":{"chars": broken';
    const storage = memoryStorage(raw);
    const result = readSavedState(storage);
    expect(storage.value).toBe(raw);
    expect(result.state.quarantined[0].raw).toBe(raw);
  });
  it("preserves a malformed root snapshot for downloading", () => {
    const raw = { state: { chars: null, precious: "notes" } };
    const result = readSavedState(memoryStorage(JSON.stringify(raw)));
    expect(result.state.quarantined[0].raw).toEqual(raw.state);
  });
  it("handles denied storage access and blocks writes to an unread snapshot", () => {
    const storage: StorageLike = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); } };
    const result = readSavedState(storage);
    expect(result.blocked).toBe(true);
    expect(result.error).toContain("чтение");
    expect(result.state.chars).toEqual({});
    expect(writeSavedState(storage, emptySavedState())).toContain("Не удалось сохранить");
  });
  it("reports quota errors without mutating the in-memory heroes or the old snapshot", () => {
    const storage = memoryStorage("old snapshot");
    storage.setItem = () => { throw new Error("QuotaExceededError"); };
    const state = emptySavedState();
    const hero = blankCharacter();
    state.chars[hero.id] = hero;
    expect(writeSavedState(storage, state)).toContain("резервную копию");
    expect(state.chars[hero.id]).toBe(hero);
    expect(storage.value).toBe("old snapshot");
  });
});

describe("all-hero backups", () => {
  it("round-trips all hero data and quarantined source records", () => {
    const heroes = [blankCharacter(), { ...blankCharacter(), name: "Второй", notes: "Заметки" }];
    const chars = Object.fromEntries(heroes.map((c) => [c.id, c]));
    const broken = { id: "q", name: "Сломанный", reason: "Ошибка", raw: { v: 1, classes: [null] } };
    const parsed = parseCharacterImport(backupJson(chars, [broken]));
    expect(parsed.characters).toEqual(heroes);
    expect(parsed.quarantined[0]).toMatchObject({ name: broken.name, reason: broken.reason, raw: broken.raw });
  });
  it("recovers healthy heroes from a mixed backup without discarding the broken entry", () => {
    const healthy = blankCharacter();
    const broken = { v: 1, classes: [null] };
    const parsed = parseCharacterImport(JSON.stringify({ format: "dnd-sheet-backup", version: 1, characters: [healthy, broken] }));
    expect(parsed.characters).toEqual([healthy]);
    expect(parsed.quarantined[0].raw).toEqual(broken);
  });
  it("can import a legacy localStorage snapshot", () => {
    const hero = blankCharacter();
    expect(parseCharacterImport(JSON.stringify({ state: { chars: { [hero.id]: hero } }, version: 0 })).characters).toEqual([hero]);
  });
});
