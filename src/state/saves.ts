import { fileJson } from "./fileJson";
import { validPendingAttack } from "../rules/pendingAttack";
import { isPendingSpell, savedRollEffects } from "../rules/pendingSpell";
import { isVitalState } from "../rules/vitals";
import { isSpellSets } from "../rules/spellSets";
import { normalizeProfiles } from "../rules/profiles";
import { GENIE, PATRONS } from "../rules/profiles/warlockState";
import { isCompanionState } from "../rules/companion";
import { normalizeChannelUses, normalizeResourceEffects } from "../rules/resources";
import { recoverHeroText } from "./legacyText";
import { skillById } from "../data/catalog";
import { catalogFor, withoutJoined } from "../data/personal";
import { derive } from "../rules/derive";
import { itemStats } from "../rules/itemStats";
import { assertSupplement, assertSupplementVars, printedPages } from "../rules/supplement";
import { isTool } from "../rules/background";
import { blankCharacter, newId, type Character } from "../rules/character";
import { checkSupplementScope, heroSupplement } from "../table/heroSupplement";
import type { RollResult } from "./store";

export const SAVE_KEY = "dnd-sheet-v1";
export interface QuarantinedSave {
  id: string;
  name: string;
  reason: string;
  raw: unknown;
}
export interface SavedState {
  chars: Record<string, Character>;
  /** Validated by the transfer reader. A corrupt receipt must not quarantine the character. */
  transfers?: Record<string, unknown>;
  currentId: string | null;
  seenHints: Record<string, boolean>;
  animateDice: boolean;
  physicalDice: boolean;
  ownTotals: boolean;
  history: RollResult[];
  quarantined: QuarantinedSave[];
}

