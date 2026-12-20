import type { ReactNode } from "react";
import { Button, IconButton, type ButtonProps } from "./Button";
import { SystemSymbol } from "./SystemSymbol";

type Trigger = Omit<ButtonProps,"children"|"onClick"|"onLongPress"|"type"> & {
  onInfo: () => void;
};
type HelpTriggerProps = Trigger & (
  | { label: string; size?: number; stroke?: number; children?: never }
  | { label?: string; children: ReactNode; size?: never; stroke?: never }
);

/** Short tap, keyboard activation and a stationary hold open the same explanation.
 * Focus the source before opening the sheet even on engines where taps skip focus. */
export function HelpTrigger({label, size=18, stroke, children, onInfo, ...props}: HelpTriggerProps) {
  const trigger: ButtonProps = {
    "aria-haspopup": "dialog", ...props,
    onClick(e) {
      e.currentTarget.focus({preventScroll:true});
      onInfo();
    },
    onLongPress: onInfo,
  };
  if (children !== undefined) return (
    <Button {...trigger} data-help="text" aria-label={label ?? props["aria-label"]}>{children}</Button>
  );
  return <IconButton {...trigger} data-help="icon" label={label!}>
    <SystemSymbol id="system:info-circle" size={size} stroke={stroke}/>
  </IconButton>;
}

export function RowHelp({label,onInfo}:{label:string;onInfo:()=>void}) {
  return <HelpTrigger className="game-row-info" label={label} size={19} stroke={1.7} onInfo={onInfo}/>;
}

export function HintBanner({children,onDismiss}:{children:ReactNode;onDismiss:()=>void}) {
  return <div className="info-box row" data-help="hint">
    <span className="grow">{children}</span>
    <Button className="ghost small" onClick={onDismiss}>Понятно</Button>
  </div>;
}
