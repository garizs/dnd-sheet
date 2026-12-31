import type { Character } from "./character";
import type { Sheet } from "./derive";
import type { Ability } from "./types";

export interface RollContext {
  character: Character;
  sheet: Sheet;
  kind: "check" | "attack" | "save";
  ability?: Ability;
  skillId?: string;
}
