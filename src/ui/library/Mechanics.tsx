import { SystemSymbol } from "./SystemSymbol";
import { Button, type ButtonProps } from "./Button";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { useId } from "react";
import { AttackBonus, SaveDC, Die } from "./Dice";
import { Art } from "../Art";
import { RowHelp } from "./Help";
import "./rows.css";
import { Sheet } from "../Sheet";
import { DamageType } from "../DamageType";
import { Balance, ResourcePrice, SlotPrice } from "../Cost";
import { EffectsPreview } from "./EffectsPreview";
import { markedText, titleText } from "./TitleText";
import { visibleFacts, type CardMode, type EffectPart, type Fact, type FactList, type MechanicKind, type Price, type TextRanges } from "./model";
import "./mechanics.css";

export type * from "./model";
export { EffectsPreview, weaponEffects } from "./EffectsPreview";

import { EconomyMark } from "./Economy";
export { EconomyMark } from "./Economy";

export { AttackBonus, SaveDC, Die };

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
    case "time": return <><SystemSymbol id="system:clock" size={16}/>{v.text}</>;
    case "next": return <>{v.text}<SystemSymbol id="system:chevron-right" size={18}/></>;
    case "choose": return <>{v.text ?? "Выбрать"}<SystemSymbol id="system:arrow-right" size={16}/></>;
    case "selected": return <><SystemSymbol id="system:check" size={19}/>{v.text || <span className="mechanic-voice">Выбрано</span>}</>;
    case "free": return <>{v.text ?? "Без затрат"}</>;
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

function FactContent({value}: {value:Fact}) {
  if (typeof value !== "object") return <span>{value}</span>;
  switch (value.kind) {
    case "attack": return <AttackBonus bonus={value.bonus}/>;
    case "save": return <SaveDC {...value}/>;
    case "match": return <span data-fact="match">{markedText(value.text,value.matches)}</span>;
    case "condition": return <span className="mechanic-fact" data-fact="condition">
      <Art art={"condition:"+value.id} size={23}/>{value.text}
    </span>;
    case "die": return <Die {...value}/>;
    case "effects": return <EffectsPreview parts={value.parts}/>;
    case "damageType": return <DamageType type={value.type} detail={value.text}/>;
    case "price": return <MechanicPrice value={value.price}/>;
    case "rarity": return <span className="item-rarity" data-fact="rarity" data-rarity={value.rarity}>{value.text}</span>;
    default: {
      const iconId = value.kind === "range" ? (value.text === "Касание" ? "system:hand-stop" : "system:arrows-horizontal")
        : value.kind === "duration" || value.kind === "time" ? "system:clock"
        : value.kind === "weight" ? "system:scale" : value.kind === "grip" ? "system:hand-stop"
        : value.kind === "proficiency" || value.kind === "armor" ? "system:shield-check"
        : value.kind === "speed" ? "system:wind" : value.kind === "target" ? "system:focus-2" : null;
      return value.text ? <span data-fact={value.kind} className="mechanic-fact">
        {iconId && <SystemSymbol id={iconId} size={15}/>}
        {value.kind === "concentration" && <Art art="condition:concentration" size={16}/>}
        {value.kind === "uses" && value.art && <Art art={value.art} size={18}/>}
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
  /** A blocked preview can show all sources but never itself pays the cost. */
  whenUnavailable?: "read" | "preview";
  muted?: boolean;
  disabled?: boolean;
  label?: string;
  infoLabel?: string;
  /** A separate native control, never a replacement for the price. */
  control?: ReactElement | false | null;
  hideInfo?: boolean;
  className?: string;
  mainClassName?: string;
  selected?: boolean;
  expanded?: boolean;
  size?: number;
}
export { RowHelp };

/** One tap target, plus an independent control or help button. Rows accept
 * gameplay data only. Their visual slots cannot be replaced by arbitrary JSX. */
export function MechanicRow({
  kind,placement,title,titleMatches,art,size,effects,detail,price,meta,source,reason,
  muted,disabled,selected,expanded,control,hideInfo,label,infoLabel,className,mainClassName,onTap,onInfo,whenUnavailable,
}:MechanicRowProps) {
  const info = visibleFacts([
    source && {kind:"source",text:source}, ...visibleFacts(meta), reason && {kind:"reason",text:reason}
  ]);
  const dim = muted || !!reason || disabled;
  const run = (dim && onInfo && whenUnavailable!=="preview" ? onInfo : onTap) ?? onInfo;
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
      <span className="game-row-title">{titleText(title,titleMatches)}</span>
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
    {run ? <Button type="button" className={mainClass} aria-label={label} aria-describedby={describe} pressed={selected}
      expanded={expanded} disabled={disabled} onClick={run} onLongPress={onInfo}>{content}</Button>
      : <div className={mainClass}>{content}</div>}
    {control ? <div className="game-row-control">{control}</div> :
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
export type ApplyButtonProps = Omit<ButtonProps, "variant"> & {
  price?: MaybePrice; intent?:"primary"|"secondary"|"danger";
};
/** Busy is controlled by the same intent that authorises payment. A reason is
 * visible even when the action itself cannot take focus. */
export function ApplyButton({children,price,intent="primary",...props}:ApplyButtonProps) {
  const uid = useId();
  const priceId = priced(price) && (props["aria-label"] || props["aria-labelledby"]) ? uid+"-price" : undefined;
  const context = [props["aria-describedby"],priceId].filter(Boolean).join(" ");
  return <Button {...props} variant={intent} data-mechanic="apply" aria-describedby={context || undefined}>
    {children}{priced(price) && <MechanicPrice value={price} id={priceId}/>}
  </Button>;
}

export type ConfirmButtonsProps = Omit<ApplyButtonProps, "children" | "onCancel" | "type" | "onClick"> & {
  children: ReactNode;
  onCancel: () => void;
  confirmFirst?: boolean;
  cancelClassName?: string;
} & ({ type?: "button"; onConfirm: () => void } | { type: "submit"; onConfirm?: never });

/** The form is the sole submit handler. Cancelling never submits or pays. */
export function ConfirmButtons({
  onCancel, onConfirm, type = "button", cancelClassName, confirmFirst, ...action
}: ConfirmButtonsProps) {
  const cancel = <Button type="button" variant="secondary" className={cancelClassName}
    data-decision="cancel" onClick={onCancel}>Отмена</Button>;
  const confirm = <ApplyButton {...action} type={type} data-decision="confirm" onClick={onConfirm}/>;
  return confirmFirst ? <>{confirm}{cancel}</> : <>{cancel}{confirm}</>;
}
