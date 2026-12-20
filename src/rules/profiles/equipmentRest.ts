import { catalogFor } from "../../data/personal";
import { inventoryName, itemBase } from "@garizs/dnd-core/derive";
import type { Sheet } from "@garizs/dnd-core/derive";
import { newId, type Character, type InvItem } from "../character";
import { attuneLimit, isolateCopy, linkedItems } from "../attune";
import { ITEM_BASE_WEAPON } from "../itemEffects";
import { removeVeil } from "./ranger";
import { rollDie } from "../dice";
import { economyReason, spendEconomy, turnMut } from "../turn";
import { artEvent, artKnown, artLevel, artLimit, artSub, artisan, clearForgottenInfusions, holder, infusionCharges,
  infused, linked, needsLink, ownLinks, repeating, replicated, returning, sharpener, type Infusion } from "./artificer";

export interface EquipmentPlan {
  infusions?:Infusion[];
  model?:"guardian"|"infiltrator";
  armor?:string;
  store?:{uid:string; spell:string};
  tools?:string;
  firearm?:string;
  bottles?:number;
  rolls?:number[];
}
export const resistances=["acid","cold","fire","force","lightning","necrotic","poison","psychic","radiant","thunder"];
export const smithTools=(c:Character)=>c.inventory.some(i=>i.baseId==="smiths-tools"&&!holder(c,i.uid));
export const toolsForWork=(c:Character)=>c.inventory.some(i=>!holder(c,i.uid)&&i.baseId&&(i.baseId==="thieves-tools"||
  catalogFor(c).equipment[i.baseId]?.sub==="Artisan's Tools"));
export const focusItems=(c:Character)=>c.inventory.filter(i=>!holder(c,i.uid)&&/staff|wand|rod/.test(i.baseId??""));
export const elixirLimit=(c:Character)=>artLevel(c)>=15?3:artLevel(c)>=6?2:1;
export const vessels=(c:Character)=>c.inventory.filter(i=>["vial","bottle-glass","flask-or-tankard"].includes(i.baseId??"")&&!holder(c,i.uid))
  .flatMap(i=>Array.from({length:Math.min(50,i.qty)},()=>i.uid));
export const alchemy=(c:Character)=>artSub(c)==="alchemist"&&artLevel(c)>=3&&c.inventory.some(i=>i.baseId==="alchemists-supplies"&&!holder(c,i.uid));
export const openVial=(c:Character)=>{
  const available=vessels(c);
  for(const b of c.profiles?.artificer?.elixirs??[]){
    const index=available.indexOf(b.uid);
    if(index!==-1) available.splice(index,1);
  }
  return available[0];
};
export const attuneSpace=(c:Character)=>attuneLimit(c)-linkedItems(c).length-ownLinks(c).length;
export function infusionSlots(c:Character,item:InvItem):Array<Infusion["part"]> {
  if (c.profiles?.artificer?.armor===item.uid&&artLevel(c)>=9&&artSub(c)==="armorer")
    return ["armor","boots","helmet","weapon"];
  return [undefined];
}

export function infusionProblem(c:Character,plan:Infusion):string|undefined {
  const item=c.inventory.find(i=>i.uid===plan.uid);
  if(!item) return "Предмета больше нет.";
  const cat=catalogFor(c);
  const id=plan.id;
  if(!artKnown(c).includes(id)||!cat.features[id]||cat.features[id].level>artLevel(c)) return "Инфузия ещё не изучена.";
  if(holder(c,item.uid)) return "Предмет у союзника.";
  if(item.magicId||item.stats?.magical||item.uid===c.profiles?.divine?.forge||c.profiles?.artificer?.tinkering?.some(t=>t.uid===item.uid))
    return "Уже магический предмет.";
  if(!infusionSlots(c,item).includes(plan.part)) return "Проверьте часть особого доспеха.";
  if(linked(c,item.uid).some(i=>(i.part??"armor")===(plan.part??"armor"))) return "Место уже занято.";
  if(plan.linked&&!needsLink(c,id)) return "Настройка не требуется.";
  const base=itemBase(item,cat,ITEM_BASE_WEAPON);
  const armor=base?.armor&&(!plan.part||plan.part==="armor");
  const shield=base?.armor?.cat==="shield";
  const weapon=!!base?.weapon||plan.part==="weapon";
  const key=item.baseId??"";
  if(replicated(id)) return;
  if(id==="infusion-enhanced-defense") return armor?undefined:"Нужен доспех или щит.";
  if(id==="infusion-repulsion-shield") return shield?undefined:"Нужен щит.";
  if([sharpener,"infusion-armor-of-magical-strength","infusion-resistant-armor","infusion-arcane-propulsion-armor"].includes(id)){
    if(id===sharpener&&key==="robes") return;
    return armor&&!shield?undefined:"Нужен доспех.";
  }
  if(id===repeating) return base?.weapon?.props.includes("ammunition")?undefined:"Нет свойства «Боеприпас».";
  if(id===returning) return base?.weapon?.props.includes("thrown")?undefined:"Нужно метательное оружие.";
  if(id==="infusion-enhanced-weapon"||id==="infusion-radiant-weapon") return weapon?undefined:"Нужно оружие.";
  if(id==="infusion-enhanced-arcane-focus") return /staff|wand|rod/.test(key)?undefined:"Нужен жезл, палочка или посох.";
  if(id==="infusion-boots-of-the-winding-path") return plan.part==="boots"||/boots/.test(key)||item.custom?undefined:"Нужны сапоги.";
  if(id==="infusion-helm-of-awareness") return plan.part==="helmet"||/helm/.test(key)||item.custom?undefined:"Нужен шлем.";
  if(id==="infusion-homunculus-servant") return key==="crystal"||item.custom?undefined:"Нужен камень или кристалл стоимостью от 100 зм.";
  if(id==="infusion-spell-refueling-ring") return key==="signet-ring"||item.custom?undefined:"Нужно кольцо.";
  return "Нет данных об этой инфузии.";
}

