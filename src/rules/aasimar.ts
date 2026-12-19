import type { Character } from "./character";
import type { ActCard } from "./acts";
import type { Race } from "./types";
import { AASIMAR, WINGS } from "@garizs/dnd-core/ancestry";
export * from "@garizs/dnd-core/ancestry";

const formKeys = new Set(["trait:" + WINGS, "trait:mpmm-radiant-consumption", "trait:mpmm-necrotic-shroud"]);

export function raceSize(c: Character, race?: Race) {
  return race?.id === AASIMAR && c.choices[AASIMAR]?.[0] === "small" ? "Маленький" : race?.size;
}

export function revelationAction(card: ActCard) {
  if (!formKeys.has(card.key)) return;
  return card.cost ? "start" : card.on ? "damage" : "end";
}
