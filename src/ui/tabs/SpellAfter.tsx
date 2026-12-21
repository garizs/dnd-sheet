import { SystemSymbol } from "../library/SystemSymbol";
import { NumericField, SelectField } from "../library/Fields";
import { Button, IconButton } from "../library/Button";
import { ApplyButton, Facts, MechanicRow } from "../library/Mechanics";
import { FacePicker } from "../library/DiceControls";
import { BardAfterSpell } from "../profiles/bard.profile";
import { useState } from "react";
import type { SpellDraft } from "../../rules/spellAction";
import { snapshot, spellResult, spellVerdict } from "./spellRoll";
import { knownMeta, availablePoints, sorcery, adept, pointsCost } from "../../rules/spellAction";
import { powerSurgeAmount, spendResources, SURGE, usePowerSurge } from "../../rules/resources";
import { physicalDamage, physicalReroll, type PhysicalDie } from "../../rules/spellReroll";
import { turnOf } from "../../rules/turn";
import { damageLabel } from "../DamageType";
import { rollDie } from "../../rules/dice";
import { useStore, type RollResult } from "../../state/store";
import { PowerReroll, SpellPower } from "./SpellPower";
import type { Hero } from "./SpellView";
import styles from "./Spells.module.css";

export type SpellAfterData = SpellDraft;

type SpellAfterProps = Hero & { roll: RollResult };

export function SpellAfter(props: SpellAfterProps) {
  const { roll } = props;
  // Inserting a die into an earlier group shifts every later index. A physical
  // result has no faces, so its recorded expression identifies the set instead.
  const pool = roll.faces?.length ? roll.faces.map(f=>f.d).join(",") : roll.dice;
  return <SpellAfterChoices key={roll.id + ":" + pool} {...props}/>;
}

function SpellAfterChoices({ c, sheet, roll }: SpellAfterProps) {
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
  const surge = d.classId === "wizard" && sheet.features.some(f => f.feature.id === SURGE) && !roll.applied?.includes("power-surge");
  if (!empowered && !surge) return bard;
  const surgeReason = !surge ? null : turnOf(c).once?.[SURGE] ? "В этом ходу уже использован" :
    !availablePoints(sheet,SURGE) ? "Нет запаса Всплеска мощи" : null;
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
    let groups = current.groups?.map(g => ({...g}));
    const declared = current.declared?.map(g => ({...g}));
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
    if (paid && !empower) {
      // Hand-entered mixed damage has no recoverable subtotals. Keep its declared types without guessing the split.
      const extra = {label:"Всплеск мощи · " + damageLabel("force"),type:"force",formula:String(delta)};
      if (declared) declared.push(extra);
      else {
        groups ??= [{label:current.damageType ? damageLabel(current.damageType) : "Заклинание",type:current.damageType,
          flat:current.total - faces.reduce((sum,f) => sum + (f.negative ? -f.v : f.v),0),
          formula:current.formula,count:faces.length,total:current.total}];
        groups.push({...extra,flat:delta,count:0,total:delta});
      }
    }
    const surgeBonus = empower ? current.parts.find(p => p.label.startsWith("Всплеск мощи"))?.value : delta;
    const surgeValue = typeof surgeBonus === "number" ? surgeBonus : 0;
    const verdict = current.describe?.(total - surgeValue) ?? spellVerdict(r, d, total - surgeValue, r.save?.success === "half");
    const updated = { ...current, total, faces: physical ? undefined : faces, groups, declared,
      damageType: groups || declared ? undefined : current.damageType, applied: [...(current.applied ?? []), kind],
      parts: [...current.parts, { label: empower ? "Усиленное · " + changes.join(", ") : "Всплеск мощи · силовым полем", value: delta }],
      dice: current.dice + (empower && !physical ? " → " + faces.map(f => f.v).join(", ") : delta < 0 ? " − " + -delta : " + " + delta),
      note: physical && empower ? [current.note, "Усиленное · " + changes.join(", ")].filter(Boolean).join(" · ") : current.note,
      verdict: [verdict,surgeValue && "Всплеск мощи · +" + surgeValue + " одной цели"].filter(Boolean).join(" · ") };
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
      costs={{[pool]:1}} selected={open} onClick={() => show(!open)} reason={!pts && !add ? "Не хватает единиц" : undefined}/>}
    {empowered && open && <div className={styles.pending} data-reroll="empowered">
      <p>Выберите до {max} костей урона. Новые результаты обязательны.</p>
      {physical && left ? <>
        {manual.map((die,i) => <div key={i} className={styles.physicalPair}>
          <Facts items={{kind:"die",die:die.sides}} />
          {(["before","after"] as const).map(key => <label key={key}>{key === "before" ? "Было" : "Стало"}
            <NumericField aria-label={(key === "before" ? "Исходная грань " : "Новая грань ") + (i+1)} inputMode="numeric"
              value={die[key]} maxLength={4} onChange={e => setManual(manual.map((v,n) => n === i ? {...v, [key]:e.target.value} : v))}/>
          </label>)}
          <IconButton variant="ghost" aria-label={"Убрать кость " + (i+1)} onClick={() => setManual(manual.filter((_,n) => n !== i))}><SystemSymbol id="system:remove"/></IconButton>
        </div>)}
        {manual.length < max && <div className={styles.choices}>{left.map(([sides]) => <Button key={sides} onClick={() =>
          setManual([...manual, {sides, before:"", after:""}])}>Добавить <Facts items={{kind:"die",die:sides}} /></Button>)}</div>}
        {entered ? <p>Новый итог {roll.total + entered.delta}</p> : !!manual.length && <p>Сверьте грани с исходной суммой и размером костей.</p>}
      </> : <FacePicker faces={roll.faces ?? []} selected={selected} limit={max} onChange={choose}/>}
      {add > 0 && pts > 0 && <SelectField aria-label="Источник единицы" value={pool} onValueChange={setFrom}>
        <option value={sorcery}>Класс · {pts}</option><option value={adept}>Адепт · {add}</option></SelectField>}
      <ApplyButton intent="secondary" price={{kind:"resource",id:pool,c,sheet}} aria-label={(physical ? "Принять" : "Перебросить") + " · 1 единица"} disabled={(physical ? !entered : !selected.length) || pts + add < 1} onClick={() => change("empowered")}>{physical ? "Принять" : "Перебросить"}</ApplyButton>
      <ApplyButton intent="secondary" onClick={() => { show(false); choose([]); setManual([]); }}>Отменить переброс</ApplyButton>
    </div>}
    {surge && <MechanicRow kind="ability" title="Всплеск мощи" label="Всплеск мощи" art={"feature:" + SURGE}
      effects={[{kind:"damage",formula:String(powerSurgeAmount(c)),type:"force",conditional:true,additive:true}]}
      price={{kind:"resource",id:SURGE,c,sheet}} detail="Одной цели" reason={surgeReason} disabled={!!surgeReason}
      onTap={() => change("power-surge")} />}
  </div>;
}
