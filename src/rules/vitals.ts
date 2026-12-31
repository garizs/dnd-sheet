import { formerStates } from "@garizs/dnd-core/skills/heroes/grants";
import { no } from "@garizs/dnd-core/refusals";
import { incapacitates } from "@garizs/dnd-core/character";
import { type Sheet } from "@garizs/dnd-core/derive";
import { isEffectList } from "@garizs/dnd-core/legacy";
import type { ActiveEffect } from "@garizs/dnd-core/mechanic";
import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import { duration, heldSpells, type HeldSpell } from "./heldSpells";
import { setCondition, adjustCurrent, heroEffects, keepsCondition, passReceived } from "./heroEffects";
import { ABILITIES } from "./types";
export { duration, heldSpells, type HeldSpell };

/** The in-game clock advances only on explicit events. Time spent in a UI never counts. */
export interface FeatureEffect {
  id: string;
  name: string;
  remaining: number;
  /** An effect of this round, distinct from the last seconds of a longer effect. */
  thisRound?: true;
  detail?: string;
}
export interface BeastForm {
  polymorph?: true;
  id?: string;
  merged?: string[];
  diceUsed?: number;
  name: string;
  current: number;
  max: number;
  ac: number;
  remaining: number;
  con?: number;
}
export interface VitalState {
  elapsed?: number;
  lastLongRest?: number;
  effects?: HeldSpell[];
  /** Cast on the hero by others. Two spells with the same id are fine here, unlike in effects. */
  active?: ActiveEffect[];
  manual?: string[];
  features?: FeatureEffect[];
  events?: { at: number; label: string; changes: string[] }[];
  sources?: Record<string, string>;
  cast?: number;
  form?: BeastForm;
  relentlessDC?: number;
  deathRolled?: boolean;
  tempSeconds?: number;
  stableSeconds?: number;
  rageSeconds?: number;
}
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const count = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const id = (x: unknown): x is string => typeof x === "string" && !!x.trim() && !Object.hasOwn(Object.prototype, x);
const optionalCount = (x: unknown) => x === undefined || count(x);
function validEffect(x: unknown) {
  return object(x) && id(x.id) && count(x.slot) && x.slot <= 9 && (x.target === "self" || x.target === "other")
    && optionalCount(x.remaining) && optionalCount(x.cast) && (x.condition === undefined || id(x.condition))
    && (x.targetName === undefined || typeof x.targetName === "string") && (x.classId === undefined || id(x.classId))
    && (x.hexAbility === undefined || x.id === "hex" && ABILITIES.some(a => a === x.hexAbility))
    && (x.flameType === undefined || x.id === "produce-flame" && typeof x.flameType === "string" &&
      ["acid","cold","fire","lightning","poison","thunder"].includes(x.flameType))
    && (x.storm === undefined || typeof x.storm === "boolean")
    && (x.featureName === undefined || typeof x.featureName === "string")
    && (x.detail === undefined || typeof x.detail === "string")
    && (x.concentration === undefined || typeof x.concentration === "boolean");
}
export function isVitalState(x: unknown): x is VitalState {
  if (!object(x)) return false;
  const f = x.form;
  return [x.elapsed, x.lastLongRest, x.relentlessDC, x.cast, x.tempSeconds, x.stableSeconds, x.rageSeconds].every(optionalCount)
    && (x.deathRolled === undefined || typeof x.deathRolled === "boolean")
    && (x.effects === undefined || Array.isArray(x.effects) && x.effects.every(validEffect)
      && new Set(x.effects.map(e => e.id)).size === x.effects.length)
    && (x.active === undefined || isEffectList(x.active))
    && (x.manual === undefined || Array.isArray(x.manual) && x.manual.every(id))
    && (x.sources === undefined || object(x.sources) && Object.values(x.sources).every(s => typeof s === "string"))
    && (x.events === undefined || Array.isArray(x.events) && x.events.length <= 50 && x.events.every(
      e => object(e) && count(e.at) && typeof e.label === "string" && Array.isArray(e.changes) && e.changes.every((s: unknown) => typeof s === "string")))
    && (x.features === undefined || Array.isArray(x.features) && x.features.every(
      e => object(e) && id(e.id) && typeof e.name === "string" && count(e.remaining) && (e.thisRound === undefined || e.thisRound === true && e.remaining <= 6)
        && (e.detail === undefined || typeof e.detail === "string")))
    && (f === undefined || object(f) && id(f.name) && count(f.current) && f.current > 0 && count(f.max)
      && f.current <= f.max && count(f.ac) && count(f.remaining)
      && (f.id === undefined || id(f.id)) && optionalCount(f.diceUsed) && (f.polymorph === undefined || f.polymorph === true)
      && (f.merged === undefined || Array.isArray(f.merged) && f.merged.every(id))
      && (f.con === undefined || typeof f.con === "number" && Number.isSafeInteger(f.con)));
}

