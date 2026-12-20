import { useId, useState } from "react";
import { IconArrowsHorizontal, IconBolt, IconCube, IconFocus2, IconHandStop, IconHourglass, IconUser, IconUserCheck } from "@tabler/icons-react";
import { actualSpell, areaShape, durationLabel, rangeLabel } from "../../rules/spellPlan";
import type { SpellResult } from "../../rules/spellcalc";
import { formatMod } from "../../rules/dice";
import { Art } from "../Art";
import styles from "./Spells.module.css";

/** Dimensions are drawn in local coordinates. No global ids collide with a nested read-only card. */
export function Measure({ type, origin }: { type: string; origin: boolean }) {
  const key = useId().replace(/[^a-z0-9]/gi, "");
  const arrow = (x: number, y: number, endX: number, endY: number) => <g stroke="var(--mobile-ink)" strokeWidth="1.6">
    <line x1={x} y1={y} x2={endX} y2={endY} markerEnd={`url(#arrow${key})`} />
    <circle cx={x} cy={y} r="2.5" stroke="none" fill="var(--mobile-ink)" />
  </g>;
  const back = { fill: "none", strokeDasharray: "3 3", opacity: .6 };
  return <svg viewBox="0 0 120 100" width="124" aria-hidden="true">
    <defs>
      <pattern id={"grid" + key} patternUnits="userSpaceOnUse" width="10" height="10">
        <path d="M10 0H0V10" stroke="currentColor" opacity=".24" fill="none" />
      </pattern>
      <radialGradient id={"volume" + key}>
        <stop stopColor="currentColor" stopOpacity=".08" />
        <stop offset=".82" stopColor="currentColor" stopOpacity=".2" />
        <stop offset="1" stopColor="currentColor" stopOpacity=".48" />
      </radialGradient>
      <marker id={"arrow" + key} orient="auto" markerWidth="6" markerHeight="6" refX="5" refY="3">
        <path d="M0 1L5 3 0 5" stroke="var(--mobile-ink)" strokeWidth="1.1" fill="none" />
      </marker>
    </defs>
    <rect width="120" height="100" fill={`url(#grid${key})`} />
    <g fill="currentColor" fillOpacity=".16" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round">
      {type === "sphere" && <>
        <circle cx="60" cy="50" r="40" fill={`url(#volume${key})`} fillOpacity="1" />
        <ellipse cx="60" cy="50" rx="18" ry="40" transform="rotate(30,60,50)" fill="none" opacity=".4" />
        <path d="M20 50A40 11 0 0 0 100 50" fill="none" opacity=".72" />
        <path d="M20 50A40 11 0 0 1 100 50" {...back} />
        {arrow(60, 50, 99, 50)}
      </>}
      {type === "cube" && <>
        <path d="M20 25 60 6 100 25 60 44Z" fillOpacity=".24" />
        <path d="M20 25 60 44 60 90 20 71Z" />
        <path d="M60 44 100 25 100 71 60 90Z" fillOpacity=".09" />
        <path d="M60 6V52L20 71M60 52 100 71" {...back} />
        {arrow(20, 71, 60, 90)}
      </>}
      {type === "cone" && <>
        <path d="M13 50 91 11A18 39 0 0 1 91 89Z" />
        <ellipse cx="91" cy="50" rx="18" ry="39" fillOpacity=".1" />
        {arrow(13, 50, 91, 50)}
      </>}
      {(type === "cylinder" || type === "ring") && <>
        <path d="M22 20V80A38 11 0 0 0 98 80V20" />
        <path d="M22 80A38 11 0 0 1 98 80" {...back} />
        <ellipse cx="60" cy="20" rx="38" ry="11" />
        {type === "ring" && <ellipse cx="60" cy="20" rx="33" ry="8" fill="var(--mobile-canvas)" fillOpacity="1" />}
        {arrow(type === "ring" ? 22 : 60, 80, 98, 80)}{arrow(105, 80, 105, 20)}
      </>}
      {type === "line" && <>
        <path d="M9 38H99V62H9Z" />
        {arrow(9, 50, 99, 50)}{arrow(108, 38, 108, 62)}
      </>}
      {type === "wall" && <>
        <path d="M11 29 96 13 96 67 11 83Z" />
        <path d="M96 13 102 16 102 70 96 67Z" />
        {arrow(11, 83, 96, 67)}{arrow(109, 70, 109, 16)}
      </>}
      {type === "square" && <><rect x="25" y="15" width="70" height="70" />{arrow(25, 85, 95, 85)}</>}
      {type === "circle" && <><circle cx="60" cy="50" r="39" />{arrow(60, 50, 99, 50)}</>}
      {origin && <g transform={type === "line" || type === "cone" ? "translate(6 38)" : "translate(55 37)"}>
        <circle cx="5" cy="3" r="2" fill="currentColor" fillOpacity="1" />
        <path d="M1 11Q5 1 9 11" fill="none" />
      </g>}
    </g>
  </svg>;
}

export function SpellGeometry({ r, meta }: { r: SpellResult; meta?: string }) {
  const [ring, setRing] = useState(false);
  const s = actualSpell(r.spell, r.slot, meta);
  const area = areaShape(s, r.slot, ring);
  const self = s.range === "На себя";
  const touch = s.range === "Касание";
  const Sign = touch ? IconHandStop : self ? IconUser : r.attack ? IconFocus2 : IconArrowsHorizontal;
  const heading = area?.name ?? (touch || self ? s.range : r.attack ? (s.attack === "melee" ? "Рукопашная атака" : "Дальняя атака") : "Дистанция");
  const instant = /^Мгновенн/.test(s.dur);
  return <>
    {s.id === "wall-of-fire" && <div className={styles.choices}>
      <button aria-pressed={!ring} onClick={() => setRing(false)}>Стена</button>
      <button aria-pressed={ring} onClick={() => setRing(true)}>Кольцо</button>
    </div>}
    <div className={styles.geometry}>
      <div className={styles.drawing}>{area ? <Measure type={area.type} origin={self} />
        : <span className={styles.target}><Sign size={42} stroke={1.75} aria-hidden /></span>}</div>
      <div className={styles.dimensions}>
        <h3>{heading}</h3>
        {area?.dimensions.map(d => <span key={d}><IconCube size={15} aria-hidden />{d}</span>)}
        {touch && s.id === "fly" && <span><IconUserCheck size={15} aria-hidden />Согласная цель</span>}
        {touch && s.id === "light" && <span>Один предмет</span>}
        {self && area && <span><IconUser size={15} aria-hidden />От вас</span>}
        {!self && !touch && <span><IconArrowsHorizontal size={16} aria-hidden />{area && "Дистанция "}{rangeLabel(s)}</span>}
        {r.attack && <span><Art art="die:D20" size={16} />{formatMod(r.attack.value)} к попаданию</span>}
        {s.conc && <span><Art art="condition:concentration" size={16} />Концентрация</span>}
        <span>{instant ? <IconBolt size={16} aria-hidden /> : <IconHourglass size={16} aria-hidden />}{durationLabel(s)}</span>
      </div>
    </div>
  </>;
}
