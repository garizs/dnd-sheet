import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type MouseEvent } from "react";

const holdMs = 460;
const slop = 10;

/** Use on the primary button only. Keyboard and assistive technology synthesize clicks without a pointer. */
export function usePress(onTap: () => void, onLong: () => void) {
  const pending = useRef<{
    node: HTMLElement; id: number; x: number; y: number; timer: number; cleanup: () => void;
  } | null>(null);
  const suppress = useRef(false);
  const latest = useRef(onLong);
  latest.current = onLong;

  function stop() {
    const start = pending.current;
    if (!start) return;
    window.clearTimeout(start.timer);
    start.node.removeAttribute("data-holding");
    start.cleanup();
    pending.current = null;
  }
  function cancel() {
    if (pending.current) suppress.current = true;
    stop();
  }
  useEffect(() => () => stop(), []);
  function begin(e: ReactPointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    stop();
    suppress.current = false;
    const node = e.currentTarget;
    node.dataset.holding = "";
    const timer = window.setTimeout(() => {
      if (!pending.current || !node.isConnected) return;
      cancel();
      node.focus({preventScroll:true});
      latest.current();
      navigator.vibrate?.(12);
    }, holdMs);
    pending.current = { node, timer, id: e.pointerId, x: e.clientX, y: e.clientY, cleanup: () => {
      window.removeEventListener("scroll", cancel, true);
      window.removeEventListener("blur", cancel);
    } };
    window.addEventListener("scroll", cancel, true);
    window.addEventListener("blur", cancel);
  }
  function move(e: ReactPointerEvent<HTMLElement>) {
    const start = pending.current;
    if (start?.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > slop) cancel();
  }
  return {
    onPointerDown: begin,
    onPointerMove: move,
    onPointerUp(e: ReactPointerEvent<HTMLElement>) {
      move(e);
      if (pending.current?.id === e.pointerId) {
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) cancel();
        stop();
      }
    },
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(e: MouseEvent) {
      e.preventDefault();
      if (!suppress.current || e.button === 2) {
        stop();
        suppress.current = true;
        onLong();
      }
    },
    onClick(e: MouseEvent) {
      if (suppress.current && e.detail !== 0) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      suppress.current = false;
      onTap();
    },
  };
}
