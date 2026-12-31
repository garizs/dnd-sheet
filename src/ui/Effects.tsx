import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { Counter, TextField } from "@garizs/dnd-ui/Fields";
import { IconButton } from "@garizs/dnd-ui/Button";
import { isExhaustion } from "@garizs/dnd-core/data/states";
import { protectedFrom, receivedChoices } from "@garizs/dnd-core/engine/heroRead";
import { decide } from "../table/personalFight";
import { useState } from "react";
import { effectLines, effectSigns } from "@garizs/dnd-core/influence";
import type { ActiveEffect, Condition } from "@garizs/dnd-core/mechanic";
import { conditionById } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { abilityShort, type Sheet } from "../rules/derive";
import { endReceived, heroEffects, receivedSeconds } from "../rules/heroEffects";
import { endHold } from "./endHold";
import {
  heldSpells, effectTime, setManualCondition, type HeldSpell,
} from "../rules/vitals";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";
import { RulesText } from "./common";
import { ApplyButton, ConfirmButtons, MechanicCard, MechanicRow, type Fact } from "@garizs/dnd-ui/Mechanics";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { StatusGroup } from "@garizs/dnd-ui/StatusGroup";
import { SpellRead } from "./tabs/SpellCard";
import "./Effects.css";

interface Props { c: Character; sheet: Sheet }
/** Why nothing is marked by hand at the table. An ability of the hero does it with its own card. */
export const STATES_BY_MASTER = "Состояния отмечает мастер, снять их может и ваше умение. Лечь и встать в бою можно на карте.";

function conditionImmunity(c: Character, sheet: Sheet, id: string) {
  return protectedFrom(sheet, id);
}
const exhaustion = [
  "Без штрафов",
  "Помеха проверкам характеристик",
  "Скорость уменьшена вдвое",
  "Помеха атакам и спасброскам",
  "Максимум хитов уменьшен вдвое",
  "Скорость 0",
  "Смерть",
];

const effectsFor = (c: Character, id: string) => heldSpells(c).filter(e => e.condition === id);
const conditionName = (id: string) => conditionById[id]?.name ?? id;

