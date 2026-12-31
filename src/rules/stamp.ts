import type { Stamp } from "@garizs/dnd-core/mechanic";
import type { Character } from "./character";

/** Часы героя дома: раунд, чей ход и сколько уже сотворено. */
export const stamp = (c: Character): Stamp => ({ round: Math.floor((c.vitals?.elapsed ?? 0) / 6), turn: c.turn?.outsideTurn ? "" : c.id, n: c.vitals?.cast ?? 0 });
