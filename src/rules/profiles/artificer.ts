import { z } from "zod";
import { calc, inventoryName, itemBase, type Rules, type Sheet } from "@garizs/dnd-core/derive";
import { catalogFor } from "../../data/personal";
import { ITEM_BASE_WEAPON } from "../itemEffects";
import type { Character, InvItem } from "../character";
import type { SpellDraft } from "../pendingSpell";
import type { SpellResult } from "../spellcalc";
import { dice, add, flat, formatMod } from "../dice";

const id = z.string().min(1).max(180);
const text = z.string().trim().min(1).max(96);
const pool = z.number().int().min(0).max(10000);
const infusion = z.object({
  uid:id, id:id, part:z.enum(["armor","boots","helmet","weapon"]).optional(),
  linked:z.boolean().optional(), charges:pool.optional(), light:z.boolean().optional(),
  resistance:id.optional(), allyInt:z.number().int().min(-5).max(10).optional(), allyReaction:z.boolean().optional(),
}).strict();
const stored = z.object({uid:id, spell:id, max:pool, left:pool, holderConcentrating:z.boolean().optional()}).strict();
const turret = z.object({mode:z.enum(["fire","force","protect"]), hp:pool, expires:z.number().int().nonnegative().safe(),
  uid:id.optional(), distance:pool.optional()}).strict();
const state = z.object({
  tinkering:z.array(z.object({uid:id,mode:z.enum(["light","record","sound","picture"]),text:z.string().max(180)}).strict()).max(12).optional(),
  tools:id.optional(),
  infusions:z.array(infusion).max(8).optional(), holders:z.record(id,text).optional(), stored:stored.optional(),
  armor:id.optional(), model:z.enum(["guardian","infiltrator"]).optional(),
  field:id.optional(), shine:z.enum(["pending","selected","rolling"]).optional(),
  elixirs:z.array(z.object({uid:id, kind:z.number().int().min(1).max(6)}).strict()).max(80).optional(),
  reagents:z.object({target:z.string().max(80),bonus:z.number().int().min(-5).max(15)}).strict().optional(),
  cannons:z.array(turret).max(2).optional(), firearm:id.optional(),
  healing:z.number().int().min(2).max(4).optional(),
  events:z.array(z.string().max(280)).max(48).optional(),
}).strict();

export type ArtificerState=z.infer<typeof state>;
export type Infusion=z.infer<typeof infusion>;
export const isArtificerState=(value:unknown):value is ArtificerState=>state.safeParse(value).success;
export const artisan=(c:Character):ArtificerState => (c.profiles ??= {}).artificer ??= {};
export const artLevel=(c:Character)=>c.classes.find(k=>k.classId==="artificer")?.level??0;
export const artSub=(c:Character)=>c.classes.find(k=>k.classId==="artificer")?.subclassId;
export const artKnown=(c:Character)=>c.choices["artificer-infuse-item"]??[];
export const holder=(c:Character,uid:string)=>c.profiles?.artificer?.holders?.[uid];
export const carriedBySelf=(c:Character,item:InvItem)=>item.qty>0&&!holder(c,item.uid)&&!c.profiles?.divine?.ground?.includes(item.uid);
export const alchemy=(c:Character)=>artSub(c)==="alchemist"&&artLevel(c)>=3&&c.inventory.some(i=>i.baseId==="alchemists-supplies"&&carriedBySelf(c,i));
export const focusItems=(c:Character)=>c.inventory.filter(i=>carriedBySelf(c,i)&&/staff|wand|rod/.test(i.baseId??""));
const relevantEffect=(c:Character,r:SpellResult)=>r.effects.find(e=>artSub(c)==="alchemist"
  ? e.kind==="heal"||e.kind==="damage"&&["acid","fire","necrotic","poison"].includes(e.type??"")
  : e.kind==="damage");
