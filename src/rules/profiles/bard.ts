import type { Character } from "../character";
import { calc, type Sheet } from "@garizs/dnd-core/derive";
import { speedAfterExhaustion } from "@garizs/dnd-core/character";
import { profile, ownPowers, trained, getLevel, profileEvent } from "./powers";
import { BARD, spendResourceSlot, spendResources, type ResourceSlot } from "../resources";
import { economyReason, turnMut, markOnce, spendEconomy, turnOf } from "../turn";
import { flat, dice } from "../dice";
import type { PaidDamage } from "../pendingAttack";
import { grantedChoices, pickedGrants } from "../featureOptions";

export const WORDS = "college-of-eloquence-unsettling-words";
export const CREATION = "college-of-creation-performance-of-creation";
export const FLOURISH = "swords-blade-flourish";
export const WHISPERS = "whispers-psychic-blades";
export const MANTLE = "glamour-mantle-of-inspiration";
export const BATTLE_MAGIC = "valor-battle-magic";

/** Regular Magical Secrets occupy known-spell places even when a cantrip was chosen.
 * Additional Magical Secrets of Lore sit outside that limit. */
export function bardSecrets(c:Character, sheet:Sheet) {
  let bonus = 0, known = 0, places = 0;
  for (const {feature,classId} of sheet.features) {
    if (classId !== "bard") continue;
    const extra = feature.id === "additional-magical-secrets";
    if (!extra && !/^magical-secrets-[123]$/.test(feature.id)) continue;
    for (const grant of grantedChoices(feature)) {
      const count = pickedGrants(c,grant).length;
      if (extra) bonus+=count;
      else { known+=count; places+=grant.count; }
    }
  }
  return {bonus,known,places};
}

export function onBardTurn(c: Character) {
  const p = c.profiles?.powers;
  if (!p) return;
  delete p.battleMagic;
  delete p.unsettled;
  delete p.flourish;
  if (p.creation && p.creation.expires <= (c.vitals?.elapsed ?? 0)) delete p.creation;
}
export function bardSpellCast(c: Character, classId: string, economy: string) {
  if (classId === "bard" && economy === "action" && trained(c, "valor", 14) && !c.turn?.outsideTurn) {
    ownPowers(c).battleMagic = true;
  }
}
export function applyBardAC(c: Character, sheet: Sheet): Sheet {
  if (trained(c,"swords",3) && c.turn?.once?.[FLOURISH + ":speed"] && !c.turn?.outsideTurn && sheet.speed.value > 0) {
    sheet.speed = calc([...sheet.speed.parts, {label:"Цветение клинков", value:speedAfterExhaustion(10,c.exhaustion)}]);
    sheet.actVars.walk = sheet.speed.value;
  }
  const ac = profile(c).flourish;
  if (!ac || !trained(c, "swords", 3)) return sheet;
  return { ...sheet, ac: calc([...sheet.ac.parts, {label:"Оборонительное цветение",value:ac}]) };
}

export const inspirationDie = (sheet: Sheet) => Number(sheet.resources.find(x => x.id === BARD)?.die?.slice(1) ?? 0);
export const mantleHp = (level:number) => level >= 15 ? 14 : level >= 10 ? 11 : level >= 5 ? 8 : 5;
export const creationSize = (level:number) => level >= 14 ? 2 : level >= 6 ? 1 : 0;
export const whisperDice = (level:number) => level >= 15 ? 8 : level >= 10 ? 5 : level >= 5 ? 3 : 2;
export const canUseCreation = (level:number,size:number,gold:number) =>
  Number.isSafeInteger(size) && size >= 0 && size <= creationSize(level) &&
  Number.isSafeInteger(gold) && gold >= 0 && (level >= 14 || gold <= level * 20);

const validTarget = (name:string, distance:number, max=60) => !!name.trim() && name.length <= 100 &&
  Number.isSafeInteger(distance) && distance >= 0 && distance <= max;
const faceOK = (n:number, sides:number) => Number.isSafeInteger(n) && n >= 1 && n <= sides;
type Recipient = {name:string;distance:number;see:boolean;move:boolean};
export type BardChoice =
  | {key:typeof WORDS;name:string;distance:number;see:boolean;face:number}
  | {key:typeof MANTLE;targets:Recipient[]}
  | {key:typeof CREATION;name:string;distance:number;support:boolean;cost:number;size:number;slot?:ResourceSlot};

