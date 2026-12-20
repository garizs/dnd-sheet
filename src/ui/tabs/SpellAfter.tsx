import { BardAfterSpell } from "../profiles/bard.profile";
import { useState } from "react";
import type { SpellDraft } from "../../rules/spellAction";
import { spellResult, spellVerdict } from "./spellRoll";
import { knownMeta, availablePoints, sorcery, adept, pointsCost } from "../../rules/spellAction";
import { spendResources, usePowerSurge } from "../../rules/resources";
import { rollDie } from "../../rules/dice";
import { useStore, type RollResult } from "../../state/store";
import { Art } from "../Art";
import type { Hero } from "./SpellView";
import styles from "./Spells.module.css";

export type SpellAfterData = SpellDraft;

export function SpellAfter({ c, sheet, roll }: Hero & { roll: RollResult }) {
  const [selected, choose] = useState<number[]>([]);
  const [from, setFrom] = useState(sorcery);
  const d = roll.spellAfter;
  if (!d || roll.followUp) return null;
  const bard = d.classId === "bard" ? <BardAfterSpell c={c} sheet={sheet} roll={roll}/> : null;
  if (!roll.faces?.length) return bard;
  const r = spellResult(c, d);
  const attack = r.effects.find(e => e.kind === "damage");
  if (!attack) return bard;
  const empowered = knownMeta(c, sheet, "empowered") && !roll.applied?.includes("empowered");
  const surge = d.classId === "wizard" && sheet.features.some(f => f.feature.id === "war-magic-power-surge") && !roll.applied?.includes("power-surge");
  if (!empowered && !surge) return bard;
  const max = Math.max(1, sheet.mods.cha);
  const pts = availablePoints(sheet, sorcery);
  const add = availablePoints(sheet, adept);
  const pool = !pts && add ? adept : from;
  const change = (kind: "empowered" | "power-surge") => {
    const store = useStore.getState();
    const current = store.lastRoll;
    if (!current || current.id !== roll.id || current.applied?.includes(kind) || !current.faces) return;
    const faces = current.faces.map(f => ({ ...f }));
    let delta = 0;
    let paid = false;
    const empower = kind === "empowered";
    if (empower && (!selected.length || selected.length > max || selected.some(i => !faces[i]))) return;
    store.update(c.id, x => {
      if (empower) {
        paid = spendResources(x, sheet, pointsCost(1, pool === adept ? 1 : 0));
        if (paid) for (const i of selected) {
          const old = faces[i].v;
          faces[i].v = rollDie(faces[i].d);
          delta += faces[i].v - old;
        }
      } else {
        delta = usePowerSurge(x, sheet);
        paid = delta > 0;
      }
    }, empower ? "Усиленное заклинание" : "Всплеск мощи");
    if (!paid) return;
    const total = current.total + delta;
    const updated = { ...current, total, faces, applied: [...(current.applied ?? []), kind],
      parts: [...current.parts, { label: empower ? "Усиленное заклинание" : "Всплеск мощи · силовым полем", value: delta }],
      dice: current.dice + (empower ? " → " + faces.map(f => f.v).join(", ") : " + " + delta),
      verdict: spellVerdict(r, d, total, r.save?.success === "half") };
    useStore.setState(state => ({ lastRoll: updated, history: state.history.map(e => e.id === updated.id ? updated : e) }));
    choose([]);
  };
  return <div>
    {bard}
    {empowered && <details className={styles.expand}>
      <summary><Art art="feature:metamagic-empowered-spell" size={26} />Усиленное заклинание</summary>
      <p>Выберите до {max} костей урона. Новые результаты обязательны.</p>
      <div className={styles.choices}>{roll.faces.map((f, i) => <button key={i} aria-pressed={selected.includes(i)}
        disabled={!selected.includes(i) && selected.length >= max}
        onClick={() => choose(selected.includes(i) ? selected.filter(v => v !== i) : [...selected,i])}>
        {f.v}</button>)}</div>
      {add > 0 && pts > 0 && <select aria-label="Источник единицы" value={pool} onChange={e => setFrom(e.target.value)}>
        <option value={sorcery}>Класс · {pts}</option><option value={adept}>Адепт · {add}</option></select>}
      <button className="secondary" disabled={!selected.length || pts + add < 1} onClick={() => change("empowered")}>Перебросить · 1 единица</button>
    </details>}
    {surge && <button onClick={() => change("power-surge")}>Всплеск мощи</button>}
  </div>;
}
