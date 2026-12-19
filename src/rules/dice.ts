// Sheet-specific notation and local randomness. The table supplies its own faces.
import { rollD20 as d20, rollDie as die, rollExpr as roll, type DiceExpr, type Rng, type RollMode } from "@garizs/dnd-core/dice";
export * from "@garizs/dnd-core/dice";

/** "2к6 + 3", "1к20 − 1", "5" */
export function formatDice(expr: DiceExpr): string {
  const parts: string[] = [];
  for (const t of expr.dice) {
    const abs = Math.abs(t.n);
    const term = `${abs}к${t.d}`;
    if (parts.length === 0) parts.push(t.n < 0 ? `−${term}` : term);
    else parts.push(t.n < 0 ? `− ${term}` : `+ ${term}`);
  }
  if (expr.flat !== 0 || parts.length === 0) {
    const abs = Math.abs(expr.flat);
    if (parts.length === 0) parts.push(expr.flat < 0 ? `−${abs}` : `${abs}`);
    else parts.push(expr.flat < 0 ? `− ${abs}` : `+ ${abs}`);
  }
  return parts.join(" ");
}

export function formatMod(v: number): string {
  return v >= 0 ? `+${v}` : `−${Math.abs(v)}`;
}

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
