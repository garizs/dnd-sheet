import { replica as replicated } from "@garizs/dnd-core/engine/gear";
import { infusionCharges as chargesFor } from "@garizs/dnd-core/engine/gear";
import { sheetBook } from "../sheetBook";
import { z } from "zod";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../character";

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
export const linked=(c:Character,uid:string)=>c.profiles?.artificer?.infusions?.filter(i=>i.uid===uid)??[];
export const steel="battle-smith";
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
export const repeating="infusion-repeating-shot";
export const returning="infusion-returning-weapon";
export const sharpener="infusion-mind-sharpener";
export const infused=(c:Character)=>c.profiles?.artificer?.infusions??[];
export { replicated };
export const infusionCharges = (id:string) => chargesFor(sheetBook(),id);
const bonds=new Set(["repeating-shot","enhanced-arcane-focus","armor-of-magical-strength","radiant-weapon",
  "resistant-armor","repulsion-shield","spell-refueling-ring","boots-of-the-winding-path","helm-of-awareness","arcane-propulsion-armor"]);
export function needsLink(c:Character,id:string){
  const copy=replicated(id);
  return copy ? !!catalogFor(c).magicItems[copy]?.attune : bonds.has(id.replace(/^infusion-/,""));
}
export const activeInfusion=(c:Character,i:Infusion)=>!holder(c,i.uid) && (!needsLink(c,i.id)||!!i.linked);
export const infusedWith=(c:Character,uid:string,id:string)=>linked(c,uid).some(i=>i.id===id&&activeInfusion(c,i));
export const ownLinks=(c:Character)=>infused(c).filter(i=>i.linked&&!holder(c,i.uid));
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
