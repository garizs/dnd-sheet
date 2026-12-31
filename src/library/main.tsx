import "@garizs/dnd-ui/components.css";
import "./art";
import { SelectField } from "@garizs/dnd-ui/Fields";
import { Button, IconButton } from "@garizs/dnd-ui/Button";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { IconArrowLeft, IconArrowRight, IconRefresh } from "@tabler/icons-react";
import { Art } from "@garizs/dnd-ui/Art";
import { examples, sections, type Section } from "./cases";
import { Scene } from "./Scenes";
import "@garizs/dnd-ui/base.css";
import "../styles.css";
import "../mobile.css";
import "./library.css";

const groups = Object.keys(sections) as Section[];
function start() {
  return Math.max(0,examples.findIndex(e=>e.id===location.hash.slice(1)));
}

function Book() {
  const [index,select]=useState(start);
  const [attempt,reset]=useState(0);
  const [scale,zoom]=useState(false);
  const current=examples[index];
  const siblings=examples.filter(s=>s.section===current.section);
  const ordinal=siblings.indexOf(current)+1;
  function open(next:number) {
    if(!examples[next])return;
    select(next);
    history.replaceState(history.state,"","#"+examples[next].id);
    window.scrollTo(0,0);
  }
  useEffect(()=>{
    function update(){select(start());}
    window.addEventListener("hashchange",update);
    return ()=>window.removeEventListener("hashchange",update);
  },[]);
  useEffect(()=>{
    document.documentElement.style.fontSize=scale?"200%":"";
  },[scale]);
  return <main className="demo">
    <header className="demo-head">
      <Art art={"badge:"+(current.section==="identity"?current.id:"monk")} size={44}/>
      <h1>Библио&shy;тека листа</h1>
      <Button type="button" variant="ghost" className="demo-font" pressed={scale}
        aria-label="Увеличить текст вдвое" onClick={()=>zoom(!scale)}>{scale?"100%":"200%"}</Button>
    </header>
    <nav aria-label="Примеры">
      <div className="demo-top">
        <SelectField aria-label="Раздел" value={current.section}
          onChange={ev=>open(examples.findIndex(e=>e.section===ev.target.value))}>
          {groups.map(g=><option key={g} value={g}>{sections[g]}</option>)}
        </SelectField>
        <span>{ordinal} / {siblings.length}</span>
      </div>
      <SelectField aria-label="Состояние" value={current.id} onChange={ev=>open(examples.findIndex(e=>e.id===ev.target.value))}>
        {groups.map(g=><optgroup key={g} label={sections[g]}>
          {examples.filter(e=>e.section===g).map(e=><option key={e.id} value={e.id}>{e.title}</option>)}
        </optgroup>)}
      </SelectField>
      <div className="demo-pager">
        <IconButton type="button" variant="secondary" aria-label="Назад" disabled={index===0} onClick={()=>open(index-1)}><IconArrowLeft size={20}/></IconButton>
        <Button type="button" variant="ghost" onClick={()=>reset(attempt+1)}><IconRefresh size={18}/>Сначала</Button>
        <IconButton type="button" variant="secondary" aria-label="Далее" disabled={index===examples.length-1} onClick={()=>open(index+1)}><IconArrowRight size={20}/></IconButton>
      </div>
    </nav>
    <h2 aria-live="polite">{current.title}</h2>
    <Scene entry={current} key={current.id+"-"+attempt}/>
    <p className="demo-explain">{current.summary}</p>
    <footer>Пример {index+1} из {examples.length} · Броски заданы заранее. Ваши герои и сохранения не меняются.</footer>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Book/>);
