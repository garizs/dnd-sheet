import { STEEL, SERVANT, endCommander, resetCommander, useJolt } from "../../rules/companion";
import { derive } from "../../rules/derive";
import { dice } from "../../rules/dice";
import { artLevel, artSub, artisan, gauntlet, launcher, steel, sharpener, linked, holder } from "../../rules/profiles/artificer";
import { useStore } from "../../state/store";
import type { AttackProfile } from "../attackProfiles";
import { MechanicRow } from "../library/Mechanics";
import { rollDamage } from "../roll";
import { ItemInfo } from "../tabs/ItemInfo";
import { useState } from "react";
import { CompanionRow, joltArt, joltId, joltOptions } from "./Companion";
import { Elixirs } from "./artificer.gear";
import { CannonRow } from "./artificer.profile";
import { ArmorActions } from "./artificerArmor";
import { instanceName } from "./equipmentRest";
import { catalogFor } from "../../data/personal";

export default {
  classId:"artificer",
  art:(_c,a)=>[launcher,gauntlet].includes(a.uid)?"feature:armorer-armor-model":a.uid==="infusion-arcane-propulsion-armor"?"feature:"+a.uid:undefined,
  Before:({c,sheet,shoot})=>{
    return <>
      {artSub(c)===steel&&<CompanionRow c={c} sheet={sheet} id={STEEL}/>}
      {artSub(c)==="alchemist"&&<Elixirs c={c} sheet={sheet}/>}
      {artSub(c)==="artillerist"&&artLevel(c)>=3&&<CannonRow c={c} sheet={sheet}/>}
      {artSub(c)==="armorer"&&<ArmorActions c={c} sheet={sheet} shoot={shoot}/>}
      <CompanionRow c={c} sheet={sheet} id={SERVANT}/>
    </>;
  },
  After:({c,sheet})=>{
    const [selected,set]=useState("");
    const update=useStore(s=>s.update);
    const n=c.profiles?.artificer?.healing;
    const stored=c.profiles?.artificer?.stored;
    const item=stored&&stored.left>0&&c.inventory.find(i=>i.uid===stored.uid);
    const armor=c.inventory.find(i=>i.equipped&&linked(c,i.uid).some(a=>a.id===sharpener)&&c.concentration);
    return <>
      {n&&<MechanicRow kind="roll" title="Магическая встряска · лечение" effects={[{kind:"heal",formula:n+"к6"}]} detail={{kind:"range",text:"Цель в 30 фт"}} art={joltArt}
        onTap={()=>rollDamage("Магическая встряска · лечение",dice(n,6),{art:joltArt,effectKind:"heal",onResult:()=>update(c.id,x=>{delete artisan(x).healing;})})}/>}
      {item&&<MechanicRow kind="item" title={instanceName(c,item)} art={"spell:"+stored.spell}
        detail={catalogFor(c).spells[stored.spell]?.name+" · "+(holder(c,item.uid)??c.name)}
        price={{kind:"stock",compact:true,id:"spell-storing-item",c,sheet,left:stored.left,max:stored.max}} onTap={()=>set(item.uid)} onInfo={()=>set(item.uid)}/>}
      {armor&&<MechanicRow kind="item" title="Усилитель разума" art={"feature:"+sharpener} detail={instanceName(c,armor)+" · провал концентрации"}
        price={{kind:"stock",left:linked(c,armor.uid).find(i=>i.id===sharpener)?.charges??0,max:4}} onTap={()=>set(armor.uid)} onInfo={()=>set(armor.uid)}/>}
      {selected&&<ItemInfo c={c} sheet={sheet} battle uid={selected} onClose={()=>set("")}/>}
    </>;
  },
  allow:k=>k.key!==joltId&&k.key!=="armorer-armor-model"&&!k.key.startsWith("infusion-"),
  riders:({c,sheet,a})=>{
    if(!a.magical||artLevel(c)<9||artSub(c)!==steel) return [];
    return joltOptions(c,sheet,"hero").map(k=>({...k,apply:(x,d)=>{
      const n=artLevel(x)>=15?4:2;
      const heal=k.id.endsWith(":heal");
      if(!useJolt(x,sheet,"hero",heal)) return "Встряска уже недоступна.";
      if(heal) {
        artisan(x).healing=n;
        d.note="Лечение · "+n+"к6 после урона.";
      } else d.extra.push({label:k.label,expr:dice(n,6),type:"force"});
    }}));
  },
  advantage:({c})=>c.profiles?.artificer?.shine==="selected"?"Мерцание":undefined,
  attempt:x=>{if(x.profiles?.artificer?.shine==="selected") x.profiles.artificer.shine="rolling";},
  miss:x=>{if(x.profiles?.artificer?.shine==="rolling")delete x.profiles.artificer.shine;},
  hit:(x,d,{a})=>{
    if(x.profiles?.artificer?.shine==="rolling"){
      d.extra.push({label:"Мерцание",expr:dice(1,6),type:"lightning"});
      delete x.profiles.artificer.shine;
    }
    if(a.uid===launcher&&!x.turn?.once?.[launcher]) {
      d.extra.push({label:"Метатель молний",expr:dice(1,6),type:"lightning"});
      if(x.turn) (x.turn.once??={})[launcher]=1;
    }
    if(a.uid===gauntlet) d.note="До начала вашего следующего хода цель атакует других с помехой.";
  },
  damage:(x,pending)=>{if(pending.uid===launcher&&artLevel(x)>=15)artisan(x).shine="pending";},
  end:x=>{
    const servant=x.profiles?.artificer?.infusions?.some(i=>i.id===SERVANT);
    if(artSub(x)!==steel&&!servant)return;
    const sheet=derive(x);
    if(artSub(x)===steel)endCommander(x,sheet,STEEL);
    if(servant)endCommander(x,sheet,SERVANT);
  },
  start:x=>{
    resetCommander(x,STEEL);resetCommander(x,SERVANT);
    if(x.profiles?.artificer)delete x.profiles.artificer.shine;
  },
} satisfies AttackProfile;
