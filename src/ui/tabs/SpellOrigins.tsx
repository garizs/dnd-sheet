import { useState } from "react";
import type { Character } from "../../rules/character";
import { catalogFor } from "../../data/personal";
import { exchangeOriginSpell, originExchange } from "../../rules/spellOrigins";
import { levelLabel } from "../../rules/spellPlan";
import { SpellRead } from "./SpellCard";
import { GameRow } from "../GameRow";
import styles from "./Spells.module.css";

export function OriginSpellExchange({c, before, edit}: {
  c: Character; before: Character; edit: (change: (x: Character) => void) => void;
}) {
  const [source, choose] = useState("");
  const [read, inspect] = useState("");
  const exchange = originExchange(c, before);
  if (!exchange) return null;
  const {feature,rows,changed,options} = exchange;
  const catalog = catalogFor(c);
  const chosen = changed[0];
  const prior = chosen && (before.choices[chosen.key]?.[0] ?? chosen.row.spell);
  const list = options(source);
  const grant = (key: string, spell?: string) => {
    edit(x => { exchangeOriginSpell(x, before, key, spell); });
    choose("");
  };
  return <details className={styles.expand}>
    <summary>{feature.name} · {chosen ? "дар заменён" : "заменить дар"}</summary>
    <p>{feature.desc[0]}</p>
    {chosen ? <>
      <GameRow title={catalog.spells[chosen.spell].name} art={"spell:" + chosen.spell}
        detail={"Вместо заклинания «" + catalog.spells[prior].name + "»"}
        onTap={() => inspect(chosen.spell)} onInfo={() => inspect(chosen.spell)} />
      <button type="button" className="secondary" onClick={() => grant(chosen.key)}>Отменить замену дара</button>
    </> : <>
      <label className={styles.extra}>Заменить дар происхождения
        <select value={source} aria-label="Заменить дар происхождения" onChange={e => choose(e.target.value)}>
          <option value="">Оставить текущие дары</option>
          {rows.map(g => <option key={g.key} value={g.key}>{catalog.spells[g.spell].name} · {levelLabel(g.level)}</option>)}
        </select>
      </label>
      {source && <div className="game-group">
        {list.map(sp => <GameRow key={sp.id} title={sp.name} art={"spell:" + sp.id}
          label={"Выбрать дар · " + sp.name} detail={sp.cast + " · " + sp.range}
          onTap={() => grant(source,sp.id)} onInfo={() => inspect(sp.id)}/>)}
        {!list.length && <p>Подходящих замен нет.</p>}
      </div>}
    </>}
    {read && <SpellRead c={c} id={read} classId="sorcerer" onClose={() => inspect("")} />}
  </details>;
}
