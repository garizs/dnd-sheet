import { deriveCharacter, inventoryName as nameOf, itemBase as baseOf, type Rules } from "@garizs/dnd-core/derive";
import { catalog, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { backgroundOf, customOf } from "./background";
import type { Character, InvItem } from "./character";
import { ITEM_BASE_WEAPON, ITEM_EFFECTS } from "./itemEffects";
import { applyResourceRules, defenseRules } from "./resourcesBase";
import { applyGearRules } from "./itemGear";
import { applyPatronRules } from "./profiles/warlockState";
import { classTimers } from "./classTimers";
import { previous } from "./heroEffects";

export * from "@garizs/dnd-core/derive";

function rulesFor(c: Character, cat: Catalog): Rules {
  const custom = customOf(c);
  return {
    catalog: cat, background: backgroundOf(c, cat),
    itemEffects: ITEM_EFFECTS, baseWeapons: ITEM_BASE_WEAPON,
    custom: custom && {
      skills: custom.skills, tools: custom.tools, languages: custom.languages,
      hasFeature: !!custom.feature.trim(),
    },
  };
}

export const inventoryName = (item: InvItem, cat = catalog) => nameOf(item, cat);
export const itemBase = (item: InvItem, cat: Catalog, original = false) => baseOf(item, cat, ITEM_BASE_WEAPON, original);
export function derive(c: Character, cat = catalogFor(c)) {
  const rules = rulesFor(c, defenseRules(c, cat));
  const state = previous(c);
  const basic = deriveCharacter(c, rules, { previous: state });
  const timers = state.state ? [] : classTimers(c,basic);
  const sheet = applyGearRules(c, !timers.length ? basic : deriveCharacter(c, rules, {
    previous: { ...state, effects: [...state.effects ?? [], ...timers] },
  }), cat);
  return applyResourceRules(c, applyPatronRules(c, sheet));
}
