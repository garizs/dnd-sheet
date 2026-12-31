import { ammoType } from "@garizs/dnd-core/engine/gear";
import { inventoryName, itemBase, type Sheet } from "@garizs/dnd-core/derive";
import { catalogFor } from "../data/personal";
import type { Catalog } from "../data/catalog";
import { formatDice } from "./dice";
import { newId, type Character, type InvItem } from "./character";
import { ITEM_BASE_WEAPON } from "./itemEffects";
import { attuneLimit, checkHammerGear, linkedItems } from "./attune";
import { clearField, holder, infusedWith, ownLinks, repeating } from "./profiles/artificer";

export function gearItem(baseId: string | null, magicId: string | null = null, qty = 1): InvItem {
  return { uid: newId(), baseId, magicId, qty, custom: null, equipped: false, attuned: false };
}

const packSize: Record<string, number> = { arrow: 20, "blowgun-needle": 50, "crossbow-bolt": 20, "sling-bullet": 20 };
export const packageSize = (id: string) => packSize[id] ?? 1;

function baseWeight(id: string, cat: Catalog, seen: string[]): number | null {
  const base = cat.equipment[id];
  if (!base || seen.includes(id)) return null;
  if (!base.weight && base.contents?.length) {
    let sum = 0;
    for (const child of base.contents) {
      const unit = baseWeight(child.id, cat, [...seen, id]);
      if (unit == null) return null;
      sum += child.qty * unit;
    }
    return sum;
  }
  return base.weight / packageSize(id);
}

export function unitWeight(it: InvItem, cat: Catalog): number | null {
  const explicit = it.stats?.weight ?? it.custom?.weight;
  if (explicit != null) return explicit;
  const base = it.baseId ?? ITEM_BASE_WEAPON[it.magicId ?? ""];
  if (base) return baseWeight(base, cat, []);
  if (it.magicId?.startsWith("potion-of-healing")) return 0.5;
  return null;
}

export const formatWeight = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 3 });

function armorSlot(it: InvItem, cat: Catalog) {
  const armor = itemBase(it, cat, ITEM_BASE_WEAPON)?.armor;
  return !armor ? null : armor.cat === "shield" ? "shield" : "armor";
}

export function replacing(c: Character, item: InvItem) {
  const cat = catalogFor(c);
  const slot = armorSlot(item, cat);
  return slot ? c.inventory.find(i => i.uid !== item.uid && i.equipped && armorSlot(i, cat) === slot) : undefined;
}

export function canUseBoth(c: Character, uid: string): string | undefined {
  const cat = catalogFor(c);
  const it = c.inventory.find(i => i.uid === uid);
  if (!it || !itemBase(it, cat, ITEM_BASE_WEAPON)?.weapon?.twoHanded) return "Только одной рукой";
  if (c.inventory.some(i => i.equipped && armorSlot(i, cat) === "shield")) return "Рука занята щитом";
}

export function setGrip(c: Character, uid: string, twoHanded: boolean): string | undefined {
  const it = c.inventory.find(i => i.uid === uid);
  if (!it) return "Оружия больше нет";
  const reason = canUseBoth(c, uid);
  if (reason && twoHanded) return reason;
  it.twoHanded = twoHanded;
  if (twoHanded) it.offHand = false;
}

export function offHandReason(c: Character, uid: string) {
  const cat = catalogFor(c);
  const light = (i: InvItem) => {
    const w = itemBase(i, cat, ITEM_BASE_WEAPON)?.weapon;
    return i.equipped && w?.range === "melee" && w.props.includes("light") && !i.twoHanded;
  };
  if (c.inventory.some(i => i.equipped && armorSlot(i, cat) === "shield")) return "Рука занята щитом";
  if (!c.inventory.some(i => i.uid === uid && light(i)) || !c.inventory.some(i => i.uid !== uid && light(i)))
    return "Нужны два лёгких оружия";
}

export function setOffHand(c: Character, uid: string, selected: boolean): string | undefined {
  const reason = offHandReason(c, uid);
  if (reason && selected) return reason;
  for (const it of c.inventory) {
    if (it.uid === uid) it.offHand = selected;
    else if (selected && it.offHand) it.offHand = false;
  }
}

export function setEquipped(c: Character, uid: string, equipped: boolean) {
  const it = c.inventory.find(i => i.uid === uid);
  if (!it || (equipped && holder(c,uid))) return;
  if (equipped) {
    const druid=c.profiles?.divine;
    if(druid?.ground?.includes(uid)) druid.ground=druid.ground.filter(id=>id!==uid);
    const old = replacing(c, it);
    if (old) old.equipped = false;
    if (armorSlot(it, catalogFor(c)) === "shield") {
      for (const i of c.inventory) if (i.twoHanded) i.twoHanded = false;
    }
  } else {
    delete c.used[`gear:fire:${uid}`];
    delete it.offHand;
  }
  it.equipped = equipped;
  clearField(c);
  for (const i of c.inventory) if (i.offHand && offHandReason(c, i.uid)) i.offHand = false;
  checkHammerGear(c);
}

