import type { GearProfile } from "../gearProfiles";
import { collegeOfCreationPerformanceOfCreation } from "@garizs/dnd-core/skills/heroes/bard";
const CREATION = collegeOfCreationPerformanceOfCreation.id;
import { profile } from "../../rules/profiles/powers";
import { effectTime } from "../../rules/vitals";
import { MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { Activity } from "./powers";

export default {
  classId:"bard",
  Section({ c }) {
    const item = profile(c).creation;
    const time = (item?.expires ?? 0) - (c.vitals?.elapsed ?? 0);
    if (!item || time<=0) return null;
    return <div className="power-list">
      <h3>Созидательное выступление</h3>
      <MechanicRow kind="item" art={"feature:"+CREATION+"#0"} title={item.name}
        detail={["Немагический предмет",{kind:"duration",text:"Ещё "+effectTime(time)}]}
        price={{kind:"money",text:item.cost+" зм"}}/>
      <Activity c={c} keys={[CREATION]}/>
    </div>;
  }
} satisfies GearProfile;
