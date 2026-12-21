import { physicalDamage } from "../../rules/spellReroll";
import type { RollResult } from "../../state/store";

/** A hit check, fixed effect or flat healing is not a spell damage/healing roll. */
export function spellDieEffect(roll: RollResult) {
  if (!roll.spellAfter || roll.followUp || roll.contextKind || roll.face != null) return;
  if (!roll.faces?.length && !physicalDamage(roll.dice)?.counts.size) return;
  if (roll.effectKind === "temp" || roll.effectKind === "other") return;
  if (roll.effectKind === "heal" || roll.damageType === "healing") return "healing";
  // spellRoll puts the original spell first. Riders such as Hex are appended
  // and cannot grant the benefit by supplying a different damage type.
  const primary = roll.declared?.[0] ?? roll.groups?.[0];
  const type = primary ? primary.type : roll.damageType;
  if (type === "fire") return "fire";
  if (type || roll.effectKind === "damage") return "damage";
}
