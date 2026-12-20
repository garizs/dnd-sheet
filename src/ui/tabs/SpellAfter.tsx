import { ApplyButton, Facts } from "../library/Mechanics";
import { BardAfterSpell } from "../profiles/bard.profile";
import { useState } from "react";
import type { SpellDraft } from "../../rules/spellAction";
import { snapshot, spellResult, spellVerdict } from "./spellRoll";
import { knownMeta, availablePoints, sorcery, adept, pointsCost } from "../../rules/spellAction";
import { spendResources, usePowerSurge } from "../../rules/resources";
import { physicalDamage, physicalReroll, type PhysicalDie } from "../../rules/spellReroll";
import { rollDie } from "../../rules/dice";
import { useStore, type RollResult } from "../../state/store";
import { PowerReroll, SpellPower } from "./SpellPower";
import type { Hero } from "./SpellView";
import styles from "./Spells.module.css";

export type SpellAfterData = SpellDraft;

export function SpellAfter({ c, sheet, roll }: Hero & { roll: RollResult }) {
  const [selected, choose] = useState<number[]>([]);
  const [manual, setManual] = useState<PhysicalDie[]>([]);
  const [from, setFrom] = useState(sorcery);
  const [open, show] = useState(false);
  const d = roll.spellAfter;
  if (!d) return null;
  if (roll.followUp) return knownMeta(c, sheet, "seeking") && !d.metamagicUsed?.includes("seeking")
    ? <PowerReroll c={c} sheet={sheet} roll={roll} seeking/> : null;
  const bard = d.classId === "bard" ? <BardAfterSpell c={c} sheet={sheet} roll={roll}/> : null;
  const physical = !roll.faces?.length ? physicalDamage(roll.dice) : undefined;
  if (!roll.faces?.length && !physical) return bard;
  const r = spellResult(c, d);
  const attack = r.effects.find(e => e.kind === "damage");
  if (!attack) return bard;
  const empowered = knownMeta(c, sheet, "empowered") && !d.metamagicUsed?.includes("empowered") && !roll.applied?.includes("empowered");
  const surge = d.classId === "wizard" && sheet.features.some(f => f.feature.id === "war-magic-power-surge") && !roll.applied?.includes("power-surge");
  if (!empowered && !surge) return bard;
  const max = Math.max(1, sheet.mods.cha);
  const entered = physical && physicalReroll(physical, roll.total, manual, max);
  const left = physical && Array.from(physical.counts).filter(([d, n]) => manual.filter(m => m.sides === d).length < n);
  const pts = availablePoints(sheet, sorcery);
  const add = availablePoints(sheet, adept);
  const pool = !pts && add ? adept : from;
  const change = (kind: "empowered" | "power-surge") => {
    const store = useStore.getState();
    const current = store.lastRoll;
    if (store.chars[c.id] !== c || !current || current.id !== roll.id || current.applied?.includes(kind) || current !== roll) return;
    const faces = (current.faces ?? []).map(f => ({ ...f }));
    let delta = 0;
    const groups = current.groups?.map(g => ({...g}));
    const changes: string[] = [];
    let paid = false;
    const empower = kind === "empowered";
    if (empower && (physical ? !entered : !selected.length || selected.length > max || selected.some(i => !faces[i]))) return;
    store.update(c.id, x => {
      if (empower) {
        paid = spendResources(x, sheet, pointsCost(1, pool === adept ? 1 : 0));
        if (paid && entered) {
          delta = entered.delta;
          changes.push(...entered.changes);
        } else if (paid) for (const i of selected) {
          const old = faces[i].v;
          faces[i].v = rollDie(faces[i].d);
          const change = faces[i].v - old;
          delta += change;
          changes.push(old + " → " + faces[i].v);
          let offset = i;
          for (const group of groups ?? []) {
            if (offset < group.count) { group.total += change; break; }
            offset -= group.count;
          }
        }
        if (paid && x.pendingSpell?.last?.id === current.id) (x.pendingSpell.metamagicUsed ??= []).push("empowered");
      } else {
        delta = usePowerSurge(x, sheet);
        paid = delta > 0;
      }
    }, empower ? "Усиленное заклинание" : "Всплеск мощи");
    if (!paid) return;
    const total = current.total + delta;
    const updated = { ...current, total, faces: physical ? undefined : faces, groups, applied: [...(current.applied ?? []), kind],
      parts: [...current.parts, { label: empower ? "Усиленное · " + changes.join(", ") : "Всплеск мощи · силовым полем", value: delta }],
      dice: current.dice + (empower && !physical ? " → " + faces.map(f => f.v).join(", ") : delta < 0 ? " − " + -delta : " + " + delta),
      note: physical && empower ? [current.note, "Усиленное · " + changes.join(", ")].filter(Boolean).join(" · ") : current.note,
      verdict: current.describe?.(total) ?? spellVerdict(r, d, total, r.save?.success === "half") };
    useStore.setState(state => {
      const hero = state.chars[c.id];
      const p = hero.pendingSpell;
      const chars = p?.last?.id === updated.id
        ? { ...state.chars, [c.id]: { ...hero, pendingSpell: { ...p, last: snapshot(updated) } } }
        : state.chars;
      return { chars, lastRoll: updated, history: state.history.map(e => e.id === updated.id ? updated : e) };
    });
    choose([]);
  };
  return <div>
    {bard}
    {empowered && <SpellPower c={c} sheet={sheet} id="metamagic-empowered-spell" name="Усиленное заклинание"
      resource={pool} price={1} selected={open} onClick={() => show(!open)} reason={!pts && !add ? "Не хватает единиц" : undefined}/>}
    {empowered && open && <div className={styles.pending} data-reroll="empowered">
      <p>Выберите до {max} костей урона. Новые результаты обязательны.</p>
      {physical && left ? <>
        {manual.map((die,i) => <div key={i} className={styles.physicalPair}>
          <Facts items={{kind:"die",die:die.sides}} />
          {(["before","after"] as const).map(key => <label key={key}>{key === "before" ? "Было" : "Стало"}
            <input aria-label={(key === "before" ? "Исходная грань " : "Новая грань ") + (i+1)} inputMode="numeric"
              value={die[key]} maxLength={4} onChange={e => setManual(manual.map((v,n) => n === i ? {...v, [key]:e.target.value} : v))}/>
          </label>)}
          <button className="ghost" aria-label={"Убрать кость " + (i+1)} onClick={() => setManual(manual.filter((_,n) => n !== i))}>×</button>
        </div>)}
        {manual.length < max && <div className={styles.choices}>{left.map(([sides]) => <button key={sides} onClick={() =>
          setManual([...manual, {sides, before:"", after:""}])}>Добавить <Facts items={{kind:"die",die:sides}} /></button>)}</div>}
        {entered ? <p>Новый итог {roll.total + entered.delta}</p> : !!manual.length && <p>Сверьте грани с исходной суммой и размером костей.</p>}
      </> : <div className={styles.reroll}>{roll.faces?.map((f, i) => <button key={i} aria-pressed={selected.includes(i)}
        disabled={!selected.includes(i) && selected.length >= max}
        onClick={() => choose(selected.includes(i) ? selected.filter(v => v !== i) : [...selected,i])}>
        {f.v}</button>)}</div>}
      {add > 0 && pts > 0 && <select aria-label="Источник единицы" value={pool} onChange={e => setFrom(e.target.value)}>
        <option value={sorcery}>Класс · {pts}</option><option value={adept}>Адепт · {add}</option></select>}
      <ApplyButton intent="secondary" price={{kind:"resource",id:pool,c,sheet}} aria-label={(physical ? "Принять" : "Перебросить") + " · 1 единица"} disabled={(physical ? !entered : !selected.length) || pts + add < 1} onClick={() => change("empowered")}>{physical ? "Принять" : "Перебросить"}</ApplyButton>
      <ApplyButton intent="secondary" onClick={() => { show(false); choose([]); setManual([]); }}>Отменить переброс</ApplyButton>
    </div>}
    {surge && <ApplyButton intent="secondary" aria-label="Всплеск мощи" onClick={() => change("power-surge")}>Всплеск мощи</ApplyButton>}
  </div>;
}
