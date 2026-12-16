// Rolling helpers: turn a Calc (bonus with parts) or dice expression into a
// RollResult in the store, so every roll shows where its numbers came from.

import { useStore, type RollPart, type RollResult } from "../state/store";
import type { Calc } from "../rules/derive";
import { add, formatDice, rollD20, rollExpr, type D20Roll, type DiceExpr, type ExprRoll } from "../rules/dice";
import { contextualRollMode, type RollContext } from "../rules/rollcontext";
import { requestTableRoll } from "../table/rolls";

export { installTableRolls, type TableRollResult } from "../table/rolls";

const MODE_RU = { normal: "", advantage: "преимущество", disadvantage: "помеха" } as const;

function exprDiceText(r: ExprRoll): string {
  return r.terms.map((t) => `${t.sign < 0 ? "−" : ""}${t.rolls.length}к${t.d}: ${t.rolls.join(", ")}`).join(" · ");
}

/** Offline rolls return synchronously. Effects that consume a result use onResult in both modes. */
export function rollCheck(
  label: string,
  bonus: Calc,
  opts: {
    context?: RollContext;
    critFrom?: number;
    onHit?: RollResult["followUp"];
    riders?: RollResult["riders"];
    note?: string;
    onResult?: (r: D20Roll) => void;
  } = {},
) {
  const { mode, note } = contextualRollMode(useStore.getState().rollMode, opts.context);
  const finish = (r: D20Roll, keptIdx = r.rolls.indexOf(r.kept), physical = false) => {
    const parts: RollPart[] = [{ label: physical || mode === "normal" ? "к20" : `к20 (${MODE_RU[mode]}: ${r.rolls.join(" и ")})`, value: r.kept }, ...bonus.parts];
    useStore.getState().pushRoll({
      label,
      faces: physical ? undefined : r.rolls.map((v, i) => ({ d: 20, v, dropped: r.rolls.length > 1 && i !== keptIdx })),
      dice: physical ? ["Физический бросок", MODE_RU[mode], `к20: ${r.kept}`].filter(Boolean).join(" · ")
        : `к20: ${r.rolls.join(", ")}${mode !== "normal" ? ` → ${r.kept}` : ""}`,
      parts,
      total: r.total,
      crit: r.crit,
      fumble: r.fumble,
      note: [opts.note, note].filter(Boolean).join("\n") || undefined,
      followUp: opts.onHit,
      riders: opts.onHit && opts.riders?.length ? opts.riders : undefined,
    });
    opts.onResult?.(r);
    return r;
  };
  if (requestTableRoll({ dice: [{ n: 1, d: 20 }], flat: bonus.value }, mode, (result) => {
    // PHB 2014 pp. 173, 194, 197. Only a known retained face can trigger a natural 1 or 20.
    const kept = result.natural;
    if (kept === undefined) throw new Error("Не удалось определить результат к20.");
    const values = result.kind === "digital" ? result.groups[0]!.values : [kept];
    const keptIdx = result.kind === "digital" && result.groups[0]!.dropped === 0 ? 1 : 0;
    if (kept !== values[keptIdx]) throw new Error("Не удалось определить результат к20.");
    finish({
      rolls: [...values], kept, bonus: bonus.value, total: result.total, mode,
      crit: kept >= (opts.critFrom ?? 20), fumble: kept === 1,
    }, keptIdx, result.kind === "physical");
  })) return;
  return finish(rollD20(bonus.value, mode, { critFrom: opts.critFrom }));
}

export function rollDamage(label: string, expr: DiceExpr, opts: {
  damageType?: string;
  crit?: boolean;
  criticalExtra?: DiceExpr;
  partsText?: string[];
  note?: string;
  maxDice?: boolean;
  onResult?: (r: ExprRoll | { kind: "physical"; total: number }) => void;
} = {}) {
  // Brutal Critical adds its dice after the ordinary critical doubling, never doubles itself.
  const customCritical = opts.crit && opts.criticalExtra;
  const base = opts.crit ? { dice: expr.dice.map((t) => ({ ...t, n: t.n * 2 })), flat: expr.flat } : expr;
  const rolledExpr = customCritical ? add(base, customCritical) : base;
  const finish = (r: ExprRoll) => {
    const parts: RollPart[] = r.terms.map((t) => ({ label: `${t.rolls.length}к${t.d}${opts.crit ? customCritical ? " (крит)" : " (крит, кубы ×2)" : ""}`, value: t.sign * t.rolls.reduce((a, b) => a + b, 0) }));
    if (r.flat) parts.push({ label: opts.partsText?.slice(1).join(" ") || "Модификаторы", value: r.flat });
    useStore.getState().pushRoll({
      label,
      faces: r.terms.flatMap((t) => t.rolls.map((v) => ({ d: t.d, v, negative: t.sign < 0 }))),
      dice: exprDiceText(r) || formatDice(expr),
      parts,
      total: r.total,
      crit: opts.crit,
      damageType: opts.damageType,
      note: opts.note,
    });
    opts.onResult?.(r);
    return r;
  };
  if (requestTableRoll(rolledExpr, "normal", (result) => {
    if (result.kind === "physical") {
      // A handwritten sum cannot be split back into individual dice.
      useStore.getState().pushRoll({
        label, dice: `Физический бросок · ${formatDice(rolledExpr)}`, total: result.total,
        parts: [], crit: opts.crit, damageType: opts.damageType, note: opts.note,
      });
      opts.onResult?.(result);
      return;
    }
    finish({
      terms: rolledExpr.dice.map(({ d, n }, i) => ({ d, sign: n < 0 ? -1 : 1, rolls: [...result.groups[i]!.values] })),
      flat: rolledExpr.flat,
      total: result.total,
    });
  })) return;
  return finish(rollExpr(rolledExpr, { maxDice: opts.maxDice }));
}

export function rollFree(expr: DiceExpr, label?: string) {
  return rollDamage(label ?? formatDice(expr), expr);
}
