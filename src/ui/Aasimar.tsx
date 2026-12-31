import { FieldGroup, RadioField, SelectField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { useState } from "react";
import { MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { RulesText } from "./common";
import { catalogFor } from "../data/personal";
import { guide } from "../data/guide";
import { AASIMAR, REVELATION, aasimarBonuses, raceSize, revelationChoice } from "../rules/aasimar";
import type { Character } from "../rules/character";
import { ABILITIES, type Ability } from "../rules/types";

type Edit = { c: Character; upd: (change: (x: Character) => void) => void };

export function defaultBonuses(classId: string) {
  const cls = guide.classes[classId];
  return [...new Set<Ability>([...(cls?.quickBuild?.abilities ?? cls?.primary ?? []), "con", "dex"])].slice(0, 2);
}

const full = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };

export function AasimarOptions({ c, upd }: Edit) {
  const race = catalogFor(c).races[c.raceId];
  const picks = c.raceBonusChoice;
  const valid = Object.keys(aasimarBonuses(c)).length > 0;
  const triple = picks.length === 3;
  const choose = (index: number, a: Ability) => upd(x => {
    // Swap the two places if the player picks an already assigned ability.
    const other = x.raceBonusChoice.indexOf(a);
    if (other !== -1) x.raceBonusChoice[other] = x.raceBonusChoice[index];
    x.raceBonusChoice[index] = a;
  });
  return <div className="card">
    <h2>Размер и прибавки</h2>
    <label>Размер
      <SelectField value={raceSize(c, race) === "Маленький" ? "small" : "medium"}
        onChange={e => upd(x => { x.choices[AASIMAR] = [e.target.value]; })}>
        <option value="medium">Средний</option><option value="small">Маленький</option>
      </SelectField>
    </label>
    <div className="chips" style={{ margin: "10px 0" }}>
      {[2, 3].map(n => <Button type="button" key={n} pressed={valid && picks.length === n}
        className={`chip${valid && picks.length === n ? " on" : ""}`}
        onClick={() => upd(x => {
          const first = valid ? picks : defaultBonuses(c.classes[0].classId);
          x.raceBonusChoice = [...new Set([...first, ...ABILITIES])].slice(0, n);
        })}>{n === 2 ? "+2 и +1" : "Три по +1"}</Button>)}
    </div>
    {valid ? <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(125px, 1fr))" }}>
      {picks.map((a, i) => <label key={i}>+{!triple && !i ? 2 : 1}
        <SelectField aria-label={`Прибавка ${i + 1}`} value={a} onChange={e => choose(i, e.target.value as Ability)}>
          {ABILITIES.map(id => <option key={id} value={id}>{full[id]}</option>)}
        </SelectField>
      </label>)}
    </div> : <div className="tip">Выберите, как распределить прибавки.</div>}
    <div className="tip" style={{ marginTop: 6 }}>Для полёта выберите «Сияющую душу» с 3-го уровня. Мировоззрение любое.</div>
  </div>;
}

export function RevelationPicker({ c, upd }: Edit) {
  const { traits } = catalogFor(c);
  const options = traits[REVELATION]?.options;
  const [read, setRead] = useState("");
  const description = traits[read];
  if (!options) return null;
  const selected = revelationChoice(c, options);
  return <FieldGroup className="feature-picks" style={{ minWidth: 0, padding: 0, border: 0, margin: "10px 0" }} legend="Выберите одно откровение">
    {options.map(id => {
      const t = traits[id];
      const locked = !!c.turn?.revelation;
      const choose = () => { if (!locked) upd(x => { x.choices[REVELATION] = [id]; }); };
      return t && <MechanicRow kind="choice" key={id} art={"feature:trait:" + id} title={t.name} detail={t.desc.join(" ")}
        onTap={() => setRead(id)} onInfo={() => setRead(id)} muted={locked && selected !== id}
        label={"Описание · " + t.name}
        control={<label className="pick-toggle">
          <RadioField name={REVELATION} aria-label={t.name} checked={id === selected} disabled={locked} onChange={choose} />
        </label>} />;
    })}
    {description && <MechanicCard kind="feature" mode="read" open title={description.name} art={"feature:trait:" + read} onClose={() => setRead("")}>
      <RulesText paras={[...description.desc, ...traits[REVELATION].desc]} />
    </MechanicCard>}
    <div className="tip">{c.turn?.revelation ? "Сначала завершите откровение." : "Выбор сохраняется. Бонусным действием примите облик на минуту или завершите его раньше. Одно применение за долгий отдых."}</div>
  </FieldGroup>;
}
