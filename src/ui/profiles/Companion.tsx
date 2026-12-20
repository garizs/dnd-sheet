import { useState } from "react";
import { BEAST, STEEL, SERVANT, command, companion, jolt, joltReason, orderReason, useJolt, wolf, type Partner } from "../../rules/companion";
import { calc, type Sheet } from "../../rules/derive";
import type { Character } from "../../rules/character";
import { add, dice, flat, formatDice, formatMod, parseDice } from "../../rules/dice";
import { rangerLevel, rangerState } from "../../rules/profiles/ranger";
import { artEvent, artLevel } from "../../rules/profiles/artificer";
import { useStore } from "../../state/store";
import { GameRow } from "../GameRow";
import { Sheet as Modal } from "../common";
import { rollCheck, rollDamage } from "../roll";

type Props={c:Character;sheet:Sheet;id:Partner};
const strike="Атака";
export const joltId="battle-smith-arcane-jolt";
export const joltArt="feature:"+joltId;
export function joltOptions(c:Character,sheet:Sheet,actor:"hero"|"defender"){
  const why=joltReason(c,sheet,actor);
  const n=artLevel(c)>=15?4:2;
  const max=Math.max(1,sheet.mods.int);
  return ["damage","heal"].map((k,i)=>({
    id:jolt+":"+k,choice:"Магическая встряска",fullRow:true,art:joltArt,label:"Магическая встряска · "+(i?"лечение":"урон"),
    sub:`${n}к6 · ${i?"существо или предмет в 30 фт":"силовое поле"}`,
    price:`${max-(c.used[jolt]??0)}/${max}`,reason:why??undefined,disabled:!!why,
  }));
}

export function CompanionRow({c,sheet,id}:Props) {
  const [open,show]=useState(false);
  const who=companion(c,sheet,id);
  if(!who) return null;
  const action=who.phase==="acting"?who.order:who.phase==="done"?who.action:"Приказ";
  return <>
    <GameRow title={who.name+" · "+action} detail={`КД ${who.ac} · ${who.hp}/${who.max} хитов${who.phase==="waiting"&&who.order?" · "+who.order:""}`}
      art={"feature:"+id} price={who.reaction?"Реакция занята":undefined} onTap={()=>show(true)} onInfo={()=>show(true)}/>
    {open&&<CompanionDialog c={c} sheet={sheet} id={id} onClose={()=>show(false)}/>}
  </>;
}

