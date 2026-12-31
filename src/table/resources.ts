import { permanentCompanions } from "@garizs/dnd-core/companions";
import { companion } from "../rules/companion";
import { healthMark } from "@garizs/dnd-core/engine/heroMarks";
import { sheetBook } from "../rules/sheetBook";
import { shiftedHealth } from "@garizs/dnd-core/engine/heroLegacy";
import { ownPowers } from "../rules/profiles/powers";
import type { Actions, SpellSlots } from "@garizs/dnd-vtt-client/protocol";
import { catalogFor } from "../data/personal";
import { concentrationOf, exhaustionLevel, roundsLeft } from "@garizs/dnd-core/active";
import { incapacitated } from "@garizs/dnd-core/character";
import { isExhaustion, stateOf } from "@garizs/dnd-core/data/states";
import { thingCounters } from "@garizs/dnd-core/skills/itemLabels";
import { isEffectList, oldUid, plainEffect } from "@garizs/dnd-core/legacy";
import type { ActiveEffect } from "@garizs/dnd-core/mechanic";
import { packEffects, unpackEffects } from "@garizs/dnd-core/travel";
import { cloneHero, type Character } from "../rules/character";
import { derive, type Sheet } from "../rules/derive";
import { WARD } from "../rules/resourcesBase";
import { featureTimer } from "@garizs/dnd-core/featureTimers";
import { returnedTimers } from "../rules/classTimers";
import { heroEffects } from "../rules/heroEffects";
import { stamp } from "../rules/stamp";
import type { Ability } from "../rules/types";
import { bodyEffect, bodyOf } from "@garizs/dnd-core/data/forms";
import { featureConcentration, type BeastForm, type HeldSpell } from "../rules/vitals";
import { chargePool, maximum } from "@garizs/dnd-core/data/artificerCharges";
import { charged } from "./charges";
import { cosmicDie } from "@garizs/dnd-core/data/rollAid";
import { divineState } from "../rules/profiles/divineState";
import { validOmens } from "@garizs/dnd-core/data/portent";
import { deathSaveCounters, type HeroProfile } from "./profile";
import { applyPossessions, type Possessions } from "./possessions";
import { settled } from "./settled";

const movementFlags = ["grappled", "restrained", "paralyzed", "stunned", "unconscious", "petrified"] as const;

/** Structural subset of the private player view. Never store the view, seat key or token in a save. */
export interface ConfirmedResources extends Partial<Possessions>, Pick<HeroProfile, "characterId" | "pact" | "resources" | "concentration" | "deathSaves" | "companionHp"> {
  self: string;
  turn: string | null;
  inCombat?: boolean;
  exhaustion?: number;
  vessel?: "held" | "stored" | "lost";
  raging?: boolean;
  /** Concentration on a feature that the table still shows to the GM. Null once it has ended. */
  focus?: string | null;
  /** The clock of the table in rounds. Without it the rounds of the effects are counted from now. */
  clock?: number;
  /** Who is who at the table, by the names this player knows. */
  names?: Record<string, string>;
  token: {
    id: string;
    kind: "hero" | "mob";
    inspiration?: boolean;
    health?: HeroProfile["hp"] & { original?: { current: number; max: number } };
    movement?: { conditions?: Partial<Record<typeof movementFlags[number], boolean>> };
    slots?: Pick<SpellSlots, "levels">;
    actions?: Pick<Actions, "action" | "limited" | "bonus" | "reaction" | "prone">;
    deathWait?: boolean;
    /** Everything that acts on the hero. A table of an earlier build sends only the flags. */
    effects?: ActiveEffect[];
  };
}

const mismatch = "Лист и стол разошлись";

function check(ok: unknown, message = "Стол прислал неверные данные"): asserts ok {
  if (!ok) throw new Error(message);
}

const count = (value: number, max = 9999) => Number.isSafeInteger(value) && value >= 0 && value <= max;

