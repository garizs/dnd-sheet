import type { Character } from "../../rules/character";
import type { AttackInfo, Sheet } from "../../rules/derive";
import { attackStep, turnOf } from "../../rules/turn";

// Both the chooser and the crosshair quote the next attack. The sheet's
// attackStep consumes its input, so preview on a detached action and pool.
export function attackOffer(c: Character, sheet: Sheet, attack: AttackInfo) {
  const turn = turnOf(c);
  const step = attackStep({ ...turn, pool: turn.pool && { ...turn.pool } },
    sheet.attacksPerAction, attack.uid === "unarmed" ? "unarmed" : "weapon");
  const blocked = step.from === "none" ? turn.outsideTurn ? "Доступно в свой ход" : step.hint : null;
  const price = step.from === "pool" ? step.hint ?? "Умение" : step.n > 1 ? `Атака ${step.n} из ${step.of}` : "Действие";
  // PHB 2014 p. 195. Marking an item off-hand changes derivation of
  // damage. It does not grant an extra strike.
  const offHand = !!sheet.items.find(({ item }) => item.uid === attack.uid)?.item.offHand;
  return { price, blocked, offHand };
}
