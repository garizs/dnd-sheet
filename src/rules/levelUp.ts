import { meetsRequirements, hasAsi as hasImprovement, hpAfterLevel, nextClasses } from "@garizs/dnd-core/progression";
import { catalogFor } from "../data/personal";
import { catalog } from "../data/catalog";
import type { Character } from "./character";
import { staleChoices } from "./choices";
import { derive, type Sheet } from "./derive";
import { featureCount, grantedChoices, optionRestriction } from "./featureOptions";
import type { Ability, Feature } from "./types";

const abbr: Record<Ability, string> = { str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", int: "ИНТ", wis: "МДР", cha: "ХАР" };
export function multiclassRequirement(id: string, sheet: Sheet) {
  const cls = catalog.classes[id];
  const any = cls.multiclass.some((r) => r.any);
  if (meetsRequirements(cls, sheet.scores)) return "";
  return cls.name + " · " + cls.multiclass.map((r) => `${abbr[r.ability]} ${r.min}`).join(any ? " или " : " и ");
}

export function cannotAddClass(c: Character, sheet: Sheet, id: string) {
  return [...c.classes.map((e) => e.classId), id].map((k) => multiclassRequirement(k, sheet)).filter(Boolean).join(", ");
}

export function advance(c: Character, id: string): Character {
  const classes = nextClasses(c, id);
  const entry = c.classes.find(e => e.classId === id);
  if (!entry) {
    const blocked = cannotAddClass(c, derive(c), id);
    if (blocked) throw new Error(blocked);
  }
  const draft = structuredClone(c);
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

export function hasAsi(id: string, level: number) {
  return hasImprovement(catalog.classes[id], level);
}

export function abilityImprovements(c: Character) {
  return c.classes.flatMap((e) => catalog.classes[e.classId].levels
    .filter((l) => l.level <= e.level && hasAsi(e.classId, l.level))
    .map((l) => ({ key: `${e.classId}:${l.level}`, label: `${catalog.classes[e.classId].name}, ${l.level} уровень` })));
}

export function levelFeatures(before: Sheet, sheet: Sheet, c: Character, classId: string) {
  const level = c.classes.find((e) => e.classId === classId)!.level;
  const previous = new Set(before.features.map(({ feature }) => feature.id));
  return sheet.features.filter((o) => o.classId === classId).map((o) => o.feature).filter((f) => {
    if (previous.has(f.id)) return featureCount(f, level) > featureCount(f, level - 1) || !!f.invocations ||
      ["artificer-infuse-item", "rune-knight-rune-carver"].includes(f.id);
    if (f.choice || f.invocations || grantedChoices(f).length || f.effects?.length) return true;
    if (f.parent) return false;
    return !/improvement-\d$|ability-score-improvement/.test(f.id) && !/feature$/i.test(f.en);
  });
}

export function optionProblem(f: Feature, c: Character, level: number, before?: Character) {
  const picked = c.choices[f.id] ?? [];
  if (!f.invocations && f.choice?.kind !== "feature") return;
  if (picked.length > featureCount(f, level)) return "Выбрано слишком много вариантов умения.";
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

/** Copy progression only. The character's HP deficit, conditions and expended resources survive. */
export function applyLevel(x: Character, draft: Character, previous: Sheet, next: Sheet) {
  const choices = { ...draft.choices };
  for (const s of staleChoices(draft, next)) delete choices[s.key];
  x.classes = draft.classes;
  x.hpMethod = draft.hpMethod;
  x.asi = draft.asi;
  x.spells = draft.spells;
  x.skills = draft.skills;
  x.expertise = draft.expertise;
  x.choices = choices;
  x.hp.current = hpAfterLevel(x.hp.current, previous.hpMax.value, next.hpMax.value);
}
