import { z } from "zod";
import { conditionById } from "../data/catalog";
import { newId, type Character } from "../rules/character";
import { normalizeCharacter } from "../state/saves";
import { saveTransfer, useStore } from "../state/store";
import { catalogWarnings } from "./catalogWarnings";
import { baseline, departure, previewResult, transferId } from "./gameResult";
import { heroProfile } from "./profile";
import { possessions, sharedPossessions } from "./possessions";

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
});

const game = z.strictObject({
  version: z.literal(1), kind: z.literal("dnd-game"), transferId,
  exportedAt: z.int().nonnegative(), character: playable, profile: z.unknown(),
});
const created = z.strictObject({
  version: z.literal(1), kind: z.literal("dnd-created"),
  exportedAt: z.int().nonnegative(), character: playable, profile: z.unknown(),
});
export interface GameFile {
  version: 1;
  kind: "dnd-game";
  transferId: string;
  exportedAt: number;
  character: Character;
}

export const gameSize = 1024 * 1024;

export function readGameFile(text: string): GameFile {
  if (text.length > gameSize || new TextEncoder().encode(text).byteLength > gameSize) {
    throw new Error("Размер файла героя превышает 1 МиБ.");
  }
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Не удалось прочитать файл героя."); }
  const checked = game.safeParse(raw);
  if (!checked.success) throw new Error("Выберите файл «Взять на игру» из личного листа. Для старого файла используйте «Загрузить героя».");
  const { character, profile, ...meta } = checked.data;
  return { ...meta, character: checkedCharacter(character, profile, meta.transferId) };
}

function checkedCharacter(character: z.infer<typeof playable>, profile: unknown, transferId?: string): Character {
  const missing = catalogWarnings({ characters: [character as Character], quarantined: [] });
  if (missing.length) throw new Error("В игровом каталоге нет части данных героя. " + missing[0].summary +
    ". Сверьте состав героя с мастером или подключите личный лист напрямую.");
  let c: Character;
  try {
    c = normalizeCharacter({ ...character, ...(transferId && { transferId }) });
    // Recompute from the local catalogue. A supplied profile is for comparison
    // only; never accept bonuses, spells or counters from it as trusted inputs.
    if (JSON.stringify(heroProfile(c, undefined, true)) !== JSON.stringify(profile)) throw new Error();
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
  const profile = heroProfile(c, undefined, true);
  const fields = playable.safeParse({
    ...c,
    ...sharedPossessions(c),
    customBackground: c.backgroundId ? null : c.customBackground,
    conditions: c.conditions.filter(k => Object.hasOwn(conditionById, k)),
    used: Object.fromEntries(profile.resources.map(r => [r.id, r.used])),
  });
  if (!fields.success) throw new Error("Проверьте характеристики героя, снаряжение и портрет перед экспортом.");
  return { character: fields.data, profile };
}

export function exportGameFile(c: Character): string {
  const { chars, transfers } = useStore.getState();
  if (c !== chars[c.id] || c.transferId || c.created === false) {
    throw new Error("Откройте готового героя в личном листе и повторите экспорт.");
  }
  const previous = z.object({ exportedAt: z.int() }).safeParse(transfers?.[c.id]);
  const exportedAt = Math.max(Date.now(), previous.success ? previous.data.exportedAt + 1 : 0);
  const id = newId();
  const text = JSON.stringify({
    kind: "dnd-game", version: 1, transferId: id, exportedAt, ...portable({ ...c, transferId: id }),
  });
  readGameFile(text);
  saveTransfer(c, { origin: "home", transferId: id, exportedAt, base: baseline(c), applied: false });
  return text;
}

/** A hero first created at a game has no pending personal export to merge into. */
export function gameSave(c: Character): string {
  if (c.transferId || c.created === false) throw new Error("Для этого героя нужен файл итогов сессии.");
  const exportedAt = Date.now();
  const text = JSON.stringify({ kind: "dnd-created", version: 1, exportedAt, ...portable(c) });
  if (new TextEncoder().encode(text).byteLength > gameSize) throw new Error("Размер файла героя превышает 1 МиБ.");
  const { chars, transfers } = useStore.getState();
  if (chars[c.id] && !departure.safeParse(transfers?.[c.id]).success) {
    // Mark this game origin as replaceable by a future export from home.
    // The server projection remains separate from the persisted character.
    saveTransfer(chars[c.id], { origin: "table-created", exportedAt });
  }
  return text;
}

export function previewReturn(text: string, selectedId?: string) {
  if (text.length > gameSize) throw new Error("Слишком большой файл итогов.");
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Не удалось прочитать файл итогов."); }
  const file = created.safeParse(raw);
  if (!file.success) return { ...previewResult(text, selectedId), created: false };
  if (selectedId) throw new Error("Для нового героя выберите «Вернуть итоги» в списке персонажей.");
  const hero = checkedCharacter(file.data.character, file.data.profile);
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
