import { afterEach, describe, expect, it, vi } from "vitest";
import { catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { blankCharacter, type Character, type InvItem } from "../rules/character";
import { derive } from "../rules/derive";
import { fileJson, fitsFileJson } from "../state/fileJson";
import { parseCharacterImport } from "../state/saves";
import { baseline } from "./gameResult";
import { heroProfile } from "./profile";
import { projectResources } from "./resources";

const privateText = "Запись только для владельца";
const item = (uid: string, name: string): InvItem => ({
  uid, baseId: null, magicId: null, custom: { name, desc: "Условие применения", weight: 0.5 },
  qty: 1, equipped: false, attuned: false, notes: privateText,
});

function mage(): Character {
  // PHB 2014 pp. 112–114. Wizard 3 with a prepared first-level spell.
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", level: 3, subclassId: "evocation", hpRolls: [] }];
  c.base.int = 15;
  c.name = "Мира";
  c.hp.current = 10;
  c.xp = 100;
  c.money.gp = 23;
  c.spells.push({ id: "magic-missile", classId: "wizard", prepared: true });
  c.inventory.push(item("one", "Руна"), item("two", "Медальон"));
  c.player = c.notes = privateText;
  c.story = { history: privateText };
  c.appearance = { height: privateText };
  c.log.push({ label: privateText, text: privateText, at: 1, total: 2 });
  c.turn = { reaction: privateText };
  Object.assign(c, { secret: privateText, otherHeroes: [privateText], seat: "hidden-key" });
  Object.assign(c.hp, { checkedBy: privateText });
  Object.assign(c.classes[0], { comments: privateText });
  return c;
}

function result(c: Character) {
  return {
    kind: "dnd-result", version: 1, name: c.name,
    characterId: c.id, transferId: c.transferId, ...baseline(c),
  };
}

async function device(initial: Character[] | string) {
  let value = typeof initial === "string" ? initial :
    JSON.stringify({ state: { chars: Object.fromEntries(initial.map(c => [c.id, c])), currentId: initial[0]?.id } });
  let fail = false;
  vi.stubGlobal("window", { localStorage: {
    getItem: () => value,
    setItem: (_key: string, text: string) => { if (fail) throw new Error(); value = text; },
  } });
  vi.resetModules();
  const { useStore, installTableSession, commitTableResources } = await import("../state/store");
  const transfer = await import("./transfer");
  const chars = () => useStore.getState().chars;
  const first = () => Object.values(chars())[0];
  return { ...transfer, state: useStore.getState, first, chars, save: () => value, installTableSession, commitTableResources,
    fail: () => { fail = true; }, race: () => { value = value + " "; } };
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("the personal and game origins share only the selected hero", () => {
  it("shares item mechanics but keeps personal text private across a round trip", async () => {
    const c = mage();
    const stats = { name: "Секретное имя", dice: "3d6", magical: true, attackBonus: 1, effect: privateText, abilityBonuses: { con: 2 } };
    c.inventory[0] = { ...c.inventory[0], baseId: "dagger", custom: null, equipped: true, stats };
    const home = await device([c]);
    home.state().writeNotes(c.id, "Личный журнал");
    home.state().writeNotes(c.id, "Личная вещь", "one");
    const text = home.exportGameFile(home.first());
    const played = home.readGameFile(text).character;
    expect(JSON.stringify(JSON.parse(text))).not.toMatch(/Секретное имя|Личная вещь|Личный журнал|Запись только/);
    expect(played.inventory[0].stats).toEqual({ dice: "3d6", magical: true, attackBonus: 1, abilityBonuses: { con: 2 } });
    expect(derive(played).attacks[0].magical).toBe(true);
    expect(derive(played).hpMax.value).toBe(derive(home.first()).hpMax.value);
    const out = result(played);
    out.inventory[0].qty = 2;
    home.previewReturn(JSON.stringify(out)).apply();
    expect(home.first().inventory[0]).toMatchObject({ stats, notes: "Личная вещь", qty: 2 });
    expect(home.first().notes).toBe("Личный журнал");
  });

  it("retains the psychic dagger after a game and rejects a tampered profile", async () => {
    const c = mage();
    const extraDamage = [{ type: "psychic" as const, dice: "3d6" }];
    c.inventory[0] = { ...c.inventory[0], baseId: "dagger", custom: null, equipped: true,
      stats: { magical: true, extraDamage, effect: privateText, name: privateText } };
    const home = await device([c]);
    const text = home.exportGameFile(home.first());
    const file = JSON.parse(text);
    expect(file.profileVersion).toBe(3);
    expect(file.profile.attacks[0]).toMatchObject({ magical: true, damageType: "piercing", extraDamage });
    expect(JSON.stringify(file)).not.toContain(privateText);
    const played = home.readGameFile(text).character;
    expect(heroProfile(played).attacks[0]).toEqual(file.profile.attacks[0]);
    expect(derive(played).attacks[0].extra).toEqual([{ dice: "3к6", type: "psychic" }]);
    file.profile.attacks[0].extraDamage[0].dice = "8d6";
    expect(() => home.readGameFile(JSON.stringify(file))).toThrow(/Расчёты/);
    const out = result(played);
    out.hp.current--;
    home.previewReturn(JSON.stringify(out)).apply();
    expect(home.first().inventory[0].stats).toMatchObject({ magical: true, extraDamage, effect: privateText });
  });

  it("clears a removed damage bonus on return without dropping the private description", async () => {
    const c = mage();
    c.inventory[0] = { ...c.inventory[0], baseId: "dagger", custom: null, equipped: true,
      stats: { magical: true, damageBonus: 2, effect: privateText } };
    const home = await device([c]);
    const out = result(home.readGameFile(home.exportGameFile(home.first())).character);
    delete out.inventory[0].stats!.damageBonus;
    const preview = home.previewReturn(JSON.stringify(out));
    expect(preview.changes.find(change => change.label === "Снаряжение")?.base).toContain("урон +2");
    preview.apply();
    expect(home.first().inventory[0].stats).toEqual({ magical: true, effect: privateText });
  });

  it.skipIf(!catalog.races["aasimar-mpmm"])("transfers only the chosen MPMM revelation and keeps the hero's size and stats", async () => {
    const c = blankCharacter();
    c.raceId = "aasimar-mpmm";
    c.raceBonusChoice = ["dex", "cha"];
    c.classes[0].level = 3;
    c.choices = { "aasimar-mpmm": ["small"], "mpmm-celestial-revelation": ["mpmm-radiant-soul"] };
    const home = await device([c]);
    const text = home.exportGameFile(home.first());
    const table = await device([]);
    const stored = table.installGameFile(table.readGameFile(text));
    expect(stored.choices).toEqual(c.choices);
    expect(stored.raceBonusChoice).toEqual(c.raceBonusChoice);
    expect(heroProfile(stored).size).toBe("small");
    expect(heroProfile(stored).abilities.map(a => a.id)).toContain("trait:mpmm-radiant-soul#0");
    expect(stored.supplement?.traits["mpmm-necrotic-shroud"]).toBeUndefined();
    expect(derive(stored).scores.dex.value).toBe(12);
  });

  it.skipIf(!catalog.races.aarakocra)("accepts both historical racial calculations, derives them afresh, and refuses mixed edits", async () => {
    for (const raceId of ["aarakocra", "yuan-ti-pureblood"]) {
      const source = blankCharacter();
      source.raceId = raceId;
      source.inventory = [{ uid: "armor", baseId: "hide-armor", custom: null, qty: 1, magicId: null, equipped: true, attuned: false }];
      const home = await device([source]);
      const text = home.exportGameFile(home.first());
      const c = home.readGameFile(text).character;
      const old = derive(c);
      if (raceId === "aarakocra") old.otherSpeeds.fly = 50;
      else old.resists = ["poison"];
      const file = { ...JSON.parse(text), profile: heroProfile(c, old, true) };
      expect(file.profile).not.toEqual(JSON.parse(text).profile);
      const table = await device([]);
      const current = table.readGameFile(JSON.stringify(file));
      expect(heroProfile(current.character)).toEqual(JSON.parse(text).profile);
      file.profile.ac++;
      expect(() => table.readGameFile(JSON.stringify(file))).toThrow(/Расчёты/);
    }
  });

  it("restores a new fighter on a blank phone when the EXE only ships the SRD background", async () => {
    vi.doMock("../data/gen/backgrounds.json", () => ({ default: [catalog.backgrounds.acolyte] }));
    try {
      const table = await device([]);
      const id = table.state().createCharacter();
      table.state().update(id, hero => { hero.created = true; });
      const hero = table.first();
      const { heroProfile } = await import("./profile");
      const profile = heroProfile(hero, undefined, true);
      const admission = { characterId: id, exportedAt: hero.updatedAt, character: table.campaignCharacter(hero) };
      const blank = await device([]);
      const recovered = blank.campaignHero(admission, {
        ...profile, self: "figure", turn: null, xp: 150, money: { ...profile.money!, gp: 35 },
        token: { kind: "hero", id: "figure", health: profile.hp, slots: { levels: [] } },
      });
      expect(recovered).toMatchObject({ id, backgroundId: "acolyte", xp: 150, money: { gp: 35 } });
      blank.installCampaignHero(recovered, admission.exportedAt);
      expect((await device(blank.save())).first().backgroundId).toBe("acolyte");
    } finally {
      vi.doUnmock("../data/gen/backgrounds.json");
    }
  });

  it("restores a saved campaign sheet on a blank device without private data or stale counters", async () => {
    const home = await device([mage()]);
    const file = home.readGameFile(home.exportGameFile(home.first()));
    const c = file.character;
    const source = home.campaignCharacter(c);
    expect(source).not.toContain(privateText);
    expect(source).not.toMatch(/hidden-key|"notes"|"player"|"portrait"|"inventory"|"transferId"/);
    const admission = { characterId: c.id, transferId: file.transferId, exportedAt: file.exportedAt, character: source };
    const p = heroProfile(c, undefined, true);
    const view = {
      ...p, self: "figure", turn: null, xp: 2222, money: { ...p.money!, gp: 100 },
      token: { kind: "hero" as const, id: "figure", health: { ...p.hp, current: 5, temp: 9 },
        slots: { levels: p.slots.max.flatMap((max, index) => max ? [{ level: index + 1, max, current: max - 1 }] : []) } },
    };
    const blank = await device([]);
    const recovered = blank.campaignHero(admission, view);
    expect(recovered).toMatchObject({ id: c.id, transferId: c.transferId, hp: { current: 5, temp: 9 }, xp: 2222, money: { gp: 100 } });
    expect(recovered.slotsUsed.slice(0, 2)).toEqual([1, 1]);
    expect(recovered.inventory).toEqual(p.inventory);
    expect(recovered.spells).toEqual(c.spells);
    expect(() => blank.campaignHero({ ...admission, characterId: "another" }, view)).toThrow();
    expect(Object.keys(blank.chars())).toHaveLength(0);
    blank.installCampaignHero(recovered, admission.exportedAt);
    const restarted = await device(blank.save());
    expect(restarted.first().id).toEqual(c.id);
    restarted.state().update(c.id, x => { x.notes = privateText; });
    expect(restarted.installCampaignHero(recovered, admission.exportedAt).notes).toBe(privateText);
    expect(() => restarted.installCampaignHero({ ...recovered, transferId: "changed" }, admission.exportedAt)).toThrow();
    expect(Object.keys(restarted.chars())).toHaveLength(1);
    expect(() => home.installCampaignHero(recovered, admission.exportedAt)).toThrow();
  });

  it("limits personal definitions to their selected owner, including on legacy import and reload", async () => {
    const c = mage();
    c.spells.push({ classId: "wizard", id: "test-beam", prepared: true });
    const spell = {
      ...catalog.spells["magic-missile"], id: "test-beam", name: "Сияющий луч",
      desc: ["Личное описание луча"], source: "phb", src: null, tr: true,
    };
    c.supplement = {
      version: 1, acts: {}, traits: {}, feats: {}, classes: {}, subclasses: {}, subraces: {},
      races: {}, backgrounds: {}, features: {}, spells: { [spell.id]: spell },
    };
    const home = await device([c]);
    const text = home.exportGameFile(home.first());
    const file = JSON.parse(text);
    expect(Object.keys(file.character.supplement.spells)).toEqual(["test-beam"]);
    expect(JSON.stringify(file.profile)).not.toContain(spell.desc[0]);
    expect(file.profile.spells.some((s: { id: string }) => s.id === spell.id)).toBe(true);
    const table = await device([]);
    const stored = table.installGameFile(table.readGameFile(text));
    expect(catalogFor(stored).spells[spell.id].name).toBe(spell.name);
    const restored = await device(table.save());
    expect(catalogFor(restored.first()).spells[spell.id].name).toBe(spell.name);
    expect(catalogFor(mage()).spells[spell.id]).toBeUndefined();
    const before = restored.save();
    for (const injected of [
      { ...spell, id: "extra-spell" },
      { ...spell, id: "magic-missile" },
      { ...spell, desc: ["<img onerror='alert(1)'>"] },
      { ...spell, dmg: [{ type: "force", slot: { 1: "99999d6" }, char: null }] },
    ]) {
      const bad = JSON.parse(text);
      bad.character.supplement.spells[injected.id] = injected;
      expect(() => restored.readGameFile(JSON.stringify(bad))).toThrow();
      expect(() => parseCharacterImport(JSON.stringify(bad.character))).toThrow();
    }
    expect(restored.save()).toBe(before);
    expect(catalog.spells["magic-missile"].name).not.toBe(spell.name);
  });

  it("exports a minimal game build, restores the same seat on re-scan, merges after a restart", async () => {
    const a = mage(), b = mage();
    b.notes = "Дневник другой Миры";
    const home = await device([a, b]);
    const text = home.exportGameFile(home.first());
    expect(text).not.toMatch(/[^\x00-\x7f]/);
    expect(JSON.stringify(JSON.parse(text))).not.toContain(privateText);
    expect(text).not.toContain("hidden-key");
    expect(text).not.toContain(b.id);
    expect(text).toContain("magic-missile");
    const before = home.save();
    const game = await device([]);
    const file = game.readGameFile(text);
    const c = game.installGameFile(file);
    expect(c.id).toBe(a.id);
    expect(heroProfile(c)).toMatchObject({ transferId: file.transferId, xp: 100, money: { gp: 23 } });
    expect(heroProfile(c).spells.find(s => s.id === "magic-missile")).toBeTruthy();
    game.state().update(c.id, x => {
      x.slotsUsed[0] = 1;
      x.hp.current -= 2;
      x.exhaustion = 1;
      x.inspiration = true;
      x.conditions.push("prone", "stunned");
      x.money.gp += 7;
      x.xp = 140;
      x.used["arcane-recovery"] = 1;
      x.inventory[0].qty = 2;
      x.inventory.splice(1, 1);
      x.inventory.push(item("amulet", "Амулет"));
    });
    expect(game.installGameFile(game.readGameFile(text)).hp.current).toBe(8);
    expect(Object.keys(game.chars())).toEqual([c.id]);
    const downloaded = JSON.stringify(result(game.first()));
    expect(downloaded).not.toContain(privateText);

    const returned = await device(before);
    returned.state().update(c.id, x => {
      x.notes += " — дописано";
      x.money.sp = 6;
      x.inventory.push(item("home", "Домашняя вещь"));
      x.conditions.push("poisoned");
    });
    expect(() => returned.previewReturn(downloaded, b.id)).toThrow(/исходного/);
    const preview = returned.previewReturn(downloaded);
    expect(preview.hero.id).toBe(a.id);
    expect(preview.changes.some(d => d.label.includes("Ячейки"))).toBe(true);
    expect(preview.changes.some(d => d.conflict)).toBe(false);
    expect(returned.first().hp.current).toBe(10);
    preview.apply();
    const restarted = await device(returned.save());
    expect(Object.keys(restarted.chars())).toEqual([a.id, b.id]);
    expect(restarted.chars()[b.id]).toStrictEqual(b);
    const next = restarted.first();
    expect(next.notes).toContain("дописано");
    expect(next.notes).toContain("Медальон");
    expect(next.inventory.map(i => i.uid)).toEqual(["one", "home", "amulet"]);
    expect(next.inventory[0]).toMatchObject({ qty: 2, notes: privateText });
    expect(next.inventory[2].notes).toBeUndefined();
    expect(next.hp.current).toBe(8);
    expect(next.exhaustion).toBe(1);
    expect(next.slotsUsed[0]).toBe(1);
    expect(next.used["arcane-recovery"]).toBe(1);
    expect(next.inspiration).toBe(true);
    expect(next.conditions).toEqual(expect.arrayContaining(["prone", "stunned", "poisoned"]));
    expect(next.money).toMatchObject({ gp: 30, sp: 6 });
    expect(next.xp).toBe(140);
    expect(() => restarted.previewReturn(downloaded)).toThrow(/уже применён/);
    expect(restarted.first().slotsUsed[0]).toBe(1);
  });

  it("requires an explicit decision for competing edits and rejects a changed preview", async () => {
    const home = await device([mage()]);
    const c = home.readGameFile(home.exportGameFile(home.first())).character;
    const out = result(c);
    out.hp.current = 1;
    out.money.gp = 34;
    out.inventory[0].qty = 4;
    const text = JSON.stringify(out);
    const first = home.previewReturn(text);
    home.state().update(c.id, x => { x.hp.current = 2; x.money.gp = 4; x.inventory[0].qty = 3; });
    expect(() => first.apply()).toThrow(/изменился/);
    const p = home.previewReturn(text);
    expect(p.changes.filter(d => d.conflict)).toHaveLength(3);
    expect(() => p.apply()).toThrow(/Выберите/);
    expect(home.first().hp.current).toBe(2);
    p.apply(Object.fromEntries(p.changes.map((d, i) => [i, d.label.includes("Золотые") ? "table" : "home"])));
    expect(home.first().hp.current).toBe(2);
    expect(home.first().inventory[0].qty).toBe(3);
    expect(home.first().money.gp).toBe(34);
  });

  it("rejects a superseded export both at the table and at home", async () => {
    const home = await device([mage()]);
    const older = home.readGameFile(home.exportGameFile(home.first()));
    const text = JSON.stringify(result(older.character));
    const preview = home.previewReturn(text);
    const newer = home.readGameFile(home.exportGameFile(home.first()));
    expect(() => home.previewReturn(text)).toThrow(/устарел/);
    expect(() => preview.apply()).toThrow(/изменился/);
    expect(() => home.installGameFile(newer)).toThrow(/личный лист/);
    const table = await device([]);
    table.installGameFile(older);
    table.installGameFile(newer);
    expect(() => table.installGameFile(older)).toThrow(/устарел/);
    expect(Object.keys(table.chars())).toEqual([older.character.id]);
  });

  it("cannot silently accept forged fields, overdrawn slots or an incompatible catalogue", async () => {
    const home = await device([mage()]);
    const text = home.exportGameFile(home.first());
    const raw = JSON.parse(text);
    const out = result(home.readGameFile(text).character);
    const before = home.save();
    raw.profile.ac = 99;
    expect(() => home.readGameFile(JSON.stringify(raw))).toThrow(/Расчёты/);
    raw.character.spells[0].id = "unknown-spell";
    expect(() => home.readGameFile(JSON.stringify(raw))).toThrow(/каталоге/);
    expect(() => home.readGameFile(text.replace('"dnd-game"', '"dnd-result"'))).toThrow();
    expect(() => home.readGameFile(text.replace('"version":1', '"version":9'))).toThrow();
    for (const wrong of [
      { seatKey: "private" }, { characterId: "__proto__" }, { xp: -1 }, { xp: 2.5 },
      { slot: 3 }, { slotsUsed: Array(9).fill(8) }, { resources: [] }, { conditions: ["xyz"] }, { exhaustion: 7 },
      { inventory: [out.inventory[0], out.inventory[0]] }, { inventory: [{ ...out.inventory[0], uid: "/invalid" }] },
      { inventory: [{ ...out.inventory[0], custom: null, baseId: "prototype" }] },
      { hp: { current: 40000, temp: 0, max: 50000 } }, { hp: { current: 2, temp: 0, max: 1 } },
    ]) expect(() => home.previewReturn(JSON.stringify({ ...out, ...wrong }))).toThrow();
    expect(home.save()).toBe(before);
  });

  it("upgrades only a complete early v1 profile, including heroes first made at the table", async () => {
    for (const created of [false, true]) {
      const deviceA = await device([mage()]);
      const c = deviceA.first();
      const text = created ? deviceA.gameSave(c) : deviceA.exportGameFile(c);
      const deviceB = await device([]);
      const file = JSON.parse(text);
      const read = () => created ? deviceB.previewReturn(JSON.stringify(file)).hero :
        deviceB.readGameFile(JSON.stringify(file)).character;
      expect(file.profileVersion).toBe(2);
      const original = structuredClone(file.profile);
      delete file.profile.resistances;
      for (const a of file.profile.attacks) for (const key of ["magical", "reach", "range", "damageType"]) delete a[key];
      for (const s of file.profile.spells) for (const key of ["mod", "manual"]) delete s[key];
      expect(read).toThrow(/Расчёты/); // New files cannot lose calculated fields.
      delete file.profileVersion;
      expect(heroProfile(read(), undefined, true)).toEqual(original);
      file.profile.ac++;
      expect(read).toThrow(/Расчёты/);
      file.profile.ac--;
      file.profile.spells = original.spells;
      expect(read).toThrow(/Расчёты/);
      file.profile = original;
      file.profile.attacks[0].magical = !original.attacks[0].magical;
      expect(read).toThrow(/Расчёты/);
    }
  });

  it("never loses an outstanding transfer if storage is full or another window wins", async () => {
    const home = await device([mage()]);
    const c = home.readGameFile(home.exportGameFile(home.first())).character;
    const out = result(c);
    out.hp.current = 5;
    const preview = home.previewReturn(JSON.stringify(out));
    const before = home.save();
    home.fail();
    expect(() => preview.apply()).toThrow(/хранилище/);
    expect(home.first().hp.current).toBe(10);
    expect(home.save()).toBe(before);
    const other = await device(before);
    other.race();
    expect(() => other.exportGameFile(other.first())).toThrow(/другом окне/);
  });

  it("counts Cyrillic and emoji at their UTF-8 size without shrinking literal escape sequences", () => {
    const text = fileJson({ "Ёж": 'А 🎲 "\\u0410" \\Я' });
    const size = new TextEncoder().encode(JSON.stringify(JSON.parse(text))).length;
    expect(fitsFileJson(text, size)).toBe(true);
    expect(fitsFileJson(text, size - 1)).toBe(false);
    expect(fitsFileJson("x".repeat(257), 256)).toBe(false);
  });

  it("returns large Russian inventories within the original payload limits", async () => {
    const c = mage();
    c.inventory = Array.from({ length: 45 }, (_, i) => {
      const row = item("item-" + i, "Руна");
      row.custom!.desc = "я".repeat(2000);
      return row;
    });
    const home = await device([c]);
    const text = home.exportGameFile(home.first());
    expect(text.length).toBeGreaterThan(1024 * 1024);
    const game = home.readGameFile(text);
    const returned = fileJson(result(game.character));
    expect(returned.length).toBeGreaterThan(256 * 1024);
    expect(home.previewReturn(returned).hero.name).toBe(c.name);
    const table = await device([c]);
    const created = table.gameSave(table.first());
    const fresh = await device([]);
    expect(fresh.previewReturn(created).hero.inventory[0].custom!.desc).toEqual(c.inventory[0].custom!.desc);
  });

  it("keeps a hero created at the table and refuses a second copy", async () => {
    const game = await device([mage()]);
    const text = game.gameSave(game.first());
    const before = game.save();
    expect(text).not.toMatch(/[^\x00-\x7f]/);
    expect(JSON.stringify(JSON.parse(text))).not.toContain(privateText);
    const home = await device([]);
    const preview = home.previewReturn(text);
    expect(preview.created).toBe(true);
    preview.apply();
    expect(home.first().id).toBe(game.first().id);
    expect(home.first().inventory).toHaveLength(2);
    expect(() => home.previewReturn(text)).toThrow(/уже есть/);
    home.state().update(home.first().id, c => { c.xp = 300; });
    const next = home.exportGameFile(home.first());
    const sameTable = await device(before);
    const continued = sameTable.installGameFile(sameTable.readGameFile(next));
    expect(continued).toMatchObject({ id: game.first().id, xp: 300, notes: privateText });
    expect(Object.keys(sameTable.chars())).toHaveLength(1);
  });

  it("legacy copy imports remain additive and cannot reuse a game's transfer ID", async () => {
    const home = await device([mage()]);
    const c = home.readGameFile(home.exportGameFile(home.first())).character;
    expect(home.state().importFile(JSON.stringify(c)).imported).toBe(1);
    const copy = home.chars()[home.state().currentId!];
    expect(copy.id).not.toBe(c.id);
    expect(copy.transferId).toBeUndefined();
    const file = home.readGameFile(home.exportGameFile(home.first()));
    const table = await device([]);
    table.installGameFile(file);
    const duplicate = table.state().duplicate(c.id);
    expect(table.chars()[duplicate].transferId).toBeUndefined();
  });

  it("applies confirmed gear, money and experience before calculating derived limits", async () => {
    const game = await device([mage()]);
    const c = game.first();
    const p = heroProfile(c, undefined, true);
    const remote = projectResources(c, {
      characterId: c.id, self: "my-seat", turn: null,
      inventory: [{ ...p.inventory![0], qty: 3 }], money: { ...p.money!, gp: 50 }, xp: 800, exhaustion: 4,
      token: { id: "my-seat", kind: "hero", health: p.hp, slots: {
        levels: p.slots.max.flatMap((max, i) => max ? [{ level: i + 1, max, current: max }] : []),
      } },
      resources: p.resources, concentration: p.concentration, pact: p.pact,
    });
    game.installTableSession({ id: c.id, read: () => remote, change: () => {} });
    expect(game.commitTableResources(c, remote)).toMatchObject({ money: { gp: 50 }, xp: 800, exhaustion: 4,
      hp: { maxOverride: p.hp.max * 2 },
      inventory: [{ uid: "one", qty: 3, notes: privateText }] });
    expect((await device(game.save())).first().xp).toBe(800);
  });
});
