import { SearchField, SelectField } from "@garizs/dnd-ui/Fields";
import { useState } from "react";
import { catalog } from "../data/catalog";
import beasts from "../data/beasts.json";
import art from "../data/mobile-art.json";
import { fileForArt } from "@garizs/dnd-ui/drawings";
import { MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";

const groups = [
  ["gear","Снаряжение"], ["travel","Транспорт"], ["magic","Магические вещи"], ["form","Облики друида"],
] as const;
const sources:Record<string,string> = {
  original:"Оригинал BG3", analogue:"Аналог из BG3", generated:"Создано с ИИ", external:"Remos · CC BY 4.0",
};
const entries = Object.entries(art).map(([key,record]) => {
  const [prefix,id] = key.split(":");
  const form = prefix==="beast";
  const base = catalog.equipment[id];
  const title = form ? beasts.find(b=>b.id===id)!.name : (base ?? catalog.magicItems[id]).name;
  const group = form ? "form" : !base ? "magic" : base.cat==="mounts-and-vehicles" ? "travel" : "gear";
  return {key,record,title,group,form};
}).sort((a,b)=>a.title.localeCompare(b.title,"ru"));

const named = [
  ...[...catalog.equipmentList,...catalog.magicItemList].map(o=>({key:"item:"+o.id,label:o.name})),
  ...beasts.map(b=>({key:"beast:"+b.id,label:b.name+" · облик"})),
].filter(o=>fileForArt(o.key));

function Caption({entry}:{entry:typeof entries[number]}) {
  const {record,key}=entry;
  const shared=named.filter(o=>o.key!==key && fileForArt(o.key)===record.file);
  return <div className="demo-caption">
    <p>{record.reason}</p>
    {!!shared.length && <>
      <h3>Тот же рисунок в листе</h3>
      <ul>{shared.map(o=><li key={o.key}>{o.label}</li>)}</ul>
    </>}
    <details>
      <summary>Источник и файл</summary>
      {"attribution" in record && <p>{record.attribution} · {record.license}. {record.changes}</p>}
      <p className="faint">{record.kind==="generated"?"Встроенный ImageGen":
        "url" in record?"Medieval Cart от Remos":"Baldur’s Gate 3 · BG3 Wiki"}</p>
      <p className="faint">{record.file}</p>
    </details>
  </div>;
}

const simple = (s:string)=>s.toLocaleLowerCase("ru").replaceAll("ё","е").trim();
export function Illustrations() {
  const [section,choose]=useState<string>("gear");
  const [query,find]=useState("");
  const [current,open]=useState<typeof entries[number]>();
  const term=simple(query);
  const rows=entries.filter(o=>term ? simple(o.title).includes(term) : section===o.group);
  return <>
    <div className="demo-art-tools">
      <SelectField aria-label="Группа рисунков" value={term?"search":section}
        onChange={ev=>{ choose(ev.target.value);find(""); }}>
        {term&&<option disabled value="search">Во всех группах</option>}
        {groups.map(([id,title])=><option key={id} value={id}>
          {title} · {entries.filter(o=>o.group===id).length}
        </option>)}
      </SelectField>
      <SearchField aria-label="Поиск во всех группах" placeholder="Найти по названию"
        value={query} onValueChange={find}/>
    </div>
    <span className="faint" role="status">{rows.length?"Показано "+rows.length+" из "+entries.length:"Такого названия нет"}</span>
    <div className="game-group demo-art">
      {rows.map(row=><MechanicRow key={row.key} kind={row.form?"choice":"item"} title={row.title}
        size={row.form?42:40} art={row.key} onTap={()=>open(row)} onInfo={()=>open(row)} hideInfo
        detail={term ? groups.find(([id])=>id===row.group)?.[1] : undefined}
        meta={sources[row.record.kind]}/>)}
    </div>
    {current&&<MechanicCard kind={current.form?"choice":"item"} mode="read" open
      art={current.key} title={current.title} subtitle={sources[current.record.kind]} onClose={()=>open(undefined)}>
      <Caption entry={current}/>
    </MechanicCard>}
  </>;
}
