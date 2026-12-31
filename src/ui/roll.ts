// Rolling helpers: turn a Calc (bonus with parts) or dice expression into a
// RollResult in the store, so every roll shows where its numbers came from.

import { useStore, type RollPart, type RollResult } from "../state/store";
import { damageTypeById } from "../data/catalog";
import type { Calc } from "../rules/derive";
import { nextDie, planD20, planDamage, resolveRoll, rollFaces } from "@garizs/dnd-core/plan";
import type { DamageType, PlanDie, RollInput, RollPart as PlanPart, RollPlan } from "@garizs/dnd-core/mechanic";
import { criticalDice, defaultRng, formatDice, rollDie, rollExpr, type D20Roll, type DiceExpr, type ExprRoll } from "../rules/dice";
import { combineRollMode, maximum, minimum, formatMod } from "../rules/dice";
import { checkSources } from "@garizs/dnd-core/engine/heroRead";
import type { RollContext } from "../rules/rollcontext";
import { ownDice } from "../table/bridge";
import { requestTableRoll } from "../table/rolls";

export { installTableRolls, type TableRollResult } from "../table/rolls";


const MODE_RU = { normal: "", advantage: "преимущество", disadvantage: "помеха" } as const;

function exprDiceText(r: ExprRoll): string {
  return r.terms.map((t) => `${t.sign < 0 ? "−" : ""}${t.rolls.length}к${t.d}: ${t.rolls.join(", ")}`).join(" · ");
}

type RollOptions = Pick<RollResult, "art" | "subtitle" | "next" | "onDismiss" | "onInfo" | "onAdjust" | "describe" | "attackId"> & {
  verdict?: (total: number) => string;
  beforeRoll?: () => boolean | void;
};

function presentation(options: RollOptions, total: number) {
  const { art, subtitle, onInfo, onDismiss, next, onAdjust, describe = options.verdict } = options;
  return { art, subtitle, onInfo, onDismiss, next, onAdjust, describe, attackId: options.attackId, verdict: describe?.(total) };
}

const dieLabel = (die: PlanDie) => (die.negative ? "−" : "") + "к" + die.d;

