import { deriveCharacter, inventoryName as nameOf, itemBase as baseOf, type Rules } from "@garizs/dnd-core/derive";
import { catalog, type Catalog } from "../data/catalog";
import { actsFor, catalogFor } from "../data/personal";
import { backgroundOf, customOf } from "./background";
import type { Character, InvItem } from "./character";
import { ITEM_BASE_WEAPON, ITEM_EFFECTS } from "./itemEffects";
import { applyResourceRules, defenseRules } from "./resourcesBase";
import { applyGearRules, gearRules } from "./itemGear";
import { adjustSheetEffects } from "./vitals";
import { applyPaladin } from "./profiles/paladin";
import { applyBardAC } from "./profiles/bard";
import { applyPatronRules } from "./profiles/warlock";
import { artificerInputs } from "./profiles/artificer";
import { applyWarriorStats } from "./profiles/barbarian";
import { applyCasterEffects } from "./profiles/caster";
import { divineInputs } from "./profiles/divineState";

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
export function derive(c: Character, cat = catalogFor(c)) {
  const rules = gearRules(c, rulesFor(c, defenseRules(c, cat)));
  const sheet = applyGearRules(c, deriveCharacter(divineInputs(artificerInputs(c)), rules), cat);
  const effects = adjustSheetEffects(c, applyBardAC(c, sheet));
  const classes = applyPatronRules(c, applyPaladin(effects, c));
  return applyResourceRules(c, applyCasterEffects(c, applyWarriorStats(c, classes)));
}

/** Previous snapshot for imported file verification only. Never use for play. */
export function legacyRaceSheet(c: Character) {
  return deriveCharacter(c, rulesFor(c, catalogFor(c)), { legacyRaceSnapshot: true });
}
