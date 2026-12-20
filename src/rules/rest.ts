import { applyEquipmentRest, type EquipmentPlan } from "./profiles/equipmentRest";
import { restForge } from "./profiles/divineState";
import { afterRest, type Rest } from "@garizs/dnd-core/resources";
import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import { derive, type Sheet } from "./derive";
import { applyAttune, attuneReason, type AttuneChoice } from "./attune";
import { applyRestResources } from "./resourcesBase";
import { warriorRest } from "./profiles/barbarian";
import { onCasterRest } from "./profiles/caster";
import { getPreparation } from "./spellPreparation";
import { activeEffects, advanceTime, dead, effectTime, endSpellEffect, healCharacter } from "./vitals";

export interface RestPlan {
  kind: Rest;
  minutes: number;
  meditation: number;
  sleep: number;
  fed: boolean;
  slots: number[];
  source: string;
  regain: Record<number, number>;
  firstDie?: number;
  song?: number;
  prepare?: Character["spells"];
  attune?: AttuneChoice | null;
  unknownEnds?: boolean;
  equipment?: EquipmentPlan;
  forge?: string;
}
const level = (c: Character, id: string) => c.classes.find(x => x.classId === id)?.level ?? 0;
const safe = (x: number) => Number.isSafeInteger(x) && x >= 0;
export const slotsCost = (slots: number[]) => slots.reduce((n, count, i) => n + count * (i + 1), 0);
export const diceLimit = (sheet: Sheet) => Math.max(1, Math.floor(sheet.level / 2));
export const diceCount = (d: RestPlan) => Object.values(d.regain).reduce((sum, n) => sum + n, 0);
export const ARCANE = "arcane-recovery";
export const NATURAL = "act:natural-recovery";

export function recoveries(c: Character, sheet: Sheet) {
  return sheet.resources.flatMap(r => {
    if (![ARCANE, NATURAL].includes(r.id)) return [];
    const limit = Math.ceil(level(c, r.id === ARCANE ? "wizard" : "druid") / 2);
    return [{ ...r, limit }];
  });
}
export function needsSleep(sheet: Sheet) {
  if (sheet.traits.some(t => t.id === "trance")) return 4;
  if (sheet.traits.some(t => ["sentrys-rest", "deathless-nature", "constructed-resilience"].includes(t.id))) return 0;
  return 6;
}

export function keepsBody(c: Character, kind: Rest, minutes: number, sleep = 0) {
  return !!c.vitals?.form && kind === "short" && !sleep && c.vitals.form.remaining > minutes * 60;
}

export function restingBody(c: Character, sheet: Sheet, kind: Rest, minutes: number, sleep = 0) {
  const f = c.vitals?.form;
  if (!f || keepsBody(c,kind,minutes,sleep)) return sheet;
  return derive({ ...c, vitals: { ...c.vitals, form:undefined } });
}

export function planRest(c: Character, sheet: Sheet, kind: Rest): RestPlan {
  const hd = restingBody(c,sheet,kind,kind === "short" ? 60 : 480).hitDice.filter(h => h.used);
  const options = recoveries(c, sheet);
  const sleep = needsSleep(sheet);
  const minutes = kind === "short" ? 60 : sleep === 4 ? 240 : 480;
  return {
    kind, minutes, meditation: 30, sleep: kind === "short" ? 0 : sleep * 60, fed: true, slots: [0, 0, 0, 0, 0],
    source: (options.find(r => !r.used) ?? options[0])?.id ?? "",
    regain: kind === "long" && hd.length === 1 ? { [hd[0].die]: Math.min(hd[0].used, diceLimit(sheet)) } : {},
  };
}

/** Keep as much of a draft as is still payable after a table projection. Never substitute
 * another level, a different pool or a different size of Hit Die. */
