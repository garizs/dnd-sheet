import { createElement, useEffect, useLayoutEffect, useRef, useState, type ComponentPropsWithRef } from "react";
import { Button, IconButton } from "./Button";
import { SystemSymbol } from "./SystemSymbol";
import "./Notice.css";

type Host = "div" | "p" | "span" | "b" | "strong" | "small";
type MessageProps<T extends Host> = Omit<ComponentPropsWithRef<T>,"role"> & {
  as?: T;
  role?: "alert" | "status";
  /** Counters announce changes to individual values, without the implicit atomic status role. */
  liveOnly?: boolean;
};

export function SystemMessage<T extends Host="div">({
  as, role, liveOnly, ...props
}: MessageProps<T>) {
  return createElement(as ?? "div", {
    ...props, role: liveOnly ? undefined : role ?? "status",
    "aria-live": props["aria-live"] ?? (liveOnly ? "polite" : undefined),
    "data-message": liveOnly ? "live" : role ?? "status",
  });
}

type Notification = {
  id:string; text:string; sticky?:boolean;
  action?:{label:string;run:()=>void};
};
type NoticeProps = {
  notice: Notification | null;
  onDismiss: () => void;
  isCurrent: (id:string) => boolean;
};

/** The caller owns the queue. Do not let an expired timer or an old tap dismiss
 * a newer message. A pending action stays available while being read or touched. */
export function Notice({notice,onDismiss,isCurrent}: NoticeProps) {
  const bar = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  useLayoutEffect(()=>{
    const node=bar.current;
    if (!node) return;
    const {activeElement,body,documentElement}=node.ownerDocument;
    if (activeElement instanceof HTMLElement && activeElement!==body && !node.contains(activeElement)) origin.current=activeElement;
    const fit=()=>documentElement.style.setProperty("--notice-offset",node.offsetHeight+"px");
    fit();
    const resize=typeof ResizeObserver==="function"?new ResizeObserver(fit):undefined;
    resize?.observe(node);
    return ()=>{
      resize?.disconnect();
      documentElement.style.removeProperty("--notice-offset");
    };
  },[notice]);
  useEffect(()=>{
    if (!notice || notice.sticky || focused || touching) return;
    const t=window.setTimeout(()=>{
      if (isCurrent(notice.id)) onDismiss();
    },10000);
    return ()=>window.clearTimeout(t);
  },[notice,focused,touching,onDismiss,isCurrent]);

  if (!notice) return null;
  const finish=(run?:()=>void)=>{
    if (!isCurrent(notice.id)) return;
    if (bar.current?.contains(document.activeElement) && origin.current?.isConnected) {
      origin.current.focus({preventScroll:true});
    }
    setFocused(false);
    setTouching(false);
    onDismiss();
    run?.();
  };
  return <SystemMessage className="notice" ref={bar}
    onFocus={e=>{
      if (e.relatedTarget instanceof HTMLElement && !e.currentTarget.contains(e.relatedTarget)) origin.current=e.relatedTarget;
      setFocused(true);
    }}
    onBlur={e=>{ if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
    onPointerDown={()=>setTouching(true)}
    onPointerCancel={()=>setTouching(false)}
    onPointerLeave={()=>setTouching(false)}
    onPointerUp={()=>setTouching(false)}>
    <div className="notice-box">
      <span className="grow">{notice.text}</span>
      {notice.action && <Button className="small primary" onClick={()=>finish(notice.action?.run)}>
        {notice.action.label}
      </Button>}
      <IconButton className="ghost small" label="Скрыть" onClick={()=>finish()}><SystemSymbol id="system:close" size={18}/></IconButton>
    </div>
  </SystemMessage>;
}
