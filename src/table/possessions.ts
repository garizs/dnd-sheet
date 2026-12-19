import { itemMechanics } from "@garizs/dnd-core/schema";
import { z } from "zod";
import { catalog } from "../data/catalog";
import type { Character, InvItem } from "../rules/character";

// Transport limits for an optional shared inventory. Item notes remain private.
// Use the same selectors for sending a profile and accepting an update.
const count = z.int().min(0).max(1_000_000_000);
const key = z.string().max(128).regex(/^[a-zA-Z0-9_-]+(?:[.:#][a-zA-Z0-9_-]+)*$/)
  .refine(k => k.split(/[.:#]/).every(s => s !== "prototype" && !Object.hasOwn(Object.prototype, s)));
const item = z.object({
  uid: z.string().regex(/^[a-zA-Z0-9_:-]{1,128}$/), baseId: key.nullable(), magicId: key.nullable(),
  custom: z.object({
    name: z.string().min(1).max(128),
    desc: z.string().max(2048).optional(),
    weight: z.number().min(0).max(1_000_000).optional(),
  }).nullable(),
  stats: itemMechanics.optional(),
  qty: z.int().min(1).max(1_000_000), equipped: z.boolean(), attuned: z.boolean(),
  twoHanded: z.boolean().optional(), offHand: z.boolean().optional(),
}).refine(i => !!i.custom !== !!(i.baseId || i.magicId));
export const possessions = z.object({
  inventory: z.array(item).max(512).refine(rows => new Set(rows.map(r => r.uid)).size === rows.length),
  money: z.object({ cp: count, sp: count, ep: count, gp: count, pp: count }),
  xp: count,
});
export type Possessions = z.infer<typeof possessions>;

const publicStats = itemMechanics.strip();

export function sharedPossessions(c: Character): Possessions {
  const inventory = c.inventory.map(({ stats, ...item }) => {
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
