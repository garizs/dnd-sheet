import { calc, type AttackInfo, type Sheet } from "./derive";
import { add, dice, flat, formatMod } from "./dice";
import { newId, type Character } from "./character";
import { economyReason, markOnce, spendEconomy, turnMut, turnOf } from "./turn";
import { markFeatureEffect } from "./vitals";
import { usePoints } from "./abilityUse";

export interface RogueProfile {
  initiative:number;
  stage:"first"|"second"|"normal";
  surprised:boolean;
}

export function isRogueProfile(value:unknown):value is RogueProfile {
  if (!value || typeof value!=="object" || Array.isArray(value)) return false;
  const p = value as RogueProfile;
  return Number.isSafeInteger(p.initiative) && ["first","second","normal"].includes(p.stage) &&
    typeof p.surprised==="boolean";
}

export const SNEAK = "sneak-attack";
export const STEADY = "steady-aim";
export const DODGE = "uncanny-dodge";
export const HANDS = "fast-hands";
export const CUNNING = "cunning-action";
export const HELP = "mastermind-master-of-tactics";
export const MAGIC_HAND = "arcane-trickster-mage-hand-legerdemain";
export const SCOUT = "scout-sudden-strike";
export const DUEL = "swashbuckler-rakish-audacity";
export const ASSASSIN = "assassin-assassinate";
export const INSIGHT = "inquisitive-insightful-fighting";
export const WAILS = "phantom-wails-from-the-grave";
export const GHOST = "phantom-ghost-walk";
export const SOULS = "phantom-tokens-of-the-departed";
export const BLADE = "soulknife-psychic-blades";
export const SECOND = "soulknife-second-blade";
export const REFLEXES = "thiefs-reflexes";
export const SUDDEN = "Внезапный удар";
export const REND = "soulknife-rend-mind";
export const VEIL = "soulknife-psychic-veil";
export const LUCK = "stroke-of-luck";
export const PSI = "soulknife-psionic-dice";
export const has = (s:Sheet,key:string) => s.features.some(f=>f.feature.id === key);
export const rogueLevel = (c:Character) => c.classes.find(x=>x.classId==="rogue")?.level ?? 0;
export const sneakDice = (s:Sheet) => Number.parseInt(s.sneakAttack || "0",10);
export const soulTokens = (x:Character) => x.inventory.filter(item=>item.uid.startsWith(SOULS + ":") && item.qty > 0);

export function marked(c:Character, key:string) {
  return Object.keys(turnOf(c).once ?? {}).find(k=>k.startsWith(key+":"))?.slice(key.length + 1);
}

export function markValue(c:Character,key:string, value:string) {
  const once = turnMut(c).once ??= {};
  for (const k of Object.keys(once)) if(k.startsWith(key+":")) delete once[k];
  if (value.trim()) once[key+":"+value.trim().slice(0,48)] = 1;
}

export function freeHands(sheet:Sheet) {
  return Math.max(0, 2 - sheet.items.reduce((n,{item,base})=> !item.equipped ? n :
    base?.armor?.cat === "shield" ? n+1 :
    base?.weapon ? n+(item.twoHanded || base.weapon.props.includes("two-handed") ? 2 : 1) : n,0));
}

export function mindBlade(c: Character, sheet:Sheet, uid:string):AttackInfo|undefined {
  if ((uid!==BLADE && uid!==SECOND) || !has(sheet,BLADE)) return;
  const second = uid===SECOND;
  const ability = sheet.mods.dex>=sheet.mods.str ? "dex" : "str";
  const mod=sheet.mods[ability];
  const size=second?4:6;
  const range=turnOf(c).once?.["throw-blade"];
  return {
    uid, name:second?"Второй психический клинок":"Психический клинок",
    melee:!range, range:range?"60 фт":"5 фт",reach:range?undefined:5,
    ranged:range?{normal:60}:undefined,ability,magical:true,proficient:true,
    toHit:calc([{label:ability==="dex"?"ЛОВ":"СИЛ",value:mod},{label:"Бонус мастерства",value:sheet.prof.value}]),
    damage:add(dice(1,size),flat(mod)),damageParts:["1к"+size,formatMod(mod)],
    damageType:"psychic",props:["finesse","thrown"],extra:[],critFrom:20,notes:["Клинок исчезает после атаки."],
  };
}

export function secondBladeReason(c:Character,sheet:Sheet) {
  return economyReason(c,"bonus") ?? (!turnOf(c).once?.[BLADE] ? "Сначала атакуйте психическим клинком" :
    freeHands(sheet)<2 ? "Другая рука занята" : null);
}

export function suddenReason(c:Character) {
  return economyReason(c,"bonus") ?? (!turnOf(c).once?.["attack:attempt"] ? "Нужно действие «Атака»" : null);
}

export function stealTime(x: Character, sheet:Sheet, id:string, label:string) {
  if (!has(sheet,id) || economyReason(x,"bonus")) return false;
  spendEconomy(turnMut(x),"bonus",label);
  return true;
}

export function steadyAim(x: Character, sheet:Sheet, moved:boolean) {
  if (moved || !stealTime(x,sheet,STEADY,"Точное прицеливание")) return false;
  markOnce(turnMut(x),STEADY);
  markFeatureEffect(x,STEADY,"Точное прицеливание",0,"Скорость 0 фт");
  return true;
}

export function insightful(x:Character, sheet:Sheet, name:string, wisdom:number, deception:number) {
  if (!name.trim() || !Number.isSafeInteger(wisdom) || !Number.isSafeInteger(deception) ||
      !stealTime(x,sheet,INSIGHT,"Проницательный бой")) return false;
  if (wisdom>deception) markFeatureEffect(x,INSIGHT,"Проницательный бой",60,name.trim());
  return true;
}
export const insightTarget = (c:Character) => c.vitals?.features?.find(f=>f.id===INSIGHT)?.detail;

export function phantomToken(x:Character, sheet:Sheet, name:string) {
  if (!has(sheet,SOULS) || !freeHands(sheet) || !name.trim() || soulTokens(x).length >= sheet.prof.value || economyReason(x,"reaction")) return false;
  spendEconomy(turnMut(x),"reaction","Частица души");
  x.inventory.push({ uid:SOULS+":"+newId(), baseId:null, magicId:null, custom:{name:"Безделушка · " + name.trim(), desc:"Частица души усопшего"},
    qty:1, equipped:false, attuned:false });
  return true;
}

export function phantomPayment(x:Character,sheet:Sheet,id:string,token?:string) {
  const t=turnMut(x);
  if (!has(sheet,id) || t.outsideTurn || (id===WAILS ? !t.once?.["wails-ready"] :
      id===GHOST ? !!economyReason(x,"bonus") : id!==SOULS || !token || !!economyReason(x,"action"))) return false;
  if (token) {
    if (!soulTokens(x).some(i=>i.uid===token)) return false;
    x.inventory=x.inventory.filter(i=>i.uid!==token);
  } else if (!usePoints(x,sheet,id,1)) return false;
  if (id===WAILS) delete t.once!["wails-ready"];
  if (id===GHOST) {
    spendEconomy(t,"bonus","Призрачная походка");
    markFeatureEffect(x,GHOST,"Призрачная походка",600,"Полёт 10 фт");
  }
  if (id===SOULS) spendEconomy(t,"action","Вопрос духу");
  return true;
}
