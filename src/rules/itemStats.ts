import { z } from "zod";
import { parseDice } from "./dice";
import { ABILITIES } from "./types";

// Bound both the displayed formula and the number of dice before rolling imported items.
export function itemFormula(text: string) {
  return text.toLowerCase().replaceAll("к", "d").replaceAll("−", "-").replace(/\s/g, "");
}

export function validItemDice(text: string) {
  const value = itemFormula(text);
  if (text.length > 48 || !/^(?:\d{1,3}|(?:\d{0,2}d\d{1,3})(?:\+\d{0,2}d\d{1,3}){0,4}(?:[+-]\d{1,3})?)$/.test(value)) return false;
  if (/(?:^|\+)0\d*d/.test(value)) return false;
  const expr = parseDice(value);
  return expr.dice.every(t => t.d >= 2 && t.d <= 100) && expr.dice.reduce((n, t) => n + t.n, 0) <= 20;
}

const formula = z.string().max(48).refine(validItemDice).transform(itemFormula);
const bonus = z.int().min(-99).max(99);
const damageType = z.enum(["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing",
  "poison", "psychic", "radiant", "slashing", "thunder"]);
export const MAX_EXTRA_DAMAGE = 5;
export const itemStats = z.strictObject({
  name: z.string().trim().min(1).max(128).optional(),
  weight: z.number().min(0).max(1_000_000).optional(),
  effect: z.string().max(2048).optional(),
  effectDice: formula.optional(),
  ac: z.int().min(0).max(99).optional(),
  acBonus: bonus.optional(),
  dice: formula.optional(),
  twoHanded: formula.optional(),
  damageType: damageType.optional(),
  extraDamage: z.array(z.strictObject({ dice: formula, type: damageType })).max(MAX_EXTRA_DAMAGE).optional(),
  ability: z.enum(ABILITIES).optional(),
  abilityBonuses: z.partialRecord(z.enum(ABILITIES), z.int().min(0).max(29)).optional(),
  attackBonus: bonus.optional(),
  damageBonus: bonus.optional(),
  magical: z.boolean().optional(),
});
export type ItemStats = z.infer<typeof itemStats>;
