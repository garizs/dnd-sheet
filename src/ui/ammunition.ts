import { itemArt } from "@garizs/dnd-ui/drawings";
import type { AmmunitionView } from "@garizs/dnd-ui/ItemControls";
import type { InvItem } from "../rules/character";
import type { ammoFor } from "../rules/itemGear";

type Ammunition = NonNullable<ReturnType<typeof ammoFor>>;

/** At zero, keep the image of the ammunition required by this weapon. */
export function ammunitionArt(ammo: Ammunition) {
  return ammo.selected ? itemArt(ammo.selected) : `item:${ammo.id}`;
}

export function ammunitionView(ammo: Ammunition, nameOf: (item: InvItem) => string): AmmunitionView {
  return { name: ammo.name, qty: ammo.qty, art: ammunitionArt(ammo), selected: ammo.selected?.uid,
    options: ammo.options.map(i => ({ id: i.uid, title: nameOf(i), art: itemArt(i), qty: i.qty })) };
}
