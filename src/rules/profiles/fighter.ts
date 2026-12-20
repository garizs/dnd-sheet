import type { Character } from "../character";
import type { AttackInfo, Sheet } from "../derive";
import { fighter, warrior } from "./warrior";
import { markOnce, turnMut } from "../turn";

export const SUPERIORITY = "superiority-dice";
export const PRECISION = "maneuver-precision-attack";
export const RIPOSTE = "maneuver-riposte";
export const SECOND_WIND = "second-wind";
export const MARK = "cavalier-unwavering-mark";
export const DEFENDER = "cavalier-vigilant-defender";
export const WARD = "cavalier-warding-maneuver";
export const ARCHERY = "arcane-archer-arcane-shot";
export const SPIRIT = "samurai-fighting-spirit";
export const GIANT = "rune-knight-giants-might";
export const PSI = "psi-warrior-psionic-dice";
export const STRIKE = "psi-warrior-psionic-power";
export const SHOT = "Магический выстрел";
export const WAR_MAGIC = "Боевая магия";
export const RETALIATE = "Особая атака по метке";
export const surge = (key: string) => key.startsWith("action-surge-");
export const maneuver = (key: string) => key.startsWith("maneuver-");
export const shot = (key: string) => key.startsWith("arcane-shot-");
export const runeOf = (c: Character, uid: string) => Object.keys(c.profiles?.warrior?.runes ?? {}).find(id => c.profiles?.warrior?.runes?.[id] === uid);
export const runeActive = (c: Character, key: string) => c.inventory.some(i => i.uid === c.profiles?.warrior?.runes?.[key] && i.qty > 0);
export const bow = (s: Sheet, a: AttackInfo) => s.items.some(i =>
  i.item.uid === a.uid && (i.base?.id === "longbow" || i.base?.id === "shortbow"));
export const die = (c: Character) => {
  const cl = fighter(c);
  if (cl?.subclassId !== "battle-master") return 6;
  return cl.level >= 18 ? 12 : cl.level >= 10 ? 10 : 8;
};
export const remaining = (c: Character, s: Sheet, id: string) => {
  const r = s.resources.find(k => k.id === id);
  return r ? Math.max(0, r.max - (c.used[id] ?? r.used)) : 0;
};
export function maneuverDC(c: Character, s: Sheet) {
  const stat = c.profiles?.warrior?.maneuverAbility ?? (s.mods.dex > s.mods.str ? "dex" : "str");
  return 8 + s.prof.value + s.mods[stat];
}

export function fighterBonus(c: Character) {
  const cl = fighter(c);
  if (c.turn?.outsideTurn || !cl) return;
  if (cl.subclassId === "eldritch-knight" && cl.level >= 7 && c.turn?.spells?.some(spell =>
    spell.economy === "action" && (spell.level === 0 || cl.level >= 18))) return WAR_MAGIC;
  if (cl.subclassId === "cavalier" && c.profiles?.warrior?.reprisal) return RETALIATE;
}

/** Each opposing creature has its own opportunity window. Retain the original
 * reaction expenditure across windows until the hero's next turn. */
export function ordinaryThisTurn(c: Character) {
  return !!c.turn?.reaction && (!c.turn.outsideTurn || c.turn.reaction !== c.profiles?.warrior?.ordinary);
}
export function otherCreature(c: Character) {
  if (!c.turn?.outsideTurn) return;
  const state = warrior(c);
  if (c.turn.reaction) state.ordinary = c.turn.reaction;
  delete state.special;
  state.otherTurn = Math.min(1000, (state.otherTurn || 0) + 1);
  delete c.turn.once;
  delete c.turn.spells;
}
export function fighterStart(c: Character) {
  const state = c.profiles?.warrior;
  if (!state) return;
  delete state.special;
  delete state.ordinary;
  delete state.otherTurn;
  if (state.marked) {
    state.markExpires = true;
    if (state.wounded) state.reprisal = state.marked;
    delete state.wounded;
  }
  if (state.giant) state.giant -= 1;
}
export function fighterEnd(c: Character) {
  const state = c.profiles?.warrior;
  if (state) {
    delete state.spirit;
    delete state.reprisal;
    delete state.precision;
    delete state.precisionUsed;
    delete state.psionic;
    if (state.markExpires) {
      delete state.marked;
      delete state.markExpires;
      delete state.wounded;
    }
    if (state.curseRenew) delete state.curseRenew;
    else delete state.curse;
  }
  if (fighter(c)?.subclassId === "cavalier") {
    const next = warrior(c);
    next.otherTurn = 1;
    if (c.turn?.reaction) next.ordinary = c.turn.reaction;
  }
}

export function useShot(c: Character) {
  markOnce(turnMut(c), ARCHERY);
  c.used[ARCHERY] = (c.used[ARCHERY] || 0) + 1;
}
