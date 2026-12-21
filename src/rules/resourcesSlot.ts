import { paymentName, type SpellPayment } from "./spellPlan";
import { slotChoices } from "@garizs/dnd-core/conditions";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import type { ResourceSlot } from "./resources";

export type PriceSlot = SpellPayment | {
  source: "spell" | "pact";
  level: number;
  created?: boolean;
  left?: number;
  max?: number;
};

export function slotSource(slot: PriceSlot) {
  if (slot.created) return "created" as const;
  if ("source" in slot) return slot.source === "pact" ? "pact" : "ordinary";
  return slot.kind === "spellcasting" ? "ordinary" : slot.kind;
}

export function slotName(slot: PriceSlot, compact = false): string {
  return paymentName("kind" in slot ? slot : {
    level:slot.level, created:slot.created, kind:slot.source === "pact" ? "pact" : "spellcasting",
  }, compact);
}

/** Use Arabic numbers for speech even when the visible label uses a Roman numeral. */
export function spokenSlotName(slot: PriceSlot) {
  const source = slotSource(slot);
  const names = {
    ordinary:"ячейка", pact:"договор", created:"созданная ячейка",
    mastery:"мастерство", signature:"фирменное",
  };
  return names[source] + " " + slot.level + " ур.";
}

export function slotKey(slot: PriceSlot): string {
  const source = slotSource(slot);
  if (source === "mastery" || source === "signature") return "id" in slot ? slot.id : source;
  if (source === "pact") return "pact";
  return (source === "created" ? "created:" : "slot:") + slot.level;
}

/** Resource history stores these keys. Prepared wizard gifts have separate identities. */
export function slotGroup(id: string) {
  if (id === "pact") return "pact" as const;
  if (id.startsWith("slot:")) return "ordinary" as const;
  if (id.startsWith("created:")) return "created" as const;
}

export const slotArt = (id: string) => id === "pact" ? "resource:pact-magic" : "resource:spell-slot";

/** A fresh slot at the same menu position may belong to a different bank. */
export function sameSlot(a: ResourceSlot, b: ResourceSlot) {
  return a.source === b.source && a.level === b.level && !!a.created === !!b.created && a.left === b.left;
}

/** Includes exhausted ordinary and pact banks. Spent temporary slots cease to exist. */
export function resourceSlotPools(c: Character, sheet: Sheet, minimum = 1): Array<ResourceSlot & {max:number}> {
  const pools: Array<ResourceSlot & {max:number}> = [];
  for (const slot of slotChoices(c, sheet, minimum)) {
    if (slot.source === "pact") {
      if (sheet.pact) pools.push({...slot, max:sheet.pact.count});
      continue;
    }
    const i = slot.level - 1;
    const extra = c.resourceEffects?.createdSlots?.[i] ?? 0;
    const max = (sheet.slots[i] ?? 0) - extra;
    if (max > 0) pools.push({...slot, max, left:Math.max(0,slot.left - extra)});
    if (extra) pools.push({...slot, max:extra, left:Math.min(extra,slot.left), created:true});
  }
  return pools;
}
