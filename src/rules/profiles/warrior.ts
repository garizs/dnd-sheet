import type { Character } from "../character";
import type { Turn } from "../turn";
import type { RollContext } from "../rollcontext";

/** Choices, triggers and named targets that do not belong to a pool. Timers,
 * charges, HP and turn expenditures stay in the sheet's common ledgers. */
export interface WarriorState {
  spiked?: string;
  frenzy?: boolean;
  furious?: boolean;
  damaged?: boolean;
  attacked?: boolean;
  first?: boolean;
  reckless?: boolean;
  ancestors?: string;
  tempest?: boolean;
  terrainLevel?: number;
  terrain?: "sea" | "desert" | "tundra";
  surge?: number;
  restoredOthers?: string[];
  restoredSelf?: boolean;
  restoreLimit?: number;
  surgeChoice?: number[];
  beast?: "claws" | "bite" | "tail";
  movement?: "swim" | "climb" | "jump";
  hunt?: string[];
  infected?: boolean;
  divine?: "radiant" | "necrotic";
  zeal?: boolean;
  abandonOffer?: boolean;
  abandon?: number;
  ended?: string;
  bonds?: string[];
  runes?: Record<string, string>;
  maneuverAbility?: "str" | "dex";
  precision?: boolean;
  precisionUsed?: boolean;
  marked?: string;
  wounded?: boolean;
  reprisal?: string;
  special?: boolean;
  ordinary?: string;
  otherTurn?: number;
  markExpires?: boolean;
  psionic?: string;
  spirit?: boolean;
  rapidTarget?: string;
  interrupted?: { turn: Turn; spirit?: boolean; rapidTarget?: string };
  giant?: number;
  fireRoll?: string;
  restrained?: boolean;
  curse?: string;
  curseRenew?: boolean;
  allies?: string;
}

export function warrior(c: Character): WarriorState {
  return (c.profiles ??= {}).warrior ??= {};
}
export const barbarian = (c: Character) => c.classes.find(cl => cl.classId === "barbarian");
export const fighter = (c: Character) => c.classes.find(cl => cl.classId === "fighter");
const text = (x: unknown): x is string => typeof x === "string" && !!x.trim() && x.length <= 512 && !Object.hasOwn(Object.prototype, x);
const flags = ["frenzy", "furious", "damaged", "attacked", "first", "reckless", "tempest", "zeal", "infected", "abandonOffer", "restoredSelf",
  "precision", "precisionUsed", "wounded", "special", "spirit", "restrained", "curseRenew", "markExpires"];
const labels = ["spiked", "ancestors", "ended", "marked", "reprisal", "ordinary", "psionic", "curse", "allies", "rapidTarget", "fireRoll"];

function interrupted(x: WarriorState["interrupted"]) {
  if (!x?.turn || typeof x.turn !== "object" || Array.isArray(x.turn) ||
    x.spirit !== undefined && typeof x.spirit !== "boolean" || x.rapidTarget !== undefined && !text(x.rapidTarget)) return false;
  return Object.entries(x.turn).every(([key, v]) => {
    if (v === undefined) return true;
    if (["action","bonus","reaction"].includes(key)) return v === null || text(v);
    if (key === "outsideTurn") return typeof v === "boolean";
    if (key === "attacks" || key === "extraActions") return Number.isSafeInteger(v) && v >= 0 && v <= 100;
    if (key === "pool") return v === null || !!v && text(v.label) && Number.isSafeInteger(v.left) && v.left >= 0;
    if (key === "once") return !!v && typeof v === "object" && !Array.isArray(v) &&
      Object.entries(v).every(([id, n]) => text(id) && Number.isSafeInteger(n));
    if (key === "spells") return Array.isArray(v) && v.every(s => s && text(s.economy) && Number.isSafeInteger(s.level));
    if (key === "revelation") return !!v && text(v.form) && Number.isSafeInteger(v.rounds);
    return false;
  });
}

export function validWarriorState(x: unknown): x is WarriorState {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  return Object.entries(x).every(([key, val]) => {
    if (val === undefined) return true;
    if (key === "interrupted") return interrupted(val);
    if (flags.includes(key)) return typeof val === "boolean";
    if (labels.includes(key)) return text(val);
    if (key === "restoredOthers") return Array.isArray(val) && val.every(s => typeof s === "string" && !!s.trim() && s.length <= 80);
    if (key === "restoreLimit") return Number.isInteger(val) && val > 0 && val <= 3;
    if (key === "surge") return Number.isInteger(val) && val >= 1 && val <= 8;
    if (key === "surgeChoice") return Array.isArray(val) && val.length > 0 && val.length <= 2 &&
      val.every(n => Number.isInteger(n) && n >= 1 && n <= 8);
    if (key === "hunt") return Array.isArray(val) && val.length <= 10 && val.every(text);
    if (key === "movement") return ["swim", "climb", "jump"].includes(val);
    if (key === "abandon" || key === "giant" || key === "otherTurn") return Number.isSafeInteger(val) && val >= 0 && val <= 1000;
    if (key === "beast") return ["claws", "bite", "tail"].includes(val);
    if (key === "divine") return ["radiant", "necrotic"].includes(val);
    if (key === "terrainLevel") return Number.isInteger(val) && val >= 3 && val <= 20;
    if (key === "terrain") return ["sea", "desert", "tundra"].includes(val);
    if (key === "maneuverAbility") return ["str", "dex"].includes(val);
    if (key === "bonds") return Array.isArray(val) && val.length <= 2 && val.every(text);
    if (key === "runes") return !!val && typeof val === "object" && !Array.isArray(val) &&
      Object.entries(val).length <= 6 && Object.entries(val).every(([id, uid]) => /^rune-(fire|stone|frost|cloud|hill|storm)$/.test(id) && text(uid));
    return false;
  });
}

export function warriorAdvantages({ character, kind, sheet, ability }: RollContext, initiative = false): string[] {
  const reasons: string[] = [];
  if (initiative && sheet.features.some(f => f.feature.id === "feral-instinct")) reasons.push("Дикий инстинкт");
  if (kind !== "attack" && ability === "str") {
    if (sheet.rageDamage) reasons.push("Ярость");
    if ((character as Character).profiles?.warrior?.giant) reasons.push("Мощь великана");
  }
  return reasons;
}
