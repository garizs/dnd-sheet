import { actsFor, catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { derive } from "../rules/derive";
import { grantedChoices, pickedGrants, subclassSpells } from "../rules/featureOptions";
import { listedSpells } from "../rules/listedSpells";
import { assertSupplementVars, type HeroSupplement } from "../rules/supplement";

const families = ["spells", "classes", "subclasses", "features", "traits", "feats", "races", "subraces", "backgrounds"] as const;

// Export the actual, resolved character. Never include a directory, an entire
// book, unrelated subclasses, options or the player's full spell catalogue.
export function heroSupplement(c: Character): HeroSupplement | undefined {
  const cat = catalogFor(c);
  const acts = actsFor(c);
  const sheet = derive(c, cat);
  if (c.supplement) assertSupplementVars(sheet.actVars);
  const result: HeroSupplement = {
    version: 1, spells: {}, classes: {}, subclasses: {}, features: {}, feats: {},
    races: {}, subraces: {}, traits: {}, backgrounds: {}, acts: {},
  };
  function include<K extends typeof families[number]>(kind: K, id?: string | null) {
    if (!id || !Object.hasOwn(cat[kind], id)) return;
    const row = cat[kind][id];
    if (!row.source || row.source === "srd") return;
    Object.assign(result[kind], { [id]: row });
    const key = kind === "features" ? id : kind === "traits" ? "trait:" + id : kind === "feats" ? "feat:" + id : "";
    if (key && Object.hasOwn(acts, key)) result.acts[key] = acts[key];
  }
  include("races", c.raceId);
  include("subraces", c.subraceId);
  include("backgrounds", c.backgroundId ?? c.customBackground?.equipmentId);
  for (const entry of c.classes) {
    include("classes", entry.classId);
    include("subclasses", entry.subclassId);
    if (!entry.subclassId || result.subclasses[entry.subclassId]) continue;
    // Links added to otherwise shared SRD definitions by the personal builder.
    // PHB 2014 pp. 60, 68–69. Retain only grants active at this level.
    for (const row of subclassSpells(c, entry, cat)) {
      if ((entry.subclassId === "life" && row.spell === "guardian-of-faith") ||
          (entry.subclassId === "land" && row.feature === "circle-of-the-land-underdark")) {
        (result.granted ??= []).push({ subclass: entry.subclassId, ...row });
      }
    }
  }
  for (const f of sheet.features) {
    include("features", f.feature.id);
    if (f.feature.id === "circle-of-the-land" && f.feature.level === 3) result.circleChoice = true;
    for (const g of grantedChoices(f.feature)) for (const spell of pickedGrants(c, g, cat)) include("spells", spell);
  }
  for (const row of sheet.traits) include("traits", row.id);
  for (const row of sheet.feats) include("feats", row.id);
  for (const entry of listedSpells(c, sheet)) include("spells", entry.spell.id);
  for (const spell of c.spells) {
    include("spells", spell.id);
    if (result.classes[spell.classId] && cat.spells[spell.id]?.source === "srd" &&
        cat.spells[spell.id].classes.includes(spell.classId)) {
      (result.classSpells ??= []).push({ spell: spell.id, classId: spell.classId });
    }
  }
  include("spells", c.concentration);
  return result.circleChoice || result.granted?.length || families.some(f => Object.keys(result[f]).length) ? result : undefined;
}

/** Structural validation happens before the first derive(). Require every
 * attached definition and grant to belong to the actual selected hero too. */
export function checkSupplementScope(c: Character) {
  const input = c.supplement;
  if (!input) return;
  const expected = heroSupplement(c);
  const problem = "В файле есть данные, которые не относятся к выбранному герою.";
  if (!expected || input.circleChoice !== expected.circleChoice) throw new Error(problem);
  for (const category of [...families, "acts"] as const) {
    if (Object.keys(input[category]).some(id => !Object.hasOwn(expected[category], id))) throw new Error(problem);
  }
  for (const link of ["classSpells", "granted"] as const) {
    if (JSON.stringify(input[link] ?? []) !== JSON.stringify(expected[link] ?? [])) throw new Error(problem);
  }
}
