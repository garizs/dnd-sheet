import { z } from "zod";
import { conditionById } from "../data/catalog";
import { staleChoices } from "../rules/choices";
import { nameProblem, type Character } from "../rules/character";
import type { CompanionState } from "../rules/companion";
import { derive } from "../rules/derive";
import { normalizeProfiles } from "../rules/profiles";
import { normalizeResourceEffects } from "../rules/resources";
import type { BeastForm, FeatureEffect } from "../rules/vitals";
import type { HeroSupplement } from "../rules/supplement";
import { maxEscapeExpansion } from "../state/fileJson";
import { heroFields } from "../state/heroFields";
import { normalizeCharacter } from "../state/saves";
import { isActiveEffect, plainEffect } from "@garizs/dnd-core/legacy";
import type { ActiveEffect } from "@garizs/dnd-core/mechanic";
import { type HeroProfile, transferId, uncaptioned } from "@garizs/dnd-vtt-client/protocol";
import { booksReason, NoBooks } from "./catalogWarnings";
import { portableEffects } from "./resources";
import { heroProfile } from "./profile";
import { carriedItems, possessions } from "./possessions";
import { heroSupplement } from "./heroSupplement";

// A sheet save can contain unknown properties of an import. Only the known fields travel, at every depth.
// Which of them go where is written in state/heroFields.ts.
const key = z.string().min(1).max(256).refine(k => k !== "prototype" && !Object.hasOwn(Object.prototype, k));
const ids = z.array(key);
const ability = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
const counters = z.record(key, z.int().nonnegative());
const number = z.number();
const text = z.string().optional();
// What is active on the hero right now. Values are checked again by isVitalState.
const tick = z.int().nonnegative();
const vitals = z.object({
  elapsed: tick, lastLongRest: tick, cast: tick, relentlessDC: tick, deathRolled: z.boolean(),
  tempSeconds: tick, stableSeconds: tick, rageSeconds: tick, manual: ids, sources: z.record(key, z.string()),
  effects: z.array(z.object({
    id: key, target: z.enum(["self", "other"]), slot: tick, remaining: tick.optional(), concentration: z.boolean().optional(),
    condition: key.optional(), cast: tick.optional(), targetName: z.string().optional(), hexAbility: ability.optional(),
    flameType: z.string().optional(), featureName: z.string().optional(), detail: z.string().optional(),
    storm: z.boolean().optional(), classId: key.optional(),
  })),
  active: z.array(z.custom<ActiveEffect>(isActiveEffect).transform(plainEffect)).max(200),
  features: z.array(z.object({
    id: key, name: z.string(), remaining: tick, thisRound: z.literal(true).optional(), detail: z.string().optional(),
  } satisfies Record<keyof FeatureEffect, z.ZodType>)),
  form: z.object({
    id: key.optional(), merged: ids.optional(), diceUsed: tick.optional(), name: z.string(),
    current: tick, max: tick, ac: tick, remaining: tick, con: z.int().optional(), polymorph: z.literal(true).optional(),
  } satisfies Record<keyof BeastForm, z.ZodType>),
  events: z.array(z.object({ at: tick, label: z.string(), changes: z.array(z.string()) })),
}).partial();
// Values are checked by isCompanionState.
const companion = z.object({
  name: z.string(), hp: tick, max: tick, ac: tick, temp: tick.optional(), reaction: text, action: text, bonus: text, order: text,
  ownerAttacks: tick.optional(), attacks: tick.optional(), hitDice: tick.optional(), attackBonus: z.int().optional(), damage: text,
  phase: z.enum(["waiting", "acting", "done"]).optional(), destroyedAt: tick.optional(), repairAt: tick.optional(),
} satisfies Record<keyof CompanionState, z.ZodType>);

