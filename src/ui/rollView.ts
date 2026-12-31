import type { RollView } from "@garizs/dnd-ui/model";
import type { RollResult } from "../state/store";

/** The store describes a roll in words, including rolls saved before the library
 * appeared. The library asks for facts: is it a check, were the dice real. */
export const rollView = (roll: RollResult): RollView => ({ ...roll,
  check: !!roll.parts[0]?.label.startsWith("к20"), physical: roll.dice.startsWith("Физический") });
