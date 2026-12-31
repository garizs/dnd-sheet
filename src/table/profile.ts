import { permanentCompanions } from "@garizs/dnd-core/companions";
import { atTable, bodyAtTable, effectLabels } from "./settled";
import { bodyMark } from "@garizs/dnd-core/data/forms";
import { classTimers } from "../rules/classTimers";
import { charges } from "./charges";
import { thingCounters } from "@garizs/dnd-core/skills/itemLabels";
import { isEffectList } from "@garizs/dnd-core/legacy";
import type { ActiveEffect } from "@garizs/dnd-core/mechanic";
import { recoveryFor, recoveryLimit } from "@garizs/dnd-core/rest";
import { preparedLists } from "@garizs/dnd-core/spellAccess";
import { packEffects } from "@garizs/dnd-core/travel";
import { fileForArt } from "@garizs/dnd-ui/drawings";
import { profileId, type HeroProfile } from "@garizs/dnd-vtt-client/protocol";
export type { HeroProfile } from "@garizs/dnd-vtt-client/protocol";
import { catalogFor } from "../data/personal";
import { raceSize as selectedSize } from "../rules/aasimar";
import { nameProblem, type Character } from "../rules/character";
import { derive, type Sheet } from "../rules/derive";
import { formatDice } from "../rules/dice";
import { wizardSpellFeature } from "../rules/featureOptions";
import { heroEffects, unmarked } from "../rules/heroEffects";
import { stamp } from "../rules/stamp";
import { listedSpells, spellListKey } from "../rules/listedSpells";
import { clean } from "../rules/running";
import { savedVariant } from "@garizs/dnd-core/skills/heroes/grants";
import { ref } from "@garizs/dnd-core/engine/book";
import { canRitualCast, readySpell } from "../rules/spellcasting";
import { ABILITIES, type Ability } from "../rules/types";
import { featureConcentration } from "../rules/vitals";
import { sharedPossessions } from "./possessions";
import { growth, readGrowth } from "@garizs/dnd-core/engine/heroBuild";
import type { How } from "@garizs/dnd-core/skills/kit/index";
import { sheetBook } from "../rules/sheetBook";
import { cosmicDie } from "@garizs/dnd-core/data/rollAid";
import { validOmens } from "@garizs/dnd-core/data/portent";
// Transport limits. Reject a value that would be truncated or coerced by JSON before sending.
function integer(label: string, value: number, min = 0, max = 9999): number {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(`Для поля «${label}» нужно целое число от ${min} до ${max}.`);
  }
  return value;
}