export function bardAction(c:Character, sheet:Sheet, choice:BardChoice) {
  const key = choice.key;
  const level = getLevel(c,"bard");
  const economy = key === CREATION ? "action" : "bonus";
  if (economyReason(c,economy)) return;
  let title:string;
  let detail:string;
  if (key === WORDS) {
    if (!trained(c,"college-of-eloquence",3) || !choice.see || !validTarget(choice.name,choice.distance) ||
        !faceOK(choice.face, inspirationDie(sheet)) || !spendResources(c,sheet,{[BARD]:1})) return;
    ownPowers(c).unsettled = {target:choice.name.trim(),face:choice.face};
    title = "Тревожащие слова";
    detail = choice.name.trim() + " · −" + choice.face + " к следующему спасброску до начала вашего хода";
  } else if (key === MANTLE) {
    const names = choice.targets.map(t=>t.name.trim().toLowerCase());
    const own = choice.targets[names.indexOf(c.name.trim().toLowerCase())];
    if (!trained(c,"glamour",3) || !names.length || names.length > Math.max(1,sheet.mods.cha) ||
        new Set(names).size !== names.length || choice.targets.some(t=>!t.see || !validTarget(t.name,t.distance)) ||
        (own?.move && economyReason(c,"reaction")) || !spendResources(c,sheet,{[BARD]:1})) return;
    const hp = mantleHp(level);
    title = "Мантия вдохновения";
    if (own) {
      c.hp.temp = hp;
      if (c.vitals) delete c.vitals.tempSeconds;
      if (own.move) spendEconomy(turnMut(c),"reaction",title);
    }
    detail = hp + " временных хитов каждому · " + choice.targets.map(t=>t.name.trim() +
      (t.move ? " · движение за реакцию" : " · без движения")).join(", ");
  } else {
    if (!trained(c,"college-of-creation",3) || !choice.support || !validTarget(choice.name,choice.distance,10) ||
        !canUseCreation(level,choice.size,choice.cost)) return;
    const slot = choice.slot;
    if (slot ? slot.level < 2 || !spendResourceSlot(c,sheet,slot) : !spendResources(c,sheet,{[CREATION]:1})) return;
    const p = ownPowers(c);
    const now = c.vitals?.elapsed ?? 0;
    const previous = p.creation && p.creation.expires > now ? p.creation.name : "";
    p.creation = {name:choice.name.trim(),cost:choice.cost,expires:now + 3600 * sheet.prof.value};
    title = "Созидательное выступление";
    detail = [p.creation.name, choice.cost + " зм", sheet.prof.value + " ч",
      slot ? "ячейка " + slot.level + " уровня" : "применение",
      previous && "заменяет «" + previous + "»"].filter(Boolean).join(" · ");
  }
  spendEconomy(turnMut(c),economy,title);
  profileEvent(c,key,title,detail);
  return detail;
}

export const flourishNames = ["Оборонительное","Режущее","Мобильное"];
export function flourishHit(c:Character, sheet:Sheet, damage:PaidDamage,
  option:{type:number;master:boolean;face:number;other?:string;follow?:boolean}) {
  const {type, master, face, other, follow} = option;
  const sides = master ? 6 : inspirationDie(sheet);
  if (!trained(c,"swords",master?14:3) || !flourishNames[type] || !faceOK(face,sides) ||
      turnOf(c).outsideTurn || turnOf(c).once?.[FLOURISH] || (type===2 && follow && economyReason(c,"reaction")) ||
      (!master && !spendResources(c,sheet,{[BARD]:1}))) return false;
  const name = flourishNames[type]+" цветение";
  markOnce(turnMut(c), FLOURISH);
  damage.extra.push({label:name,expr:flat(face),type:damage.type});
  if (type===0) ownPowers(c).flourish = face;
  if (type===2 && follow) spendEconomy(turnMut(c),"reaction",name);
  const detail = type===0 ? "КД +" + face + " до начала следующего хода" :
    type===1 ? other?.trim() && other.trim() + " · " + face + " урона" :
    "оттолкнуть до " + (5+face) + " фт" + (follow ? " · движение за реакцию" : "");
  damage.note = [damage.note, detail].filter(Boolean).join(" · ");
  profileEvent(c,FLOURISH+"#1",name,["к"+sides+" = "+face,"урон +"+face,detail].filter(Boolean).join(" · "));
  return true;
}

export function whisperHit(c:Character, sheet:Sheet, damage:PaidDamage) {
  if (!trained(c,"whispers",3) || turnOf(c).outsideTurn || turnOf(c).once?.[WHISPERS] ||
      !spendResources(c,sheet,{[BARD]:1})) return false;
  markOnce(turnMut(c),WHISPERS);
  const count = whisperDice(getLevel(c,"bard"));
  damage.extra.push({label:"Психические клинки",expr:dice(count,6),type:"psychic"});
  profileEvent(c,WHISPERS,"Психические клинки",count+"к6 психического урона · одна кость вдохновения");
  return true;
}
