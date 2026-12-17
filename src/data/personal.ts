import type { Character } from "../rules/character";
import type { HeroSupplement } from "../rules/supplement";
import type { ActMap } from "../rules/acts";
import { catalog, type Catalog } from "./catalog";
import { ACTS } from "./acts";

// The cache holds no active/current hero. Changing tabs, selecting a different
// hero or opening another file cannot affect rules outside this character.
const personal = new WeakMap<Character, { supplement: HeroSupplement; data: Catalog; acts: ActMap }>();

function extend<T>(base: Record<string, T>, extra: Record<string, T>) {
  const rows = { ...base };
  for (const [id, row] of Object.entries(extra)) {
    if (!Object.hasOwn(base, id)) rows[id] = row;
    else if (JSON.stringify(base[id]) !== JSON.stringify(row)) {
      throw new Error("Определение из файла конфликтует с локальным каталогом.");
    }
  }
  return rows;
}

function catalogWith(s: HeroSupplement, c: Character) {
  const spells = extend(catalog.spells, s.spells);
  const classes = extend(catalog.classes, s.classes);
  const subclasses = extend(catalog.subclasses, s.subclasses);
  const features = extend(catalog.features, s.features);
  const races = extend(catalog.races, s.races);
  const subraces = extend(catalog.subraces, s.subraces);
  const backgrounds = extend(catalog.backgrounds, s.backgrounds);
  const traits = extend(catalog.traits, s.traits);
  const feats = extend(catalog.feats, s.feats);
  const acts = extend(ACTS, s.acts);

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
    if (row && !row.classes.includes(classId)) spells[spell] = { ...row, classes: [...row.classes, classId] };
  }
  for (const { subclass, ...grant } of s.granted ?? []) {
    const row = subclasses[subclass];
    if (row && !row.spells.some(g => g.spell === grant.spell && g.level === grant.level && g.feature === grant.feature)) {
      subclasses[subclass] = { ...row, spells: [...row.spells, grant] };
    }
  }
  // These are the two class-level additions made by the personal data builder.
  for (const id of ["bard-starting-tools", "monk-starting-tools"]) {
    const f = s.features[id];
    const cls = f && classes[f.class];
    if (cls && !cls.levels.some(l => l.features.includes(id))) {
      classes[cls.id] = { ...cls, levels: cls.levels.map(l => l.level === f.level ? { ...l, features: [...l.features, id] } : l) };
    }
  }
  // PHB 2014 p. 56, College of Lore. Personal data adds the choice to
  // an existing SRD feature; carry the selected proficiencies into the math.
  const bard = features["bonus-proficiencies"];
  if (s.features["bard-starting-tools"] && bard && !bard.effects) {
    features[bard.id] = { ...bard, effects: [{ k: "skillChoice", n: 3 }] };
  }
  // The personal builder links these optional entries back to an SRD
  // choice. Keep only the selected links on the game copy.
  for (const [owner, selections] of Object.entries(c.choices)) {
    const f = features[owner];
    if (!Object.hasOwn(catalog.features, owner) || !f) continue;
    const extra = selections.filter(id => {
      const selected = s.features[id];
      return selected?.class === f.class && (selected.parent === owner ||
        (owner === "additional-fighting-style" && selected.parent === "fighter-fighting-style") ||
        (f.invocations && selected.class === "warlock") ||
        (selected.parent === "metamagic-1" && owner.startsWith("metamagic-")));
    });
    if (!extra.length) continue;
    if (f.invocations) features[owner] = { ...f, invocations: [...new Set([...f.invocations, ...extra])] };
    else if (f.choice?.kind === "feature") {
      features[owner] = { ...f, choice: { ...f.choice, options: [...new Set([...(f.choice.options ?? []), ...extra])] } };
    }
  }
  // PHB 2014 pp. 68–69. The base SRD catalogue has the feature and the
  // choice, but the subclass level is missing from its link table.
  const land = subclasses.land;
  if (land && s.circleChoice && !land.levels.some(l => l.features.includes("circle-of-the-land"))) {
    subclasses.land = { ...land, levels: [...land.levels, { level: 3, features: ["circle-of-the-land"], cs: null }]
      .sort((a, b) => a.level - b.level) };
    features["circle-of-the-land"] = { ...features["circle-of-the-land"], level: 3 };
  }

  const data: Catalog = {
    ...catalog, spells, classes, races, subclasses, features, subraces, traits, backgrounds, feats,
    spellList: Object.values(spells), classList: Object.values(classes), raceList: Object.values(races),
  };
  return { data, acts };
}

function lookup(s: HeroSupplement, c: Character) {
  const hit = personal.get(c);
  if (hit?.supplement === s) return hit;
  const rows = { supplement: s, ...catalogWith(s, c) };
  personal.set(c, rows);
  return rows;
}

export function catalogFor(c: Character): Catalog {
  return c.supplement ? lookup(c.supplement, c).data : catalog;
}

export function actsFor(c: Character): ActMap {
  return c.supplement ? lookup(c.supplement, c).acts : ACTS;
}
