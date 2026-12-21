import { incapacitates, speedAfterExhaustion } from "@garizs/dnd-core/character";
import { calc, type Sheet } from "@garizs/dnd-core/derive";
import { setCondition } from "@garizs/dnd-core/conditions";
import { catalogFor } from "../data/personal";
import { onPatronTurn, onPatronTurnEnd } from "./profiles/warlock";
import { onBardTurn } from "./profiles/bard";
import { extraTurn } from "./profiles/fighter";
import { endRage } from "./profiles/barbarian";
import { applyBody, formArmor } from "./profiles/beast";
import { clearDivineChoices, expireDivine } from "./profiles/divineState";
import { clearUnresolvedHarvest } from "./profiles/arcana";
import type { Character } from "./character";
import { ABILITIES, type Ability } from "./types";

/** The in-game clock advances only on explicit events. Time spent in a UI never counts. */
export interface SpellEffect {
  id: string;
  target: "self" | "other";
  slot: number;
  remaining?: number;
  concentration?: boolean;
  condition?: string;
  cast?: number;
  targetName?: string;
  hexAbility?: Ability;
  flameType?: string;
  featureName?: string;
  detail?: string;
  storm?: boolean;
  classId?: string;
}
export interface FeatureEffect {
  id: string;
  name: string;
  remaining: number;
  detail?: string;
}
export interface BeastForm {
  id?: string;
  merged?: string[];
  diceUsed?: number;
  name: string;
  current: number;
  max: number;
  ac: number;
  remaining: number;
  con?: number;
}
export interface VitalState {
  elapsed?: number;
  lastLongRest?: number;
  effects?: SpellEffect[];
  manual?: string[];
  features?: FeatureEffect[];
  events?: { at: number; label: string; changes: string[] }[];
  sources?: Record<string, string>;
  cast?: number;
  form?: BeastForm;
  relentlessDC?: number;
  deathRolled?: boolean;
  tempSeconds?: number;
  stableSeconds?: number;
  rageSeconds?: number;
}
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const count = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const id = (x: unknown): x is string => typeof x === "string" && !!x.trim() && !Object.hasOwn(Object.prototype, x);
const optionalCount = (x: unknown) => x === undefined || count(x);
function validEffect(x: unknown) {
  return object(x) && id(x.id) && count(x.slot) && x.slot <= 9 && (x.target === "self" || x.target === "other")
    && optionalCount(x.remaining) && optionalCount(x.cast) && (x.condition === undefined || id(x.condition))
    && (x.targetName === undefined || typeof x.targetName === "string") && (x.classId === undefined || id(x.classId))
    && (x.hexAbility === undefined || x.id === "hex" && ABILITIES.some(a => a === x.hexAbility))
    && (x.flameType === undefined || x.id === "produce-flame" && typeof x.flameType === "string" &&
      ["acid","cold","fire","lightning","poison","thunder"].includes(x.flameType))
    && (x.storm === undefined || typeof x.storm === "boolean")
    && (x.featureName === undefined || typeof x.featureName === "string")
    && (x.detail === undefined || typeof x.detail === "string")
    && (x.concentration === undefined || typeof x.concentration === "boolean");
}
export function isVitalState(x: unknown): x is VitalState {
  if (!object(x)) return false;
  const f = x.form;
  return [x.elapsed, x.lastLongRest, x.relentlessDC, x.cast, x.tempSeconds, x.stableSeconds, x.rageSeconds].every(optionalCount)
    && (x.deathRolled === undefined || typeof x.deathRolled === "boolean")
    && (x.effects === undefined || Array.isArray(x.effects) && x.effects.every(validEffect)
      && new Set(x.effects.map(e => e.id)).size === x.effects.length)
    && (x.manual === undefined || Array.isArray(x.manual) && x.manual.every(id))
    && (x.sources === undefined || object(x.sources) && Object.values(x.sources).every(s => typeof s === "string"))
    && (x.events === undefined || Array.isArray(x.events) && x.events.length <= 50 && x.events.every(
      e => object(e) && count(e.at) && typeof e.label === "string" && Array.isArray(e.changes) && e.changes.every((s: unknown) => typeof s === "string")))
    && (x.features === undefined || Array.isArray(x.features) && x.features.every(
      e => object(e) && id(e.id) && typeof e.name === "string" && count(e.remaining)
        && (e.detail === undefined || typeof e.detail === "string")))
    && (f === undefined || object(f) && id(f.name) && count(f.current) && f.current > 0 && count(f.max)
      && f.current <= f.max && count(f.ac) && count(f.remaining)
      && (f.id === undefined || id(f.id)) && optionalCount(f.diceUsed)
      && (f.merged === undefined || Array.isArray(f.merged) && f.merged.every(id))
      && (f.con === undefined || typeof f.con === "number" && Number.isSafeInteger(f.con)));
}

