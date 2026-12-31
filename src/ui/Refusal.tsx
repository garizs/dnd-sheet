import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useStore } from "../state/store";
import "./Refusal.css";

/** The control the player has pressed last. The answer of the table comes later, when the button may have lost its focus. */
let pressed: Element | undefined;
if (typeof document !== "undefined") for (const kind of ["click", "change"]) document.addEventListener(kind, e => {
  if (e.isTrusted && e.target instanceof Element) pressed = e.target.closest("button, a, input, select, textarea, label") ?? undefined;
}, true);

const shown = 8000, edge = 8;
const dismiss = (id: string) => { if (useStore.getState().refusal?.id === id) useStore.setState({ refusal: null }); };

/** Why the table has not taken an edit: next to the button that has asked for it, over any open window. */
export function Refusal() {
  const refusal = useStore(s => s.refusal), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    // The top layer: a window opened with showModal covers everything else.
    if (!node.matches(":popover-open")) node.showPopover?.();
    const at = pressed?.isConnected ? pressed.getBoundingClientRect() : undefined;
    const { offsetWidth: width, offsetHeight: height } = node, near = at?.width ? at : undefined;
    const under = near && near.bottom + edge + height < innerHeight ? near.bottom + edge : near ? near.top - edge - height : innerHeight - height - 96;
    node.style.left = Math.max(edge, Math.min((near ? near.left + near.width / 2 : innerWidth / 2) - width / 2, innerWidth - width - edge)) + "px";
    node.style.top = Math.max(edge, Math.min(under, innerHeight - height - edge)) + "px";
  }, [refusal]);
  useEffect(() => {
    if (!refusal) return;
    const hide = () => dismiss(refusal.id), timer = window.setTimeout(hide, shown);
    // The next press or a scrolled page: the words would point at nothing.
    addEventListener("pointerdown", hide, true);
    addEventListener("scroll", hide, true);
    return () => {
      clearTimeout(timer);
      removeEventListener("pointerdown", hide, true);
      removeEventListener("scroll", hide, true);
    };
  }, [refusal]);
  return refusal && <SystemMessage key={refusal.id} ref={box} role="alert" popover="manual" className="warn-box refusal" data-testid="sheet-refusal">{refusal.text}</SystemMessage>;
}
