import { economyBlocked, turnOf, type Turn } from "@garizs/dnd-core/turn";
import type { Economy } from "./acts";
import type { Character } from "./character";
import { blockedTurn } from "./vitals";

export * from "@garizs/dnd-core/turn";

/** These markers expire at the next own turn, even across several opponents. */
export function endCreatureTurn(t: Turn) {
  const kept = Object.entries(t.once ?? {}).filter(([k]) => k === "agile-parry" || k === "blessed-strikes");
  if (kept.length) t.once = Object.fromEntries(kept);
  else delete t.once;
  delete t.spells;
}

/** Common gate for an actor's own actions. Attacks continuing the same action
 * have their own allowance and must call quoteAttempt instead. */
export function economyReason(c: Character, economy: Economy) {
  if (economy === "passive") return null;
  if (economy === "reaction" && c.profiles?.warrior?.special) return "В этом ходу уже потрачена особая реакция";
  return blockedTurn(c) ?? economyBlocked(turnOf(c), economy);
}
