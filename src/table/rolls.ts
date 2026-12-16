import { formatDice, maximum, minimum, type DiceExpr, type RollMode } from "../rules/dice";
import { useStore } from "../state/store";

/** A digital result includes signed groups for dice and for the flat modifier. */
export type TableRollResult = {
  kind: "digital";
  formula: string;
  mode: RollMode;
  total: number;
  natural?: number;
  groups: { sign: number; values: number[]; dropped?: number }[];
} | {
  kind: "physical";
  total: number;
  /** Entered on this phone. Only the total travels to the table. */
  natural?: number;
};

interface TableRolls {
  request: (formula: string, mode: RollMode, resolve: (result: TableRollResult) => void) => void;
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
    return result.natural === undefined || (expr.dice.length === 1 && expr.dice[0]!.n === 1
      && expr.dice[0]!.d === 20 && result.total === result.natural + expr.flat);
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
export function requestTableRoll(expr: DiceExpr, mode: RollMode, apply: (result: TableRollResult) => void): boolean {
  const session = active;
  if (!session || !expr.dice.length) return false;
  const formula = formatDice(expr).replaceAll("к", "d").replaceAll("−", "-").replaceAll(" ", "");
  let settled = false;
  const fail = (error: unknown) => {
    const reason = error instanceof Error ? error.message : "Проверьте подключение к столу.";
    useStore.getState().notify({ text: `Не удалось обработать бросок. ${reason}` });
  };
  try {
    session.request(formula, mode, (result) => {
      if (settled || active !== session) return;
      settled = true;
      try {
        if (!matches(expr, mode, formula, result)) throw new Error("Ответ стола не совпадает с запросом.");
        apply(result);
      } catch (error) {
        fail(error);
      }
    });
  } catch (error) {
    if (!settled) fail(error);
    settled = true;
  }
  return true;
}
