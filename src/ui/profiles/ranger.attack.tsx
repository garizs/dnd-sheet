import { SystemMessage } from "../library/Notice";
import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useEffect, useState } from "react";
import { actsFor, catalogFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import type { Character } from "../../rules/character";
import { BEAST, endCommander, resetCommander } from "../../rules/companion";
import { derive, type Sheet } from "../../rules/derive";
import { add, dice, flat, formatMod } from "../../rules/dice";
import { chooseTarget, colossus, currentFoe, currentTarget, dreadful, foeDie, markFoe, markId, marks, planar,
  acceptFlurry, distant, flurry, missRangerAttack, nextSeriesTarget, offerFlurry, rangerAttackReason, recordRangerAttack, thirdTarget, volley,
  preferred, prey, rangerEvent, rangerHas, rangerLevel, rangerState, rangerSub, removeVeil, sameTarget, slayer,
  slayerReady, swarm } from "../../rules/profiles/ranger";
import { moveMark } from "../../rules/spellAction";
import { economyReason, markOnce, turnMut } from "../../rules/turn";
import { getSpellEffect } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { RiderField, type AttackProfile, type AttackRider, type HitContext } from "../attackProfiles";
import { ApplyButton, EffectsPreview, Facts, MechanicCard, MechanicPrice, MechanicRow, SaveDC, weaponEffects } from "../library/Mechanics";
import { hitEffects } from "../tabs/attackDamage";
import { SpellRead } from "../tabs/SpellCard";
import { CompanionRow } from "./Companion";
import "./ranger.css";

const readMark=new EventTarget();
const title="Метка охотника";
const first="gloom-stalker-dread-ambusher";
const tce="Предпочтительный противник";
const active=(c:Character,key:string)=>!!c.turn?.once?.[key];
const inHeader=(c:Character)=>rangerSub(c)==="hunter"&&!!marks(c)&&!c.profiles?.ranger?.wounded;

function Header({c}:{c:Character}) {
  if(!inHeader(c))return null;
  return <Button type="button" variant="ghost" className="ranger-target" aria-haspopup="dialog"
    onClick={()=>readMark.dispatchEvent(new Event("target"))}>Цель · {currentTarget(c)}</Button>;
}

function Before({c,sheet}:{c:Character;sheet:Sheet}) {
  const [open,set]=useState(false);
  const [reading,read]=useState(false);
  const [name,setName]=useState("");
  const [wound,setWound]=useState(false);
  const [enemy,setEnemy]=useState(false);
  const [move,to]=useState("");
  const [error,msg]=useState("");
  const update=useStore(s=>s.update);
  const r=c.profiles?.ranger;
  const target=currentTarget(c);
  const marked=marks(c);
  const foe=currentFoe(c);
  const hunter=rangerHas(sheet,colossus);
  const series=r?.series;
  const done=c.turn?.attacks??0;
  const extra=thirdTarget(c)&&done===sheet.attacksPerAction-1;
  const favored=rangerHas(sheet,preferred);
  const label=marked?title+" · "+marked:foe?tce+" · "+foe:r?.prey?"Добыча убийцы · "+r.prey:
    r?.planar?"Планарный воин · "+r.planar:r?.first?"Первый ход · +10 фт, ещё одна атака":"Условия попадания";
  const art=marked?"spell:"+markId:"feature:"+(foe?preferred:r?.prey?prey:r?.planar?planar:r?.first?first:hunter?colossus:favored?preferred:"favored-enemy-1-type");
  function edit(){
    setName(target??"");
    setWound(!!r?.wounded);
    setEnemy(!!r?.favored);
    msg("");to("");set(true);
  }
  useEffect(()=>{
    const show=()=>read(true);
    readMark.addEventListener("rule",show);
    return ()=>readMark.removeEventListener("rule",show);
  },[]);
  useEffect(()=>{
    if(!inHeader(c))return;
    readMark.addEventListener("target",edit);
    return ()=>readMark.removeEventListener("target",edit);
  });
  const why=economyReason(c,"bonus");
  const canConfirm=r?.transfer!=="wait"&&r?.transfer!=="ready";
  return <>
    {!inHeader(c)&&<MechanicRow kind="choice" title={target?"Цель · "+target:"Выбрать цель"} art={art} detail={label+(r?.wounded?" · ранена":"")}
      onTap={edit} onInfo={marked?()=>read(true):edit}/>}
    {series&&<div className="aa-form ranger-series">
      <p>{series.kind===volley?"Залп":"Вихревая атака"} · <MechanicPrice value={{kind:"stock",left:done,max:series.targets.length}}/>
        {done<series.targets.length?" · "+series.targets[done]:" · завершено"}</p>
      {!done&&<ApplyButton intent="secondary" onClick={()=>update(c.id,x=>{delete rangerState(x).series;},"Отмена Мультиатаки")}>Отменить Мультиатаку</ApplyButton>}
    </div>}
    {rangerHas(sheet,distant)&&!c.turn?.outsideTurn&&done<sheet.attacksPerAction&&
      <p>{extra?"Далёкий удар · третья цель, кроме "+r?.struck?.join(" и ")+". ":""}
        Перед атакой можно телепортироваться на 10 фт в видимое свободное место.</p>}
    {offerFlurry(c)&&<MechanicRow kind="ability" title="Охотничья ярость" art={"feature:"+flurry} detail="После промаха · добавить атаку к этому действию"
      onTap={()=>update(c.id,x=>{acceptFlurry(x);},"Охотничья ярость")}/>}
    {r?.moved&&<p>{r.moved}</p>}
    {open&&<MechanicCard kind="choice" mode="choose" open title="Цель атаки" art={art} onClose={()=>set(false)} footer={<ApplyButton onClick={()=>{
      update(c.id,x=>{
        chooseTarget(x,name);
        const state=rangerState(x);
        state.wounded=wound;state.favored=enemy;
      },"Цель атаки");
      set(false);
    }}>Выбрать цель</ApplyButton>}>
      <div className="aa-form">
        <label>Имя цели<TextField maxLength={90} value={name} readOnly={!!series&&done<series.targets.length} placeholder="Можно подтвердить при попадании"
          onChange={e=>{setName(e.target.value);setWound(false);setEnemy(false);}}/></label>
        {hunter&&<label><CheckboxField checked={wound} onCheckedChange={setWound}/>У цели неполные хиты</label>}
        {rangerLevel(c)>=20&&!favored&&<label><CheckboxField checked={enemy} onCheckedChange={setEnemy}/>Избранный враг</label>}
        {marked&&<>
          <Facts items={[title,{kind:"target",text:marked},{kind:"duration",text:Math.ceil((getSpellEffect(c,markId)?.remaining??0)/60)+" мин"}]}/>
          {canConfirm?<ApplyButton intent="secondary" onClick={()=>update(c.id,x=>{rangerState(x).transfer="wait";rangerEvent(x,marked+" · 0 хитов");},"Цель повержена")}>
            Подтвердить 0 хитов у цели метки</ApplyButton>:r?.transfer==="wait"?
            <p>Перенос доступен со следующего своего хода.</p>:<>
            <label>Новая цель метки<TextField value={move} maxLength={90} onValueChange={to}/></label>
            <ApplyButton intent="secondary" price={{kind:"bonus",text:"Бонусное действие"}} aria-label="Перенести · бонусное действие" disabled={!!why||!move.trim()||sameTarget(move,marked)} onClick={()=>{
              let reason:string|null=null;
              update(c.id,x=>{
                reason=moveMark(x,markId,move,true);
                if(!reason) {chooseTarget(x,move);rangerEvent(x,"Метка перенесена · "+move);}
              },"Перенос метки");
              if(reason) msg(reason);else set(false);
            }}>Перенести</ApplyButton>
            {(why||error)&&<SystemMessage as="p" role="alert">{why||error}</SystemMessage>}
          </>}
        </>}
        {foe&&<Facts items={[tce,{kind:"target",text:foe},{kind:"duration",text:getSpellEffect(c,"feature:"+preferred)?.remaining+" сек."}]}/>}
        {r?.prey&&<Facts items={["Добыча убийцы",{kind:"target",text:r.prey},{kind:"duration",text:"До отдыха"}]}/>}
        {r?.planar&&<Facts items={["Планарный воин",{kind:"target",text:r.planar},{kind:"duration",text:"До конца хода"}]}/>}
        {(r?.events?.length??0)>0&&<Disclosure><DisclosureSummary>История целей</DisclosureSummary>{r?.events?.map((e,n)=><p key={n}>{e}</p>)}</Disclosure>}
      </div>
    </MechanicCard>}
    {reading&&<SpellRead c={c} id={markId} classId="ranger" onClose={()=>read(false)}/>}
    {rangerSub(c)==="beast-master"&&<CompanionRow c={c} sheet={sheet} id={BEAST}/>}
  </>;
}

function riders(ctx:HitContext):AttackRider[] {
  const {c,sheet,a,showInfo}=ctx;
  const r=c.profiles?.ranger;
  const target=currentTarget(c);
  const weapon=a.uid!=="sun-soul-radiant-sun-bolt";
  const cards=actCards(c,sheet,actsFor(c));
  const make=(id:string,label:string,sub:string,apply:AttackRider["apply"],reason?:string):AttackRider=>{
    const card=cards.find(k=>k.key===id);
    return {id,label,sub,apply,art:"feature:"+id,disabled:!!reason,reason,onInfo:card&&showInfo?()=>showInfo(card):undefined};
  };
  const list:AttackRider[]=[];
  const own=!c.turn?.outsideTurn;
  const marked=marks(c);
  if(weapon&&marked) {
    const enabled=sameTarget(marked,target);
    list.push({id:markId,label:title,detail:{kind:"target",text:marked},...hitEffects(dice(1,6),a.damageType),disabled:!enabled,reason:enabled?undefined:"Отмеченная цель · "+marked,
      art:"spell:"+markId,onInfo:()=>readMark.dispatchEvent(new Event("rule")),
      apply:(x,d,picked)=>{
        if(picked.includes(preferred)) return "Выберите одну из двух отметок.";
        if(!sameTarget(marks(x),currentTarget(x))) return "Укажите отмеченную цель.";
        d.extra.push({label:title,expr:dice(1,6),type:d.type});
      },
    });
  }
  const foe=currentFoe(c);
  if(rangerHas(sheet,preferred)&&!sameTarget(foe,target)) {
    const {inputs}=ctx;
    const effect=c.concentration?getSpellEffect(c,c.concentration):undefined;
    const existing=c.concentration?effect?.featureName??catalogFor(c).spells[c.concentration]?.name??"Концентрация":"";
    const n=sheet.prof.value-(c.used[preferred]??0);
    const sub=own?target??"Выберите цель":"Отметить до минуты · дополнительный урон в свой ход";
    const addFoe=make(preferred,tce,"",x=>{
      if(x.concentration && x.concentration!==inputs.replaceConcentration) return "Подтвердите замену концентрации.";
      const issue=markFoe(x,sheet,inputs.foe??target??"");
      if(issue) return issue;
    },n<1?"Нет применений до долгого отдыха.":undefined);
    const more=own&&!active(c,preferred)?hitEffects(dice(1,foeDie(c)),a.damageType):undefined;
    Object.assign(addFoe,more);
    addFoe.price={kind:"resource",id:preferred,c,sheet};
    addFoe.detail=[sub,{kind:"price",price:{kind:"stock",compact:true,id:preferred,c,sheet,left:n,max:sheet.prof.value}}];
    addFoe.control=<RiderField>{()=><div className="aa-form">
      <label>Цель отметки<TextField defaultValue={inputs.foe??target??""} maxLength={90} onChange={e=>{inputs.foe=e.target.value;}}/></label>
      {existing&&<label><CheckboxField defaultChecked={inputs.replaceConcentration===c.concentration}
        onChange={e=>{inputs.replaceConcentration=e.target.checked?c.concentration??undefined:undefined;}}/>
        Завершить «{existing}» · {effect?.targetName} · {effect?.remaining??0} сек.</label>}
      <EffectsPreview caption="Урон" parts={[...weaponEffects(a),...(more?.effects ?? [])]}/>
    </div>}</RiderField>;
    list.push(addFoe);
  }
  if(weapon&&rangerHas(sheet,colossus)) {
    list.push({...hitEffects(dice(1,8),a.damageType), ...make(colossus,"Убийца колоссов","По раненой цели",(x,d)=>{
      if(!x.profiles?.ranger?.wounded||active(x,colossus)) return "Нужна раненая цель и свободное применение.";
      markOnce(turnMut(x),colossus);
      d.extra.push({label:"Убийца колоссов",expr:dice(1,8),type:d.type});
    },!r?.wounded?"Укажите неполные хиты у цели атаки.":active(c,colossus)?"Уже в этот ход.":undefined)});
  }
  if(weapon&&rangerHas(sheet,dreadful)) {
    const name=target??"";
    const die=rangerLevel(c)>=11?6:4;
    const fey=make(dreadful,"Ужасающие удары","",(x,d)=>{
      if(!name.trim()&&!ctx.inputs.firstFey) return "Подтвердите первую атаку по этой цели.";
      if(rangerState(x).fey?.some(s=>sameTarget(s,name))) return "Уже применено к этой цели.";
      if(name.trim()) (rangerState(x).fey??=[]).push(name.trim());
      rangerEvent(x,"Ужасающие удары · "+(name.trim()||"цель подтверждена вручную"));
      d.extra.push({label:"Ужасающие удары",expr:dice(1,die),type:"psychic"});
    },r?.fey?.some(k=>sameTarget(k,target))?"Уже применено к этой цели.":undefined);
    fey.control=target?<p>{target} · первое применение в этот ход</p>:<RiderField>{()=><label><CheckboxField
      defaultChecked={ctx.inputs.firstFey} onChange={e=>{ctx.inputs.firstFey=e.target.checked;}}/>Первое применение к этой цели в этот ход</label>}</RiderField>;
    list.push({...fey,...hitEffects(dice(1,die),"psychic")});
  }
  if(rangerHas(sheet,swarm)&&own){
    const dc=8+sheet.prof.value+sheet.mods.wis;
    const die=rangerLevel(c)>=11?8:6;
    for(const [idx,label] of ["Урон роя","Сдвинуть цель","Сдвинуть себя"].entries()){
      const save="Цель · СИЛ против "+dc;
      const sub=idx===2?"До 5 фт по горизонтали":"";
      const option=make(swarm,label,sub,(x,d)=>{
        if(active(x,swarm))return "Рой уже действовал в этот ход.";
        const result=ctx.inputs.swarmSave;
        if(idx===1&&!result)return "Укажите исход спасброска цели.";
        markOnce(turnMut(x),swarm);
        if(idx===0) d.extra.push({label:"Собранный рой",expr:dice(1,die),type:"piercing"});
        else {
          const text=idx===1?save+(result==="failed"?" · провал · до 15 фт по горизонтали":" · успех · 0 фт"):"Перемещение героя · до 5 фт";
          rangerState(x).moved=text;
          d.note=text;
          rangerEvent(x,text);
        }
      },active(c,swarm)?"Рой уже действовал в этот ход.":undefined);
      option.id=swarm+":"+idx;option.choice="Собранный рой";option.fullRow=true;
      if(idx===0) Object.assign(option,hitEffects(dice(1,die),"piercing"));
      if(idx===1) option.detail={kind:"save",ability:"СИЛ",dc};
      if(idx===1) option.control=<RiderField>{()=><label>Цель · <SaveDC ability="СИЛ" dc={dc}/><SelectField aria-label={save} defaultValue={ctx.inputs.swarmSave??""} onChange={e=>{
        const value=e.target.value;
        ctx.inputs.swarmSave=value==="failed"||value==="passed"?value:"";
      }}>
        <option value="">Исход спасброска</option><option value="failed">Провал · до 15 фт</option><option value="passed">Успех · 0 фт</option>
      </SelectField></label>}</RiderField>;
      list.push(option);
    }
  }
  if(slayerReady(c)) list.push(make(slayer,"Убийца врагов","К урону "+formatMod(sheet.mods.wis),(x,d)=>{
    if(!slayerReady(x))return "Прибавка уже использована.";
    markOnce(turnMut(x),slayer);
    d.expr=add(d.expr,flat(sheet.mods.wis));
    d.parts.push("Убийца врагов "+formatMod(sheet.mods.wis));
  }));
  return list;
}

export default {
  classId:"ranger",Before,Header,
  weapon:({a})=>({...a,extra:a.extra.filter(i=>!i.when?.startsWith("Метка охотника")&&!i.when?.startsWith("Ужасающие удары"))}),
  allow:k=>![colossus,preferred,slayer,prey,planar,first,dreadful,swarm].includes(k.key),
  riders,
  attemptReason:({c,a,payment})=>payment.from==="action"?rangerAttackReason(c,a.uid,payment.n,payment.of):undefined,
  attempt:(x,{payment})=>{if(payment.from==="action")recordRangerAttack(x,payment.n);},
  miss:x=>{missRangerAttack(x);nextSeriesTarget(x);},
  damage:x=>nextSeriesTarget(x),
  hit:(x,d,{payment,sheet})=>{
    const target=currentTarget(x);
    const r=x.profiles?.ranger;
    const addDice=(label:string,die:number,n=1)=>d.extra.push({label,expr:dice(n,die),type:d.type});
    if(sameTarget(target,currentFoe(x))&&!x.turn?.outsideTurn&&!active(x,preferred)){
      addDice(tce,foeDie(x));markOnce(turnMut(x),preferred);
    }
    if(sameTarget(target,r?.prey)&&!active(x,prey)) {
      addDice("Добыча убийцы",6);markOnce(turnMut(x),prey);
    }
    if(r?.first&&payment.from==="action"&&payment.n===sheet.attacksPerAction-(active(x,flurry)?1:0)&&!active(x,first)) {
      addDice("Угроза из засады",8);markOnce(turnMut(x),first);
    }
    if(r?.planar&&sameTarget(target,r.planar)){
      delete r.planar;
      d.type="force";
      for(const e of d.extra)e.type="force";
      addDice("Планарный воин",8,rangerLevel(x)>=11?2:1);
    }
  },
  end:x=>{
    if(rangerSub(x)==="beast-master") endCommander(x,derive(x),BEAST);
    const r=x.profiles?.ranger;
    if(r){delete r.first;delete r.planar;delete r.fey;delete r.moved;delete r.struck;delete r.series;}
  },
  start:x=>{
    resetCommander(x,BEAST);
    removeVeil(x);
    const r=x.profiles?.ranger;
    if(r){delete r.fey;delete r.moved;delete r.struck;delete r.series;if(r.transfer==="wait")r.transfer="ready";}
  },
} satisfies AttackProfile;
