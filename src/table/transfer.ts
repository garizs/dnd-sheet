import { z } from "zod";
import { conditionById } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { staleChoices } from "../rules/choices";
import { derive, legacyRaceSheet } from "../rules/derive";
import { newId, type Character } from "../rules/character";
import { fileJson, fitsFileJson, maxEscapeExpansion } from "../state/fileJson";
import { downloadFile } from "../state/download";
import { normalizeCharacter } from "../state/saves";
import { saveTransfer, useStore } from "../state/store";
import { catalogWarnings } from "./catalogWarnings";
import { baseline, departure, previewResult, transferId } from "./gameResult";
import { heroProfile } from "./profile";
import { possessions, sharedPossessions, withSharedItems } from "./possessions";
import { heroSupplement } from "./heroSupplement";
import { projectResources, type ConfirmedResources } from "./resources";

// The sheet save can contain private notes, imported unknown properties and a
// complete story. Select only gameplay fields, including inside nested lists.
// Visible names and mechanical choices travel. The private journal never does.
const key = z.string().min(1).max(256).refine(k => k !== "prototype" && !Object.hasOwn(Object.prototype, k));
const ids = z.array(key);
const ability = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
const counters = z.record(key, z.int().nonnegative());
const number = z.number();
const playable = z.object({
  v: z.literal(1), id: key, name: z.string(), createdAt: number, updatedAt: number,
  portrait: z.string().regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/).nullish(),
  raceId: key, subraceId: key.nullable(), backgroundId: key.nullable(),
  customBackground: z.object({
    name: z.string(), skills: ids, tools: ids, languages: ids, equipmentId: key.nullish(),
  }).nullish(),
  classes: z.array(z.object({
    classId: key, subclassId: key.nullable(), level: z.int(), hpRolls: z.array(number.nullable()),
  })).min(1).max(20),
  base: z.record(ability, number), raceBonusChoice: z.array(ability),
  hpMethod: z.enum(["average", "rolled"]),
  asi: z.record(key, z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("asi"), abilities: z.partialRecord(ability, number) }),
    z.object({ kind: z.literal("feat"), featId: key }),
  ])),
  skills: ids, expertise: ids, extraProfs: ids, languages: ids,
  choices: z.record(key, z.array(z.string().max(512))),
  spells: z.array(z.object({ id: key, classId: key, prepared: z.boolean(), always: z.boolean().optional() })),
  ...possessions.shape,
  hp: z.object({ current: number, temp: number, maxOverride: number.nullable() }),
  hitDiceUsed: counters, deathSaves: z.object({ ok: number, fail: number, stable: z.boolean().optional() }),
  slotsUsed: z.array(z.int().nonnegative()).max(9), pactUsed: z.int().nonnegative(), used: counters,
  conditions: ids, exhaustion: number, concentration: key.nullable(), concentrationSlot: number.optional(),
  inspiration: z.boolean(), toggles: z.record(key, z.boolean()),
  // The full shape and safe expression/markup subsets are checked in
  // normalizeCharacter before resolving a single reference from this field.
  supplement: z.unknown().optional(),
});

const portableFields = {
  version: z.literal(1), exportedAt: z.int().nonnegative(), character: playable,
  profile: z.unknown(), profileVersion: z.literal([2, 3]).optional(),
};
const game = z.strictObject({ ...portableFields, kind: z.literal("dnd-game"), transferId });
const created = z.strictObject({ ...portableFields, kind: z.literal("dnd-created") });
export interface GameFile {
  version: 1;
  kind: "dnd-game";
  transferId: string;
  exportedAt: number;
  character: Character;
}

export const gameSize = 1024 * 1024;
export const gameFileSize = maxEscapeExpansion * gameSize;

export function readGameFile(text: string): GameFile {
  if (!fitsFileJson(text, gameSize)) {
    throw new Error("Размер файла героя превышает 1 МиБ.");
  }
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Не удалось прочитать файл героя."); }
  const checked = game.safeParse(raw);
  if (!checked.success) throw new Error("Выберите файл «Взять на игру» из личного листа. Для старого файла используйте «Загрузить героя».");
  const { character, profile, profileVersion, ...meta } = checked.data;
  return { ...meta, character: checkedCharacter(character, profile, profileVersion, meta.transferId) };
}

