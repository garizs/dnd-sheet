import { SystemSymbol } from "./library/SystemSymbol";
import { SystemMessage } from "./library/Notice";
import { Counter, TextField } from "./library/Fields";
import { IconButton } from "./library/Button";
import { paladinImmunity } from "../rules/profiles/paladin";
import { LightningAgain } from "./profiles/LightningAgain";
import { useState } from "react";
import { conditionById } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { abilityShort, type Sheet } from "../rules/derive";
import { setExhaustion } from "../rules/combat";
import { economyReason, spendEconomy, turnMut } from "../rules/turn";
import {
  activeEffects, effectTime, endSpellEffect, setManualCondition, type SpellEffect,
} from "../rules/vitals";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";
import { RulesText } from "./common";
import { ApplyButton, ConfirmButtons, MechanicCard, MechanicRow, type Fact } from "./library/Mechanics";
import { StatusGroup } from "./library/StatusGroup";
import { MoveMark, SpellRead } from "./tabs/SpellCard";
import "./Effects.css";

interface Props { c: Character; sheet: Sheet }

function conditionImmunity(c: Character, sheet: Sheet, id: string) {
  if ((id === "frightened" || id === "charmed") && c.toggles.rage &&
    sheet.features.some(({ feature }) => feature.id === "mindless-rage")) return "Бездумная ярость";
  if (id === "poisoned") {
    const feature = sheet.features.find(({ feature }) =>
      ["alchemist-chemical-mastery", "purity-of-body", "natures-ward"].includes(feature.id));
    if (feature) return feature.feature.name;
    const trait = sheet.traits.find(t => t.id === "poison-immunity");
    if (trait) return trait.name;
  }
  return paladinImmunity(c, id);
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

const effectsFor = (c: Character, id: string) => activeEffects(c).filter(e => e.condition === id);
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
    if (table?.project || on && conditionImmunity(c, sheet, id)) return openInfo(id);
    update(c.id, x => {
      setManualCondition(x, id, on);
      if (on && owner?.trim()) ((x.vitals ??= {}).sources ??= {})[id] = owner.trim();
      else if (x.vitals?.sources) delete x.vitals.sources[id];
    }, conditionName(id) + (on ? " · отмечено" : " · снято"));
  };
  const changeLevel = (n: number) => {
    if (table?.project) return;
    update(c.id, x => setExhaustion(x, sheet, n), "Истощение · " + n);
    setConfirmDeath(false);
  };
  const group = (active: boolean) => {
    const list = conditions.filter(cd => c.conditions.includes(cd.id) === active);
    if (!list.length) return null;
    return <div className="game-group">
      {list.map(cd => {
        const linked = effectsFor(c, cd.id);
        const desc = linked.map(e => cat.spells[e.id]?.name + " · " + effectTime(e.remaining));
        if (active && (!linked.length || c.vitals?.manual?.includes(cd.id))) desc.push(c.vitals?.sources?.[cd.id] || "Вручную");
        const immunity = conditionImmunity(c, sheet, cd.id);
        if (immunity) desc.push(active && immunity === "Бездумная ярость" ? "Подавлено до конца ярости" : immunity + " · иммунитет");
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
    {table?.project && <SystemMessage as="p" role="status">Состояния отмечает мастер. Положение лёжа меняется на панели хода.</SystemMessage>}
    {group(true)}
    <div className="game-group effect-fatigue">
      <MechanicRow kind="effect" art="condition:exhaustion" title="Истощение" detail={exhaustion[c.exhaustion]} onTap={() => openInfo("exhaustion")}
        onInfo={() => openInfo("exhaustion")} control={table?.project ? <b>{c.exhaustion}/6</b> :
          <Counter label="Уровень истощения" value={c.exhaustion} max={6} onChange={n => n === 6 ? setConfirmDeath(true) : changeLevel(n)} />} />
    </div>
    {confirmDeath && <div className="effect-confirm">
      <b>Шестой уровень истощения приводит к смерти.</b>
      <ConfirmButtons confirmFirst intent="danger" onConfirm={() => changeLevel(6)}
        onCancel={() => setConfirmDeath(false)}>Подтвердить 6-й уровень</ConfirmButtons>
    </div>}
    <h2 className="game-heading">Остальные состояния</h2>
    {group(false)}
    {reading && <MechanicCard kind="effect" mode="read" open title={conditionName(reading)} art={"condition:" + reading} onClose={() => read(undefined)}>
      {effects.map(e => <p key={e.id}>{cat.spells[e.id]?.name} · {effectTime(e.remaining)}</p>)}
      {reading === "exhaustion" && <ol>{exhaustion.slice(1).map((name, i) =>
        <li key={i}>{i < c.exhaustion ? <b>{name}</b> : name}</li>)}</ol>}
      <RulesText paras={conditionById[reading]?.desc} />
      {reading !== "exhaustion" && !table?.project && <>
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

export function ConditionsSummary({ c, sheet }: Props) {
  const [open, setOpen] = useState(false);
  const active = [...c.conditions, ...(c.exhaustion ? ["exhaustion"] : [])];
  if (!active.length && !open) return null;
  return <>
    <StatusGroup className="effect-summary" label="Действующие состояния" showNames onTap={() => setOpen(true)}
      states={active.map(id => {
        const suppressed = conditionImmunity(c, sheet, id) === "Бездумная ярость";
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
function modifier(e: SpellEffect) {
  if (e.id === "hex" && e.hexAbility) return [e.targetName, abilityShort(e.hexAbility)].filter(Boolean).join(" · ");
  if (e.detail) return e.detail;
  if (e.id === "call-lightning") return e.storm ? "Гроза" : "";
  if (e.target === "other") return e.targetName || "Другая цель";
  switch (e.id) {
    case "shield": return "+5 к КД";
    case "shield-of-faith": return "+2 к КД";
    case "mage-armor": return "13 + ЛОВ";
    case "fly": return "60 фт";
    case "haste": return "+2 к КД";
    default: return e.targetName;
  }
}

export function Effects({ c, sheet, concentration = false, onSpell }: Props & {
  concentration?: boolean; onSpell?: (spellId: string) => void;
}) {
  const [read, setRead] = useState<SpellEffect>();
  const [feature, setFeature] = useState<string>();
  const update = useStore(s => s.update);
  const table = useTable();
  const cat = catalogFor(c);
  const effects = activeEffects(c).filter(e => !!e.concentration === concentration);
  const features = concentration ? [] : c.vitals?.features ?? [];
  const selected = features.find(f => f.id === feature);
  const end = (e: SpellEffect) => {
    const name = e.featureName ?? cat.spells[e.id]?.name ?? e.id;
    if (table?.project && !e.concentration) return;
    update(c.id, x => {
      if (e.id === "mage-armor") {
        if (economyReason(x, "action")) return;
        spendEconomy(turnMut(x), "action", "Снять Доспехи мага");
      }
      if (table?.project) {
        x.concentration = null;
        delete x.concentrationSlot;
      } else endSpellEffect(x, e.id);
    }, "Завершено · " + name);
  };
  return <>
    {!concentration && <ConditionsSummary c={c} sheet={sheet} />}
    {!!effects.length && <div className="game-group">{effects.map(e => {
      const name = e.featureName ?? cat.spells[e.id]?.name ?? e.id;
      const pending = c.pendingSpell?.spellId === e.id && ["ready", "casting"].includes(c.pendingSpell.stage);
      const duration = pending ? c.pendingSpell?.stage === "ready" ? "Подготовлено" : "Наложение" :
        e.id === "shield" ? "До начала вашего хода" : effectTime(e.remaining);
      const flame = e.id === "produce-flame" && !pending && !!onSpell;
      const repeat = (e.id === "spiritual-weapon" || flame) && onSpell;
      const target = modifier(e);
      const facts:Fact[] = [concentration ? {kind:"concentration",text:"Концентрация · "+duration} : {kind:"duration",text:duration}];
      const shortTarget = target && e.target==="other" && e.id!=="web" && target.length < 14;
      if (!shortTarget && target && (e.id !== "web" || e.targetName)) {
        const kind = e.target === "other" ? "target" : e.id === "fly" ? "speed" : ["mage-armor","shield","shield-of-faith","haste"].includes(e.id) ? "armor" : "note";
        facts.push({kind,text:target});
      }
      const stop = concentration ? <IconButton className="effect-stop" aria-label={"Прервать концентрацию · " + name}
        onClick={() => end(e)}><SystemSymbol id="system:x" size={18}/></IconButton> :
        e.id === "mage-armor" && !table?.project ? <ApplyButton className="effect-dismiss" intent="secondary" disabled={!!economyReason(c, "action")}
          price={{kind:"action",text:""}} title={economyReason(c, "action") ?? "Действие"} onClick={() => end(e)}>Снять</ApplyButton> : null;
      return <MechanicRow key={e.id} kind="effect" placement="status" className="effect-row" mainClassName="effect-read"
        label={concentration ? ["Концентрация",duration,name,target].filter(Boolean).join(" · ") : undefined}
        title={name} art={e.featureName ? e.id : "spell:"+e.id} size={34} detail={facts}
        price={flame ? {kind:"action",text:"Метнуть"} : {kind:"next",text:shortTarget?target:undefined}}
        reason={flame ? economyReason(c,"action") : undefined}
        onTap={() => repeat ? onSpell("repeat:"+e.id) : setRead(e)} onInfo={() => setRead(e)}
        hideInfo control={stop}/>;
    })}</div>}
    {effects.filter(e => e.id === "call-lightning" && e.concentration && c.pendingSpell?.spellId !== e.id)
      .map(e => <LightningAgain key={e.id} c={c} sheet={sheet} effect={e}/>)}
    {!!features.length && <div className="game-group">{features.map(f => <MechanicRow key={f.id} kind="effect" placement="status" className="effect-row" mainClassName="effect-read"
      art={temporaryArt(f.id)} title={f.name} size={34}
      detail={[{kind:"duration",text:f.remaining===0?"До конца хода":f.remaining===6?"До начала вашего хода":effectTime(f.remaining)},f.detail]}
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
      footer={read.id === "hex" || read.id === "hunters-mark" ? <MoveMark c={c} id={read.id} /> : undefined} />}
  </>;
}
