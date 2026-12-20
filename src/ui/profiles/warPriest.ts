import { war } from "../../rules/profiles/cleric";
import type { AttackInfo } from "../../rules/derive";
import { reason, type Owner } from "./divineAction";
import { weaponEffects } from "../library/Mechanics";

export function warPriestReason({c,sheet}:Owner) {
  return reason(c,sheet,"bonus",{[war]:1}) || (!c.turn?.attacks ? "После действия Атака" : null)
    || (c.pendingAttack ? "Завершите атаку" : null);
}

export function warPriestChoice(attack: AttackInfo) {
  return {
    detail: [attack.name,{kind:"attack",bonus:attack.toHit.value}] as const,
    effects: weaponEffects(attack),
  };
}
