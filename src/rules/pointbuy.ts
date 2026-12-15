import { POINT_BUY_BUDGET, POINT_BUY_COST, STANDARD_ARRAY } from "./character";
import { ABILITIES, type Ability } from "./types";

export type AbilityScores = Record<Ability, number>;
export type AbilityMethod = "standard" | "pointbuy" | "roll" | "manual";

/** PHB 2014, p. 13: costs apply before racial bonuses and ASIs. */
export function pointBuyState(base: AbilityScores) {
  const inRange = ABILITIES.every((a) => Number.isInteger(base[a]) && base[a] >= 8 && base[a] <= 15);
  const spent = inRange ? ABILITIES.reduce((sum, a) => sum + POINT_BUY_COST[base[a]], 0) : null;
  const remaining = spent === null ? null : POINT_BUY_BUDGET - spent;
  return { spent, remaining, valid: remaining !== null && remaining >= 0 };
}

export function changePointBuy(base: AbilityScores, ability: Ability, delta: -1 | 1): AbilityScores | null {
  const current = base[ability];
  const next = current + delta;
  if (!Number.isInteger(current) || current < 8 || current > 15 || next < 8 || next > 15) return null;
  const candidate = { ...base, [ability]: next };
  // A previously imported overspend may always be repaired by refunding points.
  return delta === -1 || pointBuyState(candidate).valid ? candidate : null;
}

export function isStandardArray(base: AbilityScores) {
  return ABILITIES.map((a) => base[a]).sort((a, b) => b - a).join() === STANDARD_ARRAY.join();
}

/** Keep each method's draft without normalizing or discarding imported/manual scores. */
export function switchAbilityDraft(drafts: Partial<Record<AbilityMethod, AbilityScores>>, from: AbilityMethod, to: AbilityMethod, base: AbilityScores) {
  return { drafts: { ...drafts, [from]: { ...base } }, base: { ...(drafts[to] ?? base) } };
}