/** Everything a hero may bring in a file or in the copy at the table. Fields of later builds are optional, or old files would not open. */
export const playable = z.object({
  v: z.literal(1), id: key, name: z.string(), createdAt: number, updatedAt: number,
  created: z.boolean().optional(), startingGear: z.object({ uids: ids, gp: number }).optional(),
  portrait: z.string().regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/).nullish(),
  raceId: key, subraceId: key.nullable(), backgroundId: key.nullable(),
  customBackground: z.object({
    name: z.string(), description: text, feature: text, skills: ids, tools: ids, languages: ids, equipmentId: key.nullish(),
  }).nullish(),
  classes: z.array(z.object({
    classId: key, subclassId: key.nullable(), level: z.int(), hpRolls: z.array(number.nullable()),
  })).min(1).max(20),
  base: z.object({ str: number, dex: number, con: number, int: number, wis: number, cha: number }), raceBonusChoice: z.array(ability),
  hpMethod: z.enum(["average", "rolled"]),
  asi: z.record(key, z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("asi"), abilities: z.partialRecord(ability, number) }),
    z.object({ kind: z.literal("feat"), featId: key }),
  ])),
  skills: ids, expertise: ids, extraProfs: ids, languages: ids,
  choices: z.record(key, z.array(z.string().max(512))),
  spells: z.array(z.object({ id: key, classId: key, prepared: z.boolean(), always: z.boolean().optional() })),
  spellSets: z.array(z.object({ id: key, classId: key, name: z.string(), goal: z.string().optional(), spells: ids })).optional(),
  ...possessions.shape, inventory: carriedItems,
  hp: z.object({ current: number, temp: number, maxOverride: number.nullable() }),
  hitDiceUsed: counters, deathSaves: z.object({ ok: number, fail: number, stable: z.boolean().optional() }),
  slotsUsed: z.array(z.int().nonnegative()).max(9), pactUsed: z.int().nonnegative(), used: counters,
  conditions: ids, exhaustion: number, concentration: key.nullable(), concentrationSlot: number.optional(),
  inspiration: z.boolean(), toggles: z.record(key, z.boolean()), vitals: vitals.optional(),
  companions: z.record(key, companion).optional(),
  // Named choices of a class, its journal and its created stocks. normalizeCharacter checks every field.
  profiles: z.unknown().optional(), resourceEffects: z.unknown().optional(),
  log: z.array(z.object({ at: number, label: z.string(), text: z.string(), total: number })).optional(),
  resourceHistory: z.array(z.object({ at: number, label: z.string(), changes: z.array(z.object({
    id: key, name: z.string(), from: number, to: number, art: key.optional(),
  })) })).max(100).optional(),
  notes: text, player: text, alignment: z.string().nullish(),
  story: z.object({ personality: text, ideals: text, bonds: text, flaws: text, allies: text, history: text }).optional(),
  appearance: z.object({ age: text, height: text, weight: text, eyes: text, hair: text, skin: text }).optional(),
  // The last rest this copy has already taken. Another phone must not take it again.
  tableRest: z.object({ id: key, before: z.string(), undone: z.literal(true).optional(),
    earlier: z.array(z.object({ id: key, before: z.string() })).optional() }).optional(),
  // The full shape and safe expression/markup subsets are checked in
  // normalizeCharacter before resolving a single reference from this field.
  supplement: z.unknown().optional(),
});

/** The limit of a file: the hero, his book data, the diary and the picture. */
export const gameSize = 2 * 1024 * 1024;
export const gameFileSize = maxEscapeExpansion * gameSize;

const portableFields = {
  version: z.literal(1), exportedAt: z.int().nonnegative(), character: playable,
  profile: z.unknown(), profileVersion: z.literal([2, 3]).optional(),
};
// The files of earlier builds. They are read for good.
export const game = z.strictObject({ ...portableFields, kind: z.literal("dnd-game"), transferId });
export const created = z.strictObject({ ...portableFields, kind: z.literal("dnd-created") });

/** The hero as this program knows him, or the reason in plain words why he does not open here. He need not fit a table:
 * at home nobody asks for its limits. checkSelection: false for the hero of a table, which has let him in already. */
export function openedCharacter({ transferId: _old, ...character }: z.infer<typeof playable> & Pick<Character, "transferId">, checkSelection = true): Character {
  let c: Character;
  try { c = normalizeCharacter(character, checkSelection); }
  catch (error) {
    const reason = booksReason(character as Character, error);
    throw reason ? new NoBooks(reason) : new Error("Некорректные данные героя или его личных способностей. Сохраните файл заново в обновлённом листе.");
  }
  const reason = booksReason(c);
  if (reason) throw new NoBooks(reason);
  return c;
}

/** The numbers of the hero always come from the calculation here. A profile that lies in the file
 * serves an earlier build: it is not read, so a change to it changes nothing. */
export const checkedCharacter = (character: z.infer<typeof playable>): Character =>
  fitTable(openedCharacter(character));
