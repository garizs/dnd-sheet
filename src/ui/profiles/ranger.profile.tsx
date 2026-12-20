import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { BEAST } from "../../rules/companion";
import { add, dice, flat, formatMod } from "../../rules/dice";
import { currentTarget, designate, planar, prey, rangerEvent, slayer, slayerReady, spendRanger, tireless, veil } from "../../rules/profiles/ranger";
import { acceptFlurry, flurry, offerFlurry, quickOrder, startSeries, volley, whirlwind } from "../../rules/profiles/ranger";
import { ammoFor } from "../../rules/itemGear";
import { economyReason, markOnce, spendEconomy, turnMut } from "../../rules/turn";
import { replaceTemp } from "../../rules/vitals";
import { useStore } from "../../state/store";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import type { AfterRollProps } from "../AfterRollAbilities";
import { GameRow } from "../GameRow";
import { Sheet as Modal } from "../common";
import { rollDamage } from "../roll";
import { CompanionDialog } from "./Companion";
import { EquipmentMeasure } from "./EquipmentMeasure";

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
function Multiattack({c,sheet,card,onClose}:ProfileActionProps) {
  const ranged=card.key===volley;
  const weapons=sheet.attacks.filter(a=>a.melee!==ranged);
  const [uid,select]=useState(weapons[0]?.uid??"");
  const [names,write]=useState("");
  const [visible,see]=useState(false);
  const update=useStore(s=>s.update);
  const targets=names.split(/[,\n]/).map(n=>n.trim()).filter(Boolean);
  const kind=ranged?volley:whirlwind;
  const title=ranged?"Залп":"Вихревая атака";
  const ammo=ammoFor(c,uid);
  const shortage=ammo&&!ammo.options.some(i=>i.uid==="repeating:"+uid)&&ammo.options.reduce((sum,i)=>sum+i.qty,0)<targets.length;
  const reason=!uid?"Наденьте подходящее оружие.":!visible?"Подтвердите расположение целей.":
    !targets.length?"Укажите цели.":shortage?"Не хватает боеприпасов на каждую цель.":startSeries(structuredClone(c),sheet,kind,uid,targets);
  return <Modal open onClose={onClose} title={title} art={"feature:"+kind}
    footer={<button disabled={!!reason} className="primary" onClick={()=>{
      update(c.id,x=>{startSeries(x,sheet,kind,uid,targets);},title);onClose();
    }}>Выбрать цели · {targets.length}</button>}>
    <div className="aa-form">
      <label>Оружие<select value={uid} onChange={e=>select(e.target.value)}>
        {weapons.map(a=><option key={a.uid} value={a.uid}>{a.name}</option>)}
      </select></label>
      <label>Имена целей через запятую<textarea value={names} onChange={e=>write(e.target.value)}/></label>
      <EquipmentMeasure type="circle" title={ranged?"Радиус 10 фт":"Радиус 5 фт"}>
        {ranged?"От выбранной точки":"Вокруг вас"}
      </EquipmentMeasure>
      <label><input type="checkbox" checked={visible} onChange={e=>see(e.target.checked)}/>
        {ranged?"Вижу точку в пределах дистанции оружия. Все цели в 10 фт от неё.":"Все цели в пределах 5 фт от меня."}</label>
      <p>По одному броску выбранным оружием на каждую цель. Первый бросок займёт действие.</p>
      {reason&&<p>{reason}</p>}
    </div>
  </Modal>;
}

function Action({c,sheet,card,onClose}:ProfileActionProps) {
  const [name,setName]=useState(currentTarget(c)??"");
  const [distance,set]=useState("");
  const [visible,see]=useState(false);
  const [result,answer]=useState("");
  const [confirm,ask]=useState(false);
  const update=useStore(s=>s.update);
  const key=card.key;
  if(key===BEAST||key===quickOrder)return <CompanionDialog c={c} sheet={sheet} id={BEAST} accelerated={key===quickOrder} onClose={onClose}/>;
  if(key===volley||key===whirlwind)return <Multiattack c={c} sheet={sheet} card={card} onClose={onClose} onInfo={()=>{}}/>;
  if(key===flurry)return <Modal open onClose={onClose} title={card.name} art={"feature:"+key}>
    <p>После промаха оружием в свой ход можно провести ещё одну атаку в рамках того же действия.</p>
    <button className="primary" disabled={!offerFlurry(c)} onClick={()=>{
      update(c.id,x=>{acceptFlurry(x);},"Охотничья ярость");onClose();
    }}>Добавить атаку</button>
  </Modal>;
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
  handles:k=>[planar,prey,tireless,veil,sense,nemesis,BEAST,quickOrder,flurry,volley,whirlwind].includes(k.key),
  row:r=>[flurry,quickOrder].includes(r.cards[0].key)?{hideInCombat:true}:undefined,
  reason:(k,c,sheet)=>[BEAST,quickOrder,flurry].includes(k.key)?null:
    sheet.resources.some(r=>r.id===k.key&&r.used>=r.max)?"Нет применений.":economyReason(c,k.economy),
} satisfies AbilityProfile;
