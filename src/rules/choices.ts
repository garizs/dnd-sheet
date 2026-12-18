// Choices are stored by owner: "<feature|trait|background id>", "<owner>#<effect index>",
// "feat:<id>#<i>", "optional:<classId>". When the race, subrace, class, subclass or a feat changes,
// picks of owners that are no longer on the character stay behind as invisible "sleeping" data
// and come back silently if the old option is chosen again. These helpers find and remove them.
import type { Character } from "./character";
import { AASIMAR } from "./aasimar";
import type { Sheet } from "./derive";
import { catalog as defaultCatalog, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";

export interface StaleChoice {
  key: string;
  /** human name of the owner, for the "choices reset" notice */
  owner: string;
}

const ownerOf = (key: string) => key.replace(/#\d+$/, "");

/** Choice keys whose owner exists in the catalog but is not active on this character. Unknown owners are kept. */
export function staleChoices(c: Character, sheet: Sheet, cat: Catalog = catalogFor(c)): StaleChoice[] {
  const features = new Set(sheet.features.map((f) => f.feature.id));
  const traits = new Set(sheet.traits.map((t) => t.id));
  const feats = new Set(sheet.feats.map((f) => f.id));
  const classes = new Set(c.classes.map((e) => e.classId));
  const out: StaleChoice[] = [];
  for (const key of Object.keys(c.choices)) {
    if (!(c.choices[key] ?? []).length) continue;
    const owner = ownerOf(key);
    if (owner === AASIMAR && c.raceId !== AASIMAR) {
      out.push({ key, owner: "размер аасимара" });
    } else if (owner.startsWith("feat:")) {
      const id = owner.slice(5);
      if (cat.feats[id] && !feats.has(id)) out.push({ key, owner: `черта «${cat.feats[id].name}»` });
    } else if (owner.startsWith("optional:")) {
      const id = owner.slice(9);
      if (cat.classes[id] && !classes.has(id)) out.push({ key, owner: `необязательные умения: ${cat.classes[id].name}` });
    } else if (cat.features[owner]) {
      if (!features.has(owner)) out.push({ key, owner: cat.features[owner].name });
    } else if (cat.traits[owner]) {
      if (!traits.has(owner)) out.push({ key, owner: cat.traits[owner].name });
    } else if (cat.backgrounds[owner]) {
      if (c.backgroundId !== owner) out.push({ key, owner: `предыстория «${cat.backgrounds[owner].name}»` });
    }
  }
  return out;
}

/** Human list of owners, without repeats: "Особенности варианта человека, черта «Драчун»" */
export function staleOwners(list: StaleChoice[]): string {
  return [...new Set(list.map((s) => s.owner))].join(", ");
}

/**
 * The PHB/SRD default subrace when a race is picked: the SRD subrace if the race has one
 * (hill dwarf, high elf…), otherwise none — a plain human, not the variant. One rule for the
 * editor and the wizard.
 */
export function defaultSubrace(raceId: string, cat: Catalog = defaultCatalog): string | null {
  const race = cat.races[raceId];
  if (!race) return null;
  return race.subraces.find((s) => cat.subraces[s]?.source === "srd") ?? null;
}
