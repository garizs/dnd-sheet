import { useState } from "react";
import { IconInfoCircle } from "@tabler/icons-react";
import { actsFor, catalogFor } from "../../data/personal";
import { useStore, type RollResult } from "../../state/store";
import { replaceD20 } from "../../state/adjustRoll";
import { availablePoints, sorcery, adept, pointsCost } from "../../rules/spellAction";
import { spendResources } from "../../rules/resources";
import { rollDie } from "../../rules/dice";
import { featureCards } from "../../rules/acts";
import { usePress } from "../press";
import { AbilityInfo } from "../AbilityInfo";
import { Art } from "../Art";
import { ResourcePrice } from "../Resources";
import type { Hero } from "./SpellView";
import styles from "./Spells.module.css";

/** Keep the rule beside the choice, so opening it never commits or resets a choice. */
export function SpellPower({ c, sheet, id, name, price, resource, selected, reason, onClick }: Hero & {
  id: string; name: string; resource: string; price: number; selected?: boolean; reason?: string;
  onClick: () => void;
}) {
  const [open, show] = useState(false);
  const explain = () => show(true);
  const press = usePress(onClick, explain);
  const feature = catalogFor(c).features[id];
  const cards = open && feature ? featureCards(feature, "sorcerer", c, sheet, actsFor(c)) : [];
  return <div className={styles.spellPower}>
    <button type="button" {...press} aria-pressed={selected} disabled={!!reason}>
      <Art art={"feature:" + id} size={29} />
      <span>{name}{reason && <small>{reason}</small>}</span>
      <ResourcePrice id={resource} n={price} c={c} sheet={sheet} />
    </button>
    <button type="button" className="ghost" aria-label={"Описание. " + name} onClick={explain}>
      <IconInfoCircle size={19} aria-hidden />
    </button>
    {cards.length > 0 && <AbilityInfo c={c} sheet={sheet} cards={cards} onClose={() => show(false)} />}
  </div>;
}

export function PowerReroll({c, sheet, roll, seeking}: Hero & {roll: RollResult; seeking?: boolean}) {
  const [open, show] = useState(false);
  const [extra, setExtra] = useState<number>();
  const name = seeking ? "Ищущее заклинание" : "Волшебное указание";
  if (roll.crit && seeking || roll.applied?.includes(name) || roll.forcedHit || typeof roll.parts[0]?.value !== "number") return null;
  const price = seeking ? 2 : 1;
  const points = availablePoints(sheet, sorcery);
  const bonus = seeking ? availablePoints(sheet, adept) : 0;
  const fromBonus = extra ?? Math.max(0, price - points);
  const eligible = points + bonus >= price && fromBonus <= bonus && price - fromBonus <= points;
  const pay = (face?: number) => {
    const store = useStore.getState();
    const r = store.lastRoll;
    if (!eligible || r?.id !== roll.id || r.applied?.includes(name) || store.chars[c.id] !== c || r.forcedHit) return;
    let paid = false;
    store.update(c.id, x => {
      paid = spendResources(x, sheet, pointsCost(price, fromBonus));
      if (paid && seeking && x.pendingSpell?.last?.id === r.id) {
        (x.pendingSpell.metamagicUsed ??= []).push("seeking");
      }
    }, name);
    if (paid) replaceD20(r.id, face ?? rollDie(20), name);
  };
  const confirm = () => {
    if (!useStore.getState().physicalDice) pay();
    else useStore.setState({physicalPrompt:{label:name, formula:"к20", min:1, max:20, face:true, submit:pay}});
  };
  return <>
    <SpellPower c={c} sheet={sheet} id={seeking ? "metamagic-seeking-spell" : "magical-guidance"} name={name}
      resource={points ? sorcery : adept} price={price} selected={open} onClick={() => show(!open)}
      reason={points + bonus < price ? "Не хватает единиц" : undefined}/>
    {open && <div className={styles.pending}>
      <p>{seeking ? "При промахе" : "При провале проверки"} замените к20. Новый результат обязателен.</p>
      {points > 0 && bonus > 0 && <label>Источник единиц
        <select value={fromBonus} onChange={e => setExtra(+e.target.value)}>
          {[0,1,2].map(i => <option key={i} value={i} disabled={i > bonus || price - i > points}>Класс {price - i} · Адепт {i}</option>)}
        </select>
      </label>}
      <button className="primary" disabled={!eligible} onClick={confirm}>
        {seeking ? "Промах" : "Провал"} · перебросить к20
      </button>
    </div>}
  </>;
}
