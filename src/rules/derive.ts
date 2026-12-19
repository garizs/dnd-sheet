import { deriveCharacter, inventoryName as nameOf, itemBase as baseOf, type Rules } from "@garizs/dnd-core/derive";
import { catalog, type Catalog } from "../data/catalog";
import { actsFor, catalogFor } from "../data/personal";
import { backgroundOf, customOf } from "./background";
import type { Character, InvItem } from "./character";
import { ITEM_BASE_WEAPON, ITEM_EFFECTS } from "./itemEffects";

export * from "@garizs/dnd-core/derive";

function rulesFor(c: Character, cat: Catalog): Rules {
  const custom = customOf(c);
  return {
    catalog: cat, acts: actsFor(c), background: backgroundOf(c, cat),
    itemEffects: ITEM_EFFECTS, baseWeapons: ITEM_BASE_WEAPON,
    custom: custom && {
      skills: custom.skills, tools: custom.tools, languages: custom.languages,
      hasFeature: !!custom.feature.trim(),
    },
  };
}

export const inventoryName = (item: InvItem, cat = catalog) => nameOf(item, cat);
export const itemBase = (item: InvItem, cat: Catalog, original = false) => baseOf(item, cat, ITEM_BASE_WEAPON, original);
export const derive = (c: Character, cat = catalogFor(c)) => deriveCharacter(c, rulesFor(c, cat));

/** Previous snapshot for imported file verification only. Never use for play. */
export function legacyRaceSheet(c: Character) {
  return deriveCharacter(c, rulesFor(c, catalogFor(c)), { legacyRaceSnapshot: true });
}