export function setInfusion(c:Character,plan:Infusion):string|undefined {
  const error=infusionProblem(c,plan);
  if(error) return error;
  if(plan.id==="infusion-resistant-armor"&&!resistances.includes(plan.resistance??"")) return "Выберите тип сопротивления.";
  const item=c.inventory.find(i=>i.uid===plan.uid)!;
  const list=infused(c).filter(i=>i.id!==plan.id);
  const limit=artLimit(c);
  if(!limit.max) return "Нет мест для инфузии.";
  const normal=list.filter(i=>i.uid!==c.profiles?.artificer?.armor);
  if (plan.uid!==c.profiles?.artificer?.armor&&normal.length>=limit.base&&limit.extra>0)
    return "Дополнительные места предназначены только для особого доспеха.";
  if(list.length>=limit.max) list.shift();
  if(plan.linked&&linkedItems(c).length+list.filter(i=>i.linked&&!holder(c,i.uid)).length>=attuneLimit(c))
    return "Места настройки заняты. Выберите «Позже».";
  isolateCopy(c,item);
  const charges=infusionCharges(plan.id);
  const next={...plan,...(charges?{charges}:{})};
  const cat=catalogFor(c);
  for(const prior of infused(c)) if(!list.includes(prior))
    artEvent(c,`Прекращена инфузия · ${cat.features[prior.id]?.name??prior.id}`);
  artisan(c).infusions=[...list,next];
  artEvent(c,`${cat.features[plan.id].name} · ${inventoryName(item,cat)}${plan.linked?" · настроено":""}`);
}

export function canStore(c:Character,item:InvItem) {
  const base=itemBase(item,catalogFor(c),ITEM_BASE_WEAPON);
  return !holder(c,item.uid)&&!!(base?.weapon||base?.cat==="tools"||linked(c,item.uid).length||/staff|wand|rod/.test(base?.id??""));
}
export function availableStoredSpells(c:Character) {
  return catalogFor(c).spellList.filter(s=>s.classes.includes("artificer")&&[1,2].includes(s.level)&&s.cast==="1 действие")
    .sort((a,b)=>a.level-b.level||a.name.localeCompare(b.name,"ru"));
}

export function rollEquipmentPlan(plan?:EquipmentPlan):EquipmentPlan|undefined {
  return plan?.bottles ? {...plan,rolls:Array.from({length:Math.min(3,plan.bottles)},()=>rollDie(6))} : plan;
}

