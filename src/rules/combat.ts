import { deathSave, incapacitates, loseHealth, savesAfterDamage, stable } from "@garizs/dnd-core/character";
import { spellSlots, type SlotChoice } from "@garizs/dnd-core/spells";
export { concentrationDC, type SlotChoice } from "@garizs/dnd-core/spells";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import { dice } from "./dice";

export const isStable = (c: Character) => stable(c.deathSaves);

export function resolveConcentrationSave(c: Character, total: number, dc: number): boolean {
  if (total >= dc || !c.concentration) return false;
  c.concentration = null;
  return true;
}

export function setRage(c: Character, active: boolean) {
  c.toggles.rage = active;
  if (active) c.concentration = null;
}

/** PHB Appendix A: these conditions include incapacitation, which ends concentration. */
export function setCondition(c: Character, id: string, active: boolean) {
  c.conditions = active ? [...new Set([...c.conditions, id])] : c.conditions.filter((value) => value !== id);
  if (active && incapacitates(id)) c.concentration = null;
  if (active && id === "unconscious") setRage(c, false);
}

/** A completed rest advances time; longer concentration spells can survive a short rest. */
export function finishRestEffects(c: Character, concentrationDuration: string | undefined, minutes: number) {
  setRage(c, false);
  if (c.turn && minutes >= 1) delete c.turn.revelation;
  if ((c.concentration === "hex" || c.concentration === "hunters-mark") && (c.concentrationSlot ?? 0) >= 3) {
    concentrationDuration = (c.concentrationSlot ?? 0) >= 5 ? "24 часов" : "8 часов";
  }
  const match = concentrationDuration?.match(/(\d+)\s*(раунд|минут|час)/);
  if (!match) return;
  const duration = Number(match[1]) * (match[2] === "час" ? 60 : match[2] === "раунд" ? 0.1 : 1);
  if (duration <= minutes) {
    c.concentration = null;
    delete c.concentrationSlot;
  }
}

export function stabilize(c: Character) {
  if (c.hp.current <= 0 && c.deathSaves.fail < 3) c.deathSaves = { ok: 0, fail: 0, stable: true };
}

export function takeDamage(c: Character, amount: number, max: number, critical = false) {
  if (amount <= 0) return;
  const before = { current: Math.min(c.hp.current, max), temp: c.hp.temp, max };
  const hp = loseHealth(before, amount);
  c.hp.current = hp.current;
  c.hp.temp = hp.temp;
  if (hp.current === 0) {
    c.deathSaves = savesAfterDamage(before, c.deathSaves, amount, critical);
    if (!before.current) c.deathSaves.stable = false;
    c.concentration = null;
    setRage(c, false);
  }
}

export function resolveDeathSave(c: Character, roll: number, total = roll) {
  if (c.hp.current > 0) return;
  const result = deathSave(c.deathSaves, roll, total);
  if (!result) return;
  c.hp.current = result.current;
  c.deathSaves = result.saves ?? { ok: 0, fail: 0 };
}

export function slotChoices(c: Character, sheet: Sheet, minimum = 1) {
  return spellSlots(sheet.slots, c.slotsUsed,
    sheet.pact && { level: sheet.pact.level, max: sheet.pact.count, used: c.pactUsed }, minimum);
}

export function availableSlots(c: Character, sheet: Sheet, minimum = 1): SlotChoice[] {
  return slotChoices(c, sheet, minimum).filter(s => s.left > 0);
}

export function spendSlot(c: Character, sheet: Sheet, choice: SlotChoice): boolean {
  if (!availableSlots(c, sheet).some((s) => s.source === choice.source && s.level === choice.level)) return false;
  if (choice.source === "pact") c.pactUsed += 1;
  else c.slotsUsed[choice.level - 1] = (c.slotsUsed[choice.level - 1] ?? 0) + 1;
  return true;
}

// Divine Smite (2014): 2d8 at level 1, capped at 5d8, then +1d8 against undead/fiends.
export const divineSmiteDice = (slotLevel: number, undeadOrFiend = false) =>
  dice(Math.min(5, Math.max(1, slotLevel) + 1) + (undeadOrFiend ? 1 : 0), 8);
