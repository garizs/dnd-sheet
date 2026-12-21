import { SystemSymbol } from "./library/SystemSymbol";
import { Button } from "./library/Button";
import { dieArt, fileForArt } from "../data/art";
import { REVELATION } from "../rules/aasimar";
import type { Character } from "../rules/character";
import type { Resource, Sheet } from "../rules/derive";
import { BARD, WARD } from "../rules/resources";
import { variableResourceArt } from "../rules/resourcesHistory";
import { resourceOwner } from "../rules/resourceOwner";
import { slotArt, slotGroup, slotKey, slotName, slotSource, type PriceSlot } from "../rules/resourcesSlot";
export { slotName, slotSource, type PriceSlot } from "../rules/resourcesSlot";
import { Art } from "./Art";
import "./Cost.css";

export const remaining = (r: Resource) => Math.max(0, r.max - r.used);
export const missingChoice = (id: string) => id === REVELATION ? "Выберите откровение" :
  id === "breath-weapon" ? "Выберите предка" : "";

export function resourceArt(id: string, c?: Character, sheet?: Sheet): string {
  if (slotGroup(id)) return slotArt(id);
  if (id === "ally") return "resource:" + BARD;
  if (id === "whispers") return "feature:soulknife-psionic-power#2";
  if (id.startsWith("hd:")) return dieArt(Number(id.slice(3)));
  return variableResourceArt(id,c,sheet) ?? "resource:" + id;
}

/** The drop measures a unit. The reference card uses the original Monk Ki illustration. */
export function ResourceMarker({ id, art = resourceArt(id), filled = true, emblem = false }: {
  id: string; art?: string; filled?: boolean; emblem?: boolean;
}) {
  const ki = id === "ki" && !emblem;
  if (!ki && (!art || !fileForArt(art))) return null;
  if (emblem) return <Art art={art} size={17}/>;
  return <span className={"res-marker" + (filled ? "" : " res-spent")} aria-hidden="true">
    {ki ? <svg width="15" height="19" viewBox="0 0 16 20" focusable="false">
      <path fill={filled ? "currentColor" : "none"} fillRule="evenodd" stroke="currentColor" strokeWidth="1.2"
        d="M8 1C6 5 1 9 1 13a7 6.25 0 0 0 14 0C15 9 10 5 8 1Z"/>
      {filled && <path fill="var(--mobile-canvas)" d="M8 9C7 11 5.3 12 5.3 14a2.7 2.7 0 0 0 5.4 0C10.7 12 9 11 8 9Z"/>}
    </svg> : art && <Art art={art} size={18}/>}
  </span>;
}

type Owner = { c: Character; sheet: Sheet };

function identify(id: string, c?: Character, sheet?: Sheet) {
  const r = sheet?.resources.find(r => r.id === id);
  const source = c && sheet && r ? resourceOwner(c,sheet,r) : undefined;
  return { r, source, art:resourceArt(id,c,sheet) };
}

export function resourcePriceInfo({ id, n = 1, c, sheet }: Owner & { id: string; n?: number }) {
  const { art, r, source } = identify(id,c,sheet);
  const name = r?.name ?? (id === "ki" ? "ци" : id === BARD ? "вдохновение барда" : id === "ally" ? "кость союзника" : undefined);
  const amount = r?.unlimited ? "Без ограничений" : n;
  const duplicate = source && sheet?.resources.some(other => other.id !== id && other.name === name);
  const description = [amount, name, duplicate ? source : undefined].filter(x => x !== undefined).join(" · ");
  return { amount, art, description, source };
}

export function ResourcePrice(props: Owner & { id: string; n?: number }) {
  const { id } = props;
  const { amount, art, description, source } = resourcePriceInfo(props);
  const unavailable = !art || (id !== "ki" && !fileForArt(art));
  return <span className="res-price" data-resource={id} data-owner={source} role={unavailable ? undefined : "img"} aria-label={unavailable ? undefined : description}>
    {unavailable ? missingChoice(id) || description : <>{amount}<ResourceMarker art={art} id={id}/></>}
  </span>;
}

const isPool = (id: string) => id === "lay-on-hands" || id === WARD;
const smallScale = (id: string) => id === "divine-sense" || id === "act:cleansing-touch";

export function ResourceGauge({ left, max }: { left: number; max: number }) {
  const filled = max > 0 && Number.isFinite(left) ? Math.min(100, Math.max(0, left / max * 100)) : 0;
  return <span className="res-continuous" aria-hidden="true"><i style={{width: filled + "%"}}/></span>;
}

export function ResourceBands({ left, max, full = false }: { left: number; max: number; full?: boolean }) {
  if (!Number.isInteger(max) || max < 1 || max > 100) return null;
  return <span className={"res-bands" + (full ? " res-all" : "")} aria-hidden="true">
    {Array.from({length:Math.ceil(max / 5)}, (_, group) =>
      <span className="res-band" key={group}>{Array.from({length:Math.min(5, max - group * 5)}, (_, i) =>
        <i key={i} className={group * 5 + i < left ? "res-available" : undefined}/>)}</span>)}
  </span>;
}

