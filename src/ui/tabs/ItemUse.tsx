import { useMemo } from "react";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { itemRules } from "@garizs/dnd-core/skills/items";
import type { Character, InvItem } from "../../rules/character";
import { catalogFor } from "../../data/personal";
import { derive, inventoryName, type Sheet } from "../../rules/derive";
import { formatDice, parseDice } from "../../rules/dice";
import { rollDamage } from "../roll";
import { manualEffect } from "./ItemVisual";
import { Outside } from "../Outside";

export function ItemUse({ c, item }: { c: Character; item: InvItem }) {
  const sheet = useMemo(() => derive(c), [c]);
  const cat = catalogFor(c), { effect, effectDice } = item.stats ?? {};
  const dice = effectDice && parseDice(effectDice), art = itemArt(item);
  const blocked = !!item.magicId && !!cat.magicItems[item.magicId]?.attune && !item.attuned;
  return <>
    <MagicUse c={c} item={item} sheet={sheet}/>
    {(dice || effect) && <div className="item-effect">
      <strong>Уникальный эффект · вручную</strong>
      {effect && <p>{effect}</p>}
      {dice && <MechanicRow kind="roll" art={art} title="Бросить эффект" label={"Бросить эффект · " + formatDice(dice)}
        effects={[manualEffect(dice)]} reason={blocked ? "Нужна настройка" : undefined}
        onTap={blocked ? undefined : () => rollDamage("Эффект · " + inventoryName(item, cat), dice, { art, effectKind: "other" })}/>}
    </div>}
  </>;
}
function MagicUse({ c, item, sheet }: { c: Character; item: InvItem; sheet: Sheet }) {
  if (!item.magicId || !itemRules[item.magicId]?.skill?.parts.some(p => !p.on && p.how && (p.how.kind !== "how" || p.how.id !== "auto"))) return null;
  return <Outside c={c} sheet={sheet} kind="item" id={item.uid} close={() => {}} />;
}
