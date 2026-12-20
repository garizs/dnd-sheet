import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type MouseEvent } from "react";

const holdMs = 460;
const slop = 10;

// A scroll event can arrive one frame after the element has stopped moving.
// Compare offsets at pointerdown, including scrollable bodies of nested cards.
function observeOffsets(node: HTMLElement) {
  const origins: { el: HTMLElement; left: number; top: number }[] = [];
  for (let el: HTMLElement | null = node; el; el = el.parentElement) {
    origins.push({ el, left: el.scrollLeft, top: el.scrollTop });
  }
  return () => origins.some(({ el, left, top }) => el.scrollLeft !== left || el.scrollTop !== top);
}

/** Use on the primary button only. Keyboard and assistive technology synthesize clicks without a pointer. */
export function usePress(onTap: () => void, onLong: () => void) {
  const pending = useRef<{
    node: HTMLElement; id: number; x: number; y: number; timer: number; cleanup: () => void;
    scrolled: () => boolean;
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
    // Assistive activation can send a full synthetic pointer sequence without
    // screen coordinates. Its click is intentional, even when detail is 1.
    // Do not start a hold or reject a release outside the physical target.
    if (!e.isTrusted && e.clientX === 0 && e.clientY === 0) return;
    const node = e.currentTarget;
    const scrolled = observeOffsets(node);
    const onScroll = () => { if (scrolled()) cancel(); };
    node.dataset.holding = "";
    const timer = window.setTimeout(() => {
      if (!pending.current || !node.isConnected) return;
      if (scrolled()) return cancel();
      cancel();
      node.focus({preventScroll:true});
      latest.current();
      navigator.vibrate?.(12);
    }, holdMs);
    pending.current = { node, timer, scrolled, id: e.pointerId, x: e.clientX, y: e.clientY, cleanup: () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("blur", cancel);
    } };
    window.addEventListener("scroll", onScroll, true);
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
        if (pending.current.scrolled()) return cancel();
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
