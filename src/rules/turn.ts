import { economyBlocked, turnOf } from "@garizs/dnd-core/turn";
import type { Economy } from "./acts";
import type { Character } from "./character";
import { blockedTurn } from "./vitals";

export * from "@garizs/dnd-core/turn";

/** Common gate for an actor's own actions. Attacks continuing the same action
 * have their own allowance and must call quoteAttempt instead. */
export function economyReason(c: Character, economy: Economy) {
  if (economy === "passive") return null;
  if (economy === "reaction" && c.profiles?.warrior?.special) return "В этом ходу уже потрачена особая реакция";
  return blockedTurn(c) ?? economyBlocked(turnOf(c), economy);
}
