import type { Character } from "../../rules/character";
import type { ActCard } from "../../rules/acts";
import type { Sheet } from "../../rules/derive";
import { note } from "../../rules/profiles/paladin";
import { pay } from "../../rules/profiles/paladinActions";
import { useStore } from "../../state/store";

export type Hero = { c: Character; sheet: Sheet };

/** Buttons in an old dialog may fire twice before React repaints. Keep all
 * changes and the price together and recheck the original hero snapshot. */
export function change(c: Character, label: string, apply: (x: Character) => void | boolean, quiet = false) {
  const store = useStore.getState();
  if (store.currentId !== c.id || store.chars[c.id] !== c) return false;
  const draft = structuredClone(c);
  if (apply(draft) === false) return false;
  if (!quiet) note(draft,label);
  store.update(c.id, x => {
    for (const key of Object.keys(x) as (keyof Character)[]) {
      if (!Object.hasOwn(draft,key)) delete x[key];
    }
    Object.assign(x,draft);
  }, label);
  if (!quiet) store.notify({text:label});
  return true;
}

export function confirm({c,sheet}: Hero, card: ActCard, text: string, apply: (x: Character) => void, n?: number) {
  return change(c, text, draft => {
    if (!pay(draft, sheet, card, n)) return false;
    apply(draft);
  });
}