function applyHealth(c: Character, sheet: Sheet, hp: ConfirmedResources["token"]["health"], { token, self }: ConfirmedResources) {
  check(hp, "Стол не прислал хиты");
  check(count(hp.max) && hp.max > 0 && count(hp.current, hp.max) && count(hp.temp));
  // PHB RU, с. 257. Эффекты вернутся в лист отдельно. Текущие хиты уже с ними.
  const max = shiftedHealth((token.effects ?? []).map(e=>healthMark(sheetBook(),e)), [], self, hp).max;
  if (max !== sheet.hpMax.value) {
    // Leave natural HP dynamic after a GM removes a previous override. derive() applies
    // exhaustion *after* maxOverride (PHB 2014 p. 291), whereas the table sends effective HP.
    const hadOverride = c.hp.maxOverride !== null;
    c.hp.maxOverride = null;
    if (!hadOverride || derive(settled(c)).hpMax.value !== max) {
      c.hp.maxOverride = c.exhaustion >= 4 ? max * 2 : max;
    }
  }
  if (c.hp.current === 0 && hp.current > 0) c.deathSaves = { ok: 0, fail: 0 }; // PHB 2014 p. 197
  c.hp.current = hp.current;
  c.hp.temp = hp.temp;
}

function applyCounters(c: Character, sheet: Sheet, { token, pact, resources }: ConfirmedResources) {
  // PHB 2014 p. 125. The hero's inspiration is independent of Bardic Inspiration uses.
  check(token.inspiration === undefined || typeof token.inspiration === "boolean");
  c.inspiration = token.inspiration ?? false;

  // VTT omits empty levels and reports remaining slots. The sheet stores spent slots
  // indexed by level minus one (SRD 5.1, pp. 100–101). Do not refill a missing level.
  const levels = token.slots?.levels;
  check(Array.isArray(levels), "Стол не прислал ячейки");
  const seen = new Set<number>();
  c.slotsUsed = Array(9).fill(0);
  for (const row of levels) {
    check(row && count(row.level, 9) && row.level > 0 && !seen.has(row.level));
    check(count(row.max, 99) && row.max > 0 && count(row.current, row.max));
    check(row.max === sheet.slots[row.level - 1], mismatch);
    seen.add(row.level);
    c.slotsUsed[row.level - 1] = row.max - row.current;
  }
  check(sheet.slots.every((max, i) => !max || seen.has(i + 1)), mismatch);

  if (pact === null) {
    check(sheet.pact === null, mismatch);
    c.pactUsed = 0;
  } else {
    check(pact && pact.level === sheet.pact?.level && pact.max === sheet.pact?.count, mismatch);
    check(count(pact.used, pact.max));
    c.pactUsed = pact.used;
  }

  // Only authoritative, active counters are replaced. Keep unrelated local choices and old counters.
  check(Array.isArray(resources));
  const expected = new Map(sheet.resources.filter((r) => !thingCounters.has(r.id)).map((r) => [r.id, r]));
  for (const r of resources) {
    // A table saved by an earlier build has counted by itself what lies in a thing. The thing is right.
    if (r && thingCounters.has(r.id)) continue;
    if (r && chargePool(r.id)) {
      const pair = charged(c).find(({ item }) => item.uid === r.copy && item.id === r.id);
      check(pair && r.max === maximum && count(r.used, maximum), mismatch);
      pair.item.charges = maximum - r.used;
      continue;
    }
    const local = r && expected.get(r.id);
    check(local && local.max === r.max && !!local.unlimited === r.unlimited && local.reset === r.reset, mismatch);
    check(count(r.used, r.unlimited ? 9999 : r.max));
    c.used[r.id] = r.used;
    // Защита есть, пока в ней что-то осталось. Пустую без защиты стол и лист пишут одинаково.
    if (r.id === WARD && r.used < r.max) (c.resourceEffects ??= {}).ward = true;
    if (cosmicDie(r)) divineState(c).omen = r.omen;
    if (validOmens(r)) {
      const saved = c.resourceEffects ??= {};
      saved.portents = r.portents!.map(p => ({ ...p }));
      if (saved.pending && typeof saved.pending === "object") delete saved.pending;
    }
    expected.delete(r.id);
  }
  check(expected.size === 0, mismatch);
}

