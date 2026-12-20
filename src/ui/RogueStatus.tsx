import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { actCards } from "../rules/acts";
import { actsFor } from "../data/personal";
import { turnOf } from "../rules/turn";
import { useActInfo } from "./AbilityInfo";
import { usePress } from "./common";
import { Art } from "./Art";

export function RogueStatus({c,sheet}: {c:Character;sheet:Sheet}) {
  const info=useActInfo(c,sheet);
  const card=actCards(c,sheet,actsFor(c)).find(k=>k.key==="sneak-attack");
  const show=()=>card && info.showInfo(card);
  const press=usePress(show,show);
  if (!card) return null;
  const used=!!turnOf(c).once?.[card.key];
  const target=Object.keys(turnOf(c).once ?? {}).find(k=>k.startsWith("sneak-target:"))?.slice("sneak-target:".length);
  return <>
    <button className="ghost aa-sneak" {...press}>
      <Art art="feature:sneak-attack/melee" size={28}/>
      <span>Скрытая атака +{card.dice?.text}
        <small>{used ? "Использована" + (target ? " · " + target : "") : "Ещё не применена"}</small>
      </span>
    </button>{info.dialog}
  </>;
}
