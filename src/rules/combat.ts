import type { Character } from "./character";
import type { Sheet } from "./derive";
import { dice } from "./dice";

// D&D Beyond Basic Rules (2014), Combat: Dropping to 0 Hit Points.
export const isStable = (c: Character) => c.deathSaves.fail < 3 && (!!c.deathSaves.stable || c.deathSaves.ok >= 3);

// PHB 2014 pp. 7, 203. Use the damage taken from one source before deducting temporary HP.
export function concentrationDC(damage: number) {
  return Math.max(10, Math.floor(damage / 2));
}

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
  if (active && ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"].includes(id)) c.concentration = null;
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
  const before = Math.min(c.hp.current, max);
  const absorbed = Math.min(c.hp.temp, amount);
  c.hp.temp -= absorbed;
  const remaining = amount - absorbed;
  c.hp.current = Math.max(0, before - remaining);
  if (before <= 0) {
    // Temporary hit points absorb lost HP, but taking damage still breaks stability.
    if (isStable(c)) c.deathSaves = { ok: 0, fail: 0 };
    c.deathSaves.stable = false;
    c.deathSaves.fail = amount >= max ? 3 : Math.min(3, c.deathSaves.fail + (critical ? 2 : 1));
  } else if (c.hp.current === 0) {
    c.deathSaves = { ok: 0, fail: remaining - before >= max ? 3 : 0 };
  }
  if (c.hp.current === 0) {
    c.concentration = null;
    setRage(c, false);
  }
}

export function resolveDeathSave(c: Character, roll: number, total = roll) {
  if (c.hp.current > 0 || c.deathSaves.fail >= 3 || isStable(c)) return;
  if (roll === 20) {
    c.hp.current = 1;
    c.deathSaves = { ok: 0, fail: 0 };
  } else if (roll === 1) c.deathSaves.fail = Math.min(3, c.deathSaves.fail + 2);
  else if (total >= 10) {
    c.deathSaves.ok += 1;
    if (c.deathSaves.ok >= 3) stabilize(c);
  } else c.deathSaves.fail = Math.min(3, c.deathSaves.fail + 1);
}

export interface SlotChoice { source: "spell" | "pact"; level: number; left: number }

export function availableSlots(c: Character, sheet: Sheet, minimum = 1): SlotChoice[] {
  const out: SlotChoice[] = [];
  for (let level = minimum; level <= 9; level++) {
    const left = (sheet.slots[level - 1] ?? 0) - (c.slotsUsed[level - 1] ?? 0);
    if (left > 0) out.push({ source: "spell", level, left });
  }
  if (sheet.pact && sheet.pact.level >= minimum && sheet.pact.count > c.pactUsed) {
    out.push({ source: "pact", level: sheet.pact.level, left: sheet.pact.count - c.pactUsed });
  }
  return out;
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
