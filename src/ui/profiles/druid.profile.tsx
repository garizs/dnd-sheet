import { companion, DruidChoice, druidChoices, faces, rebirth } from "./druidChoices";
import type { AbilityProfile } from "../abilityProfiles";
import { reason } from "./divineAction";
import { circles, CircleAction, map } from "./circles";
import { MoonHeal, moonHealing } from "./druid";
import { combatShape, regular, shapeCard, ShapePicker } from "./ShapePicker";
import { moon, wild } from "../../rules/profiles/beast";

export default {
  classId: "druid",
  handles: card => druidChoices.includes(card.key) || shapeCard(card.key) || circles.includes(card.key) || card.key === map && card.id.endsWith("#1"),
  Action: props => druidChoices.includes(props.card.key) ? <DruidChoice {...props}/> : circles.includes(props.card.key) ? <CircleAction {...props}/> : props.card.id === combatShape + "#1" ? <MoonHeal {...props}/> : <ShapePicker {...props}/>,
  price(card,c,sheet) {
    if (card.id === combatShape+"#1") return moonHealing({c,sheet}).price;
    if (card.key===faces) return {kind:"action",text:""};
    return undefined;
  },
  reason(card, c, sheet) {
    if (card.key === faces) return reason(c,sheet,"action");
    if (card.key === rebirth) return "При падении хитов до нуля · нужен дух в 120 фт";
    if (card.key === companion && c.vitals?.form && (c.classes.find(k=>k.classId==="druid")?.level??0)<18) return "В облике нельзя накладывать заклинания";
    if (druidChoices.includes(card.key)) return undefined;
    if (card.key === map) return "Откройте Направленный снаряд в Магии";
    if (circles.includes(card.key)) return !card.id.endsWith("#0") ? "Сначала примените умение" : undefined;
    if (card.id === combatShape + "#1") return moonHealing({c,sheet}).blocked;
    const n = card.cost && "res" in card.cost ? card.cost.n : 1;
    return moon(c) && !regular(card.key) && !reason(c, sheet, "action", { [wild]: n }) ? null : reason(c, sheet, card.economy, { [wild]: n });
  },
  row(entry) {
    // Thousand Forms is a permanent grant. Its Alter Self cast still takes
    // an action and appears in the dedicated form group during combat.
    if(entry.key===faces)return {hideInCombat:true,when:"action",detail:"Смена обличья · без ячейки"};
    return {hideInCombat:entry.key===rebirth || shapeCard(entry.key) || entry.key===map || !entry.cards[0]?.id.endsWith("#0")};
  },
} satisfies AbilityProfile;
