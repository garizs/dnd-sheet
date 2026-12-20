import { SystemSymbol } from "../library/SystemSymbol";
import { SelectField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState, type ReactNode } from "react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { catalogFor } from "../../data/personal";
import { backgroundOf } from "../../rules/background";
import { abilityMatches, timing, type AbilityEntry, type AbilityFilter, type Timing } from "../../rules/abilityList";
import { abilityCalculation } from "../../rules/abilityUse";
import { FeatureTile } from "../library/FeatureTile";
import { EconomyMark, MechanicCard } from "../library/Mechanics";
import { abilityOffer } from "../abilityOffer";
import { AbilityRow } from "../library/AbilityRow";
import { ResourceHeader } from "../Resources";

const filters: Record<AbilityFilter,string> = {
  all: "Все", action: "Действия", bonus: "Бонусные", reaction: "Реакции",
  hit: "При попадании", none: "Без действия", passive: "Пассивные", base: "Базовые",
};

function heading(moment: Timing) {
  return <h2 className="game-heading">
    {(moment==="action" || moment==="bonus" || moment==="reaction") && <EconomyMark kind={moment}/>}{timing[moment]}
  </h2>;
}

function Passive({row,open,sheet,need}: {row: AbilityEntry; open: () => void; sheet:Sheet; need:number}) {
  const calc = abilityCalculation(row.key,sheet);
  return <FeatureTile id={row.key} title={row.title} art={row.art} detail={row.detail}
    effects={row.effects} reason={calc?.reason} remaining={need} onInfo={open}/>;
}

type Props = {
  c: Character; sheet: Sheet; rows: AbilityEntry[]; onRest: () => void;
  onOpen: (row: AbilityEntry) => void; pending: (key:string) => number;
  showSupporting: (source:string) => ReactNode;
};

export function FeaturesTabRows({ c, sheet, rows, pending, onRest, onOpen, showSupporting }: Props) {
  const [filter,setFilter] = useState<AbilityFilter>("all");
  const [source,setSource] = useState("");
  const [panel,setPanel] = useState(false);
  const catalog = catalogFor(c);
  const background = backgroundOf(c);
  const sources: [string,string][] = [];
  for (const {classId,subclassId,level} of c.classes) {
    sources.push([classId,catalog.classes[classId]?.name + " · " + level + " ур."]);
    if (subclassId) sources.push([subclassId,catalog.subclasses[subclassId]?.name + " · " + level + " ур."]);
  }
  if (c.raceId) sources.push(["race","Раса · " + catalog.races[c.raceId]?.name]);
  if (c.subraceId) sources.push(["subrace","Подраса · " + catalog.subraces[c.subraceId]?.name]);
  if (sheet.feats.length) sources.push(["feat","Черты"]);
  if (background) sources.push(["background","Предыстория · " + background.name]);
  const select = (value: AbilityFilter) => {
    setFilter(value);
    if (value === "all" || value === "base") setSource("");
    setPanel(false);
  };
  const filtered = rows.filter(row => abilityMatches(row,filter,source));
  const hasOther = filter === "all" && ["race","subrace","background"].includes(source);
  const groups = (Object.keys(timing) as Timing[]).map(when => ({
    when, list: filtered.filter(row => row.when === when),
  })).filter(group => group.list.length > 0);
  const topRecovery = groups[0]?.when === "short" && !source && filter === "all";
  const sourceLabel = sources.find(([id]) => id === source)?.[1];
  const filterButton = <Button variant="ghost" className="aa-filter-btn" aria-label="Фильтр умений" aria-haspopup="dialog" onClick={() => setPanel(true)}>
    {filters[filter]} <SystemSymbol id="system:fold"/>
  </Button>;
  return <>
    {!topRecovery && <ResourceHeader c={c} sheet={sheet} onRest={onRest}/>}
    {sourceLabel && <div className="aa-line">
      <b className="grow">{sourceLabel}</b>
      <Button variant="ghost" className="small" onClick={() => select("all")}>Сбросить</Button>
    </div>}
    {groups.length === 0 && <>
      <div className="aa-head"><h2 className="game-heading">Умения</h2>{filterButton}</div>
      {!hasOther && <div className="aa-empty">
        Нет таких умений
        <Button variant="secondary" onClick={() => select("all")}>Показать все</Button>
      </div>}
    </>}
    {groups.map(({when,list},index) => <section key={when} data-group={when} data-filter={filter}>
      <div className="aa-head">{heading(when)}{index === 0 && filterButton}</div>
      <div className={when === "passive" ? "aa-passive-grid" : "game-group aa-group"}>
        {list.map(row => {
          const card = row.cards[0];
          const id = card?.id || row.key;
          const open = () => onOpen(row);
          const need = pending(row.key);
          if (when === "passive") return <Passive key={id} {...{row, open, sheet, need}}/>;
          return <AbilityRow key={id} view="features" offer={abilityOffer(row,c,sheet)} remaining={need} onInfo={open}/>;
        })}
      </div>
      {topRecovery && index === 0 && <ResourceHeader c={c} sheet={sheet} onRest={onRest}/>}
    </section>)}
    {filter === "all" && showSupporting(source)}
    {panel && <MechanicCard kind="choice" mode="choose" open title="Фильтр умений" onClose={() => setPanel(false)}
      footer={<Button variant="secondary" onClick={() => setPanel(false)}>Готово</Button>}>
      <div className="aa-filter">
        <label>Источник
          <SelectField value={source} onChange={e => {
            setSource(e.target.value);
            if (filter === "base") setFilter("all");
          }}>
            <option value="">Все источники</option>
            {sources.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </SelectField>
        </label>
        {(Object.keys(filters) as AbilityFilter[]).map(key => {
          const count = rows.filter(row => abilityMatches(row,key,["base","all"].includes(key) ? "" : source))
            .reduce((sum,r) => sum + (r.key === "deflect-missiles" ? 1 : r.cards.length || 1), 0);
          return <Button key={key} variant="secondary" pressed={key === filter && (key !== "all" || !source)} onClick={() => select(key)}>
            {filters[key]} <small>{count}</small>
          </Button>;
        })}
      </div>
    </MechanicCard>}
  </>;
}
