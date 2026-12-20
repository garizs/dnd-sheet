import { paladinImmunity } from "../rules/profiles/paladin";
import { LightningAgain } from "./profiles/LightningAgain";
import { useState } from "react";
import { IconChevronRight, IconX } from "@tabler/icons-react";
import { conditionById } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { setExhaustion } from "../rules/combat";
import { economyReason, spendEconomy, turnMut } from "../rules/turn";
import {
  activeEffects, effectTime, endSpellEffect, setManualCondition, type SpellEffect,
} from "../rules/vitals";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";
import { Art } from "./Art";
import { Counter, RulesText, Sheet as Modal } from "./common";
import { GameRow } from "./GameRow";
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
        return <GameRow key={cd.id} art={linked.length ? "spell:" + linked[0].id : "condition:" + cd.id}
          title={cd.name} label={cd.name} muted={!!immunity} detail={desc.join(" · ") || undefined}
          price={active ? "✓" : undefined} selected={active}
          onTap={() => linked.length || (!active && needsSource) ? openInfo(cd.id) : change(cd.id, !active)}
          onInfo={() => openInfo(cd.id)} infoLabel={"О состоянии «" + cd.name + "»"} />;
      })}
    </div>;
  };
  return <Modal open title="Состояния" onClose={onClose} subtitle={`Скорость ${sheet.speed.value} фт · Хиты ${Math.min(c.hp.current, sheet.hpMax.value)}/${sheet.hpMax.value}`}>
    {table?.project && <p role="status">Состояния отмечает мастер. Положение лёжа меняется на панели хода.</p>}
    {group(true)}
    <div className="game-group effect-fatigue">
      <GameRow art="condition:exhaustion" title="Истощение" detail={exhaustion[c.exhaustion]} onTap={() => openInfo("exhaustion")}
        onInfo={() => openInfo("exhaustion")} control={table?.project ? <b>{c.exhaustion}/6</b> :
          <Counter value={c.exhaustion} max={6} onChange={n => n === 6 ? setConfirmDeath(true) : changeLevel(n)} />} />
    </div>
    {confirmDeath && <div className="effect-confirm">
      <b>Шестой уровень истощения приводит к смерти.</b>
      <button className="danger" onClick={() => changeLevel(6)}>Подтвердить 6-й уровень</button>
      <button onClick={() => setConfirmDeath(false)}>Отмена</button>
    </div>}
    <h2 className="game-heading">Остальные состояния</h2>
    {group(false)}
    {reading && <Modal open title={conditionName(reading)} art={"condition:" + reading} onClose={() => read(undefined)}>
      {effects.map(e => <p key={e.id}>{cat.spells[e.id]?.name} · {effectTime(e.remaining)}</p>)}
      {reading === "exhaustion" && <ol>{exhaustion.slice(1).map((name, i) =>
        <li key={i}>{i < c.exhaustion ? <b>{name}</b> : name}</li>)}</ol>}
      <RulesText paras={conditionById[reading]?.desc} />
      {reading !== "exhaustion" && !table?.project && <>
        {conditionImmunity(c, sheet, reading) && <p>{conditionImmunity(c, sheet, reading)} · иммунитет</p>}
        <label className="effect-origin">Источник
          <input value={source} placeholder="Имя существа или эффекта" maxLength={96} onChange={e => setSource(e.target.value)} />
        </label>
        <div className="effect-choices">
          {manual && <button className="secondary" onClick={() => { change(reading, false); read(undefined); }}>Снять ручную отметку</button>}
          <button className="primary" disabled={!!conditionImmunity(c, sheet, reading)} onClick={() => { change(reading, true, source); read(undefined); }}>{manual ? "Сохранить источник" : "Отметить вручную"}</button>
        </div>
      </>}
    </Modal>}
  </Modal>;
}

export function ConditionsSummary({ c, sheet }: Props) {
  const [open, setOpen] = useState(false);
  const active = [...c.conditions, ...(c.exhaustion ? ["exhaustion"] : [])];
  if (!active.length && !open) return null;
  return <>
    <button className="effect-summary" onClick={() => setOpen(true)} aria-label="Действующие состояния">
      {active.map(id => <span key={id}><Art art={"condition:" + id} size={25} />{conditionName(id)}{id === "exhaustion" ? " " + c.exhaustion :
        conditionImmunity(c, sheet, id) === "Бездумная ярость" ? " · подавлено до конца ярости" : ""}</span>)}
      <strong>Скорость {sheet.speed.value} фт</strong>
    </button>
    {open && <ConditionsDialog c={c} sheet={sheet} onClose={() => setOpen(false)} />}
  </>;
}

