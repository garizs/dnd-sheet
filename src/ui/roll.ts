// Rolling helpers: turn a Calc (bonus with parts) or dice expression into a
// RollResult in the store, so every roll shows where its numbers came from.

import { useStore, type RollPart, type RollResult } from "../state/store";
import { damageTypeById } from "../data/catalog";
import type { Calc } from "../rules/derive";
import { criticalDice, formatDice, rollD20, rollExpr, type D20Roll, type DiceExpr, type ExprRoll } from "../rules/dice";
import { combineRollMode, maximum, minimum, formatMod } from "../rules/dice";
import { consumeRollResource } from "./Resources";
import { tableActs } from "../table/bridge";
import { consumePreparedRoll, restoreInitiativeResources } from "../rules/resources";
import { automaticDisadvantages, type RollContext } from "../rules/rollcontext";
import { warriorAdvantages } from "../rules/profiles/warrior";
import { gearAdvantages } from "../rules/profiles/artificer";
import { requestTableRoll } from "../table/rolls";

export { installTableRolls, type TableRollResult } from "../table/rolls";
export { replaceD20 } from "../state/adjustRoll";

const MODE_RU = { normal: "", advantage: "преимущество", disadvantage: "помеха" } as const;

function exprDiceText(r: ExprRoll): string {
  return r.terms.map((t) => `${t.sign < 0 ? "−" : ""}${t.rolls.length}к${t.d}: ${t.rolls.join(", ")}`).join(" · ");
}

type RollOptions = Pick<RollResult, "art" | "subtitle" | "next" | "onDismiss" | "onInfo" | "onAdjust" | "describe" | "spellAfter" | "attackId"> & {
  verdict?: (total: number) => string;
  beforeRoll?: () => boolean | void;
};