/** Compact balances share the sign already shown by the price or row.
 * They still identify the exact pool, including during a level preview. */
export type BalanceProps = (
  | { id?: never; c?: never; sheet?: never; compact?: false }
  | (Owner & { id: string; compact?: boolean })
) & {
  left: number;
  max?: number;
  unlimited?: boolean;
  die?: string | number;
  /** Signed change in the remaining amount, not in "used". */
  delta?: number;
};

export function Balance({ id, left, max, unlimited:explicit, delta, die, c, sheet, compact }: BalanceProps) {
  const owner = id ? identify(id,c,sheet) : undefined;
  const marker = !compact && id;
  const unlimited = explicit ?? owner?.r?.unlimited;
  const cap = max === undefined || !Number.isFinite(max) ? undefined : Math.max(0, max);
  const format = (n: number) => {
    if (!Number.isFinite(n)) return "—";
    const value = Math.min(cap ?? Infinity, Math.max(0, n));
    return cap === undefined ? String(value) : value + "/" + cap;
  };
  return <span className="res-balance" data-resource={id} data-owner={owner?.source} data-compact={compact || undefined} data-empty={!unlimited && left <= 0 || undefined}>
    {marker && <ResourceMarker id={marker} art={owner?.art}/>}
    {marker && isPool(marker) && !unlimited && cap !== undefined && <ResourceGauge left={left} max={cap}/>}
    {marker && smallScale(marker) && !unlimited && cap !== undefined && <ResourceBands left={left} max={cap}/>}
    {die && <span className="res-die">{typeof die === "number" ? "к" + die : die}</span>}
    {unlimited ? "Без ограничений" : <>{format(left)}{delta !== undefined && <> → {format(left + delta)}</>}</>}
  </span>;
}

export function ResourceScale({ r, art, full = false, uncast = false }: { r: Resource; art: string; full?: boolean; uncast?: boolean }) {
  const left = remaining(r);
  const pool = isPool(r.id);
  const units = !pool && !smallScale(r.id) && r.max > 0 && r.max <= 6;
  return <span className="res-scale" data-resource={r.id}>
    {uncast || r.unlimited ? <span className="res-count"><ResourceMarker id={r.id} art={art}/>
      {uncast ? "Не создана" : <Balance left={left} unlimited/>}</span> : <>
    {r.die && <b className="res-die">{r.die}</b>}
    {units ? <span className="res-marks" aria-hidden="true">{Array.from({ length: r.max }, (_, i) =>
      <ResourceMarker key={i} art={art} id={r.id} filled={i < left}/>)}</span> :
      <span className="res-marks"><ResourceMarker art={art} id={r.id}/></span>}
    {pool && <ResourceGauge left={left} max={r.max}/>}
    {!pool && !units && <ResourceBands left={left} max={r.max} full={full}/>}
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

/** Pick a point in the original bank. Selection never restores it by itself. */
export function RecoveryCell({ slot, index, full, selected, reason, onSelect }: {
  slot: PriceSlot; index: number; full: boolean; selected: boolean; reason?: string; onSelect: () => void;
}) {
  const checked = !full && selected;
  return <Button type="button" className="slot-recovery" data-mechanic="slot-recovery"
    aria-label={slotName(slot,true) + " · ячейка " + (index + 1)}
    title={full ? "Эта ячейка полна" : reason}
    data-full={full} pressed={checked} disabled={full || !!reason} onClick={onSelect}>
    <SlotSquare pact={slotSource(slot)==="pact"} empty={!full && !checked}/>
    {checked && <SystemSymbol id="system:check" size={17} stroke={2.5}/>}
  </Button>;
}

/** One payment selector for spells, class abilities, expenditure and exchange.
 * A depleted choice stays legible. A resource and its label always come from
 * the same object, including for created slots and individual spell gifts. */
export function SlotChoice({ slot, selected, onSelect, compact, preview, disabled, announce }: {
  slot: PriceSlot; selected: boolean; onSelect: () => void; compact?: boolean; preview?: boolean;
  disabled?: boolean; announce?: "capacity" | "count";
}) {
  const amount = slot.left !== undefined && Number.isFinite(slot.left);
  const label = announce === "capacity" ? slotName(slot) + (amount && slot.max ? " " + slot.left + "/" + slot.max : "")
    : announce === "count" && amount ? slotName(slot) + " · " + slot.left : undefined;
  return <Button type="button" className="slot-choice" data-mechanic="slot-choice"
    aria-label={label} pressed={selected} disabled={disabled || (slot.left ?? 1) <= 0} onClick={onSelect}>
    <SlotPrice slot={slot} mode={preview ? "preview" : "choice"} compact={compact}/>
  </Button>;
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