const bonus = (value: number) => integer("Модификатор броска", value, -999, 999);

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
  if (!profileId.safeParse(value).success) {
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

/** What the GM presses while acting for the player: a name, a drawing and the numbers of the map. A caption
 * that does not fit is left out, never the row it belongs to. */
function named(name: string, ...arts: string[]): { name?: string; art?: string } {
  const text = clean(name, 120);
  const art = arts.find(key => fileForArt(key));
  return { ...(text && { name: text }), ...(art && { art }) };
}
function economy(how?: How): HeroProfile["abilities"][number]["economy"] {
  if (!how || how.kind === "long") return "none";
  switch (how.id) {
    case "action": case "bonus": case "free": return how.id;
    case "react": return "reaction";
    case "always": return "passive";
    default: return "none";
  }
}

function spellProfile(c: Character, sheet: Sheet): HeroProfile["spells"] {
  const spells: HeroProfile["spells"] = [];
  const seen = new Set<string>();
  for (const entry of listedSpells(c, sheet)) {
    const source = spellListKey(entry);
    if (seen.has(source)) continue;
    const ritual = canRitualCast(entry);
    const ritualOnly = !readySpell(entry);
    if (ritualOnly && !ritual) continue;
    const { spell, classId, fixedSlot, resourceId } = entry;
    const caster = sheet.casting.find(k => k.classId === classId);
    const record = sheetBook().of("spell", "spell:" + spell.id);
    const save = record?.parts.find(p => p.check?.check === "save")?.check;
    const ability = save?.check === "save" && "id" in save.ability ? save.ability.id as Ability : undefined;
    spells.push({
      id: key(spell.id), classId: key(classId), level: spell.level,
      economy: economy(record?.cast), concentration: spell.conc,
      attack: caster ? bonus(caster.attack.value) : null,
      ...(caster && { ability: caster.ability, mod: bonus(sheet.mods[caster.ability]), dc: caster.dc.value }),
      save: caster && ability ? { ability, dc: caster.dc.value } : null,
      resourceId: resourceId ? key(resourceId) : null,
      fixedSlot: fixedSlot ?? null,
      ritual,
      ritualOnly,
      feature: classId === "wizard" ? wizardSpellFeature(c, spell) ?? null : null,
      ...named(spell.name),
    });
    seen.add(source);
  }
  if (spells.length > 512) throw new RangeError("За стол можно передать до 512 заклинаний.");
  return spells;
}

function concentration(c: Character): HeroProfile["concentration"] {
  // A feature that needs concentration has no spell to name here. It goes among the effects.
  if (c.concentration === null || featureConcentration(c)) return null;
  const spell = catalogFor(c).spells[key(c.concentration)];
  if (!spell?.conc) throw new RangeError("Проверьте заклинание, на котором сосредоточен персонаж.");
  return { id: spell.id, slot: integer("Уровень концентрации", c.concentrationSlot ?? spell.level, spell.level, 9) };
}

/** What acts on the hero, with the rounds counted from now. The table counts it by the rules of
 * dnd-core, the same as the sheet does, and ends it by itself. */
function actingEffects(c: Character, sheet: Sheet): ActiveEffect[] {
  const all = heroEffects({ ...c, conditions: unmarked(c) });
  if (!c.personal?.state) {
    all.push(...classTimers(c,sheet));
    const { form, body } = bodyAtTable(c) ?? {};
    if (body && form && !all.some(e => e.form)) {
      all.push({ ...bodyMark(body, form.polymorph ? "spell" : "wild", form.remaining / 60,
        Math.min(body.hp, form.current), { ac: sheet.ac.value, speed: sheet.speed.value }), on: c.id, from: c.id,
        uid: "shape:" + c.id, power: 0, since: stamp(c) });
    }
  }
  const effects = packEffects(all, c.id, stamp(c));
  if (effects.length > 100) throw new RangeError("За стол можно передать до 100 действующих эффектов.");
  if (!isEffectList(effects)) throw new RangeError("Проверьте действующие эффекты персонажа.");
  return effects;
}

/** Отдельная проекция v1 для переноса. Номера записей позволяют восстановить
 * выдачу, даже когда к столу приложен только профиль без исходного файла. */
export function heroProfile(source: Character, derived?: Sheet, shareItems = false): HeroProfile {
  const copy = atTable(source), bare = copy.hero;
  const live = derived ?? derive(source);
  const base = bare === source ? live : derive(bare);
  const profile = profileFrom(source, base, shareItems, live.hpMax.value);
  if (bare !== source && !source.personal?.state) {
    const labels = effectLabels(source, copy, base);
    if (labels.length) profile.effectLabels = labels;
  }
  if (new TextEncoder().encode(JSON.stringify(profile)).length > 192 * 1024) {
    throw new RangeError("Профиль персонажа превышает допустимые для стола 192 КиБ.");
  }
  return profile;
}

/** Counters, conditions and effects are read from the hero, numbers from the given calculation. */
function profileFrom(c: Character, sheet: Sheet, shareItems: boolean, maximum: number): HeroProfile {
  const catalog = catalogFor(c);
  const name = c.name.trim() || "Без имени";
  const unfit = nameProblem(name);
  if (unfit) throw new RangeError(unfit);
  // Текущие хиты уже включают прибавку. Передаём с ними действующий максимум, как и при изменении за столом.
  const hpMax = integer("Максимум хитов", maximum, 1);
  if (typeof c.inspiration !== "boolean") throw new RangeError("Проверьте отметку вдохновения.");
  // Mirror the Combat tab when the effective maximum drops, e.g. due to exhaustion.
  const current = Math.min(integer("Текущие хиты", c.hp.current), hpMax);
  // PHB 2014 pp. 190–191 and 290–292. Send the base speed alongside the
  // displayed value so the table can apply exhaustion once to every mode.
  const speeds: NonNullable<HeroProfile["travel"]>["speeds"] = {};
  // The flags repeat a part of the effects for a table of an earlier build.
  const conditions: NonNullable<HeroProfile["travel"]>["conditions"] = {};
  for (const name of ["grappled", "restrained", "paralyzed", "stunned", "unconscious", "petrified"] as const) {
    if (c.conditions.includes(name)) conditions[name] = true;
  }
  // The table stops a grappled or exhausted hero itself. A zero here would look like
  // another build and disconnect the hero for as long as the condition lasts.
  const { otherSpeeds } = c.exhaustion >= 2 ? derive({ ...atTable(c).hero, exhaustion: 0 }) : sheet;
  for (const mode of ["fly", "swim", "climb", "burrow"] as const) {
    if (otherSpeeds[mode]) speeds[mode] = integer("Скорость", otherSpeeds[mode], 0, 999);
  }
  if (c.exhaustion) conditions.exhaustion = integer("Истощение", c.exhaustion, 0, 6);
  const extraSpeeds = Object.keys(speeds).length > 0, limited = Object.keys(conditions).length > 0;
  // Ordinary slots are indexed by level minus one (SRD 5.1, pp. 100–101).
  if (c.slotsUsed.length > 9 || sheet.slots.length > 9) throw new RangeError("У листа больше девяти уровней ячеек.");
  const max = Array.from({ length: 9 }, (_, i) => integer("Ячейки", sheet.slots[i] ?? 0, 0, 99));
  const used = max.map((limit, i) => integer(`Расход ячеек ${i + 1} уровня`, c.slotsUsed[i] ?? 0, 0, limit));
  // What lies in a thing is counted by the thing, and the thing goes with the hero: a second count would only part with it.
  const resources = unique<HeroProfile["resources"][number]>("Ресурсы", [...charges(c), ...sheet.resources.filter((r) => !thingCounters.has(r.id)).map((r) => {
    // У мультикласса предел может быть ниже общего. Уровни отдельных классов не передаются.
    const recovery = recoveryFor(r.id, c.classes);
    return {
      id: key(r.id),
      max: integer(r.name, r.max),
      used: integer(r.name, r.used, 0, r.unlimited ? 9999 : r.max),
      ...(cosmicDie({ id: r.id, omen: c.profiles?.divine?.omen }) && { omen: c.profiles?.divine?.omen }),
      ...(validOmens({ ...r, portents: c.resourceEffects?.portents }) && { portents: c.resourceEffects!.portents!.map(p => ({ ...p })) }),
      reset: r.reset,
      unlimited: !!r.unlimited,
      ...(recovery !== undefined && recovery < recoveryLimit(sheet.level) && { recovery }),
    };
  })], 128);
  const darkvision = sheet.senses.find(s => /^(?:превосходное\s+)?т[её]мное зрение$/iu.test(s.name.trim()))?.range;
  const abilities: HeroProfile["abilities"] = [];
  const record = readGrowth(c, c.id, sheet.level);
  if (record) {
    const book = sheetBook(), { build, known } = growth(book, record);
    for (const source of new Set([...book.owned(build), ...known])) {
      const skill = book.of("skill", source);
      if (!skill || !("from" in skill) || "everyone" in skill.from || "item" in skill.from) continue;
      const how = skill.how ?? skill.parts[0]?.how;
      const prefix = "race" in skill.from ? "trait:" : "feat" in skill.from ? "feat:" : "";
      const index = source === ref(savedVariant.skill)
        ? savedVariant.choice.from.findIndex(x=>build.choices?.[ref(savedVariant.choice)]?.includes(ref(x))) : 0;
      if (index < 0) continue;
      abilities.push({ id: key(prefix + skill.id + "#" + index), key: key(skill.id), economy: economy(how),
        cost: null, perTurn: null, addsAction: false, ...named(skill.name, "feature:" + prefix + skill.id) });
    }
  }

  const offHand = new Set(sheet.items.filter(({ item }) => item.offHand).map(({ item }) => item.uid));
  const effects = actingEffects(c, sheet);
  const prepared = preparedLists(c, sheet.casting, catalog).map(({ classId, max, ids }) =>
    ({ classId: key(classId), max: integer("Места подготовки", max), ids: ids.map(key) }));
  // Use the same race entry as the editor. Missing or unsupported sizes stay unknown.
  const raceSize = selectedSize(c, catalog.races[c.raceId]);
  const size = raceSize === "Маленький" ? "small" : raceSize === "Средний" ? "medium" : undefined;
  const trained = catalog.ref.skills.map(s => s.id).filter(id => ["expert", "prof"].includes(sheet.skills[id].prof)) as HeroProfile["trained"];
  // У старого листа спутник может быть только в личной копии. В числа стола идут одни хиты.
  const companionHp: NonNullable<HeroProfile["companionHp"]> = {};
  for (const id of permanentCompanions) {
    const unit = c.companions?.[id];
    if (unit) companionHp[id] = { current: integer("Хиты спутника", unit.hp), temp: integer("Временные хиты спутника", unit.temp ?? 0) };
  }
  const profile: HeroProfile = {
    ...(Object.keys(companionHp).length && { companionHp }),
    ...(trained?.length && { trained }),
    version: 1,
    characterId: key(c.id),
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
    checks: Object.fromEntries(ABILITIES.map((id) => [id, bonus(sheet.checkBonus[id].value)])) as HeroProfile["checks"],
    saves: Object.fromEntries(ABILITIES.map((id) => [id, bonus(sheet.saves[id].calc.value)])) as HeroProfile["saves"],
    skills: Object.fromEntries(catalog.ref.skills.map(({ id }) => [id, bonus(sheet.skills[id].calc.value)])) as HeroProfile["skills"],
    ...(c.profiles?.ranger?.beast && { beast: c.profiles.ranger.beast }),
    attacksPerAction: integer("Атак за действие", sheet.attacksPerAction, 1, 99),
    attacks: unique("Атаки", sheet.attacks.filter(a => !a.blocked).map((a) => ({
      id: key(a.uid), ...(shareItems && a.magical && c.profiles?.powers?.blade === a.uid && { pactWeapon: true as const }),
      ...(a.follows && { follows: key(a.follows) }), ...(a.attackOnly && { attackOnly: a.attackOnly }), ...(a.martial && { martial: a.martial }), ...(a.monkWeapon && { monkWeapon: a.monkWeapon }),
      toHit: bonus(a.toHit.value),
      damage: formatDice(a.damage),
      ...(a.extraDamage?.length && { extraDamage: a.extraDamage.map(({ dice, type }) => ({ dice, type })) }),
      ...(a.unarmed && { unarmed: a.unarmed }), ...(a.spell && { spell: a.spell }), ...(a.during && { during: key(a.during) }), ...(a.card && { card: key(a.card) }), ...(a.marks?.length && { marks: a.marks }),
      critFrom: a.critFrom,
      offHand: offHand.has(a.uid),
      ...(a.reach ? { reach: a.reach } : {}),
      ...(a.ranged ? { range: a.ranged } : {}),
      ...(a.damageType ? { damageType: key(a.damageType) } : {}),
      ...(a.base && { base: key(a.base) }), ability: a.ability,
      magical: a.magical,
      ...named(a.name, "item:" + a.base, "damage:" + a.damageType),
    })), 64),
    abilities: unique("Умения", abilities, 256),
    spells: spellProfile(c, sheet),
    concentration: concentration(c),
    ...(effects.length ? { effects } : {}),
    intelligence: sheet.scores.int.value,
    mods: Object.fromEntries(ABILITIES.map((id) => [id, bonus(sheet.mods[id])])) as HeroProfile["mods"],
    // The table knows nothing of the cloak or the monk's soul behind it, and counts the save by itself.
    ...(sheet.deathSave.value && { deathSave: bonus(sheet.deathSave.value) }),
    ...(prepared.length && { prepared }),
  };
  return profile;
}