export function duration(c: Character, id: string, slot: number) {
  if (id === "bestow-curse") return slot >= 9 ? undefined : slot >= 7 ? 86400 : slot >= 5 ? 28800 : slot >= 4 ? 600 : 60;
  if (["hunters-mark", "hex"].includes(id) && slot >= 3) return (slot >= 5 ? 24 : 8) * 3600;
  const match = catalogFor(c).spells[id]?.dur?.match(/(\d+)\s*(раунд|минут|час|дн)/i);
  if (!match) return;
  const unit = match[2];
  return +match[1] * (unit === "час" ? 3600 : unit === "минут" ? 60 : unit === "раунд" ? 6 : 86400);
}

export function effectTime(seconds?: number): string {
  if (seconds === undefined) return "Срок определяет мастер";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds % 3600 / 60);
  const s = seconds % 60;
  if (s && !h && !m && s % 6 === 0) return `${s / 6} раунд.`;
  return [h && h + " ч", m && m + " мин", s && s + " с"].filter(Boolean).join(" ") || "Истекло";
}

export function activeEffects(c: Character): SpellEffect[] {
  const effects = (c.vitals?.effects ?? []).filter(e => !e.concentration || c.concentration === e.id);
  const id = c.concentration;
  if (id && !effects.some(e => e.id === id)) {
    const slot = c.concentrationSlot ?? catalogFor(c).spells[id]?.level ?? 0;
    const pending = c.pendingSpell?.spellId === id && ["ready", "casting"].includes(c.pendingSpell.stage);
    effects.push({ id, slot, target: pending ? c.pendingSpell!.target : "other", concentration: true, remaining: pending ? undefined : duration(c, id, slot) });
  }
  return effects;
}

export const getSpellEffect = (c: Character, id: string) => activeEffects(c).find(e => e.id === id);

function dropCondition(c: Character, id: string) {
  if (id === "invisible" && c.vitals?.features?.some(f => f.id === "empty-body")) return;
  if (!c.vitals?.manual?.includes(id) && !activeEffects(c).some(e => e.condition === id)) setCondition(c, id, false);
}

export function endSpellEffect(c: Character, id: string) {
  const old = c.vitals?.effects?.find(e => e.id === id) ?? getSpellEffect(c, id);
  if (c.concentration === id) {
    c.concentration = null;
    delete c.concentrationSlot;
  }
  if (c.pendingSpell?.spellId === id && ["ready", "casting"].includes(c.pendingSpell.stage)) {
    clearUnresolvedHarvest(c);
    delete c.pendingSpell;
  }
  if (c.vitals?.effects) c.vitals.effects = c.vitals.effects.filter(e => e.id !== id);
  if (old?.condition) dropCondition(c, old.condition);
}
export function endMageArmor(c: Character) {
  if (getSpellEffect(c, "mage-armor")?.target === "self") endSpellEffect(c, "mage-armor");
}

export function markSpellEffect(c: Character, id: string, slot: number, target: "self" | "other" = "self") {
  const remaining = duration(c, id, slot);
  const concentration = c.concentration === id;
  if (!concentration && !remaining) return;
  const v = c.vitals ??= {};
  const effects = activeEffects(c).filter(e => e.id !== id);
  const condition = target === "self" && ["invisibility", "greater-invisibility"].includes(id) ? "invisible" : undefined;
  v.cast = (v.cast ?? 0) + 1;
  if (condition && !effects.some(e => e.condition === condition)) {
    if (c.conditions.includes(condition) && !v.features?.some(f => f.id === "empty-body")) v.manual = [...new Set([...(v.manual ?? []), condition])];
    setCondition(c, condition, true);
  }
  v.effects = [...effects, { id, slot, remaining, concentration, target, condition, cast: v.cast }];
}

