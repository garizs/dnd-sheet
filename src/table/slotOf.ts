import type { SlotView } from "@garizs/dnd-ui/model";
import type { Actor, Price } from "@garizs/dnd-core/engine/world";

/** The slot among the costs of a card or of an answer, with what is left of it. */
export function slotOf(costs: readonly Price[] = [], unit?: Actor): SlotView | undefined {
  const paid = costs.find(p => p.kind === "slot");
  if (!paid?.level) return;
  if (paid.pact) return { source: "pact", level: paid.level, left: unit?.pact?.left };
  const extra = unit?.createdSlots?.[paid.level] ?? 0;
  return paid.name ? { source: "spell", level: paid.level, created: true, left: unit && extra }
    : { source: "spell", level: paid.level, left: unit && (unit.slots[paid.level] ?? 0) - extra };
}
