import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconArrowsMaximize, IconArrowsMinimize, IconHeartFilled, IconStack2, IconSwords, IconWand } from "@tabler/icons-react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";

type Hero = { c: Character; sheet: Sheet };

// Keep the entire document in the fullscreen layer. Dice, targeting and the
// sheet's own dialogs can be siblings of the combat tab.
function useCombatScreen(fighting: boolean) {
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
    if (!fighting) {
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
        || document.querySelector(".overlay, dialog[open], .roll")) return;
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
  }, [fighting]);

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
      <span key={i}>{i + 1} ур. <b>{max - (c.slotsUsed[i] ?? 0)}/{max}</b></span>
    ))}
    {sheet.pact && <span>Договор · {sheet.pact.level} ур. <b>{sheet.pact.count - c.pactUsed}/{sheet.pact.count}</b></span>}
  </>;
}

type LayoutProps = Hero & {
  fighting: boolean;
  hp: number;
  board: ReactNode;
  children: ReactNode;
  reactions: ReactNode;
  onResources?: () => void;
};

export function CombatLayout({ fighting, hp, c, sheet, board, children, reactions, onResources }: LayoutProps) {
  const { expanded, toggle } = useCombatScreen(fighting);
  const body = useRef<HTMLDivElement>(null);
  const title = expanded ? "Выйти из полного экрана" : "Полный экран";
  const ScreenIcon = expanded ? IconArrowsMinimize : IconArrowsMaximize;

  function jump(selector: string) {
    const target = body.current?.querySelector<HTMLElement>(selector);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  // Only CSS changes on rotation. Keep the map, pending choices, input and
  // open dialogs mounted even when the table starts or ends an encounter.
  return (
    <div className={fighting ? "combat-battle" + (expanded ? " is-expanded" : "") : "combat-flow"}>
      <div className="combat-board">{board}</div>
      <div className="combat-panel">
        <nav className="combat-shortcuts" aria-label="Быстрый доступ в бою">
          {fighting && <button className="small combat-health" aria-label={`Хиты ${hp} из ${sheet.hpMax.value}, временные ${c.hp.temp}`}
            onClick={() => jump("#combat-hp")}>
            <span><IconHeartFilled size={17} aria-hidden />{c.hp.temp > 0 && <b> +{c.hp.temp}</b>}</span>
            <span>{hp}/{sheet.hpMax.value}</span>
          </button>}
          <button className="small" onClick={() => jump("#combat-attacks")}>
            {fighting && <IconSwords size={18} aria-hidden />}Атаки
          </button>
          <button className="small" onClick={() => jump("[data-eco='bonus'], [data-eco='action']")}>
            {fighting && <IconWand size={18} aria-hidden />}Умения
          </button>
          {onResources && <button className="small" onClick={onResources}>
            {fighting && <IconStack2 size={18} aria-hidden />}Ресурсы
          </button>}
          {fighting && <button className="small combat-screen" data-testid="combat-fullscreen" title={title}
            aria-label={title} aria-pressed={expanded} onClick={toggle}>
            <ScreenIcon size={21} aria-hidden />
          </button>}
        </nav>
        <div className="combat-body" ref={body}>
          {fighting && onResources && <div className="combat-balances" role="group" tabIndex={0} aria-label="Остаток ресурсов">
            <SlotBalances c={c} sheet={sheet} />
            {sheet.resources.map((r) => (
              <span key={r.id} className="combat-stock"><span>{r.name}</span> <b>{r.unlimited ? "без ограничений" : `${Math.max(0, r.max - r.used)}/${r.max}`}</b></span>
            ))}
          </div>}
          {children}
        </div>
        {reactions}
      </div>
    </div>
  );
}
