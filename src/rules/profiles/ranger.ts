import { multiattackVolley, multiattackWhirlwindAttack } from "@garizs/dnd-core/skills/heroes/ranger";
import { z } from "zod";
import type { Character } from "../character";
import type { Sheet } from "../derive";
import { getSpellEffect, heldSpells } from "../vitals";

const label = z.string().trim().min(1).max(90);
const state = z.object({
  target: label.optional(), wounded: z.boolean().optional(), favored: z.boolean().optional(),
  prey: label.optional(), planar: label.optional(),
  transfer: z.enum(["wait","ready"]).optional(), lastMark: label.optional(),
  first: z.boolean().optional(), veil: z.boolean().optional(), veilManual: z.boolean().optional(),
  fey: z.array(label).max(80).optional(), moved: label.optional(),
  struck:z.array(label).max(4).optional(),
  series:z.object({kind:z.enum([multiattackVolley.id, multiattackWhirlwindAttack.id]),
    weapon:z.string().min(1).max(180),targets:z.array(label).min(1).max(100)}).strict().optional(),
  beast: z.object({
    name: label, attackName: label, ac: z.number().int().min(1).max(30), max: z.number().int().min(1).max(150),
    bonus: z.number().int().min(-10).max(25), damage: z.string().max(48),
  }).strict().optional(),
  events: z.array(z.string().max(280)).max(40).optional(),
}).strict();
export type RangerState = z.infer<typeof state>;
export const isRangerState = (value: unknown): value is RangerState => state.safeParse(value).success;
export const rangerState = (c: Character): RangerState => (c.profiles ??= {}).ranger ??= {};
export const rangerLevel = (c: Character) => c.classes.find(k=>k.classId==="ranger")?.level ?? 0;
export const rangerSub = (c: Character) => c.classes.find(k=>k.classId==="ranger")?.subclassId;
export const rangerHas = (s: Sheet, key: string) => s.features.some(f=>f.feature.id===key);
export const markId = "hunters-mark";
export const marks = (c: Character) => getSpellEffect(c,markId)?.targetName;
export function removeVeil(c: Character) {
  const r = c.profiles?.ranger;
  if (!r?.veil) return;
  if (!r.veilManual && !c.vitals?.manual?.includes("invisible") && !heldSpells(c).some(e => e.condition === "invisible"))
    c.conditions = c.conditions.filter(k => k !== "invisible");
  delete r.veil;
  delete r.veilManual;
}
