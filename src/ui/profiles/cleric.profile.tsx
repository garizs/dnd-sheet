import type { AbilityProfile } from "../abilityProfiles";
import { breaker, channelCards, duplicate, flare, guided, voice, war } from "../../rules/profiles/cleric";
import { cardPrice, channelCost, reason } from "./divineAction";
import { ClericAction } from "./clericActions";

export default {
  classId: "cleric",
  handles: card => channelCards.includes(card.key) || [flare, guided, voice, breaker, war].includes(card.key),
  Action: ClericAction,
  price: (card,c,sheet) => channelCards.includes(card.key) && card.id.endsWith("#0") ? cardPrice(c, sheet, card) ?? undefined : undefined,
  reason(card,c,sheet) {
    if (channelCards.includes(card.key) && card.id.endsWith("#0")) return reason(c,sheet,card.economy,channelCost(card.key));
    if (card.key === guided) return "При броске атаки до объявления исхода";
    if (card.key === voice) return "При наложении заклинания на союзника";
    if (card.key === breaker) return "В результате лечения союзника ячейкой";
    if (card.key === duplicate && !card.id.endsWith("#0")) return "Перемещение у действующего эффекта";
    if (card.key === war) return "После действия Атака · выберите оружие в Бою";
    return undefined;
  },
  row: entry => ({ hideInCombat: entry.key !== flare }),
} satisfies AbilityProfile;