export function reviewDraft(c: Character, sheet: Sheet, d: RestPlan) {
  sheet = restingBody(c,sheet,d.kind,d.minutes,d.sleep);
  const source = recoveries(c, sheet).find(r => r.id === d.source);
  let left = source && !source.used ? source.limit : 0;
  const slots = d.slots.map((n, i) => {
    const allowed = Math.min(n, c.slotsUsed[i] ?? 0, Math.floor(left / (i + 1)));
    left -= allowed * (i + 1);
    return allowed;
  });
  let hdLeft = diceLimit(sheet);
  const regain = Object.fromEntries(Object.entries(d.regain).map(([die, n]) => {
    const allowed = Math.min(n, sheet.hitDice.find(h => h.die === +die)?.used ?? 0, hdLeft);
    hdLeft -= allowed;
    return [die, allowed];
  }));
  const firstDie = sheet.hitDice.some(h => h.die === d.firstDie && h.total > h.used) ? d.firstDie : undefined;
  const attune = d.attune && attuneReason(c, d.attune) ? null : d.attune;
  return { ...d, slots, regain, firstDie, attune };
}

export function restProblem(c: Character, sheet: Sheet, d: RestPlan): string | null {
  sheet = restingBody(c,sheet,d.kind,d.minutes,d.sleep);
  if (dead(c)) return "Погибший персонаж не может отдыхать";
  if (c.pendingAttack) return "Завершите атаку до отдыха";
  if (c.pendingSpell && ["attack", "damage", "explode"].includes(c.pendingSpell.stage)) return "Завершите заклинание до отдыха";
  const long = d.kind === "long";
  const sleep = needsSleep(sheet);
  const min = long ? (sleep === 4 ? 240 : 480) : 60;
  if (!safe(d.minutes) || d.minutes < min || d.minutes > 1440) return `Нужно от ${effectTime(min * 60)} до 24 ч`;
  if (!safe(d.meditation) || d.meditation > d.minutes) return "Проверьте время медитации";
  if (!safe(d.sleep) || d.sleep > d.minutes) return "Проверьте длительность сна";
  if (long) {
    if (c.hp.current < 1) return "В начале продолжительного отдыха нужен хотя бы 1 хит";
    const last = c.vitals?.lastLongRest;
    if (last !== undefined) {
      const wait = last + 86400 - ((c.vitals?.elapsed ?? 0) + d.minutes * 60);
      if (wait > 0) return `За 24 ч доступен один продолжительный отдых. До начала ещё ${effectTime(wait)}`;
    }
    if (d.sleep < sleep * 60) return sleep === 4 ? "Нужны 4 часа транса" : "Нужно не меньше 6 часов сна";
    if (Object.values(d.regain).some(n => !safe(n)) || diceCount(d) > diceLimit(sheet)) return "Превышен предел Костей Хитов";
    for (const [die, n] of Object.entries(d.regain)) {
      if (n > (sheet.hitDice.find(h => h.die === +die)?.used ?? 0)) return `Изменился остаток к${die}`;
    }
    if (d.prepare) return getPreparation(c, sheet, d.prepare).blocked;
  } else {
    if (d.slots.length > 5 || d.slots.some((n, i) => !safe(n) || n > (c.slotsUsed[i] ?? 0))) return "Проверьте потраченные ячейки";
    if (slotsCost(d.slots)) {
      const source = recoveries(c, sheet).find(r => r.id === d.source);
      if (!source || source.used || slotsCost(d.slots) > source.limit) return "Такой набор ячеек сейчас недоступен";
    }
    if (d.firstDie && (!c.hp.current || !sheet.hitDice.some(h => h.die === d.firstDie && h.total > h.used))) return "Сейчас нельзя потратить эту Кость Хитов";
    if (d.attune) return attuneReason(c, d.attune) ?? null;
  }
  return null;
}

export function newGameDay(c: Character) {
  delete c.used[ARCANE];
}

