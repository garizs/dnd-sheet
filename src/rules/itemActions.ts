import { catalogFor } from "../data/personal";
import type { Character, InvItem } from "./character";
import { derive, inventoryName } from "./derive";
import { burning, rechargeWand, removeGear, spendWand, toggleFire, wandId, wandLeft } from "./itemGear";
import { economyReason, spendEconomy, turnMut } from "./turn";
import { healCharacter } from "./vitals";

export const healingPotions: Record<string, string> = {
  "potion-of-healing-common": "2к4 + 2", "potion-of-healing-greater": "4к4 + 4",
  "potion-of-healing-superior": "8к4 + 8", "potion-of-healing-supreme": "10к4 + 20",
};

export type GearAction =
  | { kind: "potion"; target: "self" | "other" }
  | { kind: "missiles"; level: number }
  | { kind: "flame"; ignite: boolean }
  | { kind: "dawn" };

export const missileLevels = ["I", "II", "III", "IV", "V", "VI", "VII"];

export function gearActionReason(c: Character, item: InvItem, action: GearAction): string | undefined {
  if (item.qty < 1) return "Предмет закончился.";
  if (action.kind === "potion" && !healingPotions[item.magicId ?? ""]) return "Нужно зелье лечения.";
  if (action.kind === "flame") {
    if (item.magicId !== "flame-tongue") return "Нужен Язык пламени.";
    if (!item.attuned) return "Сначала настройтесь на меч.";
    if (!item.equipped) return "Возьмите меч в руку.";
    if (burning(c, item) === action.ignite) return "Состояние меча изменилось.";
  }
  if (action.kind === "missiles" || action.kind === "dawn") {
    if (item.magicId !== wandId) return "Нужна палочка волшебных снарядов.";
    const left = wandLeft(c, item.uid);
    if (action.kind === "dawn") return left === 7 ? "Все заряды уже восстановлены." : undefined;
    if (!item.equipped) return "Сначала возьмите палочку в руку.";
    if (!left) return "Заряды исчерпаны. На рассвете можно восстановить 1к6 + 1.";
    if (!Number.isInteger(action.level) || action.level < 1 || action.level > left) return "Не хватает зарядов.";
  }
  return economyReason(c, action.kind === "flame" ? "bonus" : "action") ?? undefined;
}

export function performGearAction(c: Character, uid: string, action: GearAction, total = 0, lastD20?: number) {
  const it = c.inventory.find(i => i.uid === uid);
  if (!it) return { error: "Этого предмета уже нет." };
  const error = gearActionReason(c, it, action);
  if (error) return { error };
  const name = inventoryName(it, catalogFor(c));
  if (action.kind === "dawn") {
    const gained = rechargeWand(c, uid, total);
    if (gained == null) return { error: "Нужен результат 1к6 + 1." };
    return { result: `Рассвет · +${gained}. Заряды ${wandLeft(c, uid)}/7.` };
  }
  if (action.kind === "missiles") {
    const issue = spendWand(c, uid, action.level, lastD20);
    if (issue) return { error: issue };
    spendEconomy(turnMut(c), "action", name);
    const destroyed = !c.inventory.includes(it);
    const rest = destroyed ? "Палочка уничтожена." : `Заряды ${wandLeft(c, uid)}/7.`;
    return { result: `Волшебная стрела · ${action.level + 2} снарядов по ${total}. ${lastD20 ? `к20 — ${lastD20}. ` : ""}${rest}` };
  }
  if (action.kind === "potion") {
    if (!Number.isInteger(total) || total <= 0) return { error: "Нужен результат лечения." };
    const gained = action.target === "self" ? healCharacter(c, derive(c), total) : 0;
    const current = c.vitals?.form?.current ?? c.hp.current;
    const qty = it.qty - 1;
    if (qty === 0) removeGear(c, uid);
    else it.qty = qty;
    spendEconomy(turnMut(c), "action", name);
    const result = action.target === "self" ? `Восстановлено ${gained} из ${total}. Сейчас ${current} хитов.` : `Для союзника · лечение на ${total} хитов.`;
    return { result: `${result} Осталось зелий — ${qty}.` };
  }
  toggleFire(c, it);
  spendEconomy(turnMut(c), "bonus", name);
  return { result: action.ignite ? "Меч пылает. При попадании добавится 2к6 огнём." : "Пламя погасло." };
}
