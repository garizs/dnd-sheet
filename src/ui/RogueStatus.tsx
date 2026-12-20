import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { actCards } from "../rules/acts";
import { actsFor } from "../data/personal";
import { turnOf } from "../rules/turn";
import { useActInfo } from "./AbilityInfo";
import { MechanicRow } from "./library/Mechanics";
import { actEffects } from "../rules/abilityList";

export function RogueStatus({c,sheet}: {c:Character;sheet:Sheet}) {
  const info=useActInfo(c,sheet);
  const card=actCards(c,sheet,actsFor(c)).find(k=>k.key==="sneak-attack");
  const show=()=>card && info.showInfo(card);
  if (!card) return null;
  const used=!!turnOf(c).once?.[card.key];
  const target=Object.keys(turnOf(c).once ?? {}).find(k=>k.startsWith("sneak-target:"))?.slice("sneak-target:".length);
  return <>
    <MechanicRow kind="ability" placement="status" className="aa-sneak" title={card.name} art="feature:sneak-attack/melee"
      effects={actEffects(card)} size={28} onTap={show} onInfo={show} hideInfo
      detail={used ? "Использована" + (target ? " · " + target : "") : "Ещё не применена"}/>{info.dialog}
  </>;
}