export function ConditionsDialog({ c, sheet, onClose }: Props & { onClose: () => void }) {
  const [reading, read] = useState<string>();
  const [source, setSource] = useState("");
  const [confirmDeath, setConfirmDeath] = useState(false);
  const table = useTable();
  const update = useStore(s => s.update);
  const cat = catalogFor(c);
  const conditions = cat.ref.conditions.filter(o => o.id !== "exhaustion");
  const effects = reading ? effectsFor(c, reading) : [];
  const manual = reading && (c.vitals?.manual?.includes(reading) || (!effects.length && c.conditions.includes(reading)));
  const openInfo = (id: string) => {
    setSource(c.vitals?.sources?.[id] ?? "");
    read(id);
  };
  const change = (id: string, on: boolean, owner?: string) => {
    if (table?.seated || on && conditionImmunity(c, sheet, id)) return openInfo(id);
    update(c.id, x => {
      if (x.personal?.state) {
        const keys = x.personal.state.active.filter(a => a.bearer === "self" && a.ref === "effect:" + id).map(a => a.key);
        if (on || keys.length) {
          const problem = decide(x, { type: "manual", actor: "self", change: on
            ? { op: "apply", ref: "effect:" + id } : { op: "end", keys } });
          if (problem) return problem;
        }
      }
      setManualCondition(x, id, on);
      if (on && owner?.trim()) ((x.vitals ??= {}).sources ??= {})[id] = owner.trim();
      else if (x.vitals?.sources) delete x.vitals.sources[id];
    }, conditionName(id) + (on ? " · отмечено" : " · снято"));
  };
  const changeLevel = (n: number) => {
    if (table?.seated) return;
    update(c.id, x => decide(x, { type: "manual", actor: "self", change: { op: "exhaustion", level: n } }), "Истощение · " + n);
    setConfirmDeath(false);
  };
  /** At the table: whose effects hold the state. The mark of the GM has no owner. */
  const marked = (id: string) => {
    const from = (c.vitals?.active ?? []).filter(e => e.conditions.includes(id as Condition)).map(e => e.from ?? "Отметил мастер");
    return [[...new Set(from)].join(", ") || "Отметил мастер"];
  };
  const group = (active: boolean) => {
    const list = conditions.filter(cd => c.conditions.includes(cd.id) === active);
    if (!list.length) return null;
    return <div className="game-group">
      {list.map(cd => {
        const linked = effectsFor(c, cd.id);
        const desc = linked.map(e => cat.spells[e.id]?.name + " · " + effectTime(e.remaining));
        if (active && (!linked.length || c.vitals?.manual?.includes(cd.id))) desc.push(...(table?.seated ? marked(cd.id) : [c.vitals?.sources?.[cd.id] || "Вручную"]));
        const immunity = conditionImmunity(c, sheet, cd.id);
        if (immunity) desc.push(immunity);
        const needsSource = ["charmed", "frightened"].includes(cd.id);
        return <MechanicRow kind="effect" key={cd.id} art={linked.length ? "spell:" + linked[0].id : "condition:" + cd.id}
          title={cd.name} label={cd.name} muted={!!immunity} detail={desc.join(" · ") || undefined}
          price={active && {kind:"selected"}} selected={active}
          onTap={() => linked.length || (!active && needsSource) ? openInfo(cd.id) : change(cd.id, !active)}
          onInfo={() => openInfo(cd.id)} infoLabel={"О состоянии «" + cd.name + "»"} />;
      })}
    </div>;
  };
  const form = c.vitals?.form;
  const max = form?.max ?? sheet.hpMax.value;
  return <MechanicCard kind="effect" mode="edit" open title="Состояния" onClose={onClose}
    detail={[form?.name,{kind:"speed",text:"Скорость "+sheet.speed.value+" фт"},"Хиты",
      {kind:"price",price:{kind:"stock",left:form?.current ?? c.hp.current,max}}]}>
    {table?.seated && <SystemMessage as="p" role="status">{STATES_BY_MASTER}</SystemMessage>}
    {group(true)}
    <div className="game-group effect-fatigue">
      <MechanicRow kind="effect" art="condition:exhaustion" title="Истощение" detail={exhaustion[c.exhaustion]} onTap={() => openInfo("exhaustion")}
        onInfo={() => openInfo("exhaustion")} control={table?.seated ? <b>{c.exhaustion}/6</b> :
          <Counter label="Уровень истощения" value={c.exhaustion} max={6} onChange={n => n === 6 ? setConfirmDeath(true) : changeLevel(n)} />} />
    </div>
    {confirmDeath && <div className="effect-confirm">
      <b>Шестой уровень истощения приводит к смерти.</b>
      <ConfirmButtons confirmFirst intent="danger" onConfirm={() => changeLevel(6)}
        onCancel={() => setConfirmDeath(false)}>Подтвердить 6-й уровень</ConfirmButtons>
    </div>}
    {!table?.seated && <ReceiveEffect c={c} sheet={sheet} />}
    <h2 className="game-heading effect-heading">Остальные состояния</h2>
    {group(false)}
    {reading && <MechanicCard kind="effect" mode="read" open title={conditionName(reading)} art={"condition:" + reading} onClose={() => read(undefined)}>
      {effects.map(e => <p key={e.id}>{cat.spells[e.id]?.name} · {effectTime(e.remaining)}</p>)}
      {reading === "exhaustion" && <ol>{exhaustion.slice(1).map((name, i) =>
        <li key={i}>{i < c.exhaustion ? <b>{name}</b> : name}</li>)}</ol>}
      <RulesText paras={conditionById[reading]?.desc} />
      {reading !== "exhaustion" && !table?.seated && <>
        {conditionImmunity(c, sheet, reading) && <p>{conditionImmunity(c, sheet, reading)} · иммунитет</p>}
        <label className="effect-origin">Источник
          <TextField value={source} placeholder="Имя существа или эффекта" maxLength={96} onValueChange={setSource} />
        </label>
        <div className="effect-choices">
          {manual && <ApplyButton intent="secondary" onClick={() => { change(reading, false); read(undefined); }}>Снять ручную отметку</ApplyButton>}
          <ApplyButton disabled={!!conditionImmunity(c, sheet, reading)} onClick={() => { change(reading, true, source); read(undefined); }}>{manual ? "Сохранить источник" : "Отметить вручную"}</ApplyButton>
        </div>
      </>}
    </MechanicCard>}
  </MechanicCard>;
}

