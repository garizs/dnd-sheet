import { optionRestriction, subclassSpells } from "./featureOptions";
import { catalog } from "../data/catalog";
import { guide } from "../data/guide";
import { backgroundOf, customOf, isTool } from "./background";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import { choiceKey, countAt } from "./effects";

// PHB Quick Build has no spell suggestions for some prepared casters.
// These are app defaults, always filtered through the class list.
const suggestions: Record<string, string[]> = {
  cleric: ["sacred-flame", "guidance", "thaumaturgy", "healing-word", "guiding-bolt", "shield-of-faith", "detect-magic", "sanctuary"],
  druid: ["produce-flame", "guidance", "entangle", "healing-word", "faerie-fire", "goodberry", "thunderwave"],
  artificer: ["fire-bolt", "mending", "cure-wounds", "faerie-fire", "detect-magic", "grease"],
  paladin: ["bless", "cure-wounds", "shield-of-faith"],
  ranger: ["hunters-mark", "cure-wounds"],
};

export function suggestedSpells(c: Character, sheet: Sheet) {
  const entry = c.classes[0];
  const id = entry.classId;
  const caster = sheet.casting.find((k) => k.classId === id);
  if (!caster) return [];
  const sub = catalog.subclasses[entry.subclassId ?? ""];
  const preset = new Set(sub?.spellMode === "expanded" ? [] : subclassSpells(c, entry).map((s) => s.spell));
  for (const grant of sheet.racialSpells) if (grant.classId === id) preset.add(grant.spellId);
  const mine = c.spells.filter((s) => s.classId === id);
  let cantrips = caster.cantrips - mine.filter((s) => !catalog.spells[s.id]?.level).length;
  let leveled = (id === "wizard" ? 6 : caster.known ?? caster.prepared?.value ?? 0)
    - mine.filter((s) => catalog.spells[s.id]?.level).length;
  const recommended = [...(guide.classes[id]?.quickBuild?.spells ?? []), ...(suggestions[id] ?? [])];
  return recommended.filter((key) => {
    const s = catalog.spells[key];
    if (!s || preset.has(key) || mine.some((k) => k.id === key) || !s.classes.includes(caster.list ?? id) || s.level > caster.maxLevel) return false;
    return s.level === 0 ? cantrips-- > 0 : leveled-- > 0;
  });
}

export function takeSpells(c: Character, sheet: Sheet) {
  const classId = c.classes[0].classId;
  const caster = sheet.casting.find((k) => k.classId === classId);
  if (!caster) return;
  let left = (caster.prepared?.value ?? Infinity) - c.spells.filter((s) => s.classId === classId && s.prepared && catalog.spells[s.id]?.level).length;
  for (const id of suggestedSpells(c, sheet)) {
    c.spells.push({ id, classId, prepared: catalog.spells[id].level === 0 || left-- > 0 });
  }
}

export function languageBudget(c: Character, sheet: Sheet) {
  const race = catalog.races[c.raceId];
  const sub = catalog.subraces[c.subraceId ?? ""];
  return (race?.languageChoice?.n ?? 0) + (sub?.languageChoice?.n ?? 0)
    + (backgroundOf(c)?.languageChoice?.n ?? 0) + (sheet.traits.some((t) => t.id === "extra-language") ? 1 : 0);
}

/** Only fill empty places in the wizard. Manual selections take priority. */
export function fillChoices(c: Character, sheet: Sheet) {
  const tools = new Set(sheet.profs);
  const spoken = new Set([...(catalog.races[c.raceId]?.languages ?? []), ...c.languages,
    ...sheet.effectLanguages, ...(customOf(c)?.languages ?? [])]);
  const languages = catalog.ref.languages.filter((l) => l.type === "Standard").map((l) => l.id);
  const add = (list: string[], count: number, pool: string[], taken = new Set<string>()) => {
    for (const id of pool) {
      if (list.length >= count) break;
      if (!taken.has(id) && !list.includes(id)) {
        list.push(id);
        taken.add(id);
      }
    }
  };
  add(c.languages, languageBudget(c, sheet), languages, spoken);
  for (const { feature: f, classId } of sheet.features) {
    if (!f.choice) continue;
    const level = c.classes.find((e) => e.classId === classId)!.level;
    const n = countAt(f.choice.n, level);
    const picks = c.choices[f.id] ??= [];
    if (f.choice.kind === "expertise") {
      const skills = Object.keys(sheet.skills).filter((s) => sheet.skills[s].prof === "prof");
      add(picks, n, [...c.skills.filter((s) => skills.includes(s)), ...skills], new Set(c.expertise));
      c.expertise = [...new Set([...c.expertise, ...picks])];
    } else if (f.choice.kind === "enemy" && level === 1) add(picks, n, ["Нежить"]);
    else if (f.choice.kind === "terrain" && level === 1) add(picks, n, ["Лес"]);
    else if (f.choice.kind === "feature") {
      const options = (f.choice.options ?? []).filter((id): id is string => !!id && !!catalog.features[id] && !optionRestriction(c, f, catalog.features[id], level));
      const preferred = options.find((id) => id.endsWith("-dueling") || id === "discipline-elemental-attunement");
      add(picks, n, preferred ? [preferred, ...options] : options);
    }
  }
  const skills = new Set(Object.keys(sheet.skills).filter((s) => sheet.profs.has("skill-" + s)));
  for (const o of sheet.owners) o.effects.forEach((e, i) => {
    const key = choiceKey(o.id, i);
    if (e.k === "toolChoice") {
      const pool = e.from ?? Object.keys(catalog.ref.proficiencies).filter((id) => isTool(catalog.ref.proficiencies[id].type));
      add(c.choices[key] ??= [], e.n, pool, tools);
    } else if (e.k === "languageChoice") add(c.choices[key] ??= [], e.n, languages, spoken);
    else if (e.k === "skillChoice") add(c.choices[key] ??= [], e.n, e.from ?? Object.keys(sheet.skills), skills);
  });
}
