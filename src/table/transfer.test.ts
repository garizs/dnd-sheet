import { afterEach, describe, expect, it, vi } from "vitest";
import { catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { blankCharacter, type Character, type InvItem } from "../rules/character";
import { derive } from "../rules/derive";
import { BEAST, STEEL, SERVANT } from "../rules/companion";
import { readHeroFile, writeHeroFile } from "./heroFile";
import { fileJson, fitsFileJson } from "../state/fileJson";
import { parseCharacterImport } from "../state/saves";
import { heroSupplement } from "./heroSupplement";
import { heroProfile } from "./profile";
import { projectResources, type ConfirmedResources } from "./resources";
import { heroProfile as profileSchema, sameBuild, uncaptioned } from "@garizs/dnd-vtt-client/protocol";
import { breakConcentration, condition, impose } from "@garizs/dnd-core/active";
import { checkSources } from "@garizs/dnd-core/engine/heroRead";
import { heroActor } from "@garizs/dnd-core/engine/hero";
import { stats } from "@garizs/dnd-core/skills/kit/index";
import { statSpeed, value } from "@garizs/dnd-core/engine/value";
import { arena } from "@garizs/dnd-core/engine/arena";
import { importEffects } from "@garizs/dnd-core/engine/migrate";
import { sheetBook } from "../rules/sheetBook";
import { oldMark, archivedForm, field } from "../test/round";
import type { ActiveEffect, Condition } from "@garizs/dnd-core/mechanic";
import { unpackEffects } from "@garizs/dnd-core/travel";
import { beasts } from "@garizs/dnd-core/data/beasts";

function atTable(c:Character) {
  const p = heroProfile(c), book = sheetBook(), a = heroActor(book,c.id,p,{character:c});
  const world = arena(book,[a]);
  world.state = importEffects(book,world.state,{effects:p.effects ?? [],round:0}).state;
  return (what:Parameters<typeof value>[1]) => value(world,what,c.id).value;
}
import { advanceTime, markFeatureConcentration, markFeatureEffect, markSpellEffect, setManualCondition } from "../rules/vitals";

const privateText = "Запись только для владельца", journal = "Журнал трат";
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
  c.log.push({ label: journal, text: journal, at: 1, total: 2 });
  c.turn = { reaction: privateText };
  Object.assign(c, { secret: privateText, otherHeroes: [privateText], seat: "hidden-key" });
  Object.assign(c.hp, { checkedBy: privateText });
  Object.assign(c.classes[0], { comments: privateText });
  return c;
}

// Every next file is a later one, also than a hero of the table saved right now.
let written = Date.now() + 1_000_000;
/** «Взять на игру» of an earlier build. The table reads such files for good. */
async function gameFile(c: Character): Promise<string> {
  const { portable } = await import("./portable"), transferId = "game-file-" + ++written, { profile, ...file } = portable(c);
  return fileJson({ kind: "dnd-game", version: 1, transferId, exportedAt: written, ...file, profile: { ...profile, transferId } });
}

/** «Забрать героя домой» of an earlier build, for a hero made at the table. Home reads such files for good. */
async function createdFile(c: Character): Promise<string> {
  const { portable } = await import("./portable");
  return fileJson({ kind: "dnd-created", version: 1, exportedAt: ++written, ...portable(c) });
}

async function device(initial: Character[] | string) {
  let value = typeof initial === "string" ? initial :
    JSON.stringify({ state: { chars: Object.fromEntries(initial.map(c => [c.id, c])), currentId: initial[0]?.id } });
  vi.stubGlobal("window", { localStorage: {
    getItem: () => value,
    setItem: (_key: string, text: string) => { value = text; },
  } });
  vi.resetModules();
  const { useStore } = await import("../state/store");
  const transfer = await import("./transfer"), { readHeroFile, writeHeroFile } = await import("./heroFile"), { addHero, replaceHero } = await import("./heroHome");
  const chars = () => useStore.getState().chars;
  const first = () => Object.values(chars())[0];
  /** The hero the table takes from a file, on a page of his own. */
  const enter = ({ character }: { character: Character }) => {
    useStore.setState(s => ({ chars: { ...s.chars, [character.id]: character }, currentId: character.id }));
    return character;
  };
  return { ...transfer, enter, readHeroFile, writeHeroFile, addHero, replaceHero, state: useStore.getState, first, chars, save: () => value };
}

const attackName = (c: Character) => heroProfile(c).attacks[0].name;

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

