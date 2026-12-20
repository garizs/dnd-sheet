import type { Equipment, MagicItem } from "./types";
import type { InvItem } from "./character";

type Use = "wear" | "hold" | "carry" | "orbit";
export type EquipmentAction = {
  kind: Use | "stow" | "none";
  command: string | null;
  checkbox: string | null;
  condition: string | null;
  manualAction?: boolean;
  pickupOnly?: boolean;
};
export type EquipmentContext = {
  base?: Equipment | null;
  magic?: MagicItem | null;
  equipped?: boolean;
  attuned?: boolean;
  ground?: boolean;
  infused?: boolean;
  stats?: InvItem["stats"];
};

// These entries have a distinct ongoing state in the catalogue rule.
// An attunement requirement alone says nothing about how the item is used.
const worn = new Set([
  "amulet-of-health", "amulet-of-proof-against-detection-and-location", "amulet-of-the-planes",
  "belt-of-dwarvenkind", "belt-of-giant-strength", "belt-of-giant-strength-hill", "belt-of-giant-strength-stone",
  "belt-of-giant-strength-frost", "belt-of-giant-strength-fire", "belt-of-giant-strength-cloud", "belt-of-giant-strength-storm",
  "boots-of-elvenkind", "boots-of-levitation", "boots-of-speed", "boots-of-striding-and-springing",
  "boots-of-the-winterlands", "bracers-of-archery", "bracers-of-defense", "brooch-of-shielding",
  "cape-of-the-mountebank", "circlet-of-blasting", "cloak-of-arachnida", "cloak-of-displacement",
  "cloak-of-elvenkind", "cloak-of-protection", "cloak-of-the-bat", "cloak-of-the-manta-ray",
  "efficient-quiver", "eyes-of-charming", "eyes-of-minute-seeing", "eyes-of-the-eagle",
  "gauntlets-of-ogre-power", "gloves-of-missile-snaring", "gloves-of-swimming-and-climbing",
  "goggles-of-night", "handy-haversack", "hat-of-disguise", "headband-of-intellect",
  "helm-of-brilliance", "helm-of-comprehending-languages", "helm-of-telepathy", "helm-of-teleportation",
  "mantle-of-spell-resistance", "medallion-of-thoughts", "necklace-of-adaptation", "necklace-of-fireballs",
  "necklace-of-prayer-beads", "periapt-of-health", "periapt-of-proof-against-poison", "periapt-of-wound-closure",
  "robe-of-eyes", "robe-of-scintillating-colors", "robe-of-stars", "robe-of-the-archmagi", "robe-of-useful-items",
  "slippers-of-spider-climbing", "talisman-of-pure-good", "talisman-of-ultimate-evil", "winged-boots", "wings-of-flying",
]);
const orbit = new Set([
  "ioun-stone", "ioun-stone-of-absorption", "ioun-stone-of-agility", "ioun-stone-of-awareness",
  "ioun-stone-of-fortitude", "ioun-stone-of-greater-absorption", "ioun-stone-of-insight", "ioun-stone-of-intellect",
  "ioun-stone-of-leadership", "ioun-stone-of-mastery", "ioun-stone-of-protection", "ioun-stone-of-regeneration",
  "ioun-stone-of-reserve", "ioun-stone-of-strength", "ioun-stone-of-sustenance",
]);
const held = new Set(["decanter-of-endless-water", "gem-of-brightness", "rope-of-entanglement", "talisman-of-the-sphere", "wind-fan"]);
const carried = new Set(["pearl-of-power", "scarab-of-protection", "stone-of-good-luck-luckstone"]);
const wornGear = new Set(["amulet", "clothes-common", "clothes-costume", "clothes-fine", "clothes-travelers", "robes", "signet-ring", "vestments"]);

function useOf({ base, magic, infused, stats }: EquipmentContext): Use | undefined {
  if (base?.sub === "ammunition") return;
  switch (magic?.cat) {
    case "ammunition": case "potion": case "scroll": return;
    case "rod": case "staff": case "wand": case "weapon": return "hold";
    case "armor": case "ring": return "wear";
  }
  if (base?.weapon || base?.sub === "arcane-foci" || base?.sub === "druidic-foci") return "hold";
  if (base?.armor || base && wornGear.has(base.id)) return "wear";
  if (magic) {
    if (worn.has(magic.id)) return "wear";
    if (held.has(magic.id)) return "hold";
    if (orbit.has(magic.id)) return "orbit";
    if (carried.has(magic.id)) return "carry";
  }
  if (infused) return base?.cat === "tools" ? "hold" : "wear";
  if (stats?.acBonus || Object.values(stats?.abilityBonuses ?? {}).some(n => n > 0) ||
      stats?.effect?.trim() || stats?.effectDice?.trim()) return magic ? "carry" : "wear";
}

/** Saved items and live editor drafts use the same conditions for the check mark. */
export function itemEquipment(item: Pick<InvItem, "equipped" | "attuned" | "stats">, base: Equipment | null,
  magic: MagicItem | null, infused: boolean, ground?: boolean) {
  const { equipped, attuned, stats } = item;
  return equipmentAction({ base, magic, infused, stats, ground, equipped, attuned });
}

const common = "Надето или в руках";
const words = {
  wear: { use: "Надеть", stop: "Снять", pick: "Подобрать и надеть", checkbox: common, need: "надеть" },
  hold: { use: "Взять в руку", stop: "Убрать", pick: "Подобрать и взять в руку", checkbox: common, need: "взять в руку" },
  carry: { use: "Носить при себе", stop: "Убрать", pick: "Подобрать и носить при себе", checkbox: "При себе", need: "носить при себе" },
  orbit: { use: "Выпустить на орбиту", stop: "Убрать", pick: "Подобрать и выпустить на орбиту", checkbox: "На орбите", need: "выпустить на орбиту" },
} satisfies Record<Use, {use:string; stop:string; pick:string; checkbox:string; need:string}>;

export function equipmentAction(context: EquipmentContext): EquipmentAction {
  const { magic, equipped, ground, attuned } = context;
  const kind = useOf(context);
  const bond = !!magic?.attune && !attuned;
  const condition = bond ? "Нужна настройка." : null;
  // Picking up a dropped item never needs to create a fictitious equipped
  // state. Older saves may have both flags, in which case leave the old
  // mark in place until its owner removes it separately.
  if (ground && (!kind || equipped || kind === "orbit" && bond))
    return {kind:kind ?? "none",command:"Подобрать",checkbox:null,condition,pickupOnly:true};
  if (!kind) {
    // A previous save may still mark e.g. a scroll as equipped. Only offer
    // to put it away. Never rewrite the inventory just by looking at it.
    if (equipped) return {kind:"stow",command:"Убрать",checkbox:common,condition};
    return {kind:"none",command:null,checkbox:null,condition};
  }
  if (kind === "orbit" && bond && !equipped)
    return {kind, command:null, checkbox:null, condition:"Сначала настройтесь на камень."};
  const text = words[kind];
  return {
    kind,
    command: equipped ? text.stop : ground ? text.pick : text.use,
    checkbox: ground && !equipped ? text.pick : text.checkbox,
    manualAction: kind === "orbit" && !bond,
    condition: magic?.attune && !equipped ? `Нужно ${text.need}${bond ? " и настроить" : ""}.` : condition,
  };
}
