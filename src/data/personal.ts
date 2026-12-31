import type { Character } from "../rules/character";
import type { HeroSupplement } from "../rules/supplement";
import type { Feature } from "../rules/types";
import { catalog, type Catalog } from "./catalog";

type Rows = { data: Catalog };
// The cache holds no active/current hero. Changing tabs, selecting a different
// hero or opening another file cannot affect rules outside this character.
const personal = new WeakMap<Character, Rows & { supplement: HeroSupplement }>();
// Data with links does not depend on the choices of the hero, so all its copies share one catalogue.
const shared = new WeakMap<HeroSupplement, Rows>();

/** A hero file may be older than the local catalogue. The same entry of the same book keeps
 * its local text and numbers. A file can never rename one or claim an id of another book. */
function extend<T extends { source?: string; en?: string }>(base: Record<string, T>, extra: Record<string, T>) {
  const rows = { ...base };
  for (const [id, row] of Object.entries(extra)) {
    if (!Object.hasOwn(base, id)) rows[id] = row;
    else if (base[id].source !== row.source || base[id].en !== row.en) {
      throw new Error("Определение из файла конфликтует с локальным каталогом.");
    }
  }
  return rows;
}

/** Choices of the SRD that hero files saved before the end of December 2026 bring as rows of the PHB. */
const joined = ["bard-starting-tools", "monk-starting-tools"];
/** The book data without those rows. Nothing else in them: the hero needs none. */
export function withoutJoined(s: HeroSupplement): HeroSupplement | undefined {
  const known = joined.filter(id => Object.hasOwn(s.features, id) && catalog.features[id]?.source === "srd" &&
    s.features[id].source === "phb" && s.features[id].en === catalog.features[id].en);
  if (!known.length) return s;
  const features = Object.fromEntries(Object.entries(s.features).filter(([id]) => !known.includes(id)));
  const { version, pages, ...rest } = { ...s, features };
  return Object.values(rest).some(part => typeof part !== "object" || Object.keys(part).length) ? { ...s, features } : undefined;
}

/** Whether a private option may join a choice of the SRD: it names the same parent as the choice itself or
 * as one of its SRD options. Invocations of XGE name no parent. */
function fits(owner: Feature, option: Feature | undefined, features: Record<string, Feature>) {
  if (!option || option.class !== owner.class) return false;
  if (!option.parent) return !!owner.invocations && !option.subclass;
  return option.parent === owner.id || !!owner.choice?.options?.some(id => !!id && features[id]?.parent === option.parent);
}

function catalogWith(s: HeroSupplement, c: Character): Rows {
  const spells = extend(catalog.spells, s.spells);
  const classes = extend(catalog.classes, s.classes);
  const subclasses = extend(catalog.subclasses, s.subclasses);
  const features = extend(catalog.features, s.features);
  const races = extend(catalog.races, s.races);
  const subraces = extend(catalog.subraces, s.subraces);
  const backgrounds = extend(catalog.backgrounds, s.backgrounds);
  const traits = extend(catalog.traits, s.traits);
  const feats = extend(catalog.feats, s.feats);
  // Every card belongs to an entry checked above.

  // A class of another book names all its subclasses, the file brings only some of them.
  for (const { id } of Object.values(s.classes)) {
    const cls = classes[id];
    classes[id] = { ...cls, subclasses: cls.subclasses.filter(sub => Object.hasOwn(subclasses, sub)) };
  }
  // Extend references of SRD rows without replacing definitions, mutating
  // the global catalogue or introducing a second copy of a class or spell.
  for (const entry of Object.values(s.subclasses)) {
    const cls = classes[entry.class];
    if (cls && !cls.subclasses.includes(entry.id)) {
      classes[cls.id] = { ...cls, subclasses: [...cls.subclasses, entry.id] };
    }
  }
  for (const entry of Object.values(s.subraces)) {
    const race = races[entry.race];
    if (race && !race.subraces.includes(entry.id)) {
      races[race.id] = { ...race, subraces: [...race.subraces, entry.id] };
    }
  }
  for (const { spell, classId } of s.classSpells ?? []) {
    const row = spells[spell];
    if (row && !row.classes.includes(classId)) {
      spells[spell] = { ...row, classes: [...row.classes, classId], added: [...row.added ?? [], classId] };
    }
  }
  for (const { subclass, ...grant } of s.granted ?? []) {
    const row = subclasses[subclass];
    if (row && !row.spells.some(g => g.spell === grant.spell && g.level === grant.level && g.feature === grant.feature)) {
      subclasses[subclass] = { ...row, spells: [...row.spells, grant] };
    }
  }
  // A book adds options to choices of the SRD: fighting styles, metamagic, invocations. A file with links names all
  // of them, so they are on offer before the choice. An earlier file knows only what the hero has selected.
  const options = new Map<string, string[]>();
  for (const { owner, id } of s.links ?? Object.entries(c.choices).flatMap(([owner, ids]) => ids.map(id => ({ owner, id })))) {
    options.set(owner, [...options.get(owner) ?? [], id]);
  }
  for (const [owner, ids] of options) {
    const f = Object.hasOwn(catalog.features, owner) ? features[owner] : undefined;
    if (!f || s.links && f.source !== "srd") continue;
    const extra = ids.filter(id => Object.hasOwn(s.features, id) && fits(f, s.features[id], catalog.features));
    if (!extra.length) continue;
    if (f.invocations) features[owner] = { ...f, invocations: [...new Set([...f.invocations, ...extra])] };
    else if (f.choice?.kind === "feature") {
      features[owner] = { ...f, choice: { ...f.choice, options: [...new Set([...(f.choice.options ?? []), ...extra])] } };
    }
  }

  const data: Catalog = {
    ...catalog, spells, classes, races, subclasses, features, subraces, traits, backgrounds, feats,
    spellList: Object.values(spells), classList: Object.values(classes), raceList: Object.values(races),
  };
  return { data };
}

function lookup(s: HeroSupplement, c: Character): Rows {
  if (s.links) {
    const rows = shared.get(s) ?? catalogWith(s, c);
    shared.set(s, rows);
    return rows;
  }
  const hit = personal.get(c);
  if (hit?.supplement === s) return hit;
  const rows = { supplement: s, ...catalogWith(s, c) };
  personal.set(c, rows);
  return rows;
}

export function catalogFor(c: Character): Catalog {
  return c.supplement ? lookup(c.supplement, c).data : catalog;
}
