import { useState } from "react";
import { PaladinChannel } from "./profiles/paladin.profile";
import { IconChevronDown, IconHistory, IconMoon } from "@tabler/icons-react";
import { Balance, ResourceScale, missingChoice, resourceArt } from "./Cost";
import { slotGroup } from "../rules/resourcesSlot";
export { ResourcePrice, resourceArt } from "./Cost";
import { fileForArt } from "../data/art";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { derive, type Sheet, type Resource } from "../rules/derive";
import { formatMod, rollDie } from "../rules/dice";
import {
  addPowerSurge, adjustResource, BARD, consumePreparedRoll, INSPIRATION_DICE, INTERVENTION, interventionRemaining,
  PORTENT, prepareRollResource, primaryResource, SURGE, WARD, VALOR, MOTE, type AllyGift,
  PSI_RECOVERY, recordPortents, recoverPsionicDie, type ResourceEffects, type RollResource,
} from "../rules/resources";
import { economyBlocked, economyReason, turnOf } from "../rules/turn";
import { type GiftRoll, giftBonus, spendCombatGift, validGiftFace } from "../rules/resourcesGift";
import { blockedTurn, effectTime } from "../rules/vitals";
import { useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { ApplyButton, EconomyMark, Facts, MechanicCard, MechanicRow, SaveDC } from "./library/Mechanics";
import { Art } from "./Art";
import "./Resources.css";

type Props = { c: Character; sheet: Sheet };
const remaining = (r: Resource) => Math.max(0, r.max - r.used);

function resetText(r: Resource) {
  if (r.unlimited) return "Без ограничений";
  if (!r.max && r.id === "divine-sense") return r.note;
  if (r.id === "arcane-recovery") return "Раз в день · в конце короткого отдыха";
  if (r.id === "spell-storing-item") return "До исчерпания или новой записи";
  if (r.id === "ki") return "Короткий или продолжительный отдых · 30 минут медитации";
  if (r.id === INTERVENTION) return "После успеха через 7 дней, после неудачи за продолжительный отдых";
  if (r.id === WARD) return "Ограждение I и выше · до продолжительного отдыха";
  if (r.id === SURGE) return "После продолжительного отдыха остаётся один. Короткий возвращает один при пустом запасе.";
  return r.reset === "short" ? "Короткий или продолжительный отдых" : "Продолжительный отдых";
}

function sourceName(c: Character, sheet: Sheet, r: Resource) {
  if (r.id === "channel-divinity" && c.classes.some(x => x.classId === "paladin" && x.level >= 3)) return "Жрец и паладин · общий запас";
  const id = r.id.replace(/^act:/, "").split("#")[0];
  const owner = sheet.features.find(f => f.feature.id === id || f.feature.effects?.some(e => e.k === "resource" && e.id === id));
  const cat = catalogFor(c);
  if (owner) return (owner.feature.subclass && cat.subclasses[owner.feature.subclass]?.name) || cat.classes[owner.classId]?.name;
  const trait = sheet.traits.find(t => "trait:" + t.id === id || t.effects?.some(e => e.k === "resource" && e.id === id));
  if (trait) return "Раса · " + trait.name;
  const feat = sheet.feats.find(f => "feat:" + f.id === id || f.effects?.some(e => e.k === "resource" && e.id === id));
  if (feat) return "Черта · " + feat.name;
  const builtin: Record<string, string> = {
    "ki": "Монах", "bardic-inspiration": "Бард", "arcane-recovery": "Волшебник",
    "channel-divinity": "Жрец", "channel-divinity-paladin": "Паладин", "divine-sense": "Паладин",
    "lay-on-hands": "Паладин", "wild-shape": "Друид", "rage": "Варвар", "second-wind": "Воин",
    "action-surge": "Воин", "indomitable": "Воин", "sorcery-points": "Чародей",
  };
  if (builtin[id]) return builtin[id];
  const source = sheet.racialSpells.find(rs => rs.resourceId === r.id);
  if (source?.note) return source.note;
  return undefined;
}

function changeMatches(row: string, id?: string) {
  return !id || row === id || (id === "slots" && !!slotGroup(row));
}

export function ResourceHistory({ c, id }: { c: Character; id?: string }) {
  const [open, setOpen] = useState(false);
  const entries = c.resourceHistory?.filter(e => e.changes.some(change => changeMatches(change.id, id))) ?? [];
  return <div className="res-history">
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
      <IconHistory size={16} aria-hidden="true"/><span>История расходов</span><IconChevronDown size={15} aria-hidden="true"/>
    </button>
    {open && (entries.length ? <ol>{entries.map((entry, i) => <li key={entry.at + "/" + i}>
      <span>{entry.label}</span>
      {entry.changes.map(change => {
        const delta = change.to - change.from;
        // Old, choice-dependent events have no reliable portrait of the previous choice.
        const art = change.art ?? resourceArt(change.id);
        return <div className="res-change" key={change.id} data-resource={change.id} data-source={slotGroup(change.id)}>
          {art && fileForArt(art) && <Art art={art} size={17}/>}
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
  const invalid = manualError(r, input);
  const save = () => {
    if (invalid || Number(input) === remaining(r)) return;
    let ok = false;
    useStore.getState().update(c.id, x => {
      ok = adjustResource(x, sheet, r.id, remaining(r) - Number(input));
    }, "Ручная поправка" + (reason.trim() ? " · " + reason.trim() : ""));
    if (!ok) return setError("Запас изменился. Сверьте остаток.");
    setEditing(false);
    setReason("");
  };
  if (!editing) return <ApplyButton type="button" intent="secondary" onClick={() => {
    setInput(String(remaining(r)));
    setError("");
    setEditing(true);
  }}>Исправить остаток вручную</ApplyButton>;
  return <div className="res-adjust">
    <label>Осталось
      <input type="text" inputMode="numeric" value={input} onChange={e => setInput(e.target.value)} aria-invalid={!!invalid}/>
    </label>
    <div className="res-steps">
      <ApplyButton intent="secondary" aria-label="Уменьшить остаток" disabled={!!invalid || !Number(input)} onClick={() => setInput(String(Number(input) - 1))}>−</ApplyButton>
      <ApplyButton intent="secondary" aria-label="Увеличить остаток" disabled={!!invalid || Number(input) >= r.max} onClick={() => setInput(String(Number(input) + 1))}>+</ApplyButton>
    </div>
    <label>Причина поправки
      <input value={reason} maxLength={120} onChange={e => setReason(e.target.value)}/>
    </label>
    {(invalid || error) && <span role="alert">{invalid || error}</span>}
    <ApplyButton onClick={save} disabled={!!invalid || Number(input) === remaining(r)}>Сохранить</ApplyButton>
    <ApplyButton intent="secondary" onClick={() => setEditing(false)}>Отмена</ApplyButton>
  </div>;
}

function ResourceDetails({ c, sheet, r, art, onClose }: Props & { r: Resource; art: string; onClose: () => void }) {
  const recovery = PSI_RECOVERY[r.id] && sheet.resources.find(x => x.id === PSI_RECOVERY[r.id]);
  const reason = blockedTurn(c) || economyBlocked(turnOf(c), "bonus");
  const connected = !!tableActs();
  const waiting = r.id === INTERVENTION && interventionRemaining(c);
  const uncast = r.id === WARD && !c.resourceEffects?.ward;
  const [calendar, setCalendar] = useState(false);
  const recover = () => {
    if (tableActs()) return;
    let ok = false;
    useStore.getState().update(c.id, x => {
      ok = !blockedTurn(x) && recoverPsionicDie(x, sheet, r.id);
    }, "Вернуть псионическую кость · " + r.name);
    if (!ok) useStore.getState().notify({ text: "Сверьте кости и бонусное действие." });
  };
  return <div className="res-details" data-resource={r.id}>
    <div className="res-summary">{uncast ? "Не создана" : <ResourceScale r={r} art={art} full/>}</div>
    {!r.unlimited && <span>{resetText(r)}</span>}
    {r.note && r.note !== resetText(r) && r.id !== SURGE && <span>{r.note}</span>}
    {uncast && <span>Защита ещё не создана. Наложите заклинание школы Ограждения.</span>}
    {r.id === WARD && !uncast && !remaining(r) && <span>Защита истощена. Следующее Ограждение восстановит по 2 хита за уровень заклинания.</span>}
    {r.id === SURGE && !connected && <ApplyButton intent="secondary" disabled={!r.used}
      onClick={() => {
        if (tableActs()) return;
        useStore.getState().update(c.id, x => { addPowerSurge(x, sheet); }, "Прервано или рассеяно заклинание");
      }}>После успешного прерывания или рассеивания · +1</ApplyButton>}
    {!!waiting && <div className="res-roll">
      <span>Помощь получена. Осталось {Math.ceil(Number(waiting) / 86400)} дн.</span>
      {!connected && (!calendar ? <ApplyButton intent="secondary" onClick={() => setCalendar(true)}>Сверить календарь с мастером</ApplyButton> :
        <>
          <span>В игре прошло 7 дней с момента последней помощи?</span>
          <ApplyButton onClick={() => {
            if (tableActs()) return;
            useStore.getState().update(c.id, x => {
              if (!x.resourceEffects || x.resourceEffects.interventionUntil !== c.resourceEffects?.interventionUntil) return;
              delete x.resourceEffects.interventionUntil;
              delete x.used[INTERVENTION];
            }, "Прошло 7 дней · подтверждено с мастером");
          }}>Да, вернуть применение</ApplyButton>
          <ApplyButton intent="secondary" onClick={() => setCalendar(false)}>Отмена</ApplyButton>
        </>)}
    </div>}
    {r.id === BARD && c.resourceEffects?.granted?.filter(g => g.expires > (c.vitals?.elapsed ?? 0)).map(g =>
      <details className="res-secondary" key={g.target}>
        <summary>{g.target} · <Facts items={{kind:"die", die:g.die}}/> · <Facts items={{kind:"duration", text:effectTime(g.expires - (c.vitals?.elapsed ?? 0))}}/></summary>
        {g.mote && <MechanicRow kind="effect" art={"feature:"+MOTE} size={20} title="Частица потенциала"/>}
        <p>Если союзник уже потратил кость, снимите отметку. Ваше применение останется потраченным.</p>
        <ApplyButton intent="secondary" onClick={()=>useStore.getState().update(c.id,x=>{
          if (x.resourceEffects?.granted) x.resourceEffects.granted = x.resourceEffects.granted.filter(a=>
            a.target!==g.target || a.expires!==g.expires);
        })}>Союзник потратил кость</ApplyButton>
      </details>)}
    {r.id === PORTENT && !connected && <PortentOptions c={c} sheet={sheet} r={r}/>}
    {!connected && (r.id === "channel-divinity" || r.id === "channel-divinity-paladin") &&
      c.classes.some(x => x.classId === "paladin" && x.level >= 3) &&
      <PaladinChannel c={c} sheet={sheet} onClose={onClose}/>}
    {recovery && !connected && <>
      <ApplyButton disabled={!r.used || !remaining(recovery) || !!reason} onClick={recover}><EconomyMark kind="bonus"/> Вернуть одну кость</ApplyButton>
      <span>{!remaining(recovery) ? "Снова после короткого отдыха" : !r.used ? "Все кости доступны" : reason || "Раз между отдыхами"}</span>
    </>}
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
  const source = sourceName(c, sheet, r);
  const uncast = id === WARD && !c.resourceEffects?.ward;
  const count = uncast ? "Не создана" : r.unlimited ? "Без ограничений" : (remaining(r) + " из " + r.max);
  const label = [r.name, source, r.die, count, !r.unlimited && state, !r.unlimited && resetText(r), "Учёт и история"].filter(Boolean).join(" · ");
  const compactName: Record<string, string> = {
    "channel-divinity": "Канал", "channel-divinity-paladin": "Канал",
    "psi-warrior-psionic-dice": "Пси-воин", "soulknife-psionic-dice": "Клинок душ",
    "superiority-dice": "Превосходство", "arcane-archer-arcane-shot": "Выстрел",
  };
  return <>
    <button type="button" className={"res-bar" + (compact ? " res-compact" : "")} data-resource={id}
      aria-label={label} onClick={() => setOpen(true)}>
      {!hideName && <span>{compact ? compactName[id] ?? r.name : r.name}</span>}
      {uncast ? <span className="res-count"><Art art={art} size={18}/>Не создана</span> :
        <ResourceScale art={art} r={r}/>}
      {detail && <small>{[source, !r.unlimited && resetText(r)].filter(Boolean).join(" · ")}</small>}
    </button>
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
      {onRest && <button type="button" className="secondary res-rest" onClick={onRest}><IconMoon size={15} aria-hidden="true"/>Отдых</button>}
    </div>}
    {rest.length > 0 && <details className="res-secondary">
      <summary>Другие запасы · {rest.length}</summary>
      {rest.map(r => <ResourceBar key={r.id} c={c} sheet={sheet} id={r.id} detail/>)}
    </details>}
    <ResourceHistory c={c}/>
  </div>;
}

function setPending(c: Character, choice: ResourceEffects["pending"]) {
  if (tableActs()) return;
  let ok = false;
  useStore.getState().update(c.id, x => { ok = prepareRollResource(x, choice); });
  if (ok && choice) useStore.getState().setRollMode("normal");
  if (!ok) useStore.getState().notify({ text: "Значение больше недоступно. Сверьте запасы." });
}

function PortentOptions({ c, sheet, r }: Props & { r: Resource }) {
  const [values, setValues] = useState<string[]>(Array(r.max).fill(""));
  const [error, setError] = useState("");
  const portents = c.resourceEffects?.portents;
  const pending = c.resourceEffects?.pending;
  const blocked = !!turnOf(c).once?.[PORTENT];
  const save = () => {
    if (tableActs()) return;
    let ok = false;
    useStore.getState().update(c.id, x => { ok = recordPortents(x, sheet, values.map(Number)); });
    if (!ok) setError("Грани уже сохранены или недоступны.");
  };
  if (!portents?.length && r.used) return <p>Оставшиеся грани не записаны. Новые можно записать после продолжительного отдыха.</p>;
  return <div className="res-portent">
    {!portents?.length ? <>
      <span>Запишите результаты к20 до следующего продолжительного отдыха.</span>
      <div className="res-faces">{values.map((v, i) =>
        <label key={i}>к20 №{i + 1}<input inputMode="numeric" maxLength={2} value={v}
          onChange={e => setValues(values.map((s, j) => i === j ? e.target.value : s))}/></label>)}</div>
      <ApplyButton intent="secondary" onClick={() => setValues(values.map(() => String(rollDie(20))))}>Бросить {r.max}к20</ApplyButton>
      <ApplyButton onClick={save} disabled={!values.every(s => /^(?:[1-9]|1[0-9]|20)$/.test(s))}>Записать грани</ApplyButton>
      {error && <span role="alert">{error}</span>}
    </> : <>
      <span>{blocked ? "Уже в этот ход" : "Заменить следующий к20 до броска"}</span>
      <div className="res-faces">{portents.map((p, index) => {
        const chosen = typeof pending === "object" && pending.index === index;
        return <ApplyButton intent="secondary" key={index} aria-pressed={chosen}
          disabled={p.spent || blocked} onClick={() => setPending(c, chosen ? undefined : { index, face: p.face })}>
          №{index + 1} · {p.face}{p.spent ? " · потрачено" : chosen ? " · выбрано" : ""}
        </ApplyButton>;
      })}</div>
    </>}
  </div>;
}

/** Called synchronously immediately before a personal d20. A connected roll remains authoritative. */
export function consumeRollResource(): RollResource | undefined {
  const state = useStore.getState();
  const c = state.currentId && state.chars[state.currentId];
  if (!c || !c.resourceEffects?.pending || tableActs()) return;
  const pending = c.resourceEffects.pending;
  let result: RollResource | undefined;
  state.update(c.id, x => { result = consumePreparedRoll(x); }, pending === "inspiration" ?
    "Вдохновение мастера · преимущество" : "Знамение №" + (pending.index + 1) + " · к20 = " + pending.face);
  return result;
}

function GiftOutcome({c}: {c:Character}) {
  const gift = c.resourceEffects?.ally;
  const result = gift?.result;
  if (!result) return null;
  const settle = (failed: boolean) => {
    if (tableActs()) return;
    useStore.getState().update(c.id,x=>{
      const live = x.resourceEffects?.ally;
      if (!live?.result || live.source !== gift.source || live.expires !== gift.expires ||
          live.result.face !== result.face || live.result.before !== result.before) return;
      if (failed) delete live.result;
      else delete x.resourceEffects!.ally;
    }, failed ? "Безотказное вдохновение · кость остаётся" : "Вдохновение · успех");
  };
  return <div className="res-ally">
    <span>{gift.source} · {result.before} + {result.face} = {result.before + result.face}. Какой исход объявил мастер?</span>
    <ApplyButton intent="secondary" onClick={()=>settle(false)}>Успех · потратить кость</ApplyButton>
    <ApplyButton intent="secondary" onClick={()=>settle(true)}>Провал · сохранить кость до прежнего срока</ApplyButton>
  </div>;
}

function CombatDefence({c,gift}:{c:Character;gift:AllyGift}) {
  const [manual,change]=useState("");
  const reason=economyReason(c,"reaction");
  const ac=derive(c).ac.value;
  return <details className="res-secondary">
    <summary><Art art={"feature:"+VALOR} size={20}/>Боевое вдохновение · защита</summary>
    <p>До объявления попадания добавьте кость к КД против одной атаки за реакцию. Вместо защиты кость можно добавить к урону своего оружия при попадании.</p>
    <label>Грань к{gift.die}, если бросили сами
      <input inputMode="numeric" maxLength={2} value={manual} onChange={e=>change(e.target.value)}/>
    </label>
    {reason && <span>{reason}</span>}
    <ApplyButton intent="secondary" disabled={!!reason || (!!manual && !validGiftFace(gift,Number(manual)))} onClick={()=>{
      const face=Number(manual)||rollDie(gift.die);
      let ok=false;
      useStore.getState().update(c.id,x=>{ok=spendCombatGift(x,gift,face);},
        "Боевое вдохновение · КД "+ac+" + "+face+" = "+(ac+face)+" против одной атаки");
      if(ok) useStore.getState().notify({text:"КД "+(ac+face)+" против этой атаки · реакция потрачена"});
    }}>{manual ? "Защититься" : "Бросить к"+gift.die} · <span aria-hidden="true"><EconomyMark kind="reaction"/></span> реакция</ApplyButton>
  </details>;
}

function ReceiveGift({ c }: { c: Character }) {
  const [source, setSource] = useState("");
  const [die, setDie] = useState(8);
  const [origin,setOrigin] = useState("");
  const [dc,setDC] = useState("");
  const [cha,setCha] = useState("");
  const valid = source.trim() && source.trim().toLowerCase()!==c.name.trim().toLowerCase() &&
    (origin!=="mote" || (/^\d+$/.test(dc) && Number(dc)>0 && Number(dc)<=40 &&
      /^[-+]?\d+$/.test(cha) && Number(cha)>=-5 && Number(cha)<=10));
  const ally = c.resourceEffects?.ally;
  const left = ally ? ally.expires - (c.vitals?.elapsed ?? 0) : 0;
  const confirm = () => {
    if (tableActs() || !valid || !INSPIRATION_DICE.includes(die)) return;
    useStore.getState().update(c.id, x => {
      const now = x.vitals?.elapsed ?? 0;
      if ((x.resourceEffects?.ally?.expires ?? 0) > now) return;
      (x.resourceEffects ??= {}).ally = { source: source.trim(), die, expires: now + 600 };
      if (origin==="eloquence" && die >= 8) x.resourceEffects.ally.unfailing = true;
      if (origin==="valor") x.resourceEffects.ally.valor = true;
      if (origin==="mote") x.resourceEffects.ally.mote = {dc:Number(dc),charisma:Number(cha)};
    }, "Вдохновение от союзника");
  };
  if (ally && left > 0) return <>
    <span>От союзника · {ally.source} · <Facts items={{kind:"die",die:ally.die}}/> · <Facts items={{kind:"duration",text:effectTime(left)}}/></span>
    <GiftOutcome c={c}/>
    {ally.valor && <CombatDefence c={c} gift={ally}/>}
    {ally.mote && <span>Частица потенциала · <SaveDC ability="ТЕЛ" dc={ally.mote.dc} brief/> · ХАР {formatMod(ally.mote.charisma)}</span>}
  </>;
  return <details className="res-secondary">
    <summary><Art art={"resource:" + BARD} size={18}/>Получить кость союзника</summary>
    <label>Кто вдохновил<input value={source} maxLength={100} onChange={e => setSource(e.target.value)}/></label>
    <div className="res-faces">{INSPIRATION_DICE.map(n =>
      <ApplyButton intent="secondary" key={n} onClick={() => setDie(n)} aria-pressed={n === die}><Facts items={{kind:"die",die:n}}/></ApplyButton>)}</div>
    {die >= 8 && <label><input type="checkbox" checked={origin==="eloquence"} onChange={e=>setOrigin(e.target.checked?"eloquence":"")}/>
      Коллегия красноречия 6+ · кость сохраняется при провале</label>}
    <label><input type="checkbox" checked={origin==="valor"} onChange={e=>setOrigin(e.target.checked?"valor":"")}/>
      Коллегия доблести · урон оружия или защита</label>
    <label><input type="checkbox" checked={origin==="mote"} onChange={e=>setOrigin(e.target.checked?"mote":"")}/>
      Коллегия созидания · есть частица потенциала</label>
    {origin==="mote" && <div className="res-faces">
      <label>Сл барда<input inputMode="numeric" maxLength={2} value={dc} onChange={e=>setDC(e.target.value)}/></label>
      <label>Модификатор ХАР барда<input maxLength={3} value={cha} onChange={e=>setCha(e.target.value.replace("−","-"))}/></label>
    </div>}
    <ApplyButton disabled={!valid} onClick={confirm}>Получить к{die} · 10 минут</ApplyButton>
  </details>;
}

export function RollResourceControls({ c }: { c: Character }) {
  if (tableActs()) return null;
  const pending = c.resourceEffects?.pending;
  const sheet = derive(c);
  const portent = sheet.resources.find(r => r.id === PORTENT);
  return <div className="res-roll">
    {c.inspiration && <MechanicRow kind="choice" size={24} art="resource:inspiration" title="От мастера · преимущество"
      selected={pending === "inspiration"} price={pending === "inspiration" && {kind:"selected"}}
      onTap={() => setPending(c, pending === "inspiration" ? undefined : "inspiration")}/>}
    {portent && <>
      <MechanicRow kind="resource" size={24} art="resource:divination-portent" title="Знамение"
        price={{kind:"stock",left:remaining(portent),max:portent.max}}/>
      <PortentOptions c={c} sheet={sheet} r={portent}/>
    </>}
    {pending && <div role="status">
      Следующий к20 · {pending === "inspiration" ? "преимущество от мастера" : "Знамение №" + (pending.index + 1) + " · " + pending.face}
      <ApplyButton intent="secondary" onClick={() => setPending(c, undefined)}>Снять выбор</ApplyButton>
    </div>}
    <ReceiveGift c={c}/>
  </div>;
}

export function AllyInspiration({ c, total, onBonus, applied, kind="check" }: {
  c: Character; total: number; onBonus: (value: number, source: string) => void; applied?: string[]; kind?: GiftRoll;
}) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [info,setInfo] = useState(false);
  const [second,setSecond] = useState("");
  const [pair,setPair] = useState<number[]>();
  const gift = c.resourceEffects?.ally;
  if (tableActs() || !gift || gift.expires <= (c.vitals?.elapsed ?? 0)) return null;
  const label = "Вдохновение · " + gift.source + " · к" + gift.die;
  if (gift.result) return <GiftOutcome c={c}/>;
  if (applied?.includes(label)) return <span>Кость остаётся у вас ещё {effectTime(gift.expires - (c.vitals?.elapsed ?? 0))}.</span>;
  const ok = (!manual || validGiftFace(gift,Number(manual))) && (!second || validGiftFace(gift,Number(second)));
  const spend = (chosen?:number) => {
    if (tableActs()) return;
    const face = chosen ?? (Number(manual) || rollDie(gift.die));
    let source: string | undefined;
    useStore.getState().update(c.id, x => {source=giftBonus(x,gift,kind,total,face);},
      label + " · " + total + " + " + face + " = " + (total+face));
    if (source) onBonus(face, source);
    else useStore.getState().notify({ text: "Эта кость уже недоступна." });
  };
  return <div className="res-ally">
    <MechanicRow kind="resource" art={"resource:"+BARD} size={28} label={label} expanded={open}
      title={"Вдохновение · "+gift.source} price={{kind:"die",die:gift.die}} infoLabel="Правило вдохновения союзника"
      onTap={()=>setOpen(!open)} onInfo={()=>setInfo(true)}/>
    <MechanicCard kind="resource" mode="read" open={info} onClose={()=>setInfo(false)} art={"resource:" + BARD} title={label}>
      <p>Добавьте кость к атаке, проверке или спасброску после к20, до объявления исхода.
        Осталось {effectTime(gift.expires - (c.vitals?.elapsed ?? 0))}.</p>
      {gift.unfailing && <p>При провале кость можно использовать для другого броска до прежнего срока.</p>}
    </MechanicCard>
    {open && <>
      <span>Добавьте к{gift.die} к результату {total} до объявления исхода. Осталось {effectTime(gift.expires - (c.vitals?.elapsed ?? 0))}.</span>
      {gift.mote && kind==="attack" && <span>Частица потенциала · цель и выбранные существа в пределах 5 фт от неё совершают спасбросок <SaveDC ability="ТЕЛ" dc={gift.mote.dc} brief/>. При провале урон звуком равен грани.</span>}
      {gift.mote && kind==="save" && <span>Частица потенциала · временные хиты по грани с модификатором ХАР барда ({gift.mote.charisma}), минимум 1. Больший прежний запас сохранится.</span>}
      {pair ? <div className="res-faces">{pair.map((n,i)=><ApplyButton key={i} intent="secondary" onClick={()=>spend(n)}>Выбрать {n} · итог {total+n}</ApplyButton>)}</div> : <>
      <label>Если бросили сами, укажите грань
        <input inputMode="numeric" value={manual} maxLength={2} onChange={e => setManual(e.target.value)}/>
      </label>
      {gift.mote && kind==="check" && <>
        <label>Повторная грань частицы, если бросили сами<input inputMode="numeric" maxLength={2} value={second} onChange={e=>setSecond(e.target.value)}/></label>
        <MechanicRow kind="choice" size={24} disabled={!ok} muted={!ok} art={"feature:"+MOTE}
          title="Частица потенциала · выбрать из двух"
          onTap={()=>setPair([Number(manual)||rollDie(gift.die),Number(second)||rollDie(gift.die)])}/>
      </>}
      <ApplyButton onClick={()=>spend()} disabled={!ok}>
        {manual ? "Добавить грань" : "Бросить и добавить к" + gift.die}
      </ApplyButton>
      </>}
      <ApplyButton intent="secondary" onClick={() => setOpen(false)}>Не применять</ApplyButton>
    </>}
  </div>;
}