export function artificerFocus(c:Character,r:SpellResult,d:SpellDraft):string|undefined {
  if(d.classId!=="artificer"||artLevel(c)<5||d.repeat||!relevantEffect(c,r)) return;
  if(alchemy(c)) return "Через инструменты алхимика · ИНТ (минимум +1) к одному броску";
  if(artSub(c)==="artillerist"&&focusItems(c).some(i=>i.uid===c.profiles?.artificer?.firearm))
    return "Через магическое огнестрельное оружие · +1к8 к одному броску урона";
}
export function applyArtificerSpells(c:Character,sheet:Sheet,r:SpellResult,d:SpellDraft):void {
  if(!d.artificerFocus||!artificerFocus(c,r,d)) return;
  const effect=relevantEffect(c,r)!;
  if(artSub(c)==="alchemist") {
    const bonus=Math.max(1,sheet.mods.int);
    effect.expr=add(effect.expr,flat(bonus));
    effect.parts.push("+"+bonus+" · Учёный алхимик, ИНТ");
  } else {
    effect.expr=add(effect.expr,dice(1,8));
    effect.parts.push("+1к8 · Магическое огнестрельное оружие");
  }
}
export const linked=(c:Character,uid:string)=>c.profiles?.artificer?.infusions?.filter(i=>i.uid===uid)??[];
export const infusionArt=(id:string)=>"feature:"+id;
export const steel="battle-smith";
export const gauntlet="armorer-thunder-gauntlets";
export const launcher="armorer-lightning-launcher";
export const field="defensive-field";
export const pull="armorer-guardian-pull";
export const model="armorer-armor-model";
export const perfected="armorer-perfected-armor";
export const armorMode=(c:Character)=>{
  const s=c.profiles?.artificer;
  return s?.armor&&artSub(c)==="armorer"&&artLevel(c)>=3&&c.inventory.some(i=>i.uid===s.armor&&i.equipped)?s.model:undefined;
};
export function clearField(c:Character) {
  const s=c.profiles?.artificer;
  if(!s?.field||s.field===s.armor&&armorMode(c)==="guardian") return;
  c.hp.temp=0;
  delete s.field;
}
export function freeHand(c:Character) {
  const cat=catalogFor(c);
  return c.inventory.filter(it=>it.equipped).reduce((n,it)=>{
    const base=itemBase(it,cat,ITEM_BASE_WEAPON);
    return n+(base?.armor?.cat==="shield"?1:base?.weapon?it.twoHanded||base.weapon.props.includes("two-handed")?2:1:0);
  },0)<2;
}
export const repeating="infusion-repeating-shot";
export const returning="infusion-returning-weapon";
export const sharpener="infusion-mind-sharpener";
export const infused=(c:Character)=>c.profiles?.artificer?.infusions??[];
export const replicated=(id:string)=>id.startsWith("infusion-replicate-") ?
  id.slice("infusion-replicate-".length).replace("belt-of-hill-giant-strength","belt-of-giant-strength-hill")
    .replace("quiver-of-ehlonna","efficient-quiver") : undefined;
const bonds=new Set(["repeating-shot","enhanced-arcane-focus","armor-of-magical-strength","radiant-weapon",
  "resistant-armor","repulsion-shield","spell-refueling-ring","boots-of-the-winding-path","helm-of-awareness","arcane-propulsion-armor"]);
export function needsLink(c:Character,id:string){
  const copy=replicated(id);
  return copy ? !!catalogFor(c).magicItems[copy]?.attune : bonds.has(id.replace(/^infusion-/,""));
}
export const activeInfusion=(c:Character,i:Infusion)=>!holder(c,i.uid) && (!needsLink(c,i.id)||!!i.linked);
export const infusedWith=(c:Character,uid:string,id:string)=>linked(c,uid).some(i=>i.id===id&&activeInfusion(c,i));
export const ownLinks=(c:Character)=>infused(c).filter(i=>i.linked&&!holder(c,i.uid));
export function gearAdvantages(c:Character,initiative:boolean,skillId?:string):string[] {
  const s=c.profiles?.artificer;
  if(!s) return [];
  if(initiative&&c.inventory.some(i=>i.equipped&&infusedWith(c,i.uid,"infusion-helm-of-awareness"))) return ["Шлем осведомлённости"];
  if(skillId==="stealth"&&s.model==="infiltrator"&&c.inventory.some(i=>i.uid===s.armor&&i.equipped)) return ["Лазутчик"];
  return [];
}
export function artEvent(c:Character,msg:string){
  const s=artisan(c);
  s.events=[msg.slice(0,280),...(s.events??[])].slice(0,48);
}
export function artLimit(c:Character) {
  const level=artLevel(c);
  const cs=catalogFor(c).classes.artificer?.levels[level-1]?.cs;
  const base=Number(cs?.infused_items??0);
  const known=Number(cs?.infusions_known??0);
  const extra=level>=9&&artSub(c)==="armorer"&&c.profiles?.artificer?.armor ? 2:0;
  return {known,base,extra,max:base+extra};
}
export function clearForgottenInfusions(c:Character){
  const old=infused(c);
  if (!old.length) return;
  const cat=catalogFor(c);
  artisan(c).infusions=old.filter(i=>{
    if (artKnown(c).includes(i.id)&&artLevel(c)>=(cat.features[i.id]?.level??2)) return true;
    artEvent(c,`Прекращена инфузия · ${cat.features[i.id]?.name??i.id}`);
    return false;
  });
}
export function giveGear(c:Character,item:InvItem,to:string){
  const s=artisan(c);
  const holders=s.holders??={};
  const owner=to.trim().slice(0,96);
  if ((holders[item.uid]??"")===owner) return;
  if(owner) holders[item.uid]=owner;
  else delete holders[item.uid];
  item.equipped=false;
  clearField(c);
  item.attuned=false;
  delete item.offHand;
  delete item.twoHanded;
  for(const i of linked(c,item.uid)) { delete i.linked; delete i.allyReaction; delete i.allyInt; }
  artEvent(c,owner?`Передача · ${owner}`:"Возвращено владельцу");
}
export function infusionCharges(id:string) {
  if (id==="infusion-armor-of-magical-strength") return 6;
  if ([sharpener,"infusion-radiant-weapon","infusion-repulsion-shield"].includes(id)) return 4;
  if (id==="infusion-spell-refueling-ring") return 1;
  return 0;
}

