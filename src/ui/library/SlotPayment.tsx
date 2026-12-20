import { useState } from "react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { availableResourceSlots, type ResourceSlot } from "../../rules/resources";
import { sameSlot, slotKey, slotSource } from "../../rules/resourcesSlot";
import { SlotChoice } from "../Cost";
import type { Price } from "./model";

/** Preserve the chosen source on the confirmation button as well as in the picker. */
export function slotPaymentPrice(slot: ResourceSlot | undefined, minimum = 1): Price {
  return slot ? {kind:"slot",level:slot.level,payment:slot,compact:false} :
    {kind:"slot",level:minimum,minimum:true};
}

export function actionWithSlot(slot: ResourceSlot | undefined): Price {
  return {kind:"all",prices:[{kind:"action",text:"Действие"},slotPaymentPrice(slot)]};
}

/** The current choice is a snapshot, never an index into a changing list.
 * A preselected level is allowed only within one source, and pays nothing by itself. */
export function useSlotPayment(c: Character, sheet: Sheet, minimum = 1, explicit = false) {
  const slots = availableResourceSlots(c, sheet, minimum);
  const [chosen, select] = useState<ResourceSlot | undefined>(() =>
    !explicit && slots.length && slots.every(s => slotSource(s) === slotSource(slots[0])) ? slots[0] : undefined);
  const slot = chosen && slots.find(s => sameSlot(s, chosen));
  const reason = !slots.length ? "Свободных ячеек нет." : slot ? undefined :
    chosen ? "Остаток изменился. Выберите ячейку снова." : "Выберите источник ячейки.";
  return { slots, slot, select, reason };
}

export function SlotPayment({ payment, preview, label = "Ячейка" }: {
  payment: ReturnType<typeof useSlotPayment>; preview?: boolean; label?: string;
}) {
  const { slots, slot, select } = payment;
  if (!slots.length) return null;
  return <div className="slot-options" role="group" aria-label={label}>
    {slots.map(s => <SlotChoice key={slotKey(s)} slot={s} selected={s === slot}
      preview={preview && s === slot} onSelect={() => select(s)}/>)}
  </div>;
}