/** Offline rolls return synchronously. Effects that consume a result use onResult in both modes. */
export function rollCheck(
  label: string,
  bonus: Calc,
  opts: RollOptions & {
    onMiss?: RollResult["onMiss"];
    initiative?: boolean;
    purpose?: RollResult["purpose"];
    dc?: number;
    exchangeAdvantage?: boolean;
    disadvantage?: string;
    advantage?: string;
    context?: RollContext;
    critFrom?: number;
    onHit?: RollResult["followUp"];
    riders?: RollResult["riders"];
    note?: string;
    onResult?: (r: D20Roll) => void;
  } = {},
) {
  const state = useStore.getState();
  const context = opts.context && { ...opts.context, purpose: opts.initiative ? "initiative" as const : opts.purpose };
  const { adv, dis, dice: extra } = context ? checkSources({ ...context, initiative: opts.initiative }) : { adv: [], dis: [], dice: [] };
  const advantages = [...new Set([...adv, opts.advantage].filter(Boolean))];
  const disadvantages = [...new Set([...dis, opts.disadvantage].filter(Boolean))];
  const mode = combineRollMode(state.rollMode, !!advantages.length, !!disadvantages.length);
  const cancelled = mode === "normal" && (advantages.length || disadvantages.length);
  const note = [...advantages, ...disadvantages, cancelled ? "Преимущество и помеха отменяют друг друга" : MODE_RU[mode]].filter(Boolean).join(" · ");
  const flat = bonus.value;
  const accept = () => state.currentId === useStore.getState().currentId && opts.beforeRoll?.() !== false;
  const request = { kind: context?.purpose ?? context?.kind ?? "check", label, bonus: flat, dice: extra, critFrom: opts.critFrom } as const;
  const sources = [...new Set(extra.map(d => d.source))].join(", ");
  /** bonuses: what each extra die has added. A physical total can only name their sum.
   * kept 0: the player has counted it all and says only that the d20 is neither 1 nor critical. */
  const finish = (r: D20Roll, bonuses: PlanPart[], keptIdx: number, faces?: RollResult["faces"], physical = !faces) => {
    const added = bonuses.map(({ label, value }) => `${label}: ${value}`);
    const d20: RollPart = !r.kept ? { label: ["к20", sources].filter(Boolean).join(" + "), value: r.total - flat }
      : { label: !faces || mode === "normal" ? "к20" : `к20 (${MODE_RU[mode]}: ${r.rolls.join(" и ")})`, value: r.kept };
    const parts: RollPart[] = [d20,
      ...bonuses.map(({ label, value }) => ({ label, value })), ...bonus.parts];
    useStore.getState().pushRoll({
      label, ...presentation(opts, r.total), onMiss: opts.onMiss, contextKind: opts.context?.kind, skillId: opts.context?.skillId,
      ability: opts.context?.ability, face: r.kept || undefined, critFrom: opts.critFrom,
      purpose: opts.initiative ? "initiative" : opts.purpose, dc: opts.dc,
      faces: faces?.map((f, i) => ({ ...f, ...(i < r.rolls.length ? { dropped: r.rolls.length > 1 && i !== keptIdx } : {}) })),
      dice: [physical && "Физический бросок", ...(faces ? [`к20: ${r.rolls.join(", ")}${mode !== "normal" ? ` → ${r.kept}` : ""}`]
        : [MODE_RU[mode], `${d20.label}: ${d20.value}`]), ...added].filter(Boolean).join(" · "),
      parts,
      total: r.total,
      crit: r.crit,
      fumble: r.fumble,
      note: [opts.note, note].filter(Boolean).join("\n") || undefined,
      followUp: opts.onHit,
      riders: opts.onHit && opts.riders?.length ? opts.riders : undefined,
    });
    // The chosen mode is spent by this d20, even when its face stays unknown.
    if (!r.kept) useStore.getState().setRollMode("normal");
    opts.onResult?.(r);
    return r;
  };
  /** A ready total. PHB 2014 pp. 173, 194, 197: only a known retained face can be a natural 1 or 20. */
  const settleTotal = (total: number, kept = 0) => finish({ rolls: kept ? [kept] : [], kept, bonus: flat, total, mode,
    crit: kept >= (opts.critFrom ?? 20), fumble: kept === 1 }, kept && extra.length ? [{ label: sources, value: total - kept - flat }] : [], 0);
  /** Every face goes through the shared calculation, whoever has rolled it. */
  const settle = (faces: number[], known: boolean, physical = false) => {
    // One by one only the retained face of a handwritten pair is asked for. A plan shows both.
    const plan = planD20({ ...request, mode: known ? "normal" : mode }), answer = resolveRoll(plan, { by: physical ? "hand" : "table", faces });
    if (!answer.ok) throw new Error("Не удалось определить результат к20.");
    const { result } = answer, kept = result.natural!, pair = plan.mode === "normal" ? 1 : 2, rolls = faces.slice(0, pair);
    return finish({ rolls, kept, bonus: flat, total: result.total, mode, crit: kept >= plan.critFrom, fumble: kept === 1 },
      extra.map((die, i) => ({ label: `${die.source} · ${dieLabel(die)}`, value: (die.negative ? -1 : 1) * faces[pair + i]! })), result.dropped?.[0] === 0 ? 1 : 0,
      physical && known ? undefined : faces.map((v, i) => ({ d: i < pair ? 20 : extra[i - pair]!.d, v, ...(i >= pair && extra[i - pair]!.negative ? { negative: true } : {}) })), physical);
  };
  if (requestTableRoll({ dice: [{ n: 1, d: 20 }, ...extra.map(d => ({ n: d.negative ? -1 : 1, d: d.d }))], flat }, mode, { title: label }, (result) => {
    if (result.kind === "digital") { settle([...result.groups[0]!.values, ...extra.map((_, i) => result.groups[i + 1]!.values[0]!)], false); return; }
    if (result.natural === undefined) throw new Error("Не удалось определить результат к20.");
    settleTotal(result.total, result.natural);
  })) return;
  if (ownDice()) {
    const plan = planD20({ ...request, mode });
    const onRoll = (input: RollInput) => {
      const answer = resolveRoll(plan, input);
      if (!answer.ok || !accept()) return;
      const { faces, total, natural } = answer.result;
      if (faces) settle(faces, false, input.by === "hand"); else settleTotal(total, natural);
    };
    // Ask for the retained d20 and then for each extra die. Nothing is spent until the last face is known.
    const ask = (faces: number[]) => {
      const next = nextDie(planD20({ ...request, mode: "normal" }), faces);
      if (!next) { if (accept()) settle(faces, true, true); return; }
      const source = next.die.source;
      useStore.setState({ physicalPrompt: {
        label, art: opts.art, face: !source, min: 1, max: next.die.d, ...(source ? { ask: `${source} · к${next.die.d}` } : {}),
        formula: source ? dieLabel(next.die) : ["к20", MODE_RU[mode], ...extra.map(dieLabel), formatMod(flat)].filter(Boolean).join(" "),
        submit: face => ask([...faces, face]), ...(source ? {} : { plan, onRoll }),
      } });
    };
    ask([]);
    return;
  }
  if (accept()) return settle(rollFaces(planD20({ ...request, mode }), sides => rollDie(sides, defaultRng)), false);
}

