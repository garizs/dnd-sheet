import type { ActCard } from "../../rules/acts";
import { damageTypeById } from "../../data/catalog";
import { abilityShort, type AttackInfo, type Sheet } from "../../rules/derive";
import { criticalDice, dice, formatDice, parseDice, type DiceExpr } from "../../rules/dice";
import type { PaidDamage } from "../../rules/pendingAttack";
import { damageId } from "../library/damage";

/** Keep the label, type and formula together through the hit decision. */
export function guaranteed(part: AttackInfo["extra"][number]) {
  return !part.when || part.when === "Улучшенная божественная кара, каждое попадание";
}

/** Same dice and fixed modifiers as the actual hit. Only the rolled part is
 * doubled on a critical hit. Flat costs and damage remain unchanged. */
export function hitEffects(expr: DiceExpr, type?: string | null) {
  const part = (crit: boolean) => ({ kind: "damage" as const, type, formula: formatDice(criticalDice(expr, crit)) });
  return { effects: [part(false)], criticalEffects: expr.dice.length ? [part(true)] : undefined };
}

/** Only selected conditional components reach the damage roll. Typed groups
 * are kept separate even when their expressions have the same die size. */
export function damagePlan(a: AttackInfo, crit: boolean, sheet: Sheet, riders: ActCard[]): PaidDamage {
  const extra: PaidDamage["extra"] = [];
  const notes: string[] = [];
  for (const e of a.extra) {
    extra.push({ expr: parseDice(e.dice), label: damageTypeById[e.type]?.name ?? e.type, type: e.type });
    if (e.when) notes.push(e.when);
  }
  for (const k of riders) {
    if (k.dice?.kind === "damage") {
      const type = damageId(k.dice.type) ?? (k.key === "sneak-attack" ? a.damageType ?? undefined : undefined);
      const label = type ? damageTypeById[type]?.name : undefined;
      extra.push({ expr: k.dice.expr, label: label ?? (k.dice.type || k.name), type });
      notes.push(`${k.name} · +${formatDice(criticalDice(k.dice.expr, crit))}${crit && k.dice.expr.dice.length ? " · крит ×2" : ""}`);
    } else if (!k.save) {
      notes.push(k.key === "open-hand-technique" ? k.summary : k.name);
    }
    if (k.save) notes.push(`${k.name} · цель совершает спасбросок ${abilityShort(k.save.ability)} против Сл ${k.save.dc}${k.save.effect ? ` · ${k.save.effect}` : ""}`);
  }
  const brutal = crit && a.melee ? sheet.brutalDice : 0;
  const criticalExtra = brutal && a.damage.dice[0] ? dice(brutal, a.damage.dice[0].d) : undefined;
  if (criticalExtra) notes.push(`Сильный критический удар · +${formatDice(criticalExtra)}`);
  return {
    name: a.name, expr: a.damage, type: a.damageType ?? undefined, extra,
    crit, criticalExtra, parts: a.damageParts, note: notes.join("\n"),
  };
}
