import { dieArt } from "../../data/art";
import { gearLabels } from "../../data/gear-labels";
import { catalog, damageTypeById } from "../../data/catalog";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { derive, itemBase, type AttackInfo } from "../../rules/derive";
import { formatDice, formatMod, parseDice, type DiceExpr } from "../../rules/dice";
import { ITEM_EFFECTS } from "../../rules/itemEffects";
import { burning, setEquipped, wandId, wandLeft } from "../../rules/itemGear";
import { healingPotions } from "../../rules/itemActions";
import type { Equipment, MagicItem } from "../../rules/types";
import { endMageArmor } from "../../rules/vitals";
import { Art } from "../Art";
import { damageColor } from "../DamageType";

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

export function equippable(item: InvItem, base?: Equipment | null, magic?: MagicItem | null) {
  if (magic?.cat === "potion" || magic?.cat === "ammunition" || base?.sub === "ammunition") return false;
  const s = item.stats;
  return !!(base?.weapon || base?.armor || magic || s?.acBonus || s?.abilityBonuses || s?.effect || s?.effectDice);
}

export function Cost({ base }: { base: Equipment }) {
  const cost = base.cost;
  if (!cost) return null;
  const units: Record<string, string> = { pp: "пм", gp: "зм", ep: "эм", sp: "см", cp: "мм" };
  return <>{cost.q} {units[cost.u] ?? cost.u}</>;
}

export const damageName = (type: string) => damageTypeById[type]?.name ?? type;

export function armorText(armor: NonNullable<Equipment["armor"]>) {
  const dex = armor.dex ? " + ЛОВ" + (armor.max != null ? ` (до +${armor.max})` : "") : "";
  return armor.cat === "shield" ? `+${armor.base} к КД` : `КД ${armor.base}${dex}`;
}

function TypedDice({ type, expr, inline, showType = true }: { type: string; expr: DiceExpr; inline?: boolean; showType?: boolean }) {
  const die = dieArt(expr.dice[0]?.d, type);
  const color = type ? damageColor(type) : undefined;
  return <span className={inline ? "item-part" : "item-dice-line"} data-damage-type={type || undefined} style={{ color }}>
    {!inline && die && <Art art={die} size={24} />}
    <b>{formatDice(expr)}</b>
    {type && <span className="item-dice-type" aria-label={damageName(type)}>
      <Art art={`damage:${type}`} size={17} />
      {showType && damageName(type)}
    </span>}
  </span>;
}

export function DamagePreview({ attack, name, small }: { attack: AttackInfo; name?: string; small?: boolean }) {
  const groups = [
    { expr: attack.damage, type: attack.damageType ?? "" },
    ...(attack.extraDamage ?? []).map(p => ({ expr: parseDice(p.dice), type: p.type })),
  ];
  const end = (upper: boolean) => Math.max(0, groups.reduce((sum, g) => sum + g.expr.flat +
    g.expr.dice.reduce((n, t) => n + t.n * (upper === (t.n > 0) ? t.d : 1), 0), 0));
  const low = end(false), high = end(true);
  return <div className="item-preview">
    <div className="item-range">
      <strong>{low}{low !== high && `–${high}`}</strong>
      <div><b>{small || !name ? "Урон героя" : `Урон · ${name}`}</b>
        <small>Обычное попадание</small></div>
    </div>
    <div className="item-dice-list">{groups.map((p, i) => <TypedDice key={i} {...p} />)}</div>
  </div>;
}

export function ItemEffectLine({ c, item, base }: { c: Character; item: InvItem; base: Equipment | null }) {
  const weapon = base?.weapon;
  const id = item.magicId ?? "";
  const s = item.stats;
  const potion = healingPotions[id];
  if (base?.id.startsWith("barding-")) return <>Для животного</>;
  if (Object.hasOwn(gearLabels, id)) return <>{gearLabels[id]}</>;
  if (potion) return <span className="item-action-price">● <Art art={dieArt(4, "healing")} size={16} />{potion} хитов</span>;
  if (id === wandId) return <>Заряды {wandLeft(c, item.uid)}/7</>;
  if (weapon) {
    if (!weapon.dice) return <>Особая атака</>;
    const type = id === "sun-blade" && !s?.damageType ? "radiant" : weapon.type ?? "";
    const extra = [...(s?.extraDamage ?? [])];
    if (burning(c, item)) extra.push({ dice: "2d6", type: "fire" });
    if (id === "frost-brand" && item.equipped && item.attuned) extra.push({ dice: "1d6", type: "cold" });
    const bonus = s?.damageBonus ?? weaponBonus(item);
    const expr = parseDice(weapon.dice);
    return <span className="item-damage-short">
      <TypedDice inline type={type} expr={{ ...expr, flat: expr.flat + bonus }} showType={!extra.length} />
      {extra.map((p, i) => <span key={i}>+ <TypedDice inline type={p.type} expr={parseDice(p.dice)} showType={false} /></span>)}
    </span>;
  }
  if (base?.armor) {
    const protection = ITEM_EFFECTS[id]?.mods.reduce((sum, m) => sum + (m.k === "armor" ? m.v : 0), 0) ?? 0;
    const bonus = protection + (s?.acBonus ?? 0);
    return <>{armorText(base.armor)}{bonus ? ` · ${formatMod(bonus)}` : ""}</>;
  }
  if (id === "cloak-of-protection" || id === "ring-of-protection") return <>+1 к КД и спасброскам</>;
  if (id.startsWith("ring-of-resistance-")) {
    const type = id.replace("ring-of-resistance-", "");
    return <span className="item-dice-type"><Art art={`damage:${type}`} size={17} />Сопротивление · {damageName(type)}</span>;
  }
  const props = catalog.ref.abilities.flatMap(a => s?.abilityBonuses?.[a.id] ? [`${a.short} +${s.abilityBonuses[a.id]}`] : []);
  if (s?.acBonus) props.push(`КД ${formatMod(s.acBonus)}`);
  if (s?.effectDice) props.push(`Эффект · ${formatDice(parseDice(s.effectDice))}`);
  return props.length ? <>{props.join(" · ")}</> : null;
}
