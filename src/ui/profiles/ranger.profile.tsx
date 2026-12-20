import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { BEAST } from "../../rules/companion";
import { add, dice, flat, formatMod } from "../../rules/dice";
import { currentTarget, designate, planar, prey, rangerEvent, slayer, slayerReady, spendRanger, tireless, veil } from "../../rules/profiles/ranger";
import { economyReason, markOnce, spendEconomy, turnMut } from "../../rules/turn";
import { replaceTemp } from "../../rules/vitals";
import { useStore } from "../../state/store";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import type { AfterRollProps } from "../AfterRollAbilities";
import { GameRow } from "../GameRow";
import { Sheet as Modal } from "../common";
import { rollDamage } from "../roll";
import { CompanionDialog } from "./Companion";

const sense="monster-slayer-hunters-sense";
const nemesis="monster-slayer-magic-users-nemesis";

function AfterRoll({c,sheet,onBonus,kind,total}:AfterRollProps){
  const update=useStore(s=>s.update);
  if(kind!=="attack"||!slayerReady(c)) return null;
  return <GameRow title="Убийца врагов" art={"feature:"+slayer}
    detail={`К попаданию · ${total} → ${total+sheet.mods.wis}`} price={formatMod(sheet.mods.wis)}
    onTap={()=>{
      let paid=false;
      update(c.id,x=>{
        if(!slayerReady(x))return;
        markOnce(turnMut(x),slayer);
        rangerEvent(x,"Убийца врагов · к попаданию "+formatMod(sheet.mods.wis));paid=true;
      },"Убийца врагов");
      if(paid)onBonus(sheet.mods.wis,"Убийца врагов");
    }}/>;
}
function Action({c,sheet,card,onClose}:ProfileActionProps) {
  const [name,setName]=useState(currentTarget(c)??"");
  const [distance,set]=useState("");
  const [visible,see]=useState(false);
  const [result,answer]=useState("");
  const [confirm,ask]=useState(false);
  const update=useStore(s=>s.update);
  const key=card.key;
  if(key===BEAST)return <CompanionDialog c={c} sheet={sheet} id={BEAST} onClose={onClose}/>;
  const title=catalogFor(c).features[key]?.name??card.name;
  const art="feature:"+key;
  const pool=sheet.resources.find(k=>k.id===key);
  const empty=pool&&(c.used[key]??0)>=pool.max;
  const reason=empty?"Нет применений.":economyReason(c,card.economy);
  const dc=8+sheet.prof.value+sheet.mods.wis;
  const max=key===planar?30:60;
  const target=[prey,planar,sense,nemesis].includes(key);
  const blocked=reason||(target&&(!name.trim()||!visible||!distance||+distance<0||+distance>max)?`Нужна видимая цель в пределах ${max} фт.`:null);
  function act(){
    if(blocked)return;
    if(key===tireless){
      onClose();
      rollDamage(title,add(dice(1,8),flat(sheet.mods.wis)),{art,verdict:v=>`Временные хиты · ${Math.max(1,v)}`,onResult:v=>{
        update(c.id,x=>{if(spendRanger(x,sheet,key)&&(!x.hp.temp||confirm))replaceTemp(x,Math.max(1,v.total));},title);
      }});
      return;
    }
    update(c.id,x=>{
      if(key===veil) spendRanger(x,sheet,key);
      if(key===planar||key===prey) designate(x,key===prey?"prey":"planar",name,+distance,visible);
      if((key===sense||key===nemesis)&&pool&&(x.used[key]??0)<pool.max&&!economyReason(x,card.economy)){
        spendEconomy(turnMut(x),card.economy,title);
        x.used[key]=(x.used[key]??0)+1;
        rangerEvent(x,title+" · "+name+" · "+result);
      }
    },title+(target?" · "+name:""));
    onClose();
  }
  return <Modal open title={title} art={art} onClose={onClose} subtitle={pool?(pool.max-pool.used)+"/"+pool.max:undefined}
    footer={<button className="primary" disabled={!!blocked} onClick={act}>{target?"Подтвердить цель":"Применить"}</button>}>
    <div className="aa-form">
      {target&&<>
        <label>Цель<input value={name} maxLength={90} onChange={e=>setName(e.target.value)}/></label>
        <label>Расстояние, фт<input value={distance} inputMode="numeric" type="number" min={0} onChange={e=>set(e.target.value)}/></label>
        <label><input type="checkbox" checked={visible} onChange={e=>see(e.target.checked)}/>Вижу цель</label>
        {key===nemesis&&<label>Заклинание или телепортация · МДР против {dc}<select value={result} onChange={e=>answer(e.target.value)}>
          <option value="">Исход пока неизвестен</option><option>Провал · прервано</option><option>Успех · не прервано</option>
        </select></label>}
        {key===sense&&<label>Иммунитеты, сопротивления и уязвимости<input value={result} maxLength={135} onChange={e=>answer(e.target.value)}/></label>}
      </>}
      {key===tireless&&<>
        <p>Временные хиты · 1к8 {formatMod(sheet.mods.wis)}, минимум 1</p>
        {!!c.hp.temp&&<label><input type="checkbox" checked={confirm} onChange={e=>ask(e.target.checked)}/>Заменить нынешние {c.hp.temp} временных хитов</label>}
      </>}
      {key===veil&&<p>Невидимость до начала вашего следующего хода.</p>}
      {key===planar&&<p>Следующее попадание в этот ход нанесёт весь урон силовым полем.</p>}
      {key===prey&&<p>Первое попадание в каждый ход · +1к6 до отдыха или смены добычи.</p>}
      {blocked&&<p>{blocked}</p>}
    </div>
  </Modal>;
}

export default {
  classId:"ranger",Action,AfterRoll,
  handles:k=>[planar,prey,tireless,veil,sense,nemesis,BEAST].includes(k.key),
  reason:(k,c,sheet)=>k.key===BEAST?null:
    sheet.resources.some(r=>r.id===k.key&&r.used>=r.max)?"Нет применений.":economyReason(c,k.economy),
} satisfies AbilityProfile;