function matchesProfile(c: Character, received: unknown, profileVersion?: number): boolean {
  const expected = heroProfile(c, undefined, true);
  const stored = JSON.stringify(received);
  if (stored === JSON.stringify(expected)) return true;
  // EEPC p. 5 and VGM p. 122. Preserve existing book exports without
  // accepting arbitrary speeds, defences, counters or other profile edits.
  if (c.supplement?.traits["aarakocra-flight"] || c.supplement?.traits["poison-immunity"]) {
    const base = c.toggles.rage ? { ...c, toggles: { ...c.toggles, rage: false } } : c;
    return stored === JSON.stringify(heroProfile(base, legacyRaceSheet(base), true));
  }
  // The first v1 files predate attack ranges, resistances and spell modifiers.
  // Compare one complete historical shape (4d70950). Never drop fields from
  // the incoming profile or accept a mix of new values and legacy omissions.
  if (profileVersion || c.supplement) return false;
  delete expected.resistances;
  expected.attacks = expected.attacks.map(({ id, toHit, damage, critFrom, offHand }) =>
    ({ id, toHit, damage, critFrom, offHand }));
  expected.spells = expected.spells.map(({ mod: _mod, manual: _manual, ...original }) => original);
  return stored === JSON.stringify(expected);
}

function checkedCharacter(character: z.infer<typeof playable>, profile: unknown, profileVersion?: number, transferId?: string): Character {
  let c: Character;
  try { c = normalizeCharacter({ ...character, ...(transferId && { transferId }) }, true); }
  catch {
    throw new Error("Некорректные данные героя или его личных способностей. Сохраните файл заново в обновлённом листе.");
  }
  const missing = catalogWarnings({ characters: [c], quarantined: [] }, catalogFor(c));
  if (missing.length) throw new Error("В игровом каталоге нет части данных героя. " + missing[0].summary +
    ". Сверьте состав героя с мастером или подключите личный лист напрямую.");
  try {
    // Recompute from the local catalogue. A supplied profile is for comparison
    // only; never accept bonuses, spells or counters from it as trusted inputs.
    if (!matchesProfile(c, profile, profileVersion)) throw new Error();
  } catch {
    throw new Error("Расчёты героя не совпадают. Сверьте версию листа и каталога со столом и заново сохраните файл.");
  }
  return c;
}

const gameReceipt = z.discriminatedUnion("origin", [
  z.object({ origin: z.literal("table"), transferId, exportedAt: z.int() }),
  z.object({ origin: z.literal("table-created"), exportedAt: z.int() }),
]);

export function installGameFile(file: GameFile): Character {
  const { character, transferId, exportedAt } = file;
  const { chars, transfers } = useStore.getState();
  const existing = chars[character.id];
  if (existing) {
    const record = gameReceipt.safeParse(transfers?.[character.id]);
    if (!record.success || (record.data.origin === "table" && record.data.transferId !== existing.transferId)) {
      throw new Error("В этом браузере уже есть личный лист того же героя. Исходник сохранён.");
    }
    if (existing.transferId === transferId) {
      // A re-scan after a disconnect must never restore the initial resources.
      useStore.getState().select(existing.id);
      return existing;
    }
    if (record.data.exportedAt >= exportedAt) throw new Error("Этот файл устарел. Выберите последний файл для игры.");
    // The local game copy may have accumulated private notes as well.
    character.notes = existing.notes;
    character.story = existing.story;
    character.log = existing.log;
    const items = new Map(existing.inventory.map(item => [item.uid, item]));
    for (const item of character.inventory) item.notes = items.get(item.uid)?.notes;
  }
  saveTransfer(character, { origin: "table", transferId, exportedAt }, true);
  return character;
}

function portable(c: Character) {
  c = withSharedItems(c);
  const profile = heroProfile(c, undefined, true);
  const sheet = derive(c);
  const stale = new Set(staleChoices(c, sheet).map(row => row.key));
  const active = new Set(sheet.features.map(row => row.feature.id));
  const choices = Object.fromEntries(Object.entries(c.choices).filter(([id]) => !stale.has(id)).map(([id, values]) =>
    [id, id.startsWith("optional:") ? values.filter(value => active.has(value)) : values]));
  const asi = Object.fromEntries(Object.entries(c.asi).filter(([key]) => {
    const [classId, level] = key.split(":");
    return c.classes.some(cls => cls.classId === classId && cls.level >= Number(level));
  }));
  const fields = playable.safeParse({
    ...c,
    ...sharedPossessions(c),
    supplement: heroSupplement(c),
    choices, asi,
    customBackground: c.backgroundId ? null : c.customBackground,
    conditions: c.conditions.filter(k => Object.hasOwn(conditionById, k)),
    used: Object.fromEntries(profile.resources.map(r => [r.id, r.used])),
  });
  if (!fields.success) throw new Error("Проверьте характеристики героя, снаряжение и портрет перед экспортом.");
  // Older clients must reject new mechanics instead of silently stripping them.
  const profileVersion = fields.data.inventory.some(item => item.stats) ? 3 : 2;
  return { character: fields.data, profile, profileVersion };
}

/** The server already stores the portrait and authoritative possessions.
 * Never copy a whole local save, an export receipt, notes or owner secrets. */
