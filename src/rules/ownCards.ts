import type { Answer, Question } from "@garizs/dnd-core/engine/world";
import { sheetBook } from "./sheetBook";
import { outside, type OutsideCard } from "@garizs/dnd-core/engine/heroOutside";
import type { HeroNumbers } from "@garizs/dnd-core/engine/hero";
import type { Character } from "./character";
import { derive, type Sheet } from "./derive";
import { previous } from "./heroEffects";
import { listedSpells } from "./listedSpells";
import { endSpellEffect, markFeatureConcentration, markSpellEffect } from "./vitals";

export const isOutside = (kind: "skill" | "spell", key: string) =>
  sheetBook().action(kind + ":" + key)?.kind === kind && sheetBook().of(kind, kind + ":" + key)?.use === "card";

/** Личный лист отдаёт только числа, опись и уже подготовленные заклинания.
 * За столом тот же набор собирает сервер по текущему снимку кампании. */
function local(c: Character, s: Sheet) {
  const p: HeroNumbers = {
    characterId: c.id, name: c.name, level: s.level, hp: { ...c.hp, max: s.hpMax.value }, ac: s.ac.value,
    initiative: s.initiative.value, speed: s.speed.value, checks: {}, skills: {}, saves: {}, abilities: [], attacks: [],
    inventory: c.inventory, resources: s.resources, slots: { max: s.slots, used: c.slotsUsed },
    pact: s.pact && { max: s.pact.count, used: c.pactUsed, level: s.pact.level },
    concentration: null,
    spells: listedSpells(c, s).filter(l => l.prepared && !l.ritualOnly && !l.resourceId)
      .map(l => ({ id: l.spell.id, classId: l.classId, level: l.spell.level,
        ability: s.casting.find(k => k.classId === l.classId)?.ability })),
  };
  return outside(sheetBook(), p, c, previous(c,s));
}
export const ownCards = (c: Character, s: Sheet) => local(c, s).cards;

/** Перечитать свежую версию перед записью. Изменение цены или порядка
 * карточек не должно оплатить другую команду по старому номеру. */
export function useOwnCard(c: Character, card: OutsideCard, answers: Record<string,Answer> = {}): string | Question | undefined {
  const offer = local(c, derive(c));
  const fresh = offer.cards.find(k => k.id === card.id);
  if (!fresh || JSON.stringify(card) !== JSON.stringify(fresh)) return "Карточка изменилась";
  const result = offer.use(card.id, answers);
  if (result.question) return result.question;
  if (!result.after) return result.reason;
  const { after, feature } = result;
  c.personal = { ...c.personal, state: result.state };
  after.slots.used.forEach((n, i) => { c.slotsUsed[i] = n; });
  if (after.pact) c.pactUsed = after.pact.used;
  for (const supply of after.resources) if (supply.used !== (c.used[supply.id] ?? 0)) c.used[supply.id] = supply.used;
  const kept = new Map(after.inventory?.map(i => [i.uid, i.qty]));
  c.inventory = c.inventory.filter(i => {
    i.qty = kept.get(i.uid) ?? 0;
    return i.qty > 0;
  });
  if (feature) markFeatureConcentration(c, feature.id, feature.name, (feature.rounds ?? 0) * 6);
  if (after.concentration) {
    if (c.concentration) endSpellEffect(c, c.concentration);
    c.concentration = after.concentration.id;
    c.concentrationSlot = after.concentration.slot;
    markSpellEffect(c, c.concentration, c.concentrationSlot);
  }
}
