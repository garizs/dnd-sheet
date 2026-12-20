import type { Character } from "./character";
import type { Sheet } from "./derive";
import { ATTACK_ACTION, economyReason, spendEconomy, turnMut } from "./turn";
import { artEvent, artLevel, artSub, infused } from "./profiles/artificer";
import { rangerEvent, rangerLevel, rangerSub } from "./profiles/ranger";

/** Every companion owns its turn. Neither ending the owner's turn nor spending
 * the owner's reaction spends or refreshes the companion's reaction. */
export interface CompanionState {
  name:string;
  hp:number;
  max:number;
  ac:number;
  temp?:number;
  reaction?:string;
  action?:string;
  bonus?:string;
  order?:string;
  ownerAttacks?:number;
  attacks?:number;
  hitDice?:number;
  attackBonus?:number;
  damage?:string;
  phase?:"waiting"|"acting"|"done";
  destroyedAt?:number;
  repairAt?:number;
}
const counter = (x:unknown):x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0 && x <= 100000;
const plain = (x:unknown):x is string => typeof x === "string" && x.length > 0 && x.length <= 120;
export function isCompanionState(value:unknown): value is CompanionState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const x = value as Partial<CompanionState>;
  return plain(x.name) && counter(x.hp) && counter(x.max) && x.max > 0 && x.hp <= x.max &&
    counter(x.ac) && [x.temp,x.attacks,x.ownerAttacks,x.hitDice].every(v => v === undefined || counter(v)) &&
    [x.destroyedAt,x.repairAt].every(v=>v===undefined||Number.isSafeInteger(v)&&v>=0)&&
    [x.reaction,x.action,x.bonus,x.order,x.damage].every(v => v === undefined || plain(v)) &&
    (x.attackBonus === undefined || counter(Math.abs(x.attackBonus)) && typeof x.attackBonus === "number") &&
    (x.phase === undefined || ["waiting","acting","done"].includes(x.phase));
}

