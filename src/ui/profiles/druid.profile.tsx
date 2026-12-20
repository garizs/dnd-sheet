import { companion, DruidChoice, druidChoices, faces, rebirth } from "./druidChoices";
import type { AbilityProfile } from "../abilityProfiles";
import { reason } from "./divineAction";
import { circles, CircleAction, map } from "./circles";
import { MoonHeal } from "./druid";
import { combatShape, regular, shapeCard, ShapePicker } from "./ShapePicker";
import { moon, wild } from "../../rules/profiles/beast";

export default {
  classId: "druid",
  handles: card => druidChoices.includes(card.key) || shapeCard(card.key) || circles.includes(card.key) || card.key === map && card.id.endsWith("#1"),
  Action: props => druidChoices.includes(props.card.key) ? <DruidChoice {...props}/> : circles.includes(props.card.key) ? <CircleAction {...props}/> : props.card.id === combatShape + "#1" ? <MoonHeal {...props}/> : <ShapePicker {...props}/>,
  price(card,c,sheet) {
    if (card.id === combatShape+"#1") return {kind:"all",prices:[{kind:"bonus",text:""},{kind:"slot",level:1,source:"ordinary",minimum:true}]};
    if (card.key===faces) return {kind:"action",text:""};
    return undefined;
  },
  reason(card, c, sheet) {
    if (card.key === rebirth) return "При падении хитов до нуля · нужен дух в 120 фт";
    if (card.key === companion && c.vitals?.form && (c.classes.find(k=>k.classId==="druid")?.level??0)<18) return "В облике нельзя накладывать заклинания";
    if (druidChoices.includes(card.key)) return undefined;
    if (card.key === map) return "Откройте Направленный снаряд в Магии";
    if (circles.includes(card.key)) return !card.id.endsWith("#0") ? "Сначала примените умение" : undefined;
    if (card.id === combatShape + "#1") return !c.vitals?.form ? "Нужен дикий облик" : c.vitals.form.current === c.vitals.form.max ? "Хиты тела полны" : reason(c, sheet, "bonus");
    const n = card.cost && "res" in card.cost ? card.cost.n : 1;
    return moon(c) && !regular(card.key) && !reason(c, sheet, "action", { [wild]: n }) ? null : reason(c, sheet, card.economy, { [wild]: n });
  },
  row: entry => ({ hideInCombat: [faces,rebirth].includes(entry.key) || shapeCard(entry.key) || entry.key === map || !entry.cards[0]?.id.endsWith("#0") }),
} satisfies AbilityProfile;
