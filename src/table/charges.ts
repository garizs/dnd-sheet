import { chargePool, maximum, spent } from "@garizs/dnd-core/data/artificerCharges";
import { activeInfusion, artKnown, carriedBySelf, infused } from "../rules/profiles/artificer";
import type { Character } from "../rules/character";

/** TCE RU, с. 21–23. У каждого заряда одна запись на самой вещи. Носитель по чужому имени не определяется. */
export function charged(c: Character) {
  return infused(c).flatMap(item => {
    if (!chargePool(item.id) || !artKnown(c).includes(item.id)) return [];
    const gear = c.inventory.find(it => it.uid === item.uid);
    return gear && carriedBySelf(c, gear) ? [{ item, ready: gear.equipped && activeInfusion(c, item) }] : [];
  });
}
export const charges = (c: Character) => charged(c).map(({ item }) =>
  ({ id: item.id, max: maximum, used: spent(item.charges), reset: "long" as const, unlimited: false, copy: item.uid }));
