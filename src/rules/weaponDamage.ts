import type { AttackInfo } from "./derive";

import type { EffectPart } from "@garizs/dnd-ui/model";
import { formatDice, parseDice, type DiceExpr } from "./dice";

export type WeaponDamage = Pick<AttackInfo, "damage" | "extra" | "damageType">;

export const guaranteed = (part: { when?: string }) => !part.when;

export function weaponGroups(attack:WeaponDamage): {expr:DiceExpr; type:string|null}[] {
  return [{expr:attack.damage,type:attack.damageType ?? null},
    ...attack.extra.filter(guaranteed).map(e=>({expr:parseDice(e.dice), type:e.type}))];
}

/** An ordinary hit includes guaranteed riders. Negative dice reach their minimum on the largest face. */
export function weaponDamageRange(attack: WeaponDamage) {
  let low = 0, high = 0;
  for (const {expr} of weaponGroups(attack)) {
    low += expr.flat;
    high += expr.flat;
    for (const {n,d} of expr.dice) {
      low += Math.min(n,n*d);
      high += Math.max(n,n*d);
    }
  }
  return {low:Math.max(0,low), high:Math.max(0,high)};
}

/** Both the range and the preview use exactly the same guaranteed parts. */
export function weaponEffects(attack: WeaponDamage): EffectPart[] {
  return weaponGroups(attack).map(({expr,type})=>({formula:formatDice(expr),type,kind:"damage"}));
}
export const damagePreview = (attack: WeaponDamage) => ({...weaponDamageRange(attack),parts:weaponEffects(attack)});
