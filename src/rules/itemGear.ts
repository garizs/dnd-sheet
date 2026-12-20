import { deriveCharacter, inventoryName, itemBase, type AttackInfo, type Rules, type Sheet } from "@garizs/dnd-core/derive";
import { catalogFor } from "../data/personal";
import type { Catalog } from "../data/catalog";
import { newId, type Character, type InvItem } from "./character";
import { ITEM_BASE_WEAPON } from "./itemEffects";
import { attuneLimit, checkHammerGear, hasHammerGear, isolateCopy } from "./attune";
import { add, flat, formatMod } from "./dice";
import { adjustArtificer, artificerRules, clearField, holder, infusedWith, repeating } from "./profiles/artificer";
import { adjustRanger } from "./profiles/ranger";

export function gearItem(baseId: string | null, magicId: string | null = null, qty = 1): InvItem {
  return { uid: newId(), baseId, magicId, qty, custom: null, equipped: false, attuned: false };
}

const packSize: Record<string, number> = { arrow: 20, "blowgun-needle": 50, "crossbow-bolt": 20, "sling-bullet": 20 };
export const packageSize = (id: string) => packSize[id] ?? 1;
const ammoType: Record<string, string> = {
  longbow: "arrow", shortbow: "arrow", blowgun: "blowgun-needle", sling: "sling-bullet",
  "crossbow-light": "crossbow-bolt", "crossbow-heavy": "crossbow-bolt", "crossbow-hand": "crossbow-bolt",
};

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
  if (!it || !itemBase(it, cat, ITEM_BASE_WEAPON)?.weapon?.twoHanded) return "У оружия нет универсального хвата.";
  if (c.inventory.some(i => i.equipped && armorSlot(i, cat) === "shield")) return "Рука занята щитом. Сначала снимите щит.";
}

