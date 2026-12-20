import type { Price } from "./library/model";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { ActCard } from "../rules/acts";
import { actTiming, type AbilityEntry } from "../rules/abilityList";
import { actGuidance, requiresManual } from "../rules/manualActs";
import { defender } from "../rules/companion";
import { repeatPayments } from "../rules/resources";
import { economyReason } from "../rules/turn";
import { catalogFor } from "../data/personal";
import { displayedPrice, profileFor } from "./abilityProfiles";
import { manifestationSlots } from "./abilityModel";
import { blocked } from "./Acts";

export function abilityReason(card: ActCard, c: Character, sheet: Sheet) {
  const override = profileFor(card,c,sheet)?.reason?.(card,c,sheet);
  if (override !== undefined) return override;
  if (actTiming(card) === "passive") return null;
  const cost = card.cost;
  if (card.id === "battle-smith-steel-defender#2") {
    const who = defender(c,sheet);
    return !who?.hp ? "Защитник недоступен" : who.reaction ? "Реакция защитника потрачена" : null;
  }
  const retry=manifestationSlots(card,c,sheet);
  if (retry) return retry.length ? economyReason(c,card.economy) : "Не осталось применений и ячеек для повтора";
  if (cost && "res" in cost && (!cost.left || card.id === "soulknife-psionic-power#2") && repeatPayments(c,sheet,cost.res,card).length) return economyReason(c,card.economy);
  if (cost && "res" in cost && !cost.unlimited && cost.left < cost.n) {
    return cost.res === "ki" ? (cost.left ? "Не хватает ци" : "Нет ци") : "Не хватает ресурса";
  }
  if (card.key === "arcane-recovery") return null;
  if (!actGuidance[card.id]?.otherReaction) {
    const economy = economyReason(c,card.economy);
    if (economy) return economy;
  }
  if (requiresManual(card.id)) return null;
  const reason = blocked(card,c,sheet);
  return reason?.includes("завершите действие Атака") ? "Нужна Атака. Сначала завершите действие «Атака»." : reason;
}

/** Resolve a presented entry once for the current character, including repeat
 * payments. Callers decide what a tap does, never which charge to display. */
export function abilityOffer(row:AbilityEntry, c:Character, sheet:Sheet):AbilityOffer {
  const card = row.cards[0];
  const feature = catalogFor(c).features[row.key];
  const owner = feature && feature.name !== row.title && row.key !== "open-hand-technique"
    && !row.key.startsWith("bardic-inspiration-") ? feature.name : undefined;
  return {
    row, card, owner,
    reason: row.reason ?? abilityReason(card,c,sheet),
    price: row.when === "passive" ? undefined : displayedPrice(card,c,sheet),
  };
}
export type AbilityOffer = {
  row: AbilityEntry;
  card: ActCard;
  owner?: string;
  price?: Price;
  reason?: string | null;
};
