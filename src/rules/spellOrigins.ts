import { catalogFor } from "../data/personal";
import type { Character, ClassEntry } from "./character";
import * as rules from "@garizs/dnd-core/spellOrigins";

export const classSpellsWithOrigin = (c: Character, entry: ClassEntry) => rules.classSpellsWithOrigin(c, entry, catalogFor(c));
export const originExchange = (c: Character, before: Character) => rules.originExchange(c, before, catalogFor(c));
export const exchangeOriginSpell = (c: Character, before: Character, key: string, id?: string) =>
  rules.exchangeOriginSpell(c, before, key, id, catalogFor(c));
