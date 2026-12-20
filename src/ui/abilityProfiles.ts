import type { AfterRollProps } from "./AfterRollAbilities";
import type { ComponentType } from "react";
import type { ActCard } from "../rules/acts";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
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
  price?: (card: ActCard,c:Character,sheet:Sheet) => import('react').ReactNode;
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
export function presentEntries(rows:AbilityEntry[], c:Character, sheet:Sheet) {
  return rows.map(row=>{
    const profile = row.cards.length && profileFor(row.cards[0],c,sheet);
    const overrides = profile && profile.row?.(row,c,sheet);
    return overrides ? {...row,...overrides} : row;
  });
}
