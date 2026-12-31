import type { CharacterBuild } from "@garizs/dnd-core/model";
export type { ClassEntry, KnownSpell, InvItem, AsiChoice } from "@garizs/dnd-core/model";
export { totalLevel } from "@garizs/dnd-core/progression";
export { STANDARD_ARRAY, POINT_BUY_COST, POINT_BUY_BUDGET } from "@garizs/dnd-core/pointbuy";

export interface RollLogEntry {
  at: number;
  label: string;
  text: string;
  total: number;
}

/** PHB p. 125. Belongs to the character, never mutates the shared catalog. */
export interface CustomBackground {
  name: string;
  description: string;
  feature: string;
  skills: string[];
  tools: string[];
  languages: string[];
  equipmentId?: string | null;
}

export interface Character extends CharacterBuild {
  /** Private sheet state. The table receives only its documented projection. */
  startingGear?: { uids: string[]; gp: number };
  companions?: Record<string, import("./companion").CompanionState>;
  resourceHistory?: import("./resourcesHistory").ResourceEvent[];
  resourceEffects?: import("./resources").ResourceEffects;
  pendingAttack?: import("./pendingAttack").PendingAttack;
  pendingSpell?: import("./pendingSpell").PendingSpell;
  ready?: { trigger: string; response: string; attackId?: string };
  vitals?: import("./vitals").VitalState;
  profiles?: import("./profiles").ProfileStates;
  v: 1;
  id: string;
  /** Present only on an imported game copy. This correlation ID never grants a seat. */
  transferId?: string;
  /** The last rest at the table the hero has already taken, see src/table/tableRest.ts. before: JSON of the
   * same fields as they were. undone: the GM has taken the rest back and they have been returned.
   * earlier: the rests before it, the nearest one last, because the GM may take back several. */
  tableRest?: { id: string; before: string; undone?: true; earlier?: { id: string; before: string }[] };
  /** Private, data-only definitions used by this character in the table build. */
  supplement?: import("./supplement").HeroSupplement;
  name: string;
  player: string;
  createdAt: number;
  updatedAt: number;

  backgroundId: string | null;
  /** Active only when backgroundId is null. Keep the draft when switching to a book. */
  customBackground?: CustomBackground | null;
  alignment: string | null;

  money: { cp: number; sp: number; ep: number; gp: number; pp: number };
  /** Absent on saves that predate experience tracking. */
  xp?: number;

  hp: { current: number; temp: number; maxOverride: number | null };
  deathSaves: { ok: number; fail: number; stable?: boolean };
  slotsUsed: number[]; // 9 levels
  pactUsed: number;
  conditions: string[];
  /** Actual slot of the concentration spell; needed for extended Hex/Hunter's Mark duration. */
  concentrationSlot?: number;
  inspiration: boolean;
  notes: string;
  log: RollLogEntry[];

  /** picture chosen by the player (small JPEG data URL); null = class emblem */
  portrait?: string | null;
  appearance?: { age?: string; height?: string; weight?: string; eyes?: string; hair?: string; skin?: string };
  /** allies = "Allies & Organizations" of the official sheet: mentors, NPCs, orders, enemies */
  story?: { personality?: string; ideals?: string; bonds?: string; flaws?: string; allies?: string; history?: string };
  /** finished the creation wizard */
  created?: boolean;
  /** the current turn in combat: spent action / bonus action / reaction (src/rules/turn.ts) */
  turn?: import("./turn").Turn;
  /** The fight of the personal sheet: from the roll of initiative to «Закончить бой». At a table the GM says it instead. */
  fight?: true;
  personal?: import("../table/personalFight").PrivateTurn;
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** A copy to change freely. The book data stays the same object: it is never edited in place, weighs up to
 * hundreds of kilobytes, and the catalogue built from it is kept by that very object. */
export function cloneHero(c: Character): Character {
  const copy = structuredClone({ ...c, supplement: undefined });
  if (c.supplement) return { ...copy, supplement: c.supplement };
  delete copy.supplement;
  return copy;
}

/** The same hero under a number of his own. What acts on him names him too, and goes on acting. */
export function renumbered(c: Character): Character {
  const id = newId(), copy = { ...cloneHero(c), id }, who = (x: string) => x === c.id ? id : x;
  if (copy.vitals?.active) copy.vitals.active = copy.vitals.active.map(e => ({ ...e, on: who(e.on), since: { ...e.since, turn: who(e.since.turn) },
    ...(e.from !== undefined && { from: who(e.from) }) }));
  return copy;
}

/** The table takes no longer name: heroProfile of dnd-vtt, packages/shared/src/table/profile.ts. */
export const tableName = 32;
/** Why the table will not take this name. Undefined: it will. At home a hero may have any. */
export function nameProblem(name: string): string | undefined {
  const own = name.trim();
  if (own.length > tableName) return `Имя для стола — до ${tableName} букв. Сейчас ${own.length}.`;
  if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(own)) return "В имя попал скрытый знак. Наберите имя заново.";
}

/** Two heroes of one name are hard to tell apart in the list, so the name of a copy is none of those already taken.
 * The table takes no more than 32 signs: a long name gives up its end, never the mark. */
export function copyName(name: string, heroes: Iterable<Pick<Character, "name">>): string {
  const taken = new Set(Array.from(heroes, c => c.name)), own = name.replace(/ ?\(копия(?: \d+)?\)$/, "");
  for (let n = 1; ; n++) {
    const mark = n === 1 ? " (копия)" : ` (копия ${n})`;
    // The cut may fall between the halves of one sign.
    const copy = (own.slice(0, tableName - mark.length).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + mark).trim();
    if (!taken.has(copy)) return copy;
  }
}

export function blankCharacter(): Character {
  const now = Date.now();
  return {
    v: 1,
    id: newId(),
    name: "",
    player: "",
    createdAt: now,
    updatedAt: now,
    raceId: "human",
    subraceId: null,
    backgroundId: null,
    alignment: null,
    base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    raceBonusChoice: [],
    classes: [{ classId: "fighter", subclassId: null, level: 1, hpRolls: [] }],
    hpMethod: "average",
    asi: {},
    skills: [],
    expertise: [],
    extraProfs: [],
    languages: [],
    choices: {},
    spells: [],
    inventory: [],
    money: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    hp: { current: 0, temp: 0, maxOverride: null },
    hitDiceUsed: {},
    deathSaves: { ok: 0, fail: 0 },
    slotsUsed: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    pactUsed: 0,
    used: {},
    conditions: [],
    exhaustion: 0,
    concentration: null,
    inspiration: false,
    toggles: {},
    notes: "",
    log: [],
  };
}