export function applyEquipmentRest(c:Character,sheet:Sheet,kind:"short"|"long",plan?:EquipmentPlan):string|null{
  const long=kind==="long";
  const ranger=c.profiles?.ranger;
  removeVeil(c);
  if(ranger) {
    delete ranger.prey; delete ranger.first; delete ranger.planar; delete ranger.fey;
    if(c.concentration!=="hunters-mark") delete ranger.transfer;
    else if(ranger.transfer==="wait") ranger.transfer="ready";
  }
  if(long) {
    for(const ally of Object.values(c.companions??{})) {
      if(ally.hp>0) ally.hp=ally.max;
      delete ally.reaction;delete ally.action;delete ally.order;delete ally.phase;
    }
  }
  if(!artLevel(c)) return null;
  clearForgottenInfusions(c);
  const art=artisan(c);
  if(art.cannons) art.cannons=art.cannons.filter(x=>x.expires>(c.vitals?.elapsed??0));
  if(long) {
    delete art.elixirs;
    delete c.used["defender-repairs"];
  }
  if (!plan) return null;
  if(!long&&(plan.infusions?.length||plan.store||plan.bottles)) return "Требуется продолжительный отдых.";
  if(plan.model){
    if(!smithTools(c)) return "Для смены модели нужны инструменты кузнеца.";
    if(artSub(c)!=="armorer"||artLevel(c)<3) return "Нужна специальность Бронник.";
    const armor=c.inventory.find(i=>i.uid===(plan.armor??art.armor));
    const ar=armor&&itemBase(armor,catalogFor(c),ITEM_BASE_WEAPON)?.armor;
    if(!armor||!ar||ar.cat==="shield"||holder(c,armor.uid)) return "Выберите свой доспех.";
    art.armor=armor.uid;
    art.model=plan.model;
    artEvent(c,plan.model==="guardian"?"Модель · Страж":"Модель · Лазутчик");
  }
  for(const i of plan.infusions??[]){
    const problem=setInfusion(c,i);
    if(problem) return problem;
  }
  if(plan.tools){
    const chosen=catalogFor(c).equipment[plan.tools];
    if(artLevel(c)<3||chosen?.sub!=="Artisan's Tools"||!toolsForWork(c))return "Нужен час работы с воровскими или ремесленными инструментами.";
    if(art.tools&&infused(c).some(i=>i.uid===art.tools)) return "Сначала прекратите инфузию старого набора.";
    if(art.tools===art.stored?.uid&&art.tools) return "На прежнем наборе есть запись. Сначала выберите другой предмет для записи.";
    c.inventory=c.inventory.filter(i=>i.uid!==art.tools);
    art.tools=newId();
    c.inventory.push({uid:art.tools,baseId:chosen.id,qty:1,magicId:null,equipped:false,attuned:false,custom:null});
    artEvent(c,"Создано · "+chosen.name);
  }
  if(plan.firearm) {
    if(!long||artLevel(c)<5||artSub(c)!=="artillerist"||!focusItems(c).some(i=>i.uid===plan.firearm)||
        !c.inventory.some(i=>i.baseId==="woodcarvers-tools"&&!holder(c,i.uid))) return "Нужны инструменты резчика и палочка, жезл или посох.";
    art.firearm=plan.firearm;
    artEvent(c,"Магическое огнестрельное оружие · нанесены символы");
  }
  if(plan.store){
    const item=c.inventory.find(i=>i.uid===plan.store!.uid);
    const sp=availableStoredSpells(c).find(s=>s.id===plan.store!.spell);
    if(artLevel(c)<11||!item||!canStore(c,item)||!sp) return "Нужны оружие или фокусировка и заклинание изобретателя I–II за действие.";
    isolateCopy(c,item);
    const max=Math.max(2,sheet.mods.int*2);
    art.stored={...plan.store,max,left:max};
    artEvent(c,`Записано · ${sp.name} · ${max}/${max}`);
  }
  if(plan.bottles) {
    const available=vessels(c);
    if(!alchemy(c)||!Number.isInteger(plan.bottles)||plan.bottles<0||plan.bottles>Math.min(elixirLimit(c),available.length))
      return "Нужны инструменты алхимика и пустые ёмкости.";
    if(plan.rolls){
      if(plan.rolls.length!==plan.bottles||plan.rolls.some(n=>!Number.isInteger(n)||n<1||n>6)) return "Проверьте грани эликсиров.";
      art.elixirs=plan.rolls.map((kind,n)=>({kind,uid:available[n]}));
      artEvent(c,`Эликсиры · грани к6 · ${plan.rolls.join(", ")}`);
    }
  }
  return null;
}

export function canRescue(c:Character,_sheet:Sheet) {
  return artLevel(c)>=20&&infused(c).length>0&&!economyReason(c,"reaction");
}

export function rescue(c:Character,uid:string,id:string) {
  const match=linked(c,uid).find(i=>i.id===id);
  if(!match||artLevel(c)<20||economyReason(c,"reaction")) return false;
  artisan(c).infusions=infused(c).filter(i=>i!==match);
  spendEconomy(turnMut(c),"reaction","Душа изобретения");
  artEvent(c,"Душа изобретения · 1 хит вместо 0");
  return true;
}
