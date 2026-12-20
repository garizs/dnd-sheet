import { useState } from "react";
import { PaladinChannel } from "./profiles/paladin.profile";
import { usePress } from "./press";
import { IconChevronDown, IconHistory, IconMoon } from "@tabler/icons-react";
import { REVELATION } from "../rules/aasimar";
import { dieArt, fileForArt } from "../data/art";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { derive, type Sheet, type Resource } from "../rules/derive";
import { rollDie } from "../rules/dice";
import {
  addPowerSurge, adjustResource, BARD, consumePreparedRoll, INSPIRATION_DICE, INTERVENTION, interventionRemaining,
  PORTENT, prepareRollResource, primaryResource, SURGE, WARD,
  PSI_RECOVERY, recordPortents, recoverPsionicDie, type ResourceEffects, type RollResource,
} from "../rules/resources";
import { economyBlocked, turnOf } from "../rules/turn";
import { blockedTurn, effectTime } from "../rules/vitals";
import { useCurrent, useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { Sheet as Modal } from "./common";
import { Art, itemArt } from "./Art";
import "./Resources.css";

type Props = { c: Character; sheet: Sheet };
const remaining = (r: Resource) => Math.max(0, r.max - r.used);
const slotId = (id: string) => id === "pact" || id.startsWith("slot:") || id.startsWith("created:");

export function resourceArt(id: string, c?: Character, sheet?: Sheet): string {
  if (id === "pact") return "resource:pact-magic";
  if (slotId(id)) return "resource:spell-slot";
  if (id === "ally") return "resource:" + BARD;
  if (id === "whispers") return "feature:soulknife-psionic-power#2";
  if (id.startsWith("hd:")) return dieArt(Number(id.slice(3)));
  if (id.startsWith("gear:charges:")) {
    const item = c?.inventory.find(it => it.uid === id.slice("gear:charges:".length));
    return item ? itemArt(item) : "";
  }
  if (id === REVELATION) {
    const form = c?.choices[REVELATION]?.[0];
    return form ? "resource:" + REVELATION + "/" + form : "";
  }
  if (id === "breath-weapon") {
    const breath = sheet?.breath ?? (c ? derive(c).breath : undefined);
    return breath?.type ? "resource:" + id + "/" + breath.type + "/" + breath.area.type : "";
  }
  if (id.startsWith("act:mystic-arcanum-")) {
    const spell = (sheet ?? (c ? derive(c) : undefined))?.racialSpells.find(rs => rs.resourceId === id);
    if (spell) return "spell:" + spell.spellId;
  }
  return "resource:" + id;
}

/** The drop measures a unit. The reference card uses the original Monk Ki illustration. */
function Marker({ art, ki, filled = true }: { art: string; ki: boolean; filled?: boolean }) {
  return <span className={"res-marker" + (filled ? "" : " res-spent")} aria-hidden="true">
    {ki ? <svg width="15" height="19" viewBox="0 0 16 20" focusable="false">
      <path fill={filled ? "currentColor" : "none"} fillRule="evenodd" stroke="currentColor" strokeWidth="1.2"
        d="M8 1C6 5 1 9 1 13a7 6.25 0 0 0 14 0C15 9 10 5 8 1Z"/>
      {filled && <path fill="var(--mobile-canvas)" d="M8 9C7 11 5.3 12 5.3 14a2.7 2.7 0 0 0 5.4 0C10.7 12 9 11 8 9Z"/>}
    </svg> : art && <Art art={art} size={18}/>}
  </span>;
}

export function ResourcePrice({ id, n = 1, c, sheet }: { id: string; n?: number; c?: Character; sheet?: Sheet }) {
  const active = useCurrent();
  const owner = c ?? active ?? undefined;
  const art = resourceArt(id, owner, sheet);
  const name = sheet?.resources.find(r => r.id === id)?.name ?? (id === "ki" ? "ци" : id === BARD ? "вдохновение барда" : undefined);
  if (!art) return <span>{id === REVELATION ? "Выберите откровение" : "Выберите предка"}</span>;
  return <span className="res-price" data-resource={id} aria-label={name ? n + " · " + name : undefined}>
    {n}<Marker art={art} ki={id === "ki"}/>
  </span>;
}

function resetText(r: Resource) {
  if (r.unlimited) return "Без ограничений";
  if (r.id === "arcane-recovery") return "Раз в день · в конце короткого отдыха";
  if (r.id === "spell-storing-item") return "До исчерпания или новой записи";
  if (r.id === "ki") return "Короткий или продолжительный отдых · 30 минут медитации";
  if (r.id === INTERVENTION) return "После успеха через 7 дней, после неудачи за продолжительный отдых";
  if (r.id === WARD) return "Ограждение I и выше · до продолжительного отдыха";
  if (r.id === SURGE) return "После продолжительного отдыха остаётся один. Короткий возвращает один при пустом запасе.";
  return r.reset === "short" ? "Короткий или продолжительный отдых" : "Продолжительный отдых";
}

function Scale({ r, art, full = false }: { r: Resource; art: string; full?: boolean }) {
  const left = remaining(r);
  if (r.unlimited) return <span className="res-count"><Art art={art} size={18}/>Без ограничений</span>;
  const pool = ["lay-on-hands", WARD].includes(r.id);
  const units = !pool && r.max <= 6;
  const bars = !pool && !units && r.max <= 100;
  return <>
    {r.die && <b className="res-die">{r.die}</b>}
    {units ? <span className="res-marks" aria-hidden="true">{Array.from({ length: r.max }, (_, i) =>
      <Marker key={i} art={art} ki={r.id === "ki"} filled={i < left}/>)}</span> :
      <span className="res-marks"><Marker art={art} ki={r.id === "ki"}/></span>}
    {pool && <span className="res-continuous" aria-hidden="true"><i style={{width: (r.max ? left / r.max * 100 : 0) + "%"}}/></span>}
    {bars && <span className={"res-bands" + (full ? " res-all" : "")} aria-hidden="true">
      {Array.from({ length: Math.ceil(r.max / 5) }, (_, group) =>
        <span className="res-band" key={group}>{Array.from({ length: Math.min(5, r.max - group * 5) }, (_, i) =>
          <i key={i} className={group * 5 + i < left ? "res-available" : undefined}/>)}</span>)}
    </span>}
    <b className="res-count">{left}/{r.max}</b>
  </>;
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
  return !id || row === id || (id === "slots" && slotId(row));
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
        const art = resourceArt(change.id, c);
        return <div className="res-change" key={change.id} data-resource={change.id}>
          {art && fileForArt(art) && <Art art={art} size={17}/>}
          <span>{change.name}</span>
          <b>{delta > 0 ? "+" : "−"}{Math.abs(delta)}</b>
          <span>{change.from} → {change.to}</span>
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
  if (!editing) return <button type="button" className="secondary" onClick={() => {
    setInput(String(remaining(r)));
    setError("");
    setEditing(true);
  }}>Исправить остаток вручную</button>;
  return <div className="res-adjust">
    <label>Осталось
      <input type="text" inputMode="numeric" value={input} onChange={e => setInput(e.target.value)} aria-invalid={!!invalid}/>
    </label>
    <div className="res-steps">
      <button className="secondary" aria-label="Уменьшить остаток" disabled={!!invalid || !Number(input)} onClick={() => setInput(String(Number(input) - 1))}>−</button>
      <button className="secondary" aria-label="Увеличить остаток" disabled={!!invalid || Number(input) >= r.max} onClick={() => setInput(String(Number(input) + 1))}>+</button>
    </div>
    <label>Причина поправки
      <input value={reason} maxLength={120} onChange={e => setReason(e.target.value)}/>
    </label>
    {(invalid || error) && <span role="alert">{invalid || error}</span>}
    <button className="primary" onClick={save} disabled={!!invalid || Number(input) === remaining(r)}>Сохранить</button>
    <button className="ghost" onClick={() => setEditing(false)}>Отмена</button>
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
    <div className="res-summary"><Scale r={r} art={art} full/></div>
    {!r.unlimited && <span>{resetText(r)}</span>}
    {r.note && r.id !== SURGE && <span>{r.note}</span>}
    {uncast && <span>Защита ещё не создана. Наложите заклинание школы Ограждения.</span>}
    {r.id === WARD && !uncast && !remaining(r) && <span>Защита истощена. Следующее Ограждение восстановит по 2 хита за уровень заклинания.</span>}
    {r.id === SURGE && !connected && <button className="secondary" disabled={!r.used}
      onClick={() => {
        if (tableActs()) return;
        useStore.getState().update(c.id, x => { addPowerSurge(x, sheet); }, "Прервано или рассеяно заклинание");
      }}>После успешного прерывания или рассеивания · +1</button>}
    {!!waiting && <div className="res-roll">
      <span>Помощь получена. Осталось {Math.ceil(Number(waiting) / 86400)} дн.</span>
      {!connected && (!calendar ? <button className="secondary" onClick={() => setCalendar(true)}>Сверить календарь с мастером</button> :
        <>
          <span>В игре прошло 7 дней с момента последней помощи?</span>
          <button className="primary" onClick={() => {
            if (tableActs()) return;
            useStore.getState().update(c.id, x => {
              if (!x.resourceEffects || x.resourceEffects.interventionUntil !== c.resourceEffects?.interventionUntil) return;
              delete x.resourceEffects.interventionUntil;
              delete x.used[INTERVENTION];
            }, "Прошло 7 дней · подтверждено с мастером");
          }}>Да, вернуть применение</button>
          <button className="ghost" onClick={() => setCalendar(false)}>Отмена</button>
        </>)}
    </div>}
    {r.id === BARD && c.resourceEffects?.granted?.filter(g => g.expires > (c.vitals?.elapsed ?? 0)).map(g =>
      <span key={g.target}>{g.target} · к{g.die} · {effectTime(g.expires - (c.vitals?.elapsed ?? 0))}</span>)}
    {r.id === PORTENT && !connected && <PortentOptions c={c} sheet={sheet} r={r}/>}
    {!connected && (r.id === "channel-divinity" || r.id === "channel-divinity-paladin") &&
      c.classes.some(x => x.classId === "paladin" && x.level >= 3) &&
      <PaladinChannel c={c} sheet={sheet} onClose={onClose}/>}
    {recovery && !connected && <>
      <button className="primary" disabled={!r.used || !remaining(recovery) || !!reason} onClick={recover}>▲ Вернуть одну кость</button>
      <span>{!remaining(recovery) ? "Снова после короткого отдыха" : !r.used ? "Все кости доступны" : reason || "Раз между отдыхами"}</span>
    </>}
    <ResourceHistory c={c} id={r.id}/>
    {!r.unlimited && r.id !== PORTENT && !uncast && !waiting &&
      <ManualAdjustment key={r.id + "/" + r.used + "/" + r.max} c={c} sheet={sheet} r={r}/>}
  </div>;
}

export function ResourceBar({ c, sheet, id, compact = false, detail = false }: Props & {id: string; compact?: boolean; detail?: boolean}) {
  const [open, setOpen] = useState(false);
  const r = sheet.resources.find(row => row.id === id);
  if (!r) return null;
  const art = resourceArt(id, c, sheet);
  if (!art) return <span className="res-choice">{id === REVELATION ? "Выберите откровение" : "Выберите предка"}</span>;
  const state = r.max === 1 ? remaining(r) ? "доступно" : "потрачено" : "";
  const source = sourceName(c, sheet, r);
  const uncast = id === WARD && !c.resourceEffects?.ward;
  const count = uncast ? "Не создана" : !r.unlimited && (remaining(r) + " из " + r.max);
  const label = [r.name, source, r.die, count, state, resetText(r), "Учёт и история"].filter(Boolean).join(" · ");
  const compactName: Record<string, string> = {
    "channel-divinity": "Канал", "channel-divinity-paladin": "Канал",
    "psi-warrior-psionic-dice": "Пси-воин", "soulknife-psionic-dice": "Клинок душ",
    "superiority-dice": "Превосходство", "arcane-archer-arcane-shot": "Выстрел",
  };
  return <>
    <button type="button" className={"res-bar" + (compact ? " res-compact" : "")} data-resource={id}
      aria-label={label} onClick={() => setOpen(true)}>
      <span>{compact ? compactName[id] ?? r.name : r.name}</span>
      {uncast ? <span className="res-count"><Art art={art} size={18}/>Не создана</span> :
        <span className="res-scale"><Scale art={art} r={r}/></span>}
      {detail && <small>{[source, !r.unlimited && resetText(r)].filter(Boolean).join(" · ")}</small>}
    </button>
    {open && <Modal open onClose={() => setOpen(false)} title={r.name} subtitle={source} art={art}>
      <ResourceDetails c={c} sheet={sheet} r={r} art={art} onClose={() => setOpen(false)}/>
    </Modal>}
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
      <button className="secondary" onClick={() => setValues(values.map(() => String(rollDie(20))))}>Бросить {r.max}к20</button>
      <button className="primary" onClick={save} disabled={!values.every(s => /^(?:[1-9]|1[0-9]|20)$/.test(s))}>Записать грани</button>
      {error && <span role="alert">{error}</span>}
    </> : <>
      <span>{blocked ? "Уже в этот ход" : "Заменить следующий к20 до броска"}</span>
      <div className="res-faces">{portents.map((p, index) => {
        const chosen = typeof pending === "object" && pending.index === index;
        return <button className="secondary" key={index} aria-pressed={chosen}
          disabled={p.spent || blocked} onClick={() => setPending(c, chosen ? undefined : { index, face: p.face })}>
          №{index + 1} · {p.face}{p.spent ? " · потрачено" : chosen ? " · выбрано" : ""}
        </button>;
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
    <button className="secondary" onClick={()=>settle(false)}>Успех · потратить кость</button>
    <button className="secondary" onClick={()=>settle(true)}>Провал · сохранить кость до прежнего срока</button>
  </div>;
}

function ReceiveGift({ c }: { c: Character }) {
  const [source, setSource] = useState("");
  const [die, setDie] = useState(8);
  const [unfailing, setUnfailing] = useState(false);
  const ally = c.resourceEffects?.ally;
  const left = ally ? ally.expires - (c.vitals?.elapsed ?? 0) : 0;
  const confirm = () => {
    if (tableActs() || !source.trim() || !INSPIRATION_DICE.includes(die)) return;
    useStore.getState().update(c.id, x => {
      const now = x.vitals?.elapsed ?? 0;
      if ((x.resourceEffects?.ally?.expires ?? 0) > now) return;
      (x.resourceEffects ??= {}).ally = { source: source.trim(), die, expires: now + 600 };
      if (unfailing && die >= 8) x.resourceEffects!.ally!.unfailing = true;
    }, "Вдохновение от союзника");
  };
  if (ally && left > 0) return <>
    <span>От союзника · {ally.source} · к{ally.die} · {effectTime(left)}</span>
    <GiftOutcome c={c}/>
  </>;
  return <details className="res-secondary">
    <summary><Art art={"resource:" + BARD} size={18}/>Получить кость союзника</summary>
    <label>Кто вдохновил<input value={source} maxLength={100} onChange={e => setSource(e.target.value)}/></label>
    <div className="res-faces">{INSPIRATION_DICE.map(n =>
      <button className="secondary" key={n} onClick={() => setDie(n)} aria-pressed={n === die}>к{n}</button>)}</div>
    {die >= 8 && <label><input type="checkbox" checked={unfailing} onChange={e=>setUnfailing(e.target.checked)}/>
      Коллегия красноречия 6+ · кость сохраняется при провале</label>}
    <button className="primary" disabled={!source.trim()} onClick={confirm}>Получить к{die} · 10 минут</button>
  </details>;
}

export function RollResourceControls({ c }: { c: Character }) {
  if (tableActs()) return null;
  const pending = c.resourceEffects?.pending;
  const sheet = derive(c);
  const portent = sheet.resources.find(r => r.id === PORTENT);
  return <div className="res-roll">
    {c.inspiration && <button type="button" className="secondary" aria-pressed={pending === "inspiration"}
      onClick={() => setPending(c, pending === "inspiration" ? undefined : "inspiration")}>
      <Art art="resource:inspiration" size={20}/>От мастера · преимущество
    </button>}
    {portent && <>
      <span className="res-title"><Art art="resource:divination-portent" size={24}/>Знамение</span>
      <PortentOptions c={c} sheet={sheet} r={portent}/>
    </>}
    {pending && <div role="status">
      Следующий к20 · {pending === "inspiration" ? "преимущество от мастера" : "Знамение №" + (pending.index + 1) + " · " + pending.face}
      <button className="ghost" onClick={() => setPending(c, undefined)}>Снять выбор</button>
    </div>}
    <ReceiveGift c={c}/>
  </div>;
}

export function AllyInspiration({ c, total, onBonus, applied }: {
  c: Character; total: number; onBonus: (value: number, source: string) => void; applied?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [info,setInfo] = useState(false);
  const press = usePress(()=>setOpen(!open),()=>setInfo(true));
  const gift = c.resourceEffects?.ally;
  if (tableActs() || !gift || gift.expires <= (c.vitals?.elapsed ?? 0)) return null;
  const label = "Вдохновение · " + gift.source + " · к" + gift.die;
  if (gift.result) return <GiftOutcome c={c}/>;
  if (applied?.includes(label)) return <span>Кость остаётся у вас ещё {effectTime(gift.expires - (c.vitals?.elapsed ?? 0))}.</span>;
  const spend = () => {
    if (tableActs()) return;
    let face = 0;
    useStore.getState().update(c.id, x => {
      const live = x.resourceEffects?.ally;
      if (!live || live.source !== gift.source || live.die !== gift.die || live.expires !== gift.expires ||
          live.expires <= (x.vitals?.elapsed ?? 0)) return;
      if (manual && (!/^\d+$/.test(manual) || Number(manual) < 1 || Number(manual) > gift.die)) return;
      face = manual ? Number(manual) : rollDie(gift.die);
      if (live.result) {face = 0; return;}
      if (live.unfailing) live.result = {before: total, face};
      else delete x.resourceEffects!.ally;
    }, label);
    if (face) onBonus(face, label);
    else useStore.getState().notify({ text: "Эта кость уже недоступна." });
  };
  return <div className="res-ally">
    <button className="secondary" aria-expanded={open} {...press}>
      <Art art={"resource:" + BARD} size={22}/>{label}
    </button>
    <Modal open={info} onClose={()=>setInfo(false)} art={"resource:" + BARD} title={label}>
      <p>Добавьте кость к атаке, проверке или спасброску после к20, до объявления исхода.
        Осталось {effectTime(gift.expires - (c.vitals?.elapsed ?? 0))}.</p>
      {gift.unfailing && <p>При провале кость можно использовать для другого броска до прежнего срока.</p>}
    </Modal>
    {open && <>
      <span>Добавьте к{gift.die} к результату {total} до объявления исхода. Осталось {effectTime(gift.expires - (c.vitals?.elapsed ?? 0))}.</span>
      <label>Если бросили сами, укажите грань
        <input inputMode="numeric" value={manual} maxLength={2} onChange={e => setManual(e.target.value)}/>
      </label>
      <button className="primary" onClick={spend}
        disabled={!!manual && (!/^\d+$/.test(manual) || Number(manual) < 1 || Number(manual) > gift.die)}>
        {manual ? "Добавить грань" : "Бросить и добавить к" + gift.die}
      </button>
      <button className="ghost" onClick={() => setOpen(false)}>Не применять</button>
    </>}
  </div>;
}
