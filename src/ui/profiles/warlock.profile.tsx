import type { AbilityProfile } from "../abilityProfiles";
import { CURSE, DEFY, ENTROPIC, LIMITED, PRESENCE, TENTACLE } from "../../rules/profiles/warlock";
import { profile } from "../../rules/profiles/powers";
import { economyReason } from "../../rules/turn";
import { WarlockActivation, WarlockSection } from "./warlock";

export default {
  classId: "warlock",
  handles: card => [CURSE,DEFY,ENTROPIC,LIMITED,PRESENCE,TENTACLE,"eldritch-master"].includes(card.key),
  Action: WarlockActivation,
  Section: WarlockSection,
  reason(card,c) {
    const p = profile(c);
    if (card.key === LIMITED && p.wishRests) return "Осталось продолжительных отдыхов · " + p.wishRests;
    if (card.key === DEFY && p.defyDeath && !c.used[DEFY]) return null;
    if (card.key === TENTACLE && p.tentacle && p.tentacle.expires > (c.vitals?.elapsed ?? 0)) return economyReason(c,"bonus");
    if (card.key === "eldritch-master" && !c.pactUsed) return "Все ячейки договора доступны";
    return undefined;
  },
  row(entry,c) {
    const p = profile(c);
    if (entry.key === "eldritch-master") return {when:"action",sourceOnly:false,
      detail:"Обращение к покровителю · 1 минута"};
    if (entry.key === LIMITED && p.wishRests) return {detail:"До возврата · продолжительных отдыхов " + p.wishRests};
    if (entry.key === TENTACLE && p.tentacle && p.tentacle.expires > (c.vitals?.elapsed ?? 0))
      return {detail:"Переместить на 30 фт или призвать новое"};
  },
} satisfies AbilityProfile;