export function endIncapacitatedFeatures(c: Character) {
  const d = c.profiles?.divine;
  if (d) { delete d.twilight; delete d.stars; delete d.healing; delete d.totem; delete d.orders; delete d.balm; }
  if (c.toggles.bladesong) c.toggles.bladesong = false;
  if (c.vitals?.features) c.vitals.features = c.vitals.features.filter(f =>
    !["psi-warrior-bulwark-of-force", "astral-self-arms-of-the-astral-self", "agile-parry", "patient-defense", "bladesinging-bladesong"].includes(f.id));
  if (c.profiles?.warrior) { delete c.profiles.warrior.marked; delete c.profiles.warrior.reprisal; }
  if (c.turn?.once) delete c.turn.once["agile-parry"];
}
export function setManualCondition(c: Character, id: string, on: boolean) {
  const prior = c.concentration;
  const v = c.vitals ??= {};
  v.manual = (v.manual ?? []).filter(k => k !== id);
  if (on) v.manual.push(id);
  if (on && incapacitates(id)) {
    if (prior) endSpellEffect(c, prior);
    endIncapacitatedFeatures(c);
  }
  setCondition(c, id, on || activeEffects(c).some(e => e.condition === id) || !!(id === "invisible" && v.features?.some(f => f.id === "empty-body")));
  if (on && id === "unconscious") {
    delete v.form;
    if (v.rageSeconds) endRage(c, "zero");
  }
}

export function markFeatureConcentration(c: Character, id: string, name: string, seconds: number, detail?: string) {
  if (c.concentration) endSpellEffect(c, c.concentration);
  const v = c.vitals ??= {};
  const key = "feature:" + id;
  const effects = activeEffects(c);
  v.cast = (v.cast ?? 0) + 1;
  c.concentration = key;
  v.effects = [...effects, { id: key, target: "self", slot: 0, remaining: seconds, concentration: true, cast: v.cast, featureName: name, detail }];
}

export function markFeatureEffect(c: Character, id: string, name: string, seconds: number, detail?: string) {
  const v = c.vitals ??= {};
  if (id === "empty-body") {
    if (c.conditions.includes("invisible") && !activeEffects(c).some(e => e.condition === "invisible")
      && !v.features?.some(f => f.id === id)) v.manual = [...new Set([...(v.manual ?? []), "invisible"])];
    setCondition(c,"invisible",true);
  }
  v.features = [...(v.features ?? []).filter(f => f.id !== id), { id, name, remaining: seconds, detail }];
}
export function endOwnTurnEffects(c: Character) {
  onPatronTurnEnd(c);
  const d = c.profiles?.divine;
  if (d?.path?.nextTurn) delete d.path;
  clearDivineChoices(c);
  if (d?.stars) { delete d.stars.initial; delete d.stars.change; }
  const v = c.vitals;
  if (v?.features) v.features = v.features.filter(f => f.remaining !== 0);
}

export function advanceTime(c: Character, seconds: number) {
  if (!count(seconds) || !seconds) return;
  const v = c.vitals ??= {};
  v.elapsed = (v.elapsed ?? 0) + seconds;
  if (v.features?.some(f => f.id === "bladesinging-bladesong" && f.remaining <= seconds)) c.toggles.bladesong = false;
  const reveal = v.features?.some(f => f.id === "empty-body" && f.remaining <= seconds);
  if (v.features) v.features = v.features.filter(f => f.remaining > seconds).map(f => ({ ...f, remaining: f.remaining - seconds }));
  if (reveal) dropCondition(c,"invisible");
  v.effects = activeEffects(c).map(e => e.remaining === undefined ? e : { ...e, remaining: Math.max(0, e.remaining - seconds) });
  for (const e of v.effects) if (e.remaining === 0) endSpellEffect(c, e.id);
  if (v.form && (v.form.remaining -= seconds) <= 0) delete v.form;
  if (v.tempSeconds !== undefined && (v.tempSeconds -= seconds) <= 0) {
    c.hp.temp = 0;
    delete v.tempSeconds;
  }
  if (v.stableSeconds !== undefined) v.stableSeconds = Math.max(v.stableSeconds - seconds, 0);
  clearDivineChoices(c);
  expireDivine(c);
  if (v.rageSeconds !== undefined && (v.rageSeconds -= seconds) <= 0) endRage(c, "expired");
}
export function startOwnTurnEffects(c: Character, interrupt = false) {
  if (!interrupt) advanceTime(c, 6);
  onPatronTurn(c);
  onBardTurn(c);
  const d = c.profiles?.divine;
  if (d?.spirit) delete d.spirit.order;
  if (d?.stars && c.classes.some(cl => cl.classId === "druid" && cl.level >= 10)) d.stars.change = true;
  if (d?.path) d.path.nextTurn = true;
  if (c.vitals) delete c.vitals.deathRolled;
  endSpellEffect(c, "shield");
}

