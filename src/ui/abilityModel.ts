import type { ActCard } from "../rules/acts";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { invocationMinimum } from "../rules/abilityUse";
import { manualResourceIds, restoresDivineSlot } from "../rules/abilitySlots";
import { actGuidance } from "../rules/manualActs";
import { availableResourceSlots, repeatPayments, type RepeatPayment } from "../rules/resources";
import type { Price } from "./library/model";
import { weaponEffects } from "./library/Mechanics";
import { actEffects } from "../rules/abilityList";
import { sunAttack, sunBolt } from "../rules/attempt";

export function abilityEffects(card:ActCard,sheet:Sheet) {
  const unarmed = card.key === "martial-arts" || card.key === "flurry-of-blows";
  const sun = card.key === sunBolt;
  const strike = sun ? sunAttack(sheet) : unarmed && sheet.attacks.find(a=>a.uid==="unarmed");
  if (strike) {
    const times = sun ? card.economy === "bonus" ? 2 : 1 : card.attacks;
    return weaponEffects(strike).map(effect=>({...effect,times}));
  }
  if (card.id==="quivering-palm#1")
    return actEffects(card).map(e=>({...e,conditional:true,note:"При успехе спасброска"}));
  return actEffects(card);
}

export function alternativePrice(pay: RepeatPayment, c: Character, sheet: Sheet): Price {
  if (!pay.count) return {kind:"free", text:"Без траты"};
  if (pay.slot) return {kind:"slot",level:pay.slot.level,source:pay.slot.source==="pact"?"pact":"ordinary",created:pay.slot.created};
  return {kind:"resource",id:pay.id,n:pay.count,c,sheet};
}

/** The first manifestation is its own charge. The retry is explicitly
 * manual and may use any actual slot, including pact or temporary slots. */
export function manifestationSlots(card:ActCard,c:Character,sheet:Sheet) {
  const k=card.cost;
  if (card.id!=="scribes-manifest-mind#0" || !k || !("res" in k) || k.left>0) return;
  return availableResourceSlots(c,sheet);
}

/** Cost only. The moment of use and the remaining balance are separate data.
 * No selection is made when the actor has more than one payment source. */
export function abilityPrice(card: ActCard,c:Character,sheet:Sheet): Price | undefined {
  const k = card.cost;
  if (!k) return;
  if ("slot" in k) {
    if (card.key==="eldritch-smite")
      return {kind:"slot",level:sheet.pact?.level ?? k.slot,source:"pact",minimum:!sheet.pact};
    return {kind:"slot",level:k.slot,minimum:true};
  }
  // The resource owns its cap and its marker even when payment is unlimited.
  if (k.unlimited) return {kind:"resource",id:k.res,n:k.n,c,sheet};
  if (k.max === 0 || card.key === "arcane-recovery") return;
  if (!k.n) return {kind:"free"};
  if (restoresDivineSlot(card.key)) {
    const ids = manualResourceIds(sheet,k.res,actGuidance[card.id]?.extra);
    return {kind:"all", prices:Array.from(ids,id=>({kind:"resource" as const,id,n:1,c,sheet}))};
  }
  const manual=manifestationSlots(card,c,sheet);
  if (manual) {
    if (!manual.length) return {kind:"slot",level:1,minimum:true};
    if (manual.length>1) return {kind:"choose",text:"Ячейка"};
    const slot=manual[0];
    return {kind:"slot",level:slot.level,source:slot.source==="pact"?"pact":"ordinary",created:slot.created,compact:false};
  }
  if (!k.left || card.id==="soulknife-psionic-power#2") {
    const alternatives=repeatPayments(c,sheet,k.res,card);
    if (alternatives.length > 1) return {kind:"choose",text:"Выбрать"};
    if (alternatives.length===1) return alternativePrice(alternatives[0],c,sheet);
  }
  const unit:Price = {kind:"resource",id:k.res,n:k.n,c,sheet};
  const level=invocationMinimum(card.key);
  return level ? {kind:"all",prices:[unit,{kind:"slot",source:"pact",level:Math.max(level,sheet.pact?.level ?? 0)}]} : unit;
}
