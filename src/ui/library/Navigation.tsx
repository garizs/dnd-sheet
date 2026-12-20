import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { Button } from "./Button";
import { SystemSymbol, type SystemSymbolId } from "./SystemSymbol";

type Entry<Id extends string> = { id:Id; label:string; disabled?:boolean; reason?:string };
type SheetTab<Id extends string> = Entry<Id> & {icon:SystemSymbolId};

export const SHEET_TABS = [
  { id:"main", label:"Лист", icon:"system:user" },
  { id:"combat", label:"Бой", icon:"system:swords" },
  { id:"magic", label:"Магия", icon:"system:sparkles" },
  { id:"items", label:"Вещи", icon:"system:backpack" },
  { id:"features", label:"Умения", icon:"system:medal" },
  { id:"lore", label:"Лор", icon:"system:book" },
  { id:"notes", label:"Заметки", icon:"system:notes" },
] as const satisfies readonly SheetTab<string>[];
export type SheetTabId = typeof SHEET_TABS[number]["id"];

function moveFocus(e:KeyboardEvent<HTMLElement>) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
      !["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
  const choices=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(":scope > button:enabled"));
  const index=choices.indexOf(e.target as HTMLButtonElement);
  if (index<0) return;
  const step=e.key==="ArrowRight"?1:-1;
  const next=e.key==="Home"?0:e.key==="End"?choices.length-1:(index+choices.length+step)%choices.length;
  e.preventDefault();
  choices[next].focus();
}

function showButton(nav:HTMLElement,button:HTMLElement) {
  const bounds=nav.getBoundingClientRect();
  const rect=button.getBoundingClientRect();
  if (rect.left<bounds.left || rect.right>bounds.right) {
    nav.scrollLeft+=(rect.left+rect.right-bounds.left-bounds.right)/2;
  }
}

type TabsProps<Id extends string> = {
  items:readonly SheetTab<Id>[];
  value:Id;
  onChange:(id:Id)=>void;
  onReselect?:(id:Id)=>void;
};

/** These are page destinations. Keep native Tab stops, use arrows for focus only,
 * and leave character-specific availability and page state with the caller. */
export function SheetTabs<Id extends string>({items,value,onChange,onReselect}:TabsProps<Id>) {
  const row=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const nav=row.current;
    const active=nav?.querySelector<HTMLButtonElement>('[aria-current="page"]');
    if (!nav || !active) return;
    showButton(nav,active);
    if (typeof ResizeObserver!=="function") return;
    const observer=new ResizeObserver(()=>{
      const focus=nav.ownerDocument.activeElement;
      showButton(nav,focus instanceof HTMLElement && nav.contains(focus) && focus.matches(":focus-visible") ? focus : active);
    });
    observer.observe(nav);
    for (const item of nav.children) observer.observe(item);
    return ()=>observer.disconnect();
  },[value,items]);
  return <nav className="bottomnav" aria-label="Вкладки персонажа">
    <div ref={row} className="inner" onKeyDown={moveFocus} onFocus={e=>showButton(e.currentTarget,e.target)}>
      {items.map(({id,label,icon,disabled,reason})=>{
        const selected=value===id;
        return <Button key={id} className={selected?"on":""} aria-current={selected?"page":undefined}
          disabled={disabled} reason={reason} onClick={()=>selected ? onReselect?.(id) : onChange(id)}>
          <SystemSymbol id={icon} size={21} stroke={selected?2.3:1.75}/>
          {label}
        </Button>;
      })}
    </div>
  </nav>;
}

type Destination = string | RefObject<HTMLElement | null>;
export function focusSection(destination:Destination) {
  const target=typeof destination==="string"?document.getElementById(destination):destination.current;
  if (!target) return;
  if (!target.hasAttribute("tabindex") && target.tabIndex<0) target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"start"});
}

type SectionNavProps = {
  label:string;
  items:readonly (Entry<string> & {target?:Destination})[];
  className?:string;
  buttonClassName?:string;
  /** Dismiss the current layer before moving focus to a destination under it. */
  onLeave?:()=>void;
};

export function SectionNav({label,className,buttonClassName,items,onLeave}:SectionNavProps) {
  return <nav aria-label={label} className={className} onKeyDown={moveFocus}>
    {items.map(({id,label,target,disabled,reason})=>
      <Button key={id} className={buttonClassName} disabled={disabled} reason={reason} onClick={()=>{
        if (!onLeave) return focusSection(target ?? id);
        onLeave();
        requestAnimationFrame(()=>focusSection(target ?? id));
      }}>{label}</Button>)}
  </nav>;
}
