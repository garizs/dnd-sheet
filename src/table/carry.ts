import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { inventoryName } from "../rules/derive";

// What must not be lost when one version of a hero takes the place of another.

/** The note of a thing that is gone moves into the diary. A line that is there already is not written again. */
export function lostNotes(old: Character, next: Character): Character {
  const kept = new Set(next.inventory.map(item => item.uid));
  let notes = next.notes;
  for (const item of old.inventory) {
    if (!item.notes || kept.has(item.uid)) continue;
    const line = inventoryName(item, catalogFor(old)) + " — " + item.notes;
    if (!("\n" + notes + "\n").includes("\n" + line + "\n")) notes = notes ? notes + "\n" + line : line;
  }
  return notes === next.notes ? next : { ...next, notes };
}
