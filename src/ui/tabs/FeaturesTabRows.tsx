import { useState, type ReactNode } from "react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { catalogFor } from "../../data/personal";
import { backgroundOf } from "../../rules/background";
import { abilityMatches, timing, type AbilityEntry, type AbilityFilter, type Timing } from "../../rules/abilityList";
import { abilityCalculation } from "../../rules/abilityUse";
import { Art } from "../Art";
import { EconomyMark, EffectsPreview, Facts, MechanicRow } from "../library/Mechanics";
import { displayedPrice } from "../abilityProfiles";
import { Sheet as Modal, usePress } from "../common";
import { abilityReason } from "../AbilityInfo";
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
  const press = usePress(open,open);
  return <button className="aa-tile" data-mechanic="passive" data-kind="feature" data-ability={row.key} {...press}>
    <Art art={row.art} size={42}/>
    <b>{row.title}</b>
    {row.effects?.length && !calc?.reason ? <EffectsPreview parts={row.effects}/> : null}
    <Facts items={calc?.reason ? {kind:"warning",text:calc.reason} : row.detail}/>
    {need > 0 && <span className="aa-unmet">Выбрать ещё {need}</span>}
  </button>;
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
  const filterButton = <button className="ghost aa-filter-btn" aria-label="Фильтр умений" aria-haspopup="dialog" onClick={() => setPanel(true)}>
    {filters[filter]} <span aria-hidden>⌄</span>
  </button>;
  return <>
    {!topRecovery && <ResourceHeader c={c} sheet={sheet} onRest={onRest}/>}
    {sourceLabel && <div className="aa-line">
      <b className="grow">{sourceLabel}</b>
      <button className="ghost small" onClick={() => select("all")}>Сбросить</button>
    </div>}
    {groups.length === 0 && <>
      <div className="aa-head"><h2 className="game-heading">Умения</h2>{filterButton}</div>
      {!hasOther && <div className="aa-empty">
        Нет таких умений
        <button className="secondary" onClick={() => select("all")}>Показать все</button>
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
          const feature = catalog.features[row.key];
          const owner = feature && feature.name !== row.title && row.key !== "open-hand-technique" && !row.key.startsWith("bardic-inspiration-") ? feature.name : undefined;
          if (when === "passive") return <Passive key={id} {...{row, open, sheet, need}}/>;
          const unavailable = row.reason ?? abilityReason(card,c,sheet);
          return <div key={id} data-ability={row.key} data-variant={card.id}>
            <MechanicRow kind={row.source==="base"?"action":"ability"} title={row.title} art={row.art}
              effects={row.effects} detail={row.detail} reason={row.reason}
              meta={need ? {kind:"warning",text:"Выбрать ещё "+need} : owner}
              muted={!!unavailable} onTap={open} onInfo={open}
              price={displayedPrice(card,c,sheet) ?? {kind:"next"}} hideInfo/>
          </div>;
        })}
      </div>
      {topRecovery && index === 0 && <ResourceHeader c={c} sheet={sheet} onRest={onRest}/>}
    </section>)}
    {filter === "all" && showSupporting(source)}
    {panel && <Modal open title="Фильтр умений" onClose={() => setPanel(false)}
      footer={<button className="secondary" onClick={() => setPanel(false)}>Готово</button>}>
      <div className="aa-filter">
        <label>Источник
          <select value={source} onChange={e => {
            setSource(e.target.value);
            if (filter === "base") setFilter("all");
          }}>
            <option value="">Все источники</option>
            {sources.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {(Object.keys(filters) as AbilityFilter[]).map(key => {
          const count = rows.filter(row => abilityMatches(row,key,["base","all"].includes(key) ? "" : source))
            .reduce((sum,r) => sum + (r.key === "deflect-missiles" ? 1 : r.cards.length || 1), 0);
          return <button key={key} className="secondary" aria-pressed={key === filter && (key !== "all" || !source)} onClick={() => select(key)}>
            {filters[key]} <small>{count}</small>
          </button>;
        })}
      </div>
    </Modal>}
  </>;
}
