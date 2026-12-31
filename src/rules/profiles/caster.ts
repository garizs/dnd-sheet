import { type Sheet } from "@garizs/dnd-core/derive";
import type { Character } from "../character";
import { type ArcanaState } from "./arcana";

export const arcana = (c: Character): ArcanaState => (c.profiles ??= {}).arcana ??= {};
export const knowsFeature = (sheet: Sheet, id: string) => sheet.features.some(f => f.feature.id === id);
export const bladeSong = "bladesinging-bladesong";
export const awakened = "scribes-awakened-spellbook";
export const stone = "transmutation-transmuters-stone";
export const blast = "clockwork-soul-bastion-of-law";
export function onCasterRest(c: Character, _sheet: Sheet, kind: "short" | "long") {
  const a = c.profiles?.arcana;
  if (c.toggles.bladesong) delete c.toggles.bladesong;
  if (!a) return;
  delete a.deflection;
  delete a.wildSpell;
  delete a.gaze;
  delete a.aftermath;
  if (kind === "long") {
    delete a.gazeUsed;
    delete a.bastion;
    delete a.overloads;
  }
}
