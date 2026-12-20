import { actCards, type ActCard } from "../acts";
import type { Character } from "../character";
import { derive, type Sheet } from "../derive";
import { actsFor } from "../../data/personal";
import { positiveAmount } from "../combat";
import { spendResources } from "../resources";
import { economyReason, spendEconomy, turnMut } from "../turn";
import { GUIDE, INSPIRE, SACRED, SOUL, UNDYING, VOW, active, note } from "./paladin";

export const HANDS = "lay-on-hands";
export const SENSE = "divine-sense";
export const GUARD = "fighting-style-protection";
export const DUPLICATE = "treachery-duplicate";
export const REDIRECT = "crown-divine-allegiance";
export const RETALIATE = "redemption-channel-divinity#1";
export const TURN = "channel-divinity-turn-the-unholy";
export const cost = (card: ActCard) => card.cost && "res" in card.cost ? card.cost : undefined;
export const available = (sheet: Sheet,id: string) => {
  const row = sheet.resources.find(r => r.id === id);
  return row ? Math.max(0,row.max-row.used) : 0;
};
export const classDC = (s: Sheet) => s.casting.find(c => c.classId === "paladin")?.dc.value ?? 8 + s.prof.value + s.mods.cha;
export function paladinReason(card: ActCard,c: Character,sheet: Sheet) {
  if (card.key === SENSE && !cost(card)?.max) {
    const penalty = Math.abs(sheet.mods.cha);
    return penalty > 1 ? "1 − " + penalty + " < 0 · доступно 0 применений" : "1 − 1 = 0 применений";
  }
  if (card.key === GUARD && !sheet.items.some(({item,base}) => item.equipped && base?.armor?.cat === "shield"))
    return "Сначала наденьте щит";
  if (card.key === SACRED && !sheet.attacks.some(a => c.inventory.some(i => i.uid === a.uid && i.equipped)))
    return "Нужно оружие в руке";
  if (card.id === GUIDE) return "Доступно после броска атаки, до решения о попадании";
  if (card.key === INSPIRE) return "Доступно сразу после урона Божественной карой";
  if (card.key === SOUL) return active(c,VOW) ? "Выберите цель Обета и оружие в Бою" : "Нужен действующий Обет вражды";
  if (card.id === UNDYING+"#0") return "При падении до 0 хитов без мгновенной смерти выберите «Бессмертный страж» до принятия урона";
  if (card.key === HANDS && card.id.endsWith("#0") && available(sheet,HANDS) > 0) return economyReason(c,card.economy);
}

export function oathCards(c: Character,sheet: Sheet) {
  return actCards(c,sheet,actsFor(c)).filter(card =>
    sheet.features.some(f => f.classId === "paladin" && f.feature.id === card.key) &&
    ["channel-divinity-paladin","channel-divinity"].includes(cost(card)?.res ?? ""));
}

/** All costs are checked together. A stale action cannot spend a newly gained use
 * or switch to another card with the same resource. */
export function pay(c: Character, sheet: Sheet, expected: ActCard, n = cost(expected)?.n ?? 0) {
  const card = actCards(c,derive(c),actsFor(c)).find(a => a.id === expected.id);
  if (!card || card.economy === "passive" || economyReason(c,card.economy)) return false;
  const price = cost(card);
  if (price?.res !== cost(expected)?.res || (card.key !== HANDS && (price?.n ?? 0) !== n)) return false;
  if (card.key===HANDS && card.id.endsWith("#1") && n%5!==0) return false;
  if (price && (!Number.isSafeInteger(n) || n <= 0 || !spendResources(c,sheet,{[price.res]:n}))) return false;
  spendEconomy(turnMut(c),card.economy,card.name);
  return true;
}

export function handsQuote(left: number, amount: string, missing?: number, afflictions?: string[]) {
  const n = afflictions ? 5*afflictions.length : positiveAmount(amount);
  const reason = !n ? afflictions ? "Выберите болезнь или яд" : "Укажите целое число больше нуля"
    : n > left ? "В запасе осталось " + left
    : !afflictions && missing !== undefined && n > missing ? "Не хватает только " + missing + " хитов" : "";
  return { n, reason, after: left - n };
}
export function nimbusDamage(c: Character,distance: number) {
  if (!active(c,"holy-nimbus") || !Number.isFinite(distance) || distance < 0 || distance > 30) return false;
  note(c,"Святой нимб · начало хода врага · " + distance + " фт · 10 излучением");
  return true;
}

export type Grant = { target: string; amount: number; distance: number };
export function distributionReason(rows: Grant[], total: number) {
  if (!rows.length || rows.some(r => !r.target.trim() || !Number.isSafeInteger(r.amount) || r.amount <= 0))
    return "Укажите имя и целое число временных хитов";
  if (rows.some(r => !Number.isFinite(r.distance) || r.distance < 0 || r.distance > 30)) return "Нужна цель в 30 фт";
  if (new Set(rows.map(r => r.target.trim().toLowerCase())).size !== rows.length) return "Для каждой цели нужна одна сумма";
  if (rows.reduce((sum,r) => sum + r.amount,0) > total) return "Можно раздать не больше " + total;
  return "";
}
