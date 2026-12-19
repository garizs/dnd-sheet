import { inventory, money, balance } from "@garizs/dnd-vtt-client/protocol";
import { itemMechanics } from "@garizs/dnd-core/schema";
import { z } from "zod";
import { catalog } from "../data/catalog";
import type { Character, InvItem } from "../rules/character";

// Transport limits for an optional shared inventory. Item notes remain private.
// Use the same selectors for sending a profile and accepting an update.
export const possessions = z.object({ inventory, money, xp: balance });
export type Possessions = z.infer<typeof possessions>;

const publicStats = itemMechanics.strip();

export function sharedPossessions(c: Character): Possessions {
  const inventory = c.inventory.map(({ stats, notes: _private, ...item }) => {
    if (!stats) return item;
    const fields = publicStats.parse(stats);
    return Object.keys(fields).length ? { ...item, stats: fields } : item;
  });
  const result = possessions.safeParse({ inventory, money: c.money, xp: c.xp ?? 0 });
  if (!result.success) throw new Error("Проверьте снаряжение, количество монет и опыт героя перед переносом.");
  return result.data;
}

/** Game files, their profiles and return receipts must use the same mechanics. */
export function withSharedItems(c: Character): Character {
  return c.inventory.some(i => i.stats) ? { ...c, inventory: sharedPossessions(c).inventory } : c;
}

export function restoreNotes(item: InvItem, local?: InvItem, legacy = false): InvItem {
  if (!local) return item;
  const sameBase = item.baseId === local.baseId && item.magicId === local.magicId;
  const restored = { ...item, ...(local.notes !== undefined && { notes: local.notes }) };
  if (sameBase && local.stats) {
    // A cleared bonus must stay cleared. Older exports carried no mechanics.
    const stats = { ...local.stats };
    if (!legacy) for (const key of Object.keys(itemMechanics.shape) as (keyof typeof itemMechanics.shape)[]) delete stats[key];
    if (Object.keys(stats).length) restored.stats = { ...stats, ...item.stats };
  }
  return restored;
}

export function applyPossessions(c: Character, update: Partial<Possessions>) {
  if (update.inventory === undefined && update.money === undefined && update.xp === undefined) return;
  const parsed = possessions.safeParse(update);
  if (!parsed.success) throw new Error("Стол прислал некорректные сведения о снаряжении или наградах.");
  const { inventory, money, xp } = parsed.data;
  const previous = new Map(c.inventory.map(i => [i.uid, i]));
  c.inventory = inventory.map(item => {
    if ((item.baseId && !Object.hasOwn(catalog.equipment, item.baseId)) ||
        (item.magicId && !Object.hasOwn(catalog.magicItems, item.magicId))) {
      throw new Error("В каталоге нет предмета из сессии. Сверьте версию листа и предмет с мастером.");
    }
    return restoreNotes(item, previous.get(item.uid));
  });
  c.money = money;
  c.xp = xp;
}