function presentation(options: RollOptions, total: number) {
  const { art, subtitle, onInfo, onDismiss, next, onAdjust, describe = options.verdict, spellAfter } = options;
  return { art, subtitle, onInfo, onDismiss, next, onAdjust, describe, spellAfter, attackId: options.attackId, verdict: describe?.(total) };
}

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
  const hero = state.currentId ? state.chars[state.currentId] : undefined;
  const blessed = hero?.vitals?.effects?.some(e => e.id === "bless" && e.target === "self");
  // Invalid and cancelled handwritten rolls cannot spend an attempt or a feature.
  const special = !tableActs() && hero?.resourceEffects?.pending
    ? consumePreparedRoll(structuredClone(hero)) : undefined;
  if (special && "blocked" in special) {
    state.notify({text:special.blocked});
    return;
  }
  const fromGM = !!special && "advantage" in special;
  const portent = special && "portent" in special ? special : undefined;
  const automatic = opts.context ? warriorAdvantages(opts.context, !!opts.initiative) : [];
  if (hero && (opts.initiative || opts.context?.skillId))
    automatic.push(...gearAdvantages(hero, !!opts.initiative, opts.context?.skillId));
  const advantages = [...new Set([...automatic, opts.advantage, fromGM && "Вдохновение мастера"].filter(Boolean))];
  const disadvantages = [...(opts.context ? automaticDisadvantages(opts.context) : []), opts.disadvantage].filter(Boolean);
  const available = portent ? "normal" : combineRollMode(state.rollMode, advantages.length > 0, disadvantages.length > 0);
  if (opts.exchangeAdvantage && available !== "advantage") {
    state.notify({ text: disadvantages.length ? "Помеха отменяет преимущество. Стремительный удар недоступен." : "Для Стремительного удара нужно преимущество." });
    return;
  }
  const mode = opts.exchangeAdvantage ? "normal" : available;
  const note = opts.exchangeAdvantage ? [...advantages, "Стремительный удар · преимущество обменено на ещё одну атаку."].join(". ")
    : portent ? "Знамение №" + portent.index + " · к20 = " + portent.portent
    : [...advantages, ...disadvantages, advantages.length || disadvantages.length ?
      mode === "normal" ? "Преимущество и помеха отменяют друг друга." :
        mode === "advantage" ? "Бросок с преимуществом." : "Бросок с помехой." : ""].filter(Boolean).join(". ");
  const accept = () => {
    if (state.currentId !== useStore.getState().currentId || opts.beforeRoll?.() === false) return false;
    if (special) {
      const paid = consumeRollResource();
      if (!paid || "blocked" in paid) {
        state.notify({text: paid?.blocked ?? "Проверьте выбранный ресурс"});
        return false;
      }
    }
    return true;
  };
  const finish = (r: D20Roll, keptIdx = r.rolls.indexOf(r.kept), physical = false) => {
    if (opts.initiative && hero && !tableActs()) {
      useStore.getState().update(hero.id, restoreInitiativeResources, "Начало боя · инициатива");
    }
    const parts: RollPart[] = [{ label: physical || mode === "normal" ? "к20" : `к20 (${MODE_RU[mode]}: ${r.rolls.join(" и ")})`, value: r.kept }, ...bonus.parts];
    useStore.getState().pushRoll({
      label, ...presentation(opts, r.total), onMiss: opts.onMiss, contextKind: opts.context?.kind, skillId: opts.context?.skillId,
      ability: opts.context?.ability, face: r.kept, critFrom: opts.critFrom, blessed,
      purpose: opts.initiative ? "initiative" : opts.purpose, dc: opts.dc,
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
  const known = (face: number, physical: boolean) => {
    if (!accept()) return;
    return finish({ rolls: [face], kept: face, bonus: bonus.value, total: face + bonus.value, mode,
      crit: face >= (opts.critFrom ?? 20), fumble: face === 1 }, 0, physical);
  };
  if (portent) return known(portent.portent, false);
  if (state.physicalDice) {
    useStore.setState({ physicalPrompt: {
      label, art:opts.art, face: true, min: 1, max: 20, formula: ["к20", MODE_RU[mode], formatMod(bonus.value)].filter(Boolean).join(" "),
      submit: face => { known(face, true); },
    } });
    return;
  }
  if (accept()) return finish(rollD20(bonus.value, mode, { critFrom: opts.critFrom }));
}

export type DamageGroup = { label: string; expr: DiceExpr; type?: string };

export function rollDamage(label: string, expr: DiceExpr, opts: RollOptions & {
  damageType?: string;
  effectKind?: "damage" | "heal" | "temp" | "other";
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
  const finish = (r: ExprRoll) => {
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
      groups: mixed ? groups.map((g,i)=>({
        label: g.label, type: g.type, flat:g.expr.flat, formula:formatDice(g.expr),
        count:g.expr.dice.reduce((n,t)=>n+Math.abs(t.n),0), total:Number(parts[i].value),
      })) : undefined,
      faces: r.terms.flatMap((t) => t.rolls.map((v) => ({ d: t.d, v, negative: t.sign < 0 }))),
      dice: mixed ? details.join(" · ") : exprDiceText(r) || formatDice(expr),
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
  if (requestTableRoll(rolledExpr, "normal", (result) => {
    if (result.kind === "physical") {
      // A handwritten sum cannot be split back into individual dice.
      useStore.getState().pushRoll({
        label, ...presentation(opts, result.total), dice: `Физический бросок · ${formatDice(rolledExpr)}`, total: result.total,
        parts: [], crit: opts.crit, damageType, note: opts.note,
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
  if (current.physicalDice && !opts.maxDice && rolledExpr.dice.length) {
    const formula = formatDice(rolledExpr);
    useStore.setState({ physicalPrompt: { label, art:opts.art, face:false, formula, min:minimum(rolledExpr), max:maximum(rolledExpr),
      effects: mixed ? groups.map(g => ({formula:formatDice(g.expr),type:g.type,label:g.label,kind:"damage"})) :
        [{formula,type:damageType,kind:effectKind}],
      submit: total => {
        if (useStore.getState().currentId !== current.currentId || opts.beforeRoll?.() === false) return;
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

export function rollFree(expr: DiceExpr, label?: string) {
  return rollDamage(label ?? formatDice(expr), expr);
}
