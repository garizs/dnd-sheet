// Everything in force on the hero as dnd-core effects: own spells, marked conditions, exhaustion and
// what others have cast. An effect received from another creature does not depend on the hero's class,
// takes no slot and never replaces the hero's own concentration.
import { beats, endEffects, outlived, rested, roundsLeft, type Step } from "@garizs/dnd-core/active";
import { shiftedHealth } from "@garizs/dnd-core/engine/heroLegacy";
import { healthMark, heroMarks } from "@garizs/dnd-core/engine/heroMarks";
import { sheetBook } from "./sheetBook";
import { fromHero } from "@garizs/dnd-core/legacy";
import type { ActiveEffect } from "@garizs/dnd-core/mechanic";
import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import { formerStates } from "@garizs/dnd-core/skills/heroes/grants";
import { classTimers } from "./classTimers";
import { stamp } from "./stamp";
import type { Sheet } from "./derive";
import { heldSpells } from "./heldSpells";

/** What others have cast. A copy of the hero gets a new id, and its effects are still its own. */
export const receivedEffects = (c: Character): ActiveEffect[] => (c.vitals?.active ?? []).map(e => e.on === c.id ? e
  : { ...e, on: c.id, since: { ...e.since, turn: e.since.turn === e.on ? c.id : e.since.turn } });

export function heroEffects(c: Character): ActiveEffect[] {
  if (c.personal?.state) return heroMarks(sheetBook(), c.personal.state, "self", stamp(c).round)
    .map(e => ({ ...e, on: c.id, from: e.from === "self" ? c.id : undefined }));
  const { spells } = catalogFor(c), own = heldSpells(c), received = receivedEffects(c);
  if (!own.length && !c.conditions.length && !c.exhaustion) return received.map(e => healthMark(sheetBook(),e));
  return [...fromHero({ id: c.id, conditions: unmarked(c), exhaustion: c.exhaustion, manual: c.vitals?.manual, sources: c.vitals?.sources, effects: own },
    id => spells[id]?.name, { ...stamp(c), turn: "" }), ...received].map(e => healthMark(sheetBook(),e));
}

/** The conditions of the hero without those that only a received effect gives: they go together with it. */
export function unmarked(c: Character): string[] {
  const { active = [], manual = [] } = c.vitals ?? {}, given = new Set<string>(active.flatMap(e => e.conditions));
  return c.conditions.filter(id => !given.has(id) || manual.includes(id));
}

/** «Подмога», PHB RU, с. 257. Предел заново считает лист, текущие хиты сдвигаются один раз. */
export function adjustCurrent(c: Character, before: ActiveEffect[]) {
  if (c.deathSaves.fail >= 3 || c.exhaustion >= 6) return;
  const hp = shiftedHealth(before, heroEffects(c), c.id, c.hp);
  if (hp.current === c.hp.current) return;
  c.hp.current = hp.current;
  c.deathSaves = { ok: 0, fail: 0 };
  if (c.vitals) delete c.vitals.stableSeconds;
}
/** PHB RU, с. 290. Даже после возврата с игрового стола у каждой причины свой срок. */
export function keepsCondition(c: Character, id: string): boolean {
  return !!c.vitals?.manual?.includes(id) || !!c.vitals?.features?.some(e=>formerStates[e.id]===id) || heldSpells(c).some(e => e.condition === id)
    || !!c.vitals?.active?.some(e => e.conditions.some(k => k === id))
    || !!c.personal?.state?.active.some(a => a.bearer === "self" && a.ref === "condition:" + id);
}

export function setCondition(c: Character, id: string, active: boolean) {
  c.conditions = active ? [...new Set([...c.conditions, id])] : c.conditions.filter(k => k !== id);
}
function store(c: Character, step: Step) {
  const before = heroEffects(c), previous = new Set(receivedEffects(c).flatMap(e => e.conditions));
  const v = c.vitals ??= {};
  if (step.effects.length) v.active = step.effects;
  else delete v.active;
  for (const id of previous) {
    if (c.conditions.includes(id) && !keepsCondition(c, id)) setCondition(c, id, false);
  }
  adjustCurrent(c, before);
}
export function endReceived(c: Character, uid: string) {
  if (c.vitals?.active) store(c, endEffects(receivedEffects(c), uid, { now: stamp(c) }));
}
/** Time has passed or the edge of the own turn is reached: drop what has run out. */
export function passReceived(c: Character, at?: "turnStart" | "turnEnd") {
  if (!c.vitals?.active) return;
  const list = receivedEffects(c), now = stamp(c);
  store(c, at ? endEffects(list, beats(list, { who: c.id, at, now: { ...now, turn: c.id } }).filter(b => b.act === "end").map(b => b.uid), { now }) : outlived(list, { now }));
}
/** The time of the rest has passed. What lasts until a rest ends too, and a condition leaves with what has given it.
 * c: the hero before the rest. */
export function restReceived(next: Character, c: Character, kind: "short" | "long") {
  if (next.vitals?.active) store(next, rested(receivedEffects(next), [next.id], kind, { now: stamp(next) }));
  const own = new Set(unmarked(c)), kept = new Set<string>(receivedEffects(next).flatMap(e => e.conditions));
  next.conditions = next.conditions.filter(id => !c.conditions.includes(id) || own.has(id) || kept.has(id));
}
/** Seconds left, or undefined when the effect does not end by time. */
export function receivedSeconds(c: Character, e: ActiveEffect) {
  const left = roundsLeft(e, stamp(c));
  return Number.isFinite(left) ? left * 6 : undefined;
}

export function previous(c: Character, sheet?: Sheet) {
  if (c.personal?.state) return c.personal;
  return { ...c.personal, effects: [...heroEffects(c), ...sheet ? classTimers(c,sheet) : []], round: stamp(c).round };
}
