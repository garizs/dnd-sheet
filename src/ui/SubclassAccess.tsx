import { CheckboxField } from "@garizs/dnd-ui/Fields";
import { useState } from "react";
import { catalog as shared } from "../data/catalog";

/** Existing UA characters keep their chosen subclass. New picks need explicit consent. */
export function useSubclassAccess(catalog = shared) {
  const playtest = (id: string | null) => !!id && catalog.subclasses[id]?.source === "ua";
  const [approved, setApproved] = useState(false);
  const visible = (ids: string[], selected: string | null) =>
    ids.filter(id => !playtest(id) || approved || id === selected);
  const approval = (ids: string[], selected: string | null) => {
    if (!ids.some(playtest)) return null;
    const active = playtest(selected);
    return <label className="pick-line">
      <CheckboxField aria-label="UA согласовано" checked={active || approved}
        disabled={active} onCheckedChange={setApproved} />
      <span>UA согласовано<span className="tip">
        {active ? "Выбран тестовый подкласс. Чтобы скрыть UA, сначала выберите другой."
          : "Показывать тестовые материалы Unearthed Arcana с согласия Мастера."}
      </span></span>
    </label>;
  };
  return { visible, approval };
}
