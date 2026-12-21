import { arcaneGate, applyArcaneSpell, effectiveComponents, specialSource, startHarvest } from "./profiles/arcaneSpells";
import { artificerFocus } from "./profiles/artificer";
import { computeSpell } from "./spellcalc";
import { canMoveMark } from "./profiles/ranger";
import { isBookBlocked, onPactSpell } from "./profiles/warlock";
import { bardSpellCast } from "./profiles/bard";
import { applyDivineSpell, divineGate, hasStarMap, MAP_BOLT } from "./divineSpells";
import type { Character } from "./character";
import { abilityShort, calc, derive, type Sheet } from "./derive";
import { spellEconomy } from "./acts";
import { listedSpells, spellListKey, type ListedSpell } from "./listedSpells";
import { actualSpell, castSeconds, needsMaterials, spellPayments } from "./spellPlan";
import { castSpell, spellCastingBlocked } from "./spellcasting";
import { economyReason, spendEconomy, turnMut } from "./turn";
import { advanceTime, endSpellEffect, getSpellEffect, markSpellEffect } from "./vitals";
import { applyWizardCast, spendResources } from "./resources";
import type { PendingSpell, SpellDraft } from "./pendingSpell";
import { catalogFor } from "../data/personal";
import { ABILITIES, type Ability, type Spell } from "./types";

export type { SpellDraft, PendingSpell } from "./pendingSpell";

export const elements = ["acid", "cold", "fire", "lightning", "poison", "thunder"];
export const sorcery = "sorcery-points";
export const adept = "metamagic-adept-points";
export const metaId = (key: string) => "metamagic-" + key + "-spell";
export const metaPrice = (key: string, slot: number) => key === "twinned" ? Math.max(slot, 1)
  : ["quickened", "seeking"].includes(key) ? 2 : key === "heightened" ? 3 : 1;

export function knownMeta(c: Character, sheet: Sheet, key: string) {
  const id = metaId(key);
  return sheet.features.some(f => f.feature.id === id) ||
    Object.entries(c.choices).some(([k, ids]) => /metamagic/.test(k) && ids.includes(id) &&
      sheet.resources.some(r => r.id === (/adept/.test(k) ? adept : sorcery)));
}

export function metaAvailable(s: Spell, slot: number, key: string) {
  switch (key) {
    case "quickened": return spellEconomy(s.cast).economy === "action";
    case "distant": return s.range === "Касание" || parseInt(s.range) >= 5 && /фут/.test(s.range);
    case "extended": return /\d+ (?:минут|час)/.test(s.dur);
    case "subtle": return s.comp.some(v => /^[ВСVS]$/.test(v));
    case "heightened":
    case "careful": return !!s.save;
    case "transmuted": return s.dmg?.some(d => elements.includes(d.type ?? "")) ?? false;
    case "twinned": return !s.aoe && s.range !== "На себя" && !["magic-missile", "scorching-ray", "eldritch-blast", "bless",
      "bane", "steel-wind-strike", "chaos-bolt", "chain-lightning", "mass-healing-word", "fire-bolt", "light", "aid", "spiritual-weapon", "sleep"].includes(s.id) &&
      !(slot > s.level && ["fly", "hold-person", "hold-monster", "invisibility", "charm-person", "longstrider"].includes(s.id));
    default: return false;
  }
}

export function availablePoints(sheet: Sheet, id: string) {
  const resource = sheet.resources.find(r => r.id === id);
  return resource ? Math.max(0, resource.max - resource.used) : 0;
}

/** The row, the read-only description and a new cast start with the same source.
 * Keep a spent slot's identity for the disabled state and for manual switching. */
export function spellPaymentPlan(c: Character, sheet: Sheet, access: ListedSpell, table = false) {
  const { spell, classId, fixedSlot } = access;
  const sources = spellPayments(c, sheet, access, table);
  const source = sources.find(p => p.left > 0) ?? sources[0];
  const needsPayment = !table && !source?.left && !access.resourceId && !access.ritualOnly && !fixedSlot && spell.level > 0;
  const special = needsPayment && availablePoints(sheet, sorcery) >= spell.level
    ? specialSource(c, sheet, classId, spell) : undefined;
  const divine = needsPayment && hasStarMap(sheet, classId, spell.id) && availablePoints(sheet, MAP_BOLT)
    ? "card" as const : undefined;
  const slot = special || divine ? spell.level : fixedSlot ?? source?.level ?? spell.level;
  const resource = special ? {id:sorcery, n:slot} : divine ? {id:MAP_BOLT, n:1} : undefined;
  return { sources, source, special, divine, slot, resource };
}

