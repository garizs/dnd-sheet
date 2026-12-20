import { CheckboxField } from "../library/Fields";
import { useState } from "react";
import { parseDice } from "../../rules/dice";
import type { SpellEffect } from "../../rules/vitals";
import { rollDamage } from "../roll";
import { ApplyButton, MechanicCard, MechanicRow, type EffectPart, type FactList, type Price } from "../library/Mechanics";
import { SpellRead } from "../tabs/SpellCard";
import { commit, reason, type Owner } from "./divineAction";

export function LightningAgain({ c, sheet, effect }: Owner & { effect: SpellEffect }) {
  const [read, show] = useState(false);
  const [open, set] = useState(false);
  const [valid, choose] = useState(false);
  const dice = Math.max(effect.slot, 3) + Number(!!effect.storm);
  const dc = sheet.casting.find(k => k.classId === (effect.classId ?? "druid"))?.dc.value ?? 8 + sheet.prof.value + sheet.mods.wis;
  const detail = "ЛОВ против " + dc + " · при успехе половина";
  const blocked = reason(c, sheet, "action");
  const art = "spell:call-lightning";
  const effects: EffectPart[] = [{formula: dice + "к10",type:"lightning"}];
  const price: Price = {kind:"action",text:""};
  const facts: FactList = [{kind:"save",ability:"ЛОВ",dc},"половина"];
  return <>
    <div className="game-group divine-body-controls">
      <MechanicRow kind="spell" placement="status" size={34} title="Ударить снова" detail={facts} effects={effects} price={price} art={art}
        reason={blocked} onTap={() => { choose(false); set(true); }} onInfo={() => show(true)}/>
    </div>
    {open && <MechanicCard kind="spell" mode="apply" open title="Ударить снова" effects={effects} detail={facts} price={price} reason={blocked} art={art} onClose={() => set(false)}
      footer={<ApplyButton aria-label={"Ударить снова · " + dice + "к10"} disabled={!valid || !!blocked} onClick={() => {
        rollDamage("Призыв молнии · повтор", parseDice(dice + "d10"), {
          beforeRoll: () => commit(c, sheet, "Ударить снова", "action", {}),
          onResult: () => set(false), onInfo: () => show(true), art, damageType: "lightning",
          note: detail, verdict: total => "При успехе " + Math.floor(total / 2),
        });
      }}>Ударить снова</ApplyButton>}>
      <p>Выберите видимую точку под тучей. Каждая цель в пределах 5 фт от неё делает спасбросок.</p>
      <CheckboxField labelClassName="vital-check" label="Точка под тучей выбрана" checked={valid} onCheckedChange={choose}/>
    </MechanicCard>}
    {read && <SpellRead c={c} id={effect.id} slot={effect.slot} classId={effect.classId} onClose={() => show(false)}/>}
  </>;
}
