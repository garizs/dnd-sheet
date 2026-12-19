import { nextAttack } from "@garizs/dnd-core/actions";
// The current turn: what the action, bonus action and reaction went to, how many attacks of the
// Attack action are made, bonus attacks granted by abilities (Flurry of Blows: 2) and "once per turn"
// uses (Sneak Attack). A spent slot blocks abilities and spells of that economy (economyBlocked);
// tapping the slot in the turn strip frees it when the player made a mistake.

import type { Character } from "./character";
import type { Economy } from "./acts";

export interface Turn {
  /** One minute, including the turn in which the transformation started. */
  revelation?: { form: string; rounds: number };
  action?: string | null;
  bonus?: string | null;
  reaction?: string | null;
  /** attacks made with the Attack action */
  attacks?: number;
  /** extra actions this turn (Action Surge) */
  extraActions?: number;
  /** attacks granted by a used ability, rolled from the attack list: { label: "Шквал ударов", left: 2 } */
  pool?: { label: string; left: number; kind?: "unarmed" } | null;
  /** Spellcasting restrictions are tracked separately for each creature's turn. */
  spells?: { economy: Economy; level: number }[];
  outsideTurn?: boolean;
  /** uses this turn by ability key — all cards of one ability share it (Sneak Attack, Gathered Swarm: once per turn) */
  once?: Record<string, number>;
}

export const ATTACK_ACTION = "Атака";

export const turnOf = (c: Character): Turn => c.turn ?? {};

/** mutable access inside store.update */
export const turnMut = (x: Character): Turn => (x.turn ??= {});

export function newTurn(x: Character) {
  const active = x.turn?.revelation;
  x.turn = active && active.rounds > 1 ? { revelation: { ...active, rounds: active.rounds - 1 } } : {};
}

/**
 * Spend an economy slot on something. Returns a hint when the slot was already taken (the spend
 * still happens: the player knows better — a readied action, a house rule, a mistake to undo).
 */
export function spendEconomy(t: Turn, economy: Economy, label: string): string | null {
  if (economy === "action") {
    if (!t.action) {
      t.action = label;
      return null;
    }
    if ((t.extraActions ?? 0) > 0) {
      t.extraActions! -= 1;
      t.action = `${t.action}, ${label}`;
      return null;
    }
    const was = t.action;
    t.action = `${t.action}, ${label}`;
    return `действие уже ушло на «${was}»`;
  }
  if (economy === "bonus") {
    const was = t.bonus;
    t.bonus = was ? `${was}, ${label}` : label;
    return was ? `бонусное действие уже ушло на «${was}»` : null;
  }
  if (economy === "reaction") {
    const was = t.reaction;
    t.reaction = was ? `${was}, ${label}` : label;
    return was ? `реакция уже ушла на «${was}» (она вернётся в начале вашего хода)` : null;
  }
  return null;
}

/**
 * The slot is already spent this turn: an action (unless Action Surge gave one more), the bonus
 * action, the reaction. Free it by tapping the slot in the turn strip or with «Новый ход».
 */
export function economyBlocked(t: Turn, economy: Economy): string | null {
  if (t.outsideTurn && (economy === "action" || economy === "bonus")) return "это доступно только в ваш ход";
  if (economy === "action" && t.action && !((t.extraActions ?? 0) > 0)) return `действие уже потрачено: ${spentLabel(t.action)}`;
  if (economy === "bonus" && t.bonus) return `бонусное уже потрачено: ${spentLabel(t.bonus)}`;
  if (economy === "reaction" && t.reaction) return `реакция уже потрачена: ${spentLabel(t.reaction)}`;
  return null;
}

/** "Атака, Атака, Рывок" → "Атака ×2, Рывок" (what a slot went to, repeats counted) */
export function spentLabel(s: string): string {
  const n = new Map<string, number>();
  for (const x of s.split(", ")) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].map(([x, k]) => (k > 1 ? `${x} ×${k}` : x)).join(", ");
}

/**
 * One attack roll from the attack list. Takes, in order: an attack of the Attack action already
 * started, a granted bonus attack (Flurry of Blows), or starts the Attack action.
 */
export function attackStep(t: Turn, perAction: number, kind: "unarmed" | "weapon" = "unarmed"): { from: "action" | "pool" | "none"; n: number; of: number; hint: string | null } {
  if (t.outsideTurn) return { from: "none", n: 0, of: perAction, hint: "чужой ход — атака не тратит действие вашего хода" };
  const inAttack = t.action === ATTACK_ACTION || t.action?.endsWith(`, ${ATTACK_ACTION}`);
  const step = nextAttack({ attacking: !!inAttack, attacks: t.attacks, pool: t.pool }, perAction, kind);
  if (step.from === "continue") {
    t.attacks = step.attacks;
    return { from: "action", n: t.attacks, of: perAction, hint: null };
  }
  if (step.from === "pool" && t.pool) {
    t.pool.left = step.left;
    const label = t.pool.label;
    if (t.pool.left === 0) t.pool = null;
    return { from: "pool", n: 0, of: 0, hint: label };
  }
  if (!t.action || (t.extraActions ?? 0) > 0) {
    // a fresh action (or the one Action Surge gave): a new Attack action
    if (t.action) {
      t.extraActions! -= 1;
      t.action = `${t.action}, ${ATTACK_ACTION}`;
    } else t.action = ATTACK_ACTION;
    t.attacks = 1;
    return { from: "action", n: 1, of: perAction, hint: null };
  }
  // the action is spent and no granted attacks are left: the roll is outside the turn
  // (an opportunity attack, a readied attack) and changes nothing in it
  return {
    from: "none",
    n: 0,
    of: perAction,
    hint: inAttack ? `все атаки действия Атака (${perAction}) уже сделаны` : `действие уже потрачено: ${t.action}`,
  };
}

/** Action Surge and the like: one more action this turn */
export function addAction(t: Turn) {
  t.extraActions = (t.extraActions ?? 0) + 1;
}

export function usedThisTurn(t: Turn, id: string) {
  return t.once?.[id] ?? 0;
}

export function markOnce(t: Turn, id: string) {
  t.once = { ...(t.once ?? {}), [id]: (t.once?.[id] ?? 0) + 1 };
}