type Obj = Record<string, unknown>;
const object = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const inFight = (actors: Obj, order: unknown[]) => order.every(id => typeof id === "string" && Object.hasOwn(actors, id));
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === "string";
const bool = (v: unknown): v is boolean => typeof v === "boolean";
const identifier = (v: unknown): v is string => str(v) && !Object.hasOwn(Object.prototype, v) && v !== "prototype";
const nullableId = (v: unknown) => v === null || identifier(v);
const identifiers = (v: unknown): v is string[] => strings(v) && v.every(identifier);
const nullableString = (v: unknown) => v === null || str(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(str);
const packed = (v: unknown) => { try { return str(v) && object(JSON.parse(v)); } catch { return false; } };
const numbers = (v: unknown): v is number[] => Array.isArray(v) && v.every(finite);
const abilities = ["str", "dex", "con", "int", "wis", "cha"];
function requireValue(ok: boolean, path: string): asserts ok {
  // By this name whoever talks to the player knows that these words are not for him.
  if (!ok) throw Object.assign(new Error(`Некорректное поле «${path}»`), { name: "FieldError" });
}
function fields(raw: Obj, checks: Record<string, (v: unknown) => boolean>, prefix = "") {
  for (const [key, check] of Object.entries(checks)) {
    if (Object.hasOwn(raw, key)) requireValue(check(raw[key]), `${prefix}${key}`);
  }
}
function record(v: unknown, check: (value: unknown) => boolean): v is Obj {
  return object(v) && Object.values(v).every(check);
}
function nested(raw: Obj, key: string, defaults: Obj, checks: Record<string, (v: unknown) => boolean>): Obj {
  if (!Object.hasOwn(raw, key)) return defaults;
  requireValue(object(raw[key]), key);
  fields(raw[key], checks, `${key}.`);
  return { ...defaults, ...raw[key] };
}

/** Missing fields from older versions receive defaults. Present malformed fields are never silently discarded. */
export function normalizeCharacter(value: unknown, checkSelection = false): Character {
  requireValue(object(value), "персонаж");
  const raw = value;
  requireValue(raw.v === 1, "v (версия персонажа)");
  const defaults = blankCharacter();
  fields(raw, {
    id: str, name: str, player: str, createdAt: finite, updatedAt: finite,
    transferId: (v) => str(v) && /^[a-zA-Z0-9_-]{6,128}$/.test(v),
    xp: (v) => finite(v) && Number.isSafeInteger(v) && v >= 0,
    raceId: identifier, subraceId: nullableId, backgroundId: nullableId, alignment: nullableString,
    hpMethod: (v) => v === "average" || v === "rolled",
    skills: identifiers, expertise: identifiers, extraProfs: identifiers, languages: identifiers, conditions: identifiers,
    raceBonusChoice: (v) => strings(v) && v.every((a) => abilities.includes(a)),
    choices: (v) => record(v, identifiers), slotsUsed: numbers, pactUsed: finite, exhaustion: finite,
    hitDiceUsed: (v) => record(v, finite), used: (v) => record(v, finite), toggles: (v) => record(v, bool),
    concentration: nullableString, concentrationSlot: (v) => finite(v) && Number.isInteger(v) && v >= 0 && v <= 9,
    inspiration: bool, notes: str, portrait: nullableString, created: bool,
    startingGear: (v) => object(v) && identifiers(v.uids) && finite(v.gp) && v.gp >= 0,
    companions: (v) => record(v, isCompanionState),
    resourceHistory: (v) => Array.isArray(v) && v.length <= 100 && v.every(e =>
      object(e) && str(e.label) && finite(e.at) && Array.isArray(e.changes) && e.changes.every(
        (d: unknown) => object(d) && identifier(d.id) && str(d.name) &&
          (d.art === undefined || identifier(d.art)) && finite(d.from) && finite(d.to))),
    ready: (v) => object(v) && str(v.trigger) && str(v.response) && (v.attackId === undefined || identifier(v.attackId)),
    fight: (v) => v === true,
    personal: v => object(v) && (v.feet === undefined || finite(v.feet)) &&
      (v.pending === undefined || object(v.pending) && object(v.pending.command) && str(v.pending.command.actor) && object(v.pending.answers)) &&
      (v.state === undefined || object(v.state) && object(v.state.actors) && object(v.state.actors.self) &&
        object(v.state.clock) && Array.isArray(v.state.clock.order) &&
        // Чужая цель есть, только пока идёт бой.
        inFight(v.state.actors, v.state.clock.order) && Array.isArray(v.state.active)),
    spellSets: isSpellSets, vitals: isVitalState, pendingAttack: validPendingAttack, pendingSpell: isPendingSpell,
    resourceEffects: object,
    tableRest: (v) => object(v) && !!v.id && identifier(v.id) && packed(v.before) && (v.undone === undefined || v.undone === true) &&
      (v.earlier === undefined || Array.isArray(v.earlier) && v.earlier.every(e => object(e) && !!e.id && identifier(e.id) && packed(e.before))),
    asi: (v) => record(v, (a) => object(a) && (a.kind === "feat" ? identifier(a.featId) : a.kind === "asi" && record(a.abilities, finite))),
  });
  const c = { ...defaults, ...raw } as Character;
  if (raw.profiles !== undefined) c.profiles = normalizeProfiles(raw.profiles);
  // The kind of the genie lay among the states of the class before it became a choice.
  const genie = object(raw.profiles) && object(raw.profiles.powers) ? raw.profiles.powers.genie : undefined;
  if (str(genie) && Object.hasOwn(PATRONS, genie) && !c.choices[GENIE] && c.classes.some(e => e.subclassId === "genie")) c.choices = { ...c.choices, [GENIE]: ["genie-" + genie] };
  if (raw.resourceEffects) c.resourceEffects = normalizeResourceEffects(raw.resourceEffects);
  const { supplement } = raw;
  if (supplement !== undefined) {
    assertSupplement(supplement, c);
    const books = withoutJoined(printedPages(supplement));
    if (books) c.supplement = books;
    else delete c.supplement;
  }
  const catalog = catalogFor(c);
  c.base = nested(raw, "base", defaults.base, Object.fromEntries(abilities.map((a) => [a, finite]))) as Character["base"];
  c.money = nested(raw, "money", defaults.money, { cp: finite, sp: finite, ep: finite, gp: finite, pp: finite }) as Character["money"];
  c.hp = nested(raw, "hp", defaults.hp, { current: finite, temp: finite, maxOverride: (v) => v === null || finite(v) }) as Character["hp"];
  c.deathSaves = nested(raw, "deathSaves", defaults.deathSaves, { ok: finite, fail: finite, stable: bool }) as Character["deathSaves"];
  requireValue(Array.isArray(raw.classes) && raw.classes.length > 0, "classes");
  const seen = new Set<string>();
  c.classes = raw.classes.map((entry, index) => {
    const path = `classes[${index}]`;
    requireValue(object(entry), path);
    requireValue(identifier(entry.classId) && Object.hasOwn(catalog.classes, entry.classId) && !seen.has(entry.classId), `${path}.classId`);
    requireValue(finite(entry.level) && Number.isInteger(entry.level) && entry.level >= 1 && entry.level <= 20, `${path}.level`);
    fields(entry, { subclassId: nullableId, hpRolls: (v) => Array.isArray(v) && v.every((n) => n === null || finite(n)) }, `${path}.`);
    seen.add(entry.classId);
    if (entry.subclassId != null) requireValue(str(entry.subclassId) && catalog.classes[entry.classId].subclasses.includes(entry.subclassId), `${path}.subclassId`);
    return { subclassId: null, hpRolls: [], ...entry, classId: entry.classId, level: entry.level };
  });
  requireValue(c.classes.reduce((total, e) => total + e.level, 0) <= 20, "classes (суммарный уровень выше 20)");
  if (Object.hasOwn(raw, "spells")) {
    requireValue(Array.isArray(raw.spells), "spells");
    c.spells = raw.spells.map((entry, i) => {
      requireValue(object(entry) && identifier(entry.id) && identifier(entry.classId), `spells[${i}]`);
      fields(entry, { prepared: bool, always: bool }, `spells[${i}].`);
      return { prepared: false, ...entry } as Character["spells"][number];
    });
  }
  if (Object.hasOwn(raw, "inventory")) {
    requireValue(Array.isArray(raw.inventory), "inventory");
    c.inventory = raw.inventory.map((entry, i) => {
      requireValue(object(entry), `inventory[${i}]`);
      const stats = itemStats.optional().safeParse(entry.stats);
      requireValue(stats.success, `inventory[${i}].stats`);
      fields(entry, { uid: str, baseId: nullableId, magicId: nullableId, qty: finite, equipped: bool, attuned: bool, twoHanded: bool, offHand: bool, notes: str }, `inventory[${i}].`);
      if (entry.custom !== undefined && entry.custom !== null) {
        requireValue(object(entry.custom) && str(entry.custom.name), `inventory[${i}].custom`);
        fields(entry.custom, { desc: str, weight: finite }, `inventory[${i}].custom.`);
      }
      return { uid: newId(), baseId: null, magicId: null, custom: null, qty: 1, equipped: false, attuned: false, ...entry,
        ...(stats.data && { stats: stats.data }) } as Character["inventory"][number];
    });
  }
  if (Object.hasOwn(raw, "log")) requireValue(Array.isArray(raw.log) && raw.log.every((e) => object(e) && finite(e.at) && str(e.label) && str(e.text) && finite(e.total)), "log");
  for (const [key, names] of [["appearance", ["age", "height", "weight", "eyes", "hair", "skin"]], ["story", ["personality", "ideals", "bonds", "flaws", "allies", "history"]]] as const) {
    if (!Object.hasOwn(raw, key)) continue;
    requireValue(object(raw[key]), key);
    fields(raw[key], Object.fromEntries(names.map((name) => [name, str])), `${key}.`);
  }
  if (raw.customBackground !== undefined && raw.customBackground !== null) {
    requireValue(object(raw.customBackground), "customBackground");
    fields(raw.customBackground, { name: str, feature: str, description: str, skills: identifiers, tools: identifiers, languages: identifiers, equipmentId: nullableId }, "customBackground.");
    const background = { name: "", feature: "", description: "", skills: [], tools: [], languages: [], ...raw.customBackground } as NonNullable<Character["customBackground"]>;
    requireValue(background.skills.length <= 2, "customBackground.skills (не больше двух навыков)");
    requireValue(background.tools.length + background.languages.length <= 2, "customBackground.tools + languages (не больше двух владений)");
    requireValue(background.skills.every((id) => Object.hasOwn(skillById, id)), "customBackground.skills");
    requireValue(background.tools.every((id) => isTool(catalog.ref.proficiencies[id]?.type)), "customBackground.tools");
    requireValue(background.languages.every((id) => catalog.ref.languages.some((l) => l.id === id)), "customBackground.languages");
    for (const field of ["skills", "tools", "languages"] as const)
      requireValue(new Set(background[field]).size === background[field].length, `customBackground.${field}`);
    if (background.equipmentId) requireValue(Object.hasOwn(catalog.backgrounds, background.equipmentId), "customBackground.equipmentId");
    c.customBackground = background;
  }
  if (Object.hasOwn(raw, "turn")) {
    requireValue(object(raw.turn), "turn");
    fields(raw.turn, { revelation: (v) => object(v) && str(v.form) && finite(v.rounds) &&
      Number.isInteger(v.rounds) && v.rounds >= 1 && v.rounds <= 10 }, "turn.");
    fields(raw.turn, { action: nullableString, bonus: nullableString, reaction: nullableString, attacks: finite, extraActions: finite, limited: bool, once: (v) => record(v, finite), outsideTurn: bool, spells: (v) => Array.isArray(v) && v.every((spell) => object(spell) && str(spell.economy) && ["action", "bonus", "reaction", "free", "none", "passive"].includes(spell.economy) && finite(spell.level) && Number.isInteger(spell.level) && spell.level >= 0 && spell.level <= 9), pool: (v) => v === null || (object(v) && str(v.label) && finite(v.left)) }, "turn.");
  }
  if (c.supplement) {
    // Installed copies can change their selections (e.g. drop concentration)
    // between reloads. Files imported for the first time may not carry extra rows.
    if (checkSelection) checkSupplementScope(c);
    else {
      const view = derive(c, catalog);
      const vars: Record<string, number> = { prof: view.prof.value, level: view.level, walk: view.speed.value,
        "hp.max": view.hpMax.value, attacks: view.attacksPerAction };
      for (const [k, row] of Object.entries(view.scores)) vars["score." + k] = row.value;
      for (const [k, n] of Object.entries(view.mods)) vars["mod." + k] = n;
      for (const cls of c.classes) {
        const data = catalog.classes[cls.classId]?.levels[cls.level - 1]?.cs ?? {};
        for (const [k, n] of Object.entries(data)) if (typeof n === "number") vars["cs." + cls.classId + "." + k] = n;
      }
      assertSupplementVars(vars);
    }
  }
  c.used = { ...c.used };
  normalizeChannelUses(c);
  return c;
}

export function quarantine(raw: unknown, reason: string, name = "Повреждённое сохранение"): QuarantinedSave {
  return { id: newId(), name: object(raw) && str(raw.name) && raw.name ? raw.name : name, reason, raw };
}
export function emptySavedState(): SavedState {
  return { chars: {}, currentId: null, seenHints: {}, animateDice: true, physicalDice: false, ownTotals: false, history: [], quarantined: [] };
}
export function normalizeSavedState(value: unknown, checkSelection = false): SavedState {
  const result = emptySavedState();
  if (!object(value) || !object(value.chars)) {
    result.quarantined.push(quarantine(value, "Не удалось прочитать список персонажей"));
    return result;
  }
  if (Array.isArray(value.quarantined)) {
    result.quarantined = value.quarantined.map((q) => object(q) && str(q.id) && str(q.name) && str(q.reason) && Object.hasOwn(q, "raw") ? q as unknown as QuarantinedSave : quarantine(q, "Повреждённая запись восстановления"));
  }
  const chars: [string, Character][] = [];
  for (const [id, raw] of Object.entries(value.chars)) {
    try { chars.push([id, { ...normalizeCharacter(raw, checkSelection), id }]); }
    catch (error) { result.quarantined.push(quarantine(raw, (error as Error).message, `Персонаж ${id}`)); }
  }
  result.chars = Object.fromEntries(chars);
  if (object(value.transfers)) result.transfers = value.transfers;
  result.currentId = str(value.currentId) && Object.hasOwn(result.chars, value.currentId) ? value.currentId : null;
  if (record(value.seenHints, bool)) result.seenHints = value.seenHints as Record<string, boolean>;
  if (bool(value.animateDice)) result.animateDice = value.animateDice;
  if (bool(value.physicalDice)) result.physicalDice = value.physicalDice;
  if (bool(value.ownTotals)) result.ownTotals = value.ownTotals;
  if (Array.isArray(value.history)) result.history = value.history.filter(isSavedRoll).slice(0, 100);
  return result;
}

export interface CharacterImport { characters: Character[]; quarantined: QuarantinedSave[]; recovered?: boolean }
// An invalid optional row in the dice tray should never prevent opening an otherwise healthy save.
function isSavedRoll(r: unknown): r is RollResult {
  return object(r) && str(r.id) && finite(r.at) && str(r.label) && str(r.dice) && finite(r.total)
    && (r.forcedHit === undefined || str(r.forcedHit))
    && [r.note, r.art, r.subtitle, r.verdict, r.damageType, r.formula].every(value => value === undefined || str(value))
    && Array.isArray(r.parts) && r.parts.every(p => object(p) && str(p.label) && (str(p.value) || finite(p.value)))
    && (r.faces === undefined || Array.isArray(r.faces) && r.faces.every(f => object(f) && finite(f.d) && finite(f.v)))
    && savedRollEffects(r);
}

/** A backup is additive: imports receive fresh IDs and never replace heroes already on the device. */
export function parseCharacterImport(text: string, recover = true): CharacterImport {
  const parsed = readImport(text);
  if (recover) for (const hero of parsed.characters) {
    if (recoverHeroText(hero)) parsed.recovered = true;
  }
  return parsed;
}

function readImport(text: string): CharacterImport {
  let data: unknown;
  try { data = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Не удалось прочитать JSON. Выберите файл .json из этого приложения."); }
  if (object(data) && data.format === "dnd-sheet-backup" && data.version === 1 && Array.isArray(data.characters)) {
    const result: CharacterImport = { characters: [], quarantined: [] };
    for (const raw of data.characters) {
      try { result.characters.push(normalizeCharacter(raw, true)); }
      catch (e) { result.quarantined.push(quarantine(raw, (e as Error).message)); }
    }
    if (Array.isArray(data.quarantined)) {
      for (const q of data.quarantined) result.quarantined.push(object(q) && Object.hasOwn(q, "raw") ? quarantine(q.raw, str(q.reason) ? q.reason : "Из резервной копии", str(q.name) ? q.name : undefined) : quarantine(q, "Из резервной копии"));
    }
    return result;
  }
  // Also accept the application's existing localStorage snapshot.
  if (object(data) && object(data.state) && Object.hasOwn(data.state, "chars")) {
    const saved = normalizeSavedState(data.state, true);
    return { characters: Object.values(saved.chars), quarantined: saved.quarantined };
  }
  return { characters: [normalizeCharacter(data, true)], quarantined: [] };
}
export function backupJson(chars: Record<string, Character>, quarantined: QuarantinedSave[]): string {
  const characters = Object.values(chars).map(({ transferId, ...hero }) => {
    const { supplement, ...bare } = hero;
    if (!supplement) return hero;
    // The hero has changed since the file came: a subclass is chosen, a spell is gone. Reading refuses the rows left over.
    try {
      const own = heroSupplement(hero, { growth: supplement.growth === 1 });
      return own ? { ...bare, supplement: own } : bare;
    } catch { return hero; } // One broken hero must not take the copy of the others with him.
  });
  return fileJson({ format: "dnd-sheet-backup", version: 1, exportedAt: new Date().toISOString(), characters, quarantined }, 2);
}

export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }
export interface SaveLoad { state: SavedState; error: string | null; blocked: boolean }
export function readSavedState(storage: StorageLike): SaveLoad {
  let raw: string | null;
  try { raw = storage.getItem(SAVE_KEY); }
  catch { return { state: emptySavedState(), error: "Браузер запретил чтение сохранений. Скачайте резервную копию новых героев перед перезагрузкой. Для повторного чтения перезагрузите страницу.", blocked: true }; }
  if (raw === null) return { state: emptySavedState(), error: null, blocked: false };
  try {
    const data: unknown = JSON.parse(raw);
    const state = normalizeSavedState(object(data) ? data.state : data);
    return { state, error: null, blocked: false };
  } catch {
    const state = emptySavedState();
    state.quarantined.push(quarantine(raw, "Хранилище содержит повреждённый JSON"));
    return { state, error: null, blocked: false };
  }
}
export function writeSavedState(storage: StorageLike, state: SavedState): string | null {
  try { storage.setItem(SAVE_KEY, JSON.stringify({ state, version: 0 })); return null; }
  catch { return "Не удалось сохранить изменения на устройстве: хранилище заполнено или недоступно. Скачайте резервную копию до закрытия страницы."; }
}
