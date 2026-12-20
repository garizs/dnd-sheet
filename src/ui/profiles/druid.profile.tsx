import type { AbilityProfile } from "../abilityProfiles";
import { reason } from "./divineAction";
import { MoonHeal } from "./druid";
import { combatShape, regular, shapeCard, ShapePicker } from "./ShapePicker";
import { moon, wild } from "../../rules/profiles/beast";

export default {
  classId: "druid",
  handles: card => shapeCard(card.key),
  Action: props => props.card.id === combatShape + "#1" ? <MoonHeal {...props}/> : <ShapePicker {...props}/>,
  reason(card, c, sheet) {
    if (card.id === combatShape + "#1") return !c.vitals?.form ? "Нужен дикий облик" : reason(c, sheet, "bonus");
    const n = card.cost && "res" in card.cost ? card.cost.n : 1;
    return moon(c) && !regular(card.key) && !reason(c, sheet, "action", { [wild]: n }) ? null : reason(c, sheet, card.economy, { [wild]: n });
  },
  row: () => ({ hideInCombat: true }),
} satisfies AbilityProfile;
