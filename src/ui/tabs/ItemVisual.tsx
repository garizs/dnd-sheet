import { gearLabels, type GearLabel } from "../../data/gear-labels";
import { catalog } from "../../data/catalog";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { derive, itemBase } from "../../rules/derive";
import { add, dice, flat, formatDice, formatMod, parseDice, type DiceExpr } from "../../rules/dice";
import { ITEM_EFFECTS } from "../../rules/itemEffects";
import { formatWeight, setEquipped, wandId, wandLeft } from "../../rules/itemGear";
import { itemRules } from "@garizs/dnd-core/skills/items";
import type { Equipment } from "../../rules/types";
import { endMageArmor } from "../../rules/vitals";
import { weaponEffects } from "../../rules/weaponDamage";
import type { EffectPart, Fact, Price } from "@garizs/dnd-ui/Mechanics";

export function equipGear(c: Character, uid: string, equipped: boolean) {
  setEquipped(c, uid, equipped);
  const item = c.inventory.find(i => i.uid === uid);
  const armor = item && itemBase(item, catalogFor(c))?.armor;
  if (equipped && armor && armor.cat !== "shield") endMageArmor(c);
}

export function previewGear(c: Character, draft: InvItem, equipped: boolean) {
  const x = { ...c, inventory: c.inventory.filter(i => i.uid !== draft.uid).map(i => ({ ...i })),
    used: { ...c.used }, toggles: { ...c.toggles }, vitals: c.vitals ? structuredClone(c.vitals) : undefined,
    hp:{...c.hp},profiles:c.profiles?.divine?.ground||c.profiles?.artificer?.field?structuredClone(c.profiles):c.profiles };
  x.inventory.push({ ...draft });
  equipGear(x, draft.uid, equipped);
  return derive(x);
}

export function weaponBonus(item: InvItem) {
  return item.magicId === "hammer-of-thunderbolts" ? 1 :
    ITEM_EFFECTS[item.magicId ?? ""]?.mods.reduce((sum, m) => sum + (m.k === "weapon" ? m.v : 0), 0) ?? 0;
}

export function itemWeight(mass: number, quantity = 1): Fact {
  return {kind:"weight", text:`${formatWeight(mass * quantity)} фнт`};
}

export function baseCost(base: Equipment): Price | undefined {
  const cost = base.cost;
  if (!cost) return;
  const units: Record<string, string> = { pp: "пм", gp: "зм", ep: "эм", sp: "см", cp: "мм" };
  return { kind: "money", text: `${cost.q} ${units[cost.u] ?? cost.u}` };
}


export function armorText(armor: NonNullable<Equipment["armor"]>) {
  const dex = armor.dex ? " + ЛОВ" + (armor.max != null ? ` (до +${armor.max})` : "") : "";
  return armor.cat === "shield" ? `+${armor.base} к КД` : `КД ${armor.base}${dex}`;
}

type ItemView = { effects?: EffectPart[]; detail?: Fact[]; price?: Price };

export function manualEffect(expression: DiceExpr, label?: string): EffectPart {
  return {kind:"other", formula:formatDice(expression), label};
}

export function potionEffects(formula: string): EffectPart[] {
  return [{kind:"heal", formula}];
}

export function wandStock(left: number, spent?: number): Price {
  return {kind:"stock", left, max:7, delta:spent ? -spent : undefined};
}

export function variantView(label: GearLabel): ItemView {
  if (typeof label === "string") return { detail: [label] };
  switch (label.kind) {
    case "scale": return { detail: [
      {kind:"armor", text:"КД +1"},
      {kind:"damageType", type:label.type, text:"Сопротивление "+label.resistance},
    ] };
    case "scroll": return { detail: [
      {kind:"save", ability:"", brief:true, dc:label.dc},
      {kind:"attack", bonus:label.bonus},
    ] };
    case "whip": return {
      effects: [{type:"force", formula:label.formula}],
      detail: ["Парящий кнут", {kind:"attack", bonus:label.bonus}],
    };
    case "horn": return {
      effects: [{formula:formatDice(add(dice(label.count,4),flat(label.count))), label:"Берсерки"}],
      detail: label.requirement ? [label.requirement] : undefined,
    };
    case "reaction": return { detail: [
      {kind:"price", price:{kind:"reaction", text:"Реакция"}}, label.description,
    ]};
    case "regeneration": return { effects: [{kind:"heal",formula:String(label.amount),note:label.when,conditional:true}] };
  }
}

// The catalogue and bag use the same groups as a hit. Their input contains the
// weapon's own dice and bonuses, before adding the wielder's ability or class.
export function itemView(c: Character, item: InvItem, base: Equipment | null): ItemView {
  const weapon = base?.weapon;
  const id = item.magicId ?? "";
  const s = item.stats;
  const healing = itemRules[id]?.potion;
  const potion = healing && healing[0] + "к4 + " + healing[1];
  if (base?.id.startsWith("barding-")) return { detail: ["Для животного"] };
  if (Object.hasOwn(gearLabels, id)) return variantView(gearLabels[id]);
  if (potion) return { effects: potionEffects(potion), price: { kind: "action", text: "Действие" } };
  if (id === wandId) return { detail: ["Заряды"], price: wandStock(wandLeft(c, item.uid)) };
  if (weapon) {
    if (!weapon.dice) return { detail: ["Особая атака"] };
    const type = id === "sun-blade" && !s?.damageType ? "radiant" : weapon.type;
    const extra = [...(s?.extraDamage ?? [])];
    if (id === "frost-brand" && item.equipped && item.attuned) extra.push({ dice: "1d6", type: "cold" });
    const expr = parseDice(weapon.dice);
    const bonus = s?.damageBonus ?? weaponBonus(item);
    return { effects: weaponEffects({damage:{...expr, flat:expr.flat + bonus}, damageType:type ?? null, extra}) };
  }
  if (base?.armor) {
    const protection = ITEM_EFFECTS[id]?.mods.reduce((sum, m) => sum + (m.k === "armor" ? m.v : 0), 0) ?? 0;
    const bonus = protection + (s?.acBonus ?? 0);
    return { detail: [{ kind: "armor", text: armorText(base.armor) + (bonus ? ` · ${formatMod(bonus)}` : "") }] };
  }
  if (id === "cloak-of-protection" || id === "ring-of-protection") return { detail: ["+1 к КД и спасброскам"] };
  if (id.startsWith("ring-of-resistance-")) {
    const type = id.slice("ring-of-resistance-".length);
    return { detail: ["Сопротивление", { kind: "damageType", type }] };
  }
  const detail: Fact[] = catalog.ref.abilities.flatMap(a => s?.abilityBonuses?.[a.id] ? [`${a.short} +${s.abilityBonuses[a.id]}`] : []);
  if (s?.acBonus) detail.push({ kind: "armor", text: `КД ${formatMod(s.acBonus)}` });
  if (s?.effectDice) detail.push({kind:"effects", parts:[manualEffect(parseDice(s.effectDice), "Эффект")]});
  return detail.length ? { detail } : {};
}
