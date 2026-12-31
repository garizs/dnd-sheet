import { HintBanner } from "@garizs/dnd-ui/Help";
import { useState, type ReactNode } from "react";
import type { Calc } from "../rules/derive";
import { Breakdown } from "@garizs/dnd-ui/Dice";
import { useStore } from "../state/store";

import { Sheet } from "@garizs/dnd-ui/Sheet";
import { MechanicCard } from "@garizs/dnd-ui/Mechanics";
export { Sheet };
export { usePress } from "@garizs/dnd-ui/press";

export { Breakdown };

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

export { RulesText } from "@garizs/dnd-ui/RulesText";

/** One-time hint banner */
export function Hint({ id, children }: { id: string; children: ReactNode }) {
  const seen = useStore((s) => s.seenHints[id]);
  const mark = useStore((s) => s.markHint);
  return seen ? null : <HintBanner onDismiss={()=>mark(id)}>{children}</HintBanner>;
}

export { Counter } from "@garizs/dnd-ui/Fields";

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
  return `${names[book] ?? book}, с. ${page}`;
}

export function UntranslatedBadge({ tr }: { tr: boolean }) {
  return tr ? null : <span className="pill warn">нет перевода</span>;
}
