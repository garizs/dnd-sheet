import { concentrationOf } from "@garizs/dnd-core/active";
import { thingCounters } from "@garizs/dnd-core/skills/itemLabels";
import { unpackEffects } from "@garizs/dnd-core/travel";
import type { HeroNow } from "@garizs/dnd-vtt-client/protocol";
import type { Character } from "../rules/character";
import { applyPossessions } from "./possessions";
import { heroProfile } from "./profile";
import { projectResources } from "./resources";

/** The hero of a file the GM has saved: the copy the table keeps, with the numbers the table counts by itself. */
export function withLive(c: Character, now: HeroNow): Character {
  const wrong = new Error("Файл героя повреждён. Сохраните его заново.");
  const hero = structuredClone(c), { effects } = now;
  applyPossessions(hero, now);
  if (now.hitDiceUsed) hero.hitDiceUsed = { ...now.hitDiceUsed };
  const { slots, pact, resources } = heroProfile(hero), used = new Map(now.resources.filter(r => !thingCounters.has(r.id)).map(r => [r.id, r.used]));
  // До учёта инфузий стол присылал их заряды только вместе с самими вещами.
  const live = resources.filter(r => !r.copy || used.has(r.id));
  if (now.characterId !== c.id || used.size !== live.length || live.some(r => !used.has(r.id))) throw wrong;
  if (live.some(r => r.copy !== now.resources.find(s => s.id === r.id)?.copy)) throw wrong;
  // The effects in the file carry the number of the hero, the projection expects the one of a figure.
  const self = "figure:" + c.id, hold = effects && concentrationOf(effects, c.id);
  return projectResources(hero, {
    characterId: c.id, self, turn: null, concentration: now.concentration, exhaustion: now.exhaustion, raging: !!now.raging,
    ...(effects && {
      focus: hold?.rule?.startsWith("feature:") ? hold.rule : null,
      names: Object.fromEntries(effects.flatMap(e => e.from ? [[e.from, e.from]] : [])),
    }),
    companionHp: now.companionHp,
    deathSaves: now.hp.current ? undefined : now.deathSaves ?? { ok: 0, fail: 0 },
    resources: live.map(r => ({ ...r, ...now.resources.find(s => s.id === r.id), used: used.get(r.id)! })),
    pact: pact && { ...pact, used: now.pactUsed },
    token: {
      kind: "hero", id: self, health: now.hp, inspiration: now.inspiration,
      effects: effects && unpackEffects(effects, c.id, self, { round: 0, turn: "", n: 0 }),
      slots: { levels: slots.max.flatMap((max, i) => max ? [{ level: i + 1, max, current: max - now.slotsUsed[i] }] : []) },
      actions: { action: null, bonus: false, reaction: false, prone: now.conditions.includes("prone") },
      movement: { conditions: Object.fromEntries(now.conditions.filter(k => k !== "prone").map(k => [k, true])) },
    },
  });
}