export const rageBeyondDeath = (c: Character) => !!c.toggles.rage && c.classes.some(
  cl => cl.classId === "barbarian" && cl.subclassId === "zealot" && cl.level >= 14);
export const dead = (c: Character) => c.exhaustion >= 6 ||
  (c.hp.current === 0 && c.deathSaves.fail >= 3 && !rageBeyondDeath(c));
export function blockedTurn(c: Character): string | null {
  if (dead(c)) return "Персонаж погиб";
  if (c.hp.current === 0 && !rageBeyondDeath(c) && !extraTurn(c)) return "Нет хитов, персонаж без сознания";
  if (c.conditions.some(incapacitates)) return "Недееспособность исключает действия и реакции";
  return null;
}
export function replaceTemp(c: Character, amount: number, seconds?: number) {
  if (!count(amount) || (seconds != null && !count(seconds))) return;
  if (c.profiles?.divine) delete c.profiles.divine.symbiosis;
  if (c.profiles?.warrior) delete c.profiles.warrior.abandon;
  if (c.profiles?.artificer) delete c.profiles.artificer.field;
  c.hp.temp = amount;
  if (seconds && amount) (c.vitals ??= {}).tempSeconds = seconds;
  else if (c.vitals) delete c.vitals.tempSeconds;
}

export function healCharacter(c: Character, sheet: Sheet, amount: number) {
  if (!count(amount) || !amount || dead(c)) return 0;
  const hp = c.vitals?.form ?? c.hp;
  const start = hp.current;
  hp.current = Math.min(c.vitals?.form?.max ?? sheet.hpMax.value, start + amount);
  if (c.hp.current > 0) {
    c.deathSaves = { ok: 0, fail: 0 };
    if (c.vitals) delete c.vitals.stableSeconds;
  }
  return hp.current - start;
}

// VTT computes its own movement restrictions against an unimpeded, exhausted profile.
type Movement = Pick<Sheet, "speed" | "otherSpeeds">;
const baseline = new WeakMap<Sheet, Movement>();
export const speedsBeforeConditions = (s: Sheet): Movement => baseline.get(s) ?? s;

export function adjustSheetEffects(c: Character, sheet: Sheet): Sheet {
  sheet = applyBody(c, sheet);
  const out = { ...sheet };
  baseline.set(out, { speed: sheet.speed, otherSpeeds: sheet.otherSpeeds });
  const spells = activeEffects(c).filter(e => e.target === "self");
  const has = (id: string) => spells.some(e => e.id === id);
  const armored = sheet.items.some(x => x.item.equipped && x.base?.armor && x.base.armor.cat !== "shield");
  const form = c.vitals?.form;
  if (form) {
    out.ac = formArmor(c, sheet);
    out.acNote = null;
  }
  if ((!form || form.id) && !armored && has("mage-armor")) {
    // Replace just the base expression. Shields and other additive bonuses still apply once.
    const parts = out.ac.parts.slice(1);
    while (parts[0]?.label.startsWith("Модификатор ")) parts.shift();
    const option = calc([{ label: "Доспехи мага", value: 13 }, { label: "Модификатор ЛОВ", value: sheet.mods.dex }, ...parts]);
    if (option.value >= out.ac.value) out.ac = option;
  }
  if (out.ac.parts[0]?.label === "Защита без доспехов") {
    const first = c.classes.find(cl => cl.classId === "barbarian" || cl.classId === "monk");
    if (first) out.ac = calc(out.ac.parts.map((p, i) => i > 0 ? p : {
      ...p, label: p.label + (first.classId === "monk" ? " (монах)" : " (варвар)"),
    }));
  }
  for (const [id, value] of [["shield", 5], ["shield-of-faith", 2], ["haste", 2]] as const) {
    if (has(id)) out.ac = calc([...out.ac.parts, { label: catalogFor(c).spells[id]?.name ?? id, value }]);
  }
  if (c.turn?.once?.["agile-parry"] && c.hp.current > 0 && !blockedTurn(c)
    && c.inventory.some(i => i.equipped && c.choices["kensei-melee"]?.includes(i.uid))) {
    out.ac = calc([...out.ac.parts, { label: "Ловкое парирование", value: 2 }]);
  }
  if (c.turn?.once?.["drunken-technique"] && !c.turn.outsideTurn) {
    out.speed = calc([...out.speed.parts, { label: "Техника пьяницы", value: speedAfterExhaustion(10, c.exhaustion) }]);
  }
  let other = { ...sheet.otherSpeeds };
  const stars = c.profiles?.divine?.stars;
  const druidLevel = c.classes.find(k => k.classId === "druid")?.level ?? 0;
  if (stars?.type === "dragon" && druidLevel >= 10) other.fly = Math.max(other.fly ?? 0, speedAfterExhaustion(20, c.exhaustion));
  if (stars && druidLevel >= 14) out.resists = [...new Set([...out.resists, "bludgeoning","piercing","slashing"])];
  if (has("fly") || c.vitals?.features?.some(f => f.id === "vengeance-avenging-angel")) other.fly = Math.max(other.fly ?? 0, speedAfterExhaustion(60, c.exhaustion));
  if (has("haste")) {
    out.speed = calc([...out.speed.parts, { label: "Ускорение", value: out.speed.value }]);
    other = Object.fromEntries(Object.entries(other).map(([k, n]) => [k, n * 2]));
  }
  const aimed = !!c.turn?.once?.["steady-aim"] && !c.turn.outsideTurn;
  const immobile = c.conditions.find(id => ["grappled", "restrained", "paralyzed", "petrified", "stunned", "unconscious"].includes(id));
  if (aimed || immobile || (c.created && !c.hp.current && !rageBeyondDeath(c) && (!extraTurn(c) || dead(c))) || c.exhaustion >= 5) {
    const label = aimed ? "Точное прицеливание" : immobile ? catalogFor(c).ref.conditions.find(cd => cd.id === immobile)?.name : c.exhaustion >= 5 ? "Истощение" : "Нет хитов";
    out.speed = calc([...out.speed.parts, { label: label ?? "Состояние", value: -out.speed.value }]);
    other = Object.fromEntries(Object.keys(other).map(k => [k, 0]));
  }
  out.otherSpeeds = other;
  if (out.speed.value !== sheet.speed.value) out.actVars = { ...sheet.actVars, walk: out.speed.value };
  return out;
}

