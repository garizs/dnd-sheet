import { createContext, useContext, useId, useRef, type ComponentPropsWithRef, type ReactNode } from "react";
import "./Disclosure.css";

type NativeDetails = ComponentPropsWithRef<"details">;
type NativeSummary = ComponentPropsWithRef<"summary">;
type Availability = { disabled?:boolean; reason?:string };
type DisclosureProps = NativeDetails & Availability & {
  summary?: ReactNode;
  indicator?: "chevron";
  onOpenChange?: (open:boolean) => void;
};
const AvailabilityContext = createContext<Availability>({});

/** Keep the native open attribute, name groups, summary semantics and direct DOM children.
 * An external jump can still open the element through its ref or closest("details"). */
export function Disclosure({
  summary, children, indicator, disabled, reason, onOpenChange, onToggle, onFocusCapture, onBlurCapture, ...props
}: DisclosureProps) {
  const focusedInside = useRef(false);
  return <AvailabilityContext.Provider value={{disabled,reason}}>
    <details {...props} data-indicator={indicator}
      onFocusCapture={e=>{
        focusedInside.current = e.currentTarget.contains(e.target);
        onFocusCapture?.(e);
      }}
      onBlurCapture={e=>{
        // Some engines blur the hidden control before dispatching toggle.
        if (e.currentTarget.open || e.relatedTarget) focusedInside.current = false;
        onBlurCapture?.(e);
      }}
      onToggle={e=>{
        const node = e.currentTarget;
        if (e.target !== node) return;
        if (!node.open && focusedInside.current) {
          const {activeElement,body}=node.ownerDocument;
          if (activeElement===body || node.contains(activeElement)) {
            node.querySelector<HTMLElement>(":scope > summary")?.focus({preventScroll:true});
          }
          focusedInside.current=false;
        }
        onToggle?.(e);
        onOpenChange?.(node.open);
      }}>
      {summary !== undefined && <DisclosureSummary>{summary}</DisclosureSummary>}
      {children}
    </details>
  </AvailabilityContext.Provider>;
}

/** Pass rich headings as children. No duplicate keyboard handler for native activation. */
export function DisclosureSummary({
  children, onClick, ...props
}: NativeSummary) {
  const {disabled,reason} = useContext(AvailabilityContext);
  const reasonId=useId();
  const locked=disabled || !!reason;
  return <summary {...props} aria-disabled={locked || props["aria-disabled"]}
    aria-describedby={[props["aria-describedby"],reason && reasonId].filter(Boolean).join(" ") || undefined}
    onClick={e=>{
      if (locked) e.preventDefault();
      else onClick?.(e);
    }}>
    {children}
    {reason && <span id={reasonId} className="mechanic-blocked" data-fact="reason">{reason}</span>}
  </summary>;
}
