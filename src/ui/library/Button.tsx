import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { usePress } from "../press";
import "./Button.css";

export type ButtonVariant = "plain" | "primary" | "secondary" | "danger" | "ghost";
type NativeButton = ComponentPropsWithRef<"button">;
export type ButtonProps = NativeButton & {
  variant?: ButtonVariant;
  pressed?: boolean | "mixed";
  expanded?: boolean;
  pending?: boolean;
  reason?: string | null;
  onLongPress?: () => void;
};

const classes = (...parts:(string | false | undefined)[]) => parts.filter(Boolean).join(" ") || undefined;
const native = (props:NativeButton) => <button {...props}/>;

// Only controls with an alternate gesture need to track pointer movement. Preserve
// a native click for keyboard activation and the caller's event for short taps.
function Holdable({ onLongPress, ...props }: NativeButton & { onLongPress: () => void }) {
  const gesture = usePress(() => {}, () => { if (!props.disabled) onLongPress(); });
  return native({
    ...props,
    onPointerDown(e) {
      props.onPointerDown?.(e);
      if (!props.disabled && !e.defaultPrevented) gesture.onPointerDown(e);
    },
    onPointerUp(e) { gesture.onPointerUp(e); props.onPointerUp?.(e); },
    onPointerMove(e) { gesture.onPointerMove(e); props.onPointerMove?.(e); },
    onPointerLeave(e) { gesture.onPointerLeave(); props.onPointerLeave?.(e); },
    onPointerCancel(e) { gesture.onPointerCancel(); props.onPointerCancel?.(e); },
    onContextMenu(e) {
      props.onContextMenu?.(e);
      if (!props.disabled && !e.defaultPrevented) gesture.onContextMenu(e);
    },
    onClick(e) {
      gesture.onClick(e);
      if (!props.disabled && !e.defaultPrevented) props.onClick?.(e);
    },
  });
}

function ButtonControl({
  kind, variant = "plain", type = "button", className, pending, disabled, reason,
  pressed, expanded, onLongPress, ...props
}: ButtonProps & { kind?: "icon" }) {
  const id = useId();
  const reasonId = reason ? id + "-reason" : undefined;
  const selected = pressed ?? props["aria-pressed"];
  const control = {
    ...props, type, disabled: !!(pending || disabled || reason),
    className: classes(variant !== "plain" && variant, className),
    "aria-busy": pending || props["aria-busy"],
    "aria-pressed": selected,
    "aria-expanded": expanded ?? props["aria-expanded"],
    "aria-describedby": classes(props["aria-describedby"], reasonId),
    "aria-description": props["aria-description"] ?? (props["aria-describedby"] || reason ? undefined : props.title),
    "data-button": kind ?? (selected == null ? "button" : "toggle"),
    "data-pending": pending || undefined,
  };
  const button = onLongPress ? <Holdable {...control} onLongPress={onLongPress}/> : native(control);
  return <>{button}{reason && <span id={reasonId} className="mechanic-blocked" data-fact="reason">{reason}</span>}</>;
}

/** A plain button inherits its surrounding layout. A reason disables the action
 * and is associated with it alongside any price or instructions. */
export function Button(props: ButtonProps) {
  return <ButtonControl {...props}/>;
}

export type IconButtonProps = ButtonProps & { children: ReactNode } & (
  | { label: string }
  | { "aria-label": string; label?: never }
  | { "aria-labelledby": string; label?: never }
);
export function IconButton({label, ...props}: IconButtonProps) {
  return <ButtonControl {...props} kind="icon" aria-label={label ?? props["aria-label"]}/>;
}

export type SegmentOption<T extends string | number> = {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  title?: string;
};
export type SegmentedProps<T extends string | number> =
  Omit<ComponentPropsWithRef<"div">, "children" | "onChange" | "role"> & {
    label: string;
    layout?: "connected" | "separate";
    value: T;
    options: readonly SegmentOption<T>[];
    onChange: (value: T) => void;
    disabled?: boolean;
  };

/** A group of native pressed buttons with one selected value. */
export function Segmented<const T extends string | number>({
  label, value, options, onChange, className, disabled, layout = "connected", ...props
}: SegmentedProps<T>) {
  return <div {...props} className={classes(layout === "connected" && "seg",className)}
    role="group" aria-label={label} data-segmented={layout}>
    {options.map(option => <Button key={option.value}
      title={option.title} className={value === option.value ? "on" : undefined}
      pressed={value === option.value} disabled={disabled || option.disabled}
      onClick={() => { if (option.value !== value) onChange(option.value); }}>
      {option.label}
    </Button>)}
  </div>;
}
