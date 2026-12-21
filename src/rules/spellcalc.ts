import { add, dice, formatDice } from "./dice";
import * as rules from "@garizs/dnd-core/spellcalc";
export * from "@garizs/dnd-core/spellcalc";

// Source excerpts belong to the reader. The rules package supplies only mechanics.
const citations: Record<string, string> = {
  "eldritch-blast": "On a hit, the target takes 1d10 force damage. The spell creates more than one beam when you reach higher levels: two beams at 5th level, three beams at 11th level, and four beams at 17th level.",
  "scorching-ray": "You create three rays of fire... On a hit, the target takes 2d6 fire damage. ...you create one additional ray for each slot level above 2nd.",
  "magic-missile": "A dart deals 1d4 + 1 force damage to its target. ...the spell creates one more dart for each slot level above 1st.",
  "flame-strike": "A creature takes 4d6 fire damage and 4d6 radiant damage on a failed save... the fire damage or the radiant damage (your choice) increases by 1d6 for each slot level above 5th.",
  sleep: "Roll 5d8; the total is how many hit points of creatures this spell can affect. ...roll an additional 2d8 for each slot level above 1st.",
  "prismatic-spray": "For each target, roll a d8 to determine which color ray affects it. ...The target takes 10d6 fire/acid/lightning/poison/cold damage on a failed save, or half as much damage on a successful one.",
  "spirit-guardians": "On a failed save, the creature takes 3d8 radiant damage (if you are good or neutral) or 3d8 necrotic damage (if you are evil). ...the damage increases by 1d8 for each slot level above 3rd.",
  "hunters-mark": "Until the spell ends, you deal an extra 1d6 damage to the target whenever you hit it with a weapon attack.",
  weird: "At the end of each of the frightened creature's turns, it must succeed on a Wisdom saving throw or take 4d10 psychic damage.",
  "spike-growth": "When a creature moves into or within the area, it takes 2d4 piercing damage for every 5 feet it travels.",
  "false-life": "You gain 1d4 + 4 temporary hit points... you gain 5 additional temporary hit points for each slot level above 1st.",
  aid: "Each target's hit point maximum and current hit points increase by 5 for the duration. ...a target's hit points increase by an additional 5 for each slot level above 2nd.",
  "heroes-feast": "Its hit point maximum also increases by 2d10, and it gains the same number of hit points.",
  "enhance-ability": "Bear's Endurance. The target has advantage on constitution checks. It also gains 2d6 temporary hit points.",
};
export const SPELL_OVERRIDES = Object.fromEntries(Object.entries(rules.SPELL_OVERRIDES)
  .map(([id, rule]) => [id, { ...rule, cite: citations[id] }] as const));
export type SpellResult = rules.SpellResult & { cite: string | null; throwFlame?: boolean };
export function computeSpell(...args: Parameters<typeof rules.computeSpell>): SpellResult {
  const result = rules.computeSpell(...args);
  const { spell, slot, effects } = result;
  // These two attacks choose damage type during play, so the catalogue has no fixed type.
  if (!effects.length && (spell.id === "chromatic-orb" || spell.id === "chaos-bolt")) {
    const orb = spell.id === "chromatic-orb";
    const expr = orb ? dice(slot + 2, 8) : add(dice(2, 8), dice(slot, 6));
    effects.push({ kind: "damage", type: null, expr, count: 1, parts: [formatDice(expr)],
      note: orb ? "Перед атакой выберите тип урона" : "После попадания выберите одну из граней к8" });
  }
  return { ...result, cite: citations[spell.id] ?? null };
}
