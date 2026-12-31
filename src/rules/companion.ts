import { companionMaximum } from "@garizs/dnd-core/companions";
import { wolf } from "@garizs/dnd-core/engine/heroCompanion";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import { artKnown, artLevel, infused } from "./profiles/artificer";
import { rangerLevel, rangerSub } from "./profiles/ranger";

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
export { wolf };
export function companion(c:Character,sheet:Sheet,id:Partner,atTable=false):CompanionState|null {
  if(id===STEEL) return defender(c,sheet);
  if(id===SERVANT) {
    // За столом гомункула выводят карточкой известной инфузии. Дома нужен сам камень.
    if(!infused(c).some(i=>i.id===SERVANT)&&!(atTable&&artLevel(c)>=2&&artKnown(c).includes(id))) return null;
    const old=c.companions?.[id];
    const max=companionMaximum(id,artLevel(c),sheet.mods.int);
    return {...old,name:"Слуга-гомункул",max,hp:Math.min(max,old?.hp??max),ac:13};
  }
  if(rangerLevel(c)<3||rangerSub(c)!=="beast-master") return null;
  const pet=c.profiles?.ranger?.beast??wolf;
  const old=c.companions?.[id];
  const max=companionMaximum(id,rangerLevel(c),sheet.mods.int,pet.max);
  return {...old,name:pet.name,max,hp:Math.min(max,old?.hp??max),ac:pet.ac+sheet.prof.value,attackBonus:pet.bonus+sheet.prof.value,damage:pet.damage};
}
export function defender(c:Character,sheet:Sheet): CompanionState | null {
  const level = artLevel(c);
  if (!level || !sheet.features.some(e=>e.feature.id === STEEL)) return null;
  const max = companionMaximum(STEEL, level, sheet.mods.int);
  const old = c.companions?.[STEEL];
  if(old?.repairAt!==undefined&&old.repairAt<=(c.vitals?.elapsed??0))return {name:old.name,max,hp:max,ac:level>=15?17:15};
  return {name:"Стальной защитник",...old,max,hp:Math.min(max,old?.hp ?? max),ac:level >= 15 ? 17 : 15};
}
