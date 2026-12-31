import { recoveredSlot } from "@garizs/dnd-core/rest";
import type { Rest } from "@garizs/dnd-core/resources";
import { attuneReason } from "../rules/attune";
import { cloneHero, type Character, type InvItem } from "../rules/character";
import { rollDie } from "../rules/dice";
import { derive, type Sheet } from "../rules/derive";
import { endedNames } from "../rules/running";
import { artLevel, artSub, infused, needsLink } from "../rules/profiles/artificer";
import { divineState, forgeItems, hasForge, hasOmen } from "../rules/profiles/divineState";
import { smithTools, toolsForWork } from "../rules/profiles/equipmentRest";
import {
  diceLimit, hitDieRoll, keepsBody, newGameDay, projectRest, recoveries, restingBody, restProblem,
  reviewDraft, spendHitDie, tableRestPlan, type RestPlan,
} from "../rules/rest";
import { getPreparation } from "../rules/spellPreparation";
import { normalizeCharacter } from "../state/saves";
import { restoreNotes, sharedPossessions } from "./possessions";
import { heroProfile, type HeroProfile } from "./profile";
import { settled } from "./settled";

// A rest at the table is counted by the same functions as at home. The table gets the finished hero,
// checks that a rest could give as much, and keeps hit points, slots and pools. What it does not keep
// (hit dice, prepared spells, the clock of the sheet, marks of subclasses) travels as `own`: the table
// never reads it and returns it to its owner once the rest is over for everybody.

export type RestDie = { die: number; face: number; respite?: number };
export type TableRestMark = { id: string; kind: Rest; dice: readonly RestDie[]; song?: RestDie; own?: string; undone?: true };
/** Dice that fall once, at the end of a long rest. They are kept, so that counting again never changes a face. */
export interface TableRestPlan extends RestPlan { omen?: number; elixirs?: number[] }

export const ownLimit = 64 * 1024;
/** The table keeps as many marks of one hero (maxMarks in packages/server/src/fields.ts), so it cannot take back more. */
const maxReturns = 8;


/** PHB p. 54. The die this bard adds for everybody. */
export function restSong(sheet: Sheet): 6 | 8 | 10 | 12 | undefined {
  const die = sheet.songDie;
  return ([6, 8, 10, 12] as const).find(n => n === die);
}

/** The same object while everything chosen is still available. */
export function fitTableRest(c: Character, sheet: Sheet, d: TableRestPlan): TableRestPlan {
  const fits = reviewDraft(c, sheet, d);
  return JSON.stringify(fits) === JSON.stringify(d) ? d : fits;
}

/** Without a choice the phone answers by itself. */
export function hasRestChoice(c: Character, sheet: Sheet, kind: Rest): boolean {
  const { minutes, sleep } = tableRestPlan(c, sheet, kind), body = restingBody(c, sheet, kind, minutes, sleep), art = artLevel(c);
  if (kind === "long") {
    return art >= 2 || getPreparation(c, sheet, c.spells).sources.length > 0 || body.hitDice.filter(h => h.used).length > 1
      || (hasForge(sheet) && forgeItems(c).some(item => !item.magical));
  }
  const form = keepsBody(c, kind, minutes) ? c.vitals?.form : undefined;
  const hurt = form ? form.current < form.max : c.hp.current < body.hpMax.value;
  return (hurt && c.hp.current > 0 && body.hitDice.some(h => h.used < h.total))
    || recoveries(c, sheet).some(r => !r.used && c.slotsUsed.some((n, i) => n > 0 && i < recoveredSlot && i < r.limit))
    || sheet.items.some(({ item, magic }) => magic?.attune && !attuneReason(c, { uid: item.uid, mode: "attune" }))
    || infused(c).some(i => needsLink(c, i.id) && !attuneReason(c, { uid: i.uid, infusion: i.id, mode: "attune" }))
    || (art >= 3 && (toolsForWork(c) || (artSub(c) === "armorer" && smithTools(c))));
}