/** A spell of another creature. The hero needs neither its class nor a slot. */
function ReceiveEffect({ c, sheet }: Props) {
  const [show, open] = useState(false);
  const choices = show ? receivedChoices(sheet) : [];
  return <Disclosure className="effect-receive" open={show} onToggle={e => open(e.currentTarget.open)}>
    <DisclosureSummary>Наложили другие</DisclosureSummary>
    <div className="game-group">{choices.map(({ key, name, art, op }) =>
      <MechanicRow key={key} kind="effect" art={art} title={name} label={"Получить · " + name}
        onTap={() => useStore.getState().update(c.id, x =>
          decide(x, { type: "manual", actor: "self", change: op }), name)} />)}
    </div>
  </Disclosure>;
}

/** Everything others have cast on the hero: what it does, by whom and for how long. */
function ReceivedEffects({ c }: { c: Character }) {
  const seated = useTable()?.seated;
  const [read, setRead] = useState<ActiveEffect>();
  const list = c.personal?.state && !seated ? heroEffects(c).filter(e =>
    !isExhaustion(e) && !e.art?.startsWith("condition:") && !e.concentration) : c.vitals?.active ?? [];
  /** A bare condition is called by its own name: there is no need to say it twice. */
  const lines = (e: ActiveEffect) => effectLines(e).filter(line => line !== e.name);
  const time = (e: ActiveEffect) => { const left = receivedSeconds(c, e); return e.until.some(u => "edge" in u) ? "До конца следующего хода" : effectTime(left); };
  if (!list.length) return null;
  return <div className="game-group">{list.map(e => <MechanicRow key={e.uid} kind="effect" placement="status" className="effect-row" mainClassName="effect-read"
    art={e.art} title={e.name} size={34} detail={[{kind:"duration",text:time(e)}, ...effectSigns(e, true).filter(sign => sign.say !== e.name).map(sign => ({ kind: "sign", sign }) as const), e.from]}
    price={{kind:"next"}} onTap={() => setRead(e)} onInfo={() => setRead(e)} hideInfo
    control={!seated && <IconButton className="effect-stop" aria-label={"Снять · " + e.name} onClick={() => useStore.getState().update(c.id, x => x.personal?.state ?
      decide(x, { type: "manual", actor: "self", change: { op: "end", keys: [e.uid] } }) : endReceived(x, e.uid), "Завершено · " + e.name)}>
      <SystemSymbol id="system:x" size={18}/></IconButton>}/>)}
    {read && (read.rule && catalogFor(c).spells[read.rule] ? <SpellRead c={c} id={read.rule} slot={read.power} onClose={() => setRead(undefined)}/> :
      <MechanicCard kind="effect" mode="read" open title={read.name} art={read.art} onClose={() => setRead(undefined)}>{lines(read).map(line => <p key={line}>{line}</p>)}
        {read.from && <p>От кого: {read.from}</p>}
        {read.conditions.map(id => <RulesText key={id} paras={conditionById[id]?.desc}/>)}
        {seated && <p>{STATES_BY_MASTER}</p>}</MechanicCard>)}
  </div>;
}

export function ConditionsSummary({ c, sheet }: Props) {
  const [open, setOpen] = useState(false);
  const active = [...c.conditions, ...(c.exhaustion ? ["exhaustion"] : [])];
  if (!active.length && !open) return null;
  return <>
    <StatusGroup className="effect-summary" label="Действующие состояния" showNames onTap={() => setOpen(true)}
      states={active.map(id => {
        const suppressed = conditionImmunity(c, sheet, id);
        return {art:"condition:"+id, title:conditionName(id)+(id === "exhaustion" ? " "+c.exhaustion :
          suppressed ? " · подавлено до конца ярости" : ""), reason:suppressed ? "Бездумная ярость" : undefined};
      })}
      detail={{kind:"speed",text:"Скорость "+sheet.speed.value+" фт"}}/>
    {open && <ConditionsDialog c={c} sheet={sheet} onClose={() => setOpen(false)} />}
  </>;
}

function temporaryArt(id: string) {
  const [base] = id.split("#");
  const perTarget = base === "spores-fungal-infestation" || base === "path-of-wild-magic-bolstering-magic";
  return "feature:" + (perTarget ? base : id);
}
function modifier(c: Character, e: HeldSpell) {
  if (e.hexAbility) return [e.targetName, abilityShort(e.hexAbility)].filter(Boolean).join(" · ");
  if (e.detail) return e.detail;
  if (e.storm) return "Гроза";
  if (e.target === "other") return e.targetName || "Другая цель";
  const rule = heroEffects(c).find(x => x.rule === e.id && x.uid !== x.concentration);
  return rule && effectLines(rule).join(" · ") || e.targetName;
}

