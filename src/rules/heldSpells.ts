import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import type { Ability } from "./types";

/** A spell this hero keeps going, in the format of the older saves: one record per spell id.
 *  Its rules live in dnd-core. Read it through heroEffects, never by comparing the id. */
export interface HeldSpell {
  id: string;
  target: "self" | "other";
  slot: number;
  remaining?: number;
  concentration?: boolean;
  condition?: string;
  cast?: number;
  targetName?: string;
  hexAbility?: Ability;
  flameType?: string;
  featureName?: string;
  detail?: string;
  storm?: boolean;
  classId?: string;
}

export function duration(c: Character, id: string, slot: number) {
  if (id === "bestow-curse") return slot >= 9 ? undefined : slot >= 7 ? 86400 : slot >= 5 ? 28800 : slot >= 4 ? 600 : 60;
  if (["hunters-mark", "hex"].includes(id) && slot >= 3) return (slot >= 5 ? 24 : 8) * 3600;
  const match = catalogFor(c).spells[id]?.dur?.match(/(\d+)\s*(раунд|минут|час|дн)/i);
  if (!match) return;
  const unit = match[2];
  return +match[1] * (unit === "час" ? 3600 : unit === "минут" ? 60 : unit === "раунд" ? 6 : 86400);
}

export function heldSpells(c: Character): HeldSpell[] {
  const effects = (c.vitals?.effects ?? []).filter(e => !e.concentration || c.concentration === e.id);
  const id = c.concentration;
  if (id && !effects.some(e => e.id === id)) {
    const slot = c.concentrationSlot ?? catalogFor(c).spells[id]?.level ?? 0;
    const pending = c.pendingSpell?.spellId === id && ["ready", "casting"].includes(c.pendingSpell.stage);
    effects.push({ id, slot, target: pending ? c.pendingSpell!.target : "other", concentration: true, remaining: pending ? undefined : duration(c, id, slot) });
  }
  return effects;
}
