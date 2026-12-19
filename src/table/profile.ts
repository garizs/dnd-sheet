import type { ExtraDamage } from "@garizs/dnd-core/items";
import { actsFor, catalogFor } from "../data/personal";
import { raceSize as selectedSize } from "../rules/aasimar";
import { actCards, spellEconomy, type ActCard, type Economy } from "../rules/acts";
import type { Character } from "../rules/character";
import { derive, type Sheet } from "../rules/derive";
import { formatDice } from "../rules/dice";
import { wizardSpellFeature } from "../rules/featureOptions";
import { listedSpells, spellListKey } from "../rules/listedSpells";
import { computeSpell } from "../rules/spellcalc";
import { spellCastingBlocked } from "../rules/spellcasting";
import { ABILITIES, type Ability } from "../rules/types";
import { sharedPossessions, type Possessions } from "./possessions";

/** Private snapshot for the selected seat. Keep the wire format independent of local saves. */
export interface HeroProfile extends Partial<Possessions> {
  version: 1;
  characterId: string;
  transferId?: string;
  name: string;
  level: number;
  speed: number;
  travel?: {
    walk: number;
    speeds?: Partial<Record<"fly" | "swim" | "climb" | "burrow", number>>;
    conditions?: Partial<Record<"grappled" | "restrained" | "paralyzed" | "stunned" | "unconscious" | "petrified", boolean>>
      & { exhaustion?: number };
  };
  ac: number;
  resistances?: string[];
  size?: "small" | "medium";
  passivePerception?: number;
  darkvision?: number;
  initiative: number;
  inspiration?: boolean;
  hp: { current: number; max: number; temp: number };
  deathSaves?: { ok: number; fail: number; stable?: boolean };
  slots: { max: number[]; used: number[] };
  pact: { level: number; max: number; used: number } | null;
  resources: { id: string; max: number; used: number; reset: "short" | "long"; unlimited: boolean }[];
  checks: Record<string, number>;
  saves: Record<string, number>;
  skills: Record<string, number>;
  attacksPerAction: number;
  attacks: {
    id: string; toHit: number; damage: string; extraDamage?: ExtraDamage[]; critFrom: number; offHand: boolean;
    reach?: number; range?: { normal: number; long?: number }; damageType?: string; magical?: boolean;
  }[];
  abilities: {
    id: string;
    key: string;
    grants: number;
    economy: Economy;
    cost: null | { res: string; n: number } | { slot: number };
    perTurn: number | null;
    addsAction: boolean;
  }[];
  spells: {
    id: string;
    classId: string;
    level: number;
    economy: Economy;
    concentration: boolean;
    attack: number | null;
    mod?: number;
    manual?: boolean;
    save: { ability: Ability; dc: number } | null;
    resourceId: string | null;
    fixedSlot: number | null;
    ritual: boolean;
    ritualOnly: boolean;
    feature: "mastery" | "signature" | null;
  }[];
  concentration: { id: string; slot: number } | null;
}

// Transport limits. Reject a value that would be truncated or coerced by JSON before sending.
function integer(label: string, value: number, min = 0, max = 9999): number {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(`Для поля «${label}» нужно целое число от ${min} до ${max}.`);
  }
  return value;
}

const bonus = (value: number) => integer("Модификатор броска", value, -999, 999);

// Action Surge remains once per turn even with two uses per rest (PHB 2014, p. 72).
export const tableActLimit = (card: ActCard) => card.addsAction ? 1 : card.perTurn ?? null;

/** Keep the two counters and the optional stability flag separate from any save metadata. */
export function deathSaveCounters(saves: Character["deathSaves"]): Character["deathSaves"] {
  if (!saves || (saves.stable !== undefined && typeof saves.stable !== "boolean")) {
    throw new RangeError("Проверьте спасброски от смерти.");
  }
  return {
    ok: integer("Успехи спасбросков от смерти", saves.ok, 0, 3),
    fail: integer("Провалы спасбросков от смерти", saves.fail, 0, 3),
    ...(saves.stable === undefined ? {} : { stable: saves.stable }),
  };
}

