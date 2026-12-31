import { copyName, renumbered, type Character } from "../rules/character";
import { type CharacterImport, normalizeCharacter, parseCharacterImport } from "../state/saves";
import { saveTransfer, StorageFull, useStore } from "../state/store";
import { booksReason, homeReason, NoBooks } from "./catalogWarnings";
import { readHeroFile } from "./heroFile";
import { ownBooks } from "./heroSupplement";

// The hero at home. A file takes his place whole or stands beside him, and his earlier versions stay here.

/** Earlier heroes, new ones first. hero: JSON with the books this program does not have itself.
 * It lies in transfers[id], in one write with the hero. */
export interface HomeRecord { origin: "files"; v: 2; kept: { at: number; why: string; hero: string }[] }

/** A broken line goes away alone: the heroes beside it are still good. */
export function keptOf(record: unknown): HomeRecord["kept"] {
  const { kept } = Object(record) as { kept?: unknown };
  return !Array.isArray(kept) ? [] : (kept as unknown[]).flatMap(row => {
    const { at, why, hero } = Object(row) as { at?: unknown; why?: unknown; hero?: unknown };
    return typeof at === "number" && typeof why === "string" && typeof hero === "string" ? [{ at, why, hero }] : [];
  });
}

const maxKept = 3;

/** What a file brings: one hero or a backup copy of many. saved: when it was written.
 * undated: the file does not say that, and saved is the last change of its hero. */
export interface OpenedFile extends CharacterImport { saved?: number; undated?: true;
  /** See ReadHero. */
  noTexts?: true; nights?: string[] }

type RawFile = { kind?: unknown; format?: unknown; exportedAt?: unknown; v?: unknown; classes?: unknown };
/** A file without a kind: a hero saved by an earlier build, a backup copy, or a file of another program.
 * The reason comes in words, `cause` keeps the one of the reader: the table has words of its own for it. */
function readPersonal(text: string, raw: RawFile, recover: boolean): CharacterImport {
  try { return parseCharacterImport(text, recover); }
  catch (cause) {
    if (raw.format === "dnd-sheet-backup") throw new Error("Резервная копия повреждена или записана более новой версией листа.");
    if (raw.v !== 1 && !Array.isArray(raw.classes)) throw new Error("Это не файл героя и не резервная копия листа.");
    throw new Error(homeReason((cause as Error).message, raw), { cause });
  }
}

export function openFile(text: string, recover = true): OpenedFile {
  let raw: RawFile;
  try { raw = Object(JSON.parse(text.replace(/^\uFEFF/, ""))) as RawFile; }
  catch { throw new Error("Не удалось прочитать файл. Выберите файл героя или резервную копию листа."); }
  if (typeof raw.kind === "string") {
    const { hero, saved, noTexts, nights } = readHeroFile(text);
    return { characters: [hero], quarantined: [], saved, noTexts, ...(nights && { nights }) };
  }
  const file = readPersonal(text, raw, recover);
  if (!file.characters.length && !file.quarantined.length) throw new Error("В файле нет героев.");
  const written = raw.format === "dnd-sheet-backup" && typeof raw.exportedAt === "string" ? Date.parse(raw.exportedAt) : NaN;
  if (!Number.isNaN(written)) return { ...file, saved: written };
  // A personal file of an earlier build carries no date but the one of the hero.
  return file.characters.length === 1 ? { ...file, saved: file.characters[0].updatedAt, undated: true } : file;
}

/** The books are missing: whose he is and why. raw: the hero of a file without a kind, as it holds him.
 * error: why he does not open at all. */
function needBooks(raw: unknown, { saved, undated }: Pick<OpenedFile, "saved" | "undated"> = {}, error?: unknown) {
  const reason = booksReason(raw as Character, error);
  if (!reason) return;
  const { name, classes, updatedAt } = raw as Character, own = saved === undefined;
  throw Object.assign(new NoBooks(reason), { who: {
    name: typeof name === "string" ? name : "", level: classes.reduce((sum, row) => sum + (Number(row?.level) || 0), 0),
    saved: own ? Number(updatedAt) || undefined : saved, ...((own || undated) && { undated: true }), bare: true,
  } satisfies NoBooks["who"] });
}

/** The same for a table. It has the SRD alone, so a hero without his books would not open on any phone:
 * NoBooks says so before he is sent. */