export function CompanionDialog({c,sheet,id,onClose,accelerated=false}:Props&{onClose:()=>void;accelerated?:boolean}) {
  const [edit,change]=useState(c.profiles?.ranger?.beast??wolf);
  const [pending,message]=useState("");
  const [contact,confirm]=useState(false);
  const [quick,accelerate]=useState(accelerated);
  const who=companion(c,sheet,id);
  const update=useStore(s=>s.update);
  if(!who) return null;
  const metal=id!==BEAST;
  const pet=c.profiles?.ranger?.beast??wolf;
  const power=metal?sheet.mods.int:pet.bonus;
  const bonus=calc([{label:metal?"ИНТ":"Бонус зверя",value:power},{label:"Бонус мастерства",value:sheet.prof.value}]);
  const dmg=add(metal?dice(1,id===SERVANT?4:8):parseDice(pet.damage),flat(sheet.prof.value));
  const type=metal?"force":"piercing";
  const label=metal?"Силовой удар":pet.attackName;
  const why=orderReason(c,sheet,id,quick);
  const ready=who.order===strike&&who.phase==="acting"&&who.hp>0;
  const uses=id===STEEL&&artLevel(c)>=9;
  const art="feature:"+id;
  const attacks=metal||rangerLevel(c)<11?1:2;
  const count=who.attacks??0;
  const r=c.used["defender-repairs"]??0;
  function order(kind:string) {
    update(c.id,x=>{command(x,sheet,id,kind,quick);},who!.name+" · "+kind);
    if(metal) onClose();
  }
  function hit(){
    if(!ready) return;
    const hero=c.id;
    const target=who!.name;
    rollCheck(target+" · "+label,bonus,{
      art,riders:uses?joltOptions(c,sheet,"defender"):[],
      beforeRoll:()=>{
        let accepted=false;
        update(hero,x=>{
          const unit=x.companions?.[id];
          if(!unit?.hp||unit.phase!=="acting"||unit.order!==strike||(unit.attacks??0)!==count) return;
          unit.action=label;
          unit.attacks=count+1;
          if(unit.attacks>=attacks) unit.phase="done";
          accepted=true;
        },target+" · "+label);
        return accepted;
      },
      onHit:{label:"Урон",run:(crit,picked)=>{
        const heal=picked.includes(jolt+":heal");
        const extra=picked.includes(jolt+":damage");
        const n=artLevel(c)>=15?4:2;
        if(heal||extra){
          let done=false;
          update(hero,x=>{done=useJolt(x,sheet,"defender",heal);},target+" · Магическая встряска · "+(heal?"лечение":"урон"));
          if(!done) return false;
        }
        rollDamage(target+" · "+label,dmg,{
          art,crit,damageType:type,
          extraDamage:extra?[{label:"Магическая встряска",expr:dice(n,6),type:"force"}]:[],
          ...(heal?{next:{label:"Лечение · "+n+"к6",run:()=>{rollDamage("Магическая встряска · лечение",dice(n,6),{art:joltArt});}}}:{}),
        });
      }},
    });
  }
  function repair(){
    rollDamage("Ремонт",add(dice(2,8),flat(sheet.prof.value)),{art,onResult:v=>update(c.id,x=>{
      const unit=x.companions?.[id];
      if(!unit||unit.phase!=="acting"||unit.order!=="Ремонт"||(x.used["defender-repairs"]??0)>=3) return;
      unit.hp=Math.min(unit.max,unit.hp+v.total);
      unit.phase="done";
      x.used["defender-repairs"]=(x.used["defender-repairs"]??0)+1;
      artEvent(x,"Ремонт · "+v.total);
    },"Ремонт")});
  }
  return <Modal open onClose={onClose} title={who.name} art={art} subtitle={`КД ${who.ac} · ${who.hp}/${who.max} хитов`}>
    <div className="aa-form">
      <p>{metal?"Ход сразу после вашего":"Действует по вашей инициативе"}. Без приказа · Уклонение.</p>
      <strong>{label} · к20 {formatMod(bonus.value)} · {formatDice(dmg)}</strong>
      <p>Реакция спутника · {who.reaction||"свободна"}. Реакция героя · {c.turn?.reaction||"свободна"}.</p>
      {who.order&&<p>Приказ · {who.order}{who.phase==="waiting"?" · завершите ход героя":""}</p>}
      {who.action&&<p>Действие спутника · {who.action}</p>}
      {ready&&attacks>1&&<p>Атаки зверя · {count}/{attacks} по одному приказу</p>}
      {ready&&<button className="primary" onClick={hit}>{label} · к20 {formatMod(bonus.value)}</button>}
      {metal&&who.phase==="acting"&&who.order==="Ремонт"&&<button className="primary" onClick={repair}>Починить себя · 2к8 + {sheet.prof.value}</button>}
      {!who.order&&<>
        {!metal&&rangerLevel(c)>=7&&<label><input type="checkbox" checked={quick} onChange={e=>accelerate(e.target.checked)}/>
          Ускоренный приказ · бонусное действие, без атаки зверя</label>}
        <p>Приказ · {metal||quick?"бонусное действие":"действие"}{!metal&&!quick&&sheet.attacksPerAction>1?" · при Атаке остаётся один удар хозяина":""}</p>
        {[strike,"Помощь","Отход","Рывок",...(quick?["Уклонение"]:[]),...(id===STEEL?["Ремонт"]:[])].map(k=><button key={k} disabled={!!why||quick&&k===strike||k==="Ремонт"&&r>=3}
          onClick={()=>order(k)}>{k}{k==="Ремонт"?" · "+(3-r)+"/3":""}</button>)}
        {why&&<p>{why}</p>}
      </>}
      <label>Текущие хиты спутника<input type="number" inputMode="numeric" min={0} max={who.max} value={who.hp}
        onChange={e=>{const value=Math.floor(+e.target.value);if(value>=0&&value<=who.max)
          update(c.id,x=>{(x.companions??={})[id]={...who,hp:value};},"Хиты спутника");}}/></label>
      {id===SERVANT&&<>
        <p>Силовой удар · дальность 30 фт. При гибели гомункула остаётся сердце.</p>
        <label><input type="checkbox" checked={contact} onChange={e=>confirm(e.target.checked)}/>
          Гомункул в пределах 120 фт, передаю заклинание касанием</label>
        <button disabled={!contact||!who.hp||!!who.reaction} onClick={()=>update(c.id,x=>{
          (x.companions??={})[id]={...who,reaction:"Канал магии"};
        },"Канал магии")}>Потратить реакцию гомункула</button>
      </>}
      {!metal&&<>
        <button disabled={!!who.reaction||!who.hp} onClick={()=>update(c.id,x=>{(x.companions??={})[id]={...who,reaction:"Потрачена"};})}>Отметить реакцию зверя</button>
        <details><summary>Зверь и атака</summary>
          <p>Введите значения из блока зверя без бонуса следопыта.</p>
          <label>Имя<input maxLength={80} value={edit.name} onChange={e=>change({...edit,name:e.target.value})}/></label>
          <label>Атака<input maxLength={80} value={edit.attackName} onChange={e=>change({...edit,attackName:e.target.value})}/></label>
          <label>Урон<input value={edit.damage} onChange={e=>change({...edit,damage:e.target.value})}/></label>
          {(["ac","max","bonus"] as const).map((k,i)=><label key={k}>{["КД","Хиты","Бонус атаки"][i]}<input value={edit[k]} type="number"
            onChange={e=>change({...edit,[k]:Math.floor(+e.target.value)})}/></label>)}
          <button disabled={!!who.order} onClick={()=>{
            if(!edit.name.trim()||!edit.attackName.trim()||!/^([1-9]|1\d)[кd](4|6|8|10|12)(\s*[+-]\s*\d{1,2})?$/.test(edit.damage)
               ||edit.bonus< -10||edit.bonus>25||edit.max<1||edit.max>150||edit.ac<1||edit.ac>30) return message("Проверьте параметры и кубы зверя.");
            update(c.id,x=>{rangerState(x).beast=edit;if(x.companions) delete x.companions[BEAST];},"Выбор зверя");
            onClose();
          }}>Выбрать спутника</button>
          {pending&&<p role="alert">{pending}</p>}
        </details>
      </>}
    </div>
  </Modal>;
}
