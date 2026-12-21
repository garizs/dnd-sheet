import { catalogFor } from "../../data/personal";
import { inventoryName } from "@garizs/dnd-core/derive";
import type { Character } from "../character";
import type { Sheet } from "../derive";
import { economyReason, spendEconomy, turnMut } from "../turn";
import { duration, markFeatureConcentration, markFeatureEffect, healCharacter, replaceTemp } from "../vitals";
import { armorMode, artEvent, artLevel, artSub, artisan, carriedBySelf, field, holder, infused, infusionCharges, linked, needsLink, pull, sharpener, type Infusion } from "./artificer";
import { isolateCopy } from "../attune";
import { toolsForWork } from "./equipmentRest";

export const strengthArmor="infusion-armor-of-magical-strength";
export const pushShield="infusion-repulsion-shield";
export const radiantWeapon="infusion-radiant-weapon";
export const ring="infusion-spell-refueling-ring";
export function guardianReason(c:Character,sheet:Sheet,key:typeof field|typeof pull) {
  if(armorMode(c)!=="guardian") return "Нужен надетый особый доспех Стража.";
  if(key===pull&&(artLevel(c)<15||!c.turn?.outsideTurn)) return "Доступно с 15-го уровня в конце чужого хода.";
  if((c.used[key]??0)>=sheet.prof.value) return "Нет применений до долгого отдыха.";
  return economyReason(c,key===field?"bonus":"reaction");
}
export function activateGuardian(c:Character,sheet:Sheet,key:typeof field|typeof pull,afterPull?:number) {
  if(guardianReason(c,sheet,key))return false;
  const title=key===field?"Защитное поле":"Притяжение Стража";
  c.used[key]=(c.used[key]??0)+1;
  spendEconomy(turnMut(c),key===field?"bonus":"reaction",title);
  const s=artisan(c);
  if(key===field) {
    replaceTemp(c,artLevel(c));s.field=s.armor;
  } else if(afterPull!==undefined&&afterPull>=0&&afterPull<=5) (turnMut(c).once??={})["armorer-grasp"]=1;
  artEvent(c,title+" · "+(sheet.prof.value-c.used[key])+"/"+sheet.prof.value);
  return true;
}
export function chargeReason(c:Character,effect:Infusion,reaction:boolean) {
  const copy=linked(c,effect.uid).find(i=>i.id===effect.id);
  const other=holder(c,effect.uid);
  if (!copy) return "Инфузия прекращена.";
  if (!other&&!c.inventory.some(i=>i.uid===effect.uid&&i.equipped)) return "Нужно надеть предмет.";
  if (needsLink(c,copy.id)&&!copy.linked) return "Нужна настройка носителя.";
  if (!copy.charges) return "Нет зарядов до рассвета.";
  if (reaction) return other?(copy.allyReaction?"Реакция носителя уже занята.":null):economyReason(c,"reaction");
  return null;
}
/** A transferred armour's charges belong to its copy, never to our own save. */
export function mindSharpeners(c:Character) {
  return infused(c).flatMap(effect=>{
    if(effect.id!==sharpener)return [];
    const item=c.inventory.find(i=>i.uid===effect.uid);
    const wearer=holder(c,effect.uid);
    if(!item||!item.qty||c.profiles?.divine?.ground?.includes(item.uid))return [];
    return wearer||item.equipped?[{item,effect,wearer}]:[];
  });
}
export function sharpenerForSave(c:Character,roll:{purpose?:string;kind:string;total:number;dc?:number}) {
  if(roll.kind!=="save"||roll.purpose!=="concentration"||roll.dc===undefined||!(roll.total<roll.dc))return;
  return mindSharpeners(c).find(({wearer,effect})=>!wearer&&!chargeReason(c,effect,true));
}
export function spendSharpener(c:Character,uid:string,wearer?:string) {
  const current=mindSharpeners(c).find(x=>x.item.uid===uid&&x.wearer===wearer);
  return !!current&&spendCharge(c,current.effect,true,"Усилитель разума");
}
export function spendCharge(c:Character,effect:Infusion,reaction:boolean,reason:string) {
  if(chargeReason(c,effect,reaction)) return false;
  const copy=linked(c,effect.uid).find(i=>i.id===effect.id)!;
  const wearer=holder(c,effect.uid);
  if(reaction) {
    if(wearer) copy.allyReaction=true;
    else spendEconomy(turnMut(c),"reaction",reason);
  }
  const left=copy.charges=(copy.charges??0)-1;
  const item=c.inventory.find(i=>i.uid===effect.uid);
  const source=item&&effect.id===sharpener?" · "+inventoryName(item,catalogFor(c)):"";
  artEvent(c,`${wearer??c.name} · ${reason}${source} · ${left+1} → ${left}/${infusionCharges(copy.id)}`);
  return true;
}
export function dawnCharge(c:Character,effect:Infusion,face:number) {
  const copy=linked(c,effect.uid).find(i=>i.id===effect.id);
  if(!copy||!Number.isInteger(face)||face<1||face>(copy.id===strengthArmor?6:copy.id===ring?1:4)) return;
  const old=copy.charges??0;
  const max=infusionCharges(copy.id);
  if(old>=max) return;
  copy.charges=Math.min(max,old+face);
  artEvent(c,`Рассвет · ${catalogFor(c).features[copy.id]?.name} · +${face} · ${old} → ${copy.charges}/${max}`);
}
export function issueStoredSpell(c:Character,uid:string,allowLoss=false) {
  const stored=c.profiles?.artificer?.stored;
  const wearer=holder(c,uid);
  const s=stored&&catalogFor(c).spells[stored.spell];
  if (!stored||uid!==stored.uid||!stored.left||!s) return "Выпусков не осталось.";
  if (!wearer) {
    const reason=economyReason(c,"action");
    if(reason) return reason;
    if(s.conc&&c.concentration&&!allowLoss) return "Завершите прежнюю концентрацию.";
    spendEconomy(turnMut(c),"action",s.name);
    if(s.conc) markFeatureConcentration(c,"spell-storing-item",s.name,duration(c,s.id,s.level)??600,"Из предмета");
  } else if(s.conc) stored.holderConcentrating=true;
  stored.left--;
  artEvent(c,`${wearer??c.name} · ${s.name} · ${stored.left+1} → ${stored.left}/${stored.max}${s.conc?" · концентрация носителя":""}`);
  return null;
}
export const elixirNames=["","Лечение · 2к4 + ИНТ","Стремительность · +10 фт на час","Устойчивость · КД +1 на 10 минут",
  "Смелость · 1к4 к атакам и спасброскам на минуту","Полёт · 10 фт на 10 минут","Превращение · Изменение облика на 10 минут"];
