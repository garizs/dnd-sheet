import { body } from "./profiles/beast";
import { grave } from "./profiles/caster";
import { applyDamageTypes, type Protection } from "@garizs/dnd-core/combat";
import { concentrationDC, isStable, resolveDeathSave, stabilize, takeDamage } from "@garizs/dnd-core/conditions";
import { loseHealth } from "@garizs/dnd-core/character";
import { conqueror, UNDYING } from "./profiles/paladin";
import type { Sheet } from "@garizs/dnd-core/derive";
import type { Character } from "./character";
import { onPatronDeathSuccess } from "./profiles/warlock";
import { extraTurn, interruptTurn, remaining, STRENGTH } from "./profiles/fighter";
import { endRage, tookDamage } from "./profiles/barbarian";
import { expireDivine } from "./profiles/divineState";
import { blockedTurn, dead, startOwnTurnEffects, endIncapacitatedFeatures, endSpellEffect, healCharacter, rageBeyondDeath, setManualCondition } from "./vitals";

export * from "@garizs/dnd-core/conditions";

export type IncomingPart = { type: string; amount: number };
export const positiveAmount = (input: string) => /^\d+$/.test(input.trim()) && Number.isSafeInteger(+input) && +input > 0 ? +input : 0;

export function protection(c: Character, sheet: Sheet, type: string) {
  const sources: string[] = [];
  const stone = c.conditions.includes("petrified");
  const empty = type !== "force" && c.vitals?.features?.some(f => f.id === "empty-body");
  if (empty) sources.push("Пустое тело");
  const poison = type === "poison" && (sheet.traits.some(t => t.id === "poison-immunity") ||
    c.classes.some(cl => cl.level >= 10 && (cl.classId === "monk" || cl.classId === "druid" && cl.subclassId === "land")));
  if (stone) sources.push("Окаменение");
  if (poison) sources.push("Иммунитет к яду");
  const physical = ["bludgeoning", "piercing", "slashing"].includes(type);
  const heavy = sheet.items.some(({ item, base }) => item.equipped && base?.armor?.cat === "heavy");
  const bear = type !== "psychic" && sheet.features.some(o => o.feature.id === "totem-warrior-totem-spirit-bear");
  const rage = c.toggles.rage && !heavy && (bear || physical);
  if (rage) sources.push(bear ? "Тотем медведя" : "Ярость");
  if (sheet.resists.includes(type)) {
    const names = sheet.owners.filter(o => o.effects.some(e => e.k === "resist" && e.types.includes(type))).map(o => o.name);
    sources.push(...(names.length ? names : ["Сопротивление"]));
  }
  const beast = body(c);
  const vulnerable = beast?.vulnerable.includes(type);
  const immune = beast?.immune.includes(type);
  if (beast && (vulnerable || immune)) sources.push(beast.name + (immune ? " · иммунитет" : " · уязвимость"));
  const conquest = conqueror(c);
  if (conquest) sources.push("Непобедимый покоритель");
  const flags: Protection = { immune: poison || immune, vulnerable, resistant: !!(empty || conquest || stone || rage || sheet.resists.includes(type)) };
  return { flags, sources: [...new Set(sources)] };
}

export function incomingDamage(c: Character, sheet: Sheet, parts: IncomingPart[], extra: Record<string, Protection> = {}) {
  const byType = new Map<string, Protection>();
  for (const { type } of parts) {
    const { flags } = protection(c, sheet, type);
    const manual = extra[type];
    byType.set(type, { resistant: flags.resistant || manual?.resistant, vulnerable: flags.vulnerable || manual?.vulnerable, immune: flags.immune || manual?.immune });
  }
  return applyDamageTypes(parts.map(p => ({ type: p.type, roll: { kind: "fixed", total: p.amount } })), byType);
}

