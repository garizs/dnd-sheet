import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { IconArrowRight, IconArrowsHorizontal, IconCheck, IconChevronRight, IconClock, IconFocus2, IconHandStop, IconScale, IconShieldCheck, IconWind } from "@tabler/icons-react";
import { dieArt } from "../../data/art";
import { formatMod } from "../../rules/dice";
import { Art } from "../Art";
import { usePress } from "../press";
import { IconInfoCircle } from "@tabler/icons-react";
import "./rows.css";
import { Sheet } from "../Sheet";
import { DamageType } from "../DamageType";
import { Balance, ResourcePrice, SlotPrice } from "../Cost";
import { EffectsPreview } from "./EffectsPreview";
import { visibleFacts, type CardMode, type Economy, type EffectPart, type Fact, type FactList, type MechanicKind, type Price, type TextRanges } from "./model";
import "./mechanics.css";

export type * from "./model";
export { EffectsPreview, weaponEffects } from "./EffectsPreview";

const marks = {action:"●", bonus:"▲", reaction:"◆"};
const names = {action:"Действие", bonus:"Бонусное действие", reaction:"Реакция"};
export function EconomyMark({kind,spent=false}: {kind:Economy; spent?:boolean}) {
  return <span className="mechanic-economy" data-economy={kind} data-spent={spent || undefined}
    role="img" aria-label={names[kind] + (spent ? kind==="reaction" ? " потрачена" : " потрачено" : "")}>{marks[kind]}</span>;
}

export function AttackBonus({bonus}: {bonus:number}) {
  return <span className="mechanic-attack" data-fact="attack">
    <Art art="die:D20" size={20}/><span className="mechanic-voice">к20 </span><b>{formatMod(bonus)}</b>
  </span>;
}
export function SaveDC({ability,dc,full,brief}: {ability:string; dc:number; full?:boolean; brief?:boolean}) {
  const label = (ability ? "Спасбросок " + ability + " " : "") + "Сложность " + dc;
  return <span data-fact="save" className="mechanic-save" data-save-ability={ability} data-dc={dc}>
    {full ? label : <>
      <span aria-hidden="true">{ability}{!ability ? "Сл " : brief ? " · Сл " : " "}{dc}</span>
      <span className="mechanic-voice">{label}</span>
    </>}
  </span>;
}
export function Die({die,text,size=18}: {die:number; text?:string; size?:number}) {
  const art = dieArt(die);
  return <span data-fact="die" className="mechanic-die">{art && <Art art={art} size={size}/>}{text ?? "к" + die}</span>;
}

function PriceContent({v}: {v:Price}) {
  if (typeof v !== "object") return <>{v}</>;
  switch(v.kind) {
    case "all": return <>{v.prices.map((p,i)=><MechanicPrice key={i} value={p}/>)}</>;
    case "attack": return <AttackBonus bonus={v.bonus}/>;
    case "die": return <Die {...v}/>;
    case "resource": return <ResourcePrice id={v.id} n={v.n} c={v.c} sheet={v.sheet}/>;
    case "slot": return <SlotPrice slot={v.payment ?? {source:v.source === "pact" ? "pact" : "spell", level:v.level, created:v.created}}
      mode="cost" compact={v.compact ?? true} minimum={v.minimum}/>;
    case "stock": return <Balance {...v}/>;
    case "bonus": case "action": case "reaction": return <>
      <span aria-hidden={v.text ? true : undefined}><EconomyMark kind={v.kind}/></span>{v.text}
    </>;
    case "time": return <><IconClock size={16} aria-hidden/>{v.text}</>;
    case "next": return <>{v.text}<IconChevronRight size={18} aria-hidden/></>;
    case "choose": return <>{v.text ?? "Выбрать"}<IconArrowRight size={16} aria-hidden/></>;
    case "selected": return <><IconCheck size={19} aria-hidden/>{v.text || <span className="mechanic-voice">Выбрано</span>}</>;
    case "free": return <>{v.text ?? "Без затрат"}</>;
    case "unlimited": return <>{v.text ?? "Без ограничений"}</>;
    default: return <>{v.text}</>;
  }
}
type MaybePrice = Price | false | null | undefined;
const priced = (v:MaybePrice): v is Price => v != null && v !== false && v !== "" &&
  (typeof v !== "object" || v.kind !== "all" || v.prices.some(priced));