// spec/refs/core.md, section 6: every state that used to refuse the file or the profile.
// `effects` go to the table by their keys and are counted there, `gone` leaves the numbers and
// becomes a caption, the rest belongs to the hero and stays.
const armor = (id = "chain-shirt"): InvItem => ({ uid: "armor", baseId: id, magicId: null, custom: null, qty: 1, equipped: true, attuned: false });
const spellOn = (id: string, slot: number, concentration = true) => (c: Character) => {
  if (concentration) { c.concentration = id; c.concentrationSlot = slot; }
  markSpellEffect(c, id, slot);
};
type Expected = { profile: object; effects?: string[]; gone?: string[]; kept?: true };
const states: [string, [string, string | null, number], (c: Character) => void, Expected][] = [
  ["an ordinary hero", ["fighter", null, 5], () => {}, { profile: { ac: 12, speed: 30 } }],
  ["bless, exhaustion 2", ["cleric", null, 5], c => { spellOn("bless", 1)(c); c.exhaustion = 2; }, { profile: { ac: 12, speed: 15, concentration: { id: "bless", slot: 1 } }, effects: ["bless", "concentration", "exhaustion"] }],
  ["shield of faith", ["cleric", null, 5], spellOn("shield-of-faith", 1), { profile: { ac: 12, concentration: { id: "shield-of-faith", slot: 1 } }, effects: ["shield-of-faith", "concentration"] }],
  ["mage armor", ["wizard", null, 5], spellOn("mage-armor", 1, false), { profile: { ac: 12, mods: { dex: 2 }, concentration: null }, effects: ["mage-armor"] }],
  ["fly", ["wizard", null, 5], spellOn("fly", 3), { profile: { speed: 30 }, effects: ["fly", "concentration"] }],
  ["haste", ["wizard", null, 5], spellOn("haste", 3), { profile: { ac: 12, speed: 30 }, effects: ["haste", "concentration"] }],
  ["wild shape", ["druid", null, 4], c => archivedForm(c, beasts.find(b => b.id === "wolf")!), { profile: { ac: 12, speed: 30 }, effects: ["shape"] }],
  ["a wounded wolf that has spent a hit die", ["druid", null, 4], c => {
    archivedForm(c, beasts.find(b => b.id === "wolf")!);
    Object.assign(c.vitals!.form!, { current: 5, diceUsed: 1, merged: ["sword"] });
  }, { profile: { ac: 12, speed: 30 }, effects: ["shape"] }],
  ["polymorph by somebody else", ["fighter", null, 5], c => {
    c.vitals = { form: { id: "wolf", polymorph: true, name: "Волк", ac: 13, max: 11, current: 7, remaining: 600 } };
  }, { profile: { ac: 12, speed: 30 }, effects: ["shape"] }],
  ["a blade song", ["wizard", "bladesinging", 5], c => { c.toggles.bladesong = true; markFeatureEffect(c, "bladesinging-bladesong", "Песнь клинка", 60); }, { profile: { ac: 12, speed: 30 }, effects: ["bladesinging-bladesong"] }],
  ["the forge blessing", ["cleric", "forge", 5], c => { c.inventory.push(armor()); c.profiles = { divine: { forge: "armor" } }; }, { profile: { ac: 15 }, gone: ["Благословение кузницы", "С эффектами · КД +1"] }],
  ["concentration on a feature", ["ranger", null, 5], c => markFeatureConcentration(c, "favored-foe", "Предпочтительный противник", 60, "Огр"), { profile: { concentration: null }, effects: ["feature:favored-foe", "concentration"] }],
  ["a one-round feature", ["monk", null, 6], c => markFeatureEffect(c, "patient-defense", "Уклонение", 6), { profile: { speed: 45 }, gone: ["Уклонение"] }],
  ["an effect of the turn and poison", ["fighter", null, 5], c => { c.turn = { action: "Рывок", once: { "agile-parry": 1 } }; c.conditions = ["poisoned"]; }, { profile: { ac: 12 }, effects: ["poisoned"] }],
  ["a created slot", ["sorcerer", null, 5], c => { c.resourceEffects = { createdSlots: [1, 0, 0, 0, 0, 0, 0, 0, 0] }; }, { profile: { slots: { max: [5, 3, 2, 0, 0, 0, 0, 0, 0] } }, kept: true }],
  ["a genie", ["warlock", "genie", 6], c => { c.choices["genie-expanded-spell-list"] = ["genie-efreeti"]; c.profiles = { powers: { vessel: "held" } }; }, { profile: { resistances: ["fire"] }, kept: true }],
  ["an infused armor", ["artificer", null, 5], c => { c.inventory.push(armor()); c.choices["artificer-infuse-item"] = ["infusion-enhanced-defense"]; c.profiles = { artificer: { infusions: [{ uid: "armor", id: "infusion-enhanced-defense" }] } }; }, { profile: { ac: 16 }, kept: true }],
  ["a storm at sea", ["barbarian", "storm-herald", 6], c => { c.profiles = { warrior: { terrain: "sea" } }; }, { profile: { resistances: ["lightning"], travel: { speeds: { swim: 30 } } }, kept: true }],
  ["an arcane ward", ["wizard", "abjuration", 5], c => { c.resourceEffects = { ward: true }; c.used["abjuration-arcane-ward"] = 3; }, { profile: {}, kept: true }],
  ["a transmuter's stone", ["wizard", "transmutation", 6], c => { c.profiles = { arcana: { stone: "speed", stoneHeld: true } }; }, { profile: { speed: 40 }, kept: true }],
  ["a burning blade", ["fighter", null, 5], c => { c.inventory.push({ ...armor("longsword"), uid: "blade", magicId: "flame-tongue", attuned: true }); c.used["gear:fire:blade"] = 1; }, { profile: { attacks: [{ extraDamage: [{ dice: "2d6", type: "fire" }] }, {}] }, kept: true }],
  ["zero hit points", ["paladin", null, 6], c => { c.hp.current = 0; c.deathSaves = { ok: 1, fail: 2 }; }, { profile: { speed: 30, hp: { current: 0 }, deathSaves: { ok: 1, fail: 2 } } }],
  ["grappled", ["monk", null, 6], c => { c.conditions = ["grappled"]; }, { profile: { speed: 45, travel: { conditions: { grappled: true } } }, effects: ["grappled"] }],
  ["restrained", ["fighter", null, 5], c => { c.conditions = ["restrained"]; }, { profile: { speed: 30, travel: { conditions: { restrained: true } } }, effects: ["restrained"] }],
];
function stateHero([classId, subclassId, level]: [string, string | null, number]) {
  const c = blankCharacter();
  c.classes = [{ classId, subclassId, level, hpRolls: [] }];
  Object.assign(c, { name: "Ида", created: true, xp: 0, hp: { current: 20, temp: 0, maxOverride: null } });
  c.base = { str: 14, dex: 14, con: 14, int: 14, wis: 8, cha: 14 };
  return c;
}
/** What the server answers right after this profile has been bound, on the 40th round of its clock. */
function seated(p: ReturnType<typeof heroProfile>): ConfirmedResources {
  const effects = unpackEffects(p.effects ?? [], p.characterId, "seat", { round: 40, turn: "", n: 1 });
  const hold = effects.find(e => e.uid === e.concentration)?.rule;
  return { ...p, self: "seat", turn: null, exhaustion: p.travel?.conditions?.exhaustion ?? 0, raging: false, clock: 40,
    focus: hold?.startsWith("feature:") ? hold : null,
    token: { kind: "hero", id: "seat", health: p.hp, movement: { conditions: p.travel?.conditions }, inspiration: false, effects,
      slots: { levels: p.slots.max.flatMap((max, i) => max ? [{ level: i + 1, max, current: max - p.slots.used[i] }] : []) } } };
}

it("Личный спутник. При повторном входе старый стол не стирает хиты, новый передаёт только числа", () => {
  const c = stateHero(["ranger", "beast-master", 5]);
  expect(heroProfile(c).companionHp).toBeUndefined();
  const pet = { name: privateText, hp: 7, max: 20, ac: 16, temp: 3, reaction: "Действие дома" };
  c.companions = { [BEAST]: pet, cat: { ...pet } };
  const [old] = parseCharacterImport(fileJson(c)).characters;
  const sent = heroProfile(old, undefined, true);
  expect(old.companions).toEqual(c.companions);
  expect(sent.companionHp).toEqual({ [BEAST]: { current: 7, temp: 3 } });
  expect(JSON.stringify(sent)).not.toContain(privateText);
  expect(projectResources(c, { ...seated(sent), companionHp: undefined }).companions).toEqual(c.companions);
  expect(() => projectResources(old, { ...seated(sent), companionHp: { [BEAST]: { current: 21, temp: 0 } } })).toThrow();
  const zero = { [BEAST]: { current: 0, temp: 0 } };
  const next = projectResources(c, { ...seated(sent), companionHp: zero });
  expect(next.companions).toEqual({ [BEAST]: { ...pet, hp: 0, temp: 0 }, cat: pet });
  expect(projectResources(next, seated(sent)).companions).toEqual(c.companions);
  expect(sameBuild(heroProfile(next, undefined, true), sent)).toBe(true);
  expect(heroProfile(readHeroFile(writeHeroFile(next)).hero).companionHp).toEqual(zero);
  for (const bad of [{ cat: zero[BEAST] }, { [BEAST]: { ...zero[BEAST], name: privateText } }, { [BEAST]: { current: 1, temp: -1 } }])
    expect(profileSchema.safeParse({ ...sent, companionHp: bad }).success).toBe(false);
});

it("Файл мастера после боя. Хиты защитника и гомункула различаются, старое оживление завершено", () => {
  const c = stateHero(["artificer", "battle-smith", 5]);
  c.choices["artificer-infuse-item"] = [SERVANT];
  c.companions = { [STEEL]: { name: privateText, ac: 15, hp: 0, max: 29, destroyedAt: 0, repairAt: 60 } };
  const p = heroProfile(c, undefined, true), companionHp = { [STEEL]: { current: 14, temp: 0 }, [SERVANT]: { current: 2, temp: 4 } };
  const live = { characterId: c.id, name: c.name, inventory: p.inventory, money: p.money, xp: p.xp, hp: p.hp, companionHp,
    inspiration: false, exhaustion: 0, conditions: [], slotsUsed: p.slots.used, pactUsed: 0, concentration: null,
    resources: p.resources.map(({ id, used, copy }) => ({ id, used, copy })) };
  const file = { ...JSON.parse(writeHeroFile(c)), from: "gm", live };
  const legacy = JSON.stringify({ ...file, live: { ...live, companionHp: undefined } });
  expect(readHeroFile(legacy).hero.companions).toEqual(c.companions);
  const copy = readHeroFile(JSON.stringify(file)).hero;
  expect(copy.companions?.[STEEL]).toEqual({ name: privateText, ac: 15, hp: 14, max: 29 });
  expect(heroProfile(copy).companionHp).toEqual(companionHp);
  expect(c.companions?.[STEEL].hp).toBe(0);
});

