import { SystemSymbol } from "./SystemSymbol";
import { SystemMessage } from "./Notice";
import { useId, useLayoutEffect, useRef, type ComponentPropsWithRef, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { IconButton } from "./Button";
import "./Fields.css";

// The native control stays in the caller's label, grid or form. Only a supplied
// label adds a label element. Messages are siblings so they don't change its name.
type FieldNotes = {
  label?: ReactNode;
  labelClassName?: string;
  help?: ReactNode;
  error?: string | null;
  reason?: string | null;
};
type NativeInput = Omit<ComponentPropsWithRef<"input">, "type" | "children">;
type ValueEvent = { onValueChange?: (value: string) => void };
type Entry<T extends string> = NativeInput & FieldNotes & ValueEvent & { type?: T };
type Choice = NativeInput & FieldNotes & { onCheckedChange?: (checked: boolean) => void };
type Kind = "text" | "search" | "numeric" | "checkbox" | "radio" | "color" | "file" | "select" | "textarea";
type FieldAttributes = Pick<ComponentPropsWithRef<"input">,
  "id" | "title" | "disabled" | "aria-invalid" | "aria-description" | "aria-describedby" | "aria-errormessage">;

function useField<P extends FieldAttributes & FieldNotes>(props: P, kind: Kind) {
  const { label, labelClassName, help, error, reason, ...native } = props;
  const uid = useId();
  const helpId = help ? uid + "-help" : undefined;
  const reasonId = reason ? uid + "-reason" : undefined;
  const errorId = error ? uid + "-error" : undefined;
  const described = [props["aria-describedby"], helpId, reasonId, errorId].filter(Boolean).join(" ");
  const toggle = kind === "checkbox" || kind === "radio";
  const attrs = {
    ...native,
    "data-field": kind,
    "aria-invalid": error ? true : props["aria-invalid"],
    "aria-errormessage": errorId ?? props["aria-errormessage"],
    "aria-describedby": described || undefined,
    "aria-description": props["aria-description"] ?? props.title,
    disabled: reason ? true : props.disabled,
  };
  function render(control: ReactElement) {
    return <>
      {label == null ? control : <label htmlFor={props.id} className={labelClassName} data-field-label={toggle ? "choice" : "entry"}>
        {toggle ? <>{control}{label}</> : <>{label}{control}</>}
      </label>}
      {helpId && <small id={helpId} data-field-note="help">{help}</small>}
      {reasonId && <small id={reasonId} data-field-note="reason">{reason}</small>}
      {errorId && <SystemMessage as="small" id={errorId} className="bad-box" data-field-note="error" role="alert">{error}</SystemMessage>}
    </>;
  }
  return { attrs, render };
}

// Keep controlled input synchronous, including composition updates. Confirming
// an IME candidate must not trigger an Enter shortcut or an enclosing dialog.
function entryKey<T extends HTMLInputElement | HTMLTextAreaElement>(handler?: (event: KeyboardEvent<T>) => void) {
  return (event: KeyboardEvent<T>) => {
    if (event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
      event.stopPropagation();
      return;
    }
    handler?.(event);
  };
}

function EntryControl({ kind, onValueChange, onChange, onKeyDown, ...props }:
  Entry<"number" | "text" | "search" | "color"> & { kind: "numeric" | "text" | "search" | "color" }) {
  const { attrs, render } = useField(props, kind);
  return render(<input {...attrs} onKeyDown={entryKey<HTMLInputElement>(onKeyDown)}
    onChange={!onValueChange ? onChange : event => {
      onChange?.(event);
      if (!event.defaultPrevented) onValueChange(event.currentTarget.value);
    }}/>);
}

export function TextField(props: Entry<"text">) {
  return <EntryControl {...props} kind="text"/>;
}

export function SearchField(props: Entry<"search">) {
  return <EntryControl enterKeyHint="search" {...props} type="search" kind="search"/>;
}

/** A temporary minus, a blank or an incomplete roll is still the user's draft.
 * Parsing, clamping and committing a number belong to the individual rule. */
export function NumericField(props: Entry<"number" | "text">) {
  const negative = props.min == null || Number(props.min) < 0;
  const mode = props.type === "number" && negative ? undefined : "numeric";
  return <EntryControl inputMode={mode} {...props} kind="numeric"/>;
}

export function ColorField(props: Entry<"color">) {
  return <EntryControl {...props} type="color" kind="color"/>;
}

export function FileField(props: Omit<NativeInput,"value" | "defaultValue"> & FieldNotes & { type?: "file" }) {
  const { attrs, render } = useField(props,"file");
  return render(<input {...attrs} type="file"/>);
}

export function ChoiceField({ type, onCheckedChange, onChange, ...props }: Choice & { type: "radio" | "checkbox" }) {
  const { attrs, render } = useField(props,type);
  return render(<input {...attrs} type={type} onChange={!onCheckedChange ? onChange : event => {
    onChange?.(event);
    if (!event.defaultPrevented) onCheckedChange(event.currentTarget.checked);
  }}/>);
}

export function CheckboxField(props: Choice & { type?: "checkbox" }) {
  return <ChoiceField {...props} type="checkbox"/>;
}

export function RadioField(props: Choice & { type?: "radio" }) {
  return <ChoiceField {...props} type="radio"/>;
}

// Small cards cannot wrap the selected option inside a native select. The
// actual control remains the only focus and touch target. Read its real label
// (including optgroups) after React has reconciled both choices and value.
function LabelledSelect({children}: {children:ReactElement}) {
  const caption = useRef<HTMLSpanElement>(null);
  function sync() {
    const text = caption.current;
    const field = text?.parentElement?.previousElementSibling;
    if (text && field instanceof HTMLSelectElement) text.textContent = field.selectedOptions[0]?.label ?? "";
  }
  useLayoutEffect(sync);
  return <span data-field-select="" onChange={sync}>
    {children}
    <span aria-hidden="true" data-select-caption=""><span ref={caption}/><SystemSymbol id="system:chevron-down" size={16}/></span>
  </span>;
}

export function SelectField({ onValueChange, onChange, ...props }: ComponentPropsWithRef<"select"> & FieldNotes & ValueEvent) {
  const { attrs, render } = useField(props,"select");
  const select = <select {...attrs} onChange={!onValueChange ? onChange : event => {
    onChange?.(event);
    if (!event.defaultPrevented) onValueChange(event.currentTarget.value);
  }}/>;
  return render(props.label != null && !props.multiple && !props.size ? <LabelledSelect>{select}</LabelledSelect> : select);
}

export function TextAreaField({ onValueChange, onChange, onKeyDown, ...props }:
  ComponentPropsWithRef<"textarea"> & FieldNotes & ValueEvent) {
  const { attrs, render } = useField(props,"textarea");
  return render(<textarea {...attrs} onKeyDown={entryKey<HTMLTextAreaElement>(onKeyDown)}
    onChange={!onValueChange ? onChange : event => {
      onChange?.(event);
      if (!event.defaultPrevented) onValueChange(event.currentTarget.value);
    }}/>);
}

/** Inherits the browser's grouping, first-legend exemption and disabled state. */
export function FieldGroup({ children, legend, ...props }: ComponentPropsWithRef<"fieldset"> & { legend?: ReactNode }) {
  return <fieldset {...props} data-field-group="">
    {legend != null && <legend>{legend}</legend>}{children}
  </fieldset>;
}

export type CounterProps = {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
  label?: string;
  disabled?: boolean;
};

export function Counter({value, min=0, max, suffix, onChange, label, disabled}: CounterProps) {
  const adjust = (step: 1 | -1) => {
    const next = Math.max(min, Math.min(max ?? Infinity, value + step));
    if (!disabled && next !== value) onChange(next);
  };
  return <div className="row counter" data-field="counter" role={label ? "group" : undefined} aria-label={label}>
    <IconButton className="small" label="Меньше" disabled={disabled || value <= min} onClick={() => adjust(-1)}><SystemSymbol id="system:decrease"/></IconButton>
    <SystemMessage as="span" liveOnly aria-live="polite" aria-atomic="true">{value}{suffix && <span className="faint">{suffix}</span>}</SystemMessage>
    <IconButton className="small" label="Больше" disabled={disabled || (max != null && value >= max)} onClick={() => adjust(1)}><SystemSymbol id="system:increase"/></IconButton>
  </div>;
}
