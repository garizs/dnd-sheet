// Private game-file definitions, scoped to one character. Never import the
// personal catalogue or action batches into the public SRD build here.
import { z } from "zod";
import { damageTypes } from "@garizs/dnd-core/items";
import type { Catalog } from "../data/catalog";
import type { Character } from "./character";
import { evalExpr, type Effect } from "./effects";
import { ABILITIES } from "./types";
import bookPages from "../data/book-pages.json";

type Definitions = Pick<Catalog, "spells" | "classes" | "subclasses" | "features" | "traits" | "feats" |
  "races" | "subraces" | "backgrounds">;
export type HeroSupplement = Definitions & {
  version: 1;
  /** `src` holds printed pages. Absent in files saved while it held PDF ones. */
  pages?: "print";
  acts: Record<string, z.output<typeof action>>;
  /** Only in earlier files: the land of a druid's circle, before the SRD of the sheet knew it. */
  circleChoice?: true;
  classSpells?: { spell: string; classId: string }[];
  granted?: { subclass: string; spell: string; level: number; feature?: string }[];
  /** The rows reach level 20: everything the hero may still take, not only what is already chosen. */
  growth?: 1;
  /** Private options of a choice that itself belongs to the SRD. `owner` is that SRD feature. */
  links?: { owner: string; id: string }[];
};

// Transfer limits protect local storage and computations. The actual values
// used by the sheet are never clipped, coerced or supplied by this validator.
const reserved = (s: string) => s === "prototype" || Object.hasOwn(Object.prototype, s);
const id = z.string().max(128).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).refine(s => !reserved(s));
const ids = z.array(id).max(512);
const text = z.string().max(4096).refine(s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]|<\/?[a-z!]|javascript:/i.test(s));
const name = text.max(256).refine(s => s.trim().length > 0);
const desc = z.array(text).max(128);
const count = z.int().min(0).max(100);
const positive = count.min(1);
const level = positive.max(20);
const slot = positive.max(9);
const ability = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
const abilities = z.array(ability).max(6);
const distance = z.int().min(0).max(10000);
const numeric = z.int().min(-1000).max(1000);
const perLevel = <T extends z.ZodType>(value: T) => z.record(z.string().regex(/^(?:[1-9]|1\d|20)$/), value);
const perSlot = z.string().regex(/^[1-9]$/);
const range = z.enum(["melee", "ranged"]);
const reset = z.enum(["long", "short"]);

// Only names consumed by the existing arithmetic DSL. In particular, even
// inherited names such as "constructor" must never reach the evaluator.
const common: Record<string, number> = { prof: 20, level: 20, clevel: 20 };
for (const stat of ABILITIES) {
  common["mod." + stat] = 30;
  common["score." + stat] = 60;
}
const actVars: Record<string, number> = {
  ...common, attacks: 20, martial: 12, walk: 999, "hp.max": 999,
  "cs.artificer.infusions_known": 100, "cs.artificer.infused_items": 100,
  "cs.bard.bardic_inspiration_die": 12, "cs.monk.martial_arts.dice_count": 20,
  "cs.paladin.aura_range": 100, "cs.rogue.sneak_attack.dice_count": 20,
};

// Bound intermediates without substituting the result into the character.
// For nonnegative constants, addition, multiplication and division by positive
// integer literals, replacing comparisons by 1, min by max and floor by ceil
// gives a conservative bound on absolute magnitude (including negative mods).
function upperBound(input: string, vars: Record<string, number>): number | undefined {
  if (input.length > 192 || !/^[a-z_0-9. (),+*/>=]+$/.test(input) || /\d{5}|\d\.|\/(?! *[1-9])/.test(input)) return;
  const raw = input.replace(/\( *clevel *>= *\d{1,2} *\)/g, "1");
  if (/[>=]/.test(raw)) return;
  for (const [v] of input.matchAll(/[a-z_][a-z_.]*/g)) {
    if (!Object.hasOwn(vars, v) && !["max", "min", "floor", "ceil"].includes(v)) return;
  }
  try {
    const bound = evalExpr(raw.replace(/\bmin\b/g, "max").replace(/\bfloor\b/g, "ceil"), vars);
    if (Number.isFinite(evalExpr(input, vars)) && Number.isFinite(bound) && bound >= 0 && bound <= 1000) return Math.ceil(bound);
  } catch { /* Invalid expression or unknown variable. */ }
}

