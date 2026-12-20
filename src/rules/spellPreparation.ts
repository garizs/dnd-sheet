import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import type { Sheet, SpellcastingInfo } from "./derive";
import { listedSpells, type ListedSpell } from "./listedSpells";
import { preparesFromList, selectableSpell, spellSelectionBlocked, spellSelectionStatus } from "./spellselection";

/** A prepared-list class has access to the list even when its saved choices are empty.
 * Never write that generated list into Character.spells. */
export function bookEntries(c: Character, sheet: Sheet, preparing = false): ListedSpell[] {
  const entries = listedSpells(c, sheet).filter(l => !preparing || sheet.casting.some(k => k.classId === l.classId && k.prepared));
  for (const caster of sheet.casting) {
    if (!preparesFromList(caster.classId) || !caster.prepared) continue;
    const seen = new Set(entries.filter(l => l.classId === caster.classId).map(l => l.spell.id));
    for (const spell of catalogFor(c).spellList) {
      if (spell.level && !seen.has(spell.id) && selectableSpell(spell, c, caster)) {
        entries.push({ spell, classId: caster.classId, prepared: false, always: false, prepares: true });
      }
    }
  }
  return entries.sort((a, b) => a.spell.level - b.spell.level || a.spell.name.localeCompare(b.spell.name, "ru"));
}

export function getPreparation(c: Character, sheet: Sheet, spells: Character["spells"]) {
  const draft = { ...c, spells };
  const entries = listedSpells(draft, sheet);
  const sources = sheet.casting.flatMap(caster => {
    if (!caster.prepared) return [];
    const { count, limit } = spellSelectionStatus(draft, caster).prepared!;
    const minutes = entries.filter(l => l.classId === caster.classId && !l.always && l.prepared && l.prepares)
      .reduce((sum, l) => sum + l.spell.level, 0);
    return [{ classId: caster.classId, name: caster.className, count, limit, minutes }];
  });
  const over = sources.find(s => s.count > s.limit);
  return {
    count: sources.reduce((sum, s) => sum + s.count, 0),
    limit: sources.reduce((sum, s) => sum + s.limit, 0),
    minutes: sources.reduce((sum, s) => sum + s.minutes, 0),
    blocked: over ? `${over.name} · подготовлено ${over.count}/${over.limit}. Освободите место.` : null,
    sources,
  };
}

export function togglePreparation(c: Character, caster: SpellcastingInfo, l: ListedSpell) {
  if (!caster.prepared || caster.classId !== l.classId || !l.spell.level || l.always) return null;
  if (spellSelectionBlocked(c, caster, l.spell, undefined, true)) return null;
  const found = c.spells.find(s => s.classId === l.classId && s.id === l.spell.id);
  if (found) return c.spells.map(s => s === found ? { ...s, prepared: !s.prepared } : s);
  if (!preparesFromList(caster.classId)) return null;
  return [...c.spells, { classId: l.classId, id: l.spell.id, prepared: true }];
}

export function groupKnown(entries: ListedSpell[], combat = false) {
  const groups = new Map<string, ListedSpell[]>();
  for (const l of entries) {
    if (combat && (l.ritualOnly || l.spell.level && !(l.prepared || l.always))) continue;
    const group = groups.get(l.spell.id);
    if (group) group.push(l);
    else groups.set(l.spell.id, [l]);
  }
  return [...groups.values()];
}
