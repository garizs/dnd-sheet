// Sheet-specific notation and local randomness. The table supplies its own faces.
import { rollD20 as d20, rollDie as die, rollExpr as roll, type DiceExpr, type Rng, type RollMode } from "@garizs/dnd-core/dice";
export * from "@garizs/dnd-core/dice";

export { formatDice, formatMod } from "@garizs/dnd-core/notation";

export const defaultRng: Rng = () => {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] / 2 ** 32;
  }
  return Math.random();
};

export const rollDie = (d: number, rng: Rng = defaultRng) => die(d, rng);
export function rollExpr(expr: DiceExpr, opts: { crit?: boolean; rng?: Rng; maxDice?: boolean } = {}) {
  return roll(expr, { ...opts, rng: opts.rng ?? defaultRng });
}
export function rollD20(bonus: number, mode: RollMode = "normal", opts: { rng?: Rng; critFrom?: number } = {}) {
  return d20(bonus, mode, { ...opts, rng: opts.rng ?? defaultRng });
}