export function campaignCharacter(c: Character): string {
  const { portrait, inventory, money, xp, ...fields } = portable(c).character;
  const text = JSON.stringify(fields);
  if (new TextEncoder().encode(text).length > gameSize) throw new Error("Размер героя превышает 1 МиБ.");
  return text;
}

interface Admission {
  characterId: string;
  transferId?: string;
  character?: string;
  exportedAt: number;
  portrait?: string;
}

/** Validate a single authorized character against this device's catalogue
 * before touching its storage. Live counters come from the private view. */
export function campaignHero(admission: Admission, view: ConfirmedResources): Character {
  const { character, characterId, portrait, transferId: receipt } = admission;
  if (!character || character.length > gameSize || characterId !== view.characterId) {
    throw new Error("За столом выбран другой герой.");
  }
  const { inventory, money, xp } = view;
  const checked = playable.parse({ ...JSON.parse(character), portrait: portrait ?? null, inventory, money, xp });
  if (checked.id !== characterId) throw new Error("За столом выбран другой герой.");
  const c = normalizeCharacter({ ...checked, ...(receipt && { transferId: transferId.parse(receipt) }) }, true);
  const missing = catalogWarnings({ characters: [c], quarantined: [] }, catalogFor(c));
  if (missing.length) throw new Error("В игровом каталоге нет части данных героя. " + missing[0].summary);
  const current = projectResources(c, view);
  delete current.turn;
  return current;
}

export function installCampaignHero(c: Character, exportedAt: number) {
  const { chars, transfers, select } = useStore.getState();
  const existing = chars[c.id];
  if (existing) {
    if (existing.transferId !== c.transferId || departure.safeParse(transfers?.[c.id]).success) {
      throw new Error("На этом устройстве уже есть другая версия героя. Сохраните её перед возвратом или используйте другой браузер.");
    }
    // Preserve local annotations and any unconfirmed offline edits. The
    // regular conflict dialog compares these with the new private view.
    select(c.id);
    return existing;
  }
  saveTransfer(c, c.transferId ? { origin: "table", transferId: c.transferId, exportedAt }
    : { origin: "table-created", exportedAt }, true);
  return c;
}

export function exportGameFile(c: Character, downloadName?: string): string {
  const { chars, transfers } = useStore.getState();
  if (c !== chars[c.id] || c.transferId || c.created === false) {
    throw new Error("Откройте готового героя в личном листе и повторите экспорт.");
  }
  const previous = z.object({ exportedAt: z.int() }).safeParse(transfers?.[c.id]);
  const exportedAt = Math.max(Date.now(), previous.success ? previous.data.exportedAt + 1 : 0);
  const id = newId();
  const text = fileJson({
    kind: "dnd-game", version: 1, transferId: id, exportedAt, ...portable({ ...c, transferId: id }),
  });
  readGameFile(text);
  const receipt = { origin: "home", transferId: id, exportedAt, base: baseline(c), applied: false };
  if (downloadName) downloadFile(text, downloadName, send => saveTransfer(c, receipt, false, send));
  else saveTransfer(c, receipt);
  return text;
}

/** A hero first created at a game has no pending personal export to merge into. */
export function gameSave(c: Character): string {
  if (c.transferId || c.created === false) throw new Error("Для этого героя нужен файл итогов сессии.");
  const exportedAt = Date.now();
  const text = fileJson({ kind: "dnd-created", version: 1, exportedAt, ...portable(c) });
  if (!fitsFileJson(text, gameSize)) throw new Error("Размер файла героя превышает 1 МиБ.");
  const { chars, transfers } = useStore.getState();
  if (chars[c.id] && !departure.safeParse(transfers?.[c.id]).success) {
    // Mark this game origin as replaceable by a future export from home.
    // The server projection remains separate from the persisted character.
    saveTransfer(chars[c.id], { origin: "table-created", exportedAt });
  }
  return text;
}

export function previewReturn(text: string, selectedId?: string) {
  if (text.length > gameSize && !fitsFileJson(text, gameSize)) throw new Error("Слишком большой файл итогов.");
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Не удалось прочитать файл итогов."); }
  const file = created.safeParse(raw);
  if (!file.success) return { ...previewResult(text, selectedId), created: false };
  if (selectedId) throw new Error("Для нового героя выберите «Вернуть итоги» в списке персонажей.");
  const hero = checkedCharacter(file.data.character, file.data.profile, file.data.profileVersion);
  function check() {
    if (Object.hasOwn(useStore.getState().chars, hero.id)) throw new Error("Герой уже есть в личном листе. Копия не создана.");
  }
  check();
  return {
    hero, changes: [], created: true, exportedAt: file.data.exportedAt,
    apply() {
      check();
      saveTransfer(hero, { origin: "created", exportedAt: file.data.exportedAt }, true);
    },
  };
}
