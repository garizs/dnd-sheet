import { catalog, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { grantedChoices } from "../rules/featureOptions";
import type { Character } from "../rules/character";
import type { CharacterImport } from "../state/saves";

const labels = {
  races: "Расы", subraces: "Подрасы", backgrounds: "Предыстории",
  classes: "Классы", subclasses: "Подклассы", features: "Классовые умения",
  traits: "Расовые особенности", feats: "Черты", spells: "Заклинания",
  equipment: "Снаряжение", magicItems: "Магические предметы",
};
type Category = keyof typeof labels;
export interface CatalogWarning { hero: string; summary: string }

// A backup can include quarantined raw records of any shape.
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
const array = (v: unknown): unknown[] => Array.isArray(v) ? v : [];

/** Only typed references are comparable. Choices also contain ability codes, skills,
 * free text and legacy fields, none of which imply a missing catalog entry. */
function choiceCategory(key: string, cat: Catalog): Category | undefined {
  if (key.startsWith("optional:")) return "features";
  // The variant human trait itself is absent in an SRD-only catalog.
  if (key === "variant-human-traits#2") return "feats";
  const owner = key.replace(/#\d+$/, "");
  const feature = Object.hasOwn(cat.features, owner) ? cat.features[owner] : undefined;
  const trait = Object.hasOwn(cat.traits, owner) ? cat.traits[owner] : undefined;
  if (feature && grantedChoices(feature).some((grant) => grant.key === key)) return "spells";
  if (key === owner) {
    if (feature?.choice?.kind === "feature" || feature?.invocations) return "features";
    if (trait?.spellOptions) return "spells";
    if (trait?.options) return "traits";
  }
}

/** What the hero refers to and the catalogue does not have. */
function absent(value: unknown, cat: Catalog): Map<Category, Set<string>> {
  const hero = record(value), missing = new Map<Category, Set<string>>();
  if (hero.v !== 1 || !Array.isArray(hero.classes)) return missing;
  function check(category: Category, id: unknown) {
    if (typeof id !== "string" || !id.trim() || Object.hasOwn(cat[category], id)) return;
    if (!missing.has(category)) missing.set(category, new Set());
    missing.get(category)!.add(id);
  }
  check("races", hero.raceId);
  check("subraces", hero.subraceId);
  check("backgrounds", hero.backgroundId);
  check("backgrounds", record(hero.customBackground).equipmentId);
  for (const entry of hero.classes) {
    check("classes", record(entry).classId);
    check("subclasses", record(entry).subclassId);
  }
  for (const choice of Object.values(record(hero.asi))) {
    if (record(choice).kind === "feat") check("feats", record(choice).featId);
  }
  for (const [key, values] of Object.entries(record(hero.choices))) {
    const category = choiceCategory(key, cat);
    if (category) for (const id of array(values)) check(category, id);
  }
  for (const spell of array(hero.spells)) check("spells", record(spell).id);
  if (typeof hero.concentration !== "string" || !hero.concentration.startsWith("feature:")) check("spells", hero.concentration);
  for (const item of array(hero.inventory)) {
    check("equipment", record(item).baseId);
    check("magicItems", record(item).magicId);
  }
  return missing;
}

function inspect(value: unknown, cat: Catalog): CatalogWarning[] {
  const missing = absent(value, cat), { name } = record(value);
  if (!missing.size) return [];
  const summary = [...missing].map(([key, ids]) => `${labels[key]} — ${ids.size}`).join(" · ");
  return [{ hero: typeof name === "string" && name.trim() || "Без имени", summary }];
}

function parsed(text: string): unknown {
  try { return JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { return undefined; }
}

/** Count distinct missing definitions per hero without editing or re-normalizing the save.
 * A single hero with an unavailable class or subclass fails before a preview is returned. */
export function catalogWarnings(data: CharacterImport | string, cat?: Catalog): CatalogWarning[] {
  if (typeof data === "string") return inspect(parsed(data), cat ?? catalog);
  return [
    ...data.characters.flatMap(hero => inspect(hero, cat ?? catalogFor(hero))),
    ...data.quarantined.flatMap(entry => inspect(entry.raw, cat ?? catalog)),
  ];
}

/** The way in that works at the table for every hero of the personal sheet: this file brings the books with it. */
export const wayToTable = "Дома откройте меню героя и выберите «Сохранить в файл», а здесь нажмите «Выбрать файл героя» вверху.";
type Book = "classes" | "subclasses" | "backgrounds";
/** The reader names a field of the file, a player needs to know whether a book is missing here or the file is broken.
 * `raw` is the hero as the file holds him. Undefined: the reason is in words already. */
function trouble(reason: string, raw: unknown): Book | "broken" | undefined {
  const field = /^Некорректное поле «(.*)»$/s.exec(reason)?.[1];
  if (field === undefined) return undefined;
  const hero = record(typeof raw === "string" ? parsed(raw) : raw);
  const [, index, key] = /^classes\[(\d+)\]\.(classId|subclassId)$/.exec(field) ?? [];
  const entry = record(array(hero.classes)[Number(index)]);
  const lacks = (category: Book, id: unknown) => typeof id === "string" && !!id.trim() && !Object.hasOwn(catalog[category], id);
  return key === "classId" && lacks("classes", entry.classId) ? "classes"
    : key === "subclassId" && lacks("subclasses", entry.subclassId) ? "subclasses"
    : field === "customBackground.equipmentId" && lacks("backgrounds", record(hero.customBackground).equipmentId) ? "backgrounds" : "broken";
}

/** Why a phone at the table does not open this hero. */
export function tableReason(reason: string, raw: unknown): string {
  const what = trouble(reason, raw);
  if (!what) return reason;
  if (what === "broken") return "Файл героя повреждён, открыть его не получилось.";
  const missing = { classes: "классом", subclasses: "подклассом", backgrounds: "предысторией" }[what];
  return `У стола нет книги с ${missing} этого героя, поэтому из этого файла он здесь не откроется.`;
}

/** The same for the sheet at home. */
export function homeReason(reason: string, raw: unknown): string {
  const what = trouble(reason, raw);
  if (!what) return reason;
  if (what === "broken") return "Файл героя повреждён.";
  return `В каталоге этого листа нет ${{ classes: "класса", subclasses: "подкласса", backgrounds: "предыстории" }[what]} этого героя.`;
}

/** Books of the hero are missing. who: what the file says about him, for the window.
 * undated: see OpenedFile. bare: a file of this kind never brings books, saved anew it lacks them again. */
export class NoBooks extends Error { who?: { name: string; level: number; saved?: number; undated?: true; bare?: true } }

const whose: Record<Category, string> = {
  races: "расы", subraces: "подрасы", backgrounds: "предыстории", classes: "класса", subclasses: "подкласса", features: "умений",
  traits: "расовых особенностей", feats: "черт", spells: "заклинаний", equipment: "снаряжения", magicItems: "магических предметов",
};
/** Why a hero who has come without his books does not open here: a file and the table say the same. Undefined: the books are not the matter.
 * error: what the reader has said, when it has not let him in at all. */
export function booksReason(hero: Character, error?: unknown): string | undefined {
  const what = error === undefined ? undefined : trouble((error as Error).message, hero);
  const kinds = error === undefined ? [...absent(hero, catalogFor(hero)).keys()] : what && what !== "broken" ? [what] : [];
  if (!kinds.length) return undefined;
  const list = kinds.map(kind => whose[kind]).join(", ").replace(/, ([^,]*)$/, " и $1");
  return `В файле нет книг для ${list} героя. Сохраните файл заново в личном листе.`;
}
