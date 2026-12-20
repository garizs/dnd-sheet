import index from "./art-index.json";
import preview from "./art-bases.json";

const files: Readonly<Record<string, string | null>> = index;
const bases: Readonly<Record<string, string>> = preview;

/** Only basis-dependent illustrations change with a different equipment type. */
export function itemArtKey(baseId?: string | null, magicId?: string | null): string {
  if (!magicId) return baseId ? "item:" + baseId : "";
  if (baseId && Object.hasOwn(bases, magicId) && bases[magicId] !== baseId) return "item:" + baseId;
  return "item:" + magicId;
}

function lookup(key: string): string | undefined {
  return Object.hasOwn(files, key) ? files[key] ?? undefined : undefined;
}

/**
 * An action's key identifies its owner. Its id also contains the original #index
 * (including #0 for singles). Resolve a documented variant before any alias.
 * Missing mappings must stay missing, including pending inventory illustrations.
 */
export function fileForArt(key: string): string | undefined {
  const file = lookup(key);
  if (file !== undefined) return file;
  if (/^feature:[\w:-]+#0$/.test(key)) return lookup(key.slice(0, -2));
  if (key.startsWith("resource:signature-spell:")) {
    return lookup("spell:" + key.slice("resource:signature-spell:".length));
  }
  return undefined;
}

/** Damage signs retain their specific type. Only the three physical dice share a material. */
export function dieArt(sides: number, type?: string | null): string {
  if (sides === 20) return "die:D20";
  if (![4, 6, 8, 10, 12].includes(sides)) return "";
  const material = !type || ["piercing", "slashing", "bludgeoning"].includes(type) ? "physical" : type;
  const key = "die:D" + sides + "_" + material[0].toUpperCase() + material.slice(1);
  return lookup(key) ? key : "";
}
