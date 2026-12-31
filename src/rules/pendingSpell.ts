import type { Ability } from "./types";

/** Only data can survive closing a roll. Callbacks are rebuilt from the active character. */
export interface SpellDraft {
  spellId: string;
  classId: string;
  access: string;
  source: string;
  slot: number;
  target: "self" | "other";
  targets?: string[];
  shares?: number[];
  ailment?: string;
  stand?: boolean;
  hexAbility?: Ability;
  ready?: string;
  ritual?: boolean;
  extendedCast?: boolean;
  repeat?: boolean;
  throwFlame?: boolean;
  flameCast?: number;
  confirmed?: boolean;
  meta?: string;
  adept?: number;
  element?: string;
  triggerLevel?: number;
  divine?: "wrath" | "card";
  storm?: boolean;
  special?: "psionic" | "eyes";
  sculpt?: string[];
  protected?: string[];
  resist?: boolean;
  overchannel?: boolean;
  omitInt?: boolean;
  book?: boolean;
  tempest?: number;
  artificerFocus?: boolean;
  wounded?: boolean;
  attackCount?: number;
  metamagicUsed?: string[];
}

export interface SavedSpellRoll {
  id: string;
  label: string;
  dice: string;
  formula?: string;
  total: number;
  at: number;
  parts: { label: string; value: string | number }[];
  faces?: { d: number; v: number; dropped?: boolean; negative?: boolean }[];
  picked?: string[];
  subtitle?: string;
  damageType?: string;
  effectKind?: "damage" | "temp" | "heal" | "other";
  declared?: { label:string; type?:string; formula:string }[];
  groups?: { label: string; type?: string; count: number; total: number; flat: number; formula?:string }[];
  applied?: string[];
  forcedHit?: string;
  face?: number;
  critFrom?: number;
  crit?: boolean;
  fumble?: boolean;
  note?: string;
}

export interface PendingSpell extends SpellDraft {
  stage: "ready" | "casting" | "attack" | "damage" | "explode";
  number: number;
  outcomes: string[];
  /** A previous projectile hit. Older saves only had the lines of the roll. */
  hitBefore?: boolean;
  last?: SavedSpellRoll;
}

/** Импорт старых бросков. В свежих записях строки — только для показа. */
export const hitBefore = (p: PendingSpell) => p.hitBefore ?? p.outcomes.some(line => !line.endsWith(" · промах"));

const num = (v: unknown, max: number) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= max;
const text = (v: unknown) => typeof v === "string" && v.length <= 2048;
const strings = (v: unknown) => Array.isArray(v) && v.length < 100 && v.every(text);

/** Shared by the outstanding spell and the read-only history. Older rolls can
 * omit all these fields, including the per-group expression. */
export function savedRollEffects(value: unknown) {
  if (!value || typeof value !== "object") return false;
  const r = value as SavedSpellRoll;
  return (r.effectKind === undefined || ["damage","heal","temp","other"].includes(r.effectKind)) &&
    (r.declared === undefined || Array.isArray(r.declared) && r.declared.length < 250 &&
      r.declared.every(g => g && text(g.label) && text(g.formula) && (g.type === undefined || text(g.type)))) &&
    (r.groups === undefined || Array.isArray(r.groups) && r.groups.length < 250 && r.groups.every(g => g && text(g.label) &&
      (g.type === undefined || text(g.type)) && (g.formula === undefined || text(g.formula)) && num(g.count, 250) && Number.isFinite(g.total) && Number.isFinite(g.flat))) &&
    (r.applied === undefined || strings(r.applied));
}

export function savedRoll(r: SavedSpellRoll) {
  return r && typeof r === "object" && text(r.id) && text(r.label) && text(r.dice) &&
    Number.isFinite(r.total) && Number.isFinite(r.at) && Array.isArray(r.parts) && r.parts.length < 250 &&
    r.parts.every(p => p && text(p.label) && (text(p.value) || Number.isFinite(p.value))) &&
    (r.faces === undefined || Array.isArray(r.faces) && r.faces.length < 250 &&
      r.faces.every(f => f && num(f.d, 1000) && num(f.v, f.d) && [f.dropped, f.negative].every(b => b === undefined || typeof b === "boolean"))) &&
    (r.note === undefined || text(r.note)) && (r.picked === undefined || strings(r.picked)) &&
    (r.subtitle === undefined || text(r.subtitle)) && (r.formula === undefined || text(r.formula)) &&
    (r.damageType === undefined || text(r.damageType)) && savedRollEffects(r) &&
    (r.forcedHit === undefined || text(r.forcedHit)) &&
    [r.face, r.critFrom].every(f => f === undefined || num(f, 20) && f > 0) &&
    [r.crit, r.fumble].every(b => b === undefined || typeof b === "boolean");
}

export function isPendingSpell(data: unknown): data is PendingSpell {
  if (!data || typeof data !== "object") return false;
  const p = data as PendingSpell;
  return [p.spellId, p.classId, p.access, p.source].every(text) && num(p.slot, 9) &&
    [p.element, p.ready, p.meta, p.ailment].every(v => v === undefined || text(v)) &&
    (p.hexAbility === undefined || p.spellId === "hex" && ["str","dex","con","int","wis","cha"].includes(p.hexAbility)) &&
    (p.throwFlame === undefined || p.spellId === "produce-flame" && typeof p.throwFlame === "boolean") &&
    (p.flameCast === undefined || p.spellId === "produce-flame" && p.repeat === true && Number.isSafeInteger(p.flameCast) && p.flameCast > 0) &&
    (p.divine === undefined || ["wrath", "card"].includes(p.divine)) &&
    (p.special === undefined || ["psionic", "eyes"].includes(p.special)) &&
    [p.sculpt, p.protected, p.metamagicUsed].every(v => v === undefined || strings(v)) &&
    (p.attackCount === undefined || num(p.attackCount, 5) && p.attackCount > 0) &&
    (p.tempest === undefined || num(p.tempest, 10)) &&
    [p.hitBefore, p.resist, p.artificerFocus, p.wounded, p.overchannel, p.omitInt, p.book, p.storm, p.ritual, p.extendedCast, p.repeat, p.confirmed].every(b => b === undefined || typeof b === "boolean") &&
    [p.adept, p.triggerLevel].every(v => v === undefined || num(v, 9)) &&
    ["ready", "casting", "attack", "damage", "explode"].includes(p.stage) &&
    ["self", "other"].includes(p.target) && num(p.number, 100) && p.number > 0 &&
    (p.shares === undefined || Array.isArray(p.shares) && p.shares.length === p.targets?.length && p.shares.every(n => Number.isSafeInteger(n) && n > 0)) &&
    strings(p.outcomes) && (p.targets === undefined || strings(p.targets)) &&
    (p.last === undefined || savedRoll(p.last));
}
