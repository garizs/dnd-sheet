import { CHANNEL, OATH } from "../rules/resourcesBase";
import { missingChoice, poolScale, remaining, resourceArt } from "../rules/resourceView";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { NumericField, TextField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { useState } from "react";
import { Balance, ResourceMarker, ResourceScale } from "@garizs/dnd-ui/Cost";
import { slotGroup } from "../rules/resourcesSlot";
export { ResourcePrice } from "@garizs/dnd-ui/Cost";
export { resourceArt } from "../rules/resourceView";
import { resourceOwner } from "../rules/resourceOwner";
import type { Character } from "../rules/character";
import { type Sheet, type Resource } from "../rules/derive";
import { adjustResource, BARD, INTERVENTION, interventionRemaining, PORTENT, primaryResource, SURGE, WARD, MOTE } from "../rules/resources";
import { effectTime } from "../rules/vitals";
import { useStore } from "../state/store";
import { ApplyButton, ConfirmButtons, Facts, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { useEdit } from "./useEdit";
import "./Resources.css";

type Props = { c: Character; sheet: Sheet };

function resetText(r: Resource) {
  if (r.unlimited) return "Без ограничений";
  if (!r.max && r.id === "divine-sense") return r.note;
  if (r.id === "arcane-recovery") return "Раз в день · в конце короткого отдыха";
  if (r.id === "spell-storing-item") return "До исчерпания или новой записи";
  if (r.id === "ki") return "Короткий или долгий отдых · 30 минут медитации";
  if (r.id === INTERVENTION) return "После успеха через 7 дней, после неудачи за долгий отдых";
  if (r.id === WARD) return "Ограждение I и выше · до долгого отдыха";
  if (r.id === SURGE) return "После долгого отдыха остаётся один. Короткий возвращает один при пустом запасе.";
  return r.reset === "short" ? "Короткий или долгий отдых" : "Долгий отдых";
}

function changeMatches(row: string, id?: string) {
  return !id || row === id || (id === "slots" && !!slotGroup(row));
}

export function ResourceHistory({ c, id }: { c: Character; id?: string }) {
  const [open, setOpen] = useState(false);
  const entries = c.resourceHistory?.filter(e => e.changes.some(change => changeMatches(change.id, id))) ?? [];
  return <div className="res-history">
    <Button type="button" onClick={() => setOpen(!open)} expanded={open}>
      <SystemSymbol id="system:history" size={16}/><span>История расходов</span><SystemSymbol id="system:chevron-down" size={15}/>
    </Button>
    {open && (entries.length ? <ol>{entries.map((entry, i) => <li key={entry.at + "/" + i}>
      <span>{entry.label}</span>
      {entry.changes.map(change => {
        const delta = change.to - change.from;
        // Old, choice-dependent events have no reliable portrait of the previous choice.
        return <div className="res-change" key={change.id} data-resource={change.id} data-source={slotGroup(change.id)}>
          <ResourceMarker art={change.art ?? resourceArt(change.id)} emblem/>
          <span>{change.name}</span>
          <b>{delta > 0 ? "+" : "−"}{Math.abs(delta)}</b>
          <Balance left={change.from} delta={delta}/>
        </div>;
      })}
      <time>{new Date(entry.at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
    </li>)}</ol> : <p>Расходов пока нет.</p>)}
  </div>;
}

function manualError(r: Resource, entered: string) {
  if (!/^\d+$/.test(entered) || !Number.isInteger(Number(entered)) || Number(entered) > r.max) return "Введите целое число от 0 до " + r.max;
}

function ManualAdjustment({ c, sheet, r }: Props & { r: Resource }) {
  const [input, setInput] = useState(String(remaining(r)));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const { pending, edit } = useEdit(c.id);
  const invalid = manualError(r, input);
  const save = () => {
    if (invalid || Number(input) === remaining(r)) return;
    setError("");
    edit(x => adjustResource(x, sheet, r.id, remaining(r) - Number(input)), "Ручная поправка" + (reason.trim() ? " · " + reason.trim() : ""), ok => {
      if (!ok) return setError("Запас изменился. Сверьте остаток.");
      setEditing(false);
      setReason("");
    });
  };
  if (!editing) return <ApplyButton type="button" intent="secondary" onClick={() => {
    setInput(String(remaining(r)));
    setError("");
    setEditing(true);
  }}>Исправить остаток вручную</ApplyButton>;
  return <div className="res-adjust">
    <label>Осталось
      <NumericField type="text" inputMode="numeric" value={input} onValueChange={setInput} aria-invalid={!!invalid}/>
    </label>
    <div className="res-steps">
      <ApplyButton intent="secondary" aria-label="Уменьшить остаток" disabled={!!invalid || !Number(input)} onClick={() => setInput(String(Number(input) - 1))}><SystemSymbol id="system:decrease"/></ApplyButton>
      <ApplyButton intent="secondary" aria-label="Увеличить остаток" disabled={!!invalid || Number(input) >= r.max} onClick={() => setInput(String(Number(input) + 1))}><SystemSymbol id="system:increase"/></ApplyButton>
    </div>
    <label>Причина поправки
      <TextField value={reason} maxLength={120} onValueChange={setReason}/>
    </label>
    {(invalid || error) && <SystemMessage as="span" role="alert">{invalid || error}</SystemMessage>}
    <ConfirmButtons confirmFirst onCancel={() => setEditing(false)} onConfirm={save}
      disabled={!!invalid || pending || Number(input) === remaining(r)}>Сохранить</ConfirmButtons>
  </div>;
}

function ResourceDetails({ c, sheet, r, art, onClose }: Props & { r: Resource; art: string; onClose: () => void }) {
  const waiting = r.id === INTERVENTION && interventionRemaining(c);
  const uncast = r.id === WARD && !c.resourceEffects?.ward;
  const [calendar, setCalendar] = useState(false);
  const { pending, edit } = useEdit(c.id);
  return <div className="res-details" data-resource={r.id}>
    <div className="res-summary"><ResourceScale {...poolScale(r, art)} uncast={uncast} full/></div>
    {!r.unlimited && <span>{resetText(r)}</span>}
    {r.note && r.note !== resetText(r) && r.id !== SURGE && <span>{r.note}</span>}
    {uncast && <span>Защита ещё не создана. Наложите заклинание школы Ограждения.</span>}
    {r.id === WARD && !uncast && !remaining(r) && <span>Защита истощена. Следующее Ограждение восстановит по 2 хита за уровень заклинания.</span>}
    {!!waiting && <div className="res-roll">
      <span>Помощь получена. Осталось {Math.ceil(Number(waiting) / 86400)} дн.</span>
      {!calendar ? <ApplyButton intent="secondary" onClick={() => setCalendar(true)}>Сверить календарь с мастером</ApplyButton> :
        <>
          <span>В игре прошло 7 дней с момента последней помощи?</span>
          <ConfirmButtons confirmFirst onCancel={() => setCalendar(false)} disabled={pending} onConfirm={() => edit(x => {
              if (!x.resourceEffects || x.resourceEffects.interventionUntil !== c.resourceEffects?.interventionUntil) return;
              delete x.resourceEffects.interventionUntil;
              delete x.used[INTERVENTION];
            }, "Прошло 7 дней · подтверждено с мастером", () => setCalendar(false))}>Да, вернуть применение</ConfirmButtons>
        </>}
    </div>}
    {r.id === BARD && c.resourceEffects?.granted?.filter(g => g.expires > (c.vitals?.elapsed ?? 0)).map(g =>
      <Disclosure className="res-secondary" key={g.target}>
        <DisclosureSummary>{g.target} · <Facts items={{kind:"die", die:g.die}}/> · <Facts items={{kind:"duration", text:effectTime(g.expires - (c.vitals?.elapsed ?? 0))}}/></DisclosureSummary>
        {g.mote && <MechanicRow kind="effect" art={"feature:"+MOTE} size={20} title="Частица потенциала"/>}
        <p>Если союзник уже потратил кость, снимите отметку. Ваше применение останется потраченным.</p>
        <ApplyButton intent="secondary" onClick={()=>useStore.getState().update(c.id,x=>{
          if (x.resourceEffects?.granted) x.resourceEffects.granted = x.resourceEffects.granted.filter(a=>
            a.target!==g.target || a.expires!==g.expires);
        })}>Союзник потратил кость</ApplyButton>
      </Disclosure>)}
    {r.id === PORTENT && c.resourceEffects?.portents?.map(({face, spent}, i) =>
      <span key={i}>{i+1} · {spent ? "Потрачено" : face}</span>)}
    <ResourceHistory c={c} id={r.id}/>
    {r.id === "spell-storing-item" || r.id === "experimental-elixir" ?
      <span>Количество зависит от предметов во «Вещах».</span> :
      r.max > 0 && !r.unlimited && r.id !== PORTENT && !uncast && !waiting &&
      <ManualAdjustment key={r.id + "/" + r.used + "/" + r.max} c={c} sheet={sheet} r={r}/>}
  </div>;
}

export function ResourceBar({ c, sheet, id, compact = false, detail = false, hideName = false }:
  Props & {id: string; compact?: boolean; detail?: boolean; hideName?: boolean}) {
  const [open, setOpen] = useState(false);
  const r = sheet.resources.find(row => row.id === id);
  if (!r) return null;
  const art = resourceArt(id, c, sheet);
  if (!art) return <span className="res-choice">{missingChoice(id) || r.name}</span>;
  const state = r.max === 1 ? remaining(r) ? "доступно" : "потрачено" : "";
  const source = resourceOwner(c, sheet, r);
  const uncast = id === WARD && !c.resourceEffects?.ward;
  const count = uncast ? "Не создана" : r.unlimited ? "Без ограничений" : (remaining(r) + " из " + r.max);
  const label = [r.name, source, r.die, count, !r.unlimited && state, !r.unlimited && resetText(r), "Учёт и история"].filter(Boolean).join(" · ");
  const compactName: Record<string, string> = {
    "flash-of-genius": "Проблеск",
    [CHANNEL]: "Канал", [OATH]: "Канал",
    "psi-warrior-psionic-dice": "Пси-воин", "soulknife-psionic-dice": "Клинок душ",
    "superiority-dice": "Превосходство", "arcane-archer-arcane-shot": "Выстрел",
  };
  return <>
    <Button type="button" className={"res-bar" + (compact ? " res-compact" : "")} data-resource={id}
      aria-label={label} data-owner={source} onClick={() => setOpen(true)}>
      {!hideName && <span>{compact ? compactName[id] ?? r.name : r.name}</span>}
      <ResourceScale {...poolScale(r, art)} uncast={uncast}/>
      {detail && <small>{[source, !r.unlimited && resetText(r)].filter(Boolean).join(" · ")}</small>}
    </Button>
    {open && <MechanicCard kind="resource" mode="edit" open onClose={() => setOpen(false)} title={r.name} subtitle={source} art={art}>
      <ResourceDetails c={c} sheet={sheet} r={r} art={art} onClose={() => setOpen(false)}/>
    </MechanicCard>}
  </>;
}

export function ResourcePanel({ c, sheet }: Props) {
  return <div className="res-panel">
    {sheet.resources.map(r => <ResourceBar key={r.id} c={c} sheet={sheet} id={r.id} detail/>)}
    <ResourceHistory c={c}/>
  </div>;
}

export function ResourceHeader({ c, sheet, onRest }: Props & { onRest?: () => void }) {
  const rows = sheet.resources.filter(r => r.id !== "arcane-recovery");
  const first = primaryResource(sheet) ?? rows[0]?.id;
  const rest = rows.filter(r => r.id !== first);
  return <div className="res-header">
    {first && <div className="res-top">
      <ResourceBar c={c} sheet={sheet} id={first}/>
      {onRest && <Button type="button" variant="secondary" className="res-rest" onClick={onRest}><SystemSymbol id="system:moon" size={15}/>Отдых</Button>}
    </div>}
    {rest.length > 0 && <Disclosure className="res-secondary">
      <DisclosureSummary>Другие запасы · {rest.length}</DisclosureSummary>
      {rest.map(r => <ResourceBar key={r.id} c={c} sheet={sheet} id={r.id} detail/>)}
    </Disclosure>}
    <ResourceHistory c={c}/>
  </div>;
}