function applyConditions(c: Character, { movement, actions }: ConfirmedResources["token"]) {
  function reflect(id: string, enabled: boolean) {
    if (c.conditions.includes(id) === enabled) return;
    if (enabled) c.conditions.push(id);
    else c.conditions = c.conditions.filter((value) => value !== id);
  }

  // A view without movement does not own these flags. A movement snapshot
  // omits inactive flags and can therefore clear the last condition too.
  if (movement !== undefined) {
    const record = (value: unknown) => value !== null && typeof value === "object"
      && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
    check(record(movement));
    const { conditions } = movement;
    check(conditions === undefined || record(conditions));
    for (const id of movementFlags) {
      const flag = conditions?.[id];
      check(flag === undefined || typeof flag === "boolean");
      reflect(id, flag ?? false);
    }
  }
  reflect("prone", actions?.prone ?? false);
}

/** A condition somebody has marked, with nothing else in it: no source, no term, no spell. */
export const isMark = (e: ActiveEffect) => !e.mods.length && e.conditions.length === 1 && e.key === e.conditions[0]
  && (e.uid === "condition:" + e.key || !e.rule && !e.from && e.until.every(u => "manual" in u));

/** Seconds until an effect ends, on the clock its rounds are counted by. Undefined when time does not end it. */
export function secondsLeft(e: ActiveEffect, round: number) {
  const left = roundsLeft(e, { round, turn: "", n: 0 });
  return Number.isFinite(left) ? Math.max(0, Math.round(left * 6)) : undefined;
}

/** The table counts what acts on the hero and ends it. The sheet keeps the same in its own form: the
 * spells of the hero in vitals.effects, the rest in vitals.active, a condition in the list of conditions. */
export function portableEffects(c: Character): Character {
  if (!c.personal?.state) return c;
  const clean = { ...c, personal: undefined };
  applyEffects(clean, heroEffects(c), { self: c.id, clock: stamp(c).round });
  return clean;
}

