import { useId, useLayoutEffect, useRef, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconInfoCircle, IconX } from "@tabler/icons-react";
import { usePress } from "./press";
import { Art } from "./Art";
import { titleText } from "./library/TitleText";
import "./Sheet.css";

interface Props {
  presentation?: {kind: string; mode: string};
  open: boolean;
  title?: ReactNode;
  subtitle?: ReactNode;
  art?: string;
  label?: string;
  onInfo?: () => void;
  footer?: ReactNode;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

type Layer = { dialog: HTMLDialogElement; close: () => void };
const layers: Layer[] = [];
// A second tap at the same physical location can land on a new button exposed by
// closing the first sheet. Do not delay the first tap, other controls, keyboard
// actions or a counter that is still in the same dialog.
let releaseGuard: (() => void) | undefined;
function protectTap(e: ReactMouseEvent<HTMLDialogElement>) {
  if (e.detail === 0 || e.button !== 0 || !e.isTrusted) return;
  const {currentTarget: origin, clientX, clientY} = e;
  releaseGuard?.();
  const guard = (next: MouseEvent) => {
    if (origin.open || !next.isTrusted || next.button !== 0 || next.type === "click" && next.detail === 0) return;
    if (Math.hypot(next.clientX - clientX, next.clientY - clientY) > 12) {
      remove();
      return;
    }
    next.preventDefault();
    next.stopImmediatePropagation();
  };
  const timer = window.setTimeout(remove, 270);
  function remove() {
    clearTimeout(timer);
    window.removeEventListener("pointerdown", guard, true);
    window.removeEventListener("click", guard, true);
    releaseGuard = undefined;
  }
  releaseGuard = remove;
  window.addEventListener("pointerdown", guard, true);
  window.addEventListener("click", guard, true);
}
const flag = "__sheetLayer";
function layerDepth(state: unknown) {
  const value = (state as Record<string, unknown> | null)?.[flag];
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value < history.length ? value : 0;
}
let entries = typeof window === "undefined" ? 0 : layerDepth(history.state);
let stepping = false;
let queue = false;

// The modal stack is also the mobile Back stack. Replacing a draft with a
// result in the same commit leaves the depth unchanged. Never put data into a URL.
function syncBackStack() {
  if (queue || typeof window === "undefined") return;
  queue = true;
  queueMicrotask(() => {
    queue = false;
    if (stepping) return;
    try {
      if (entries > layers.length && history.state?.[flag]) {
        stepping = true;
        history.go(layers.length - entries);
      } else {
        while (entries < layers.length) {
          history.pushState({ ...history.state, [flag]: entries + 1 }, "");
          entries++;
        }
      }
    } catch {
      // Sandboxed views can disable session history. Escape and close remain usable.
      stepping = false;
    }
  });
}
if (typeof window !== "undefined") {
  window.addEventListener("popstate", event => {
    const depth = layerDepth(event.state);
    const dismiss = !stepping && entries > depth;
    entries = depth;
    stepping = false;
    if (dismiss) layers.at(-1)?.close();
    syncBackStack();
  });
  // Reload keeps the browser's prior dialog entries, while the new tree starts closed.
  // Reconcile before the next tap, so Back never lands on a discarded help card.
  if (entries) syncBackStack();
}

function LayerDialog({ onClose, onInfo, title, subtitle, art, footer, label, className, children, presentation }: Props) {
  const explain = usePress(() => onInfo?.(), () => onInfo?.());
  const infoButton = useRef<HTMLButtonElement>(null);
  const captionPress = usePress(() => {}, () => {
    infoButton.current?.focus({preventScroll:true});
    onInfo?.();
  });
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const titleId = useId();
  const pressedOutside = useRef(false);
  const pressedHere = useRef(false);
  const openAt = useRef(0);
  useLayoutEffect(() => {
    const node = ref.current!;
    const previous = document.activeElement;
    const layer: Layer = {dialog: node, close: () => close.current()};
    layers.push(layer);
    openAt.current = performance.now();
    node.showModal();
    syncBackStack();

    const header = node.querySelector<HTMLElement>(".sheet-title")!;
    const footer = node.querySelector<HTMLElement>(".sheet-footer");
    // A late text-size change can leave the dialog's width unchanged. Listen
    // to the caption as well, so that the buttons stay above a wrapped title.
    function stackHeader() {
      const em = parseFloat(getComputedStyle(node).fontSize);
      node.toggleAttribute("data-stacked",node.clientWidth <= 14 * em);
    }
    stackHeader();
    let lastHeight = 0;
    let reveal = 0;
    let reflow = 0;
    function fit() {
      const view = window.visualViewport;
      if (!view || view.scale !== 1) return;
      const resized = lastHeight > 0 && view.height !== lastHeight;
      lastHeight = view.height;
      node.style.setProperty("--sheet-visible", view.height + "px");
      node.style.setProperty("--sheet-offset", view.offsetTop + "px");
      // The viewport can stay tall while large text consumes all room for the body.
      const reserved = header.offsetHeight + (footer?.offsetHeight ?? 0);
      node.toggleAttribute("data-short", view.height < 400 || view.height - reserved < 200);
      // With a keyboard the whole sheet can take over scrolling from its body.
      // Reveal the active field in the new scroller once layout has settled.
      // A viewport pan alone must not undo the user's own scroll.
      if (resized) {
        cancelAnimationFrame(reveal);
        const field = document.activeElement;
        if (field instanceof HTMLElement && node.contains(field) &&
            field.matches("input, textarea, select, [contenteditable=true]")) {
          reveal = requestAnimationFrame(() => {
            if (node.open && document.activeElement === field) {
              field.scrollIntoView({block:"center", inline:"nearest", behavior:"instant"});
            }
          });
        }
      }
    }
    fit();
    const observe = typeof ResizeObserver === "function" ? new ResizeObserver(()=>{
      cancelAnimationFrame(reflow);
      reflow = requestAnimationFrame(()=>{ stackHeader(); fit(); });
    }) : undefined;
    observe?.observe(header);
    if (footer) observe?.observe(footer);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return () => {
      cancelAnimationFrame(reveal);
      cancelAnimationFrame(reflow);
      observe?.disconnect();
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      const top = layers.at(-1) === layer;
      layers.splice(layers.indexOf(layer), 1);
      node.close();
      syncBackStack();
      if (top && previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  const content = (
    <dialog ref={ref} className={("sheet-dialog " + (className ?? "")).trim()}
      data-mechanic={presentation && "card"} data-kind={presentation?.kind} data-mode={presentation?.mode}
      aria-modal="true" aria-label={label || (!title ? "Подробности" : undefined)}
      aria-labelledby={title && !label ? titleId : undefined}
      onPointerDownCapture={e => {
        // A hold can open this sheet under a finger still touching the old layer.
        // Its eventual release is not a tap that started in this sheet.
        pressedHere.current = e.target instanceof Element && e.target.closest("dialog") === e.currentTarget;
      }}
      onPointerCancelCapture={() => { pressedHere.current = false; }}
      onClickCapture={e => {
        if (pressedHere.current) protectTap(e);
        pressedHere.current = false;
      }}
      onCancel={e => {e.preventDefault(); onClose();}}
      onPointerDown={e => { pressedOutside.current = e.target === e.currentTarget; e.stopPropagation(); }}
      onClick={e => {
        e.stopPropagation();
        if (e.target === e.currentTarget && pressedOutside.current && performance.now() - openAt.current > 350) onClose();
        pressedOutside.current = false;
      }}>
      <div className="sheet">
        <header className={"sheet-title" + (art ? " with-art" : "")}>
          {art && <Art art={art} size={72} />}
          <div className="sheet-caption" {...(onInfo ? captionPress : {})}>
            {title && <h2 id={titleId}>{typeof title === "string" ? titleText(title) : title}</h2>}
            {subtitle && <div className="sheet-subtitle">{subtitle}</div>}
          </div>
          {onInfo && <button type="button" className="ghost roll-info" ref={infoButton}
            aria-label={presentation?.kind==="roll"?"Описание броска":typeof title==="string"?"Описание. "+title:"Открыть описание"}
            aria-haspopup="dialog" {...explain}>
            <IconInfoCircle size={18} aria-hidden />
          </button>}
          <button type="button" className="sheet-close ghost" onClick={onClose} aria-label="Закрыть"><IconX size={21} stroke={1.7} /></button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-footer">{footer}</footer>}
      </div>
    </dialog>
  );
  return typeof document === "undefined" ? content : createPortal(content, document.body);
}

/** A native modal owns focus and inertness. Nested help leaves the parent mounted. */
export function Sheet(props: Props) {
  return props.open ? <LayerDialog {...props} /> : null;
}