export type DamageGroup = { label: string; expr: DiceExpr; type?: string };

export function rollDamage(label: string, expr: DiceExpr, opts: RollOptions & {
  damageType?: string;
  effectKind?: "damage" | "heal" | "temp" | "other";
  /** The hero alone gets what is rolled: the potion they drink, the charges of their wand. */
  self?: boolean;
  /** The label only repeats the formula. */
  unnamed?: boolean;
  extraDamage?: DamageGroup[];
  crit?: boolean;
  criticalExtra?: DiceExpr;
  partsText?: string[];
  note?: string;
  maxDice?: boolean;
  onResult?: (r: ExprRoll | { kind: "physical"; total: number }) => void;
} = {}) {
  // Brutal Critical adds its dice after the ordinary critical doubling, never doubles itself.
  const customCritical = opts.crit && opts.criticalExtra;
  const base = criticalDice(expr, opts.crit, opts.criticalExtra);
  // Keep equal dice in different damage groups separate, e.g. a monk's d6 and 3d6 psychic.
  const groups = [
    { label: damageTypeById[opts.damageType ?? ""]?.name ?? "Оружие", expr: base, type: opts.damageType },
    ...(opts.extraDamage ?? []).map(g => ({ label: g.label, type: g.type, expr: criticalDice(g.expr, opts.crit) })),
  ];
  const mixed = groups.length > 1;
  const rolledExpr = mixed ? {
    dice: groups.flatMap(g => g.expr.dice),
    flat: groups.reduce((sum, g) => sum + g.expr.flat, 0),
  } : base;
  const damageType = mixed ? undefined : opts.damageType;
  const effectKind = opts.effectKind ?? (damageType === "healing" ? "heal" : undefined);
  const byType = (totals: number[]) => mixed ? groups.map((g,i)=>({
    label: g.label, type: g.type, flat:g.expr.flat, formula:formatDice(g.expr),
    count:g.expr.dice.reduce((n,t)=>n+Math.abs(t.n),0), total:totals[i]!,
  })) : undefined;
  const finish = (r: ExprRoll, physical = false) => {
    const sum = (t: ExprRoll["terms"][number]) => t.sign * t.rolls.reduce((a, b) => a + b, 0);
    const details: string[] = [];
    let offset = 0;
    const parts: RollPart[] = mixed ? groups.map(g => {
      const terms = r.terms.slice(offset, offset + g.expr.dice.length);
      offset += g.expr.dice.length;
      const faces = terms.flatMap(t => t.rolls);
      details.push(`${g.label} · ${formatDice(g.expr)}${faces.length ? ` [${faces.join(", ")}]` : ""}`);
      return { label: `${g.label} · ${formatDice(g.expr)}`, value: terms.reduce((s, t) => s + sum(t), g.expr.flat) };
    }) : r.terms.map(t => ({ label: `${t.rolls.length}к${t.d}${opts.crit ? customCritical ? " (крит)" : " (крит, кубы ×2)" : ""}`, value: sum(t) }));
    if (!mixed && r.flat) parts.push({ label: opts.partsText?.slice(1).join(" ") || "Модификаторы", value: r.flat });
    useStore.getState().pushRoll({
      label, ...presentation(opts, r.total),
      groups: byType(parts.map(p => Number(p.value))),
      faces: r.terms.flatMap((t) => t.rolls.map((v) => ({ d: t.d, v, negative: t.sign < 0 }))),
      dice: physical ? `Физический бросок · ${formatDice(rolledExpr)}` : mixed ? details.join(" · ") : exprDiceText(r) || formatDice(expr),
      formula: mixed ? undefined : formatDice(base),
      effectKind,
      parts,
      total: r.total,
      crit: opts.crit,
      damageType,
      note: opts.note,
    });
    opts.onResult?.(r);
    return r;
  };
  if (requestTableRoll(rolledExpr, "normal", { title: opts.unnamed ? undefined : label, self: opts.self }, (result) => {
    if (result.kind === "physical") {
      // A handwritten sum cannot be split back into individual dice.
      useStore.getState().pushRoll({
        label, ...presentation(opts, result.total), dice: `Физический бросок · ${formatDice(rolledExpr)}`, total: result.total,
        parts: [], crit: opts.crit, damageType, effectKind, note: opts.note,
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
  const current = useStore.getState();
  if (ownDice() && !opts.maxDice && rolledExpr.dice.length) {
    const formula = formatDice(rolledExpr);
    // The groups are critical already. The window only has to say so.
    const plan: RollPlan = { ...planDamage(label, groups.map((g, i) => {
      const type = g.type && damageTypeById[g.type] ? g.type as DamageType : undefined;
      return { label: i || type ? g.label : label, type, dice: g.expr };
    })),
      ...(opts.crit ? { crit: true } : {}) };
    const allowed = () => useStore.getState().currentId === current.currentId && opts.beforeRoll?.() !== false;
    const onRoll = (input: RollInput) => {
      const answer = resolveRoll(plan, input);
      if (!answer.ok || !allowed()) return;
      const { faces, groups: totals, total } = answer.result;
      if (faces) {
        const rest = [...faces];
        finish({ terms: rolledExpr.dice.map(({ d, n }) => ({ d, sign: n < 0 ? -1 : 1, rolls: rest.splice(0, Math.abs(n)) })), flat: rolledExpr.flat, total }, input.by === "hand");
        return;
      }
      // No faces, but the player has named each type separately.
      const typed = byType(totals);
      useStore.getState().pushRoll({ label, ...presentation(opts, total), total, dice: "Физический бросок · " + formula, formula: mixed ? undefined : formula,
        groups: typed, parts: (typed ?? []).map(g => ({ label: g.label + " · " + g.formula, value: g.total })), crit: opts.crit, damageType, effectKind, note: opts.note });
      opts.onResult?.({ kind: "physical", total });
    };
    useStore.setState({ physicalPrompt: { label, art:opts.art, face:false, formula, min:minimum(rolledExpr), max:maximum(rolledExpr), plan, onRoll,
      effects: mixed ? groups.map(g => ({formula:formatDice(g.expr),type:g.type,label:g.label,kind:"damage"})) :
        [{formula,type:damageType,kind:effectKind}],
      submit: total => {
        if (!allowed()) return;
        useStore.getState().pushRoll({ label, ...presentation(opts, total), total,
          dice: "Физический бросок · " + formula, formula, parts:[], crit:opts.crit, damageType, effectKind,
          declared: mixed ? groups.map(g => ({formula:formatDice(g.expr),type:g.type,label:g.label})) : undefined,
          note:opts.note });
        opts.onResult?.({kind:"physical",total});
      } } });
    return;
  }
  if (opts.beforeRoll?.() !== false) return finish(rollExpr(rolledExpr, { maxDice: opts.maxDice }));
}

/** Loose dice from the own hand, each with a place of its own: a reroll, a die of an effect. */
export function askFaces(label: string, dice: readonly { label: string; d: number }[], done: (faces: number[]) => void, art?: string) {
  const plan = planDamage(label, dice.map(({ label, d }) => ({ label, source: label, dice: { n: 1, d } })));
  useStore.setState({ physicalPrompt: { label, art, face: false, formula: dice.map(({ d }) => "к" + d).join(" + "),
    min: dice.length, max: dice.reduce((sum, { d }) => sum + d, 0), plan, submit: face => done([face]),
    onRoll: input => { const answer = resolveRoll(plan, input); if (answer.ok) done(answer.result.groups); } } });
}

export function rollFree(expr: DiceExpr, label?: string) {
  return rollDamage(label ?? formatDice(expr), expr, { unnamed: !label });
}