export function pointsCost(price: number, fromAdept: number) {
  return { ...(fromAdept < price && { [sorcery]: price - fromAdept }), ...(fromAdept && { [adept]: fromAdept }) };
}

type ClassPointCost = Pick<SpellDraft, "slot" | "special" | "resist">;
const classPointCost = (d: ClassPointCost) => (d.special ? d.slot : 0) + Number(!!d.resist);

/** Reserve class-only costs before assigning any points to metamagic. */
export function availableForMeta(sheet: Sheet, d: ClassPointCost) {
  const remaining = Math.max(0, availablePoints(sheet, sorcery) - classPointCost(d));
  const bonus = availablePoints(sheet, adept);
  return {
    remaining, bonus, total:remaining + bonus,
    fromFeat: (cost: number) => Math.min(bonus, Math.max(0, cost - remaining)),
  };
}

/** Multiple powers on one cast share the same class reserve. Only the metamagic part may use Adept. */
export function spellPointCosts(d: SpellDraft) {
  const costs: Record<string,number> = d.meta ? pointsCost(metaPrice(d.meta, d.slot), d.adept ?? 0) : {};
  const classOnly = classPointCost(d);
  if (classOnly) costs[sorcery] = (costs[sorcery] ?? 0) + classOnly;
  return costs;
}

export function metaReason(c: Character, sheet: Sheet, s: Spell, draft: SpellDraft) {
  const key = draft.meta;
  if (!key) return null;
  if (!knownMeta(c, sheet, key) || !metaAvailable(s, draft.slot, key) || draft.ritual || draft.extendedCast || draft.repeat)
    return "Этот вариант метамагии здесь недоступен. Снимите выбор.";
  const price = metaPrice(key, draft.slot);
  const fromAdept = draft.adept ?? 0;
  if (fromAdept < 0 || fromAdept > price || !Number.isInteger(fromAdept) ||
      fromAdept > availablePoints(sheet, adept) || price - fromAdept > availablePoints(sheet, sorcery))
    return "Не хватает единиц чародейства. Измените оплату или снимите выбор.";
  if (key === "transmuted" && (!elements.includes(draft.element ?? "") || s.dmg?.some(e => e.type === draft.element)))
    return "Выберите другой тип урона.";
  return null;
}

export interface FeatureCasting {
  sourceKey: string;
  id: string;
  name: string;
  classId: string;
  ability: Ability;
  resource: string;
  cost: number;
  slot?: number;
  pact?: boolean;
}

export const emptyBodyProjection: FeatureCasting = {
  sourceKey: "empty-body", classId: "monk", ability: "wis", id: "astral-projection",
  resource: "ki", cost: 8, name: "Пустое тело · только на себя",
};

export function featureSpellAccess(c: Character, f: FeatureCasting): ListedSpell | undefined {
  const original = catalogFor(c).spells[f.id];
  if (!original) return;
  const spell = f.sourceKey === "empty-body" && f.id === "astral-projection" ? {
    ...original, range: "На себя", comp: original.comp.filter(v => !["M", "М"].includes(v)), mat: null,
    desc: ["Только вы покидаете тело и выходите в Астральный план. Материалы не требуются.", ...original.desc.slice(1)],
  } : f.sourceKey === "alchemist-chemical-mastery" ? { ...original, comp: original.comp.filter(v => !["M", "М"].includes(v)), mat: null } : original;
  return { spell, classId: f.classId, always: true, prepared: true, note: f.name,
    fixedSlot: f.slot ?? spell.level, resourceId: f.resource };
}

export function featureCastingSheet(sheet: Sheet, f: FeatureCasting) {
  const parts = [{ label: "Мастерство", value: sheet.prof.value }, { label: abilityShort(f.ability), value: sheet.mods[f.ability] }];
  const caster = { classId: f.classId, className: f.name, ability: f.ability, attack: calc(parts), dc: calc([{ label: "База", value: 8 }, ...parts]),
    prepared: null, known: null, cantrips: 0, maxLevel: f.slot ?? 0, pact: false, list: null };
  return { ...sheet, casting: [caster, ...sheet.casting.filter(k => k.classId !== f.classId)] };
}

