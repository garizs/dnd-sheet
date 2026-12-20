import type { Sheet } from "./derive";
import type { Character } from "./character";
import { markOnce, turnMut, turnOf } from "./turn";
import { healCharacter } from "./vitals";

export const FLURRY = "flurry-of-blows";
export const HEALING = "mercy-hand-of-healing";
export const FRENZY = "drunken-master-intoxicated-frenzy";
export const ASTRAL = "astral-self-arms-of-the-astral-self";
export const DRUNKEN = "drunken-master-drunken-technique";
export const TOUCH = "long-death-touch-of-death";
export const KENSEI = "kensei-path-of-the-kensei";
export const SHADOW = "shadow-shadow-arts";
export const CINDERS = "discipline-sweeping-cinder-strike";
export const hasFeature = (sheet:Sheet,id:string) => sheet.features.some(x=>x.feature.id === id);

export const monkLevel = (c:Character) => c.classes.find(x=>x.classId === "monk")?.level ?? 0;
const healingLimit = (c:Character) => monkLevel(c) >= 11 ? 2 : 1;
export function healingLeft(c:Character) {
  return Math.max(0,healingLimit(c) - (turnOf(c).once?.[HEALING] ?? 0));
}

/** A substitution spends one already-paid attempt. No second bonus action, attack roll or ki. */
export function replaceWithHealing(x: Character, sheet: Sheet, self: boolean, value:number, end?:string) {
  const t = turnMut(x);
  const pool = t.pool;
  if (!Number.isSafeInteger(value) || !pool?.left || t.outsideTurn || pool.label !== "Шквал ударов" ||
      !hasFeature(sheet,HEALING) || !healingLeft(x)) return false;
  markOnce(t,HEALING);
  if (--pool.left === 0) t.pool = null;
  if (self) {
    healCharacter(x,sheet,Math.max(0,value));
    if (end && monkLevel(x) >= 6 && ["blinded","deafened","paralyzed","poisoned","stunned"].includes(end))
      x.conditions = x.conditions.filter(c=>c!==end);
  }
  return true;
}

const targetPrefix = "flurry-target:";
export function flurryTargets(c:Character) {
  return Object.keys(turnOf(c).once ?? {}).filter(k => k.startsWith(targetPrefix)).map(k => k.slice(targetPrefix.length));
}

export function chooseFlurryTarget(x:Character, name:string) {
  const t = turnMut(x);
  const pool=t.pool;
  const target = name.trim();
  if (!target || target.length > 40 || !pool?.left || pool.label !== "Шквал ударов" || t.outsideTurn) return false;
  const targets = flurryTargets(x);
  const prior = targets.find(n => n.toLowerCase() === target.toLowerCase());
  if (targets.length >= 5 || (prior && targets.length > 1)) return false;
  const total = prior ? 2 : 5;
  (t.once ??= {})["flurry-total"] = total;
  markOnce(t,targetPrefix + (prior || target));
  pool.left = total - targets.length;
  return true;
}

export function parryOptions(sheet:Sheet) {
  return sheet.items.filter(({item,base}) => item.equipped && base?.weapon?.range === "melee" &&
    !base.weapon.props.some(p=>p === "heavy" || p === "special"));
}

export function enableParry(x:Character, sheet:Sheet, uid:string) {
  const t=turnMut(x);
  if (!hasFeature(sheet,KENSEI) || !t.once?.["attack:unarmed"] || t.outsideTurn || t.once["agile-parry"] ||
    !parryOptions(sheet).some(w=>w.item.uid===uid)) return false;
  x.choices["kensei-melee"] = [uid];
  markOnce(t,"agile-parry");
  return true;
}
