import { catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import type { SpellcastingInfo } from "./derive";
import type { Spell } from "./types";
import { divineLevel, divineMagic, grantedChoices, pickedGrants, wizardSpellFeature } from "./featureOptions";
import { classSpellsWithOrigin, originExchange } from "./spellOrigins";

export const preparesFromList = (classId: string) => ["cleric", "druid", "paladin", "artificer"].includes(classId);

// Precompute the small set of spell-granting features once, not for each row of the browser.
const grantsByFeature = Object.values(catalog.features).map((f) => ({ f, grants: grantedChoices(f).filter((g) => !g.book) })).filter((item) => item.grants.length);

export function classGrantedSpellIds(c: Character, classId: string): Set<string> {
  const grantsHere = c.supplement
    ? grantsByFeature.concat(Object.values(c.supplement.features).filter(f => !Object.hasOwn(catalog.features, f.id))
      .map(f => ({ f, grants: grantedChoices(f).filter(g => !g.book) })).filter(row => row.grants.length))
    : grantsByFeature;
  const e = c.classes.find((x) => x.classId === classId);
  const ids = new Set(grantsHere.filter(({ f }) => e && f.class === classId && f.level <= e.level &&
    (!f.subclass || f.subclass === e.subclassId) && (!f.parent || c.choices[f.parent]?.includes(f.id)))
    .flatMap(({ grants }) => grants.flatMap((g) => pickedGrants(c, g))));
  if (classId === "warlock" && e && e.level >= 3 && c.choices["pact-boon"]?.includes("pact-of-the-chain")) ids.add("find-familiar");
  return ids;
}

/** Subclass lists use class level, never total character level. Patron spells are choices. */
export function subclassSpellAccess(c: Character, classId: string) {
  const catalog = catalogFor(c);
  const entry = c.classes.find((e) => e.classId === classId);
  const sub = entry?.subclassId ? catalog.subclasses[entry.subclassId] : undefined;
  const ids = new Set((entry ? classSpellsWithOrigin(c, entry) : []).map((s) => s.spell));
  if (classId === "wizard" && entry?.subclassId === "illusion" && entry.level >= 2) ids.add("minor-illusion");
  return { always: sub?.spellMode === "expanded" ? new Set<string>() : ids, expanded: sub?.spellMode === "expanded" ? ids : new Set<string>(), name: sub?.name };
}

// Artificers can exchange one cantrip per level. Other classes need an optional
// Tasha's versatility feature and a class level granting an ability improvement.
export function canReplaceCantrip(c: Character, id: string) {
  const catalog = catalogFor(c);
  if (id === "artificer") return true;
  const entry = c.classes.find((e) => e.classId === id);
  return !!entry && catalog.classes[id].levels[entry.level - 1]?.features.some((key) => key.includes("ability-score-improvement")) &&
    (c.choices["optional:" + id] ?? []).some((key) => catalog.features[key]?.class === id && key.endsWith("-versatility"));
}

export function selectableSpell(s: Spell, c: Character, caster: SpellcastingInfo): boolean {
  const access = subclassSpellAccess(c, caster.classId);
  return s.level <= caster.maxLevel && (s.level > 0 || caster.cantrips > 0) &&
    (s.classes.includes(caster.list ?? caster.classId) || access.expanded.has(s.id) || access.always.has(s.id)
      || (caster.classId === "sorcerer" && divineLevel(c) > 0 && s.classes.includes("cleric")));
}

function chosen(c: Character, caster: SpellcastingInfo) {
  const catalog = catalogFor(c);
  const always = subclassSpellAccess(c, caster.classId).always;
  const granted = classGrantedSpellIds(c, caster.classId);
  return c.spells.filter((s, i, all) => s.classId === caster.classId && !s.always && !always.has(s.id) && !granted.has(s.id) && catalog.spells[s.id] && all.findIndex((x) => x.id === s.id && x.classId === s.classId) === i);
}

export interface SpellSelectionStatus {
  cantrips: { count: number; limit: number };
  known: { count: number; limit: number } | null;
  prepared: { count: number; limit: number } | null;
  book: { count: number; limit: number | null } | null;
  issues: string[];
  ready: boolean;
}

/** Creation/level-up readiness: preparation is optional; known spells and cantrips must be filled.
 * An established wizard may copy more spells; only free level-up additions have a limit. */
export function spellSelectionStatus(c: Character, caster: SpellcastingInfo, before?: Character): SpellSelectionStatus {
  const catalog = catalogFor(c);
  const mine = chosen(c, caster);
  const spells = mine.filter((s) => catalog.spells[s.id].level > 0);
  const cantrips = { count: mine.length - spells.length, limit: caster.cantrips };
  const known = caster.known == null ? null : { count: spells.length, limit: caster.known };
  const prepared = caster.prepared ? { count: spells.filter((s) => s.prepared && !(s.classId === "wizard" && wizardSpellFeature(c, catalog.spells[s.id]) === "signature")).length, limit: caster.prepared.value } : null;
  const entry = c.classes.find((e) => e.classId === caster.classId);
  const oldLevel = before?.classes.find((e) => e.classId === caster.classId)?.level ?? 0;
  const old = before ? chosen(before, caster) : [];
  const oldBook = old.filter((s) => catalog.spells[s.id].level > 0);
  const book = caster.classId === "wizard" ? {
    count: spells.length,
    limit: before ? oldLevel > 0 ? oldBook.length + 2 * Math.max(0, (entry?.level ?? 0) - oldLevel) : 6 + 2 * Math.max(0, (entry?.level ?? 1) - 1) : c.created ? null : 6 + 2 * Math.max(0, (entry?.level ?? 1) - 1),
  } : null;
  const issues: string[] = [];
  const divine = caster.classId === "sorcerer" && divineLevel(c) > 0;
  if (divine && !classGrantedSpellIds(c, caster.classId).has(c.choices[divineMagic]?.[0])) issues.push("Божественная магия — выберите заклинание сверх лимита.");
  if (cantrips.count !== cantrips.limit) issues.push(`Заговоры: выберите ${cantrips.limit}, сейчас ${cantrips.count}.`);
  if (known && known.count !== known.limit) issues.push(`Известные заклинания: выберите ${known.limit}, сейчас ${known.count}.`);
  if (prepared && prepared.count > prepared.limit) issues.push(`Подготовлено ${prepared.count}; можно не более ${prepared.limit}.`);
  if (book?.limit != null && book.count !== book.limit) issues.push(`Книга заклинаний: выберите ${book.limit}, сейчас ${book.count}.`);
  if (mine.some((s) => !selectableSpell(catalog.spells[s.id], c, caster))) issues.push("Есть заклинания вне доступного списка или уровня класса.");
  if (before) {
    const exchange = caster.classId === "sorcerer" && originExchange(c,before);
    if (exchange && exchange.problem) issues.push(exchange.problem);
    const granted = classGrantedSpellIds(c, caster.classId);
    const removed = old.filter((s) => !granted.has(s.id) && !mine.some((x) => x.id === s.id));
    const removedCantrips = removed.filter((s) => catalog.spells[s.id].level === 0);
    if (removedCantrips.length && !canReplaceCantrip(c, caster.classId)) issues.push("Изученные заговоры на этом уровне не заменяются.");
    else if (removedCantrips.length > 1) issues.push("За уровень можно заменить только один заговор.");
    if (book && removed.some((s) => catalog.spells[s.id].level > 0)) issues.push("При повышении уровня уже записанные заклинания остаются в книге.");
    const gains = Math.max(0, (entry?.level ?? 0) - oldLevel);
    const previousBonus = before.choices[divineMagic]?.[0];
    const exchanged = divine && divineLevel(before) && previousBonus && previousBonus !== c.choices[divineMagic]?.[0] ? 1 : 0;
    if (known && removed.filter((s) => catalog.spells[s.id].level > 0).length + exchanged > gains) issues.push(`При повышении можно заменить не более ${gains} известных заклинаний.`);
  }
  // PHB: all but one spell at 3rd level, plus one at 8/14/20, must be from two schools.
  const sub = entry?.subclassId;
  const schools = sub === "eldritch-knight" ? ["abjuration", "evocation"] : sub === "arcane-trickster" ? ["enchantment", "illusion"] : null;
  if (schools) {
    const unrestricted = [3, 8, 14, 20].filter((lv) => lv <= (entry?.level ?? 0)).length;
    if (spells.filter((s) => !schools.includes(catalog.spells[s.id].school)).length > unrestricted) issues.push(`Заклинания других школ: не более ${unrestricted} на этом уровне класса.`);
    if (sub === "arcane-trickster" && !mine.some((s) => s.id === "mage-hand")) issues.push("Мистический ловкач обязательно знает «Волшебную руку».");
  }
  return { cantrips, known, prepared, book, issues, ready: issues.length === 0 };
}

/** Returns a reason instead of mutating a character. Removal always permits undoing a new choice. */
export function spellSelectionBlocked(c: Character, caster: SpellcastingInfo, s: Spell, before?: Character, prepare = false): string | null {
  const catalog = catalogFor(c);
  const access = subclassSpellAccess(c, caster.classId);
  if (access.always.has(s.id)) return "Всегда подготовлено; не занимает место в дневной подготовке.";
  if (classGrantedSpellIds(c, caster.classId).has(s.id)) return "Уже предоставлено умением класса. Измените выбор в этом умении.";
  const wizardFeature = caster.classId === "wizard" && wizardSpellFeature(c, s);
  if (wizardFeature && !prepare) return "Сначала измените выбор этого заклинания в умениях волшебника.";
  if (wizardFeature === "signature") return "Фирменное заклинание всегда подготовлено сверх лимита.";
  const current = c.spells.find((x) => x.classId === caster.classId && x.id === s.id);
  const selected = preparesFromList(caster.classId) && s.level > 0 ? current?.prepared : Boolean(current);
  if ((prepare ? current?.prepared : selected)) {
    const old = before?.spells.some((x) => x.classId === caster.classId && x.id === s.id);
    if (!prepare && old && !s.level) {
      if (!canReplaceCantrip(c, caster.classId)) return "Изученные заговоры не заменяются при повышении уровня (2014).";
      if (before?.spells.some((k) => k.classId === caster.classId && catalog.spells[k.id]?.level === 0 &&
        !c.spells.some((v) => v.classId === k.classId && v.id === k.id))) return "За уровень можно заменить только один заговор.";
    }
    if (!prepare && old && caster.classId === "wizard") return "Это заклинание уже было в книге до повышения уровня.";
    return null;
  }
  if (!selectableSpell(s, c, caster)) return "Недоступно этому классу на текущем уровне.";
  const status = spellSelectionStatus(c, caster, before);
  if (s.level === 0 && status.cantrips.count >= status.cantrips.limit) return "Достигнут лимит заговоров.";
  if (s.level > 0 && (prepare || preparesFromList(caster.classId)) && status.prepared && status.prepared.count >= status.prepared.limit) return "Достигнут лимит подготовки. Сначала снимите подготовку с другого заклинания.";
  if (s.level > 0 && !prepare && status.known && status.known.count >= status.known.limit) return "Достигнут лимит известных. Сначала уберите заклинание для замены.";
  if (s.level > 0 && !prepare && status.book?.limit != null && status.book.count >= status.book.limit) return "Все бесплатные заклинания книги выбраны.";
  return null;
}
