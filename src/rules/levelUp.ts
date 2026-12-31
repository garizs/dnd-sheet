import { heroLevelLimit, meetsRequirements, hasAsi as hasImprovement, hpAfterLevel, nextClasses, totalLevel } from "@garizs/dnd-core/progression";
import { catalogFor } from "../data/personal";
import { catalog as shared } from "../data/catalog";
import { cloneHero, type Character } from "./character";
import { staleChoices } from "./choices";
import { derive, type Sheet } from "./derive";
import { featureCount, grantedChoices, optionRestriction } from "./featureOptions";
import { changedGrowthInputs } from "./levelUpPreview";
import type { Ability, Feature } from "./types";

const abbr: Record<Ability, string> = { str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", int: "ИНТ", wis: "МДР", cha: "ХАР" };
export function multiclassRequirement(id: string, sheet: Sheet, catalog = shared) {
  const cls = catalog.classes[id];
  const any = cls.multiclass.some((r) => r.any);
  if (meetsRequirements(cls, sheet.scores)) return "";
  return cls.name + " · " + cls.multiclass.map((r) => `${abbr[r.ability]} ${r.min}`).join(any ? " или " : " и ");
}

export function cannotAddClass(c: Character, sheet: Sheet, id: string) {
  const catalog = catalogFor(c);
  return [...c.classes.map((e) => e.classId), id].map((k) => multiclassRequirement(k, sheet, catalog)).filter(Boolean).join(", ");
}

export function advance(c: Character, id: string): Character {
  const classes = nextClasses(c, id);
  const entry = c.classes.find(e => e.classId === id);
  if (!entry) {
    const blocked = cannotAddClass(c, derive(c), id);
    if (blocked) throw new Error(blocked);
  }
  const draft = cloneHero(c);
  draft.classes = classes;
  const catalog = catalogFor(c);
  // Older Land druids could only put the bonus cantrip in the ordinary spell list.
  // Reclassify one excess cantrip in the draft, preserving every playable spell.
  if (entry?.subclassId === "land" && entry.level >= 2 && !draft.choices["bonus-cantrip"]?.length) {
    const limit = catalog.classes.druid.levels[entry.level - 1].spell!.cantrips;
    const known = draft.spells.filter((s) => s.classId === "druid" && !s.always && catalog.spells[s.id]?.level === 0);
    const extra = known.filter((s) => catalog.spells[s.id].classes.includes("druid")).at(-1);
    if (known.length === limit + 1 && extra) {
      draft.choices["bonus-cantrip"] = [extra.id];
      draft.spells = draft.spells.filter((s) => s !== extra);
    }
  }
  return draft;
}

/** Rebuild the proposed level after an intervening edit. Changes in the live
 * build win over a conflicting answer, unrelated answers stay in the draft. */
export function refreshGrowth(original: Character, proposed: Character, current: Character, id: string) {
  const fresh = advance(current, id);
  const next = fresh.classes.find(entry => entry.classId === id)!;
  const old = original.classes.find(entry => entry.classId === id);
  const choice = proposed.classes.find(entry => entry.classId === id);
  if (!choice || choice.level !== next.level || next.subclassId !== (old?.subclassId ?? null)) {
    return { fresh, reset: true };
  }
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  next.subclassId = choice.subclassId;
  const replay = <T>(base: Record<string,T>, answer: Record<string,T>, target: Record<string,T>) => {
    for (const key of new Set([...Object.keys(base), ...Object.keys(answer)])) {
      if (!same(base[key], target[key]) || same(base[key], answer[key])) continue;
      if (answer[key] === undefined) delete target[key];
      else target[key] = structuredClone(answer[key]);
    }
  };
  replay(original.choices, proposed.choices, fresh.choices);
  replay(original.asi, proposed.asi, fresh.asi);
  for (const key of ["skills", "expertise"] as const) {
    if (same(original[key], current[key])) fresh[key] = [...proposed[key]];
  }
  const mine = (hero: Character) => hero.spells.filter(s => s.classId === id);
  if (same(mine(original), mine(current)) && !same(mine(original), mine(proposed))) {
    fresh.spells = [...fresh.spells.filter(s => s.classId !== id), ...structuredClone(mine(proposed))];
  }
  return { fresh, reset: false };
}

export function hasAsi(id: string, level: number, catalog = shared) {
  return hasImprovement(catalog.classes[id], level);
}

export function abilityImprovements(c: Character) {
  const catalog = catalogFor(c);
  return c.classes.flatMap((e) => catalog.classes[e.classId].levels
    .filter((l) => l.level <= e.level && hasAsi(e.classId, l.level, catalog))
    .map((l) => ({ key: `${e.classId}:${l.level}`, label: `${catalog.classes[e.classId].name}, ${l.level} уровень` })));
}

export function levelFeatures(before: Sheet, sheet: Sheet, c: Character, classId: string) {
  const level = c.classes.find((e) => e.classId === classId)!.level;
  const catalog = catalogFor(c);
  const previous = new Set(before.features.map(({ feature }) => feature.id));
  return sheet.features.filter((o) => o.classId === classId).map((o) => o.feature).filter((f) => {
    if (previous.has(f.id)) return featureCount(f, level, catalog) > featureCount(f, level - 1, catalog) || !!f.invocations ||
      ["artificer-infuse-item", "rune-knight-rune-carver"].includes(f.id);
    if (f.choice || f.invocations || grantedChoices(f, catalog).length || f.effects?.length) return true;
    if (f.parent) return false;
    return !/improvement-\d$|ability-score-improvement/.test(f.id) && !/feature$/i.test(f.en);
  });
}

export function optionProblem(f: Feature, c: Character, level: number, before?: Character) {
  const picked = c.choices[f.id] ?? [];
  if (!f.invocations && f.choice?.kind !== "feature") return;
  const catalog = catalogFor(c);
  if (picked.length > featureCount(f, level, catalog)) return "Выбрано слишком много вариантов умения.";
  if (f.id === "four-elements-disciplines" && level === 3 && !picked.includes("discipline-elemental-attunement"))
    return "На 3 уровне обязательна практика «Родство со стихией».";
  const old = before?.choices[f.id] ?? [];
  if (old.filter((id) => !picked.includes(id)).length > 1) return "За уровень можно заменить только один из прежних вариантов.";
  for (const id of picked) {
    const opt = catalog.features[id];
    if (!opt || !(f.invocations ?? f.choice?.options)?.includes(id)) return "Недопустимый вариант умения";
    const why = optionRestriction(c, f, opt, level);
    if (why) return `${opt.name} · ${why}`;
  }
}

/** Everything a level changes. The rest belongs to the live hero. */
const GROWN = ["classes", "hpMethod", "asi", "spells", "skills", "expertise", "choices"] as const;

/** Everything a level may change. */
export type Growth = Pick<Character, (typeof GROWN)[number]>;
export const growthOf = (c: Character) => Object.fromEntries(GROWN.map(key => [key, c[key]])) as Growth;

/** The proposed level laid over the hero as he is now: at the table he loses hits and spends slots while the player chooses. */
export function grownOver(current: Character, draft: Growth): Character {
  return { ...current, ...Object.fromEntries(GROWN.map((key) => [key, draft[key]])) };
}

/** Copy progression only. The character's HP deficit, conditions and expended resources survive.
 * The draft is never shared with the hero: a refused level is offered again as it was. */
export function applyLevel(x: Character, draft: Character, previous: Sheet, next: Sheet) {
  // A second click, a stale dialog or an old table projection cannot award a level.
  if (x.id !== draft.id || totalLevel(x) !== previous.level || next.level !== previous.level + 1 ||
      totalLevel(draft) !== next.level || next.level > heroLevelLimit ||
      x.classes.some((old, i) => {
        const fresh = draft.classes[i];
        return old.classId !== fresh?.classId || old.level > fresh.level || old.level + 1 < fresh.level;
      })) return false;
  // A copy of the hero is counted: the catalogue of an old file is kept by the object and follows its choices.
  const max = () => derive({ ...x }).hpMax.value;
  const before = max();
  Object.assign(x, structuredClone(Object.fromEntries(GROWN.map((key) => [key, draft[key]]))));
  for (const s of staleChoices(draft, next)) delete x.choices[s.key];
  x.hp.current = hpAfterLevel(x.hp.current, before, max());
  return true;
}

/** The same level on whatever version of the hero the table holds by now. False: the choices were made for another build. */
export function raiseLevel(x: Character, base: Character, draft: Character, previous: Sheet, next: Sheet) {
  // The first answer may have been lost on the way.
  if (x.classes.length === draft.classes.length && x.classes.every((e, i) => {
    const taken = draft.classes[i];
    return e.classId === taken.classId && e.level === taken.level && e.subclassId === taken.subclassId;
  })) return true;
  return !changedGrowthInputs(base, x, true).length && applyLevel(x, draft, previous, next);
}
