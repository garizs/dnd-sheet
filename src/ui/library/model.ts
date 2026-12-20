import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";

/** Values are calculated by the rules or a profile. Rendering never pays a
 * cost, chooses the most convenient source or resolves a conditional rider. */
export type MechanicKind = "weapon" | "spell" | "ability" | "item" | "effect" | "resource"
  | "choice" | "feature" | "action" | "stat" | "class" | "companion" | "roll"
  | "character" | "settings" | "reference";
export type CardMode = "read" | "apply" | "choose" | "result" | "edit" | "blocked";
export type Economy = "action" | "reaction" | "bonus";
export type EffectPart = {
  formula: string;
  type?: string | null;
  kind?: "damage" | "heal" | "temp" | "other";
  /** Repeated targets or rays. Never multiply a roll by inferring a number from its title. */
  times?: number;
  label?: string;
  note?: string;
  conditional?: boolean;
  /** An additional die or modifier attached to another action. */
  additive?: boolean;
  total?: number;
  dice?: readonly number[];
};
export type EffectMode = "row" | "card" | "result" | "history";
export type TextRanges = readonly (readonly [number,number])[];
type Attack = { kind:"attack"; bonus:number };
type Die = { kind:"die"; die:number; text?:string };
export type Price = string | number | Attack | Die
  | { kind:"resource"; id:string; n?:number; c?:Character; sheet?:Sheet }
  | { kind:"slot"; level:number; source?:"pact"|"ordinary"; created?:boolean; minimum?:boolean; compact?:boolean;
      payment?: import("../Cost").PriceSlot }
  | { kind:"free"|"unlimited"|"next"|"selected"|"choose"; text?:string }
  | { kind:"stock"; left:number; max?:number; id?:string; c?:Character; sheet?:Sheet; die?:number|string; unlimited?:boolean; delta?:number }
  | { kind:Economy|"time"|"money"|"quantity"|"label"; text:string }
  | { kind:"all"; prices:readonly Price[] };
export type Fact = string | number | Attack | Die
  | { kind:"save"; ability:string; dc:number; full?:boolean; brief?:boolean }
  | { kind:"condition"; id:string; text:string }
  | { kind:"match"; text:string; matches:TextRanges }
  | { kind:"rarity"; rarity:string; text:string }
  | { kind:"range"|"duration"|"concentration"|"target"|"area"|"source"|"note"|"reason"|"positive"|"time"|"armor"|"speed"|"uses"|"check"|"warning"|"proficiency"|"grip"|"weight"; text:string }
  | { kind:"damageType"; type:string; text?:string }
  | { kind:"effects"; parts:readonly EffectPart[] }
  | { kind:"price"; price:Price };
export type FactList = Fact | readonly (Fact | undefined | null | false)[] | null | undefined | false;

export function visibleFacts(items: FactList): Fact[] {
  const values: readonly (Fact | undefined | null | false)[] = Array.isArray(items) ? items : [items as Fact | undefined | null | false];
  return values.filter((v): v is Fact => v !== undefined && v !== null && v !== false && v !== "");
}
