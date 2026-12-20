import { dieArt, fileForArt } from "../data/art";
import { REVELATION } from "../rules/aasimar";
import type { Character } from "../rules/character";
import { derive, type Resource, type Sheet } from "../rules/derive";
import { BARD, WARD } from "../rules/resources";
import { slotArt, slotGroup, slotKey, slotName, slotSource, type PriceSlot } from "../rules/resourcesSlot";
export { slotName, slotSource, type PriceSlot } from "../rules/resourcesSlot";
import { useCurrent } from "../state/store";
import { Art, itemArt } from "./Art";
import "./Cost.css";

const remaining = (r: Resource) => Math.max(0, r.max - r.used);
export const missingChoice = (id: string) => id === REVELATION ? "Выберите откровение" :
  id === "breath-weapon" ? "Выберите предка" : "";

export function resourceArt(id: string, c?: Character, sheet?: Sheet): string {
  if (slotGroup(id)) return slotArt(id);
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

type Owner = { c?: Character; sheet?: Sheet };

export function ResourcePrice({ id, n = 1, c, sheet }: Owner & { id: string; n?: number }) {
  const active = useCurrent();
  const owner = c ?? active ?? undefined;
  const art = resourceArt(id, owner, sheet);
  const r = sheet?.resources.find(r => r.id === id);
  const name = r?.name ?? (id === "ki" ? "ци" : id === BARD ? "вдохновение барда" : id === "ally" ? "кость союзника" : undefined);
  const amount = r?.unlimited ? "Без ограничений" : n;
  const description = [amount, name].filter(x => x !== undefined).join(" · ");
  const unavailable = !art || (id !== "ki" && !fileForArt(art));
  return <span className="res-price" data-resource={id} role={unavailable ? undefined : "img"} aria-label={unavailable ? undefined : description}>
    {unavailable ? missingChoice(id) || description : <>{amount}<Marker art={art} ki={id === "ki"}/></>}
  </span>;
}

const isPool = (id: string) => id === "lay-on-hands" || id === WARD;

function Continuous({ left, max }: { left: number; max: number }) {
  const filled = max > 0 && Number.isFinite(left) ? Math.min(100, Math.max(0, left / max * 100)) : 0;
  return <span className="res-continuous" aria-hidden="true"><i style={{width: filled + "%"}}/></span>;
}

type BalanceProps = Owner & {
  id?: string;
  left: number;
  max?: number;
  unlimited?: boolean;
  die?: string | number;
  /** Signed change in the remaining amount, not in "used". */
  delta?: number;
};

export function Balance({ id, left, max, unlimited, delta, die, c, sheet }: BalanceProps) {
  const art = id && resourceArt(id, c, sheet);
  const hasArt = art && (id === "ki" || !!fileForArt(art));
  const cap = max === undefined || !Number.isFinite(max) ? undefined : Math.max(0, max);
  const format = (n: number) => {
    if (!Number.isFinite(n)) return "—";
    const value = Math.min(cap ?? Infinity, Math.max(0, n));
    return cap === undefined ? String(value) : value + "/" + cap;
  };
  return <span className="res-balance" data-resource={id} data-empty={!unlimited && left <= 0 || undefined}>
    {hasArt && <Marker art={art} ki={id === "ki"}/>}
    {id && isPool(id) && !unlimited && cap !== undefined && <Continuous left={left} max={cap}/>}
    {die && <span className="res-die">{typeof die === "number" ? "к" + die : die}</span>}
    {unlimited ? "Без ограничений" : <>{format(left)}{delta !== undefined && <> → {format(left + delta)}</>}</>}
  </span>;
}

export function ResourceScale({ r, art, full = false }: { r: Resource; art: string; full?: boolean }) {
  const left = remaining(r);
  const pool = isPool(r.id);
  const units = !pool && r.max <= 6;
  const bars = !pool && !units && r.max <= 100;
  return <span className="res-scale" data-resource={r.id}>
    {r.unlimited ? <span className="res-count"><Art art={art} size={18}/><Balance left={left} unlimited/></span> : <>
    {r.die && <b className="res-die">{r.die}</b>}
    {units ? <span className="res-marks" aria-hidden="true">{Array.from({ length: r.max }, (_, i) =>
      <Marker key={i} art={art} ki={r.id === "ki"} filled={i < left}/>)}</span> :
      <span className="res-marks"><Marker art={art} ki={r.id === "ki"}/></span>}
    {pool && <Continuous left={left} max={r.max}/>}
    {bars && <span className={"res-bands" + (full ? " res-all" : "")} aria-hidden="true">
      {Array.from({ length: Math.ceil(r.max / 5) }, (_, group) =>
        <span className="res-band" key={group}>{Array.from({ length: Math.min(5, r.max - group * 5) }, (_, i) =>
          <i key={i} className={group * 5 + i < left ? "res-available" : undefined}/>)}</span>)}
    </span>}
    <b className="res-count"><Balance left={left} max={r.max}/></b>
    </>}
  </span>;
}

type SlotProps = {
  slot: PriceSlot;
  mode: "cost" | "choice" | "stock" | "preview";
  compact?: boolean;
  minimum?: boolean;
};

/** A single cell inside a labelled level control, for per-slot recovery. */
export function SlotSquare({ empty, pact = false }: { empty: boolean; pact?: boolean }) {
  return <i aria-hidden="true" className="slot-square" data-empty={empty || undefined} data-pact={pact || undefined}/>;
}

/** A selected payment and its source travel together. Never infer one pool from a shared level. */
export function SlotPrice({ slot, mode, compact = false, minimum = false }: SlotProps) {
  const { level, left, max } = slot;
  const source = slotSource(slot);
  const pact = source === "pact";
  const personal = source === "mastery" || source === "signature";
  const id = slotKey(slot);
  const art = source === "mastery" ? "feature:spell-mastery" : resourceArt(id);
  // An unusually large bank (e.g. spell slots made from sorcery points) stays countable without dozens of icons.
  const bank = mode === "stock" && !personal && max !== undefined && max <= 20 && left !== undefined;
  const price = slotName(slot, bank || compact) + (minimum ? "+" : "");
  const quantity = left !== undefined && Number.isFinite(left) && mode !== "cost" && (!bank || pact);
  const label = bank && !pact ? (source === "ordinary" ? "Ячейки " : "") + price + " " + Math.max(0, left) + "/" + max : undefined;
  return <span className="slot-price" data-level={level} data-source={source} data-resource={id} data-mode={mode}
    data-compact={compact || undefined} role={label ? "img" : undefined} aria-label={label}>
    {(!bank || pact) && <Art art={art} size={bank ? 21 : 18}/>}
    <span>{price}</span>
    {bank && <span className="slot-squares" aria-hidden="true">
      {Array.from({ length: max }, (_, i) => <SlotSquare key={i} empty={i >= left} pact={pact}/>)}
    </span>}
    {quantity && <>{" "}{!bank && <span aria-hidden="true">·</span>}<Balance left={left} max={max} delta={mode === "preview" && left > 0 ? -1 : undefined}/></>}
  </span>;
}
