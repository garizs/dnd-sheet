import { catalog, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { grantedChoices } from "../rules/featureOptions";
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

function inspect(value: unknown, cat: Catalog): CatalogWarning[] {
  const hero = record(value);
  if (hero.v !== 1 || !Array.isArray(hero.classes)) return [];
  const missing = new Map<Category, Set<string>>();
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
  check("spells", hero.concentration);
  for (const item of array(hero.inventory)) {
    check("equipment", record(item).baseId);
    check("magicItems", record(item).magicId);
  }
  if (!missing.size) return [];
  const summary = [...missing].map(([key, ids]) => `${labels[key]} — ${ids.size}`).join(" · ");
  return [{ hero: typeof hero.name === "string" && hero.name.trim() || "Без имени", summary }];
}

/** Count distinct missing definitions per hero without editing or re-normalizing the save.
 * A single hero with an unavailable class or subclass fails before a preview is returned. */
export function catalogWarnings(data: CharacterImport | string, cat?: Catalog): CatalogWarning[] {
  if (typeof data === "string") {
    let raw: unknown;
    try { raw = JSON.parse(data.replace(/^\uFEFF/, "")); }
    catch { return []; }
    return inspect(raw, cat ?? catalog);
  }
  return [
    ...data.characters.flatMap(hero => inspect(hero, cat ?? catalogFor(hero))),
    ...data.quarantined.flatMap(entry => inspect(entry.raw, cat ?? catalog)),
  ];
}
