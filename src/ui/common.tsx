import { useState, type ReactNode } from "react";
import type { Calc } from "../rules/derive";
import { formatMod } from "../rules/dice";
import { useStore } from "../state/store";

import { Sheet } from "./Sheet";
import { MechanicCard } from "./library/Mechanics";
export { Sheet };
export { usePress } from "./press";

/** Lines "label ... value" with a total line */
export function Breakdown({ calc, totalLabel = "Итого", signed = false }: { calc: Calc; totalLabel?: string; signed?: boolean }) {
  return (
    <div className="breakdown">
      {calc.parts.map((p, i) => (
        <div className="ln" key={i}>
          <span>{p.label}</span>
          <b>{i === 0 && !signed ? p.value : formatMod(p.value)}</b>
        </div>
      ))}
      <div className="ln sum">
        <span>{totalLabel}</span>
        <b>{signed ? formatMod(calc.value) : calc.value}</b>
      </div>
    </div>
  );
}

/** Explanation sheet state shared by a screen */
export function useExplain() {
  const [explain, setExplain] = useState<{ title: string; calc: Calc; signed?: boolean; note?: ReactNode } | null>(null);
  const node = (
    <MechanicCard kind="stat" mode="read" open={!!explain} onClose={() => setExplain(null)} title={explain?.title}>
      {explain && (
        <>
          <Breakdown calc={explain.calc} signed={explain.signed} />
          {explain.note && <div style={{ marginTop: 10 }} className="faint">{explain.note}</div>}
        </>
      )}
    </MechanicCard>
  );
  return { setExplain, node };
}

export { RulesText } from "./library/RulesText";

/** One-time hint banner */
export function Hint({ id, children }: { id: string; children: ReactNode }) {
  const seen = useStore((s) => s.seenHints[id]);
  const mark = useStore((s) => s.markHint);
  if (seen) return null;
  return (
    <div className="info-box row">
      <span className="grow">{children}</span>
      <button className="ghost small" onClick={() => mark(id)}>Понятно</button>
    </div>
  );
}

export function Counter({ value, min = 0, max, suffix, onChange }: { value: number; min?: number; max?: number; suffix?: string; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.max(min, max != null ? Math.min(max, v) : v);
  return (
    <div className="row counter">
      <button className="small" aria-label="Меньше" disabled={value <= min} onClick={() => onChange(clamp(value - 1))}>−</button>
      <span>
        {value}{suffix && <span className="faint">{suffix}</span>}
      </span>
      <button className="small" aria-label="Больше" disabled={max != null && value >= max} onClick={() => onChange(clamp(value + 1))}>+</button>
    </div>
  );
}

/** Russian plural: plural(3, ["луч", "луча", "лучей"]) */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

export function srcLabel(src: string | null | undefined): string | null {
  if (!src) return null;
  const [book, page] = src.split(":");
  const names: Record<string, string> = {
    phb: "Книга игрока",
    dmg: "Руководство мастера",
    ua: "Unearthed Arcana · Паладин (2016)",
    xge: "Руководство Занатара обо всём",
    tce: "Котёл Таши со всякой всячиной",
    scag: "Путеводитель приключенца по Побережью Мечей",
    eepc: "Стихийное зло. Спутник игрока",
    vgm: "Руководство Воло по монстрам",
    mpmm: "Морденкайнен представляет. Монстры Мультивселенной",
    mtf: "Том врагов Морденкайнена",
    srd: "SRD 5.1",
  };
  return `${names[book] ?? book}, стр. PDF ${page}`;
}

export function UntranslatedBadge({ tr }: { tr: boolean }) {
  return tr ? null : <span className="pill warn">нет перевода</span>;
}