export function effectTime(seconds?: number, rounds = true): string {
  if (seconds === undefined) return "Срок определяет мастер";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds % 3600 / 60);
  const s = seconds % 60;
  if (rounds && s && !h && !m && s % 6 === 0) return `${s / 6} раунд.`;
  return [h && h + " ч", m && m + " мин", s && s + " с"].filter(Boolean).join(" ") || "Истекло";
}

export const getSpellEffect = (c: Character, id: string) => heldSpells(c).find(e => e.id === id);

function dropCondition(c: Character, id: string) {
  if (!keepsCondition(c, id)) setCondition(c, id, false);
}

export function endSpellEffect(c: Character, id: string) {
  const before = heroEffects(c);
  const old = c.vitals?.effects?.find(e => e.id === id) ?? getSpellEffect(c, id);
  if (c.concentration === id) {
    c.concentration = null;
    delete c.concentrationSlot;
  }
  if (c.pendingSpell?.spellId === id && ["ready", "casting"].includes(c.pendingSpell.stage)) {
    delete c.pendingSpell;
  }
  if (c.vitals?.effects) c.vitals.effects = c.vitals.effects.filter(e => e.id !== id);
  if (old?.condition) dropCondition(c, old.condition);
  adjustCurrent(c, before);
}
export function endMageArmor(c: Character) {
  if (getSpellEffect(c, "mage-armor")?.target === "self") endSpellEffect(c, "mage-armor");
}

export function markSpellEffect(c: Character, id: string, slot: number, target: "self" | "other" = "self") {
  const remaining = duration(c, id, slot);
  const concentration = c.concentration === id;
  if (!concentration && !remaining) return;
  const before = heroEffects(c);
  const v = c.vitals ??= {};
  const effects = heldSpells(c).filter(e => e.id !== id);
  const condition = target === "self" && ["invisibility", "greater-invisibility"].includes(id) ? "invisible" : undefined;
  v.cast = (v.cast ?? 0) + 1;
  if (condition && !effects.some(e => e.condition === condition)) {
    if (c.conditions.includes(condition) && !keepsCondition(c, condition)) v.manual = [...new Set([...(v.manual ?? []), condition])];
    setCondition(c, condition, true);
  }
  v.effects = [...effects, { id, slot, remaining, concentration, target, condition, cast: v.cast }];
  adjustCurrent(c, before);
}

export function setManualCondition(c: Character, id: string, on: boolean) {
  const prior = c.concentration;
  const v = c.vitals ??= {};
  v.manual = (v.manual ?? []).filter(k => k !== id);
  if (on) v.manual.push(id);
  if (on && incapacitates(id)) {
    if (prior) endSpellEffect(c, prior);
  }
  setCondition(c, id, keepsCondition(c, id));
  if (on && id === "unconscious") {
    delete v.form;
  }
}

/** A feature may need concentration without being a spell. Its key is not in the spell list. */
export const featureConcentration = (c: Character) => c.concentration?.startsWith("feature:") ? c.concentration : undefined;

export function concentrationName(c: Character) {
  const id = c.concentration;
  return id ? catalogFor(c).spells[id]?.name ?? getSpellEffect(c, id)?.featureName ?? "Действующий эффект" : "";
}

export function markFeatureConcentration(c: Character, id: string, name: string, seconds: number, detail?: string) {
  if (c.concentration) endSpellEffect(c, c.concentration);
  const v = c.vitals ??= {};
  const key = "feature:" + id;
  const effects = heldSpells(c);
  v.cast = (v.cast ?? 0) + 1;
  c.concentration = key;
  v.effects = [...effects, { id: key, target: "self", slot: 0, remaining: seconds, concentration: true, cast: v.cast, featureName: name, detail }];
}

