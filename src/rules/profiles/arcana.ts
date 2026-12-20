import type { Character } from "../character";

/** Decisions that survive the end of a modal. Time-bound effects themselves belong to vitals. */
export interface ArcanaState {
  gaze?: string;
  gazeUsed?: string[];
  stone?: "con" | "speed" | "darkvision" | "acid" | "cold" | "fire" | "lightning" | "thunder";
  stoneHeld?: boolean;
  deflection?: "current" | "next";
  bastion?: { target: string; dice: number };
  shadowVision?: number;
  wildSpell?: string;
  wildSurge?: { face: number; effect: string };
  aftermath?: { spellId: string; classId: string; slot: number };
  overloads?: number;
}

// Earlier sheets recorded the spell at payment. Disregard that entry only
// while its own saved cast is waiting for release or for its first hit.
function unresolvedHarvest(c: Character) {
  const p = c.pendingSpell;
  const last = c.profiles?.arcana?.aftermath;
  if (!p || !last || p.spellId !== last.spellId || p.slot !== last.slot || p.classId !== last.classId) return false;
  return p.stage === "ready" || p.stage === "casting" ||
    (p.stage === "attack" && p.outcomes.every(line => line.endsWith(" · промах")));
}

export function harvestSource(c: Character) {
  const last = c.profiles?.arcana?.aftermath;
  if (last?.classId.trim() && last.slot > 0 && !unresolvedHarvest(c)) return last;
}

/** Discard a stale offer before replacing or removing the corresponding pending cast. */
export function clearUnresolvedHarvest(c: Character) {
  if (unresolvedHarvest(c)) delete c.profiles?.arcana?.aftermath;
}

const name = (v: unknown) => typeof v === "string" && v.trim().length > 0 && v.length <= 1024;
const count = (v: number, max: number) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const optional = (v: unknown, names: string[]) => v === undefined || typeof v === "string" && names.includes(v);
export function validArcanaState(value: unknown): value is ArcanaState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const a = value as ArcanaState;
  return (a.gaze === undefined || name(a.gaze)) &&
    (a.gazeUsed === undefined || Array.isArray(a.gazeUsed) && a.gazeUsed.length <= 1000 && a.gazeUsed.every(name)) &&
    optional(a.stone, ["con","speed","darkvision","acid","cold","fire","lightning","thunder"]) &&
    (a.stoneHeld === undefined || typeof a.stoneHeld === "boolean") &&
    optional(a.deflection, ["current", "next"]) &&
    (a.bastion === undefined || !!a.bastion && name(a.bastion.target) && count(a.bastion.dice, 5)) &&
    (a.shadowVision === undefined || count(a.shadowVision, Number.MAX_SAFE_INTEGER)) &&
    (a.wildSpell === undefined || name(a.wildSpell)) &&
    (a.wildSurge === undefined || !!a.wildSurge && count(a.wildSurge.face, 100) && name(a.wildSurge.effect)) &&
    (a.aftermath === undefined || !!a.aftermath && name(a.aftermath.spellId) && name(a.aftermath.classId) && count(a.aftermath.slot, 9)) &&
    (a.overloads === undefined || count(a.overloads, 1000));
}
