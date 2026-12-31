import { no } from "@garizs/dnd-core/refusals";
import type { DigitalResult } from "@garizs/dnd-core/dice";
import { formatDice, maximum, minimum, type DiceExpr, type RollMode } from "../rules/dice";
import { useStore } from "../state/store";

/** A digital result includes signed groups for dice and for the flat modifier. */
export type TableRollResult = DigitalResult | {
  kind: "physical";
  total: number;
  /** Entered on this phone. Only the total travels to the table. */
  natural?: number;
};

/** What the player is told before the throw. It stays on this phone: the table gets the formula alone. */
export interface RollAbout {
  /** A potion, an ability, an attack, as the result will be titled. Loose dice have no name of their own. */
  title?: string;
  /** The roll concerns the hero alone, so there is no target to pick. */
  self?: boolean;
}

interface TableRolls {
  request: (formula: string, mode: RollMode, resolve: (result: TableRollResult) => void, about: RollAbout) => void;
}

let active: TableRolls | undefined;

export function installTableRolls(session: TableRolls): () => void {
  const installed = { ...session };
  active = installed;
  return () => {
    if (active === installed) active = undefined;
  };
}

function matches(expr: DiceExpr, mode: RollMode, formula: string, result: TableRollResult) {
  if (result.kind === "physical") {
    if (!Number.isInteger(result.total) || result.total < minimum(expr) || result.total > maximum(expr)) return false;
    if (result.natural === undefined) return true;
    // The dice of effects come after the d20. Their sum has to fit what is left of the total.
    const [d20, ...others] = expr.dice, rest = { dice: others, flat: expr.flat }, left = result.total - result.natural;
    return d20!.n === 1 && d20!.d === 20 && Number.isInteger(result.natural) && result.natural >= 1 && result.natural <= 20 && left >= minimum(rest) && left <= maximum(rest);
  }
  if (result.kind !== "digital" || result.mode !== mode || result.formula !== formula) return false;
  const { groups } = result;
  if (groups.length !== expr.dice.length + (expr.flat ? 1 : 0)) return false;
  if (expr.flat) {
    const term = groups[expr.dice.length]!;
    if (term.sign !== Math.sign(expr.flat) || term.dropped !== undefined ||
        term.values.length !== 1 || term.values[0] !== Math.abs(expr.flat)) return false;
  }
  let total = expr.flat;
  for (const [i, { n, d }] of expr.dice.entries()) {
    const { sign, values, dropped } = groups[i]!;
    const two = mode !== "normal" && d === 20;
    if (sign !== Math.sign(n) || values.length !== Math.abs(n) + Number(two)) return false;
    if (two ? dropped !== 0 && dropped !== 1 : dropped !== undefined) return false;
    if (values.some((v) => !Number.isInteger(v) || v < 1 || v > d)) return false;
    for (const [j, value] of values.entries()) if (j !== dropped) total += sign * value;
  }
  return total === result.total;
}

/** True also on rejection or a lost connection. Never substitute a local random roll. */
export function requestTableRoll(expr: DiceExpr, mode: RollMode, about: RollAbout, apply: (result: TableRollResult) => void): boolean {
  const session = active;
  if (!session || !expr.dice.length) return false;
  const formula = formatDice(expr).replaceAll("к", "d").replaceAll("−", "-").replaceAll(" ", "");
  let settled = false;
  const fail = (error: unknown) => {
    const reason = error instanceof Error ? error.message : no.offline;
    useStore.getState().notify({ text: `Бросок не вышел: ${reason}` });
  };
  try {
    session.request(formula, mode, (result) => {
      if (settled || active !== session) return;
      settled = true;
      try {
        if (!matches(expr, mode, formula, result)) throw new Error("Стол ответил не на тот бросок");
        apply(result);
      } catch (error) {
        fail(error);
      }
    }, about);
  } catch (error) {
    if (!settled) fail(error);
    settled = true;
  }
  return true;
}
