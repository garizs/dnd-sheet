import { z } from "zod";
import { itemMechanics, itemDice } from "@garizs/dnd-core/schema";
export { itemFormula, validItemDice, MAX_EXTRA_DAMAGE } from "@garizs/dnd-core/items";

export const itemStats = itemMechanics.extend({
  name: z.string().trim().min(1).max(128).optional(),
  weight: z.number().min(0).max(1_000_000).optional(),
  effect: z.string().max(2048).optional(),
  effectDice: itemDice.optional(),
});
export type ItemStats = z.infer<typeof itemStats>;
