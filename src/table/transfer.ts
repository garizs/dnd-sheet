import { heroFields } from "../state/heroFields";
import type { Character } from "../rules/character";
import { fitsFileJson } from "../state/fileJson";
import { readHeroFile } from "./heroFile";
import { heroSupplement, needsBooks } from "./heroSupplement";
import { carried, checkedCharacter, fitTable, game, gameSize, openedCharacter, playable } from "./portable";
import { projectResources, type ConfirmedResources } from "./resources";
export { gameFileSize, gameSize } from "./portable";

export interface GameFile {
  version: 1;
  kind: "dnd-game";
  /** The number of the file. The phone keeps its key of the table under it, see placeOf in Session.tsx. */
  transferId: string;
  exportedAt: number;
  character: Character;
  /** See ReadHero. */
  noTexts?: true; nights?: string[];
}

export function readGameFile(text: string): GameFile {
  if (!fitsFileJson(text, gameSize)) {
    throw new Error("Размер файла героя превышает 2 МиБ.");
  }
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Не удалось прочитать файл героя."); }
  if ((raw as { kind?: unknown } | null)?.kind === "dnd-hero") return boardingPass(text);
  const checked = game.safeParse(raw);
  if (!checked.success) throw new Error("Выберите файл героя из личного листа: меню героя, «Сохранить в файл».");
  const { character, profile: _profile, profileVersion: _version, ...meta } = checked.data;
  return { ...meta, character: checkedCharacter(character) };
}

/** The table still admits a hero by the file of the previous kind. The new one says the same and more. */
function boardingPass(text: string): GameFile {
  const { file, saved, hero, noTexts, nights } = readHeroFile(text);
  return { ...(noTexts && { noTexts }), ...(nights && { nights }), version: 1, kind: "dnd-game", transferId: file, exportedAt: saved, character: fitTable(hero) };
}

/** The sets of spells of both versions. They are written past the table, so another version of the hero may not have
 * them yet. Of two with the same number the one of hero stays. Their spells come along,
 * or the sheet would not know them. Nothing to add: the same object. */
export function keepSets(hero: Character, phone: Character): Character {
  const { supplement, spellSets: brought = [] } = hero, { supplement: old, spellSets: own = [] } = phone;
  const known = new Set(brought.map(set => set.id));
  if (own.every(set => known.has(set.id))) return hero;
  const next: Character = { ...hero, spellSets: [...brought, ...own.filter(set => !known.has(set.id))] };
  const base = supplement ?? old;
  if (!base) return next;
  // Of all this only what the hero uses is left.
  const books = heroSupplement({ ...next, supplement: { ...base, spells: { ...old?.spells, ...base.spells },
    classSpells: [...base.classSpells ?? [], ...old?.classSpells ?? []] } }, { growth: base.growth === 1 });
  if (books) next.supplement = books;
  else delete next.supplement;
  return next;
}

/** The table takes no longer copy of a hero, see sheetSource there. */
const copySize = 1024 * 1024;
function copyText(fields: object) {
  const text = JSON.stringify(fields);
  if (new TextEncoder().encode(text).length > copySize) throw new Error("Размер героя превышает 1 МиБ.");
  return text;
}
/** The server already stores the portrait and authoritative possessions, and the texts of the owner go
 * their own way. Never copy a whole local save. */
function copyFields(c: Character) {
  const { portrait, inventory, money, xp, ...fields } = carried(c).character;
  return Object.fromEntries(Object.entries(fields).filter(([name]) => heroFields[name as keyof typeof fields].at !== "texts"));
}
export function campaignCharacter(c: Character): string {
  return copyText({ ...copyFields(c), supplement: heroSupplement(c, { growth: c.supplement?.growth === 1 }) });
}
/** The same copy with the book data apart: they weigh hundreds of kilobytes and hardly ever change.
 * short: the table cannot raise this hero, no book of his next levels has come with him. */
export function sheetCopy(c: Character): { character: string; books?: string; short?: true } {
  return { character: copyText(copyFields(c)), ...(c.supplement && { books: JSON.stringify(c.supplement) }), ...(needsBooks(c) && { short: true }) };
}

interface Admission {
  characterId: string;
  character?: string;
  /** Book data that have come apart from the copy: JSON of the supplement, see sheetCopy. */
  books?: string;
  portrait?: string;
}

/** Validate a single authorized character against this device's catalogue
 * before touching its storage. Live counters come from the private view. */
export function campaignHero(admission: Admission, view: ConfirmedResources): Character {
  const { character, characterId, portrait, books } = admission;
  if (!character || character.length > copySize || characterId !== view.characterId) {
    throw new Error("За столом выбран другой герой.");
  }
  const { inventory, money, xp } = view;
  const checked = playable.parse({ ...JSON.parse(character), ...(books && { supplement: JSON.parse(books) }), portrait: portrait ?? null, inventory, money, xp });
  if (checked.id !== characterId) throw new Error("За столом выбран другой герой.");
  // He may have changed at the table since: a replaced spell leaves its row in the book data. The table has let him in already.
  const c = openedCharacter(checked, false);
  const current = projectResources(c, view);
  delete current.turn;
  delete current.personal;
  return current;
}