export function recordVitalChanges(before: Character, after: Character, label?: string) {
  const changes: string[] = [];
  const cat = catalogFor(after);
  const d = after.profiles?.divine;
  if (d?.ground) {
    const dropped = d.ground.filter(uid => after.inventory.some(item => item.uid === uid && !item.equipped));
    if (dropped.length) d.ground = dropped;
    else delete d.ground;
  }
  if (d && dead(after)) {
    if (d.forge) changes.push("Завершено · Благословение кузницы");
    if (d.spirit) changes.push("Завершено · Дух дикого огня");
    delete d.forge;
    delete d.spirit;
    delete d.totem;
  }
  if (d?.last && JSON.stringify(d.last) !== JSON.stringify(before.profiles?.divine?.last)) {
    changes.push(d.last.name, ...d.last.lines);
  }
  const delta = (name: string, a: string | number, b: string | number) => {
    if (a !== b) changes.push(`${name} ${a} → ${b}`);
  };
  delta("Хиты", before.hp.current, after.hp.current);
  delta("Временные", before.hp.temp, after.hp.temp);
  delta("Истощение", before.exhaustion, after.exhaustion);
  delta("Хиты облика", before.vitals?.form?.current ?? 0, after.vitals?.form?.current ?? 0);
  const death = (c: Character) => c.deathSaves.stable ? "стабилен" : `${c.deathSaves.ok}/${c.deathSaves.fail}`;
  delta("Успехи и провалы", death(before), death(after));
  for (const id of new Set([...before.conditions, ...after.conditions])) {
    const name = cat.ref.conditions.find(o => o.id === id)?.name ?? id;
    delta(name, before.conditions.includes(id) ? "есть" : "нет", after.conditions.includes(id) ? "есть" : "нет");
  }
  const effects = (c: Character) => new Set([...(c.vitals?.effects ?? []).map(e => e.id), ...(c.concentration ? [c.concentration] : [])]);
  const prior = effects(before);
  const now = effects(after);
  for (const id of new Set([...prior, ...now])) {
    if (prior.has(id) !== now.has(id)) changes.push((now.has(id) ? "Действует · " : "Завершено · ") + (cat.spells[id]?.name ?? id));
  }
  if (!changes.length) return;
  const v = after.vitals ??= {};
  v.events = [{ at: Date.now(), label: label || "Состояние героя", changes }, ...(before.vitals?.events ?? [])].slice(0, 50);
}
