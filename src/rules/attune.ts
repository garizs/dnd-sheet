import { catalogFor } from "../data/personal";
import { newId, type Character, type InvItem } from "./character";
import { ownLinks, holder, linked, needsLink } from "./profiles/artificer";

export type AttuneChoice = { uid: string; mode: "attune" | "end-attunement"; infusion?:string };

const artificerLevel = (c: Character) => c.classes.find(i => i.classId === "artificer")?.level ?? 0;

export function attuneLimit(c: Character) {
  const level = artificerLevel(c);
  return level >= 18 ? 6 : level >= 14 ? 5 : level >= 10 ? 4 : 3;
}

export function linkedItems(c: Character) {
  const cat = catalogFor(c);
  return c.inventory.filter(i => i.attuned && i.magicId && cat.magicItems[i.magicId]?.attune);
}

/** All per-copy effects stay with the original UID. The remaining copies are unused. */
export function isolateCopy(c: Character, item: InvItem) {
  if (item.qty <= 1) return;
  const remaining = { ...item, uid: newId(), qty: item.qty - 1, equipped: false, attuned: false };
  delete remaining.notes;
  delete remaining.twoHanded;
  delete remaining.offHand;
  c.inventory.splice(c.inventory.indexOf(item) + 1, 0, remaining);
  item.qty = 1;
}

export function hasHammerGear(c: Character) {
  const worn = c.inventory.filter(i => i.equipped);
  return worn.some(i => i.magicId?.startsWith("belt-of-giant-strength")) &&
    worn.some(i => i.magicId === "gauntlets-of-ogre-power");
}

export function checkHammerGear(c: Character) {
  if (!hasHammerGear(c)) for (const i of c.inventory) {
    if (i.magicId === "hammer-of-thunderbolts") i.attuned = false;
  }
}

const cursed = new Set(["armor-of-vulnerability", "berserker-axe", "demon-armor", "shield-of-missile-attraction"]);
const arcane = ["sorcerer", "warlock", "wizard"];
const nature = ["druid", ...arcane];
const divine = ["bard", "cleric", "druid"];
const classRequirements: Record<string, string[]> = {
  "holy-avenger": ["paladin"], "necklace-of-prayer-beads": ["cleric", "druid", "paladin"],
  "robe-of-the-archmagi": arcane, "staff-of-power": arcane, "staff-of-the-magi": arcane,
  "staff-of-charming": [...divine, ...arcane], "staff-of-swarming-insects": [...divine, ...arcane],
  "staff-of-fire": nature, "staff-of-frost": nature, "staff-of-healing": divine,
  "staff-of-the-python": ["cleric", "druid", "warlock"], "staff-of-withering": ["cleric", "druid", "warlock"],
  "staff-of-the-woodlands": ["druid"],
};

export function attuneReason(c: Character, choice: AttuneChoice): string | undefined {
  const it = c.inventory.find(i => i.uid === choice.uid);
  const cat = catalogFor(c);
  const m = it?.magicId && cat.magicItems[it.magicId];
  if (!it) return "Этой вещи уже нет в рюкзаке.";
  if (holder(c,it.uid)) return "Вещь у другого носителя.";
  if (choice.infusion) {
    const effect=linked(c,it.uid).find(i=>i.id===choice.infusion);
    if(!effect||!needsLink(c,effect.id)) return "Инфузия уже снята или не требует настройки.";
    if (!!effect.linked===(choice.mode==="attune")) return "Состояние связи изменилось.";
    if (choice.mode==="attune"&&linkedItems(c).length+ownLinks(c).length>=attuneLimit(c)) return "Нет свободных мест настройки.";
    return;
  }
  if (!m || !m.attune) return "Этот предмет не требует настройки.";
  if (choice.mode === "end-attunement") {
    if (!it.attuned) return "Связь с этим предметом уже прекращена.";
    if (cursed.has(m.id)) return "Сначала снимите проклятие. Добровольно прекратить эту связь нельзя.";
    return;
  }
  if (it.attuned) return "Предмет уже настроен.";
  const attuned = linkedItems(c);
  if (attuned.some(i => i.magicId === m.id)) return "Вторая копия уже настроенного предмета недоступна.";
  const max = attuneLimit(c);
  const total=attuned.length+ownLinks(c).length;
  if (total >= max) return `Занято ${total}/${max}. Сначала прекратите другую связь на отдельном коротком отдыхе.`;
  if (m.id === "hammer-of-thunderbolts" && !hasHammerGear(c)) return "Наденьте пояс силы великана и рукавицы силы огра.";
  const ignoreClass = artificerLevel(c) >= 14 || c.classes.some(k => k.level >= 13 && k.subclassId === "thief");
  if (ignoreClass) return;
  if (m.id === "dwarven-thrower" && c.raceId !== "dwarf") return "Настроиться может только дварф.";
  const allowed = classRequirements[m.id];
  if (allowed && !c.classes.some(k => allowed.includes(k.classId))) return m.desc[0];
  if (m.desc[0]?.includes("настройки заклинателем") && !c.spells.length &&
    !c.classes.some(k => [...divine, ...arcane, "artificer"].includes(k.classId) ||
    (["ranger", "paladin"].includes(k.classId) && k.level >= 2) ||
    k.subclassId === "eldritch-knight" || k.subclassId === "arcane-trickster")) return "Нужна способность сотворять заклинания.";
}

export function applyAttune(c: Character, choice: AttuneChoice): string | undefined {
  const reason = attuneReason(c, choice);
  if (reason) return reason;
  const it = c.inventory.find(i => i.uid === choice.uid)!;
  if(choice.infusion) {
    linked(c,it.uid).find(i=>i.id===choice.infusion)!.linked=choice.mode==="attune";
    return;
  }
  if (choice.mode === "attune") isolateCopy(c, it);
  else delete c.used[`gear:fire:${choice.uid}`];
  it.attuned = choice.mode === "attune";
}