export function openForTable(text: string): OpenedFile {
  let file: OpenedFile;
  try { file = openFile(text); }
  catch (error) {
    const { cause } = error as Error;
    if (cause) needBooks(JSON.parse(text.replace(/^\uFEFF/, "")), {}, cause);
    throw error;
  }
  const { characters, quarantined } = file;
  // Of several heroes the table takes none.
  if (characters.length + quarantined.length === 1) {
    if (characters.length) needBooks(characters[0], file);
    else needBooks(quarantined[0].raw, file, new Error(quarantined[0].reason));
  }
  return file;
}

/** At home the books are whole: only what this program does not know stays with the hero. */
function homeBooks(c: Character): Character {
  if (!c.supplement) return c;
  const { supplement, ...bare } = c, own = ownBooks(supplement);
  const next: Character = own ? { ...bare, supplement: own } : bare;
  try {
    normalizeCharacter(structuredClone(next), false);
    return next;
  } catch {
    // The rows that are left do not stand without the others.
    return c;
  }
}

/** The hero who gives up his place would be lost: only the player may agree to that. */
export class NoRoomForHim extends Error {
  constructor(who: string) { super(`На устройстве нет места для ${who} героя. В листе ничего не изменилось. Сначала сохраните его в файл.`); }
}

/** The rows, then without the oldest one, and so on down to the newest alone. */
const shorter = <T>(rows: T[]) => rows.map((_, i) => rows.slice(0, rows.length - i));

/** When the storage is full, the earlier heroes give way, the oldest first, but never the newest: he has just given up
 * his place, and nothing changes until there is room for him. lose: the player goes on without him.
 * Says whether he is kept. */
function store(hero: Character, kept: HomeRecord["kept"], who = "прежнего", lose = !kept.length): boolean {
  for (const rows of [...shorter(kept), ...(lose ? [...shorter(kept.slice(1)), []] : [])]) {
    try {
      saveTransfer(hero, { origin: "files", v: 2, kept: rows } satisfies HomeRecord, true);
      return rows[0] === kept[0];
    } catch (error) {
      if (!(error instanceof StorageFull)) throw error;
    }
  }
  throw lose ? new StorageFull() : new NoRoomForHim(who);
}

/** The hero of the file appears here. His number is taken: he is another hero from now on, with a number of his own. */
export function addHero(hero: Character): void {
  const { transferId: _old, ...c } = hero;
  const { chars } = useStore.getState();
  store(homeBooks(Object.hasOwn(chars, c.id) ? { ...renumbered(c), name: copyName(c.name, Object.values(chars)) } : c), []);
}

/** The hero of the file takes the place of the one with the same number, whole. No room for the one from before: NoRoomForHim,
 * and nothing has changed. lose: goes on without him then, and says false. */
export function replaceHero(hero: Character, lose?: true): boolean {
  const { chars, transfers } = useStore.getState(), { transferId: _old, ...c } = hero;
  const current = Object.hasOwn(chars, c.id) ? chars[c.id] : undefined;
  return store(homeBooks(c), current ? keepHero(current, keptOf(transfers?.[c.id]), "Перед заменой") : [], "прежнего", lose);
}

/** The earlier heroes with this one before them. */
export function keepHero(hero: Character, kept: HomeRecord["kept"], why: string): HomeRecord["kept"] {
  // Later than everything in the list, even if the clock of the device has gone back.
  const at = Math.max(Date.now(), ...kept.map(row => row.at + 1));
  return [{ at, why, hero: JSON.stringify(homeBooks(hero)) }, ...kept].slice(0, maxKept);
}

const revive = (text: string) => normalizeCharacter(JSON.parse(text) as Character, false);

export function earlierHeroes(id: string): { at: number; why: string; hero: Character }[] {
  return keptOf(useStore.getState().transfers?.[id]).flatMap(({ at, why, hero }) => {
    try { return [{ at, why, hero: revive(hero) }]; }
    catch { return []; }
  });
}

/** The hero of today goes to the kept ones. No room for him: the same as when he is replaced. */
export function returnEarlier(id: string, at: number, lose?: true): boolean {
  const { chars, transfers } = useStore.getState(), kept = keptOf(transfers?.[id]);
  const current = chars[id], entry = kept.find(row => row.at === at);
  if (!current || !entry) throw new Error("Этой версии героя больше нет.");
  return store({ ...revive(entry.hero), updatedAt: Date.now() }, keepHero(current, kept.filter(row => row !== entry), "Перед возвратом"), "нынешнего", lose);
}