describe("every state of a hero goes to the table and comes back", () => {
  it.each(states)("%s", async (_name, build, change, { profile, effects, gone, kept }) => {
    const plain = stateHero(build), c = stateHero(build);
    c.id = plain.id;
    change(c);
    const home = await device([c]);
    const text = await gameFile(home.first());
    const saved = home.save();
    // An earlier build compares this profile field by field and does not know the new ones.
    for (const key of ["effectLabels", "effects", "bare", "mods", "deathless"]) expect(JSON.parse(text).profile).not.toHaveProperty(key);
    expect(uncaptioned(JSON.parse(text).profile)).toEqual(JSON.parse(text).profile);
    const table = await device([]);
    const played = table.enter(table.readGameFile(text));
    // Directly or by file the table gets the same numbers and the same captions.
    const sent = heroProfile(played, undefined, true);
    expect(sent).toEqual({ ...heroProfile(c, undefined, true), ...(c.turn && { effectLabels: sent.effectLabels }) });
    expect(profileSchema.safeParse(sent).success).toBe(true);
    expect(sent).toMatchObject(profile);
    expect(sent.effects?.map(e => e.key)).toEqual(effects);
    for (const e of sent.effects ?? []) expect(e, e.name).toMatchObject({ on: c.id, since: { round: 0 } });
    expect(sent.effectLabels?.length).toBe(gone?.length);
    sent.effectLabels?.forEach((e, i) => expect(e.name + " · " + e.detail + " · ").toContain(gone![i]));
    if (!kept) expect(sameBuild(sent, heroProfile({ ...plain, exhaustion: c.exhaustion, inventory: c.inventory }))).toBe(true);
    // Seated, the phone still recognises its own hero: no refusal and no choice of a version.
    const live = projectResources(played, seated(sent));
    expect(sameBuild(heroProfile(live), sent)).toBe(true);
    expect(live.concentration).toBe(c.concentration);
    const back = table.writeHeroFile(live), returned = await device(saved);
    returned.replaceHero(returned.readHeroFile(back).hero);
    for (const key of ["vitals", "profiles", "resourceEffects", "concentration", "conditions", "hp", "slotsUsed"] as const)
      expect(returned.first()[key], key).toEqual(c[key]);
    // The table says of every pool and of the rage that they are not in use, too.
    expect({ rage: false, ...returned.first().toggles }).toEqual({ rage: false, ...c.toggles });
    expect(Object.fromEntries(Object.entries(returned.first().used).filter(([, n]) => n))).toEqual(c.used);
  });

  it("draws what the hero has switched on, and marks the figure only of the one who is another himself", () => {
    const seen = (build: [string, string | null, number], change: (c: Character) => void) => {
      const c = stateHero(build);
      change(c);
      return heroProfile(c).effectLabels?.filter(e => e.art).map(({ name, art, mark }) => [name, art, mark]);
    };
    const song = "bladesinging-bladesong";
    for (const clock of [true, false]) {
      const hero = stateHero(["wizard", "bladesinging", 5]);
      hero.toggles.bladesong = true;
      if (clock) markFeatureEffect(hero, song, "Песнь клинка", 60);
      const sent = heroProfile(hero);
      expect(sent.effectLabels).toBeUndefined();
      expect(sent.effects).toMatchObject([{ name: "Песнь клинка", art: "feature:" + song, on: hero.id, until: [{ minutes: 1 }, { incapacitated: true }] }]);
    }
    // The wolf is an effect with the hit points of its own: one sign on the figure and no second wolf in the captions.
    const druid = stateHero(["druid", null, 4]);
    archivedForm(druid, beasts.find(b => b.id === "wolf")!);
    const wolf = heroProfile(druid);
    expect(wolf.effectLabels).toBeUndefined();
    expect(wolf.effects).toMatchObject([{ key: "shape", name: "Волк", art: "beast:wolf", on: druid.id, form: { id: "wolf", kind: "wild", current: 11, max: 11 } }]);
    expect([atTable(druid)(stats.ac), atTable(druid)(statSpeed("walk"))]).toEqual([13, 40]);
    // An earlier save knows only the words of a shape. The table cannot keep it, so the GM reads it.
    delete druid.vitals!.form!.id;
    expect(heroProfile(druid).effects).toBeUndefined();
    expect(heroProfile(druid).effectLabels?.map(e => e.name)).toEqual(["Волк"]);
    expect(heroProfile(druid).ac).toBe(12);
    // The mark lies on somebody else, and the name of a target is no part of a drawing.
    expect(seen(["monk", "open-hand", 17], c => markFeatureEffect(c, "quivering-palm", "Дрожащая ладонь", 600, "Огр"))).toEqual([["Дрожащая ладонь", "feature:quivering-palm", undefined]]);
    expect(seen(["barbarian", "wild-magic", 6], c => markFeatureEffect(c, "path-of-wild-magic-bolstering-magic#Лев", "Поддержка", 600))).toEqual([["Поддержка", "feature:path-of-wild-magic-bolstering-magic", undefined]]);
    // The table keeps the rage itself.
    expect(seen(["barbarian", null, 5], c => { c.toggles.rage = true; })).toBeUndefined();
  });

  it("Н-7. The table adds Bladesong to the best base, never twice, with or without Mage Armor", () => {
    const c = stateHero(["wizard", "bladesinging", 5]);
    c.base.int = 16;
    c.toggles.bladesong = true;
    const numbers = () => {
      const p = heroProfile(c);
      expect(p.effectLabels).toBeUndefined();
      expect(p.ac).toBe(12);
      expect(p.speed).toBe(30);
      const read = atTable(c), ac = read(stats.ac), walk = read(statSpeed("walk"));
      expect([ac, walk]).toEqual([derive(c).ac.value, derive(c).speed.value]);
      return [ac, walk];
    };
    expect(numbers()).toEqual([15, 40]);
    spellOn("mage-armor", 1, false)(c);
    expect(numbers()).toEqual([18, 40]);
    expect(derive(c).ac.value).toBe(18);
  });

  it("Божественное вмешательство. Старая дата, секунда до конца и возврат без продления", () => {
    const c = stateHero(["cleric", "life", 10]), key = "divine-intervention", res = "act:" + key;
    c.used[res] = 1;
    c.vitals = { elapsed: 700 };
    c.resourceEffects = { interventionUntil: 707 };
    const [old] = parseCharacterImport(fileJson(c)).characters;
    const p = heroProfile(old), view = seated(p);
    expect(profileSchema.safeParse(p).success).toBe(true);
    expect(p.effects).toMatchObject([{ key, until: [{ minutes: 7 / 60 }] }]);
    const one = projectResources(old, { ...view, clock: 41 });
    expect(one.resourceEffects?.interventionUntil).toBe(701);
    expect(one.vitals?.features).toBeUndefined();
    const back = heroProfile(readHeroFile(writeHeroFile(one)).hero);
    expect(back.effects).toMatchObject([{ key, until: [{ minutes: 1 / 60 }] }]);
    expect(profileSchema.safeParse(back).success).toBe(true);
    expect(projectResources(one, seated(back)).resourceEffects?.interventionUntil).toBe(701);
    const ended = projectResources(one, { ...view, resources: view.resources.map(r => r.id === res ? { ...r, used: 0 } : r),
      token: { ...view.token, effects: [] }, clock: 42 });
    expect(ended.resourceEffects?.interventionUntil).toBeUndefined();
    expect(heroProfile(ended).effects).toBeUndefined();
    expect(derive(ended).resources.find(r => r.id === res)?.used).toBe(0);
  });

  it("Н-7. A minute becomes 42 seconds after three rounds, the last seven leave no song at home", () => {
    const c = stateHero(["wizard", "bladesinging", 14]), song = "bladesinging-bladesong";
    c.toggles.bladesong = true;
    markFeatureEffect(c, song, "Песнь клинка", 60, "Только дома");
    const first = heroProfile(c), view = seated(first), back = projectResources(c, { ...view, clock: 43 });
    expect(JSON.stringify(first)).not.toContain("Только дома");
    expect(back.vitals?.features).toEqual([{ id: song, name: "Песнь клинка", remaining: 42, detail: "Только дома" }]);
    expect(back.vitals?.active).toBeUndefined();
    const sheet = derive(back);
    expect(sheet.ac.value).toBe(14);
    expect(sheet.speed.value).toBe(40);
    expect(checkSources({ sheet, kind: "check", ability: "dex", skillId: "stealth" }).adv).toEqual([]);
    expect(checkSources({ sheet, kind: "check", ability: "dex", skillId: "acrobatics" }).adv).toHaveLength(1);
    expect(atTable(back)(stats.concentration)).toBe(sheet.saves.con.calc.value+2);
    expect(heroProfile(back).effects?.[0].until).toContainEqual({ minutes: 0.7 });
    const ended = projectResources(back, { ...view, token: { ...view.token, effects: [] }, clock: 50 });
    expect(ended.toggles.bladesong).toBeFalsy();
    expect(ended.vitals?.features).toEqual([]);
    expect(derive(ended).ac.value).toBe(12);
    expect(derive(ended).speed.value).toBe(30);
    expect(heroProfile(ended).effects).toBeUndefined();
  });

  it("Н-7. Gear identifies an incompatible card and a two-handed attack, older files keep their format", () => {
    const c = stateHero(["wizard", "bladesinging", 5]);
    c.inventory.push(armor("shield"), { ...armor("greatsword"), uid: "sword" });
    const p = heroProfile(c), card = p.abilities.find(a => a.key === "bladesinging-bladesong");
    expect(card?.key).toBe("bladesinging-bladesong");
    expect(field(c).menu().filter(k=>k.art===card?.key&&!k.reason)).toEqual([]);
    // Щит занимает руку. Двуручное оружие выдаётся после его снятия.
    expect(p.attacks.find(a=>a.id==="sword")).toBeUndefined();
    c.inventory[0].equipped = false;
    expect(derive(c).attacks.find(a => a.uid === "sword")?.props).toContain("twoHanded");
    expect(profileSchema.safeParse(p).success).toBe(true);
    expect(JSON.stringify(uncaptioned(p))).not.toContain("incompatible");
    expect(uncaptioned(p).attacks.some(a => a.twoHanded)).toBe(false);
  });

  it.skipIf(!catalog.races["aasimar-mpmm"])("tells the wings of a revelation the same way", () => {
    const c = stateHero(["fighter", null, 5]);
    c.raceId = "aasimar-mpmm";
    c.choices = { "aasimar-mpmm": ["medium"], "mpmm-celestial-revelation": ["mpmm-radiant-soul"] };
    c.turn = { revelation: { form: "mpmm-radiant-soul", rounds: 10 } };
    expect(heroProfile(c).effectLabels?.find(e => e.name === "С эффектами")?.detail).toBe("полёт +30");
  });

  it("keeps the hero recognisable whatever the table does to him", () => {
    // A paladin's aura needs him conscious, a storm gives swimming, a stone gives speed.
    for (const [_name, build, change] of states) {
      const c = stateHero(build);
      change(c);
      Object.assign(c, { conditions: [], exhaustion: 0 });
      c.hp.current = 20;
      const bound = heroProfile(c, undefined, true);
      const view = seated(bound), now = { round: 40, turn: "", n: 2 }, { effects = [], ...before } = view.token;
      const mark = (id: Condition): ActiveEffect => ({ ...condition(id), uid: "mark:" + id + ":seat", on: "seat", power: 0, since: now });
      for (const flag of ["grappled", "restrained", "paralyzed", "stunned", "unconscious", "petrified"] as const) {
        // The present table sends its effects, an earlier build only the six flags.
        for (const token of [{ ...before, effects: impose(effects, mark(flag), { now }).effects }, { ...before, movement: { conditions: { [flag]: true } } }]) {
          const held = projectResources(c, { ...view, token });
          expect(held.conditions).toContain(flag);
          expect(sameBuild(heroProfile(held, undefined, true), bound), `${_name}, ${flag}`).toBe(true);
        }
      }
      const down = projectResources(c, { ...view, concentration: null, focus: null, deathSaves: { ok: 0, fail: 1 },
        token: { ...view.token, health: { ...bound.hp, current: 0 }, effects: breakConcentration(effects, "seat", { now, quiet: true }).effects } });
      expect(sameBuild(heroProfile(down, undefined, true), bound), `${_name}, zero hit points`).toBe(true);
      expect(down.concentration).toBeNull();
      expect(down.vitals?.effects?.filter(e => e.concentration) ?? []).toEqual([]);
      const acting = projectResources(c, { ...view, turn: view.self, inCombat: true, token: { ...view.token, actions: { action: "used", bonus: true, reaction: true, prone: true } } });
      expect(sameBuild(heroProfile(acting, undefined, true), bound), `${_name}, turn`).toBe(true);
    }
  });

  it("takes the journals of the hero along and leaves only what no sheet knows", async () => {
    const c = stateHero(["artificer", null, 5]), events = [{ at: 1, label: journal, changes: [journal] }];
    c.vitals = { elapsed: 60, events, manual: [privateText], features: [{ id: "elixir-3", name: "Устойчивость", remaining: 60 }] };
    Object.assign(c.vitals.features![0], { secret: privateText });
    c.profiles = { artificer: { events: [journal], tinkering: [{ uid: "toy", mode: "record", text: journal }] }, divine: { last: { name: journal, lines: [journal] } } };
    Object.assign(c.profiles, { unknown: privateText });
    const home = await device([c]);
    const text = await gameFile(home.first());
    const { character } = home.readGameFile(text);
    expect(JSON.stringify(JSON.parse(text))).not.toContain(privateText);
    expect(home.campaignCharacter(character)).not.toContain(privateText);
    expect(JSON.parse(home.campaignCharacter(character))).toMatchObject({ profiles: { artificer: { events: [journal] } }, vitals: { events } });
    const { unknown: _unknown, ...profiles } = c.profiles as Record<string, unknown>;
    expect(character.profiles).toEqual(profiles);
    expect(character.vitals).toEqual({ elapsed: 60, events, manual: [], features: [{ id: "elixir-3", name: "Устойчивость", remaining: 60 }] });
  });

  it("never takes a number from the profile in the file, whoever has written it", async () => {
    const c = stateHero(["wizard", "bladesinging", 9]);
    c.toggles.bladesong = true;
    c.spells = ["levitate", "contact-other-plane", "hold-person"].map(id => ({ id, classId: "wizard", prepared: true }));
    const home = await device([c]);
    const text = await gameFile(home.first()), { profile, profileVersion: _version, ...bare } = JSON.parse(text);
    const own = heroProfile(home.readGameFile(text).character);
    expect(own).toMatchObject({ ac: 12, speed: 30 });
    for (const written of [
      { ...profile, ac: 99 }, { ...profile, ac: derive(c).ac.value, speed: 40, travel: undefined },
      { ...profile, spells: profile.spells.map((s: object) => ({ ...s, save: null })) },
      { ...profile, spells: profile.spells.map(({ mod: _mod, ...s }: { mod?: number }) => s), resistances: undefined }, null,
    ]) expect(heroProfile(home.readGameFile(JSON.stringify({ ...bare, profile: written })).character)).toEqual(own);
  });


  it("M-16. Два срока после выгрузки героя домой, снятие последней причины и независимая отметка", async () => {
    const c = stateHero(["cleric", null, 5]);
    const home = await device([c]), view = seated(heroProfile(c)), since = { round: 40, turn: "", n: 3 };
    const poison = (uid: string, minutes: number): ActiveEffect => ({
      ...condition("poisoned", [{ minutes }]), uid, on: "seat", from: uid, power: 0, since,
    });
    const back = projectResources(c, { ...view, names: { a: "Орк", b: "Мира" },
      token: { ...view.token, effects: [poison("a", 0.1), poison("b", 1)] } });
    const copy = () => home.readHeroFile(home.writeHeroFile(back)).hero;
    const timed = copy(), marked = copy();
    expect(heroProfile(timed).effects?.map(e => e.key)).toEqual(["poisoned", "poisoned"]);
    advanceTime(timed, 6);
    expect(timed.conditions).toContain("poisoned");
    expect(heroProfile(timed).effects?.map(e => e.key)).toEqual(["poisoned"]);
    advanceTime(timed, 54);
    expect(timed.conditions).not.toContain("poisoned");
    expect(heroProfile(timed).effects ?? []).toEqual([]);
    setManualCondition(marked, "poisoned", true);
    advanceTime(marked, 60);
    expect(marked.conditions).toContain("poisoned");
    expect(heroProfile(marked).effects?.map(e => e.key)).toEqual(["poisoned"]);
    setManualCondition(marked, "poisoned", false);
    expect(marked.conditions).not.toContain("poisoned");
  });

  it.each(["spell", "feature"])("M-16. Чужая невидимость и своя (%s) после возвращения не становятся ручной отметкой", async source => {
    const c = source === "spell" ? stateHero(["wizard", "evocation", 9]) : stateHero(["monk", "open-hand", 18]);
    const home = await device([c]), view = seated(heroProfile(c));
    const spell = "greater-invisibility";
    const other: ActiveEffect = { ...oldMark(spell), uid: "other", on: "seat", from: "mage",
      rule: spell, power: 4, since: { round: 40, turn: "", n: 1 } };
    const back = projectResources(c, { ...view, names: { mage: "Мира" }, token: { ...view.token, effects: [other] } });
    const next = home.readHeroFile(home.writeHeroFile(back)).hero;
    expect(next.conditions).toContain("invisible");
    advanceTime(next, 6);
    if (source === "spell") {
      next.concentration = spell;
      markSpellEffect(next, spell, 4);
    } else markFeatureEffect(next, "empty-body", "Пустое тело", 60);
    expect(next.vitals?.manual ?? []).not.toContain("invisible");
    advanceTime(next, 54);
    expect(next.conditions).toContain("invisible");
    advanceTime(next, 6);
    expect(next.conditions).not.toContain("invisible");
    expect(heroProfile(next).effects?.some(e => e.conditions.includes("invisible")) ?? false).toBe(false);
  });

  it("brings home what the table has imposed and leaves there what it has ended", async () => {
    const c = stateHero(["cleric", null, 5]);
    spellOn("shield-of-faith", 1)(c);
    const home = await device([c]), ac = derive(home.first()).ac.value, view = seated(heroProfile(c, undefined, true)), now = { round: 40, turn: "", n: 3 };
    const bane: ActiveEffect = { ...oldMark("bane"), uid: "1", on: "seat", from: "witch", rule: "bane", power: 1, since: now };
    const fear: ActiveEffect = { ...condition("frightened", [{ rounds: 5, edge: { of: "target", at: "turnEnd" } }]), uid: "2", on: "seat", from: "witch", power: 0, since: now };
    const poison: ActiveEffect = { ...condition("poisoned"), uid: "3", on: "seat", power: 0, since: now };
    const ended = breakConcentration(view.token.effects!, "seat", { now }).effects;
    const live = projectResources(c, { ...view, concentration: null, names: { witch: "Ведьма" }, token: { ...view.token, effects: [...ended, bane, fear, poison] } });
    home.replaceHero(home.readHeroFile(home.writeHeroFile(live)).hero);
    const back = home.first();
    expect(derive(back).ac.value).toBe(ac - 2);
    expect([back.concentration, back.vitals!.effects, back.conditions]).toEqual([null, [], ["frightened", "poisoned"]]);
    expect(back.vitals!.active).toMatchObject([{ key: "bane", from: "Ведьма" }, { key: "frightened", from: "Ведьма" }]);
    // The table gets the poison as a mark again, and the fear once, from the one who has caused it.
    expect(heroProfile(back).effects!.map(e => e.key)).toEqual(["poisoned", "bane", "frightened"]);
  });
});
describe("the personal and game origins share only the selected hero", () => {
  it("takes own names, effects and notes of things along, and the table gets no notes", async () => {
    const c = mage();
    const stats = { name: "Вдова", dice: "3d6", magical: true, attackBonus: 1, effect: privateText, abilityBonuses: { con: 2 } };
    c.inventory[0] = { ...c.inventory[0], baseId: "dagger", custom: null, equipped: true, stats };
    const home = await device([c]);
    home.state().writeNotes(c.id, "Личный журнал");
    home.state().writeNotes(c.id, "Личная вещь", "one");
    const text = await gameFile(home.first());
    const played = home.readGameFile(text).character;
    expect(played.inventory[0]).toMatchObject({ stats, notes: "Личная вещь" });
    expect(played).toMatchObject({ notes: "Личный журнал", story: { history: privateText } });
    expect(home.campaignCharacter(played)).not.toMatch(/Вдова|Личная вещь|Личный журнал|Запись только/);
    expect(JSON.stringify(heroProfile(played, undefined, true))).not.toMatch(/Личная вещь|Личный журнал/);
    expect(derive(played).attacks[0].magical).toBe(true);
    expect(derive(played).hpMax.value).toBe(derive(home.first()).hpMax.value);
    expect(heroProfile(played, undefined, true).inventory![0]).toMatchObject({ own: { name: "Вдова", effect: privateText }, stats: { dice: "3d6", magical: true } });
    const live = structuredClone(played);
    live.inventory[0].qty = 2;
    live.inventory[0].stats!.name = "Вдовец";
    home.replaceHero(home.readHeroFile(home.writeHeroFile(live)).hero);
    expect(home.first().inventory[0]).toEqual({ ...c.inventory[0], stats: { ...stats, name: "Вдовец" }, notes: "Личная вещь", qty: 2 });
    expect(home.first().notes).toBe("Личный журнал");
  });

  it("retains the psychic dagger after a game and ignores a tampered profile", async () => {
    const c = mage();
    const extraDamage = [{ type: "psychic" as const, dice: "3d6" }];
    c.inventory[0] = { ...c.inventory[0], baseId: "dagger", custom: null, equipped: true,
      stats: { magical: true, extraDamage, effect: privateText, name: privateText } };
    const home = await device([c]);
    const text = await gameFile(home.first());
    const file = JSON.parse(text);
    expect(file.profileVersion).toBe(3);
    expect(file.profile.attacks[0]).toMatchObject({ magical: true, damageType: "piercing", extraDamage });
    const played = home.readGameFile(text).character;
    // An earlier build knows no names of attacks. This one finds the name the hero has brought.
    expect(file.profile.attacks[0]).not.toHaveProperty("name");
    expect(heroProfile(home.first()).attacks[0].name).toBe(privateText.slice(0, 120));
    expect(heroProfile(played).attacks[0]).toMatchObject({ ...file.profile.attacks[0], name: privateText.slice(0, 120) });
    expect(uncaptioned(heroProfile(played)).attacks[0]).toEqual(file.profile.attacks[0]);
    expect(derive(played).attacks[0].extra).toEqual([{ dice: "3к6", type: "psychic" }]);
    file.profile.attacks[0].extraDamage[0].dice = "8d6";
    expect(heroProfile(home.readGameFile(JSON.stringify(file)).character).attacks[0].extraDamage).toEqual(extraDamage);
    home.replaceHero(home.readHeroFile(home.writeHeroFile(played)).hero);
    expect(home.first().inventory[0].stats).toMatchObject({ magical: true, extraDamage, effect: privateText });
  });

  it("clears a removed damage bonus on return without dropping the private description", async () => {
    const c = mage();
    c.inventory[0] = { ...c.inventory[0], baseId: "dagger", custom: null, equipped: true,
      stats: { magical: true, damageBonus: 2, effect: privateText } };
    const home = await device([c]);
    const played = home.readGameFile(await gameFile(home.first())).character;
    delete played.inventory[0].stats!.damageBonus;
    home.replaceHero(home.readHeroFile(home.writeHeroFile(played)).hero);
    expect(home.first().inventory[0].stats).toEqual({ magical: true, effect: privateText });
  });

  it.skipIf(!catalog.races["aasimar-mpmm"])("transfers only the chosen MPMM revelation and keeps the hero's size and stats", async () => {
    const c = blankCharacter();
    c.raceId = "aasimar-mpmm";
    c.raceBonusChoice = ["dex", "cha"];
    c.classes[0].level = 3;
    c.choices = { "aasimar-mpmm": ["small"], "mpmm-celestial-revelation": ["mpmm-radiant-soul"] };
    const home = await device([c]);
    const text = await gameFile(home.first());
    const table = await device([]);
    const stored = table.enter(table.readGameFile(text));
    expect(stored.choices).toEqual(c.choices);
    expect(stored.raceBonusChoice).toEqual(c.raceBonusChoice);
    expect(heroProfile(stored).size).toBe("small");
    expect(heroProfile(stored).abilities.map(a => a.id)).toContain("trait:mpmm-radiant-soul#0");
    expect(stored.supplement?.traits["mpmm-necrotic-shroud"]).toBeUndefined();
    expect(derive(stored).scores.dex.value).toBe(12);
  });

  it.skipIf(!catalog.races.aarakocra)("calculates a hero from a file with an earlier racial calculation afresh", async () => {
    for (const raceId of ["aarakocra", "yuan-ti-pureblood"]) {
      const source = blankCharacter();
      source.raceId = raceId;
      source.hp.current = 5;
      source.inventory = [{ uid: "armor", baseId: "hide-armor", custom: null, qty: 1, magicId: null, equipped: true, attuned: false }];
      const home = await device([source]);
      const text = await gameFile(home.first());
      const c = home.readGameFile(text).character, own = heroProfile(c);
      const old = derive(c);
      if (raceId === "aarakocra") old.otherSpeeds.fly = 50;
      else old.resists = ["poison"];
      const file = { ...JSON.parse(text), profile: heroProfile(c, old, true) };
      expect(file.profile).not.toEqual(own);
      const table = await device([]);
      expect(heroProfile(table.readGameFile(JSON.stringify(file)).character)).toEqual(own);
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
    } finally {
      vi.doUnmock("../data/gen/backgrounds.json");
    }
  });

  it("restores a saved campaign sheet on a blank device without the texts of the owner or stale counters", async () => {
    const home = await device([mage()]);
    const file = home.readGameFile(await gameFile(home.first()));
    const c = file.character;
    const source = home.campaignCharacter(c);
    expect(source).not.toContain(privateText);
    expect(source).not.toMatch(/hidden-key|"notes"|"player"|"alignment"|"story"|"appearance"|"portrait"|"inventory"|"transferId"/);
    expect(JSON.parse(source).log).toEqual(c.log);
    const admission = { characterId: c.id, character: source };
    const p = heroProfile(c, undefined, true);
    const view = {
      ...p, self: "figure", turn: null, xp: 2222, money: { ...p.money!, gp: 100 },
      token: { kind: "hero" as const, id: "figure", health: { ...p.hp, current: 5, temp: 9 },
        slots: { levels: p.slots.max.flatMap((max, index) => max ? [{ level: index + 1, max, current: max - 1 }] : []) } },
    };
    const blank = await device([]);
    const recovered = blank.campaignHero(admission, view);
    expect(recovered).toMatchObject({ id: c.id, hp: { current: 5, temp: 9 }, xp: 2222, money: { gp: 100 } });
    expect(recovered.slotsUsed.slice(0, 2)).toEqual([1, 1]);
    expect(recovered.inventory).toEqual(p.inventory);
    expect(recovered).toMatchObject({ log: c.log, notes: "", player: "" });
    expect(recovered.spells).toEqual(c.spells);
    expect(() => blank.campaignHero({ ...admission, characterId: "another" }, view)).toThrow();
    expect(Object.keys(blank.chars())).toHaveLength(0);
  });

  describe("spell sets", () => {
    // What the EXE knows: the SRD spells, each on the lists of its own book only.
    const srdOnly = () => vi.doMock("../data/gen/spells.json", () => ({ default: catalog.spellList.filter(s => s.source === "srd")
      .map(({ added = [], ...s }) => ({ ...s, classes: s.classes.filter(id => !added.includes(id)) })) }));
    afterEach(() => { vi.doUnmock("../data/gen/spells.json"); });
    /** TCE puts all four on the list of the cleric: two of its own, one of the PHB and one of the SRD. */
    const cauldron = ["spirit-shroud", "summon-celestial", "aura-of-vitality", "sunbeam"];
    function cleric() {
      const c = stateHero(["cleric", null, 11]);
      c.spells = ["sacred-flame", "bane", "aid"].map(id => ({ id, classId: "cleric", prepared: true }));
      c.spellSets = [{ id: "boss", classId: "cleric", name: "Против босса", goal: "Долгий бой", spells: ["bane", ...cauldron] }];
      return c;
    }
    /** What the sheet on this device says of the first set. */
    async function fit(c: Character) {
      const [{ derive }, { applySet }] = await Promise.all([import("../rules/derive"), import("../rules/spellSets")]);
      const { take, over, missing } = applySet(c, derive(c).casting[0], c.spellSets![0]);
      return { take, over, missing };
    }
    const whole = { take: ["bane", ...cauldron], over: [], missing: [] };

    it("bring their spells to the table and to the next phone, Tasha's too", async () => {
      const home = await device([cleric()]), text = await gameFile(home.first()), { supplement } = JSON.parse(text).character;
      expect(Object.keys(supplement.spells).sort()).toEqual(["aura-of-vitality", "spirit-shroud", "summon-celestial"]);
      expect(supplement.classSpells).toEqual([{ spell: "sunbeam", classId: "cleric" }]);

      srdOnly();
      const table = await device([]), { catalog: exe } = await import("../data/catalog");
      expect([exe.spells["spirit-shroud"], exe.spells.sunbeam.classes.includes("cleric")]).toEqual([undefined, false]);
      const hero = table.enter(table.readGameFile(text));
      expect(hero.spellSets).toEqual(cleric().spellSets);
      expect(await fit(hero)).toEqual(whole);

      const { heroProfile } = await import("./profile"), profile = heroProfile(hero, undefined, true);
      const phone = await device([]), taken = phone.campaignHero({ characterId: hero.id, character: table.campaignCharacter(hero) }, seated(profile));
      expect(taken.spellSets).toEqual(hero.spellSets);
      expect(await fit(taken)).toEqual(whole);
    });

    it("let nothing else in with them, and a hero without sets carries no such field", async () => {
      const home = await device([cleric()]), text = await gameFile(home.first()), edit = (change: (c: any) => void) => {
        const file = JSON.parse(text);
        change(file.character);
        return JSON.stringify(file);
      };
      const table = await device([]);
      expect(() => table.readGameFile(edit(c => { c.spellSets = []; }))).toThrow("Некорректные данные");
      expect(() => table.readGameFile(edit(c => { c.supplement.classSpells.push({ spell: "sunbeam", classId: "bard" }); }))).toThrow("Некорректные данные");
      expect(() => table.readGameFile(edit(c => { c.spellSets.push(c.spellSets[0]); }))).toThrow("Некорректные данные");
      const plain = cleric();
      delete plain.spellSets;
      const other = await device([plain]), { character } = JSON.parse(await gameFile(other.first()));
      expect(character).not.toHaveProperty("spellSets");
      expect(character.supplement).toBeUndefined();
    });

    it("come in the file of the new kind as well, with the books up to level 20 and without texts for the table", async () => {
      const c = { ...cleric(), notes: privateText, story: { history: privateText } }, home = await device([c]);
      const text = home.writeHeroFile(home.first()), { file: transferId, saved: exportedAt } = JSON.parse(text);
      srdOnly();
      const table = await device([]), file = table.readGameFile(text);
      expect(file).toMatchObject({ kind: "dnd-game", transferId, exportedAt, character: { notes: privateText } });
      const hero = table.enter(file), copy = table.campaignCharacter(hero);
      expect(hero.supplement).toMatchObject({ growth: 1, subclasses: { grave: { id: "grave" } } });
      expect(JSON.parse(copy).supplement).toEqual(JSON.parse(JSON.stringify(hero.supplement)));
      expect(copy).not.toContain(privateText);
      expect(await fit(hero)).toEqual(whole);
    });

  });

  it("brings a named sword to a blank phone, and a name given at the table outlives the old one", async () => {
    const c = mage(), stats = { magical: true, name: "Вдова", effect: "Тлеет в темноте", effectDice: "2d6" };
    c.inventory = [{ ...item("sword", ""), baseId: "longsword", custom: null, equipped: true, stats }];
    const home = await device([c]), character = home.campaignCharacter(home.first()), profile = heroProfile(c, undefined, true);
    const view = seated(profile), admission = { characterId: c.id, exportedAt: 1, character };
    const { notes: _notes, ...sword } = c.inventory[0];
    expect((await device([])).campaignHero(admission, view).inventory).toEqual([sword]);
    expect(attackName(home.campaignHero(admission, view))).toBe("Вдова");
    // Another phone renames it. This one keeps its own note.
    const renamed = projectResources(c, { ...view, inventory: [{ ...view.inventory![0], own: { name: "Вдовец" } }] });
    expect(renamed.inventory).toEqual([{ ...c.inventory[0], stats: { magical: true, name: "Вдовец" } }]);
    // A table of an earlier build says nothing about names, and that takes none away.
    const { own: _own, ...silent } = view.inventory![0];
    expect(projectResources(c, { ...view, inventory: [silent] }).inventory).toEqual(c.inventory);
  });

  it("opens on another phone after a spell of a book has been replaced at the table", async () => {
    const c = mage();
    c.spells.push({ id: "chromatic-orb", classId: "wizard", prepared: true });
    const table = await device([c]), books = { ...heroSupplement(c)!, spells: { "chromatic-orb": catalog.spells["chromatic-orb"] } };
    table.state().update(c.id, x => {
      x.supplement = books;
      x.spells = x.spells.filter(s => s.id !== "chromatic-orb");
    });
    const hero = table.first(), copy = table.sheetCopy(hero), profile = heroProfile(hero, undefined, true);
    expect(JSON.parse(copy.character)).not.toHaveProperty("supplement");
    expect(JSON.parse(copy.character)).toEqual((({ supplement: _s, ...rest }) => rest)(JSON.parse(table.campaignCharacter(hero))));
    expect(JSON.parse(copy.books!)).toEqual(books);
    const taken = (await device([])).campaignHero({ characterId: c.id, ...copy }, seated(profile));
    expect(taken.spells.map(s => s.id)).toEqual(["magic-missile"]);
    expect(Object.keys(taken.supplement!.spells)).toEqual(["chromatic-orb"]);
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
    const text = await gameFile(home.first());
    const file = JSON.parse(text);
    expect(Object.keys(file.character.supplement.spells)).toEqual(["test-beam"]);
    expect(JSON.stringify(file.profile)).not.toContain(spell.desc[0]);
    expect(file.profile.spells.some((s: { id: string }) => s.id === spell.id)).toBe(true);
    const table = await device([]);
    const stored = table.enter(table.readGameFile(text));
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

  it("exports a minimal game build, comes home whole", async () => {
    const a = mage(), b = mage();
    b.notes = "Дневник другой Миры";
    const home = await device([a, b]);
    const text = await gameFile(home.first());
    expect(text).not.toMatch(/[^\x00-\x7f]/);
    expect(JSON.parse(text).character).toMatchObject({ notes: privateText, story: { history: privateText }, inventory: [{ notes: privateText }, {}] });
    expect(text).not.toMatch(/hidden-key|"secret"|"otherHeroes"|"checkedBy"|"comments"|"turn"/);
    expect(text).not.toContain(b.id);
    expect(text).toContain("magic-missile");
    const before = home.save();
    const game = await device([]);
    const file = game.readGameFile(text);
    const c = game.enter(file);
    expect(c.id).toBe(a.id);
    expect(heroProfile(c, undefined, true)).toMatchObject({ xp: 100, money: { gp: 23 } });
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
    expect(Object.keys(game.chars())).toEqual([c.id]);
    const downloaded = game.writeHeroFile(game.first());
    expect(downloaded).not.toMatch(/hidden-key|"secret"|"otherHeroes"|"checkedBy"|"comments"|"turn"/);

    const returned = await device(before);
    returned.state().update(c.id, x => {
      x.notes += " — дописано";
      x.inventory.push(item("home", "Домашняя вещь"));
      x.conditions.push("poisoned");
    });
    returned.replaceHero(returned.readHeroFile(downloaded).hero);
    const restarted = await device(returned.save());
    expect(Object.keys(restarted.chars())).toEqual([a.id, b.id]);
    expect(restarted.chars()[b.id]).toStrictEqual(b);
    const next = restarted.first();
    expect(next).toMatchObject({ notes: privateText, hp: { current: 8 }, exhaustion: 1, inspiration: true, conditions: ["prone", "stunned"], xp: 140 });
    expect(next.inventory.map(i => i.uid)).toEqual(["one", "amulet"]);
    expect(next.inventory).toMatchObject([{ qty: 2, notes: privateText }, { notes: privateText }]);
    expect([next.slotsUsed[0], next.used["arcane-recovery"], next.money.gp, next.money.sp]).toEqual([1, 1, 30, 0]);
  });

  it("lets a hero with a long name in whole, the name is mended before he sits down", async () => {
    const home = await device([mage()]), raw = JSON.parse(await gameFile(home.first())), name = "я".repeat(33);
    const { character } = home.readGameFile(JSON.stringify({ ...raw, character: { ...raw.character, name } }));
    expect(character.name).toBe(name);
    expect(() => heroProfile(character)).toThrow("Имя для стола — до 32 букв. Сейчас 33.");
    expect(heroProfile({ ...character, name: name.slice(1) }).name).toBe(name.slice(1));
    // The name hides no other fault of the file.
    expect(() => home.readGameFile(JSON.stringify({ ...raw, character: { ...raw.character, name, slotsUsed: [9] } }))).toThrow(/Расход ячеек 1 уровня/);
  });

  it("cannot silently accept forged fields, overdrawn slots or an incompatible catalogue", async () => {
    const home = await device([mage()]);
    const text = await gameFile(home.first());
    const raw = JSON.parse(text);
    const before = home.save();
    for (const [wrong, reason] of [
      [{ slotsUsed: [9] }, /Расход ячеек 1 уровня/], [{ used: { "arcane-recovery": 9 } }, /нельзя взять за стол/],
      [{ spells: [{ ...raw.character.spells[0], id: "unknown-spell" }] }, /нет книг для заклинаний/],
      [{ vitals: { active: [{ uid: "1", on: "x", key: "bane" }] } }, /Выберите файл/], [{ exhaustion: "2" }, /Выберите файл/],
    ] as const) expect(() => home.readGameFile(JSON.stringify({ ...raw, character: { ...raw.character, ...wrong } })), JSON.stringify(wrong)).toThrow(reason);
    expect(() => home.readGameFile(text.replace('"dnd-game"', '"dnd-result"'))).toThrow();
    expect(() => home.readGameFile(text.replace('"version":1', '"version":9'))).toThrow();
    expect(home.save()).toBe(before);
  });

  it("reads files of the first version, including heroes first made at the table", async () => {
    for (const created of [false, true]) {
      const deviceA = await device([mage()]);
      const c = deviceA.first();
      const text = created ? await createdFile(c) : await gameFile(c);
      const deviceB = await device([]);
      const file = JSON.parse(text);
      const read = () => created ? deviceB.readHeroFile(JSON.stringify(file)).hero :
        deviceB.readGameFile(JSON.stringify(file)).character;
      expect(file.profileVersion).toBe(2);
      const own = heroProfile(read(), undefined, true);
      delete file.profileVersion;
      delete file.profile.resistances;
      for (const a of file.profile.attacks) for (const key of ["magical", "reach", "range", "damageType"]) delete a[key];
      for (const s of file.profile.spells) for (const key of ["mod", "manual"]) delete s[key];
      expect(heroProfile(read(), undefined, true)).toEqual(own);
    }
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
    const text = await gameFile(home.first());
    expect(text.length).toBeGreaterThan(1024 * 1024);
    const game = home.readGameFile(text);
    expect(home.readHeroFile(home.writeHeroFile(game.character)).hero.name).toBe(c.name);
    const table = await device([c]);
    const created = await createdFile(table.first());
    const fresh = await device([]);
    expect(fresh.readHeroFile(created).hero.inventory[0].custom!.desc).toEqual(c.inventory[0].custom!.desc);
  });

  it("takes home a hero created at the table and back again", async () => {
    const game = await device([mage()]);
    const text = await createdFile(game.first());
    const before = game.save();
    expect(text).not.toMatch(/[^\x00-\x7f]/);
    const home = await device([]);
    home.addHero(home.readHeroFile(text).hero);
    expect(home.first().id).toBe(game.first().id);
    expect(home.first().inventory).toHaveLength(2);
    // The hero has begun his diary at the table, and home has none of it yet.
    expect(home.first()).toMatchObject({ notes: privateText, player: privateText, story: { history: privateText }, inventory: [{ notes: privateText }, {}] });
    home.state().update(home.first().id, c => { c.xp = 300; });
    const next = await gameFile(home.first());
    const sameTable = await device(before);
    const continued = sameTable.enter(sameTable.readGameFile(next));
    expect(continued).toMatchObject({ id: game.first().id, xp: 300, notes: privateText });
    expect(Object.keys(sameTable.chars())).toHaveLength(1);
  });

  it("legacy copy imports remain additive and cannot reuse a game's transfer ID", async () => {
    const home = await device([mage()]);
    const c = home.readGameFile(await gameFile(home.first())).character;
    expect(home.state().importFile(JSON.stringify({ ...c, transferId: "game-file-old" })).imported).toBe(1);
    const copy = home.chars()[home.state().currentId!];
    expect(copy.id).not.toBe(c.id);
    expect(copy.transferId).toBeUndefined();
    const file = home.readGameFile(await gameFile(home.first()));
    const table = await device([]);
    table.enter(file);
    const duplicate = table.state().duplicate(c.id);
    expect(table.chars()[duplicate].transferId).toBeUndefined();
  });
});

it("Вестник бури. После старого файла у героя одна аура, та же среда возвращается домой", async () => {
  // XGE RU, с. 14–15. В прежнем файле три варианта умения в профиле и один выбор в листе.
  const c = stateHero(["barbarian", "storm-herald", 10]);
  const options = ["desert", "sea", "tundra"] as const;
  const variants = (p: ReturnType<typeof heroProfile>) => p.abilities.filter(card => card.id.startsWith("storm-herald-storm-aura#"));
  expect(variants(heroProfile(c))).toHaveLength(0);
  const old = options.flatMap(terrain => variants(heroProfile({ ...c, profiles: { warrior: { terrain } } })));
  expect(old).toHaveLength(3);
  for (const [index, terrain] of options.entries()) {
    c.profiles = { warrior: { terrain, terrainLevel: 10 } };
    const home = await device([c]), text = await gameFile(home.first());
    const saved = home.save(), file = JSON.parse(text);
    file.profile.abilities = [...file.profile.abilities.filter((card: { id: string }) => !card.id.startsWith("storm-herald-storm-aura#")), ...old];
    const table = await device([]);
    const played = table.enter(table.readGameFile(JSON.stringify(file)));
    const sent = heroProfile(played);
    expect(variants(sent).map(card => card.id)).toEqual(["storm-herald-storm-aura#" + index]);
    expect(sent.resistances).toContain(["fire", "lightning", "cold"][index]);
    expect(sent.abilities.some(card => card.id === "storm-herald-shielding-storm#0")).toBe(true);
    const back = table.writeHeroFile(projectResources(played, seated(sent))), returned = await device(saved);
    returned.replaceHero(returned.readHeroFile(back).hero);
    expect(returned.first().profiles?.warrior).toEqual({ terrain, terrainLevel: 10 });
  }
});