export function formBlocksMagic(c: Character, sheet: Sheet) {
  return !!c.vitals?.form && !sheet.features.some(f => f.feature.id === "beast-spells");
}

export function shapeCastingBlocked(c: Character, sheet: Sheet, l: ListedSpell, s = l.spell) {
  if (c.vitals?.form) {
    if (l.classId !== "druid" || formBlocksMagic(c, sheet))
      return "В этом облике нельзя накладывать заклинания.";
    const arch = sheet.features.some(f => f.feature.id === "archdruid");
    if (s.comp.some(v => v === "М" || v === "M") && (!arch || needsMaterials(s, l.classId)))
      return "В облике недоступны необходимые материальные компоненты.";
  }
  return null;
}

export function spellGate(c: Character, sheet: Sheet, l: ListedSpell, d: SpellDraft, finishing = false, table = false, feature?: FeatureCasting) {
  const s = effectiveComponents(actualSpell(l.spell, d.slot, d.meta), d);
  if (d.throwFlame !== undefined && s.id !== "produce-flame") return "Проверьте заклинание.";
  if (d.repeat && s.id === "produce-flame") {
    const flame = getSpellEffect(c, s.id);
    if (!flame?.remaining || flame.slot !== d.slot || flame.cast !== d.flameCast ||
        flame.classId && flame.classId !== d.classId || flame.flameType !== d.element)
      return "Пламя уже погасло или изменилось. Проверьте действующий эффект.";
    if (d.throwFlame === undefined || d.meta || d.ready || d.ritual) return "Выберите, что сделать с пламенем.";
    return economyReason(c, "action");
  }
  if (d.hexAbility !== undefined && (s.id !== "hex" || !ABILITIES.includes(d.hexAbility)))
    return "Выберите характеристику для помехи.";
  const arcane = arcaneGate(c, sheet, s, d);
  if (arcane) return arcane;
  if (isBookBlocked(c, s.id, d.classId, !!d.ritual)) return "Книги теней нет при вас.";
  const divine = divineGate(c, sheet, d);
  if (divine) return divine;
  if (d.repeat) {
    const e = getSpellEffect(c, s.id);
    if (!e || e.slot !== d.slot || s.id !== "spiritual-weapon") return "Эффект уже не действует.";
    return economyReason(c, "bonus");
  }
  const economy = spellEconomy(s.cast).economy;
  const long = !!castSeconds(s, d.ritual && !d.book, d.extendedCast);
  if (d.ready !== undefined && (!d.ready.trim() || economy !== "action" || long))
    return "Для подготовки укажите событие и заклинание за одно действие.";
  if (s.id === "chromatic-orb" && !elements.includes(d.element ?? "")) return "Выберите тип урона.";
  if (d.attackCount && (s.id !== "steel-wind-strike" || !Number.isInteger(d.attackCount) || d.attackCount < 1 || d.attackCount > 5)) return "Выберите от одной до пяти целей.";
  if (s.id === "counterspell" && d.triggerLevel == null && !table) return "Укажите уровень чужого заклинания.";
  const shapeReason = shapeCastingBlocked(c, sheet, l, s);
  if (shapeReason) return shapeReason;
  const archdruid = l.classId === "druid" && sheet.features.some(f => f.feature.id === "archdruid");
  if (!archdruid && d.meta !== "subtle" && s.comp.some(v => v === "В" || v === "V") && c.conditions.includes("silenced"))
    return "Для заклинания нужна речь.";
  const metamagic = metaReason(c, sheet, l.spell, d);
  if (metamagic) return metamagic;
  if ((spellPointCosts(d)[sorcery] ?? 0) > availablePoints(sheet, sorcery)) return "Не хватает единиц на выбранные умения.";
  if (d.artificerFocus && !artificerFocus(c, computeSpell(s, c, sheet, d), d)) return "Проверьте фокусировку изобретателя.";
  if (!table && needsMaterials(s, d.artificerFocus || feature?.sourceKey === "alchemist-chemical-mastery" ? "" : l.classId) && !d.confirmed)
    return "Подтвердите наличие компонентов и допустимость цели за столом.";
  if (feature) {
    if (feature.sourceKey === "empty-body" && d.target !== "self") return "Пустое тело действует только на вас.";
    if (!sheet.features.some(f => f.feature.id === feature.sourceKey)) return "Умение больше недоступно.";
    if (feature.pact && (!sheet.pact || sheet.pact.level !== d.slot || c.pactUsed >= sheet.pact.count))
      return "Нет ячейки договора нужного уровня.";
    if (feature.cost > availablePoints(sheet, feature.resource))
      return feature.pact ? "Воззвание 0/1 · восстановится после продолжительного отдыха." : "Не хватает ресурса умения.";
    if (feature.id !== s.id || d.slot !== (feature.slot ?? s.level) || !Number.isInteger(feature.cost) || feature.cost < 0)
      return "Проверьте уровень и цену умения.";
  }
  if (!feature && !d.special && d.divine !== "card" && !d.ritual && !l.resourceId && s.level && !spellPayments(c, sheet, l, table).some(p => p.id === d.source && p.level === d.slot && p.left > 0))
    return "Нет доступной ячейки выбранного источника. Выберите другую оплату или отдохните.";
  if (!feature && l.resourceId) {
    const res = sheet.resources.find(r => r.id === l.resourceId);
    if (!res || !res.unlimited && res.used >= res.max) return "Использования закончились до отдыха.";
  }
  if (d.ritual && d.slot !== s.level || l.resourceId && d.slot !== (l.fixedSlot ?? s.level)) return "Этот уровень применения недоступен.";
  const caster = finishing ? { ...c, turn: {} } : c;
  return (!table && economyReason(caster, long ? "action" : economy)) ||
    spellCastingBlocked(caster, sheet, { ...l, spell: s }, d.ritual);
}

