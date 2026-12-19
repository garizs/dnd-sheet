import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BattleHud, PanelHeader, type BattleControls, type Panel } from "./BattleHud";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";

type Hero = { c: Character; sheet: Sheet };

// Keep the entire document in the fullscreen layer. Dice, targeting and the
// sheet's own dialogs can be siblings of the combat tab.
function useCombatScreen(onMap: boolean) {
  const [expanded, setExpanded] = useState(false);
  const requested = useRef(false);

  function release() {
    if (!requested.current) return;
    requested.current = false;
    if (document.fullscreenElement === document.documentElement) {
      void document.exitFullscreen().catch(() => { /* The browser may already be exiting. */ });
    }
  }

  useEffect(() => {
    if (!onMap) {
      setExpanded(false);
      return;
    }
    function changed() {
      if (requested.current && !document.fullscreenElement) {
        requested.current = false;
        setExpanded(false);
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || document.fullscreenElement) return;
      // Native map dialogs live in a shadow root and receive Escape first.
      if (event.composedPath().some((node) => node instanceof Element && node.matches("dialog[open]"))
        || document.querySelector(".overlay, dialog[open], .roll, .combat-battle[data-panel]")) return;
      release();
      setExpanded(false);
    }
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("keydown", escape);
      release();
    };
  }, [onMap]);

  async function toggle() {
    if (document.querySelector(".overlay, dialog[open]")) return;
    setExpanded(!expanded);
    if (expanded) return release();
    if (document.fullscreenElement || !document.fullscreenEnabled) return;
    requested.current = true;
    try {
      await document.documentElement.requestFullscreen();
      // The player may have left combat while the browser awaited permission.
      if (!requested.current && document.fullscreenElement === document.documentElement) await document.exitFullscreen();
    } catch {
      requested.current = false; // CSS still makes the full app area available.
    }
  }
  return { expanded, toggle };
}

export function SlotBalances({ c, sheet }: Hero) {
  return <>
    {sheet.slots.some((count) => count > 0) && <strong>Ячейки</strong>}
    {sheet.slots.map((max, i) => max > 0 && (
      <span key={i} data-spent={(c.slotsUsed[i] ?? 0) >= max}>{i + 1} ур. <b>{Math.max(0, max - (c.slotsUsed[i] ?? 0))}/{max}</b></span>
    ))}
    {sheet.pact && <span data-spent={c.pactUsed >= sheet.pact.count}>Договор · {sheet.pact.level} ур. <b>{Math.max(0, sheet.pact.count - c.pactUsed)}/{sheet.pact.count}</b></span>}
  </>;
}

type LayoutProps = Hero & {
  onMap: boolean;
  hp: number;
  board: ReactNode;
  children: ReactNode;
  reactions: ReactNode;
  hasSpells: boolean;
  onResources?: () => void;
  panel: Panel | null;
  setPanel: (value: Panel | null) => void;
  controls?: BattleControls;
};

export function CombatLayout({ onMap, hp, c, sheet, board, children, reactions, hasSpells, onResources, panel, setPanel, controls }: LayoutProps) {
  const { expanded, toggle } = useCombatScreen(onMap);
  const body = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  function jump(selector: string) {
    const target = body.current?.querySelector<HTMLElement>(selector);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  useLayoutEffect(() => {
    if (!onMap) setPanel(null);
    if (panel && onMap) {
      if (body.current) body.current.scrollTop = 0;
      body.current?.parentElement?.querySelector<HTMLButtonElement>("[data-testid=hud-close]")?.focus({ preventScroll: true });
    } else {
      opener.current?.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [panel, onMap, setPanel]);

  useEffect(() => {
    if (!onMap || !panel) return;
    function close() { setPanel(null); }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector(".overlay, dialog[open], .roll")) return;
      close();
    }
    window.addEventListener("dnd:close-combat-panel", close);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("dnd:close-combat-panel", close);
      window.removeEventListener("keydown", escape);
    };
  }, [onMap, panel, setPanel]);

  // Rotation changes layout only. Keep the same board, choices and form
  // state through rotation, view updates and fullscreen transitions.
  const drawer = onMap && !!panel;
  return (
    <div className={onMap ? "combat-battle" + (expanded ? " is-expanded" : "") : "combat-flow"} data-panel={drawer ? panel : undefined}>
      {onMap && <div className="combat-board" inert={drawer}>{board}</div>}
      {onMap && <div className="rotate-map" role="status">
        <strong>Поверните телефон горизонтально</strong>
        {controls && <button onClick={controls.sheet}>Открыть лист</button>}
      </div>}
      {onMap && <div inert={drawer}>
        <BattleHud {...{ hp, c, sheet, expanded, toggle, controls, onResources }}
          open={value => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            setPanel(value);
          }} />
      </div>}
      {drawer && <div className="hud-scrim" onClick={() => setPanel(null)} />}
      <div className="combat-panel" role={drawer ? "region" : undefined} aria-labelledby={drawer ? "hud-title" : undefined}>
        {drawer && <PanelHeader panel={panel} close={() => setPanel(null)} />}
        {!onMap && <nav className="combat-shortcuts" aria-label="Быстрый доступ в бою">
          <button className="small" onClick={() => jump("#combat-attacks")}>Атаки</button>
          {hasSpells && <button className="small" onClick={() => jump("#combat-spells")}>Заклинания</button>}
          <button className="small" onClick={() => jump("[data-eco='bonus'], [data-eco='action']")}>Умения</button>
          {onResources && <button className="small" onClick={onResources}>Ресурсы</button>}
        </nav>}
        <div className="combat-body" ref={body}>
          {children}
          {onMap && reactions}
        </div>
        {!onMap && reactions}
      </div>
    </div>
  );
}