function temporaryArt(id: string) {
  const [base] = id.split("#");
  const perTarget = base === "spores-fungal-infestation" || base === "path-of-wild-magic-bolstering-magic";
  return "feature:" + (perTarget ? base : id);
}
function modifier(e: SpellEffect) {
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
    {effects.map(e => {
      const name = e.featureName ?? cat.spells[e.id]?.name ?? e.id;
      const pending = c.pendingSpell?.spellId === e.id && ["ready", "casting"].includes(c.pendingSpell.stage);
      const duration = pending ? c.pendingSpell?.stage === "ready" ? "Подготовлено" : "Наложение" :
        e.id === "shield" ? "До начала вашего хода" : effectTime(e.remaining);
      const title = concentration ? "Концентрация" : name;
      const repeat = e.id === "spiritual-weapon" && onSpell;
      return <div className="effect-row" key={e.id}>
        <button type="button" className="effect-read" onClick={() => repeat ? onSpell("repeat:" + e.id) : setRead(e)}>
          <Art art={e.featureName ? e.id : "spell:" + e.id} size={34} />
          <span className="effect-text">
            {concentration ? <><small>{title} · {duration}</small><b>{name}</b></> :
              <><b>{name}</b><small>{duration}</small></>}
          </span>
          {modifier(e) && (e.id !== "web" || e.targetName) && <strong>{modifier(e)}</strong>}
          <IconChevronRight size={16} aria-hidden />
        </button>
        {concentration && <button className="effect-stop" aria-label={"Прервать концентрацию · " + name} onClick={() => end(e)}><IconX size={18} aria-hidden /></button>}
        {e.id === "mage-armor" && !table?.project && <button className="effect-dismiss" disabled={!!economyReason(c, "action")}
          title={economyReason(c, "action") ?? "Действие"} onClick={() => end(e)}>● Снять</button>}
      </div>;
    })}
    {effects.filter(e => e.id === "call-lightning" && e.concentration && c.pendingSpell?.spellId !== e.id)
      .map(e => <LightningAgain key={e.id} c={c} sheet={sheet} effect={e}/>)}
    {features.map(f => <div className="effect-row" key={f.id}>
      <button className="effect-read" onClick={() => setFeature(f.id)}>
        <Art art={temporaryArt(f.id)} size={34} />
        <span className="effect-text"><b>{f.name}</b><small>{f.remaining === 0 ? "До конца хода" : f.remaining === 6 ? "До начала вашего хода" : effectTime(f.remaining)}</small></span>
        {f.detail && <strong>{f.detail}</strong>}
        <IconChevronRight size={16} aria-hidden />
      </button>
    </div>)}
    {selected && <Modal open title={selected.name} art={temporaryArt(selected.id)} onClose={() => setFeature(undefined)}>
      {selected.detail && <p>{selected.detail}</p>}
      <RulesText paras={cat.features[selected.id.split("#")[0]]?.desc} />
      {(selected.id.startsWith("spores-fungal-infestation#") || selected.id === "wild-companion") &&
        <button className="secondary" onClick={() => {
          update(c.id, x => {
            if (x.vitals?.features) x.vitals.features = x.vitals.features.filter(e => e.id !== selected.id);
          }, "Завершено · " + selected.name);
          setFeature(undefined);
        }}>Отметить исчезновение</button>}
    </Modal>}
    {read?.featureName && <Modal open title={read.featureName} art={read.id} subtitle={effectTime(read.remaining)} onClose={() => setRead(undefined)}>
      {read.detail && <p>{read.detail}</p>}
      <RulesText paras={cat.features[read.id.replace(/^feature:/, "").split("#")[0]]?.desc}/>
    </Modal>}
    {read && !read.featureName && <SpellRead c={c} id={read.id} slot={read.slot} classId={read.classId} onClose={() => setRead(undefined)}
      footer={read.id === "hex" || read.id === "hunters-mark" ? <MoveMark c={c} id={read.id} /> : undefined} />}
  </>;
}
