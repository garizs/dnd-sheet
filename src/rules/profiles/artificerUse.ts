import { catalogFor } from "../../data/personal";
import type { Character } from "../character";
import type { Sheet } from "../derive";
import { economyReason, spendEconomy, turnMut } from "../turn";
import { markFeatureConcentration, markFeatureEffect, healCharacter } from "../vitals";
import { artEvent, artisan, holder, infusionCharges, linked, needsLink, sharpener, type Infusion } from "./artificer";

export const strengthArmor="infusion-armor-of-magical-strength";
export const pushShield="infusion-repulsion-shield";
export const radiantWeapon="infusion-radiant-weapon";
export const ring="infusion-spell-refueling-ring";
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
export function spendCharge(c:Character,effect:Infusion,reaction:boolean,reason:string) {
  if(chargeReason(c,effect,reaction)) return false;
  const copy=linked(c,effect.uid).find(i=>i.id===effect.id)!;
  const wearer=holder(c,effect.uid);
  if(reaction) {
    if(wearer) copy.allyReaction=true;
    else spendEconomy(turnMut(c),"reaction",reason);
  }
  const left=copy.charges=(copy.charges??0)-1;
  artEvent(c,`${wearer??c.name} · ${reason} · ${left+1} → ${left}/${infusionCharges(copy.id)}`);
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
    if(s.conc) markFeatureConcentration(c,"spell-storing-item",s.name,600,"Из предмета");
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
  if(!batch||!bottle||!c.inventory.some(i=>i.uid===bottle.uid)||economyReason(c,"action")) return false;
  if(bottle.kind===1 && amount===undefined) return false;
  batch.splice(n,1);
  spendEconomy(turnMut(c),"action","Выпить эликсир");
  const label=elixirNames[bottle.kind];
  if(!to.trim()) {
    if(bottle.kind===1) healCharacter(c,sheet,Math.max(0,amount!));
    else markFeatureEffect(c,"elixir-"+bottle.kind,label.split(" · ")[0],[0,0,3600,600,60,600,600][bottle.kind],label);
  }
  artEvent(c,`${to.trim()||c.name} · ${label}${amount!==undefined?" · "+amount+" хитов":""}`);
  return true;
}
export function gainSharpener(c:Character,uid:string) {
  const effect=linked(c,uid).find(i=>i.id===sharpener);
  return !!effect&&spendCharge(c,effect,true,"Усилитель разума");
}
export function drink(c:Character,uid:string,kind:number) {
  (artisan(c).elixirs??=[]).push({uid,kind});
  artEvent(c,"Приготовлено · "+elixirNames[kind]);
}