export const revival = "wildfire-blazing-revival";
export function damagePreview(c: Character, sheet: Sheet, amount: number) {
  const max = sheet.hpMax.value;
  const form = c.vitals?.form;
  const base = { current: Math.min(c.hp.current, max), temp: c.hp.temp, max };
  const overflow = form ? Math.max(0, amount - base.temp - form.current) : amount;
  const shape = form && loseHealth({ current: form.current, max: form.max, temp: base.temp }, amount);
  const result = loseHealth(shape ? { ...base, temp: shape.temp } : base, overflow);
  const instant = result.current === 0 && (base.current ? overflow - (form ? 0 : base.temp) - base.current : overflow) >= max;
  const falling = !!base.current && !result.current && !instant;
  const endurance = sheet.resources.find(r => r.id === "relentless-endurance");
  const orc = !!(falling && endurance && endurance.used < endurance.max);
  const sentinel = falling && sheet.resources.some(r => r.id === UNDYING && (c.used[UNDYING] ?? 0) < r.max);
  const relentless = falling && c.toggles.rage && c.classes.some(cl => cl.classId === "barbarian" && cl.level >= 11);
  const spirit = c.profiles?.divine?.spirit;
  const rekindle = !!(falling && !rageBeyondDeath(c) && spirit && spirit.hp > 0 &&
    spirit.expires > (c.vitals?.elapsed ?? 0) && sheet.resources.some(r => r.id === revival && (c.used[revival] ?? 0) < r.max));
  const samurai = falling && !c.turn?.reaction && !extraTurn(c) && !blockedTurn(c) &&
    remaining(c, sheet, STRENGTH) > 0 && c.classes.some(cl => cl.classId === "fighter" && cl.subclassId === "samurai" && cl.level >= 18);
  return { base, result, shape, overflow, instant, orc, sentinel, rekindle, samurai, dc: relentless ? c.vitals?.relentlessDC ?? 10 : undefined };
}

/** Input is the final damage of one hit after all reductions. A save is proposed only after
 * accounting for overflow, instant death and explicitly selected defenses. */
export function recordHit(c: Character, sheet: Sheet, amount: number, critical = false,
  rescue?: { samurai?: boolean; rekindle?: boolean; endurance?: boolean; sentinel?: boolean; relentlessRoll?: number; graveRoll?: number; sacrifice?: (x: Character) => boolean }) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || dead(c)) return;
  const { result, shape, overflow, instant, orc, sentinel, rekindle, samurai, dc } = damagePreview(c, sheet, amount);
  const prior = c.concentration;
  const beyond = rageBeyondDeath(c) && !instant;
  const rage = c.toggles.rage;
  if (shape && c.vitals?.form) {
    c.hp.temp = shape.temp;
    if (shape.current) c.vitals.form.current = shape.current;
    else delete c.vitals.form;
  }
  let saved = !!(!instant && c.hp.current && !result.current && rescue?.sacrifice?.(c));
  if (!critical && !instant && c.hp.current && !result.current && rescue?.graveRoll != null &&
      Number.isInteger(rescue.graveRoll) && rescue.graveRoll >= 5 + amount &&
      sheet.resources.some(r => r.id === grave && (c.used[grave] ?? 0) < r.max)) {
    c.used[grave] = (c.used[grave] ?? 0) + 1;
    saved = true;
  }
  if (dc && rescue?.relentlessRoll !== undefined) {
    (c.vitals ??= {}).relentlessDC = dc + 5;
    saved = rescue.relentlessRoll >= dc;
  }
  if (!saved && sentinel && rescue?.sentinel) {
    c.used[UNDYING] = (c.used[UNDYING] ?? 0) + 1;
    saved = true;
  }
  if (!saved && orc && rescue?.endurance) {
    c.used["relentless-endurance"] = (c.used["relentless-endurance"] ?? 0) + 1;
    saved = true;
  }
  if (saved) {
    c.hp.current = 1;
    c.hp.temp = result.temp;
  } else if (overflow > 0) {
    takeDamage(c, overflow, sheet.hpMax.value, critical);
    if (!c.hp.current && beyond) c.toggles.rage = rage;
    if (samurai && rescue?.samurai && !c.hp.current && !dead(c)) {
      interruptTurn(c);
      c.concentration = prior;
      delete c.ready;
      if (c.pendingSpell?.stage === "ready") endSpellEffect(c, c.pendingSpell.spellId);
      startOwnTurnEffects(c, true);
    } else if (extraTurn(c) && !dead(c)) c.concentration = prior;
  }
  if (c.vitals) {
    if (!c.hp.temp) delete c.vitals.tempSeconds;
    if (!isStable(c)) delete c.vitals.stableSeconds;
  }
  tookDamage(c);
  if (!c.hp.current && !beyond && (!extraTurn(c) || dead(c))) {
    if (rage) endRage(c, "zero");
    endIncapacitatedFeatures(c);
    // Revival happens after falling unconscious. The previous concentration still ends.
    if (rekindle && rescue?.rekindle && c.profiles?.divine?.spirit) {
      c.used[revival] = (c.used[revival] ?? 0) + 1;
      delete c.profiles.divine.spirit;
      healCharacter(c, sheet, Math.floor(sheet.hpMax.value / 2));
      setManualCondition(c, "prone", false);
    }
  }
  expireDivine(c);
  if (prior && !c.concentration) endSpellEffect(c, prior);
  if (c.concentration) {
    if (c.concentration === "black-tentacles" && c.classes.some(cl => cl.classId === "warlock" && cl.subclassId === "fathomless" && cl.level >= 10)) return;
    return concentrationDC(amount);
  }
}

