import type { Character } from "./character";
import { derive, type Sheet } from "./derive";
import { resourceSlotPools, slotKey } from "./resourcesSlot";
import { spendResourceSlot, type ResourceSlot } from "./resources";
import { CHANNEL, OATH, sheetMatchesHero } from "./resourcesBase";

export type ManualPool = ResourceSlot & {max:number};
/** Credits live only in the current editor. They are not additional spell slots. */
export type SlotCorrections = Readonly<Record<number,number>>;

/** The printed extra cost in the manual guide still names the oath channel,
 * even after the hero has gained a shared cleric channel. */
export function manualResourceIds(sheet: Sheet, main?: string, extra?: string) {
  const shared = sheet.resources.some(r => r.id === CHANNEL);
  return new Set([extra, main].filter((id): id is string => !!id)
    .map(id => id === OATH && shared ? CHANNEL : id));
}

export const restoresDivineSlot = (key?: string) =>
  key === "paladin-harness-divine-power" || key === "cleric-harness-divine-power";

export function manualPools(c:Character, sheet:Sheet, spent:SlotCorrections, action?:string): ManualPool[] {
  const pools=resourceSlotPools(c,sheet);
  if (restoresDivineSlot(action)) {
    const limit = Math.ceil(sheet.prof.value / 2);
    return pools.filter(pool => !pool.created && pool.level <= limit);
  }
  for (const [key,n] of Object.entries(spent)) {
    const level=Number(key);
    if (!n || !Number.isSafeInteger(n) || n<0 || level<1 || level>5) continue;
    const temporary=pools.find(p=>p.created && p.level===level);
    if (temporary) temporary.max+=n;
    else pools.push({source:"spell",level,created:true,left:0,max:n});
  }
  // Keep a depleted temporary counter next to its regular neighbour for undo.
  return pools.sort((a,b)=>Number(a.source==="pact")-Number(b.source==="pact") ||
    a.level-b.level || Number(!!a.created)-Number(!!b.created));
}

/** One press selects one concrete source. A newly exhausted ordinary bank
 * must never fall through to a temporary slot or a pact slot at the same level. */
export function editManualPool(c:Character, sheet:Sheet, pool:ManualPool, left:number, spent:SlotCorrections, action?:string) {
  if (!sheetMatchesHero(sheet,c) || !Number.isSafeInteger(left) || left<0 ||
      left>pool.max || Math.abs(pool.left-left)!==1) return false;
  const current=manualPools(c,derive(c),spent,action).find(s=>slotKey(s)===slotKey(pool));
  if (!current || current.level!==pool.level || current.left!==pool.left || current.max!==pool.max) return false;
  if (left<pool.left) return spendResourceSlot(c,sheet,pool);
  const i=pool.level-1;
  if (pool.created) {
    const temp=c.resourceEffects?.createdSlots;
    if (!temp || !(spent[pool.level]>0) || temp[i]!==pool.left || temp[i]>=99) return false;
    temp[i]++;
  } else if (pool.source==="pact") {
    if (c.pactUsed<=0) return false;
    c.pactUsed--;
  } else {
    if (!(c.slotsUsed[i]>0)) return false;
    c.slotsUsed[i]--;
  }
  return true;
}
