import type { ReactNode } from "react";
import { IconInfoCircle } from "@tabler/icons-react";
import { Art } from "./Art";
import { usePress } from "./press";
import "./GameRow.css";

type RowProps = {
  kind?: string;
  placement?: "status";
  hideInfo?: boolean;
  disabled?: boolean;
  art: string;
  title: ReactNode;
  detail?: ReactNode;
  meta?: ReactNode;
  price?: ReactNode;
  onTap?: () => void;
  onInfo?: () => void;
  muted?: boolean;
  label?: string;
  infoLabel?: string;
  control?: ReactNode;
  className?: string;
  mainClassName?: string;
  selected?: boolean;
  expanded?: boolean;
  size?: number;
};

/** The control and the help button are siblings of the tap zone. The price belongs to the action. */
export function GameRow({art,title,detail,meta,price,onTap,onInfo,muted,label,infoLabel,control,className,mainClassName,selected,expanded,size,kind,hideInfo,disabled,placement}:RowProps) {
  const run = (muted && onInfo ? onInfo : onTap) ?? onInfo;
  const press = usePress(() => run?.(), () => onInfo?.());
  const mainClass = ["game-row-main",mainClassName].filter(Boolean).join(" ");
  const content = <>
    {art && <Art art={art} size={size}/>}
    <span className="game-row-copy">
      <span className="game-row-title">{title}</span>
      {detail != null && <span className="game-row-detail">{detail}</span>}
      {meta != null && <span className="game-row-meta">{meta}</span>}
    </span>
    {price != null && <span className="game-row-price">{price}</span>}
  </>;
  return <div className={("game-row " + (className ?? "")).trim()} data-muted={muted || undefined}
    data-mechanic="row" data-kind={kind} data-placement={placement} data-without-art={!art || undefined}>
    {run ? <button type="button" className={mainClass} aria-label={label} aria-pressed={selected} aria-expanded={expanded} disabled={disabled}
      {...(onInfo ? press : {onClick:run})}>{content}</button>
      : <div className={mainClass}>{content}</div>}
    {control != null ? <div className="game-row-control">{control}</div> :
      !hideInfo && onInfo && <button type="button" className="game-row-info" aria-haspopup="dialog"
        aria-label={infoLabel ?? ("Описание. " + (typeof title === "string" ? title : label || "Подробнее"))}
        onClick={onInfo}><IconInfoCircle size={19} stroke={1.7} aria-hidden /></button>}
  </div>;
}