export function deathRoll(c: Character, face: number, total: number) {
  if (c.hp.current !== 0 || c.vitals?.deathRolled || c.deathSaves.fail >= 3 || isStable(c)) return;
  resolveDeathSave(c, face, total);
  if (face === 20 || face !== 1 && total >= 10) onPatronDeathSuccess(c);
  (c.vitals ??= {}).deathRolled = true;
}

export function setDeathMark(c: Character, field: "ok" | "fail", count: number) {
  if (c.hp.current > 0 || count < 0 || count > 3 || !Number.isInteger(count)) return;
  c.deathSaves = { ...c.deathSaves, [field]: count, stable: false };
  if (c.deathSaves.ok === 3) stabilize(c);
}

export function setExhaustion(c: Character, sheet: Sheet, n: number) {
  if (!Number.isInteger(n) || n < 0 || n > 6) return;
  c.exhaustion = n;
  c.hp.current = Math.min(c.hp.current, n >= 4 ? Math.floor(sheet.hpBeforeExhaustion / 2) : sheet.hpBeforeExhaustion);
  if (n === 6) {
    c.hp.current = 0;
    c.toggles.rage = false;
    c.deathSaves = { ok: 0, fail: 3 };
    if (c.vitals) delete c.vitals.form;
    if (c.concentration) endSpellEffect(c, c.concentration);
  }
}

/** Arcane Ward absorbs the raw hit. When types differ, the table determines which
 * damage reaches the ward first, before applying the character's resistances. */
export function wardAllocation(c: Character, sheet: Sheet, parts: IncomingPart[], first?: string) {
  const ward = sheet.resources.find(r => r.id === "abjuration-arcane-ward");
  const available = c.resourceEffects?.ward && ward ? Math.max(0, ward.max - ward.used) : 0;
  const kinds = [...new Set(parts.filter(p => p.amount).map(p => p.type))];
  const raw = parts.reduce((n, p) => n + p.amount, 0);
  const choose = available > 0 && available < raw && kinds.length > 1 && !kinds.includes(first ?? "");
  let remaining = available;
  const ordered = first ? [...parts.filter(p => p.type === first), ...parts.filter(p => p.type !== first)] : parts;
  const after = ordered.map(({ amount, type }) => {
    const absorbed = Math.min(remaining, amount);
    remaining -= absorbed;
    return { type, amount: amount - absorbed };
  });
  return { available, after, absorbed: available - remaining, kinds, choose };
}