export function removeGear(c: Character, uid: string) {
  setEquipped(c, uid, false);
  const druid=c.profiles?.divine;
  if(druid?.ground?.includes(uid)) druid.ground=druid.ground.filter(id=>id!==uid);
  const s=c.profiles?.artificer;
  if(s) {
    if(s.holders) delete s.holders[uid];
    if(s.stored?.uid===uid) delete s.stored;
    if(s.armor===uid) {delete s.armor;delete s.model;}
    if(s.firearm===uid) delete s.firearm;
    if(s.tools===uid) delete s.tools;
    if(s.tinkering) s.tinkering=s.tinkering.filter(i=>i.uid!==uid);
    s.infusions=s.infusions?.filter(i=>i.uid!==uid);
    s.elixirs=s.elixirs?.filter(i=>i.uid!==uid);
  }
  c.inventory = c.inventory.filter(i => i.uid !== uid);
  delete c.used[`gear:charges:${uid}`];
  for (const k of Object.keys(c.toggles)) {
    if (k.startsWith(`gear:ammo:${uid}:`) || k.startsWith("gear:ammo:") && k.endsWith(`:${uid}`)) delete c.toggles[k];
  }
}

export function unpackOne(c: Character, uid: string) {
  const it = c.inventory.find(i => i.uid === uid);
  const cat = catalogFor(c);
  const contents = it?.baseId && cat.equipment[it.baseId]?.contents;
  if (!it || !contents || !contents.length || contents.some(p => !cat.equipment[p.id])) return;
  if (it.qty === 1) removeGear(c, it.uid);
  else it.qty--;
  for (const p of contents) c.inventory.push(gearItem(p.id, null, p.qty));
}

export function ammoFor(c: Character, uid: string) {
  const weapon = c.inventory.find(i => i.uid === uid);
  const id = ammoType[weapon?.baseId ?? ""];
  if (!id) return;
  const cat = catalogFor(c);
  const options = c.inventory.filter(i => i.baseId === id && i.qty > 0 && !holder(c,i.uid)&&!c.profiles?.divine?.ground?.includes(i.uid));
  if (infusedWith(c,uid,repeating)) options.unshift({
    uid: "repeating:" + uid, baseId:id, magicId:null, qty:1, equipped:false, attuned:false,
    custom:{name:"Создаваемый боеприпас"},
  });
  const selected = options.find(i => c.toggles[`gear:ammo:${uid}:${i.uid}`]) ?? options[0];
  const name = selected ? inventoryName(selected, cat) : cat.equipment[id]?.name ?? id;
  const bonus = Number(/^ammunition-([123])$/.exec(selected?.magicId ?? "")?.[1] ?? 0);
  return { id, name, qty: selected?.qty ?? 0, options, selected, bonus };
}

export function selectAmmo(c: Character, uid: string, ammoUid: string) {
  const ammo = ammoFor(c, uid);
  if (!ammo?.options.some(i => i.uid === ammoUid)) return;
  for (const k of Object.keys(c.toggles)) if (k.startsWith(`gear:ammo:${uid}:`)) delete c.toggles[k];
  c.toggles[`gear:ammo:${uid}:${ammoUid}`] = true;
}

export const shotArrows = "gear:shot:arrow";
/** Обычные стрелы при себе. Магическая после попадания пропадает: DMG 151. */
export const arrows = (c: Character) => c.inventory.reduce((n, i) => n + (i.baseId === "arrow" && !i.magicId && !i.stats?.magical ? i.qty : 0), 0);

export function recoverArrows(c: Character) {
  const count = Math.floor((c.used[shotArrows] ?? 0) / 2);
  delete c.used[shotArrows];
  if (count > 0) {
    const stack = c.inventory.find(i => i.baseId === "arrow" && !i.magicId && !i.stats && !i.notes);
    if (stack) stack.qty += count;
    else c.inventory.push(gearItem("arrow", null, count));
  }
  return count;
}

export const wandId = "wand-of-magic-missiles";
export function gearCounter(c: Character, id: string) {
  if (!id.startsWith("gear:charges:")) return;
  const it = c.inventory.find(i => i.uid === id.slice("gear:charges:".length));
  if (!it || it.magicId !== wandId) return;
  return { name: inventoryName(it, catalogFor(c)), max: 7 };
}

export const wandLeft = (c: Character, uid: string) => Math.max(0, 7 - (c.used[`gear:charges:${uid}`] ?? 0));
export function applyGearRules(c: Character, sheet: Sheet, cat: Catalog): Sheet {
  const total = c.inventory.reduce((n, it) => n + (holder(c,it.uid)||c.profiles?.divine?.ground?.includes(it.uid) ? 0 : (unitWeight(it, cat) ?? 0) * it.qty), 0);
  const capacity = sheet.weight.capacity;
  const max = attuneLimit(c);
  // TCE, с. 20. Инфузия с настройкой занимает место наравне с вещью.
  sheet.attuned = linkedItems(c).length + ownLinks(c).length;
  const warnings = sheet.warnings.filter(w => !w.text.startsWith("Вес снаряжения ") && !w.text.startsWith("Настроено "));
  if (sheet.attuned > max) warnings.push({ level: "warn", text: `Настроено ${sheet.attuned} предметов, предел героя — ${max}.` });
  if (total > capacity) warnings.push({ level: "warn", text: `Вес снаряжения ${formatWeight(total)} фнт больше грузоподъёмности ${capacity} фнт.` });
  sheet.warnings = warnings;
  sheet.weight = { total, capacity };
  // Выбранный магический боеприпас прибавляет и к попаданию, и к урону: DMG, с. 151.
  for (const attack of sheet.attacks) {
    const ammo = ammoFor(c, attack.uid);
    if (!ammo?.bonus) continue;
    attack.toHit = { value: attack.toHit.value + ammo.bonus, parts: [...attack.toHit.parts, { label: ammo.name, value: ammo.bonus }] };
    attack.damage = { ...attack.damage, flat: attack.damage.flat + ammo.bonus };
    attack.damageParts = [formatDice(attack.damage)];
  }
  return sheet;
}
