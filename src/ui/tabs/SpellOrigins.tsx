import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { SelectField } from "../library/Fields";
import { useState } from "react";
import type { Character } from "../../rules/character";
import { catalogFor } from "../../data/personal";
import { exchangeOriginSpell, originExchange } from "../../rules/spellOrigins";
import { levelLabel } from "../../rules/spellPlan";
import { SpellRead } from "./SpellCard";
import { derive } from "../../rules/derive";
import { computeSpell } from "../../rules/spellcalc";
import { spellEconomy } from "../../rules/acts";
import { ApplyButton, MechanicRow } from "../library/Mechanics";
import { spellMechanics, spellTimePrice } from "./spellMechanics";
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
  const sheet = derive(c);
  const preview = (id:string) => {
    const sp = catalog.spells[id];
    const { effects, detail, meta } = spellMechanics(computeSpell(sp,c,sheet,{classId:"sorcerer"}),"book");
    return {effects, detail, meta, price:spellTimePrice(spellEconomy(sp.cast).economy, sp.cast)};
  };
  const chosen = changed[0];
  const prior = chosen && (before.choices[chosen.key]?.[0] ?? chosen.row.spell);
  const list = options(source);
  const grant = (key: string, spell?: string) => {
    edit(x => { exchangeOriginSpell(x, before, key, spell); });
    choose("");
  };
  return <Disclosure indicator="chevron" className={styles.expand}>
    <DisclosureSummary>{feature.name} · {chosen ? "дар заменён" : "заменить дар"}</DisclosureSummary>
    <p>{feature.desc[0]}</p>
    {chosen ? <>
      <MechanicRow kind="spell" {...preview(chosen.spell)} title={catalog.spells[chosen.spell].name} art={"spell:" + chosen.spell}
        source={"Вместо заклинания «" + catalog.spells[prior].name + "»"}
        onTap={() => inspect(chosen.spell)} onInfo={() => inspect(chosen.spell)} />
      <ApplyButton intent="secondary" onClick={() => grant(chosen.key)}>Отменить замену дара</ApplyButton>
    </> : <>
      <label className={styles.extra}>Заменить дар происхождения
        <SelectField value={source} aria-label="Заменить дар происхождения" onValueChange={choose}>
          <option value="">Оставить текущие дары</option>
          {rows.map(g => <option key={g.key} value={g.key}>{catalog.spells[g.spell].name} · {levelLabel(g.level)}</option>)}
        </SelectField>
      </label>
      {source && <div className="game-group">
        {list.map(sp => <MechanicRow kind="spell" {...preview(sp.id)} key={sp.id} title={sp.name} art={"spell:" + sp.id}
          label={"Выбрать дар · " + sp.name}
          onTap={() => grant(source,sp.id)} onInfo={() => inspect(sp.id)}/>)}
        {!list.length && <p>Подходящих замен нет.</p>}
      </div>}
    </>}
    {read && <SpellRead c={c} id={read} classId="sorcerer" onClose={() => inspect("")} />}
  </Disclosure>;
}
