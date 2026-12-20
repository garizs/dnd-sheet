import { CheckboxField } from "../library/Fields";
import { barbarian, warrior } from "../../rules/profiles/warrior";
import type { GearProfile } from "../gearProfiles";
import { change } from "./WarriorControls";

export default {
  classId: "barbarian",
  Item({ c, sheet, item }) {
    if (barbarian(c)?.subclassId !== "battlerager") return null;
    const armor = sheet.items.find(i => i.item.uid === item.uid)?.base?.armor;
    if (!armor || armor.cat === "shield") return null;
    return <div className="aa-form">
      <CheckboxField labelClassName="row" label="Шипованный доспех · подтверждено с мастером" checked={c.profiles?.warrior?.spiked === item.uid} onCheckedChange={v => change(c, "Шипованный доспех", x => {
          if (v) warrior(x).spiked = item.uid;
          else delete warrior(x).spiked;
        })}/>
      <small>Для атаки Бронёй бушующего в бою этот доспех должен быть надет.</small>
    </div>;
  },
} satisfies GearProfile;
