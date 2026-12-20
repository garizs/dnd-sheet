import type { Character } from "./character";
import type { AllyGift } from "./resources";
import { economyReason, spendEconomy, turnMut } from "./turn";
import { replaceTemp } from "./vitals";
import { flat } from "./dice";
import type { PaidDamage } from "./pendingAttack";

export type GiftRoll = "check" | "attack" | "save";
export function currentGift(c:Character, gift:AllyGift) {
  const live = c.resourceEffects?.ally;
  if (!live || live.source !== gift.source || live.die !== gift.die || live.result ||
      live.expires !== gift.expires || live.expires <= (c.vitals?.elapsed ?? 0) ||
      live.mote?.dc !== gift.mote?.dc || live.mote?.charisma !== gift.mote?.charisma ||
      !!live.valor !== !!gift.valor || !!live.unfailing !== !!gift.unfailing) return;
  return live;
}

export const validGiftFace = (gift: AllyGift, n:number) => Number.isInteger(n) && n>=1 && n<=gift.die;
export function spendCombatGift(c:Character,gift:AllyGift,face:number,damage?:PaidDamage) {
  if (!currentGift(c,gift)?.valor || !validGiftFace(gift,face)) return false;
  if (damage) {
    damage.extra.push({label:"Боевое вдохновение · "+gift.source,expr:flat(face),type:damage.type});
  } else {
    if (economyReason(c,"reaction")) return false;
    spendEconomy(turnMut(c),"reaction","Боевое вдохновение · КД +"+face+" против одной атаки");
  }
  delete c.resourceEffects!.ally;
  return true;
}

export function giftBonus(c:Character, gift: AllyGift, kind:GiftRoll, total:number, face:number):string|undefined {
  const live=currentGift(c,gift);
  if (!live || !validGiftFace(live,face) || !Number.isFinite(total)) return;
  let label = "Вдохновение · " + live.source + " · к" + live.die;
  if (live.mote && kind==="attack")
    label += " · цель и выбранные существа в 5 фт от неё — ТЕЛ Сл "+live.mote.dc+", при провале "+face+" звуком";
  if (live.mote && kind==="save") {
    const hp = Math.max(1,face+live.mote.charisma);
    if (hp>c.hp.temp) {
      replaceTemp(c,hp);
      label += " · "+hp+" временных хитов";
    } else label += " · сохранены прежние "+c.hp.temp+" временных хитов";
  }
  if (live.unfailing) live.result={before:total,face};
  else delete c.resourceEffects!.ally;
  return label;
}