export function fitTable(c: Character): Character {
  // The limits of slots, counters and lists are the ones the table itself will ask for. A name it will not take
  // is no reason to turn the hero away: the player mends it in the form of the way in.
  try { heroProfile(nameProblem(c.name) ? { ...c, name: "" } : c, undefined, true); }
  catch (error) { throw new Error("Героя из файла нельзя взять за стол. " + (error as Error).message); }
  return c;
}

/** A readied action and a spell half cast belong to the device they have begun on. An undone rest brings none to another one. */
function sharedRest({ earlier, ...mark }: NonNullable<Character["tableRest"]>) {
  const shared = <T extends { before: string }>(rest: T): T => ({ ...rest, before: JSON.stringify(Object.fromEntries(
    Object.entries(JSON.parse(rest.before) as object).filter(([name]) => heroFields[name as keyof Character]?.goes === "file"))) });
  return { ...shared(mark), ...(earlier && { earlier: earlier.map(shared) }) };
}

/** Everything that travels, without the book data and without the leftovers of old choices. */
function travelling(original: Character, pools: HeroProfile["resources"] = []) {
  const c = portableEffects(original);
  const sheet = derive(c);
  const stale = new Set(staleChoices(c, sheet).map(row => row.key));
  const active = new Set(sheet.features.map(row => row.feature.id));
  const choices = Object.fromEntries(Object.entries(c.choices).filter(([id]) => !stale.has(id)).map(([id, values]) =>
    [id, id.startsWith("optional:") ? values.filter(value => active.has(value)) : values]));
  const asi = Object.fromEntries(Object.entries(c.asi).filter(([key]) => {
    const [classId, level] = key.split(":");
    return c.classes.some(cls => cls.classId === classId && cls.level >= Number(level));
  }));
  const fields = playable.omit({ supplement: true }).safeParse({
    ...c, choices, asi, xp: c.xp ?? 0,
    ...(c.profiles && { profiles: normalizeProfiles(c.profiles) }),
    ...(c.resourceEffects && { resourceEffects: normalizeResourceEffects(c.resourceEffects) }),
    ...(c.tableRest && { tableRest: sharedRest(c.tableRest) }),
    conditions: c.conditions.filter(k => Object.hasOwn(conditionById, k)),
    vitals: c.vitals && { ...c.vitals, manual: c.vitals.manual?.filter(k => Object.hasOwn(conditionById, k)) },
    // The same ledger holds the charges and the fire of items and what no pool of today counts.
    used: { ...Object.fromEntries(Object.entries(c.used).filter(([id, n]) => counters.safeParse({ [id]: n }).success)), ...Object.fromEntries(pools.filter(r => !r.copy).map(r => [r.id, r.used])) },
  });
  if (!fields.success) throw new Error("Проверьте характеристики героя, снаряжение и портрет.");
  return fields.data;
}

/** The hero as a file has him: the whole of him, a name too long for a table and all. The books of his next levels
 * go along wherever they are at hand. */
export function written(c: Character) {
  const supplement = heroSupplement(c, { growth: true });
  return { ...travelling(c), ...(supplement && { supplement }) };
}

/** The hero as a table gets him, without the book data. */
export function carried(c: Character) {
  // An earlier build compares the profile with its own and knows nothing of these fields and captions.
  // The hero carries everything they are made of.
  const { effectLabels: _labels, effects: _effects, bare: _bare, mods: _mods, deathless: _deathless, prepared: _prepared, companionHp: _companions, ...wire } = uncaptioned(heroProfile(c, undefined, true));
  // В файле версии 1 есть уровни всех классов. Уточнение для сервера старому листу неизвестно.
  const profile = { ...wire, resources: wire.resources.map(({ recovery: _recovery, ...resource }) => resource) };
  const character = travelling(c, profile.resources);
  // Older clients must reject new mechanics instead of silently stripping them.
  return { character, profile, profileVersion: character.inventory.some(item => item.stats) ? 3 : 2 };
}

/** A hero with the books of all his next levels never leaves without them: the table could not raise him any more. */
export function portable(c: Character, growth = c.supplement?.growth === 1) {
  const { character, ...rest } = carried(c), supplement: HeroSupplement | undefined = heroSupplement(c, { growth });
  return { character: { ...character, ...(supplement && { supplement }) }, ...rest };
}
