import { z } from "zod";
/** Только для чтения оплаченного удара из прежнего сохранения. */
type Payment = { from: "action" | "pool" | "reaction" | "offhand" | "bonus" | "claws" | "vigilance" | "rapid"; pool?: string; n: number; of: number; label: string };
import type { DiceExpr, RollMode } from "./dice";
import { savedRoll, type SavedSpellRoll } from "./pendingSpell";

/** A paid, outstanding roll. No callbacks, catalog records or serialized JSX.
 * Damage is frozen before requesting physical dice, so a cancelled input can
 * resume without reapplying an on-hit cost or deriving new damage dice. */
export interface PaidDamage {
  name: string;
  expr: DiceExpr;
  type?: string;
  extra: { label: string; expr: DiceExpr; type?: string }[];
  crit: boolean;
  criticalExtra?: DiceExpr;
  parts: string[];
  note: string;
}

/** The inputs are drafts. A partial physical die may be invalid until edited.
 * Recheck the faces and class permissions on a confirmed hit, not on load. */
const attackInputs = z.object({
  sneakTarget: z.string().max(48).optional(),
  palmTarget: z.string().max(48).optional(),
  ancestor: z.string().max(80).optional(),
  mark: z.string().max(80).optional(),
  curse: z.string().max(80).optional(),
  huge: z.boolean().optional(),
  foe: z.string().max(90).optional(),
  replaceConcentration: z.string().max(4096).optional(),
  firstFey: z.boolean().optional(),
  swarmSave: z.enum(["", "failed", "passed"]).optional(),
  flourish: z.object({
    type: z.number().int().min(0).max(2),
    master: z.boolean(),
    other: z.string().max(100),
    manual: z.string().max(5),
    follow: z.boolean(),
  }).strict().optional(),
  valor: z.string().max(5).optional(),
}).strict();

export type AttackInputs = z.infer<typeof attackInputs>;

export interface PendingAttack {
  uid: string;
  thrown?: boolean;
  long?: boolean;
  mode: RollMode;
  payment: Payment;
  last: SavedSpellRoll & { applied?: string[] };
  /** Keep the bonus of the arrow used, even if it was the last of its kind. */
  arrow?: { bonus: number; name: string };
  smite?: { source: "spell" | "pact"; level: number; undead: boolean; created?: boolean };
  inputs?: AttackInputs;
  damage?: PaidDamage;
}

const bounded = (v: unknown) => typeof v === "string" && v.length <= 4096;
const count = (v: number, max: number) => Number.isInteger(v) && v >= 0 && v <= max;
const formula = (d: DiceExpr) => !!d && Number.isFinite(d.flat) && Array.isArray(d.dice) &&
  d.dice.length <= 64 && d.dice.every(t => t && count(Math.abs(t.n), 100) && count(t.d, 1000) && t.d > 0);
const validDamage = (d: PaidDamage) => !!d && bounded(d.name) && formula(d.expr) &&
  typeof d.crit === "boolean" && (d.type === undefined || bounded(d.type)) &&
  (d.criticalExtra === undefined || formula(d.criticalExtra)) && bounded(d.note) &&
  Array.isArray(d.parts) && d.parts.length < 100 && d.parts.every(bounded) &&
  Array.isArray(d.extra) && d.extra.length < 100 &&
  d.extra.every(g => g && bounded(g.label) && (g.type === undefined || bounded(g.type)) && formula(g.expr));

export function validPendingAttack(v: unknown): v is PendingAttack {
  if (!v || typeof v !== "object") return false;
  const { uid, last, payment, mode, smite, damage, thrown, long, arrow, inputs } = v as PendingAttack;
  return bounded(uid) && !!last && savedRoll(last) && ["normal", "advantage", "disadvantage"].includes(mode) &&
    (last.applied === undefined || Array.isArray(last.applied) && last.applied.length < 100 && last.applied.every(bounded)) &&
    (arrow === undefined || !!arrow && count(arrow.bonus, 3) && bounded(arrow.name)) &&
    [thrown, long].every(x => x === undefined || typeof x === "boolean") &&
    !!payment && ["action", "pool", "reaction", "offhand", "bonus", "claws", "vigilance", "rapid"].includes(payment.from) && bounded(payment.label) && (payment.pool === undefined || bounded(payment.pool)) &&
    count(payment.of, 100) && count(payment.n, payment.of) && payment.n > 0 &&
    (inputs === undefined || attackInputs.safeParse(inputs).success) &&
    (smite === undefined || !!smite && ["spell", "pact"].includes(smite.source) && smite.level > 0 &&
      count(smite.level, smite.source === "pact" || smite.created ? 5 : 9) && typeof smite.undead === "boolean" &&
      (smite.created === undefined || typeof smite.created === "boolean" && (!smite.created || smite.source === "spell"))) &&
    (damage === undefined || validDamage(damage));
}