/** Core's general attackAbility effect has no predicate for magical weapons.
 * Restrict only this class feature, then project the chosen ability per copy. */
export function artificerRules(c:Character,rules:Rules):Rules {
  if (artSub(c)!==steel || artLevel(c)<3) return rules;
  const cat=rules.catalog;
  const key="battle-smith-battle-ready";
  const feature=cat.features[key];
  if(!feature) return rules;
  const next={...feature,effects:feature.effects?.filter(e=>e.k!=="attackAbility")};
  return {...rules,catalog:{...cat,features:{...cat.features,[key]:next}}};
}

export function artificerInputs(c:Character):Character {
  if (!artLevel(c)) return c;
  const cat=catalogFor(c);
  const smith=artSub(c)===steel && artLevel(c)>=3;
  const bonus=artLevel(c)>=10 ? 2:1;
  const inventory=c.inventory.map(item=>{
    if(holder(c,item.uid)) return {...item,equipped:false,attuned:false};
    const actual=linked(c,item.uid).filter(i=>activeInfusion(c,i));
    if(!actual.length&&!smith) return item;
    const w=itemBase(item,cat,ITEM_BASE_WEAPON)?.weapon;
    const copy={...item,stats:{...item.stats}};
    if(actual.length) copy.stats.magical=true;
    for(const i of actual) {
      const magic=replicated(i.id);
      if(magic&&cat.magicItems[magic]) {
        copy.magicId=magic;
        copy.attuned=!!i.linked;
      }
      if(w&&["infusion-enhanced-weapon",returning,repeating,"infusion-radiant-weapon"].includes(i.id)){
        const n=i.id==="infusion-enhanced-weapon"?bonus:1;
        copy.stats.magical=true;
        copy.stats.attackBonus=(copy.stats.attackBonus??0)+n;
        copy.stats.damageBonus=(copy.stats.damageBonus??0)+n;
      }
    }
    if (smith&&w&&!copy.stats.ability&&(copy.stats.magical??!!item.magicId)) copy.stats.ability="int";
    return copy;
  });
  return {...c,inventory};
}