/** Preview and commit use the same pure transaction. Never roll while choosing. */
export function projectRest(c: Character, sheet: Sheet, d: RestPlan) {
  const long = d.kind === "long";
  const next = structuredClone(c);
  // Delegate the default transition to dnd-core. For mixed dice the player, not the
  // order of classes, determines which spent dice fit within the shared cap.
  const reset = afterRest(c, { ...sheet, hitDice: [] }, d.kind);
  Object.assign(next, reset);
  applyRestResources(next, sheet, d.kind);
  onCasterRest(next, sheet, d.kind);
  if (c.used[ARCANE]) next.used[ARCANE] = c.used[ARCANE];
  if (d.meditation < 30 && c.used.ki) next.used.ki = c.used.ki;
  if (!d.fed) next.exhaustion = c.exhaustion;
  const v = next.vitals ??= {};
  const before = activeEffects(c);
  if (d.sleep || long) delete v.form;
  if (d.sleep && next.concentration) endSpellEffect(next, next.concentration);
  if (d.unknownEnds) for (const e of before) if (e.remaining === undefined) endSpellEffect(next, e.id);
  warriorRest(next, long);
  advanceTime(next, d.minutes * 60);
  delete v.relentlessDC;
  delete v.deathRolled;
  delete v.rageSeconds;
  delete next.turn;
  delete next.ready;
  if (next.pendingSpell?.stage === "ready" || next.pendingSpell?.stage === "casting") {
    endSpellEffect(next, next.pendingSpell.spellId);
  }

  if (long) {
    v.lastLongRest = v.elapsed;
    for (const [die, n] of Object.entries(d.regain)) {
      if (n) next.hitDiceUsed[die] = Math.max(0, (next.hitDiceUsed[die] ?? 0) - n);
    }
    if (d.prepare) next.spells = d.prepare;
    if (!v.tempSeconds) next.hp.temp = 0;
    next.hp.current = derive(next).hpMax.value;
    next.deathSaves = { ok: 0, fail: 0 };
    delete v.stableSeconds;
  } else {
    if (slotsCost(d.slots)) {
      d.slots.forEach((n, i) => { next.slotsUsed[i] -= n; });
      next.used[d.source] = 1;
    }
    if (level(c, "sorcerer") >= 20 && c.used["sorcery-points"]) {
      next.used["sorcery-points"] = Math.max(0, c.used["sorcery-points"] - 4);
    }
    if (d.attune) applyAttune(next, d.attune);
  }
  const equipmentIssue = applyEquipmentRest(next, sheet, d.kind, d.equipment) ?? (long ? restForge(next, d.forge) : null);
  if (long && (d.forge || d.equipment)) next.hp.current = derive(next).hpMax.value;
  const active = activeEffects(next);
  const ended = before.filter(e => !active.some(a => a.id === e.id)).map(e => e.featureName ?? catalogFor(c).spells[e.id]?.name ?? e.id);
  if (c.vitals?.form && !v.form) ended.push(c.vitals.form.name);
  if (c.toggles.rage) ended.push("Ярость");
  if (c.hp.temp && !next.hp.temp) ended.push("Временные хиты");
  for (const f of c.vitals?.features ?? []) if (!v.features?.some(after => after.id === f.id)) ended.push(f.name);
  return { next, ended, active, equipmentIssue };
}

/** The roll and the actual HP change differ at zero and at the body's HP cap.
 * An ally's Song of Rest adds healing after applying the Hit Die minimum. */
export function hitDieRoll(face:number, con:number, song=0) {
  const raw = face + con;
  return { raw, total:raw+song, healing:Math.max(0,raw)+song };
}

export function spendHitDie(c: Character, sheet: Sheet, die: number, face: number, song = 0) {
  const h = sheet.hitDice.find(x => x.die === die);
  const form = c.vitals?.form;
  const used = (form?.id ? form.diceUsed : c.hitDiceUsed[die]) ?? 0;
  if (!h || !c.hp.current || used >= h.total || !safe(face) || face < 1 || face > die || !safe(song)) return;
  if (form?.id) form.diceUsed = used + 1;
  else c.hitDiceUsed[die] = used + 1;
  return healCharacter(c, sheet, hitDieRoll(face, sheet.mods.con, song).healing);
}
