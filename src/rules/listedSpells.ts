import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import { classSpellsWithOrigin } from "./spellOrigins";
import { wizardSpellFeature } from "./featureOptions";
import type { SpellAccess } from "./spellcasting";
import { classGrantedSpellIds } from "./spellselection";

export interface ListedSpell extends SpellAccess {
  note?: string;
}

export const spellListKey = (l: ListedSpell) => `${l.classId}:${l.spell.id}:${l.resourceId ?? ""}`;

/** Every spell the character can cast now: subclass always-prepared, known/prepared, racial and feat spells */
export function listedSpells(c: Character, sheet: Sheet): ListedSpell[] {
  const catalog = catalogFor(c);
  const out: ListedSpell[] = [];
  const seen = new Set<string>();
  // always-prepared subclass spells (domain / circle spells)
  for (const e of c.classes) {
    const sub = e.subclassId ? catalog.subclasses[e.subclassId] : null;
    if (sub?.spellMode === "expanded") continue; // patron lists only widen the class list
    const grants = [...classSpellsWithOrigin(c, e)];
    if (e.classId === "wizard" && e.subclassId === "illusion" && e.level >= 2) grants.push({ spell: "minor-illusion", level: 2 });
    for (const s of grants) {
      const sp = catalog.spells[s.spell];
      const key = `${e.classId}:${sp?.id}`;
      if (sp && e.level >= s.level && !seen.has(key)) {
        seen.add(key);
        out.push({ spell: sp, classId: e.classId, prepared: true, always: true, note: e.classId === "sorcerer" ? sub!.name + " · сверх лимита известных" : sub!.name + " · всегда подготовлено" });
      }
    }
  }
  for (const k of c.spells) {
    if (classGrantedSpellIds(c, k.classId).has(k.id)) continue;
    const sp = catalog.spells[k.id];
    const key = `${k.classId}:${sp?.id}`;
    const caster = sheet.casting.find((x) => x.classId === k.classId);
    if (!sp || !caster || sp.level > caster.maxLevel || seen.has(key)) continue;
    seen.add(key);
    // bards, sorcerers, warlocks, rangers know their spells: nothing to prepare, always ready
    const prepares = Boolean(caster.prepared);
    const feature = k.classId === "wizard" && wizardSpellFeature(c, sp);
    const always = Boolean(k.always) || feature === "signature";
    const note = feature === "mastery" ? "Мастерство заклинателя · без ячейки при подготовке" :
      feature === "signature" ? "Фирменное · всегда подготовлено, раз без ячейки до отдыха" : undefined;
    out.push({ spell: sp, classId: k.classId, prepared: k.prepared || always || !prepares, always, prepares, note });
  }
  for (const r of sheet.racialSpells) {
    const sp = catalog.spells[r.spellId];
    const classId = r.classId ?? "race";
    const key = `${classId}:${sp?.id}:${r.resourceId ?? ""}`;
    if (!sp || seen.has(key)) continue;
    seen.add(key);
    const owner = sheet.owners.find((o) => `owner:${o.id}` === classId);
    const ritualOnly = r.ritualOnly || owner?.effects.some((e) => e.k === "spells" && e.uses === "ritual" && e.spells.some((s) => s.spell === sp.id));
    out.push({ spell: sp, classId, prepared: true, always: true, note: r.note, fixedSlot: r.fixedSlot, resourceId: r.resourceId, ritualOnly });
  }
  return out.sort((a, b) => a.spell.level - b.spell.level || a.spell.name.localeCompare(b.spell.name, "ru"));
}