export function spellSequence(d: SpellDraft, stage: PendingSpell["stage"]): PendingSpell {
  return { ...d, stage, number: 1, outcomes: [] };
}

function effect(c: Character, d: SpellDraft) {
  if (d.spellId === "produce-flame" && d.throwFlame) {
    endSpellEffect(c, d.spellId);
    return;
  }
  markSpellEffect(c, d.spellId, d.slot, d.target);
  const applied = getSpellEffect(c, d.spellId);
  if (!applied) return;
  applied.classId = d.classId;
  if (d.spellId === "produce-flame" && d.meta === "transmuted" && d.element) applied.flameType = d.element;
  if (d.spellId === "hex") applied.hexAbility = d.hexAbility ?? "str";
  if (d.special === "eyes") applied.detail = "Вижу сквозь свою тьму";
  if (d.meta === "twinned") applied.detail = "Удвоенное · " + d.targets?.join(", ");
  if (d.storm) applied.storm = true;
  if (d.targets?.[0]) applied.targetName = d.targets.filter(Boolean).join(", ");
  if (d.meta === "extended" && applied.remaining) applied.remaining = Math.min(86400, applied.remaining * 2);
}

/** Recompute from the live hero. Pay on a scratch copy, then publish every affected field together. */
export function castLocalSpell(c: Character, draft: SpellDraft, finish = false, feature?: FeatureCasting): string | null {
  const x = structuredClone(c);
  const d = finish ? x.pendingSpell : draft;
  if (!d || (finish && (x.concentration !== d.spellId || x.pendingSpell?.stage !== "casting" || draft.access !== d.access)))
    return "Наложение прервано. Начните заново.";
  const sheet = derive(x);
  if (finish && d.access === "monk:astral-projection:ki") feature = emptyBodyProjection;
  const l = feature ? featureSpellAccess(x, feature) : listedSpells(x, sheet).find(a => a.spell.id === d.spellId && a.classId === d.classId && spellListKey(a) === d.access);
  if (!l?.spell) return "Источник заклинания больше недоступен. Обновите список.";
  const reason = spellGate(x, sheet, l, d, finish, false, feature);
  if (reason) return reason;
  const s = actualSpell(l.spell, d.slot, d.meta);
  if (d.repeat) {
    if (s.id === "produce-flame") {
      endSpellEffect(x, s.id);
      spendEconomy(turnMut(x), "action", d.throwFlame ? "Метнуть пламя" : "Развеять пламя");
      c.vitals = x.vitals;
    } else spendEconomy(turnMut(x), "bonus", s.name);
    c.turn = x.turn;
    return null;
  }
  const seconds = castSeconds(s, d.ritual && !d.book, d.extendedCast);
  if (seconds && !finish) {
    if (x.concentration) endSpellEffect(x, x.concentration);
    spendEconomy(turnMut(x), "action", s.name);
    x.concentration = s.id;
    x.concentrationSlot = d.slot;
    x.pendingSpell = spellSequence(d, "casting");
  } else {
    if (finish) {
      endSpellEffect(x, s.id);
      advanceTime(x, seconds);
      x.turn = {};
    }
    if ((s.conc || d.ready) && x.concentration) endSpellEffect(x, x.concentration);
    const created = !d.special && d.divine !== "card" && d.source.startsWith("created:");
    const costs = spellPointCosts(d);
    if (Object.keys(costs).length && !spendResources(x, sheet, costs))
      return "Недостаточно единиц чародейства.";
    if (feature || d.special || d.divine === "card") {
      if (feature?.cost && !spendResources(x, sheet, { [feature.resource]: feature.cost })) return "Не хватает ресурса умения.";
      if (feature?.pact) x.pactUsed++;
      const economy = spellEconomy(s.cast).economy;
      const turn = turnMut(x);
      spendEconomy(turn, economy, s.name);
      if (!turn.outsideTurn) (turn.spells ??= []).push({ economy, level: s.level });
      if (s.conc) { x.concentration = s.id; x.concentrationSlot = d.slot; }
    } else {
      const error = castSpell(x, sheet, { ...l, spell: s }, created ? "spellcasting:" + d.slot : d.source, d.ritual);
      if (error) return error;
    }
    bardSpellCast(x, d.classId, spellEconomy(s.cast).economy);
    onPactSpell(x,s.id,d.classId);
    applyDivineSpell(x, sheet, d);
    applyWizardCast(x, sheet, s.id, d.slot);
    const arcaneError = applyArcaneSpell(x, sheet, s, d);
    if (arcaneError) return arcaneError;
    if (created) {
      const extra = x.resourceEffects?.createdSlots;
      if (!extra?.[d.slot - 1]) return "Созданная ячейка уже израсходована.";
      extra[d.slot - 1]--;
      x.slotsUsed[d.slot - 1]--;
    }
    if (d.ready) {
      x.pendingSpell = spellSequence(d, "ready");
      x.concentration = s.id;
      x.concentrationSlot = d.slot;
    } else {
      if (finish) x.turn = {};
      effect(x, d);
    }
  }
  // Optional fields may have been deleted by endSpellEffect.
  delete c.pendingSpell;
  delete c.concentrationSlot;
  Object.assign(c, x);
  return null;
}