export function adjustArtificer(c:Character,sheet:Sheet):Sheet {
  const level=artLevel(c);
  if(!level) return sheet;
  const cat=catalogFor(c);
  const st=c.profiles?.artificer;
  const active=infused(c).filter(i=>activeInfusion(c,i)&&c.inventory.some(it=>it.uid===i.uid&&it.equipped));
  // Keep a user-entered AC modifier on the item. Each active infusion gets its
  // own source in the same calculation, using only the actual armour and shield.
  const worn=[
    sheet.items.find(x=>x.item.equipped&&x.base?.armor&&x.base.armor.cat!=="shield"),
    sheet.items.find(x=>x.item.equipped&&x.base?.armor?.cat==="shield"),
  ];
  for(const i of active){
    if(i.id!=="infusion-enhanced-defense"&&i.id!=="infusion-repulsion-shield")continue;
    const slot=worn.find(x=>x?.item.uid===i.uid);
    if(!slot||slot.magic?.attune&&!slot.item.attuned)continue;
    const label=cat.features[i.id].name+" · "+inventoryName(slot.item,cat);
    const value=i.id==="infusion-enhanced-defense"&&level>=10?2:1;
    sheet.ac=calc([...sheet.ac.parts,{label,value}]);
  }
  const restored=sheet.items.map(x=>{
    const it=c.inventory.find(i=>i.uid===x.item.uid)??x.item;
    return {item:it,base:itemBase(it,cat,ITEM_BASE_WEAPON),magic:it.magicId?cat.magicItems[it.magicId]??null:null};
  });
  sheet.items=restored;
  // Both counts belong to the actual object. A catalogue resource cannot
  // reconstruct charges after a handoff or a rest without re-creation.
  sheet.resources=sheet.resources.filter(r=>{
    if(r.id==="spell-storing-item") {
      if(!st?.stored) return false;
      r.max=st.stored.max;r.used=r.max-st.stored.left;
    }
    if(r.id==="experimental-elixir") {
      const count=st?.elixirs?.length??0;
      r.max=Math.max(r.max,count);r.used=r.max-count;
    }
    return true;
  });
  if(c.vitals?.features?.some(f=>f.id==="elixir-3")) sheet.ac=calc([...sheet.ac.parts,{label:"Устойчивость · эликсир",value:1}]);
  if(c.vitals?.features?.some(f=>f.id==="elixir-2")){
    sheet.speed=calc([...sheet.speed.parts,{label:"Стремительность · эликсир",value:10}]);
    sheet.walkBeforeExhaustion+=10;
  }
  sheet.attuned=restored.filter(x=>x.item.attuned&&x.magic?.attune).length+ownLinks(c).length;
  if(level>=20&&sheet.attuned) {
    const soul={label:"Душа изобретения",value:sheet.attuned};
    for(const save of Object.values(sheet.saves)) save.calc=calc([...save.calc.parts,soul]);
    sheet.deathSave=calc([...sheet.deathSave.parts,soul]);
  }
  const wearing=(id:string)=>active.some(i=>i.id===id);
  if(artSub(c)==="alchemist"&&level>=15) sheet.resists=[...new Set([...sheet.resists,"acid","poison"])];
  if(wearing("infusion-enhanced-arcane-focus")){
    const part={label:"Улучшенная фокусировка",value:level>=10?2:1};
    sheet.spellAttackBonusItems+=part.value;
    for(const cast of sheet.casting) cast.attack=calc([...cast.attack.parts,part]);
  }
  for(const i of active) if(i.resistance && !sheet.resists.includes(i.resistance)) sheet.resists.push(i.resistance);
  if(wearing("infusion-arcane-propulsion-armor")){
    sheet.speed=calc([...sheet.speed.parts,{label:"Движимый магией доспех",value:5}]);
    sheet.walkBeforeExhaustion+=5;
    if(freeHand(c)) {
      const ability=artSub(c)===steel&&sheet.mods.int>sheet.mods.str?"int":"str";
      const m=sheet.mods[ability];
      sheet.attacks.push({uid:"infusion-arcane-propulsion-armor",name:"Движимая магией рукавица",range:"5 фт · бросок 20/60 фт",
        melee:true,reach:5,ranged:{normal:20,long:60},proficient:true,ability,toHit:calc([{label:"Бонус мастерства",value:sheet.prof.value},
          {label:ability==="int"?"ИНТ":"СИЛ",value:m}]),damage:add(dice(1,8),flat(m)),damageType:"force",
        damageParts:["1к8",formatMod(m)],extra:[],props:["thrown"],notes:["После метания возвращается в руку."],magical:true,critFrom:20});
    }
  }
  const armor=st?.armor&&restored.find(x=>x.item.uid===st.armor&&x.item.equipped);
  if(artSub(c)==="armorer"&&armor&&level>=3) {
    const stealth=st?.model==="infiltrator";
    if(!stealth&&!freeHand(c)) return sheet;
    const enhancement=active.find(i=>i.uid===st?.armor&&i.part==="weapon"&&i.id==="infusion-enhanced-weapon");
    const extra=enhancement?(level>=10?2:1):0;
    const mod=sheet.mods.int+extra;
    const type=stealth?"lightning":"thunder";
    const name=stealth?"Метатель молний":"Громовые перчатки";
    const toHit=calc([{label:"Бонус мастерства",value:sheet.prof.value},{label:"ИНТ",value:sheet.mods.int},
      ...(extra?[{label:"Улучшенное оружие",value:extra}]:[])]);
    const die=stealth?6:8;
    sheet.attacks.unshift({ uid:stealth?launcher:gauntlet,name,range:stealth?"90/300 фт":"5 фт",
      ...(stealth?{ranged:{normal:90,long:300}}:{reach:5}),melee:!stealth,proficient:true,ability:"int",toHit,
      damage:add(dice(1,die),flat(mod)),damageType:type,damageParts:[`1к${die}`,formatMod(mod)],
      extra:[],props:[],notes:[],magical:true,critFrom:20 });
    if(stealth){
      sheet.speed=calc([...sheet.speed.parts,{label:"Лазутчик",value:5}]);
      sheet.walkBeforeExhaustion+=5;
    }
  }
  return sheet;
}