const formula = (vars: Record<string, number>) => z.union([numeric, z.string().refine(s => upperBound(s, vars) !== undefined)]);
const effectExpr = formula(common);
const actExpr = formula(actVars);
const expand = (s: string) => s.replace(/\{([^{}]+)\}/g, (_, raw: string) => String(upperBound(raw, actVars) ?? "{?}"));
const template = text.max(1024).refine(s => !/[{}]/.test(expand(s)));

// Dice counts may drive a loop on the phone. Check individual terms before
// normalisation so opposite signs cannot disguise an oversized roll.
function validDice(s: string, mod = false): boolean {
  if (s.length > 256) return false;
  const raw = s.replaceAll(" ", "").replace(/[кК]/g, "d").replaceAll("−", "-");
  let dice = 0;
  return raw.split(/[+-]/).every(part => {
    if (part === "MOD" && mod) return true;
    if (/^\d{1,4}$/.test(part)) return true;
    const term = /^(\d{0,3})d([1-9]\d{0,2})$/.exec(part);
    if (!term || Number(term[2]) > 100 || Number(term[2]) < 2) return false;
    const n = Number(term[1] || "1");
    dice += n;
    return n > 0 && dice <= 100;
  });
}
const dice = z.string().refine(s => validDice(s));
const spellDice = z.string().refine(s => validDice(s, true));
// fill() can elide a zero addend. Keep each interpolated number whole and
// the roll first, so an omitted zero cannot join adjacent digits into a
// different roll count. Cards use one roll with optional flat modifiers.
function validCardDice(s: string): boolean {
  if (!validDice(expand(s))) return false;
  const shape = s.replace(/\{[^{}]+\}/g, "#").replaceAll(" ", "");
  const [first, ...rest] = shape.split(/[+−-]/);
  return /^(?:#|\d+)?(?:[dкК](?:#|\d+))?$/.test(first) && rest.every(t => /^(?:#|\d+)$/.test(t));
}
const die = z.string().regex(/^d(?:4|6|8|10|12|20|100)$/);
const timed = { when: id.optional() };
const choice = { n: positive, from: ids.optional() };
const classExpr = { value: effectExpr, classId: id.optional() };
const effect: z.ZodType<Effect> = z.discriminatedUnion("k", [
  z.strictObject({ ...timed, k: z.literal("prof"), ids }),
  z.strictObject({ ...timed, k: z.enum(["skillChoice", "expertiseChoice", "toolChoice"]), ...choice }),
  z.strictObject({ ...timed, k: z.enum(["languageChoice", "featChoice"]), n: positive }),
  z.strictObject({ ...timed, k: z.literal("ability"), ability, value: numeric, max: positive.optional() }),
  z.strictObject({ ...timed, k: z.literal("abilityChoice"), n: positive, value: numeric,
    from: abilities.optional(), max: positive.optional(), saveProf: z.boolean().optional() }),
  z.strictObject({ ...timed, k: z.literal("saveProf"), abilities }),
  z.strictObject({ ...timed, k: z.literal("ac"), value: effectExpr, armor: z.enum(["any", "none", "armored"]).optional() }),
  z.strictObject({ ...timed, k: z.literal("acBase"), base: effectExpr, abilities, shield: z.boolean(), label: name }),
  z.strictObject({ ...timed, k: z.literal("speed"), value: effectExpr,
    mode: z.enum(["walk", "fly", "swim", "climb", "burrow"]).optional(), set: z.boolean().optional(),
    armor: z.enum(["any", "none", "notHeavy"]).optional() }),
  z.strictObject({ ...timed, k: z.literal("hp"), perLevel: effectExpr.optional(), flat: effectExpr.optional() }),
  z.strictObject({ ...timed, k: z.literal("save"), value: effectExpr, abilities: abilities.optional() }),
  z.strictObject({ ...timed, k: z.literal("check"), value: effectExpr, abilities: abilities.optional(), skills: ids.optional() }),
  z.strictObject({ ...timed, k: z.literal("initiative"), value: effectExpr }),
  z.strictObject({ ...timed, k: z.enum(["spellDc", "spellAttack", "cantripDamage"]), ...classExpr }),
  z.strictObject({ ...timed, k: z.literal("spellDamage"), ...classExpr, value: formula({ ...common, slot: 9 }),
    school: id.optional(), spells: ids.optional(), damageType: id.optional(), note: text.optional() }),
  z.strictObject({ ...timed, k: z.literal("healBonus"), value: formula({ ...common, slot: 9 }), minLevel: count.max(9).optional(), once: z.literal(true).optional() }),
  z.strictObject({ ...timed, k: z.enum(["weaponAttack", "weaponDamage"]), value: effectExpr, range: range.optional() }),
  z.strictObject({ ...timed, k: z.literal("weaponExtra"), dice, type: id, note: text, range: range.optional() }),
  z.strictObject({ ...timed, k: z.literal("attackAbility"), ability, note: text }),
  z.strictObject({ ...timed, k: z.literal("critFrom"), value: level }),
  z.strictObject({ ...timed, k: z.literal("resource"), id, name, max: effectExpr, reset,
    die: z.union([die, perLevel(die)]).optional(), note: text.optional() }),
  z.strictObject({ ...timed, k: z.literal("toggle"), id, name }),
  z.strictObject({ ...timed, k: z.literal("resist"), types: ids }),
  z.strictObject({ ...timed, k: z.literal("sense"), name, range: distance }),
  z.strictObject({ ...timed, k: z.literal("spells"),
    spells: z.array(z.strictObject({ spell: id, level: level.optional() })).max(128), ability: ability.optional(),
    note: text.optional(), mode: z.enum(["known", "always"]).optional(), uses: z.enum(["longRest", "ritual", "slots"]).optional(),
    raised: z.literal(true).optional(), slots: z.literal(true).optional() }),
  z.strictObject({ ...timed, k: z.literal("spellChoice"), n: positive, level: count.max(9), schools: ids.optional(), list: id.optional(), ability: ability.optional(),
    note: text.optional(), raised: z.literal(true).optional(), slots: z.literal(true).optional() }),
  z.strictObject({ ...timed, k: z.literal("dc"), name, value: effectExpr }),
]);

const privateEntry = { id, name, en: name, source: z.enum(["phb", "xge", "tce", "scag", "eepc", "vgm", "mtf", "mpmm", "ua"]),
  src: z.string().regex(/^[a-z]{2,4}:[1-9]\d{0,3}$/).nullable() };
const translated = { ...privateEntry, tr: z.literal(true), effects: z.array(effect).max(32).optional() };
const spellList = z.strictObject({ spell: id, level, feature: id.optional() });
const bonuses = z.partialRecord(ability, numeric);
const profChoice = z.strictObject({ n: positive, from: ids }).nullable();
const languageChoice = z.strictObject({ n: positive }).nullable();
const item = z.strictObject({ id, qty: positive });
const slots = z.array(count).max(9);
// Private class-specific tables are flat counters. No objects or executable
// formula strings are admitted through the catalogue's open-ended cs field.
const cs = z.record(z.string().max(64).regex(/^[a-z][a-z_]*$/).refine(s => !reserved(s)), count).nullable();
const area = { type: z.enum(["sphere", "cone", "line", "cube", "cylinder"]), size: distance };
// build-data.mjs synthesizes two starting proficiency rows without the four
// nullable columns. Validate their full shape on a copy, keeping the original
// JSON intact for the installer's equality check against the personal sheet.
function featureForCheck(row: unknown) {
  if (row && typeof row === "object" && "id" in row && "class" in row &&
      (row.class === "bard" || row.class === "monk") && row.id === row.class + "-starting-tools") {
    return { src: null, choice: null, invocations: null, prereq: null, ...row };
  }
  return row;
}
const definitions = {
  spells: z.strictObject({
    ...translated, level: count.max(9), school: id, cast: name, range: name, dur: name, conc: z.boolean(), ritual: z.boolean(),
    comp: z.array(z.enum(["В", "С", "М"])).max(3), mat: text.nullable(), desc, higher: desc.nullable(),
    classes: ids, subclasses: ids, attack: range.nullable(),
    dmg: z.array(z.strictObject({ type: id.nullable(), slot: z.record(perSlot, spellDice).nullable(),
      char: perLevel(spellDice).nullable(), note: text.optional() })).max(16).nullable(),
    heal: z.record(perSlot, spellDice).nullable(), save: z.strictObject({ ability, success: z.enum(["half", "none", "other"]), dc: positive.max(30).optional() }).nullable(),
    aoe: z.strictObject({ ...area, name }).nullable(),
  }),
  features: z.preprocess(featureForCheck, z.strictObject({
    ...translated, class: id, subclass: id.nullable(), level, parent: id.nullable(), desc,
    choice: z.strictObject({ kind: z.enum(["feature", "expertise", "enemy", "terrain"]),
      n: z.union([count, perLevel(count)]), options: z.array(id.nullable()).max(512).optional() }).nullable(),
    invocations: ids.nullable(), optional: z.boolean().optional(), prereq: z.array(z.never()).nullable(),
  })),
  classes: z.strictObject({
    ...privateEntry, hitDie: positive, saves: abilities, profs: ids, skillChoice: profChoice,
    casting: z.strictObject({ ability, level, progression: z.enum(["full", "half", "halfUp"]).optional(),
      prepared: z.enum(["level", "half", "halfUp"]).nullish() }).nullable(),
    multiclass: z.array(z.strictObject({ ability, min: positive, any: z.boolean().optional() })).max(6),
    multiProfs: ids, multiSkill: count, startEquip: z.array(item).max(128),
    startOptions: z.array(z.strictObject({ options: z.array(z.array(z.union([item,
      z.strictObject({ category: id, n: positive })])).max(64)).max(64) })).max(32).optional(),
    subclasses: ids, desc: desc.optional(),
    levels: z.array(z.strictObject({ level, prof: count, asi: count, features: ids, cs,
      spell: z.strictObject({ cantrips: count, known: count.nullable(), slots }).nullable() }))
      .length(20).refine(rows => rows.every((row, i) => row.level === i + 1)),
  }),
  subclasses: z.strictObject({
    ...translated, class: id, flavor: text, desc, levels: z.array(z.strictObject({ level, features: ids, cs })).max(20),
    spells: z.array(spellList).max(256), spellMode: z.enum(["always", "expanded"]).optional(),
    casting: z.strictObject({ ability, list: id, cantrips: perLevel(count), known: perLevel(count), slots: perLevel(slots) }).nullish(),
  }),
  races: z.strictObject({
    ...translated, speed: distance, size: name, bonuses, bonusChoice: z.strictObject({ n: positive, from: abilities, bonus: numeric }).nullable(),
    languages: ids, languageChoice, profs: ids, profChoice, traits: ids, subraces: ids,
    age: text, alignment: text, sizeDesc: text, languageDesc: text, desc: desc.optional(),
  }),
  subraces: z.strictObject({
    ...translated, race: id, desc: text, bonuses, traits: ids, profs: ids, languageChoice, speed: distance.nullish(),
    replaceBonuses: z.boolean().optional(), removeTraits: ids.optional(),
  }),
  traits: z.strictObject({
    ...translated, desc, profs: ids, profChoice, options: ids.nullable(), spellOptions: ids.nullable(), damageType: id.nullable(),
    breath: z.strictObject({ area: z.strictObject(area), save: ability.nullable(), dmg: perLevel(dice).nullable(), type: id.nullable() }).nullable(),
    parent: id.nullable(),
  }),
  backgrounds: z.strictObject({
    ...translated, desc: desc.optional(), profs: ids, languageChoice, equipment: z.array(item).max(128),
    gold: z.int().min(0).max(10000), feature: z.strictObject({ name, desc }),
  }),
  feats: z.strictObject({
    ...translated, prereq: z.array(z.strictObject({ ability, min: positive })).max(6), prereqText: text.nullish(), desc,
  }),
} satisfies { [K in keyof Definitions]: z.ZodType<Definitions[K][string]> };

// Только проверка личных вложений v1. Исполняемых действий отсюда нет.
const actMoments = [
  "passive", "ownTurn", "turnStart", "turnEnd", "otherTurn", "otherTurnStart", "otherTurnEnd",
  "move", "otherMove", "leaveReach", "enterReach", "enterArea", "fall", "teleport", "knockedProne",
  "attackAction", "firstAttack", "attack", "attackRoll", "afterAttack", "hit", "miss", "caught",
  "attacked", "afterAttacked", "otherAttack", "missAgainst", "hitTaken", "otherHit",
  "beforeRoll", "afterRoll", "initiative", "check", "failedCheck", "save", "failedSave", "saveSuccess",
  "damageRoll", "damageDealt", "damage", "otherDamage", "beforeZero", "fell", "targetZero", "incapacitated",
  "death", "deathSave", "deathSaved", "stabilized", "stood", "spell", "otherSpell", "afterSpell", "spellHeal", "spellDamage",
  "rageStart", "reckless", "stormAura", "actionSurge", "secondWind", "indomitableUsed", "maneuver", "astralVisage",
  "inspire", "inspirationSuccess", "charmAttempt", "dodge", "dash", "deflection", "feyStep", "elixir",
  "restStart", "shortRest", "longRest", "outside",
] as const;
const actSections = [
  "action", "bonus", "reaction", "hit", "miss", "check", "save", "attack", "damage", "spell", "short", "long", "free", "passive",
] as const;
const basic = z.enum(["base:dash","base:disengage","base:dodge","base:hide"]);
const card = z.strictObject({
  name: name.optional(), economy: z.enum(["action", "bonus", "reaction", "free", "none", "passive"]),
  moment: z.enum(actMoments).optional(), also: z.array(z.enum(actMoments)).min(1).max(8).optional(),
  section: z.enum(actSections).optional(), announce: z.literal(true).optional(),
  minutes: z.union([positive, z.record(id, positive)]).optional(),
  cost: z.union([z.strictObject({ res: id, n: actExpr.optional(), most: actExpr.optional(), label: template.optional() }),
    z.strictObject({ slot, label: template.optional() })]).optional(),
  uses: z.strictObject({ max: actExpr, reset }).optional(), perTurn: positive.optional(),
  range: template.optional(), area: template.optional(), duration: template.optional(), when: template.optional(),
  on: z.enum(["hit", "hit-melee", "hit-weapon", "hit-melee-weapon", "hit-unarmed", "hit-ranged-weapon", "hit-pool-unarmed", "hit-held-melee"]).optional(),
  onlyAfter: z.array(z.enum(["crit", "down"])).min(1).max(2).optional(),
  stats: z.array(z.strictObject({ label: template, value: template })).max(3).optional(),
  dice: z.strictObject({ expr: template.refine(validCardDice),
    kind: z.enum(["damage", "heal", "temp", "reduce", "check"]), type: name.optional(), types: z.record(id, name).optional(), label: template.optional(),
    self: z.literal(true).optional() }).optional(),
  save: z.strictObject({ ability, or: ability.optional(), dc: actExpr, effect: template.optional() }).optional(),
  // The basic action the card performs, several: the player picks one. PHB 2014 p. 96, VGM p. 119.
  does: z.union([basic, z.array(basic).min(2).max(8)]).optional(),
  summary: template.refine(s => !!s.trim()), attacks: positive.optional(), addsAction: z.boolean().optional(),
  replacesAttack: z.literal(true).optional(),
  // VGM p. 120. The poison immunity of a yuan-ti travels with the card that names it.
  immuneDamage: z.array(z.enum(damageTypes)).min(1).max(damageTypes.length).optional(),
  min: level.optional(), max: level.optional(),
}).refine(v => !(v.cost && v.uses) && (!v.min || !v.max || v.min <= v.max));

const action = z.union([card, z.array(card).min(1).max(16)]);
const supplement = z.strictObject({
  version: z.literal(1),
  pages: z.literal("print").optional(),
  circleChoice: z.literal(true).optional(),
  acts: z.record(z.string().max(140).regex(/^(?:(?:trait|feat):)?[a-z0-9-]+$/), action),
  spells: z.record(id, definitions.spells), classes: z.record(id, definitions.classes),
  subclasses: z.record(id, definitions.subclasses), features: z.record(id, definitions.features),
  traits: z.record(id, definitions.traits), feats: z.record(id, definitions.feats),
  races: z.record(id, definitions.races), subraces: z.record(id, definitions.subraces),
  backgrounds: z.record(id, definitions.backgrounds),
  classSpells: z.array(z.strictObject({ spell: id, classId: id })).max(512).optional(),
  granted: z.array(spellList.extend({ subclass: id })).max(512).optional(),
  growth: z.literal(1).optional(),
  links: z.array(z.strictObject({ owner: id, id })).max(512).optional(),
}) satisfies z.ZodType<HeroSupplement>;

/** Older hero files cite the PDF page, one or two ahead of the printed one. */
export function printedPages(s: HeroSupplement): HeroSupplement {
  if (s.pages) return s;
  const print = <T extends { src?: string | null }>(rows: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(rows).map(([id, row]) => {
      const [book, page] = row.src?.split(":") ?? [];
      const shift = bookPages[book as keyof typeof bookPages];
      return [id, shift ? { ...row, src: book + ":" + Math.max(1, Number(page) - shift) } : row];
    }));
  return { ...s, pages: "print", spells: print(s.spells), classes: print(s.classes), subclasses: print(s.subclasses),
    features: print(s.features), traits: print(s.traits), feats: print(s.feats), races: print(s.races),
    subraces: print(s.subraces), backgrounds: print(s.backgrounds) };
}

const invalid = "Повреждены дополнительные данные героя. Заново сохраните файл в личном листе.";

/** Verify the resolved hero is inside the bounds used for safe interpolation.
 * Some class counters are absent for heroes without the relevant class. */
export function assertSupplementVars(vars: Record<string, number>) {
  for (const [key, limit] of Object.entries(actVars)) {
    if (!Object.hasOwn(vars, key)) continue;
    if (!Number.isFinite(vars[key]) || Math.abs(vars[key]) > limit) throw Error(invalid);
  }
}

// Reject reserved names before Zod or any later merge could silently skip
// them. Bound nesting and node count before the more expensive schema check.
function checkStructure(input: unknown) {
  let remaining = 60000;
  function visit(value: unknown, depth: number) {
    if (--remaining < 0 || depth > 15) throw Error(invalid);
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      if (value.length > 512) throw Error(invalid);
      for (const entry of value) visit(entry, depth + 1);
    } else {
      if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw Error(invalid);
      const keys = Object.keys(value);
      if (keys.length > 512) throw Error(invalid);
      for (const key of keys) {
        if (reserved(key)) throw Error(invalid);
        visit((value as Record<string, unknown>)[key], depth + 1);
      }
    }
  }
  visit(input, 0);
}

/** Validate shape and calculation safety before normalizing the hero.
 * The installer separately checks selection and conflicts with local data. */
export function assertSupplement(input: unknown, _character: Character): asserts input is HeroSupplement {
  checkStructure(input);
  const result = supplement.safeParse(input);
  if (!result.success) throw Error(invalid);
  const data = result.data;
  for (const kind of Object.keys(definitions) as (keyof Definitions)[]) {
    for (const [key, row] of Object.entries(data[kind])) {
      if (row.id !== key || row.src && !row.src.startsWith(row.source + ":")) throw Error(invalid);
    }
  }
  for (const key of Object.keys(data.acts)) {
    const [type, owner] = key.split(":");
    const group = !owner ? data.features : type === "feat" ? data.feats : data.traits;
    if (!Object.hasOwn(group, owner || type)) throw Error(invalid);
  }
  // An option travels with its link. A private owner carries its own list of options.
  if (data.links?.some(link => !Object.hasOwn(data.features, link.id) || Object.hasOwn(data.features, link.owner))) throw Error(invalid);
}