export function Effects({ c, sheet, concentration = false }: Props & {
  concentration?: boolean; onSpell?: (spellId: string) => void;
}) {
  const [read, setRead] = useState<HeldSpell>();
  const [feature, setFeature] = useState<string>();
  const update = useStore(s => s.update);
  const cat = catalogFor(c);
  const effects = heldSpells(c).filter(e => !!e.concentration === concentration);
  const features = concentration ? [] : c.vitals?.features ?? [];
  const selected = features.find(f => f.id === feature);
  const end = (e: HeldSpell) => {
    const name = e.featureName ?? cat.spells[e.id]?.name ?? e.id;
    if (e.concentration) return endHold(c, e.id, "Завершено · " + name);
  };
  return <>
    {!concentration && <ConditionsSummary c={c} sheet={sheet} />}
    {!concentration && <ReceivedEffects c={c} />}
    {!!effects.length && <div className="game-group">{effects.map(e => {
      const name = e.featureName ?? cat.spells[e.id]?.name ?? e.id;
      const pending = c.pendingSpell?.spellId === e.id && ["ready", "casting"].includes(c.pendingSpell.stage);
      const duration = pending ? c.pendingSpell?.stage === "ready" ? "Подготовлено" : "Наложение" :
        e.id === "shield" ? "До начала вашего хода" : effectTime(e.remaining);
      const target = modifier(c, e);
      const facts:Fact[] = [concentration ? {kind:"concentration",text:"Концентрация · "+duration} : {kind:"duration",text:duration}];
      const shortTarget = target && e.target==="other" && e.id!=="web" && target.length < 14;
      if (!shortTarget && target && (e.id !== "web" || e.targetName)) {
        const kind = e.target === "other" ? "target" : "note";
        facts.push({kind,text:target});
      }
      const stop = concentration ? <IconButton className="effect-stop" aria-label={"Прервать концентрацию · " + name}
        onClick={() => end(e)}><SystemSymbol id="system:x" size={18}/></IconButton> :
        null;
      return <MechanicRow key={e.id} kind="effect" placement="status" className="effect-row" mainClassName="effect-read"
        label={concentration ? ["Концентрация",duration,name,target].filter(Boolean).join(" · ") : undefined}
        title={name} art={e.featureName ? e.id : "spell:"+e.id} size={34} detail={facts}
        price={{kind:"next",text:shortTarget?target:undefined}}
        onTap={() => setRead(e)} onInfo={() => setRead(e)}
        hideInfo control={stop}/>;
    })}</div>}
    {!!features.length && <div className="game-group">{features.map(f => <MechanicRow key={f.id} kind="effect" placement="status" className="effect-row" mainClassName="effect-read"
      art={temporaryArt(f.id)} title={f.name} size={34}
      detail={[{kind:"duration",text:f.remaining === 0 ? "До конца хода" : f.thisRound ? "До начала вашего хода" : effectTime(f.remaining, !!c.fight)},f.detail]}
      price={{kind:"next"}} onTap={() => setFeature(f.id)} onInfo={() => setFeature(f.id)} hideInfo/>)}</div>}
    {selected && <MechanicCard kind="effect" mode="read" open title={selected.name} art={temporaryArt(selected.id)} onClose={() => setFeature(undefined)}>
      {selected.detail && <p>{selected.detail}</p>}
      <RulesText paras={cat.features[selected.id.split("#")[0]]?.desc} />
      {(selected.id.startsWith("spores-fungal-infestation#") || selected.id === "wild-companion") &&
        <ApplyButton intent="secondary" onClick={() => {
          update(c.id, x => {
            if (x.vitals?.features) x.vitals.features = x.vitals.features.filter(e => e.id !== selected.id);
          }, "Завершено · " + selected.name);
          setFeature(undefined);
        }}>Отметить исчезновение</ApplyButton>}
    </MechanicCard>}
    {read?.featureName && <MechanicCard kind="effect" mode="read" open title={read.featureName} art={read.id} subtitle={effectTime(read.remaining)} onClose={() => setRead(undefined)}>
      {read.detail && <p>{read.detail}</p>}
      <RulesText paras={cat.features[read.id.replace(/^feature:/, "").split("#")[0]]?.desc}/>
    </MechanicCard>}
    {read && !read.featureName && <SpellRead c={c} id={read.id} slot={read.slot} classId={read.classId} onClose={() => setRead(undefined)}
       />}
  </>;
}