export function markFeatureEffect(c: Character, id: string, name: string, seconds: number, detail?: string) {
  const v = c.vitals ??= {};
  if (Object.hasOwn(formerStates,id)) {
    const condition = formerStates[id];
    if (c.conditions.includes(condition) && !keepsCondition(c,condition))
      v.manual = [...new Set([...(v.manual ?? []), condition])];
    setCondition(c,condition,true);
  }
  v.features = [...(v.features ?? []).filter(f => f.id !== id), { id, name, remaining: seconds, detail, ...(seconds === 6 ? { thisRound: true as const } : {}) }];
}
export function advanceTime(c: Character, seconds: number) {
  if (!count(seconds) || !seconds) return;
  const v = c.vitals ??= {};
  v.elapsed = (v.elapsed ?? 0) + seconds;
  passReceived(c);
  const ended = (v.features ?? []).filter(f => f.remaining <= seconds).map(f => f.id);
  if (v.features) v.features = v.features.filter(f => f.remaining > seconds).map(f => ({ ...f, remaining: f.remaining - seconds }));
  for (const key of ended) if (Object.hasOwn(formerStates,key)) dropCondition(c,formerStates[key]);
  v.effects = heldSpells(c).map(e => e.remaining === undefined ? e : { ...e, remaining: Math.max(0, e.remaining - seconds) });
  for (const e of v.effects) if (e.remaining === 0) endSpellEffect(c, e.id);
  if (v.form && (v.form.remaining -= seconds) <= 0) delete v.form;
  if (v.tempSeconds !== undefined && (v.tempSeconds -= seconds) <= 0) {
    c.hp.temp = 0;
    delete v.tempSeconds;
  }
  if (v.stableSeconds !== undefined) v.stableSeconds = Math.max(v.stableSeconds - seconds, 0);
}
export const dead = (c: Character) => c.exhaustion >= 6 ||
  (c.hp.current === 0 && c.deathSaves.fail >= 3);
/** able: what is asked about is neither an action nor a reaction, see whileIncapacitated in Core. down: nor do zero hit points stop it, see whileDown. */
export function blockedTurn(c: Character, able = false, down = false): string | null {
  if (dead(c)) return no.dead;
  if (c.hp.current === 0 && !down) return no.down;
  if (!able && c.conditions.some(incapacitates)) return no.incapacitated;
  return null;
}
export function replaceTemp(c: Character, amount: number, seconds?: number) {
  if (!count(amount) || (seconds != null && !count(seconds))) return;
  if (c.profiles?.artificer) delete c.profiles.artificer.field;
  c.hp.temp = amount;
  if (seconds && amount) (c.vitals ??= {}).tempSeconds = seconds;
  else if (c.vitals) delete c.vitals.tempSeconds;
}

/** Вне действия, при чтении прежней записи отдыха, сохраняем активное тело. */
export function healCharacter(c: Character, sheet: Sheet, amount: number) {
  if (!count(amount) || !amount || dead(c)) return 0;
  const target = c.vitals?.form ?? c.hp;
  const old = target.current;
  target.current = Math.min(c.vitals?.form?.max ?? sheet.hpMax.value, old + amount);
  if (c.hp.current > 0) {
    c.deathSaves = { ok: 0, fail: 0 };
    if (c.vitals) delete c.vitals.stableSeconds;
  }
  return target.current - old;
}
export function recordVitalChanges(before: Character, after: Character, label?: string) {
  const changes: string[] = [];
  const cat = catalogFor(after);
  const delta = (name: string, a: string | number, b: string | number) => {
    if (a !== b) changes.push(`${name} ${a} → ${b}`);
  };
  delta("Хиты", before.hp.current, after.hp.current);
  delta("Временные", before.hp.temp, after.hp.temp);
  delta("Истощение", before.exhaustion, after.exhaustion);
  delta("Хиты облика", before.vitals?.form?.current ?? 0, after.vitals?.form?.current ?? 0);
  const death = (c: Character) => c.deathSaves.stable ? "стабилен" : `${c.deathSaves.ok}/${c.deathSaves.fail}`;
  delta("Успехи и провалы", death(before), death(after));
  for (const id of new Set([...before.conditions, ...after.conditions])) {
    const name = cat.ref.conditions.find(o => o.id === id)?.name ?? id;
    delta(name, before.conditions.includes(id) ? "есть" : "нет", after.conditions.includes(id) ? "есть" : "нет");
  }
  const effects = (c: Character) => new Set([...(c.vitals?.effects ?? []).map(e => e.id), ...(c.concentration ? [c.concentration] : [])]);
  const prior = effects(before);
  const now = effects(after);
  for (const id of new Set([...prior, ...now])) {
    if (prior.has(id) !== now.has(id)) changes.push((now.has(id) ? "Действует · " : "Завершено · ") + (cat.spells[id]?.name ?? id));
  }
  const received = [before, after].map(c => c.vitals?.active ?? []);
  received.forEach((list, i) => list.forEach(e => {
    if (!received[1 - i].some(o => o.uid === e.uid)) changes.push((i ? "Действует · " : "Завершено · ") + e.name + (e.from ? " · " + e.from : ""));
  }));
  if (!changes.length) return;
  const v = after.vitals ??= {};
  v.events = [{ at: Date.now(), label: label || "Состояние героя", changes }, ...(before.vitals?.events ?? [])].slice(0, 50);
}