export const STEEL = "battle-smith-steel-defender";
export const BEAST = "beast-master-rangers-companion";
export const SERVANT="infusion-homunculus-servant";
export type Partner=typeof STEEL|typeof BEAST|typeof SERVANT;
export const wolf={name:"Волк",attackName:"Укус",ac:13,max:11,bonus:4,damage:"2к4 + 2"};
export function companion(c:Character,sheet:Sheet,id:Partner):CompanionState|null {
  if(id===STEEL) return defender(c,sheet);
  if(id===SERVANT) {
    if(!infused(c).some(i=>i.id===SERVANT)) return null;
    const old=c.companions?.[id];
    const max=Math.max(1,1+sheet.mods.int+artLevel(c));
    return {...old,name:"Слуга-гомункул",max,hp:Math.min(max,old?.hp??max),ac:13};
  }
  if(rangerLevel(c)<3||rangerSub(c)!=="beast-master") return null;
  const pet=c.profiles?.ranger?.beast??wolf;
  const old=c.companions?.[id];
  const max=Math.max(pet.max,4*rangerLevel(c));
  return {...old,name:pet.name,max,hp:Math.min(max,old?.hp??max),ac:pet.ac+sheet.prof.value,attackBonus:pet.bonus+sheet.prof.value,damage:pet.damage};
}
export const orderReason=(c:Character,sheet:Sheet,id:Partner,quick=false)=>{
  const who=companion(c,sheet,id);
  if(quick&&(id!==BEAST||rangerLevel(c)<7)) return "Ускоренный приказ доступен с 7-го уровня.";
  return !who?.hp?"Спутник без сознания.":who.order||who.phase==="acting"?"Приказ уже отдан.":economyReason(c,id===BEAST&&!quick?"action":"bonus");
};
export function command(c:Character,sheet:Sheet,id:Partner,order:string,quick=false) {
  const who=companion(c,sheet,id);
  if(!who||orderReason(c,sheet,id,quick)||quick&&!["Отход","Помощь","Рывок","Уклонение"].includes(order)) return false;
  const t=turnMut(c);
  who.order=order;
  who.phase="waiting";
  const name=who.name+" · "+order;
  if(id!==BEAST) {
    spendEconomy(t,"bonus",name);
    artEvent(c,name);
  } else {
    const grant=order==="Атака"&&sheet.attacksPerAction>1;
    spendEconomy(t,quick?"bonus":"action",grant?ATTACK_ACTION:name);
    if(grant) t.attacks=sheet.attacksPerAction-1;
    startCompanionTurn(who);
    if(order!=="Атака") {who.action=order;who.phase="done";}
    rangerEvent(c,name);
  }
  (c.companions??={})[id]=who;
  return true;
}
export function endCommander(c:Character,sheet:Sheet,id:Partner) {
  const who=companion(c,sheet,id);
  if(!who?.hp) return;
  if(id!==BEAST) {
    startCompanionTurn(who);
  } else if(!who.order) startCompanionTurn(who);
  if(!who.order) { who.action="Уклонение";who.phase="done"; }
  else if(who.order!=="Атака"&&who.order!=="Ремонт") {
    who.action=who.order;who.phase="done";
  }
  (c.companions??={})[id]=who;
}
export function resetCommander(c:Character,id:Partner) {
  const who=c.companions?.[id];
  if(!who) return;
  delete who.order;
  who.phase="waiting";
}
export const jolt="arcane-jolt";
export function joltReason(c:Character,sheet:Sheet,actor:"hero"|"defender"){
  if(artLevel(c)<9||artSub(c)!=="battle-smith") return "Нужен Боевой кузнец 9-го уровня.";
  if((c.used[jolt]??0)>=Math.max(1,sheet.mods.int)) return "Нет применений до долгого отдыха.";
  if(c.turn?.once?.[jolt]) return "Уже в этот ход.";
  if(actor==="defender"&&!c.turn?.outsideTurn)return "Дождитесь хода стального защитника.";
  return null;
}
export function useJolt(c:Character,sheet:Sheet,actor:"hero"|"defender",heal:boolean) {
  if(joltReason(c,sheet,actor)) return false;
  c.used[jolt]=(c.used[jolt]??0)+1;
  (turnMut(c).once??={})[jolt]=1;
  artEvent(c,`${actor==="hero"?c.name:"Стальной защитник"} · Встряска · ${heal?"лечение":"урон"} · осталось ${Math.max(1,sheet.mods.int)-c.used[jolt]}`);
  return true;
}
export function defender(c:Character,sheet:Sheet): CompanionState | null {
  const level = c.classes.find(e => e.classId === "artificer")?.level ?? 0;
  if (!level || !sheet.features.some(e=>e.feature.id === STEEL)) return null;
  const max = Math.max(1, 2 + sheet.mods.int + 5 * level);
  const old = c.companions?.[STEEL];
  if(old?.repairAt!==undefined&&old.repairAt<=(c.vitals?.elapsed??0))return {name:old.name,max,hp:max,ac:level>=15?17:15};
  return {name:"Стальной защитник",...old,max,hp:Math.min(max,old?.hp ?? max),ac:level >= 15 ? 17 : 15};
}

export function deflectAttack(x: Character, sheet: Sheet, targetDefender: boolean, visible: boolean, distance: number): boolean {
  const who = defender(x,sheet);
  if (!who || who.hp === 0 || who.reaction || targetDefender || !visible || !Number.isFinite(distance) || distance < 0 || distance > 5)
    return false;
  (x.companions ??= {})[STEEL] = {...who,reaction:"Отражение атаки"};
  return true;
}

export function startCompanionTurn(who: CompanionState) {
  if (!who.hp || who.phase === "acting") return false;
  who.phase = "acting";
  delete who.reaction;
  delete who.bonus;
  delete who.action;
  delete who.attacks;
  return true;
}