function applyEffects(c: Character, list: ActiveEffect[], { self, clock = 0, names = {} }: Pick<ConfirmedResources, "self" | "clock" | "names">) {
  const now = stamp(c), { spells } = catalogFor(c);
  check(count(clock, 1e9));
  const rows = unpackEffects(packEffects(list.map(plainEffect), self, { ...now, round: clock }), self, c.id, now);
  const hold = concentrationOf(rows, c.id), left = (e: ActiveEffect) => secondsLeft(e, now.round);
  const { effects: held, active, manual, ...vitals } = c.vitals ?? {};
  const shape = bodyEffect(rows), animal = bodyOf(shape?.form?.id);
  if (shape?.form && animal) {
    // The same beast keeps what the table does not count: the merged gear, the hit dice already spent.
    const { polymorph: _, ...kept } = vitals.form?.id === animal.id ? vitals.form : {} as Partial<BeastForm>;
    vitals.form = { ...kept, id: animal.id, ...(shape.form.kind === "spell" && { polymorph: true }), name: animal.name, ac: animal.ac, current: shape.form.current, max: shape.form.max,
      remaining: left(shape) ?? 0 };
  } else if (vitals.form?.id && bodyOf(vitals.form.id)) delete vitals.form;
  const features = returnedTimers(c, rows, left);
  if (features.length || vitals.features) vitals.features = features;

  // A spell the hero has cast on himself, at home or here. The sheet knows it by its id, so there is one of each.
  // What lies on his weapon keeps the numbers of the table: another die and another ability stand on the tile of the blow.
  const own = new Map<string, ActiveEffect>(), received: ActiveEffect[] = [];
  const brought = (e: ActiveEffect) => !!e.rule && e.uid === oldUid(e.rule);
  for (const e of [...rows.filter(brought), ...rows.filter(e => !brought(e))]) {
    if (e.form || e === hold || isExhaustion(e) || isMark(e) || e.from === c.id && featureTimer(e.key)) continue;
    if (e.rule && !own.has(e.rule) && (brought(e) || (e.from === c.id && !e.chosen && !e.mods.some(mod => "weapon" in mod || "blocks" in mod && e.key !== e.rule) && Object.hasOwn(spells, e.rule)))) own.set(e.rule, e);
    else received.push(e);
  }
  const kept = (held ?? []).flatMap((e): HeldSpell[] => {
    const row = own.get(e.id);
    if (row) {
      own.delete(e.id);
      return [{ ...e, target: "self", remaining: left(row) }];
    }
    // The table does not hear of a spell on somebody else. It only knows whether the hero still holds it.
    if (e.target === "other" && !e.concentration) return [e];
    if (e.target === "self" || c.concentration !== e.id) return [];
    return [hold?.rule === e.id ? { ...e, remaining: left(hold) } : e];
  });
  for (const [id, e] of own) kept.push({
    id, target: "self", slot: Math.min(9, e.power), remaining: left(e), concentration: c.concentration === id, cast: e.since.n,
    ...(e.conditions.length && { condition: e.conditions[0] }), ...(!Object.hasOwn(spells, id) && { featureName: e.name }),
    ...(e.chosen?.ability && { hexAbility: e.chosen.ability as Ability }), ...(e.chosen?.type && { flameType: e.chosen.type }),
  });
  const feature = featureConcentration(c);
  if (feature && hold?.rule === feature && !kept.some(e => e.id === feature)) {
    kept.push({ id: feature, target: "self", slot: 0, remaining: left(hold), concentration: true, cast: hold.since.n, featureName: hold.name });
  }

  // The number of a creature means nothing outside this table. A name the sheet already had stays.
  const known = new Map(active?.map(e => [e.uid, e.from]));
  const given = received.map(({ from, concentration, ...e }): ActiveEffect => {
    const source = from === c.id ? c.name.trim() : from !== undefined && Object.hasOwn(names, from) ? names[from] : known.get(e.uid);
    // The concentration of another caster is not kept here. The one of the hero has a single number in the sheet.
    return { ...e, ...(source && { from: source }), ...(hold && concentration === hold.uid && { concentration: oldUid("hold") }) };
  });

  const states = new Set<string>(rows.flatMap(e => e.conditions));
  const marks = new Set<string>(rows.filter(isMark).flatMap(e => e.conditions));
  const spelled = new Set<string>(rows.filter(e => !isMark(e)).flatMap(e => e.conditions));
  // A condition the sheet has had without a mark comes from a feature and leaves together with it.
  const marked = [...(manual ?? []).filter(id => !stateOf(id) || marks.has(id)),
    ...[...marks].filter(id => !manual?.includes(id) && (spelled.has(id) || !c.conditions.includes(id)))];
  c.conditions = [...c.conditions.filter(id => !stateOf(id) || states.has(id)), ...[...states].filter(id => !c.conditions.includes(id))];

  const next = { ...vitals, ...((held || kept.length) && { effects: kept }), ...(given.length && { active: given }),
    ...((manual || marked.length) && { manual: marked }) };
  if (c.vitals || Object.keys(next).length) c.vitals = next;
}

function applyTurn(c: Character, confirmed: ConfirmedResources) {
  const { token, turn, self, inCombat } = confirmed;
  const { actions } = token;
  const labels = { used: "Действие", dash: "Рывок", disengage: "Отход" };
  check(turn === null || (typeof turn === "string" && turn.length > 0));
  check(inCombat === undefined || typeof inCombat === "boolean");
  if (actions !== undefined) {
    check(actions && (actions.action === null || (typeof actions.action === "string" && Object.hasOwn(labels, actions.action))));
    check(actions.limited === undefined || typeof actions.limited === "boolean");
    check([actions.bonus, actions.reaction, actions.prone ?? false].every((flag) => typeof flag === "boolean"));
  }
  if (token.effects) applyEffects(c, token.effects, confirmed);
  else applyConditions(c, token);
  // PHB 2014 p. 197. One save at the start of the hero's own turn. A roll
  // made on another turn, or a second one, would be refused by the table.
  const waiting = c.hp.current === 0 && (turn !== null || !!inCombat) && (turn !== self || !!token.deathWait);
  if (waiting) (c.vitals ??= {}).deathRolled = true;
  else if (c.vitals) delete c.vitals.deathRolled;
  // Действия и атаки находятся только на столе, домашняя очередь не переносится.
  delete c.turn;
}

