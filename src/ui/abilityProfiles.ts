import type { Price } from "./library/model";
import type { AfterRollProps } from "./AfterRollAbilities";
import type { ComponentType } from "react";
import type { ActCard } from "../rules/acts";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { abilityEffects, abilityPrice } from "./abilityModel";
import type { AbilityEntry } from "../rules/abilityList";

export interface ProfileActionProps {
  c: Character;
  sheet: Sheet;
  card: ActCard;
  onClose: () => void;
  onInfo: (card: ActCard) => void;
}
export interface AbilityProfile {
  /** One owner per custom action, including when several classes share a resource. */
  handles: (card: ActCard, c:Character, sheet:Sheet) => boolean;
  /** Own modal. Use onInfo(card) for a rule above it and onClose() to finish. */
  Action: ComponentType<ProfileActionProps>;
  price?: (card: ActCard,c:Character,sheet:Sheet) => Price | undefined;
  instant?: (card:ActCard,c:Character,sheet:Sheet) => boolean;
  /** Undefined delegates to common logic. Null explicitly enables the main tap. */
  reason?: (card:ActCard, c:Character, sheet:Sheet) => string | null | undefined;
  /** Optional presentation changes on a copy, before grouping. Never mutate the original. */
  row?: (entry:AbilityEntry, c:Character, sheet:Sheet) => Partial<AbilityEntry> | undefined;
  /** Additional group with owned controls, mounted only when the class is present. */
  Section?: ComponentType<{c:Character; sheet:Sheet; group:"action"|"bonus"|"reaction"|"other"|"features"}>;
  AfterRoll?: ComponentType<AfterRollProps>;
  classId?: string;
}

export function abilityProfiles() {
  const modules = import.meta.glob<{default:AbilityProfile}>("./profiles/*.profile.tsx",{ eager:true });
  return Object.values(modules).map(m=>m.default);
}
export function profileFor(card:ActCard, c:Character, sheet:Sheet) {
  return abilityProfiles().find(profile=>profile.handles(card,c,sheet));
}
export function presentEntry(row:AbilityEntry,c:Character,sheet:Sheet): AbilityEntry {
  const card = row.cards[0];
  if (!card) return row;
  const effects = row.cards.length===1 ? abilityEffects(card,sheet) : row.effects;
  // The series multiplier and the formula already identify the number of
  // strikes. Avoid a duplicate caption in both lists. Keep the textual fallback
  // when there is no attack and never discard restrictions from the profile.
  const strikes = (card.key==="flurry-of-blows" || card.key==="martial-arts") && effects?.length;
  const base = {...row, effects, detail:strikes ? [] : row.detail};
  const overrides = profileFor(card,c,sheet)?.row?.(base,c,sheet);
  return overrides ? {...base,...overrides} : base;
}

export function presentEntries(rows:AbilityEntry[], c:Character, sheet:Sheet) {
  return rows.map(row=>presentEntry(row,c,sheet));
}

/** Both tabs and the read card use the same resolved offer. */
export function displayedPrice(card:ActCard, c:Character, sheet:Sheet) {
  return profileFor(card,c,sheet)?.price?.(card,c,sheet) ?? abilityPrice(card,c,sheet);
}
