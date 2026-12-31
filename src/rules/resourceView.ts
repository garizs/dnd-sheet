// How a pool of the hero is shown: its drawing, name and owner. The library draws
// the result and knows nothing about the hero.
import { dieArt } from "@garizs/dnd-ui/drawings";
import { type ResourceScaleProps } from "@garizs/dnd-ui/Cost";
import type { BalanceProps, Price, ResourceView } from "@garizs/dnd-ui/model";
import { REVELATION } from "./aasimar";
import type { Character } from "./character";
import type { Resource, Sheet } from "./derive";
import { resourceOwner } from "./resourceOwner";
import { BARD, WARD } from "./resources";
import { variableResourceArt } from "./resourcesHistory";
import { slotArt, slotGroup } from "./resourcesSlot";

export const remaining = (r: Resource) => Math.max(0, r.max - r.used);

/** Pools drawn differently from a row of icons, and names of the units that are not in the list of resources. */
const looks: Readonly<Record<string, Partial<ResourceView>>> = {
  ki: { mark: "drop", name: "ци" },
  "lay-on-hands": { scale: "gauge" },
  [WARD]: { scale: "gauge" },
  "divine-sense": { scale: "bands" },
  "act:cleansing-touch": { scale: "bands" },
  [BARD]: { name: "вдохновение барда" },
  ally: { name: "кость союзника", art: "resource:" + BARD },
  whispers: { art: "feature:soulknife-psionic-power#2" },
  [REVELATION]: { missing: "Выберите откровение" },
  "breath-weapon": { missing: "Выберите предка" },
};
const look = (id: string) => Object.hasOwn(looks, id) ? looks[id] : {};

export function resourceArt(id: string, c?: Character, sheet?: Sheet): string {
  if (slotGroup(id)) return slotArt(id);
  if (id.startsWith("hd:")) return dieArt(Number(id.slice(3)));
  return look(id).art ?? variableResourceArt(id,c,sheet) ?? "resource:" + id;
}
/** What to choose before the pool gets its drawing. */
export const missingChoice = (id: string) => look(id).missing;
type Pool = { id: string; c: Character; sheet: Sheet };
export function resourceView({ id, c, sheet }: Pool): ResourceView {
  const r = sheet.resources.find(r => r.id === id), name = r?.name ?? look(id).name;
  return { ...look(id), id, art: resourceArt(id,c,sheet), name, owner: r && resourceOwner(c,sheet,r), unlimited: r?.unlimited,
    ambiguous: sheet.resources.some(other => other.id !== id && other.name === name) };
}

export const resourcePrice = ({ n, ...pool }: Pool & { n?: number }): Price & object => ({ kind: "resource", n, ...resourceView(pool) });
export type StockProps = Pool & Pick<BalanceProps, "left" | "max" | "die" | "delta" | "compact" | "unlimited">;
export function resourceStock({ id, c, sheet, unlimited, ...amounts }: StockProps): ResourceView & BalanceProps {
  const pool = resourceView({ id, c, sheet });
  return { ...pool, ...amounts, unlimited: unlimited ?? pool.unlimited };
}
export const stockPrice = (props: StockProps): Price & object => ({ kind: "stock", ...resourceStock(props) });

/** A scale of the pool itself. The drawing can be given when it depends on the hero. */
export const poolScale = (r: Resource, art = resourceArt(r.id)): ResourceScaleProps =>
  ({ ...look(r.id), id: r.id, art, unlimited: r.unlimited, left: remaining(r), max: r.max, die: r.die });
