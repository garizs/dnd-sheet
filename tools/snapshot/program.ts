// Saved heroes in, everything the sheet computes for them out.

import { catalog } from "../../src/data/catalog";
import { derive } from "../../src/rules/derive";
import type { Character } from "../../src/rules/character";
import { normalizeCharacter } from "../../src/state/saves";
import { buildAll, compact, expand, type Saved } from "./build";
import { changes, delta, stateChanges, type Change, type Tree } from "./compare";
import { reset } from "./freeze";
import { unknown } from "./names";
import { readHero, readRests, readStep } from "./read";
import { pressed } from "./scenes";
import { STATES, tire } from "./states";

export { changes, describe, lostHeroes, print } from "./compare";
export { catalog, unknown };
export { tables } from "./tables";


export interface Level {
  hero: Saved; sheet: Tree; rests: Tree;
  /** Differences from the rested hero. */
  states: Record<string, Tree>;
  /** The same hero one level lower and so on down to the first: every level differs from the one above. */
  steps?: Record<string, Tree>;
  /** What the buttons show, roll and spend: screen → row → lines. */
  ui: Record<string, Tree>;
}
export type HeroFile = Record<string, Level>;

/** Heroes for "sample" states: the first subclass of each class at level 11 and every multiclass. */
export const isSample = (file: string, level: string) => {
  const [group, name] = file.split("/");
  return group === "multiclass" || level === "11" && !!catalog.classes[group] && [...catalog.classes[group].subclasses].sort()[0] === name;
};

/** Read a stored hero the way the app reads a save. */
export const restore = (hero: Saved): Character => normalizeCharacter(expand(structuredClone(hero)));

/** What the rules compute for a hero and for every state the hero can switch on. */
export function numbers(file: string, level: string, hero: Saved): Pick<Level, "sheet" | "rests" | "states"> {
  // The same time and the same faces for every hero, whatever ran before it.
  reset();
  const rested = restore(hero), known = derive(rested);
  const load = () => structuredClone(rested);
  const sheet = readHero(load());
  const states: Record<string, Tree> = {}, whole: Record<string, Tree> = {};
  for (const state of STATES) {
    if (state.sample && !isSample(file, level) || state.levels && !state.levels.includes(parseInt(level))) continue;
    const c = load();
    if (state.on(c, known) === false) continue;
    const now = readHero(c);
    whole[state.id] = now;
    states[state.id] = delta(state.from && whole[state.from] || sheet, now);
  }
  const tired = load();
  tire(tired, derive(tired));
  return { sheet, rests: readRests(tired), states };
}

/** "From the 14th level" can only be seen at the 13th and the 14th. The stored heroes stand at 5, 11 and 20. */
export function steps(hero: Saved): Record<string, Tree> {
  reset();
  const at = (n: number) => {
    const c = restore(hero);
    const [cls] = c.classes;
    cls.level = n;
    cls.hpRolls = cls.hpRolls.slice(0, n);
    if (n < Math.min(...catalog.subclasses[cls.subclassId!].levels.map(l => l.level))) cls.subclassId = null;
    return readStep(c);
  };
  const out: Record<string, Tree> = {};
  let above = at(20);
  for (let n = 19; n >= 1; n--) {
    const now = at(n);
    out[n] = delta(above, now);
    above = now;
  }
  return out;
}

/** What the buttons of the screen roll, show and spend. */
export function buttons(file: string, level: string, hero: Saved, spells: string[], only?: string): Level["ui"] {
  reset();
  return pressed(file, level, restore(hero), spells, only);
}

/** Every spell is cast from the screen by the first hero who has prepared it. */
export function castBy(heroes: { file: string; level: string; hero: Saved }[]): Map<string, string[]> {
  const taken = new Set<string>();
  return new Map(heroes.map(({ file, level, hero }) => {
    const mine = Object.values(hero.spells ?? {}).flat().filter(id => id[0] !== "-" && !taken.has(id));
    for (const id of mine) taken.add(id);
    return [file + " " + level, mine];
  }));
}

const parents = new Map(STATES.map(s => [s.id, s.from]));
/** Everything that differs for one hero, states included. */
export const levelChanges = (before: Level, after: Level): Change[] => [
  ...changes({ hero: before.hero as Tree, sheet: before.sheet, rests: before.rests, steps: before.steps ?? {}, ui: before.ui ?? {} }, { hero: after.hero as Tree, sheet: after.sheet, rests: after.rests, steps: after.steps ?? {}, ui: after.ui }),
  ...stateChanges(before, after, id => parents.get(id)),
];

/** Which numbers of a subclass differ from the same hero without it. Names of features do not count. */
export function subclassEffect(hero: Saved): string[] {
  const c = restore(hero);
  const plain = structuredClone(c);
  for (const e of plain.classes) e.subclassId = null;
  return changes(readHero(plain), readHero(c)).map(x => x.path).filter(p => !/^(features|warnings)$/.test(p));
}

export function heroes(): Record<string, Record<string, Saved>> {
  reset();
  return Object.fromEntries(Object.entries(buildAll().heroes).map(([file, levels]) =>
    [file, Object.fromEntries(Object.entries(levels).map(([level, c]) => [level, compact(c)]))]));
}
