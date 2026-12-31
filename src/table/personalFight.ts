import { personal, type Personal } from "@garizs/dnd-core/engine/heroFight";
import { saveCreatedSlots } from "@garizs/dnd-core/engine/heroSlots";
import { heroHitDice } from "@garizs/dnd-core/engine/heroDice";
import { sheetBook } from "../rules/sheetBook";
import type { Answer, Answers, Command } from "@garizs/dnd-core/engine/world";
import { heroEffects, previous } from "../rules/heroEffects";
import { heroProfile } from "./profile";
import { applyPossessions } from "./possessions";
import { nameProblem, tableName, type Character } from "../rules/character";
import { arrows, shotArrows } from "../rules/itemGear";
import { derive, type Sheet } from "../rules/derive";
import { endSpellEffect, markFeatureConcentration, markSpellEffect } from "../rules/vitals";

export function ownFight(c: Character, sheet: Sheet) {
  // The limit of the name belongs to the table. The own fight at home takes any hero, its cards show the beginning.
  const named = nameProblem(c.name) ? { ...c, name: c.name.replace(/[\p{Cc}\u2028\u2029]/gu, " ").trim().slice(0, tableName) } : c;
  const p = heroProfile(named, sheet, true);
  const old = previous(c,sheet);
  const forms = p.effects?.filter(e=>e.form) ?? [];
  return personal(sheetBook(), p, c, !forms.length || old.state ? old : { ...old, effects:[...old.effects ?? [], ...forms] }, c.personal?.feet);
}

export function decide(c: Character, cmd: Command, answers: Answers = {}): string | undefined {
  const game = ownFight(c, derive(c)), carried = arrows(c);
  const result = game.play(cmd, answers);
  if (result.kind === "invalid") return result.reason;
  const old = c.personal;
  if (result.kind === "ask") {
    c.personal = { ...old, pending: { command: cmd, answers } };
    return;
  }
  const { after, current, carry } = result;
  if (cmd.type === "stop") {
    delete c.fight;
    delete c.turn;
    c.personal = { ...carry, feet: old?.feet };
  } else {
    if (cmd.type === "start") c.fight = true;
    c.personal = { ...carry, feet: old?.feet };
  }
  c.hp.current = current.hp;
  c.hp.temp = current.temp;
  c.deathSaves = { ok: current.success, fail: current.failed, ...(current.stable && { stable: true }) };
  c.exhaustion = current.exhaustion ?? 0;
  c.conditions = [...new Set(heroEffects(c).flatMap(effect => effect.conditions))];
  c.hitDiceUsed = heroHitDice(current);
  saveCreatedSlots(c, current);
  c.slotsUsed = after.slots.used;
  c.pactUsed = after.pact?.used ?? 0;
  for (const r of after.resources) if (r.used !== (c.used[r.id] ?? 0)) c.used[r.id] = r.used;
  applyPossessions(c, after);
  // PHB 146. Половину выпущенных стрел потом можно подобрать.
  const shot = carried - arrows(c);
  if (shot > 0 && (cmd.type === "attack" || cmd.type === "use")) c.used[shotArrows] = (c.used[shotArrows] ?? 0) + shot;
  const hold = current.focus && carry.state?.active.find(a => a.focus === current.focus && a.source === current.id);
  if (c.concentration && (hold || old?.state?.actors[current.id]?.focus) && c.concentration !== after.concentration?.id) {
    endSpellEffect(c, c.concentration);
    c.concentration = null;
    delete c.concentrationSlot;
  }
  if (after.concentration && c.concentration !== after.concentration.id) {
    c.concentration = after.concentration.id;
    c.concentrationSlot = after.concentration.slot;
    markSpellEffect(c, c.concentration, c.concentrationSlot);
  } else if (hold && hold.origin.startsWith("skill:")) {
    const entry = game.world.book.action(hold.origin);
    if (entry) markFeatureConcentration(c, entry.id, entry.name, (hold.expiry[0]?.rounds ?? 0) * 6);
  }
}

export function answer(c: Character, key: string, value: Answer): string | undefined {
  const pending = c.personal?.pending;
  if (!pending) return "Действие завершено";
  return decide(c, pending.command, { ...pending.answers, [key]: value });
}

export type PrivateTurn = Personal & { feet?: number };