export function releaseReadiedSpell(c: Character, pending: PendingSpell): string | null {
  const d = c.pendingSpell;
  if (!d || d.stage !== "ready" || c.concentration !== d.spellId || pending.access !== d.access)
    return "Заклинание больше не подготовлено к выпуску.";
  const sheet = derive(c);
  const l = listedSpells(c, sheet).find(a => spellListKey(a) === d.access);
  if (!l) return "Источник заклинания больше недоступен.";
  const reason = economyReason(c, "reaction");
  if (reason) return reason;
  endSpellEffect(c, d.spellId);
  spendEconomy(turnMut(c), "reaction", l.spell.name);
  startHarvest(c, sheet, l.spell, d, false);
  if (actualSpell(l.spell, d.slot, d.meta).conc) {
    c.concentration = d.spellId;
    c.concentrationSlot = d.slot;
  }
  effect(c, d);
  return null;
}

export function moveMark(c: Character, id: "hex" | "hunters-mark", target: string, defeated: boolean): string | null {
  const active = getSpellEffect(c, id);
  if (!active || !active.remaining || c.concentration !== id) return "Отметка уже не действует.";
  if (id === "hunters-mark" && !canMoveMark(c)) return "Перенос доступен со следующего хода.";
  if (!defeated) return "У прежней цели должны остаться 0 хитов.";
  const name = target.trim();
  if (!name || active.targetName === name) return "Выберите новую цель.";
  const reason = economyReason(c, "bonus");
  if (reason) return reason;
  spendEconomy(turnMut(c), "bonus", "Перенести отметку");
  if (!c.vitals?.effects?.some(e => e.id === id)) markSpellEffect(c, id, active.slot, "other");
  const held = getSpellEffect(c, id);
  if (held) held.targetName = name;
  if (id === "hunters-mark" && c.profiles?.ranger) delete c.profiles.ranger.transfer;
  return null;
}
