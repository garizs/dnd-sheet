import type { ReactNode } from "react";
import { IconInfoCircle } from "@tabler/icons-react";
import { Art } from "./Art";
import { usePress } from "./press";
import "./GameRow.css";

type RowProps = {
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
  selected?: boolean;
  size?: number;
};

/** The control and the help button are siblings of the tap zone. The price belongs to the action. */
export function GameRow({art,title,detail,meta,price,onTap,onInfo,muted,label,infoLabel,control,className,selected,size}:RowProps) {
  const run = (muted && onInfo ? onInfo : onTap) ?? onInfo;
  const press = usePress(() => run?.(), () => onInfo?.());
  const content = <>
    <Art art={art} size={size}/>
    <span className="game-row-copy">
      <span className="game-row-title">{title}</span>
      {detail != null && <span className="game-row-detail">{detail}</span>}
      {meta != null && <span className="game-row-meta">{meta}</span>}
    </span>
    {price != null && <span className="game-row-price">{price}</span>}
  </>;
  return <div className={("game-row " + (className ?? "")).trim()} data-muted={muted || undefined}>
    {run ? <button type="button" className="game-row-main" aria-label={label} aria-pressed={selected}
      {...(onInfo ? press : {onClick:run})}>{content}</button>
      : <div className="game-row-main">{content}</div>}
    {control != null ? <div className="game-row-control">{control}</div> :
      onInfo && <button type="button" className="game-row-info" aria-haspopup="dialog"
        aria-label={infoLabel ?? ("Описание. " + (typeof title === "string" ? title : label || "Подробнее"))}
        onClick={onInfo}><IconInfoCircle size={19} stroke={1.7} aria-hidden /></button>}
  </div>;
}
