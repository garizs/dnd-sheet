import { catalogFor } from "../data/personal";
import type { Character, ClassEntry } from "./character";
import { subclassSpells } from "./featureOptions";
import type { Spell } from "./types";

// TCE pages 68 and 90. These two features allow a separate, optional swap on gaining a sorcerer level.
const rules = {
  "aberrant-mind": { id: "aberrant-mind-psionic-spells", schools: ["divination","enchantment"] },
  "clockwork-soul": { id: "clockwork-soul-clockwork-magic", schools: ["abjuration","transmutation"] },
};

function originRule(entry?: ClassEntry) {
  const id = entry?.subclassId;
  if (entry?.classId !== "sorcerer" || !(id === "aberrant-mind" || id === "clockwork-soul")) return;
  return rules[id];
}

function validSchool(spell: Spell | undefined, level: number, schools: string[]) {
  return !!spell && spell.level === level && schools.includes(spell.school) &&
    spell.classes.some(id => ["wizard","warlock","sorcerer"].includes(id));
}

function gifts(c: Character, entry: ClassEntry, rule: typeof rules[keyof typeof rules]) {
  const catalog = catalogFor(c);
  const base = subclassSpells(c, entry);
  const known = new Set(c.spells.filter(k => k.classId === "sorcerer").map(k => k.id));
  const rows = base.map((row, index) => {
    const key = rule.id + "#" + index;
    const level = catalog.spells[row.spell].level;
    const pick = c.choices[key]?.[0];
    const spell = pick && !known.has(pick) && validSchool(catalog.spells[pick],level,rule.schools)
      ? pick : row.spell;
    return { key, row, level, spell };
  });
  // Resolve conflicts after all replacements. A prior level may have released another row's base spell.
  const reserved = new Set(rows.filter(g => g.spell === g.row.spell).map(g => g.spell));
  let conflict = true;
  while (conflict) {
    conflict = false;
    const picked = new Set<string>();
    for (const g of rows) {
      if (g.spell === g.row.spell) continue;
      if (!reserved.has(g.spell) && !picked.has(g.spell)) {
        picked.add(g.spell);
        continue;
      }
      g.spell = g.row.spell;
      reserved.add(g.spell);
      conflict = true;
    }
  }
  return rows;
}

export function classSpellsWithOrigin(c: Character, entry: ClassEntry) {
  const rule = originRule(entry);
  if (!rule) return subclassSpells(c, entry);
  return gifts(c,entry,rule).map(({row,spell}) => ({...row,spell}));
}

export function originExchange(c: Character, before: Character) {
  const entry = c.classes.find(k => k.classId === "sorcerer");
  const rule = originRule(entry);
  const previous = before.classes.find(k => k.classId === "sorcerer");
  if (!rule || !entry || (previous?.level ?? 0) + 1 !== entry.level) return;
  const catalog = catalogFor(c);
  const rows = gifts(c, entry, rule);
  const changed = rows.filter(g => c.choices[g.key]?.[0] !== before.choices[g.key]?.[0]);
  const used = new Set(rows.map(g => g.spell));
  for (const k of c.spells) if (k.classId === "sorcerer") used.add(k.id);
  const options = (key: string) => {
    const gift = rows.find(g => g.key === key);
    if (!gift || changed.length) return [];
    return catalog.spellList.filter(sp => !used.has(sp.id) && validSchool(sp,gift.level,rule.schools))
      .sort((a,b) => a.name.localeCompare(b.name, "ru"));
  };
  const problem = changed.length > 1 ? "За уровень можно заменить только один дар происхождения."
    : changed.some(g => g.spell !== c.choices[g.key]?.[0]) ? "Выберите допустимую замену дара происхождения." : null;
  return { rows, changed, options, problem, feature: catalog.features[rule.id] };
}

export function exchangeOriginSpell(c: Character, before: Character, key: string, id?: string) {
  const exchange = originExchange(c,before);
  if (!exchange) return false;
  if (id === undefined) {
    if (!exchange.changed.some(g => g.key === key)) return false;
    if (before.choices[key]) c.choices[key] = [...before.choices[key]];
    else delete c.choices[key];
    return true;
  }
  if (!exchange.options(key).some(sp => sp.id === id)) return false;
  c.choices[key] = [id];
  return true;
}