export function MechanicPrice({value,id}: {value:MaybePrice;id?:string}) {
  if (!priced(value)) return null;
  const kind = typeof value === "object" ? value.kind : "label";
  return <span id={id} data-mechanic="price" data-price={kind} className="mechanic-price">
    <PriceContent v={value}/>
  </span>;
}

function matches(text:string, ranges?:TextRanges) {
  if (!ranges?.length) return text;
  const elements:ReactNode[] = [];
  let offset=0;
  for (const [a,b] of ranges) {
    if (a < offset || b <= a || b > text.length) continue;
    elements.push(text.slice(offset,a), <mark key={a}>{text.slice(a,b)}</mark>);
    offset=b;
  }
  return [...elements,text.slice(offset)];
}
function FactContent({value}: {value:Fact}) {
  if (typeof value !== "object") return <span>{value}</span>;
  switch (value.kind) {
    case "attack": return <AttackBonus bonus={value.bonus}/>;
    case "save": return <SaveDC {...value}/>;
    case "match": return <span data-fact="match">{matches(value.text,value.matches)}</span>;
    case "condition": return <span className="mechanic-fact" data-fact="condition">
      <Art art={"condition:"+value.id} size={23}/>{value.text}
    </span>;
    case "die": return <Die {...value}/>;
    case "effects": return <EffectsPreview parts={value.parts}/>;
    case "damageType": return <DamageType type={value.type} detail={value.text}/>;
    case "price": return <MechanicPrice value={value.price}/>;
    case "rarity": return <span className="item-rarity" data-fact="rarity" data-rarity={value.rarity}>{value.text}</span>;
    default: {
      const Icon = value.kind === "range" ? (value.text === "Касание" ? IconHandStop : IconArrowsHorizontal)
        : value.kind === "duration" || value.kind === "time" ? IconClock
        : value.kind === "weight" ? IconScale : value.kind === "grip" ? IconHandStop
        : value.kind === "proficiency" || value.kind === "armor" ? IconShieldCheck
        : value.kind === "speed" ? IconWind : value.kind === "target" ? IconFocus2 : null;
      return value.text ? <span data-fact={value.kind} className="mechanic-fact">
        {Icon && <Icon size={15} aria-hidden/>}
        {value.kind === "concentration" && <Art art="condition:concentration" size={16}/>}
        {value.text}
      </span> : null;
    }
  }
}
export function Facts({items}: {items:FactList}) {
  const facts = visibleFacts(items);
  return facts.length ? <span className="mechanic-facts" data-mechanic="facts">
    {facts.map((value,i)=><FactContent key={i} value={value}/>)}
  </span> : null;
}

interface Summary {
  effects?: readonly EffectPart[];
  detail?: FactList;
  price?: MaybePrice;
  source?: string;
  reason?: string | null;
}
export interface MechanicRowProps extends Summary {
  kind: MechanicKind;
  placement?: "status";
  art: string;
  title: string;
  titleMatches?: TextRanges;
  meta?: FactList;
  onTap?: () => void;
  onInfo?: () => void;
  muted?: boolean;
  disabled?: boolean;
  label?: string;
  infoLabel?: string;
  /** A separate native control, never a replacement for the price. */
  control?: ReactNode;
  hideInfo?: boolean;
  className?: string;
  mainClassName?: string;
  selected?: boolean;
  expanded?: boolean;
  size?: number;
}
export function RowHelp({label,onInfo}:{label:string;onInfo:()=>void}) {
  return <button type="button" className="game-row-info" aria-haspopup="dialog" aria-label={label} onClick={onInfo}>
    <IconInfoCircle size={19} stroke={1.7} aria-hidden/>
  </button>;
}

/** One tap target, plus an independent control or help button. Rows accept
 * gameplay data only. Their visual slots cannot be replaced by arbitrary JSX. */
