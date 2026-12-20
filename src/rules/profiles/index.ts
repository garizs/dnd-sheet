import { type RogueProfile, isRogueProfile } from "./../rogueActs";
import { type ArtificerState, isArtificerState } from "./artificer";
import { type RangerState, isRangerState } from "./ranger";
import { type WarriorState, validWarriorState } from "./warrior";
import { type DivineState, validDivineState } from "./divineState";
import { type ProfileState, normalizeProfileState } from "./powers";
import { type PaladinState, validPaladinState } from "./paladin";
import { type ArcanaState, validArcanaState } from "./arcana";

/** Per-hero decisions which cannot be expressed by a pool, spell slot or active condition. */
export interface ProfileStates {
  rogue?: RogueProfile;
  artificer?: ArtificerState;
  ranger?: RangerState;
  warrior?: WarriorState;
  divine?: DivineState;
  powers?: ProfileState;
  paladin?: PaladinState;
  arcana?: ArcanaState;
}

export function normalizeProfiles(value: unknown): ProfileStates {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Некорректные данные умений");
  const raw = value as Record<string, unknown>;
  const profiles: ProfileStates = {};
  if (raw.powers !== undefined) profiles.powers = normalizeProfileState(raw.powers);
  if (raw.paladin !== undefined) {
    if (!validPaladinState(raw.paladin)) throw new Error("Некорректные данные паладина");
    profiles.paladin = raw.paladin;
  }
  if (raw.arcana !== undefined) {
    if (!validArcanaState(raw.arcana)) throw new Error("Некорректные данные магии");
    profiles.arcana = raw.arcana;
  }
  if (raw.divine !== undefined) {
    if (!validDivineState(raw.divine)) throw new Error("Некорректные данные жреца или друида");
    profiles.divine = raw.divine;
  }
  if (raw.warrior !== undefined) {
    if (!validWarriorState(raw.warrior)) throw new Error("Некорректные данные воина или варвара");
    profiles.warrior = raw.warrior;
  }
  if (raw.ranger !== undefined) {
    if (!isRangerState(raw.ranger)) throw new Error("Некорректные данные следопыта");
    profiles.ranger = raw.ranger;
  }
  if (raw.artificer !== undefined) {
    if (!isArtificerState(raw.artificer)) throw new Error("Некорректные данные изобретателя");
    profiles.artificer = raw.artificer;
  }
  if (raw.rogue !== undefined) {
    if (!isRogueProfile(raw.rogue)) throw new Error("Некорректные данные плута");
    profiles.rogue = raw.rogue;
  }
  return profiles;
}