export function takeElixir(c:Character,sheet:Sheet,n:number,to:string,amount?:number) {
  const batch=c.profiles?.artificer?.elixirs;
  const bottle=batch?.[n];
  if(!batch||!bottle||!c.inventory.some(i=>i.uid===bottle.uid&&carriedBySelf(c,i))||c.profiles?.artificer?.reagents||economyReason(c,"action")) return false;
  if(bottle.kind===1 && amount===undefined) return false;
  batch.splice(n,1);
  spendEconomy(turnMut(c),"action","Выпить эликсир");
  const label=elixirNames[bottle.kind];
  if(!to.trim()) {
    if(bottle.kind===1) healCharacter(c,sheet,Math.max(0,amount!));
    else markFeatureEffect(c,"elixir-"+bottle.kind,label.split(" · ")[0],[0,0,3600,600,60,600,600][bottle.kind],label);
  }
  artEvent(c,`${to.trim()||c.name} · ${label}${amount!==undefined?" · "+amount+" хитов":""}`);
  if(artSub(c)==="alchemist"&&artLevel(c)>=9) artisan(c).reagents={target:to.trim().slice(0,80),bonus:sheet.mods.int};
  return true;
}
export function giveReagents(c:Character,sum:number) {
  const effect=c.profiles?.artificer?.reagents;
  if(!effect||!Number.isInteger(sum)||sum<effect.bonus+2||sum>effect.bonus+12)return false;
  const temp=Math.max(1,sum);
  if(!effect.target&&temp>c.hp.temp) replaceTemp(c,temp);
  artEvent(c,(effect.target||c.name)+" · Восстанавливающие реагенты · "+temp+" временных хитов");
  delete artisan(c).reagents;
  return true;
}
export const tinkeringModes={
  light:"Свет · яркий 5 фт, тусклый ещё 5 фт",
  record:"Запись · до 6 секунд",
  sound:"Запах или звук · 10 фт",
  picture:"Изображение или надпись · до 25 слов",
};
export function tinker(c:Character,sheet:Sheet,uid:string,mode:keyof typeof tinkeringModes,text:string,tiny:boolean) {
  const item=c.inventory.find(i=>i.uid===uid);
  if(!item||holder(c,uid)||item.magicId||item.stats?.magical||linked(c,uid).length||c.profiles?.divine?.forge===uid)
    return "Выберите свой немагический предмет.";
  if(!toolsForWork(c)) return "Нужны воровские или ремесленные инструменты.";
  if(!tiny) return "Подтвердите, что предмет Крошечный и вы его касаетесь.";
  const reason=economyReason(c,"action");
  if(reason) return reason;
  if(mode==="picture"&&text.trim().split(/\s+/).length>25)return "Не больше 25 слов.";
  const art=artisan(c);
  isolateCopy(c,item);
  const list=(art.tinkering??[]).filter(i=>i.uid!==uid);
  list.push({uid,mode,text:text.trim().slice(0,180)});
  art.tinkering=list.slice(-Math.max(1,sheet.mods.int));
  spendEconomy(turnMut(c),"action","Магический мастеровой");
  artEvent(c,tinkeringModes[mode]);
}
export function prepareElixir(c:Character,uid:string,kind:number) {
  (artisan(c).elixirs??=[]).push({uid,kind});
  artEvent(c,"Приготовлено · "+elixirNames[kind]);
}
