import type { Character } from "../rules/character";
import { decide } from "../table/personalFight";
import { endSpellEffect } from "../rules/vitals";
import { useStore } from "../state/store";

/** The player lets go of what he holds. The table ends with it whatever the spell has done, the sheet does that at home. */
export function endHold(c: Character, id: string, label?: string) {
  const { seated, update } = useStore.getState();
  void update(c.id, x => {
    if (seated?.id !== c.id) {
      if (x.concentration === id && x.personal?.state?.actors.self?.focus)
        return decide(x, { type: "dropFocus", actor: "self" });
      return endSpellEffect(x, id);
    }
    if (x.concentration !== id) return;
    x.concentration = null;
    delete x.concentrationSlot;
  }, label);
}
