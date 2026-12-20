import { calc, type Sheet } from "@garizs/dnd-core/derive";
import type { Character } from "../character";
import { catalogFor } from "../../data/personal";
import { gearItem, removeGear } from "../itemGear";
import type { PaidDamage } from "../pendingAttack";
import { spendResources, spendResourceSlot } from "../resources";
import { attackStep, economyReason, markOnce, spendEconomy, turnMut, turnOf } from "../turn";
import { blockedTurn } from "../vitals";
import { dice } from "../dice";
import { getLevel, profile, ownPowers, profileEvent } from "./powers";

export const BLADE="pact-of-the-blade";
export const THIRST="eldritch-invocation-thirsting-blade";
export const SMITE="eldritch-smite";
export const CHAIN="pact-of-the-chain";
export const TALISMAN="pact-of-the-talisman";
export const PROTECT="protection-of-the-talisman";
const owns=(c:Character,id:string)=>getLevel(c,"warlock")>=3 && c.choices["pact-boon"]?.includes(id);
const knows=(s:Sheet,id:string)=>s.features.some(f=>f.feature.id===id);

export function onlyThirst(c:Character,sheet:Sheet) {
  return owns(c,BLADE) && knows(sheet,THIRST) && getLevel(c,"fighter")<5 &&
    !sheet.features.some(f=>/(^|-)extra-attack(-\d)?$/.test(f.feature.id));
}

export function adjustPact(c:Character,sheet:Sheet) {
  const uid=profile(c).blade;
  const attack=uid && owns(c,BLADE) && sheet.attacks.find(a=>a.uid===uid);
  if (onlyThirst(c,sheet) && (!attack || (turnOf(c).attacks && turnOf(c).once?.["attack:other-weapon"])))
    sheet.attacksPerAction=1;
  if (!attack) return;
  if (!attack.proficient) {
    attack.toHit = calc([...attack.toHit.parts,{label:"Оружие договора · мастерство",value:sheet.prof.value}]);
    attack.proficient=true;
  }
  attack.magical=true;
  attack.notes.push("Оружие договора");
}

/** Only equipment issued by this action can vanish when replaced. */
export function createPactBlade(c:Character,baseId:string,freeHand:boolean) {
  const weapon=catalogFor(c).equipment[baseId];
  if (!owns(c,BLADE) || !freeHand || !weapon || weapon.weapon?.range!=="melee" ||
    economyReason(c,"action") || c.pendingAttack || c.pendingSpell) return;
  const p=ownPowers(c);
  if (p.blade?.startsWith("pact:") && c.inventory.some(i=>i.uid===p.blade && !i.magicId && i.qty===1)) removeGear(c,p.blade);
  const item=gearItem(baseId);
  item.uid="pact:"+item.uid;
  item.equipped=true;
  item.notes="Оружие договора";
  p.blade=item.uid;
  c.inventory.push(item);
  spendEconomy(turnMut(c),"action","Оружие договора · "+weapon.name);
  profileEvent(c,BLADE,"Оружие договора",weapon.name+" · магическое, с владением");
  return weapon.name;
}

export function pactSmite(c:Character,s:Sheet,uid:string,damage:PaidDamage) {
  if (!owns(c,BLADE) || !knows(s,SMITE) || getLevel(c,"warlock")<5 || uid!==profile(c).blade ||
      !c.inventory.some(i=>i.uid===uid && i.equipped) || turnOf(c).once?.[SMITE] || !s.pact) return false;
  const level=s.pact.level;
  if (!spendResourceSlot(c,s,{source:"pact",level,left:s.pact.count-c.pactUsed})) return false;
  markOnce(turnMut(c),SMITE);
  damage.extra.push({label:"Мистическая кара",expr:dice(level+1,8),type:"force"});
  profileEvent(c,SMITE,"Мистическая кара",(level+1)+"к8 силовым полем · цель не больше Огромной можно сбить с ног");
  return true;
}

export function talismanBonus(c:Character,sheet:Sheet,id:string,kind:string,failed:boolean,face:number) {
  if (!owns(c,TALISMAN) || !failed || profile(c).talismanHolder || !Number.isInteger(face) || face<1 || face>4 ||
    (id===TALISMAN ? kind!=="check" : id!==PROTECT || kind!=="save") || !spendResources(c,sheet,{[id]:1})) return false;
  profileEvent(c,TALISMAN,id===PROTECT?"Защита талисмана":"Договор талисмана","к4 · +"+face);
  return true;
}

// A reaction belongs to the familiar. Passing the owner's turn must not
// refresh it. Only a declared familiar turn or rest does so.
export function giveAttack(c:Character,sheet:Sheet) {
  const pet=profile(c).familiar;
  if (!owns(c,CHAIN) || !pet || pet.choosing || pet.reacted || c.pendingAttack || c.pendingSpell ||
      blockedTurn(c) || turnOf(c).outsideTurn) return false;
  const old=turnOf(c);
  const draft={...old,pool:null};
  const step=attackStep(draft,sheet.attacksPerAction,"weapon");
  if (step.from!=="action") return false;
  c.turn={...draft,pool:old.pool};
  pet.reacted=true;
  profileEvent(c,CHAIN,"Передача атаки",pet.form+" · реакция фамильяра за атаку "+step.n+" из "+step.of);
  return true;
}