/** Thrown when the player is ready, and only once: another number of elixirs keeps the faces that have fallen. */
export function rollTableRest(sheet: Sheet, d: TableRestPlan): TableRestPlan {
  if (d.kind !== "long") return d;
  const elixirs = [...d.elixirs ?? []];
  while (elixirs.length < Math.min(3, d.equipment?.bottles ?? 0)) elixirs.push(rollDie(6));
  return { ...d, ...(elixirs.length > 0 && { elixirs }), ...(hasOmen(sheet) && { omen: d.omen ?? rollDie(6) }) };
}

/** The hero after the rest. Nothing is rolled here: hit dice come from the table, the rest of them from the plan. */
export function projectTableRest(c: Character, d: TableRestPlan, dice: readonly RestDie[], song?: RestDie) {
  const sheet = derive(c), long = d.kind === "long";
  const plan = d.elixirs && d.equipment?.bottles ? { ...d, equipment: { ...d.equipment, rolls: d.elixirs.slice(0, d.equipment.bottles) } } : d;
  const { next, equipmentIssue } = projectRest(c, sheet, plan);
  // The table counts the 24 hours by its own clock.
  const { lastLongRest: _last, ...vitals } = c.vitals ?? {};
  const problem = restProblem({ ...c, vitals }, sheet, plan) ?? equipmentIssue;
  if (long) {
    newGameDay(next);
    if (hasOmen(sheet)) {
      if (d.omen) divineState(next).omen = d.omen;
      else delete next.profiles?.divine?.omen;
    }
  }
  const rolls = dice.map(({ die, face, respite }, i) => {
    const now = derive(next), extra = i ? 0 : (song?.face ?? 0) + (respite ?? 0);
    return { die, face, total: hitDieRoll(face, now.mods.con, extra).total, healed: spendHitDie(next, now, die, face, extra) ?? 0 };
  });
  // The table does not hear of his spells on others that need no concentration, and their time does not pass here.
  return { next, ended: endedNames(c, next, sheet, false), rolls, problem };
}

type Fields = Record<string, unknown>;
const record = (x: unknown): x is Fields => !!x && typeof x === "object" && !Array.isArray(x);
const plain = (x: Fields): Fields => JSON.parse(JSON.stringify(x));

/** The only fields a rest may bring from the table, and how deep each one is compared. */
const depths = {
  hitDiceUsed: 1, spells: 0, profiles: 2, resourceEffects: 1, companions: 2, pendingSpell: 0, ready: 0, vitals: 1,
  used: 1, toggles: 1, inventory: 1, exhaustion: 0,
} satisfies Partial<Record<keyof Character, number>>;
const names = Object.keys(depths) as (keyof typeof depths)[];
/** These lists and messages are private and stay on the phone (see choicesOnly in transfer.ts). */
const journals = new Set(["events", "last", "afterRoll", "tinkering"]);

