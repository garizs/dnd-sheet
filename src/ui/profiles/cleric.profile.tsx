import type { AbilityProfile } from "../abilityProfiles";
import { breaker, channelCards, duplicate, flare, guided, voice, war } from "../../rules/profiles/cleric";
import { ClericAction } from "./clericActions";

export default {
  classId: "cleric",
  handles: card => channelCards.includes(card.key) || [flare, guided, voice, breaker, war].includes(card.key),
  Action: ClericAction,
  reason(card) {
    if (card.key === guided) return "При броске атаки до объявления исхода";
    if (card.key === voice) return "При наложении заклинания на союзника";
    if (card.key === breaker) return "В результате лечения союзника ячейкой";
    if (card.key === duplicate && !card.id.endsWith("#0")) return "Перемещение у действующего эффекта";
    if (card.key === war) return "После действия Атака · выберите оружие в Бою";
    return undefined;
  },
  row: entry => ({ hideInCombat: entry.key !== flare }),
} satisfies AbilityProfile;
