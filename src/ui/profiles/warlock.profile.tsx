import type { AbilityProfile } from "../abilityProfiles";
import { CURSE, DEFY, ENTROPIC, LIMITED, PRESENCE, TENTACLE, pactSpells } from "../../rules/profiles/warlock";
import { FeatureSpellCard } from "../tabs/SpellCard";
import { MechanicCard } from "../library/Mechanics";
import { catalogFor } from "../../data/personal";
import { profile } from "../../rules/profiles/powers";
import { economyReason } from "../../rules/turn";
import { WarlockActivation, WarlockSection } from "./warlock";
import { BLADE } from "../../rules/profiles/warlockPact";
import { CreateBlade } from "./warlockPact";

export default {
  classId: "warlock",
  handles: card => [CURSE,DEFY,ENTROPIC,LIMITED,PRESENCE,TENTACLE,BLADE,"eldritch-master"].includes(card.key) ||
    Object.hasOwn(pactSpells,card.key),
  Action(props) {
    const {c,sheet,card,onClose}=props;
    if (card.key===BLADE) return <CreateBlade {...props}/>;
    const spell=pactSpells[card.key];
    if (spell && card.cost && "res" in card.cost && sheet.pact)
      return <FeatureSpellCard c={c} sheet={sheet} onClose={onClose}
        sourceKey={card.key} id={spell} classId="warlock" ability="cha" cost={1}
        name={card.name.replace(/^Таинственное воззвание: /,"")}
        slot={sheet.pact.level} resource={card.cost.res} pact/>;
    if (spell) return <MechanicCard kind="ability" mode="blocked" open title={card.name} onClose={onClose}
      reason="Нет ячейки договора или применения воззвания."/>;
    return <WarlockActivation {...props}/>;
  },
  Section: WarlockSection,
  reason(card,c,sheet) {
    const p = profile(c);
    if (pactSpells[card.key]) {
      if (card.cost && "res" in card.cost && !card.cost.left)
        return "Воззвание 0/1 · восстановится после продолжительного отдыха";
      if (!sheet.pact || sheet.pact.count <= c.pactUsed) return "Нет ячейки договора";
    }
    if (card.key === LIMITED && p.wishRests) return "Осталось продолжительных отдыхов · " + p.wishRests;
    if (card.key === DEFY && p.defyDeath && !c.used[DEFY]) return null;
    if (card.key === TENTACLE && p.tentacle && p.tentacle.expires > (c.vitals?.elapsed ?? 0)) return economyReason(c,"bonus");
    if (card.key === "eldritch-master" && !c.pactUsed) return "Все ячейки договора доступны";
    return undefined;
  },
  row(entry,c,sheet) {
    const p = profile(c);
    if (pactSpells[entry.key]) {
      const cost=entry.cards[0]?.cost;
      const uses=cost && "res" in cost ? cost : undefined;
      const pact=sheet.pact;
      return {
        title:entry.title.replace(/^Таинственное воззвание: /,""),
        detail:[catalogFor(c).spells[pactSpells[entry.key]].name,
          "Воззвание", {kind:"price",price:{kind:"stock",compact:true,id:uses?.res ?? "act:"+entry.key,c,sheet,
            left:uses?.left ?? 0,max:uses?.max ?? 1}},
          pact ? "Договор" : "Нет ячейки договора",
          pact && {kind:"price",price:{kind:"stock",left:pact.count-c.pactUsed,max:pact.count}}],
      };
    }
    if (entry.key === "eldritch-master") return {when:"action",sourceOnly:false,
      detail:"Обращение к покровителю · 1 минута"};
    if (entry.key === LIMITED && p.wishRests) return {detail:"До возврата · продолжительных отдыхов " + p.wishRests};
    if (entry.key === TENTACLE && p.tentacle && p.tentacle.expires > (c.vitals?.elapsed ?? 0))
      return {detail:"Переместить на 30 фт или призвать новое"};
  },
} satisfies AbilityProfile;
