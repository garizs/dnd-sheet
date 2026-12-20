import { CheckboxField, NumericField, SelectField, TextAreaField, TextField } from "../library/Fields";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { BEAST } from "../../rules/companion";
import { add, dice, flat, formatDice, formatMod } from "../../rules/dice";
import { currentTarget, designate, planar, prey, rangerEvent, rangerLevel, slayer, slayerReady, spendRanger, tireless, veil } from "../../rules/profiles/ranger";
import { acceptFlurry, flurry, offerFlurry, quickOrder, startSeries, volley, whirlwind } from "../../rules/profiles/ranger";
import { ammoFor } from "../../rules/itemGear";
import { economyReason, markOnce, spendEconomy, turnMut } from "../../rules/turn";
import { replaceTemp } from "../../rules/vitals";
import { useStore } from "../../state/store";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import type { AfterRollProps } from "../AfterRollAbilities";
import { ApplyButton, MechanicCard, MechanicRow, SaveDC, weaponEffects, type EffectPart, type Price } from "../library/Mechanics";
import { abilityPrice } from "../abilityModel";
import { rollDamage } from "../roll";
import { CompanionDialog } from "./Companion";
import { EquipmentMeasure } from "./EquipmentMeasure";

const sense="monster-slayer-hunters-sense";
const nemesis="monster-slayer-magic-users-nemesis";

function AfterRoll({c,sheet,onBonus,kind,total}:AfterRollProps){
  const update=useStore(s=>s.update);
  if(kind!=="attack"||!slayerReady(c)) return null;
  return <MechanicRow kind="ability" title="Убийца врагов" art={"feature:"+slayer}
    detail={`К попаданию · ${total} → ${total+sheet.mods.wis}`} effects={[{kind:"other",formula:formatMod(sheet.mods.wis)}]}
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
  const weapon=weapons.find(a=>a.uid===uid);
  return <MechanicCard kind="ability" mode={reason?"blocked":"choose"} open onClose={onClose} title={title} art={"feature:"+kind}
    price={{kind:"action",text:"Действие"}} reason={reason}
    effects={weapon && weaponEffects(weapon)} detail={weapon && {kind:"attack",bonus:weapon.toHit.value}}
    footer={<ApplyButton intent="primary" disabled={!!reason} onClick={()=>{
      update(c.id,x=>{startSeries(x,sheet,kind,uid,targets);},title);onClose();
    }}>Выбрать цели · {targets.length}</ApplyButton>}>
    <div className="aa-form">
      <label>Оружие<SelectField value={uid} onValueChange={select}>
        {weapons.map(a=><option key={a.uid} value={a.uid}>{a.name}</option>)}
      </SelectField></label>
      <label>Имена целей через запятую<TextAreaField value={names} onValueChange={write}/></label>
      <EquipmentMeasure type="circle" title={ranged?"Радиус 10 фт":"Радиус 5 фт"}>
        {ranged?"От выбранной точки":"Вокруг вас"}
      </EquipmentMeasure>
      <label><CheckboxField checked={visible} onCheckedChange={see}/>
        {ranged?"Вижу точку в пределах дистанции оружия. Все цели в 10 фт от неё.":"Все цели в пределах 5 фт от меня."}</label>
      <p>По одному броску выбранным оружием на каждую цель. Первый бросок займёт действие.</p>
    </div>
  </MechanicCard>;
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
  if(key===flurry)return <MechanicCard kind="ability" mode={offerFlurry(c)?"apply":"blocked"} open onClose={onClose} title={card.name} art={"feature:"+key}>
    <p>После промаха оружием в свой ход можно провести ещё одну атаку в рамках того же действия.</p>
    <ApplyButton intent="primary" disabled={!offerFlurry(c)} onClick={()=>{
      update(c.id,x=>{acceptFlurry(x);},"Охотничья ярость");onClose();
    }}>Добавить атаку</ApplyButton>
  </MechanicCard>;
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
      rollDamage(title,add(dice(1,8),flat(sheet.mods.wis)),{art,effectKind:"temp",verdict:v=>`Временные хиты · ${Math.max(1,v)}`,onResult:v=>{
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
  const effects:EffectPart[]|undefined=key===tireless
    ? [{kind:"temp",formula:formatDice(add(dice(1,8),flat(sheet.mods.wis))),note:"Минимум 1"}]
    : key===prey ? [{kind:"other",formula:"1к6",conditional:true,note:"Первое попадание в каждый ход"}]
    : key===planar ? [{type:"force",formula:rangerLevel(c)>=11?"2к8":"1к8",conditional:true,note:"Следующее попадание в этот ход"}]
    : undefined;
  const cost=abilityPrice(card,c,sheet);
  const economy:Price=card.economy==="action"?{kind:"action",text:"Действие"}:card.economy==="reaction"?
    {kind:"reaction",text:"Реакция"}:{kind:"bonus",text:"Бонусное действие"};
  return <MechanicCard kind="ability" mode={blocked?"blocked":"apply"} open title={title} art={art} onClose={onClose}
    price={cost ? {kind:"all",prices:[economy,cost]} : economy} effects={effects} reason={blocked}
    detail={[pool&&{kind:"price",price:{kind:"stock",compact:true,id:pool.id,c,sheet,left:pool.max-pool.used,max:pool.max}},
      target&&{kind:"range",text:max+" фт"},key===veil&&{kind:"duration",text:"До начала вашего следующего хода"}]}
    footer={<ApplyButton intent="primary" disabled={!!blocked} onClick={act}>{target?"Подтвердить цель":"Применить"}</ApplyButton>}>
    <div className="aa-form">
      {target&&<>
        <label>Цель<TextField value={name} maxLength={90} onValueChange={setName}/></label>
        <label>Расстояние, фт<NumericField value={distance} inputMode="numeric" type="number" min={0} onValueChange={set}/></label>
        <label><CheckboxField checked={visible} onCheckedChange={see}/>Вижу цель</label>
        {key===nemesis&&<label>Заклинание или телепортация · <SaveDC ability="МДР" dc={dc}/><SelectField aria-label={"Заклинание или телепортация · МДР против "+dc} value={result} onValueChange={answer}>
          <option value="">Исход пока неизвестен</option><option>Провал · прервано</option><option>Успех · не прервано</option>
        </SelectField></label>}
        {key===sense&&<label>Иммунитеты, сопротивления и уязвимости<TextField value={result} maxLength={135} onValueChange={answer}/></label>}
      </>}
      {key===tireless&&<>
        {!!c.hp.temp&&<label><CheckboxField checked={confirm} onCheckedChange={ask}/>Заменить нынешние {c.hp.temp} временных хитов</label>}
      </>}
      {key===veil&&<p>Становитесь невидимым.</p>}
      {key===planar&&<p>Следующее попадание в этот ход нанесёт весь урон силовым полем.</p>}
      {key===prey&&<p>Действует до отдыха или смены добычи.</p>}
    </div>
  </MechanicCard>;
}

export default {
  classId:"ranger",Action,AfterRoll,
  handles:k=>[planar,prey,tireless,veil,sense,nemesis,BEAST,quickOrder,flurry,volley,whirlwind].includes(k.key),
  row:r=>[flurry,quickOrder].includes(r.cards[0].key)?{hideInCombat:true}:undefined,
  reason:(k,c,sheet)=>[BEAST,quickOrder,flurry].includes(k.key)?null:
    sheet.resources.some(r=>r.id===k.key&&r.used>=r.max)?"Нет применений.":economyReason(c,k.economy),
} satisfies AbilityProfile;
