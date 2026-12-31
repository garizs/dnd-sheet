import type { Character, InvItem } from "../rules/character";

// A hero travels whole: from home to the table, back, and to another phone. Every field says here where it goes.
// A new one does not compile without its line, and heroFile.test.ts does not pass without its value.

export interface HeroFieldRule {
  /** file: goes both ways. place: stays where it has begun, another copy does not wipe it. */
  goes: "file" | "place";
  /** Where the table keeps it. live: the table leads the numbers, the copy has only a spare. copy: the copy of the
   * sheet. texts: the words of the owner. books: book data by hash. figure: on the figure. no: nowhere. */
  at: "live" | "copy" | "texts" | "books" | "figure" | "no";
  /** Whom the table shows it to. all: name and face. gm: the GM too, as numbers. owner: only the owner. */
  seen: "all" | "gm" | "owner";
}

const own = { goes: "file", at: "copy", seen: "owner" } as const;
const build = { goes: "file", at: "copy", seen: "gm" } as const;
const live = { goes: "file", at: "live", seen: "gm" } as const;
const text = { goes: "file", at: "texts", seen: "owner" } as const;
/** Belongs to the turn and to the device it has begun on. */
const here = { goes: "place", at: "no", seen: "owner" } as const;

export const heroFields = {
  v: own, id: own, createdAt: own, updatedAt: own, created: own, startingGear: own,
  // The figure carries the name as well. This is where the hero has it from.
  name: { goes: "file", at: "copy", seen: "all" },
  portrait: { goes: "file", at: "figure", seen: "all" },

  raceId: build, subraceId: build, base: build, raceBonusChoice: build, backgroundId: build, customBackground: build,
  classes: build, hpMethod: build, asi: build, skills: build, expertise: build, extraProfs: build, languages: build, choices: build,
  spells: build, spellSets: own, companions: own,

  inventory: { goes: "file", at: "live", seen: "owner" },
  money: live, xp: live, hp: live, deathSaves: live, exhaustion: live,
  slotsUsed: live, pactUsed: live, used: live, hitDiceUsed: { ...live, at: "copy" },
  concentration: live, concentrationSlot: live, conditions: live, inspiration: live,
  // What acts on the hero is a part of vitals.
  vitals: own, profiles: own, resourceEffects: own, toggles: own,
  log: own, resourceHistory: own,

  notes: text, player: text, alignment: text, story: text, appearance: text,
  supplement: { goes: "file", at: "books", seen: "owner" },

  pendingAttack: here, pendingSpell: here, ready: here, turn: here, fight: here, personal: here,
  // Left by earlier builds.
  transferId: here,
  // Goes to the other phones at the table, never home: without it the rests of the table would be taken twice.
  tableRest: { goes: "place", at: "copy", seen: "owner" },
} satisfies { [K in keyof Required<Character>]: HeroFieldRule };

/** Everything of a thing goes with its hero. The checks look here whether their hero has all of it. */
export const itemFields = {
  uid: 1, baseId: 1, magicId: 1, custom: 1, stats: 1, qty: 1, equipped: 1, attuned: 1, twoHanded: 1, offHand: 1, notes: 1,
} satisfies { [K in keyof Required<InvItem>]: 1 };

type Parts<K extends "story" | "appearance"> = Record<keyof NonNullable<Character[K]>, 1>;
/** Two of the texts are groups of short ones. */
export const textParts = {
  story: { personality: 1, ideals: 1, bonds: 1, flaws: 1, allies: 1, history: 1 } satisfies Parts<"story">,
  appearance: { age: 1, height: 1, weight: 1, eyes: 1, hair: 1, skin: 1 } satisfies Parts<"appearance">,
};
