import { actCards } from "../../rules/acts";
import { actsFor } from "../../data/personal";
import { war } from "../../rules/profiles/cleric";
import { spendResources } from "../../rules/resources";
import { weaponEffects } from "../library/Mechanics";
import type { AttackProfile } from "../attackProfiles";
import { AbilityRow, reason } from "./divineAction";

const name = "Боевой священник";
export default {
  classId: "cleric",
  allow(card, { c }) {
    // Divine Strike is restricted to the cleric's own turn. Blessed Strikes may
    // trigger on somebody else's turn, with the same once-until-start counter.
    if (card.key === "divine-strike" || card.key.endsWith("-divine-strike")) return !c.turn?.outsideTurn;
    return true;
  },
  After({ c, sheet, shoot }) {
    const card = actCards(c,sheet,actsFor(c)).find(k => k.key === war);
    if (!card || c.vitals?.form) return null;
    const blocked = reason(c, sheet, "bonus", { [war]:1 }) || (!c.turn?.attacks ? "После действия Атака" : null)
      || (c.pendingAttack ? "Завершите атаку" : null);
    const weapons = sheet.attacks.filter(a => a.uid !== "unarmed");
    return <>{(weapons.length ? weapons : sheet.attacks).map(a =>
      <AbilityRow key={a.uid} c={c} sheet={sheet} card={card} disabled={blocked}
        detail={[a.name,{kind:"attack",bonus:a.toHit.value}]} effects={weaponEffects(a)}
        onOpen={() => shoot(a,"bonus",false,false,name)}/>)}</>;
  },
  bonusLabel: ({ c, sheet }) => c.turn?.attacks && !reason(c,sheet,"bonus",{ [war]:1 }) ? name : undefined,
  attempt(x,{ sheet, payment }) {
    if (payment.from === "bonus" && payment.label === name) spendResources(x, sheet, { [war]:1 });
  },
} satisfies AttackProfile;
