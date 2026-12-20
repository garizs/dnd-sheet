import type { AttackInfo } from "./derive";
import { parseDice, type DiceExpr } from "./dice";

export type WeaponDamage = Pick<AttackInfo, "damage" | "extra" | "damageType">;

/** Only unconditional components contribute before a hit. All other riders
 * must be resolved for the current attack, target and decision. */
export function guaranteed(part: AttackInfo["extra"][number]) {
  return !part.when || part.when === "Улучшенная божественная кара, каждое попадание";
}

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
