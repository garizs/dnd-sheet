import type { AbilityProfile } from "../abilityProfiles";
import { breaker, channelCards, duplicate, flare, guided, voice, war, warPriestAttacks } from "../../rules/profiles/cleric";
import { cardPrice, channelCost, reason } from "./divineAction";
import { ClericAction } from "./clericActions";
import { warPriestChoice, warPriestReason } from "./warPriest";

export default {
  classId: "cleric",
  handles: card => channelCards.includes(card.key) || [flare, guided, voice, breaker, war].includes(card.key),
  Action: ClericAction,
  price: (card,c,sheet) => (channelCards.includes(card.key) || card.key===war) && card.id.endsWith("#0") ? cardPrice(c, sheet, card) ?? undefined : undefined,
  reason(card,c,sheet) {
    if (channelCards.includes(card.key) && card.id.endsWith("#0")) return reason(c,sheet,card.economy,channelCost(card.key));
    if (card.key === guided) return "При броске атаки до объявления исхода";
    if (card.key === voice) return "При наложении заклинания на союзника";
    if (card.key === breaker) return "В результате лечения союзника ячейкой";
    if (card.key === duplicate && !card.id.endsWith("#0")) return "Перемещение у действующего эффекта";
    if (card.key === war) return warPriestReason({c,sheet});
    return undefined;
  },
  row(entry,_c,sheet) {
    if(entry.key!==war)return {hideInCombat:entry.key!==flare};
    const attacks=warPriestAttacks(sheet);
    // Only a unique weapon has an unambiguous formula before the choice.
    if(attacks.length!==1)return {hideInCombat:true,detail:"После действия Атака · выберите оружие в Бою"};
    return {hideInCombat:true,...warPriestChoice(attacks[0])};
  },
} satisfies AbilityProfile;
