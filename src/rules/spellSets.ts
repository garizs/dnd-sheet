import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import * as rules from "@garizs/dnd-core/spellSets";
export { editSet, freeName, isSpellSets, type SetFit, type SpellSet } from "@garizs/dnd-core/spellSets";

export const applySet = (c: Character, caster: Parameters<typeof rules.applySet>[1], set: Pick<rules.SpellSet, "spells">) =>
  rules.applySet(c, caster, set, catalogFor(c));
export const matchesSet = (c: Character, caster: Parameters<typeof rules.applySet>[1], set: Pick<rules.SpellSet, "spells">) =>
  rules.matchesSet(c, caster, set, catalogFor(c));
export const preparedNow = (c: Character, caster: Parameters<typeof rules.applySet>[1]) => rules.preparedNow(c, caster, catalogFor(c));
