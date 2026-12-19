import { exhaustionDisadvantage } from "@garizs/dnd-core/character";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import type { Ability } from "./types";
import { combineRollMode, type RollMode } from "./dice";

export interface RollContext {
  character: Character;
  sheet: Sheet;
  kind: "check" | "save" | "attack";
  ability?: Ability;
  skillId?: string;
}

export function unproficientArmor(sheet: Sheet) {
  return sheet.items.find(({ item, base, magic }) => item.equipped && base?.armor && magic?.id !== "elven-chain" &&
    !(base.armor.cat === "shield" ? sheet.profs.has("shields") : sheet.profs.has(`${base.armor.cat}-armor`) || sheet.profs.has("all-armor")));
}

/** Only unconditional disadvantages are inferred; target, visibility and distance stay manual. */
export function automaticDisadvantages({ character: c, sheet, kind, ability, skillId }: RollContext): string[] {
  const reasons: string[] = [];
  if (exhaustionDisadvantage(kind, c.exhaustion)) reasons.push(kind === "check"
    ? "Истощение 1+: помеха проверкам характеристик" : "Истощение 3+: помеха атакам и спасброскам");
  if (kind !== "save" && c.conditions.includes("poisoned")) reasons.push("Отравление: помеха атакам и проверкам характеристик");
  if (ability === "str" || ability === "dex") {
    const armor = unproficientArmor(sheet);
    if (armor) reasons.push(`Нет владения: ${armor.base!.name}; помеха броскам СИЛ и ЛОВ`);
  }
  if (kind === "check" && skillId === "stealth") {
    const armor = sheet.items.find(({ item, base, magic }) => item.equipped && base?.armor?.stealth && magic?.id !== "mithral-armor");
    if (armor) reasons.push(`${armor.base!.name}: помеха Скрытности`);
  }
  return reasons;
}

export function contextualRollMode(manual: RollMode, context?: RollContext): { mode: RollMode; note?: string } {
  const reasons = context ? automaticDisadvantages(context) : [];
  const mode = combineRollMode(manual, false, reasons.length > 0);
  if (!reasons.length) return { mode };
  const resolution = manual === "advantage" ? "Преимущество и помеха отменяют друг друга: обычный бросок." : "Бросок с помехой.";
  return { mode, note: `${reasons.join(". ")}. ${resolution}` };
}
