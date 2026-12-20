import { actCards } from "../../rules/acts";
import { actsFor } from "../../data/personal";
import { warPriestChoice, warPriestReason } from "./warPriest";
import { war, warPriestAttacks } from "../../rules/profiles/cleric";
import { spendResources } from "../../rules/resources";
import type { AttackProfile } from "../attackProfiles";
import { DivineAction, reason } from "./divineAction";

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
    const blocked = warPriestReason({c,sheet});
    return <>{warPriestAttacks(sheet).map(a =>
      <DivineAction key={a.uid} c={c} sheet={sheet} card={card} disabled={blocked}
        {...warPriestChoice(a)}
        onOpen={() => shoot(a,"bonus",false,false,name)}/>)}</>;
  },
  bonusLabel: ({ c, sheet }) => c.turn?.attacks && !reason(c,sheet,"bonus",{ [war]:1 }) ? name : undefined,
  attempt(x,{ sheet, payment }) {
    if (payment.from === "bonus" && payment.label === name) spendResources(x, sheet, { [war]:1 });
  },
} satisfies AttackProfile;
