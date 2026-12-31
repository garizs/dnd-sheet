import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
export type Hero = { c: Character; sheet: Sheet };
export type ReadRequest = { id: string; classId?: string; access?: string; slot?: number };
