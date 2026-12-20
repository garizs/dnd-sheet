import type { Character } from "../character";
import { catalogFor } from "../../data/personal";

/** Data shared by the combat, equipment, spell and rest surfaces. Targets describe only
 * locally recorded outcomes. No other hero's saved sheet is edited. */
export interface DivineState {
  knowledge?: string;
  balm?: string[];
  orders?: string[];
  twilightTurn?: string[];
  forge?: string;
  path?: { target: string; nextTurn?: boolean };
  twilight?: number;
  spirit?: { hp: number; max: number; expires: number; order?: string; enhanced?: boolean };
  totem?: { type: string; expires: number };
  stars?: { type: "dragon" | "archer" | "chalice"; expires: number; initial?: boolean; change?: boolean };
  healing?: "chalice" | "unicorn";
  omen?: number;
  symbiosis?: number;
  wildSeen?: string[];
  ground?: string[];
  last?: { name: string; lines: string[] };
  afterRoll?: { roll: string; message: string };
}
const validNumber = (n: unknown): n is number => typeof n === "number" && n >= 0 && Number.isSafeInteger(n);
const text = (s: unknown): s is string => typeof s === "string" && !!s.trim() && s.length <= 500;
const strings = (x: unknown): x is string[] => Array.isArray(x) && x.length <= 200 && x.every(text);
const optional = (x: unknown, check: (value: unknown) => boolean) => x === undefined || check(x);

export function validDivineState(value: unknown): value is DivineState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const d = value as DivineState;
  return optional(d.knowledge, text) && optional(d.balm, strings) && optional(d.orders, strings) && optional(d.twilightTurn, strings) && optional(d.forge, text)
    && (d.path === undefined || !!d.path && text(d.path.target) && optional(d.path.nextTurn, v => typeof v === "boolean"))
    && optional(d.twilight, validNumber)
    && (d.spirit === undefined || !!d.spirit && validNumber(d.spirit.hp) && validNumber(d.spirit.max)
      && d.spirit.hp <= d.spirit.max && validNumber(d.spirit.expires) && optional(d.spirit.order, text) && optional(d.spirit.enhanced, x=>typeof x==="boolean"))
    && (d.totem === undefined || !!d.totem && text(d.totem.type) && validNumber(d.totem.expires))
    && (d.stars === undefined || !!d.stars && ["dragon", "archer", "chalice"].includes(d.stars.type)
      && validNumber(d.stars.expires) && optional(d.stars.initial, x => typeof x === "boolean") && optional(d.stars.change, x => typeof x === "boolean"))
    && (d.healing === undefined || d.healing === "chalice" || d.healing === "unicorn")
    && optional(d.omen, validNumber) && optional(d.symbiosis, validNumber)
    && optional(d.wildSeen, strings) && optional(d.ground, strings)
    && (d.last === undefined || !!d.last && text(d.last.name) && strings(d.last.lines))
    && (d.afterRoll === undefined || !!d.afterRoll && text(d.afterRoll.roll) && text(d.afterRoll.message));
}

export function divineState(c: Character): DivineState {
  return (c.profiles ??= {}).divine ??= {};
}
export const gameTime = (c: Character) => c.vitals?.elapsed ?? 0;
export function clearDivineChoices(c: Character) {
  const d = c.profiles?.divine;
  if (!d) return;
  delete d.balm;
  delete d.healing;
  delete d.orders;
  delete d.twilightTurn;
}
export function expireDivine(c: Character) {
  const d = c.profiles?.divine;
  if (!d) return;
  const now = gameTime(c);
  if (d.spirit && d.spirit.expires <= now) delete d.spirit;
  if (d.totem && d.totem.expires <= now) delete d.totem;
  if (d.stars && d.stars.expires <= now) delete d.stars;
  if (d.symbiosis && (d.symbiosis <= now || !c.hp.temp)) delete d.symbiosis;
  if (d.twilight && d.twilight <= now) delete d.twilight;
  if (!c.vitals?.features?.some(f => f.id === "knowledge-channel-divinity-knowledge-of-the-ages")) delete d.knowledge;
}

/** Project effects into a temporary character. Never overwrite the underlying item. */
export function divineInputs(c: Character): Character {
  const merged = c.vitals?.form?.merged;
  const forge = c.profiles?.divine?.forge;
  if (!merged?.length && !forge) return c;
  const cat = catalogFor(c);
  const inventory = c.inventory.map(it => {
    if (merged?.includes(it.uid)) return { ...it, equipped: false, attuned: false };
    if (!forge || it.uid !== forge || it.magicId || it.stats?.magical || !it.baseId || c.deathSaves.fail >= 3) return it;
    const base = cat.equipment[it.baseId];
    if (!base?.weapon && (!base?.armor || base.armor.cat === "shield")) return it;
    const effect = base.weapon
      ? { attackBonus: (it.stats?.attackBonus ?? 0) + 1, damageBonus: (it.stats?.damageBonus ?? 0) + 1 }
      : { acBonus: (it.stats?.acBonus ?? 0) + 1 };
    return { ...it, stats: { ...it.stats, magical: true, ...effect } };
  });
  return { ...c, inventory };
}

export function forgeItems(c: Character) {
  const cat = catalogFor(c);
  return c.inventory.flatMap(it => {
    const base = it.baseId ? cat.equipment[it.baseId] : undefined;
    if (!base?.weapon && (!base?.armor || base.armor.cat === "shield")) return [];
    return [{ uid: it.uid, name: base.name,
      magical: !!(it.magicId || it.stats?.magical),
      bonus: base.weapon ? "+1 к атаке и урону" : "+1 к КД" }];
  });
}

export function restForge(c: Character, uid?: string): string | null {
  if (c.profiles?.divine) delete c.profiles.divine.forge;
  if (!uid) return null;
  if (!c.classes.some(x => x.classId === "cleric" && x.subclassId === "forge")
    || !forgeItems(c).some(item => item.uid === uid && !item.magical)) return "Проверьте предмет для благословения кузницы";
  divineState(c).forge = uid;
  return null;
}
