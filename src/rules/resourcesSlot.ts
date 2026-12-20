import { paymentName, type SpellPayment } from "./spellPlan";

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
