import type { Catalog } from "../data/catalog";
import type { Equipment, MagicItem } from "./types";
import { ITEM_BASE_WEAPON } from "./itemEffects";

const fixed: Record<string, string> = {
  ...ITEM_BASE_WEAPON,
  "arrow-of-slaying": "arrow", "arrow-catching-shield": "shield", "animated-shield": "shield",
  "shield-of-missile-attraction": "shield", "spellguard-shield": "shield",
  "armor-of-invulnerability": "plate-armor", "armor-of-vulnerability": "plate-armor",
  "plate-armor-of-etherealness": "plate-armor", "dwarven-plate": "plate-armor", "demon-armor": "plate-armor",
  "elven-chain": "chain-shirt", "glamoured-studded-leather-armor": "studded-leather-armor",
};
const axes = ["battleaxe", "greataxe", "handaxe"];
const blades = ["longsword", "scimitar", "greatsword"];

export function magicBase(m: MagicItem) {
  return m.id.startsWith("dragon-scale-mail-") ? "scale-mail" : fixed[m.id];
}

export function magicOptions(cat: Catalog, m: MagicItem): Equipment[] | null {
  if (magicBase(m)) return null;
  if (m.cat === "armor") return cat.equipmentList.filter(e => e.armor && e.armor.cat !== "shield" &&
    (!["adamantine-armor", "mithral-armor"].includes(m.id) || (e.armor.cat !== "light" && e.id !== "hide-armor")));
  if (m.cat === "ammunition") return cat.equipmentList.filter(e => e.sub === "ammunition");
  if (m.cat !== "weapon") return null;
  const swords = [...blades, "shortsword", "rapier"];
  const allowed = m.id.startsWith("weapon-") || m.id === "vicious-weapon" ? null :
    m.id === "berserker-axe" ? axes : m.id === "giant-slayer" ? [...swords, ...axes] :
    m.id === "vorpal-sword" || m.id === "sword-of-sharpness" ? blades : swords;
  return cat.equipmentList.filter(e => e.weapon && (!allowed || allowed.includes(e.id)));
}

function normalize(s: string) { return s.trim().toLowerCase().replaceAll("ё", "е"); }
export function searchRank(row: { name: string; en: string }, query: string) {
  const q = normalize(query);
  if (!q) return 0;
  return Math.min(...[row.name, row.en].map(s => {
    const n = normalize(s);
    return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : Infinity;
  }));
}
