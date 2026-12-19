import { spendResource } from "@garizs/dnd-core/resources";
import { bonusSpellConflict } from "@garizs/dnd-core/spells";
import { slotChoices } from "./combat";
import { wizardSpellFeature } from "./featureOptions";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import type { Spell } from "./types";
import { spellEconomy, type Economy } from "./acts";
import { economyBlocked, spendEconomy, turnMut, turnOf, type Turn } from "./turn";
import { unproficientArmor } from "./rollcontext";

export interface SpellAccess {
  spell: Spell;
  classId: string;
  prepared: boolean;
  always: boolean;
  prepares?: boolean;
  fixedSlot?: number;
  resourceId?: string;
  ritualOnly?: boolean;
}

export interface SlotSource {
  id: string;
  kind: "spellcasting" | "pact" | "mastery" | "signature";
  level: number;
  left: number;
}

/** Pact Magic and Spellcasting slots are interchangeable (PHB 2014, Multiclassing). */
export function spellSlotSources(spell: Spell, c: Character, sheet: Sheet, classId?: string): SlotSource[] {
  if (!spell.level) return [];
  const out: SlotSource[] = [];
  const feature = classId === "wizard" && wizardSpellFeature(c, spell);
  if (feature === "mastery") out.push({ id: "mastery", kind: feature, level: spell.level, left: Infinity });
  if (feature === "signature") {
    const id = "signature-spell:" + spell.id;
    out.push({ id, kind: feature, level: 3, left: Math.max(0, 1 - (c.used[id] ?? 0)) });
  }
  for (const { source, level, left } of slotChoices(c, sheet, spell.level)) {
    if (source === "pact") out.push({ id: "pact", kind: "pact", level, left });
    else out.push({ id: `spellcasting:${level}`, kind: "spellcasting", level, left });
  }
  return out.sort((a, b) => a.level - b.level);
}

export function canRitualCast(l: SpellAccess): boolean {
  if (!l.spell.ritual) return false;
  if (l.ritualOnly) return true;
  if (l.resourceId || l.classId === "race" || l.classId.startsWith("owner:")) return false;
  if (l.classId === "warlock" && l.spell.id === "find-familiar" && l.always) return true;
  if (l.classId === "wizard") return true; // listed wizard spells are in the spellbook
  return ["bard", "cleric", "druid", "artificer"].includes(l.classId) && (l.prepared || l.always);
}

/** The bonus-action restriction applies to the entire turn, in either casting order.
 * Two action spells with Action Surge are legal; reactions on another turn are unaffected. */
export function bonusSpellBlocked(t: Turn, economy: Economy, level: number): string | null {
  if (t.outsideTurn) return economy === "bonus" ? "Бонусное действие доступно только в свой ход." : null;
  if (!bonusSpellConflict(t.spells ?? [], { economy, level })) return null;
  return economy === "bonus"
    ? "В этом ходу уже было заклинание, отличное от заговора за 1 действие."
    : "После заклинания бонусным действием в этом ходу доступен только заговор за 1 действие.";
}

export function spellCastingBlocked(c: Character, sheet: Sheet, l: SpellAccess, ritual = false): string | null {
  if (c.toggles.rage) return "Во время ярости нельзя накладывать заклинания.";
  const armor = unproficientArmor(sheet);
  if (armor) return `Нет владения: ${armor.base!.name}. Снимите доспех или щит, чтобы накладывать заклинания.`;
  if (ritual ? !canRitualCast(l) : l.ritualOnly) return ritual ? "Этот источник не позволяет накладывать заклинание ритуалом." : "Этот источник позволяет накладывать заклинание только ритуалом.";
  if (!ritual && l.spell.level > 0 && l.prepares && !l.prepared && !l.always) return "Сначала подготовьте заклинание после продолжительного отдыха.";
  const economy = ritual ? "action" : spellEconomy(l.spell.cast).economy;
  return bonusSpellBlocked(turnOf(c), economy, l.spell.level) ?? economyBlocked(turnOf(c), economy);
}

/** Revalidate against the latest character before spending anything. Returns the blocking reason. */
export function castSpell(c: Character, sheet: Sheet, l: SpellAccess, sourceId?: string, ritual = false): string | null {
  const blocked = spellCastingBlocked(c, sheet, l, ritual);
  if (blocked) return blocked;
  let castLevel = l.fixedSlot ?? l.spell.level;
  if (!ritual && l.resourceId) {
    const resource = sheet.resources.find((r) => r.id === l.resourceId);
    const used = resource && spendResource({ ...resource, used: c.used[l.resourceId] ?? 0 });
    if (used === undefined) return "Использования закончились до отдыха.";
    if (!resource?.unlimited) c.used[l.resourceId] = used;
  } else if (!ritual && l.spell.level > 0) {
    const source = spellSlotSources(l.spell, c, sheet, l.classId).find((s) => s.id === sourceId);
    if (!source || source.left <= 0) return "Нет доступной ячейки выбранного источника.";
    castLevel = source.level;
    if (source.kind === "pact") c.pactUsed += 1;
    else if (source.kind === "signature") c.used[source.id] = 1;
    else if (source.kind === "spellcasting") c.slotsUsed[source.level - 1] = (c.slotsUsed[source.level - 1] ?? 0) + 1;
  }
  if (l.spell.conc) {
    c.concentration = l.spell.id;
    c.concentrationSlot = castLevel;
  }
  const turn = turnMut(c);
  const economy = ritual ? "action" : spellEconomy(l.spell.cast).economy;
  spendEconomy(turn, economy, l.spell.name);
  if (!turn.outsideTurn) (turn.spells ??= []).push({ economy, level: l.spell.level });
  return null;
}
