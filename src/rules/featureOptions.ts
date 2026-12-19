import { catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character, ClassEntry } from "./character";
import type { Feature } from "./types";
import * as rules from "@garizs/dnd-core/featureOptions";
export * from "@garizs/dnd-core/featureOptions";

export const subclassSpells = (c: Character, e: ClassEntry, cat = catalogFor(c)) => rules.subclassSpells(c, e, cat);
export const featureCount = (f: Feature, level: number) => rules.featureCount(f, level, catalog);
export const grantedChoices = (f: Feature) => rules.grantedChoices(f, catalog);
export const pickedGrants = (c: Character, g: rules.GrantedChoice, cat = catalogFor(c)) => rules.pickedGrants(c, g, cat);
export const optionRestriction = (c: Character, f: Feature, opt: Feature, level: number) => rules.optionRestriction(c, f, opt, level, catalogFor(c));
