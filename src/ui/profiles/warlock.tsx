import { pactOfTheTalisman } from "@garizs/dnd-core/skills/heroes/warlock";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { SelectField, TextField } from "@garizs/dnd-ui/Fields";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { ApplyButton, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { GENIE, genieKind, BLADE, PATRONS, SECRETS, type PatronKind } from "../../rules/profiles/warlockState";
import { getLevel, profile, profileEvent, ownPowers } from "../../rules/profiles/powers";
import { patronItem, recordRitual, TOME, WRATH } from "../../rules/profiles/warlock";
import { useStore } from "../../state/store";
import { useEdit } from "../useEdit";

const TALISMAN = pactOfTheTalisman.id;
type Props = { c: Character; sheet: Sheet };

function PactItem({ c, sheet, id, close }: Props & { id: string; close: () => void }) {
  const tome = id === TOME;
  const p = profile(c);
  const lost = tome ? !!p.bookLost : p.vessel === "lost";
  const title = tome ? "Книга теней" : "Сосуд гения";
  const catalog = catalogFor(c);
  const spells = Object.values(catalog.spells);
  const known = [...(c.choices[SECRETS] ?? c.choices[SECRETS + "#0"] ?? []), ...(p.copied ?? [])];
  const rituals = spells.filter(s => s.ritual && s.level && s.level <= Math.ceil(getLevel(c,"warlock") / 2) &&
    !known.includes(s.id)).sort((a,b) => a.level-b.level || a.name.localeCompare(b.name,"ru"));
  const [chosen,setChosen] = useState("");
  const s = catalog.spells[chosen];
  const [message,setMessage] = useState("");
  const update = useStore(s => s.update);
  const { pending, edit } = useEdit(c.id);
  const change = (action: "replace" | "lose" | "wear" | "store") => {
    setMessage("");
    edit(x => patronItem(x, sheet, tome ? TOME : WRATH, action), title,
      done => setMessage(done ? action === "replace" ? "Замена завершена. Прошёл один час." : "" : "Состояние вещи изменилось."));
  };
  return <MechanicCard kind="item" mode="edit" open title={title} art={"feature:" + id} onClose={close} subtitle={lost ? "Потеряно" : "При вас"}>
    <div className="power-form">
      {tome && <>
        <span>Три заговора гримуара · Харизма</span>
        {(c.choices[TOME] ?? []).map(key => <MechanicRow kind="spell" key={key} size={32}
          art={"spell:"+key} title={catalog.spells[key]?.name ?? key} reason={lost?"Недоступно":undefined}/>)}
        {sheet.features.some(f=>f.feature.id===SECRETS) && <>
          <span>Книга древних секретов · только ритуалы</span>
          {known.map(k=><MechanicRow kind="spell" key={k} art={"spell:"+k} size={32} title={catalog.spells[k]?.name ?? k} reason={lost?"Недоступно":undefined}/>)}
          {!lost && <>
            <label>Найденный ритуал
              <SelectField value={chosen} onValueChange={setChosen}>
                <option value="">Выберите ритуал</option>
                {rituals.map(r=><option key={r.id} value={r.id}>{r.level} ур. · {r.name}</option>)}
              </SelectField>
            </label>
            {s && <ApplyButton type="button" intent="secondary" disabled={pending} reason={s.level*50>c.money.gp?"Недостаточно золота":undefined}
              price={{kind:"all",prices:[{kind:"money",text:s.level*50+" зм"},{kind:"time",text:s.level*2+" ч"}]}}
              onClick={()=>{
                setMessage("");
                edit(x=>recordRitual(x,sheet,chosen),"Запись ритуала",ok=>{
                  if (ok) setChosen("");
                  setMessage(ok ? "Записано · " + s.name : "Проверьте доступ к книге и золото.");
                });
              }}>Вписать</ApplyButton>}
          </>}
        </>}
      </>}
      {!tome && <>
        <label>Вид гения
          <SelectField value={genieKind(c) ?? ""} onChange={e => {
            const k=e.target.value as PatronKind;
            if (!PATRONS[k]) return;
            update(c.id,x=>{ x.choices[GENIE]=["genie-"+k]; },"Покровитель · Гений");
          }}>
            <option value="">Укажите покровителя</option>
            {Object.entries(PATRONS).map(([k,g])=><option key={k} value={k}>{g.name} · урон {g.damage}</option>)}
          </SelectField>
        </label>
        <span>КД {8 + sheet.mods.cha + sheet.prof.value} · хиты {getLevel(c,"warlock") + sheet.prof.value}</span>
        <small>«Гнев гения» доступен при попадании раз в свой ход, пока вы касаетесь сосуда.</small>
        {!lost && <ApplyButton intent="secondary" disabled={pending} aria-pressed={p.vessel==="held"} onClick={()=>change(p.vessel==="held"?"store":"wear")}>
          {p.vessel==="held" ? "В руках · убрать" : "Взять в руки"}</ApplyButton>}
      </>}
      {lost ? <ApplyButton disabled={pending} price={{kind:"time",text:"1 ч"}} onClick={()=>change("replace")}>Провести церемонию замены</ApplyButton> :
        <ApplyButton intent="secondary" disabled={pending} onClick={()=>change("lose")}>Отметить потерю</ApplyButton>}
      {message && <SystemMessage as="span" role="status">{message}</SystemMessage>}
    </div>
  </MechanicCard>;
}

export function PactItems({c,sheet}: Props) {
  const [id,select] = useState("");
  const p = profile(c);
  const book = sheet.features.some(f=>f.feature.id===TOME);
  const kind = genieKind(c);
  const vessel = sheet.features.some(f=>f.feature.id===WRATH);
  if (!book && !vessel) return <PactGear c={c} sheet={sheet}/>;
  return <section>
    <h2 className="game-heading">Дары покровителя</h2>
    <div className="game-group">
      {book && <MechanicRow kind="item" art={"feature:" + TOME} title="Книга теней"
        detail={p.bookLost ? "Потеряна · доступна церемония замены" : "Договор гримуара · при вас"} onTap={()=>select(TOME)}/>}
      {vessel && <MechanicRow kind="item" art={"feature:" + WRATH} title="Сосуд гения"
        detail={[kind && PATRONS[kind].name, p.vessel==="lost" ? "Потерян" : p.vessel==="held" ? "В руках" : "В рюкзаке"].filter(Boolean).join(" · ")}
        onTap={()=>select(WRATH)}/>}
    </div>
    {id && <PactItem c={c} sheet={sheet} id={id} close={()=>select("")}/>}
    <PactGear c={c} sheet={sheet}/>
  </section>;
}

export function PactGear({c,sheet}:Props) {
  const [name,setName]=useState("");
  const p=profile(c);
  const blade=sheet.items.find(i=>i.item.uid===p.blade);
  const talisman=sheet.features.some(f=>f.feature.id===TALISMAN);
  if (!blade && !talisman) return null;
  return <div className="power-list">
    {blade && <MechanicRow kind="item" art={"feature:"+BLADE} title={blade.base?.name ?? "Оружие договора"}
      detail={"Оружие договора · "+(blade.item.equipped?"в руках":"в снаряжении")}/>}
    {talisman && <Disclosure className="power-events"><DisclosureSummary>Талисман · {p.talismanHolder ?? "на мне"}</DisclosureSummary>
      <div className="power-form">
        <span>Носитель может прибавить к4 к проваленной проверке характеристики.</span>
        {!p.talismanHolder && <TextField maxLength={100} autoComplete="off" label="Кому передать" value={name} onValueChange={setName}/>}
        <ApplyButton intent="secondary" disabled={!p.talismanHolder && (!name.trim() || name.trim()===c.name.trim())}
          onClick={()=>useStore.getState().update(c.id,x=>{
            const next=ownPowers(x);
            if (next.talismanHolder!==p.talismanHolder) return;
            if (p.talismanHolder) delete next.talismanHolder;
            else next.talismanHolder=name.trim();
            profileEvent(x,TALISMAN,"Носитель талисмана",next.talismanHolder??c.name);
          })}>{p.talismanHolder?"Надеть на себя":"Передать"}</ApplyButton>
      </div>
    </Disclosure>}
  </div>;
}