export function setGrip(c: Character, uid: string, twoHanded: boolean): string | undefined {
  const it = c.inventory.find(i => i.uid === uid);
  if (!it) return "Оружия больше нет.";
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
  if (c.inventory.some(i => i.equipped && armorSlot(i, cat) === "shield")) return "Рука занята щитом.";
  if (!c.inventory.some(i => i.uid === uid && light(i)) || !c.inventory.some(i => i.uid !== uid && light(i)))
    return "Возьмите два лёгких рукопашных оружия в разные руки.";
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

export function spendAmmo(c: Character, uid: string): string | undefined {
  const ammo = ammoFor(c, uid);
  if (!ammo) return;
  const it = ammo.selected;
  if (it?.uid === "repeating:" + uid && infusedWith(c,uid,repeating)) return;
  if (!it) return `Нужен боеприпас «${ammo.name}». Пополните запас в вещах.`;
  if (ammo.id === "arrow" && !it.magicId && !it.stats?.magical) {
    c.used["gear:shot:arrow"] = (c.used["gear:shot:arrow"] ?? 0) + 1;
  }
  if (it.qty === 1) removeGear(c, it.uid);
  else it.qty--;
}

export function recoverArrows(c: Character) {
  const count = Math.floor((c.used["gear:shot:arrow"] ?? 0) / 2);
  delete c.used["gear:shot:arrow"];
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
export function spendWand(c: Character, uid: string, cost: number, lastD20?: number) {
  const item = c.inventory.find(i => i.uid === uid && i.magicId === wandId && i.equipped);
  const left = wandLeft(c, uid);
  if (!item || !Number.isInteger(cost) || cost < 1 || cost > left) return "Проверьте, в руке ли палочка и хватает ли зарядов.";
  if (cost === left && (!Number.isInteger(lastD20) || lastD20! < 1 || lastD20! > 20)) return "На последнем заряде нужен бросок к20.";
  isolateCopy(c, item);
  if (cost === left && lastD20 === 1) removeGear(c, item.uid);
  else c.used[`gear:charges:${uid}`] = 7 - left + cost;
}

export function rechargeWand(c: Character, uid: string, amount: number) {
  if (!c.inventory.some(i => i.uid === uid && i.magicId === wandId) || !Number.isInteger(amount) || amount < 2 || amount > 7) return;
  const before = wandLeft(c, uid);
  const after = Math.min(7, before + amount);
  if (after === 7) delete c.used[`gear:charges:${uid}`];
  else c.used[`gear:charges:${uid}`] = 7 - after;
  return after - before;
}

export function burning(c: Character, it: InvItem) {
  return it.magicId === "flame-tongue" && it.equipped && it.attuned && c.used[`gear:fire:${it.uid}`] === 1;
}

export function toggleFire(c: Character, it: InvItem) {
  if (it.magicId !== "flame-tongue" || !it.equipped || !it.attuned) return;
  if (burning(c, it)) delete c.used[`gear:fire:${it.uid}`];
  else c.used[`gear:fire:${it.uid}`] = 1;
}

function bonusDamage(atk: AttackInfo, name: string, hit: number, damage: number): AttackInfo {
  return {
    ...atk,
    magical: true,
    toHit: { value: atk.toHit.value + hit, parts: [...atk.toHit.parts, { label: name, value: hit }] },
    damage: add(atk.damage, flat(damage)),
    damageParts: [...atk.damageParts, `${formatMod(damage)} (${name})`],
  };
}

/** A hammer's special STR change is applied after the belt sets STR, with a single source in the breakdown. */
export function gearRules(c: Character, rules: Rules): Rules {
  rules = artificerRules(c, rules);
  const hammer = "hammer-of-thunderbolts";
  if (!c.inventory.some(i => i.magicId === hammer && i.equipped && i.attuned) || !hasHammerGear(c)) return rules;
  const str = deriveCharacter(c, rules).scores.str.value;
  return { ...rules, itemEffects: { ...rules.itemEffects, [hammer]: {
    mods: [{ k: "abilitySet", ability: "str", v: Math.min(str + 4, 30) }],
  } } };
}

export function applyGearRules(c: Character, sheet: Sheet, cat: Catalog): Sheet {
  const total = c.inventory.reduce((n, it) => n + (holder(c,it.uid)||c.profiles?.divine?.ground?.includes(it.uid) ? 0 : (unitWeight(it, cat) ?? 0) * it.qty), 0);
  const capacity = sheet.weight.capacity;
  const max = attuneLimit(c);
  const warnings = sheet.warnings.filter(w => !w.text.startsWith("Вес снаряжения ") && !w.text.startsWith("Настроено "));
  if (sheet.attuned > max) warnings.push({ level: "warn", text: `Настроено ${sheet.attuned} предметов, предел героя — ${max}.` });
  if (total > capacity) warnings.push({ level: "warn", text: `Вес снаряжения ${formatWeight(total)} фнт больше грузоподъёмности ${capacity} фнт.` });
  const attacks = sheet.attacks.map(atk => {
    const it = c.inventory.find(i => i.uid === atk.uid);
    if (!it) return atk;
    if (it.magicId === "hammer-of-thunderbolts") {
      return bonusDamage(atk, "Молот грома", it.stats?.attackBonus == null || !it.attuned ? 1 : 0, it.stats?.damageBonus == null || !it.attuned ? 1 : 0);
    }
    if (burning(c, it)) {
      return { ...atk,
        extraDamage: [...(atk.extraDamage ?? []), { dice: "2d6", type: "fire" as const }],
        extra: atk.extra.map(p => p.when === "пока клинок пылает" ? { type: p.type, dice: p.dice } : p),
      };
    }
    if (it.magicId === "frost-brand" && it.attuned) return {
      ...atk,
      extraDamage: [...(atk.extraDamage ?? []), { dice: "1d6", type: "cold" as const }],
      extra: [...atk.extra, { dice: "1к6", type: "cold" }],
    };
    const rider = it.magicId === "dragon-slayer" ? { dice: "3к6", type: atk.damageType ?? "", when: "по дракону" }
      : it.magicId === "giant-slayer" ? { dice: "2к6", type: atk.damageType ?? "", when: "по великану" }
      : it.attuned && it.magicId === "mace-of-disruption" ? { dice: "2к6", type: "radiant", when: "по исчадию или нежити" }
      : it.attuned && it.magicId === "sun-blade" ? { dice: "1к8", type: "radiant", when: "по нежити" }
      : undefined;
    if (rider) return { ...atk, extra: [...atk.extra, rider] };
    const ammo = ammoFor(c, it.uid);
    if (ammo?.bonus) return bonusDamage(atk, ammo.name, ammo.bonus, ammo.bonus);
    return atk;
  });
  return adjustRanger(c, adjustArtificer(c, { ...sheet, attacks, warnings, weight: { total, capacity } }));
}
