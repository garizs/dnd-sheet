import type { AbilityProfile } from "../abilityProfiles";
import { reason } from "./divineAction";
import { circles, CircleAction, map } from "./circles";
import { MoonHeal } from "./druid";
import { combatShape, regular, shapeCard, ShapePicker } from "./ShapePicker";
import { moon, wild } from "../../rules/profiles/beast";

export default {
  classId: "druid",
  handles: card => shapeCard(card.key) || circles.includes(card.key) || card.key === map && card.id.endsWith("#1"),
  Action: props => circles.includes(props.card.key) ? <CircleAction {...props}/> : props.card.id === combatShape + "#1" ? <MoonHeal {...props}/> : <ShapePicker {...props}/>,
  reason(card, c, sheet) {
    if (card.key === map) return "Откройте Направленный снаряд в Магии";
    if (circles.includes(card.key)) return !card.id.endsWith("#0") ? "Сначала примените умение" : undefined;
    if (card.id === combatShape + "#1") return !c.vitals?.form ? "Нужен дикий облик" : reason(c, sheet, "bonus");
    const n = card.cost && "res" in card.cost ? card.cost.n : 1;
    return moon(c) && !regular(card.key) && !reason(c, sheet, "action", { [wild]: n }) ? null : reason(c, sheet, card.economy, { [wild]: n });
  },
  row: entry => ({ hideInCombat: shapeCard(entry.key) || entry.key === map || !entry.cards[0]?.id.endsWith("#0") }),
} satisfies AbilityProfile;
