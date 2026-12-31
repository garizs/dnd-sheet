import { trainingOf } from "@garizs/dnd-core/featureOptions";
import { originExchange } from "@garizs/dnd-core/spellOrigins";
import { catalog, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { derive } from "../rules/derive";
import { fitsSpellChoice } from "../rules/effects";
import { divineLevel, divineMagic, grantedChoices, matchesGrant, pickedGrants, subclassSpells } from "../rules/featureOptions";
import { listedSpells } from "../rules/listedSpells";
import { type HeroSupplement } from "../rules/supplement";
import type { Feature, Spell } from "../rules/types";

const families = ["spells", "classes", "subclasses", "features", "traits", "feats", "races", "subraces", "backgrounds"] as const;

/** This program has the books. The table ships the SRD alone: there is nothing to grow from until a file brings it. */
export const library = Object.values(catalog.feats).some(row => row.source !== "srd");
// December 2026: a class takes 160–400 KB, four classes up to 700 KB. The rest of a megabyte is for the hero.
const heaviest = 900 * 1024, longest = 512;
const heavy = (s: HeroSupplement) => [s.features, s.acts].some(rows => Object.keys(rows).length > longest) ||
  (s.classSpells?.length ?? 0) > longest || new TextEncoder().encode(JSON.stringify(s)).length > heaviest;

/** The definitions the hero uses now. Never a directory, an entire book, unrelated subclasses or options.
 * `growth` adds everything the hero may still take on the way to level 20 in the classes it has: the table
 * raises levels, and knows only the SRD. Too much for one file: the same as without `growth`. */
export function heroSupplement(c: Character, options?: { growth?: boolean }): HeroSupplement | undefined {
  if (options?.growth && (library || c.supplement?.growth)) {
    const whole = collect(c, true);
    if (whole && !heavy(whole)) return whole;
  }
  return collect(c, false);
}

const empty = (): HeroSupplement => ({
  version: 1, pages: "print", spells: {}, classes: {}, subclasses: {}, features: {}, feats: {},
  races: {}, subraces: {}, traits: {}, backgrounds: {}, acts: {},
});

function collect(c: Character, growth: boolean): HeroSupplement | undefined {
  const cat = catalogFor(c);
  const acts = c.supplement?.acts ?? {};
  const sheet = derive(c, cat);
  const result = empty();
  function include<K extends typeof families[number]>(kind: K, id?: string | null) {
    if (!id || !Object.hasOwn(cat[kind], id)) return;
    const row = cat[kind][id];
    if (!row.source || row.source === "srd") return;
    Object.assign(result[kind], { [id]: row });
    const key = kind === "features" ? id : kind === "traits" ? "trait:" + id : kind === "feats" ? "feat:" + id : "";
    if (key && Object.hasOwn(acts, key)) result.acts[key] = acts[key];
  }
  // Another book may put an SRD spell on the list of a class (TCE). The table has the spell, but not that list.
  const lists = new Set(sheet.casting.map(caster => caster.list ?? caster.classId)), linked = new Set<string>();
  if (divineLevel(c)) lists.add("cleric");
  function chosen(id: string) {
    include("spells", id);
    if (linked.has(id) || !Object.hasOwn(cat.spells, id)) return;
    linked.add(id);
    for (const classId of cat.spells[id].added ?? []) if (lists.has(classId)) (result.classSpells ??= []).push({ spell: id, classId });
  }
  include("races", c.raceId);
  include("subraces", c.subraceId);
  include("backgrounds", c.backgroundId);
  // An own background stays a draft while another one is chosen, and it travels too.
  include("backgrounds", c.customBackground?.equipmentId);
  for (const entry of c.classes) {
    include("classes", entry.classId);
    include("subclasses", entry.subclassId);
    if (!entry.subclassId || result.subclasses[entry.subclassId]) continue;
    // Links added to otherwise shared SRD definitions by the personal builder.
    // PHB 2014 pp. 60, 68–69. Retain only grants active at this level.
    for (const row of subclassSpells(c, entry, cat)) {
      if ((entry.subclassId === "life" && row.spell === "guardian-of-faith") ||
          (entry.subclassId === "land" && row.feature === "circle-of-the-land-underdark")) {
        (result.granted ??= []).push({ subclass: entry.subclassId, ...row });
      }
    }
  }
  for (const f of sheet.features) {
    include("features", f.feature.id);
    for (const g of grantedChoices(f.feature)) for (const spell of pickedGrants(c, g, cat)) include("spells", spell);
  }
  for (const row of sheet.traits) include("traits", row.id);
  for (const row of sheet.feats) {
    include("feats", row.id);
    include("features", trainingOf("feat:" + row.id)?.learn?.from);
  }
  for (const entry of listedSpells(c, sheet)) include("spells", entry.spell.id);
  for (const spell of c.spells) chosen(spell.id);
  // A set may hold what is not prepared today. On a rest at the table all of it has to be at hand.
  for (const set of c.spellSets ?? []) set.spells.forEach(chosen);
  include("spells", c.concentration);
  for (const effect of c.vitals?.effects ?? []) include("spells", effect.id);
  if (growth) {
    const next = ahead(c, cat);
    for (const kind of ["classes", "subclasses", "features", "traits", "feats", "spells"] as const) next[kind].forEach(id => include(kind, id));
    const rows = <T>(old: T[] = [], added: T[]) => [...new Map([...old, ...added].map(row => [JSON.stringify(row), row])).values()];
    const classSpells = rows(result.classSpells, next.classSpells), granted = rows(result.granted, next.granted);
    if (classSpells.length) result.classSpells = classSpells;
    if (granted.length) result.granted = granted;
    result.links = next.links;
    result.growth = 1;
  }
  return result.granted?.length || result.classSpells?.length || families.some(f => Object.keys(result[f]).length) ? result : undefined;
}

/** Ids of everything the hero may still meet on the way to level 20, of any book. A playtest subclass
 * is on offer only once it has been chosen, see SubclassAccess.tsx. */
function ahead(c: Character, cat: Catalog) {
  const classes = new Set(c.classes.map(entry => entry.classId)), subclasses = new Set<string>();
  const released = (row?: { source?: string }) => !!row && row.source !== "ua";
  for (const { classId, subclassId } of c.classes) {
    if (subclassId) subclasses.add(subclassId);
    else for (const id of cat.classes[classId]?.subclasses ?? []) if (released(cat.subclasses[id])) subclasses.add(id);
  }

  const features = new Set(Object.values(cat.features).filter(f => classes.has(f.class) &&
    (f.subclass ? subclasses.has(f.subclass) : released(f))));
  const links: { owner: string; id: string }[] = [];
  const optionsOf = (f: Feature) => [...f.choice?.options ?? [], ...f.invocations ?? []]
    .flatMap(id => id && released(cat.features[id]) ? [cat.features[id]] : []);
  const feats = Object.values(cat.feats).filter(released);
  for (const feat of feats) {
    const list = trainingOf("feat:" + feat.id)?.learn?.from;
    if (list && cat.features[list]) features.add(cat.features[list]);
  }
  // An option may bring options of another subclass: a fighting style of TCE teaches a maneuver of the Battle Master.
  for (const f of features) for (const option of optionsOf(f)) {
    features.add(option);
    if (f.source === "srd" && option.source !== "srd") links.push({ owner: f.id, id: option.id });
  }

  // A race opens some of its traits, choices and spells at a later level.
  const race = cat.races[c.raceId], subrace = c.subraceId ? cat.subraces[c.subraceId] : undefined;
  const traits = new Set([...race?.traits ?? [], ...subrace?.traits ?? []].filter(id => !subrace?.removeTraits?.includes(id)));
  for (const id of traits) for (const option of cat.traits[id]?.options ?? []) traits.add(option);

  const spells = new Set<string>(), classSpells = new Map<string, { spell: string; classId: string }>();
  const link = (spell: Spell, classId: string) => classSpells.set(spell.id + ":" + classId, { spell: spell.id, classId });
  const lists = new Set(classes);
  for (const id of subclasses) {
    const sub = cat.subclasses[id];
    if (sub?.casting) lists.add(sub.casting.list);
    sub?.spells.forEach(row => spells.add(row.spell));
  }
  // The Divine Soul of XGE takes any spell of the cleric, not only the one that comes with the subclass.
  if ([...features].some(f => f.id === divineMagic)) lists.add("cleric");
  for (const row of [...features, ...feats, ...[...traits].flatMap(id => cat.traits[id] ?? [])]) {
    for (const effect of row.effects ?? []) {
      if (effect.k === "spells") effect.spells.forEach(({ spell }) => spells.add(spell));
      if (effect.k === "spellChoice") for (const spell of cat.spellList) if (released(spell) && fitsSpellChoice(effect, spell)) spells.add(spell.id);
    }
  }
  for (const id of traits) cat.traits[id]?.spellOptions?.forEach(spell => spells.add(spell));
  // Magical Secrets, the Book of Shadows, a cantrip of another class. The spellbook adds nothing to the lists.
  const grants = [...features].flatMap(f => grantedChoices(f)).filter(grant => !grant.book);
  for (const spell of cat.spellList.filter(released)) {
    const open = grants.filter(grant => matchesGrant(grant, spell, c));
    if (open.length || spell.classes.some(id => lists.has(id)) || spell.subclasses.some(id => subclasses.has(id))) spells.add(spell.id);
    for (const id of spell.added ?? []) if (lists.has(id) || open.some(grant => grant.list === id)) link(spell, id);
  }
  // The gifts of two sorcerous origins of TCE may be exchanged for spells of other classes.
  for (const subclassId of subclasses) {
    const at = (level: number): Character => ({ ...c, spells: [], choices: {},
      classes: [{ classId: cat.subclasses[subclassId]?.class, subclassId, level, hpRolls: [] }] });
    const exchange = originExchange(at(20), at(19), cat);
    for (const spell of exchange?.rows.flatMap(row => exchange.options(row.key)) ?? []) {
      spells.add(spell.id);
      spell.added?.forEach(id => link(spell, id));
    }
  }

  // PHB 2014 pp. 68–69. A circle of another book gives its spells through a subclass of the SRD.
  const granted = [...subclasses].flatMap(id => cat.subclasses[id]?.source !== "srd" ? [] : cat.subclasses[id].spells
    .filter(row => row.feature && cat.features[row.feature]?.source !== "srd").map(row => ({ subclass: id, ...row })));
  return { classes, subclasses, features: [...features].map(f => f.id), traits, feats: feats.map(f => f.id), spells, links, granted,
    classSpells: [...classSpells.values()] };
}

/** PHB 2014 p. 68. Files saved before the end of December 2026 say so of every druid who has the land of the circle, or may
 * still have it. The SRD of the sheet knows it itself now, and nobody writes this any more. */
function choosesLand(c: Character, growth: boolean): boolean {
  const cat = catalogFor(c), features = growth ? ahead(c, cat).features : derive(c, cat).features.map(row => row.feature.id);
  return features.includes("circle-of-the-land");
}

/** Structural validation happens before the first derive(). Require every
 * attached definition and grant to belong to the actual selected hero too. */
export function checkSupplementScope(c: Character) {
  const input = c.supplement;
  if (!input) return;
  // The size only decides what a file is written with.
  const growth = input.growth === 1, own = collect(c, growth), expected = own ?? empty();
  const problem = "В файле есть данные, которые не относятся к выбранному герою.";
  if (!own && !input.circleChoice || input.circleChoice && !choosesLand(c, growth)) throw new Error(problem);
  for (const category of [...families, "acts"] as const) {
    if (Object.keys(input[category]).some(id => !Object.hasOwn(expected[category], id))) throw new Error(problem);
  }
  // A device with more books knows more links of the same spells.
  const links = new Set(expected.classSpells?.map(({ spell, classId }) => spell + ":" + classId));
  if (input.classSpells?.some(({ spell, classId }) => !links.has(spell + ":" + classId))) throw new Error(problem);
  const options = new Set(expected.links?.map(({ owner, id }) => owner + ":" + id));
  if (input.links?.some(({ owner, id }) => !options.has(owner + ":" + id))) throw new Error(problem);
  // What is missing is no fault: a level taken at a table brings no gifts the table does not know, home adds them itself.
  const granted = new Set(expected.granted?.map(row => JSON.stringify(row)));
  if (input.granted?.some(row => !granted.has(JSON.stringify(row)))) throw new Error(problem);
}

/** The hero cannot take a level here: this program does not know its class or subclass, and no file has brought them to level 20. */
export function needsBooks(c: Character): boolean {
  return c.supplement?.growth !== 1 && c.classes.some(({ classId, subclassId }) =>
    !Object.hasOwn(catalog.classes, classId) || !!subclassId && !Object.hasOwn(catalog.subclasses, subclassId));
}

/** What this program does not know itself. With all the books at home nothing is left. */
export function ownBooks(s: HeroSupplement): HeroSupplement | undefined {
  const { classSpells: links, granted: gifts, circleChoice: _, ...own } = s;
  for (const kind of families) {
    Object.assign(own, { [kind]: Object.fromEntries(Object.entries(s[kind]).filter(([id]) => !Object.hasOwn(catalog[kind], id))) });
  }
  own.acts = Object.fromEntries(Object.entries(s.acts).filter(([key]) => {
    const [type, id] = key.split(":");
    return Object.hasOwn(!id ? own.features : type === "feat" ? own.feats : own.traits, id || type);
  }));
  if (own.links) own.links = own.links.filter(({ id }) => Object.hasOwn(own.features, id));
  const classSpells = links?.filter(({ spell, classId }) => !catalog.spells[spell]?.classes.includes(classId));
  const granted = gifts?.filter(({ subclass, ...gift }) => !catalog.subclasses[subclass]?.spells
    .some(row => row.spell === gift.spell && row.level === gift.level && row.feature === gift.feature));
  if (!granted?.length && !classSpells?.length && !families.some(kind => Object.keys(own[kind]).length)) return;
  return { ...own, ...(classSpells?.length && { classSpells }), ...(granted?.length && { granted }) };
}
