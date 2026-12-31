import { UiRoot } from "@garizs/dnd-ui/Root";
import { useEffect, useRef, type ReactNode } from "react";

export type PlayExample = {
  id: string; title: string; about: string; view: () => ReactNode;
  /** светлая тема личного листа */
  light?: boolean;
};

/** Телефон: корень с surface="play", фон карты, всё внутри позиционируется от него.
 * Сцена слушает то же, что карта стола. Что дошло до неё из открытого окна, видно в data-leaks. */
export function Stage({ field, children }: { field?: ReactNode; children?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  function hear({ type, target }: { type: string; target: EventTarget | null }) {
    const scene = root.current!;
    // Конец касания, которым окно открыли, приходит на саму кнопку сцены.
    if (!document.querySelector("dialog[open]") || target instanceof Node && scene.contains(target)) return;
    scene.dataset.leaks = ((scene.dataset.leaks ?? "") + " " + type).trim();
  }
  useEffect(() => {
    document.addEventListener("keydown", hear);
    return () => document.removeEventListener("keydown", hear);
  }, []);
  return <UiRoot ref={root} surface="play" className="stand-stage"
    onPointerDown={hear} onPointerMove={hear} onPointerUp={hear} onPointerCancel={hear} onClick={hear} onDoubleClick={hear}
    onTouchStart={hear} onTouchMove={hear} onTouchEnd={hear} onWheel={hear} onContextMenu={hear} onKeyDown={hear} onKeyUp={hear}>
    {field && <div className="stand-field">{field}</div>}
    {children}
  </UiRoot>;
}

/** Три героя и три врага для всех примеров. */
export const people: Record<"mira" | "lev" | "norin" | "veteran" | "cultist" | "wolf",
  { name: string; art: string; color: string; side: "party" | "enemy"; tag?: string }> = {
  mira: { name: "Мира", art: "badge:evocation", color: "#9bccff", side: "party" },
  lev: { name: "Лев", art: "badge:open-hand", color: "#74dbab", side: "party" },
  norin: { name: "Норин", art: "badge:life", color: "#d9b3ff", side: "party" },
  veteran: { name: "Ветеран", art: "badge:fighter", color: "#ff9d8a", side: "enemy" },
  cultist: { name: "Фанатик", art: "badge:trickery", color: "#e78ac0", side: "enemy" },
  wolf: { name: "Волк", art: "beast:wolf", color: "#f6b967", side: "enemy" },
};