/** Project one confirmed snapshot for display or an explicit export. On conflict the caller
 * keeps the previous confirmed snapshot and informs the player. No writes to the local store. */
export function projectResources(local: Character, confirmed: ConfirmedResources): Character {
  check(confirmed && local.id && confirmed.characterId === local.id, "За столом другой герой");
  const { self, token, concentration, raging, focus } = confirmed;
  check(typeof self === "string" && self && token?.kind === "hero" && token.id === self, "Место занято другим");
  check(token.effects === undefined || (isEffectList(token.effects) && token.effects.every(e => e.on === self)));
  const c = cloneHero(local);
  delete c.personal;
  applyPossessions(c, confirmed);
  if (confirmed.vessel === "stored") delete c.profiles?.powers?.vessel;
  else if (confirmed.vessel) ownPowers(c).vessel = confirmed.vessel;
  const exhaustion = confirmed.exhaustion ?? (token.effects && exhaustionLevel(token.effects, self));
  if (exhaustion !== undefined) {
    // PHB 2014 p. 291. The effective maximum depends on exhaustion.
    check(count(exhaustion, 6));
    c.exhaustion = exhaustion;
  }
  // The table holds the limits of the hero without passing effects.
  const sheet = derive(settled(c));
  applyHealth(c, sheet, token.health?.original ? { ...token.health.original, temp: token.health.temp } : token.health, confirmed);
  if (c.hp.current === 0 && confirmed.deathSaves !== undefined) c.deathSaves = deathSaveCounters(confirmed.deathSaves);
  for (const id of permanentCompanions) {
    const hp = confirmed.companionHp?.[id];
    if (!hp) continue;
    const unit = companion(c, sheet, id, true);
    if (!unit) continue;
    check(count(hp.current, unit.max) && count(hp.temp));
    const old = c.companions?.[id], next = { ...(old ?? unit), max: unit.max, hp: hp.current };
    if (hp.temp || old?.temp !== undefined) next.temp = hp.temp;
    if (hp.current || !unit.repairAt) delete next.repairAt;
    if (hp.current) delete next.destroyedAt;
    (c.companions ??= {})[id] = next;
  }
  applyCounters(c, sheet, confirmed);
  if (raging !== undefined) {
    check(typeof raging === "boolean" && !(raging && concentration !== null));
    if (raging || c.toggles.rage) c.toggles.rage = raging;
  }
  if (concentration === null) {
    // PHB 2014 p. 203. A feature needs no spell, so the table tells about it apart.
    // A finished session does not: there the hero loses it by falling or by a condition.
    const feature = featureConcentration(c);
    const able = !!c.hp.current && !raging && !incapacitated(token.movement?.conditions);
    if (!feature || !(focus === undefined ? able : focus === feature)) {
      c.concentration = null;
      delete c.concentrationSlot;
    }
    // Another device has started it. The list of effects has its name and term.
    // The rule of a card is the card itself, a timer already carries the prefix.
    const held = token.effects && concentrationOf(token.effects, self)?.rule;
    if (focus && held && (held === focus || "feature:" + held === focus)) {
      check(focus.startsWith("feature:"));
      c.concentration = focus;
    }
  } else {
    const catalog = catalogFor(c);
    check(concentration && typeof concentration.id === "string" && Object.hasOwn(catalog.spells, concentration.id));
    const spell = catalog.spells[concentration.id];
    check(spell?.conc && count(concentration.slot, 9) && concentration.slot >= spell.level,
      "Стол прислал неверные данные");
    c.concentration = spell.id;
    c.concentrationSlot = concentration.slot;
  }
  applyTurn(c, confirmed);
  return c;
}