export function MechanicRow({
  kind,placement,title,titleMatches,art,size,effects,detail,price,meta,source,reason,
  muted,disabled,selected,expanded,control,hideInfo,label,infoLabel,className,mainClassName,onTap,onInfo,
}:MechanicRowProps) {
  const info = visibleFacts([
    source && {kind:"source",text:source}, ...visibleFacts(meta), reason && {kind:"reason",text:reason}
  ]);
  const dim = muted || !!reason || disabled;
  const run = (dim && onInfo ? onInfo : onTap) ?? onInfo;
  const press = usePress(() => run?.(), () => onInfo?.());
  const uid = useId();
  const hasDetail = Boolean(effects?.length || visibleFacts(detail).length);
  // A concise action label replaces the native name. Keep the facts and
  // payment available as a description, in their normal reading order.
  const describe = label && run ? [
    hasDetail && uid+"-detail", info.length>0 && uid+"-meta", priced(price) && uid+"-price"
  ].filter(Boolean).join(" ") || undefined : undefined;
  const mainClass = ["game-row-main",mainClassName].filter(Boolean).join(" ");
  const content = <>
    {art && <Art art={art} size={size}/>}
    <span className="game-row-copy">
      <span className="game-row-title">{matches(title,titleMatches)}</span>
      {hasDetail &&
        <span id={describe && uid+"-detail"} className="game-row-detail"><span className="mechanic-line">
          {!!effects?.length && <EffectsPreview parts={effects}/>}<Facts items={detail}/>
        </span></span>}
      {!!info.length && <span id={describe && uid+"-meta"} className="game-row-meta"><Facts items={info}/></span>}
    </span>
    {priced(price) && <span id={describe && uid+"-price"} className="game-row-price"><MechanicPrice value={price}/></span>}
  </>;
  return <div className={["game-row",className].filter(Boolean).join(" ")} data-muted={dim || undefined}
    data-mechanic="row" data-kind={kind} data-placement={placement} data-without-art={!art || undefined}>
    {run ? <button type="button" className={mainClass} aria-label={label} aria-describedby={describe} aria-pressed={selected}
      aria-expanded={expanded} disabled={disabled} {...(onInfo ? press : {onClick:run})}>{content}</button>
      : <div className={mainClass}>{content}</div>}
    {control != null ? <div className="game-row-control">{control}</div> :
      !hideInfo && onInfo && <RowHelp label={infoLabel ?? ("Описание. " + title)} onInfo={onInfo}/>}
  </div>;
}

export function MechanicSummary({effects,detail,price,source,reason}:Summary) {
  if (!effects?.length && !visibleFacts(detail).length && !priced(price) && !source && !reason) return null;
  return <div className="mechanic-summary" data-mechanic="summary">
    {priced(price) && <MechanicPrice value={price}/>}
    {!!effects?.length && <EffectsPreview parts={effects} mode="card"/>}
    <Facts items={detail}/>
    <Facts items={[source && {kind:"source",text:source}, reason && {kind:"reason",text:reason}]}/>
  </div>;
}
export type MechanicCardProps = Omit<ComponentProps<typeof Sheet>,"presentation"|"children"> & Summary & {
  mode:CardMode; kind:MechanicKind; children?: ReactNode;
};
export function MechanicCard({kind,mode,effects,detail,price,source,reason,children,...sheet}:MechanicCardProps) {
  return <Sheet {...sheet} presentation={{kind,mode}}>
    <MechanicSummary {...{effects,detail,price,source,reason}}/>
    {children}
  </Sheet>;
}
export type ApplyButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  price?: MaybePrice; reason?:string|null; pending?:boolean; intent?:"primary"|"secondary"|"danger";
};
/** Busy is controlled by the same intent that authorises payment. A reason is
 * visible even when the action itself cannot take focus. */
export function ApplyButton({children,disabled,price,reason,pending,intent="primary",className,...props}:ApplyButtonProps) {
  const cls = [intent,className].filter(Boolean).join(" ");
  const uid = useId();
  const priceId = priced(price) && (props["aria-label"] || props["aria-labelledby"]) ? uid+"-price" : undefined;
  const reasonId = reason ? uid+"-reason" : undefined;
  const context = [props["aria-describedby"],priceId,reasonId].filter(Boolean).join(" ");
  return <>
    <button type="button" {...props} className={cls} data-mechanic="apply"
      aria-describedby={context || undefined}
      aria-busy={pending || undefined} disabled={disabled || pending || !!reason}>
      {children}{priced(price) && <MechanicPrice value={price} id={priceId}/>}
    </button>
    {reason && <span id={reasonId} className="mechanic-blocked" data-fact="reason">{reason}</span>}
  </>;
}