/** Everything about the hero the table does not keep. counted: pools that come back in the profile. */
function ownFields(c: Character, counted?: ReadonlySet<string>): Fields {
  const { hitDiceUsed, spells, resourceEffects, companions, pendingSpell, ready, exhaustion } = c;
  const { effects: _effects, active: _active, manual: _manual, events: _events, ...vitals } = c.vitals ?? {};
  const { rage: _rage, ...toggles } = c.toggles;
  const profiles = c.profiles && Object.fromEntries(Object.entries(c.profiles).map(([id, state]) =>
    [id, state && Object.fromEntries(Object.entries(state).filter(([name]) => !journals.has(name)))]));
  return plain({
    hitDiceUsed, spells, profiles, resourceEffects, companions, pendingSpell, ready, toggles, vitals: c.vitals && vitals,
    // Counted by the table too, but a part of the build: with the old one the phone would not know its own hero.
    exhaustion,
    used: Object.fromEntries(Object.entries(c.used).filter(([id]) => !counted?.has(id))),
    // A hero who plays from his personal sheet keeps his things there. Otherwise the table corrects these rows.
    inventory: Object.fromEntries(sharedPossessions(c).inventory.map(item => [item.uid, item])),
  });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Values that have become different. Null: there is no such field any more. */
function changed(was: unknown, now: unknown, depth: number): unknown {
  if (same(was, now)) return;
  if (now === undefined) return null;
  if (!depth || !record(now)) return now;
  const old = record(was) ? was : {};
  const parts = [...new Set([...Object.keys(old), ...Object.keys(now)])].flatMap(key => {
    const value = changed(old[key], now[key], depth - 1);
    return value === undefined ? [] : [[key, value]];
  });
  // Another order of the same keys is not a change.
  return parts.length || !record(was) ? Object.fromEntries(parts) : undefined;
}

/** The same fields as they were. */
function previous(was: unknown, change: unknown, depth: number): unknown {
  if (depth && record(change) && (record(was) || was === undefined)) {
    return Object.fromEntries(Object.entries(change).map(([key, value]) => [key, previous(was?.[key], value, depth - 1)]));
  }
  return was ?? null;
}

function merged(value: unknown, change: unknown, depth: number, undo: boolean): unknown {
  if (change === null) return;
  if (!depth || !record(change)) return structuredClone(change);
  const result: Fields = record(value) ? { ...value } : {};
  for (const [key, part] of Object.entries(change)) {
    if (Object.hasOwn(Object.prototype, key)) continue;
    const next = merged(result[key], part, depth - 1, undo);
    if (next === undefined) delete result[key];
    else result[key] = next;
  }
  // The rest has started this record, so without the rest there is none.
  return undo && !Object.keys(result).length ? undefined : result;
}

function mergedItems(items: InvItem[], rows: Record<string, InvItem | null>): InvItem[] {
  const uids = new Set(items.map(item => item.uid));
  return [
    ...items.flatMap(item => !Object.hasOwn(rows, item.uid) ? [item] : rows[item.uid] ? [restoreNotes(rows[item.uid]!, item)] : []),
    ...Object.values(rows).flatMap(row => row && !uids.has(row.uid) ? [restoreNotes(row)] : []),
  ];
}

const own = (before: Character, after: Character, counted: ReadonlySet<string>) => {
  const was = ownFields(before, counted), now = ownFields(after, counted);
  return Object.fromEntries(names.flatMap(name => {
    const value = changed(was[name], now[name], depths[name]);
    return value === undefined ? [] : [[name, value]];
  })) as Fields;
};
const reversed = (c: Character, change: Fields) => {
  const was = ownFields(c);
  return JSON.stringify(Object.fromEntries(names.filter(name => Object.hasOwn(change, name))
    .map(name => [name, previous(was[name], change[name], depths[name])])));
};

function withOwn(c: Character, change: Fields, undo = false): Character {
  const next = cloneHero(c), fields = next as unknown as Fields;
  for (const name of names) {
    if (!Object.hasOwn(change, name)) continue;
    if (name === "inventory") {
      if (record(change.inventory)) next.inventory = mergedItems(next.inventory, change.inventory as Record<string, InvItem | null>);
      continue;
    }
    const value = merged(fields[name], change[name], depths[name], undo);
    if (value !== undefined) fields[name] = value;
    else if (name === "hitDiceUsed" || name === "used" || name === "toggles") next[name] = {};
    else if (name !== "spells" && name !== "exhaustion") delete next[name];
  }
  // What comes from outside is checked like any saved hero.
  normalizeCharacter(plain(next as unknown as Fields));
  return next;
}

/** The mark of a taken rest. What has been before the earlier ones stays, or taking back two rests would return only the last. */
function markOf({ tableRest: last }: Character, id: string, before: string): NonNullable<Character["tableRest"]> {
  const earlier = [...last?.earlier ?? [], ...(last && !last.undone && last.id !== id ? [{ id: last.id, before: last.before }] : [])].slice(1 - maxReturns);
  return { id, before, ...(earlier.length > 0 && { earlier }) };
}

/** The rests of the table that are in his numbers already. They go with his file: a copy may not have the same night twice (PHB 186). */
export const nightsOf = ({ tableRest: last }: Pick<Character, "tableRest">): string[] =>
  last ? [...last.earlier ?? [], ...(last.undone ? [] : [last])].map(rest => rest.id) : [];

/** rest: its number. hero: after the rest and with its mark, the copy for the table is made of him. */
export function tableRestResult(before: Character, after: Character, rest: string): { profile: HeroProfile; own: string; hero: Character } {
  const profile = heroProfile(after, undefined, true);
  const change = own(before, after, new Set(profile.resources.map(r => r.id))), text = JSON.stringify(change);
  if (new TextEncoder().encode(text).length > ownLimit) {
    throw new Error("Итог отдыха не помещается в 64 КиБ. Сократите список заклинаний или запись о спутниках в листе.");
  }
  return { profile, own: text, hero: { ...after, tableRest: markOf(before, rest, reversed(before, change)) } };
}

/** The table has finished the rest without this phone. Only what it could not count is taken from here. */
function absentRest(local: Character, { kind, dice, song }: TableRestMark): Fields {
  // The hits of the table are not in the saved hero yet. The table has not let a hero at zero spend a die.
  const c = { ...local, hp: { ...local.hp, current: Math.max(1, local.hp.current) } };
  const sheet = derive(c), d = tableRestPlan(c, sheet, kind);
  if (kind === "long" && !Object.keys(d.regain).length) {
    // Nobody has chosen between dice of different sizes. Core returns them in the order of classes too.
    let left = diceLimit(sheet);
    for (const { die, used } of restingBody(c, sheet, kind, d.minutes, d.sleep).hitDice) {
      const back = Math.min(used, left);
      if (back) d.regain[die] = back;
      left -= back;
    }
  }
  const { next } = projectTableRest(c, d, dice, song);
  // Without an answer of the sheet the table lowers exhaustion by itself, and the build it has stays as it was.
  const { exhaustion: _exhaustion, ...change } = own(c, next, new Set(derive(settled(next)).resources.map(r => r.id)));
  return change;
}

function takeRest(c: Character, mark: TableRestMark): Character {
  const take = (change: Fields): Character => ({ ...withOwn(c, change), tableRest: markOf(c, mark.id, reversed(c, change)) });
  if (mark.own !== undefined) {
    try {
      const change: unknown = JSON.parse(mark.own);
      if (record(change)) return take(change);
    } catch { /* Damaged on the way. The common rules still give their part. */ }
  }
  try { return take(absentRest(c, mark)); }
  // Remember the number, or every new view of the table would try again.
  catch { return { ...c, tableRest: markOf(c, mark.id, "{}") }; }
}

function returnRest(c: Character): Character {
  const tableRest = { ...c.tableRest!, undone: true as const };
  try { return { ...withOwn(c, JSON.parse(tableRest.before), true), tableRest }; }
  catch { return { ...c, tableRest }; }
}

/** The rests of the table, old ones first, taken exactly once. The same object when there is nothing to take. */
export function applyTableRests(local: Character, marks: readonly TableRestMark[] | undefined): Character {
  if (!marks?.length) return local;
  const place = (id?: string) => marks.findIndex(mark => mark.id === id), undone = (id?: string) => !!marks[place(id)]?.undone;
  let c = local;
  if (c.tableRest?.undone && place(c.tableRest.id) >= 0 && !undone(c.tableRest.id)) c = takeRest(c, marks[place(c.tableRest.id)]);
  // The GM may have taken back several: from the last one to the earlier ones.
  while (undone(c.tableRest?.id)) {
    if (!c.tableRest!.undone) c = returnRest(c);
    const earlier = [...c.tableRest!.earlier ?? []], last = earlier.pop();
    if (!last || !undone(last.id)) break;
    c = { ...c, tableRest: { ...last, ...(earlier.length > 0 && { earlier }) } };
  }
  for (const mark of marks.slice(place(c.tableRest?.id) + 1)) if (!mark.undone) c = takeRest(c, mark);
  return c;
}
