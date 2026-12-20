import type { AbilityProfile } from "../abilityProfiles";
import { CURSE, DEFY, ENTROPIC, LIMITED, PRESENCE, TENTACLE, pactSpells } from "../../rules/profiles/warlock";
import { FeatureSpellCard } from "../tabs/SpellCard";
import { Sheet as Modal } from "../common";
import { Art } from "../Art";
import { ResourcePrice } from "../Resources";
import { catalogFor } from "../../data/personal";
import { profile } from "../../rules/profiles/powers";
import { economyReason } from "../../rules/turn";
import { WarlockActivation, WarlockSection } from "./warlock";
import { BLADE } from "../../rules/profiles/warlockPact";
import { CreateBlade } from "./warlockPact";
const levelName=["","I","II","III","IV","V"];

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
        name={card.name.replace(/^Таинственное воззвание: /,"")+" · Договор "+levelName[sheet.pact.level]+
          " · "+(sheet.pact.count-c.pactUsed)+"/"+sheet.pact.count}
        slot={sheet.pact.level} resource={card.cost.res} pact/>;
    if (spell) return <Modal open title={card.name} onClose={onClose}>
      <span>Нет ячейки договора или применения воззвания.</span>
    </Modal>;
    return <WarlockActivation {...props}/>;
  },
  price(card,c,sheet) {
    if (pactSpells[card.key] && sheet.pact && card.cost && "res" in card.cost)
      return <span className="aa-price"><ResourcePrice id={card.cost.res} c={c} sheet={sheet}/>
        + <Art art="resource:pact-magic" size={18}/> {levelName[sheet.pact.level]}</span>;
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
      const uses=cost && "res" in cost ? cost.left : 0;
      const pact=sheet.pact;
      const source=pact ? "Договор " + levelName[pact.level] + " " +
        Math.max(0,pact.count-c.pactUsed) + "/" + pact.count : "Нет ячейки договора";
      return {
        title:entry.title.replace(/^Таинственное воззвание: /,""),
        detail:[catalogFor(c).spells[pactSpells[entry.key]].name,"Воззвание "+uses+"/1",source].join(" · "),
      };
    }
    if (entry.key === "eldritch-master") return {when:"action",sourceOnly:false,
      detail:"Обращение к покровителю · 1 минута"};
    if (entry.key === LIMITED && p.wishRests) return {detail:"До возврата · продолжительных отдыхов " + p.wishRests};
    if (entry.key === TENTACLE && p.tentacle && p.tentacle.expires > (c.vitals?.elapsed ?? 0))
      return {detail:"Переместить на 30 фт или призвать новое"};
  },
} satisfies AbilityProfile;
