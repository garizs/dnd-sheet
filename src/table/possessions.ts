import { inventory, money, balance } from "@garizs/dnd-vtt-client/protocol";
import { itemMechanics } from "@garizs/dnd-core/schema";
import { z } from "zod";
import { conjured } from "@garizs/dnd-core/weapons";
import { madeWeapon } from "@garizs/dnd-core/weapons";
import { ownPowers } from "../rules/profiles/powers";
import { catalog } from "../data/catalog";
import type { Character, InvItem } from "../rules/character";
import { itemStats } from "../rules/itemStats";

// Transport limits for an optional shared inventory. Item notes travel as texts of the owner, see heroTexts.ts.
// Use the same selectors for sending a profile and accepting an update.
export const possessions = z.object({ inventory, money, xp: balance });
export type Possessions = z.infer<typeof possessions>;
/** An item as the table has it: the owner's own name and description lie apart from the mechanics. */
export type SharedItem = Possessions["inventory"][number];

const mechanics = itemMechanics.strip();
const words = itemStats.pick({ name: true, weight: true, effect: true, effectDice: true }).strip();
const filled = (fields: object) => Object.values(fields).some(value => value !== undefined);

function shareItem<T extends object>({ stats, notes: _notes, ...item }: T & { stats?: unknown; notes?: unknown }) {
  if (!stats) return item;
  const fields = mechanics.parse(stats), own = words.parse(stats);
  return { ...item, ...(filled(fields) && { stats: fields }), ...(filled(own) && { own }) };
}

export function sharedPossessions(c: Character): Possessions {
  const result = possessions.safeParse({ inventory: c.inventory.map(shareItem), money: c.money, xp: c.xp ?? 0 });
  if (!result.success) throw new Error("Проверьте снаряжение, количество монет и опыт героя перед переносом.");
  return result.data;
}

/** The item of the table as the sheet keeps it: with the owner's words back in their place and with the note of this device. */
export function restoreNotes({ own, ...item }: InvItem & Pick<SharedItem, "own">, local?: InvItem): InvItem {
  const old = local && item.baseId === local.baseId && item.magicId === local.magicId ? local.stats : undefined;
  const restored: InvItem = { ...item, ...(local?.notes !== undefined && { notes: local.notes }) };
  // A cleared bonus must stay cleared. An earlier table has no words of the owner.
  const stats = { ...item.stats, ...own ?? (old && words.parse(old)) };
  if (filled(stats)) restored.stats = stats;
  return restored;
}

/** Items of a hero in a file or in the answer of the table: nothing the table would not take, except the notes. */
export const carriedItems = z.array(z.looseObject({ stats: itemStats.optional(), notes: z.string().optional() })).transform((rows, ctx): InvItem[] => {
  const shared = inventory.safeParse(rows.map(shareItem));
  if (!shared.success) {
    ctx.addIssue({ code: "custom", message: "Проверьте снаряжение героя." });
    return z.NEVER;
  }
  return shared.data.map((item, i) => ({ ...restoreNotes(item), ...(rows[i].notes !== undefined && { notes: rows[i].notes }) }));
});

export function applyPossessions(c: Character, update: Partial<Possessions>) {
  if (update.inventory === undefined && update.money === undefined && update.xp === undefined) return;
  const parsed = possessions.safeParse(update);
  if (!parsed.success) throw new Error("Стол прислал некорректные сведения о снаряжении или наградах.");
  const { inventory, money, xp } = parsed.data;
  const previous = new Map(c.inventory.map(i => [i.uid, i]));
  c.inventory = inventory.map(item => {
    if ((item.baseId && !Object.hasOwn(catalog.equipment, item.baseId)) ||
        (item.magicId && !Object.hasOwn(catalog.magicItems, item.magicId))) {
      throw new Error("В каталоге нет предмета, который есть у героя за столом. Сверьте версию листа и предмет с мастером.");
    }
    return restoreNotes(item, previous.get(item.uid));
  });
  // И у старого файла ведущего в личной копии мог остаться прежний номер оружия.
  const blade = inventory.find(madeWeapon), old = c.profiles?.powers?.blade;
  if (blade) {
    ownPowers(c).blade = blade.uid;
    c.inventory.find(i => i.uid === blade.uid)!.notes ??= conjured.name;
  } else if (old?.startsWith(conjured.prefix) && !inventory.some(i => i.uid === old)) delete ownPowers(c).blade;
  c.money = money;
  c.xp = xp;
}
