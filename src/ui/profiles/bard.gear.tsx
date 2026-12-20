import type { GearProfile } from "../gearProfiles";
import { CREATION } from "../../rules/profiles/bard";
import { profile } from "../../rules/profiles/powers";
import { effectTime } from "../../rules/vitals";
import { Art } from "../Art";
import { Activity } from "./powers";

export default {
  classId:"bard",
  Section({ c }) {
    const item = profile(c).creation;
    const time = (item?.expires ?? 0) - (c.vitals?.elapsed ?? 0);
    if (!item || time<=0) return null;
    return <div className="power-list">
      <h3>Созидательное выступление</h3>
      <div className="power-record">
        <Art art={"feature:"+CREATION+"#0"} size={36}/>
        <span><b>{item.name}</b><small>Немагический предмет · {item.cost} зм · ещё {effectTime(time)}</small></span>
      </div>
      <Activity c={c} keys={[CREATION]}/>
    </div>;
  }
} satisfies GearProfile;