function key(value: string): string {
  if (value.length > 128 || !/^[A-Za-z0-9_-]+(?:[.:#][A-Za-z0-9_-]+)*$/.test(value) ||
      value.split(/[.:#]/).some((part) => part === "prototype" || Object.hasOwn(Object.prototype, part))) {
    throw new RangeError("В листе есть недопустимый идентификатор. Проверьте данные персонажа перед подключением.");
  }
  return value;
}

function unique<T extends { id: string }>(label: string, rows: T[], max: number): T[] {
  if (rows.length > max) throw new RangeError(`В разделе «${label}» можно передать до ${max} записей.`);
  if (new Set(rows.map((row) => row.id)).size !== rows.length) {
    throw new RangeError(`В разделе «${label}» есть повторяющиеся идентификаторы.`);
  }
  return rows;
}

function spellProfile(c: Character, sheet: Sheet): HeroProfile["spells"] {
  // The scene owns the turn. Check preparation, armor and casting restrictions without
  // letting a spent offline action remove a legal spell from the next turn's profile.
  const freshTurn = { ...c, turn: undefined };
  const spells: HeroProfile["spells"] = [];
  const seen = new Set<string>();
  for (const entry of listedSpells(c, sheet)) {
    const source = spellListKey(entry);
    if (seen.has(source)) continue;
    const ritual = !spellCastingBlocked(freshTurn, sheet, entry, true);
    const ritualOnly = !!spellCastingBlocked(freshTurn, sheet, entry);
    if (ritualOnly && !ritual) continue;
    const { spell, classId, fixedSlot, resourceId } = entry;
    const result = computeSpell(spell, c, sheet, { classId, slot: fixedSlot });
    spells.push({
      id: key(spell.id),
      classId: key(classId),
      level: spell.level,
      economy: spellEconomy(spell.cast).economy,
      concentration: spell.conc,
      attack: result.attack ? bonus(result.attack.value) : null,
      ...(result.ability ? { mod: bonus(sheet.mods[result.ability]) } : {}),
      ...(result.manual ? { manual: true } : {}),
      save: result.save ? { ability: result.save.ability, dc: integer("Сложность спасброска", result.save.dc.value, 0, 999) } : null,
      resourceId: resourceId ? key(resourceId) : null,
      fixedSlot: fixedSlot ?? null,
      ritual,
      ritualOnly,
      feature: classId === "wizard" ? wizardSpellFeature(c, spell) ?? null : null,
    });
    seen.add(source);
  }
  if (spells.length > 512) throw new RangeError("За стол можно передать до 512 заклинаний.");
  return spells;
}

function concentration(c: Character): HeroProfile["concentration"] {
  if (c.concentration === null) return null;
  const spell = catalogFor(c).spells[key(c.concentration)];
  if (!spell?.conc) throw new RangeError("Проверьте заклинание, на котором сосредоточен персонаж.");
  return { id: spell.id, slot: integer("Уровень концентрации", c.concentrationSlot ?? spell.level, spell.level, 9) };
}

/** Derive a detached, explicitly selected set of fields. Never copy a save or a catalog entry to the wire. */
export function heroProfile(source: Character, derived?: Sheet, shareItems = !!source.transferId): HeroProfile {
  // Rage (PHB 2014, p. 48) is a temporary scene effect. Neither its damage
  // bonus nor its casting ban belongs in the build, even on first binding.
  // Temporary wings must never become a permanent movement mode on the map.
  const c = source.toggles.rage || source.turn?.revelation
    ? { ...source, turn: undefined, toggles: { ...source.toggles, rage: false } } : source;
  const sheet = c === source && derived ? derived : derive(c);
  const catalog = catalogFor(c);
  const name = c.name.trim() || "Без имени";
  if (name.length > 32 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(name)) {
    throw new RangeError("Для стола нужно имя длиной до 32 символов без переносов строк и управляющих знаков.");
  }
  const hpMax = integer("Максимум хитов", sheet.hpMax.value, 1);
  if (typeof c.inspiration !== "boolean") throw new RangeError("Проверьте отметку вдохновения.");
  // Mirror the Combat tab when the effective maximum drops, e.g. due to exhaustion.
  const current = Math.min(integer("Текущие хиты", c.hp.current), hpMax);
  // PHB 2014 pp. 190–191 and 290–292. Send the base speed alongside the
  // displayed value so the table can apply exhaustion once to every mode.
  const speeds: NonNullable<HeroProfile["travel"]>["speeds"] = {};
  const conditions: NonNullable<HeroProfile["travel"]>["conditions"] = {};
  for (const mode of ["fly", "swim", "climb", "burrow"] as const) {
    if (sheet.otherSpeeds[mode]) speeds[mode] = integer("Скорость", sheet.otherSpeeds[mode], 0, 999);
  }
  for (const name of ["grappled", "restrained", "paralyzed", "stunned", "unconscious", "petrified"] as const) {
    if (c.conditions.includes(name)) conditions[name] = true;
  }
  if (c.exhaustion) conditions.exhaustion = integer("Истощение", c.exhaustion, 0, 6);
  const extraSpeeds = Object.keys(speeds).length > 0, limited = Object.keys(conditions).length > 0;
  // Ordinary slots are indexed by level minus one (SRD 5.1, pp. 100–101).
  if (c.slotsUsed.length > 9 || sheet.slots.length > 9) throw new RangeError("У листа больше девяти уровней ячеек.");
  const max = Array.from({ length: 9 }, (_, i) => integer("Ячейки", sheet.slots[i] ?? 0, 0, 99));
  const used = max.map((limit, i) => integer(`Расход ячеек ${i + 1} уровня`, c.slotsUsed[i] ?? 0, 0, limit));
  const resources = unique("Ресурсы", sheet.resources.map((r) => ({
    id: key(r.id),
    max: integer(r.name, r.max),
    used: integer(r.name, r.used, 0, r.unlimited ? 9999 : r.max),
    reset: r.reset,
    unlimited: !!r.unlimited,
  })), 128);
  const available = new Set(resources.map((r) => r.id));
  const abilities: HeroProfile["abilities"] = [];
  // derive() resolves overlapping senses, including superior darkvision.
  let darkvision = sheet.senses.find(s => /^(?:превосходное\s+)?т[её]мное зрение$/iu.test(s.name.trim()))?.range;
  for (const card of actCards(c, sheet, actsFor(c))) {
    // The original racial trait (PHB 2014 pp. 20, 23) has a combat card
    // with a radius but no sense effect. Never infer a range from prose.
    if (darkvision == null && card.key === "trait:darkvision") {
      const radius = card.stats.find(s => s.label === "радиус")?.value;
      const feet = radius && /^(\d+)\s+фт$/u.exec(radius);
      if (feet) darkvision = Number(feet[1]);
    }
    const { cost } = card;
    // An absent counter disables a card on the sheet. It must not become free at the table.
    if (cost && "res" in cost && !available.has(cost.res)) continue;
    abilities.push({
      id: key(card.id),
      key: key(card.key),
      grants: integer("Дополнительные атаки", card.attacks ?? 0, 0, 99),
      economy: card.economy,
      cost: !cost ? null : "slot" in cost ? { slot: cost.slot } : { res: cost.res, n: integer("Стоимость умения", cost.n) },
      perTurn: tableActLimit(card),
      addsAction: !!card.addsAction,
    });
  }

  const offHand = new Set(sheet.items.filter(({ item }) => item.offHand).map(({ item }) => item.uid));
  // Use the same race entry as the editor. Missing or unsupported sizes stay unknown.
  const raceSize = selectedSize(c, catalog.races[c.raceId]);
  const size = raceSize === "Маленький" ? "small" : raceSize === "Средний" ? "medium" : undefined;
  const profile: HeroProfile = {
    version: 1,
    characterId: key(c.id),
    ...(c.transferId && { transferId: key(c.transferId) }),
    ...(shareItems && sharedPossessions(c)),
    name,
    level: integer("Уровень", sheet.level, 1, 20), // PHB 2014 p. 15, Character Advancement
    speed: integer("Скорость", sheet.speed.value, 0, 999),
    ...(extraSpeeds || limited ? { travel: {
      walk: integer("Базовая скорость", sheet.walkBeforeExhaustion, 0, 999),
      ...(extraSpeeds && { speeds }), ...(limited && { conditions }),
    } } : {}),
    ac: integer("Класс доспеха", sheet.ac.value, 0, 999),
    ...(sheet.resists.length ? { resistances: sheet.resists.map(key) } : {}),
    ...(size && { size }),
    passivePerception: integer("Пассивное Восприятие", sheet.passive.perception.value, -999, 999),
    ...(darkvision != null && { darkvision: integer("Тёмное зрение", darkvision, 0, 999) }),
    initiative: bonus(sheet.initiative.value),
    ...(c.inspiration ? { inspiration: true } : {}),
    hp: { current, max: hpMax, temp: integer("Временные хиты", c.hp.temp) },
    ...(current === 0 ? { deathSaves: deathSaveCounters(c.deathSaves) } : {}),
    slots: { max, used },
    pact: sheet.pact ? {
      level: integer("Уровень ячеек договора", sheet.pact.level, 1, 9),
      max: integer("Ячейки договора", sheet.pact.count, 1, 99),
      used: integer("Расход ячеек договора", c.pactUsed, 0, sheet.pact.count),
    } : null,
    resources,
    checks: Object.fromEntries(ABILITIES.map((id) => [id, bonus(sheet.checkBonus[id].value)])),
    saves: Object.fromEntries(ABILITIES.map((id) => [id, bonus(sheet.saves[id].calc.value)])),
    skills: Object.fromEntries(catalog.ref.skills.map(({ id }) => [id, bonus(sheet.skills[id].calc.value)])),
    attacksPerAction: integer("Атак за действие", sheet.attacksPerAction, 1, 99),
    attacks: unique("Атаки", sheet.attacks.map((a) => ({
      id: key(a.uid),
      toHit: bonus(a.toHit.value),
      damage: formatDice(a.damage),
      ...(a.extraDamage?.length && { extraDamage: a.extraDamage.map(({ dice, type }) => ({ dice, type })) }),
      critFrom: a.critFrom,
      offHand: offHand.has(a.uid),
      ...(a.reach ? { reach: a.reach } : {}),
      ...(a.ranged ? { range: a.ranged } : {}),
      ...(a.damageType ? { damageType: key(a.damageType) } : {}),
      magical: a.magical,
    })), 64),
    abilities: unique("Умения", abilities, 256),
    spells: spellProfile(c, sheet),
    concentration: concentration(c),
  };
  if (new TextEncoder().encode(JSON.stringify(profile)).length > 192 * 1024) {
    throw new RangeError("Профиль персонажа превышает допустимые для стола 192 КиБ.");
  }
  return profile;
}
