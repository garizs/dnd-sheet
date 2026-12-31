import { Ask } from "./Ask";
import type { Answer, Question } from "@garizs/dnd-core/engine/world";
import { useMemo, useRef, useState } from "react";
import type { OutsideCard } from "@garizs/dnd-core/engine/heroOutside";
import { ApplyButton } from "@garizs/dnd-ui/Mechanics";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { ownCards, useOwnCard } from "../rules/ownCards";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";

function price(row: OutsideCard) {
  return row.costs.map(k => k.kind === "slot" ? (k.pact ? "Договор " : "Ячейка ") + k.level :
    [k.name ?? "Применение", k.count].join(" ")).join(" · ");
}

export function Outside({ c, sheet, kind, id, source, close }: {
  c: Character; sheet: Sheet; kind: "spell" | "skill" | "item"; id: string; source?: string; close(): void;
}) {
  const table = useTable();
  const seated = table?.seated && !table.ended;
  const [asking, ask] = useState<{row: OutsideCard; q: Question; answers: Record<string,Answer>}>();
  const [busy, setBusy] = useState(false);
  const sent = useRef(false);
  const [reason, setReason] = useState("");
  const rows = useMemo(() => (seated ? table.outside?.cards ?? [] : ownCards(c, sheet))
    .filter(k => (kind === "item" ? k.item === id : k.art === id) && k.category === kind && (!source || !k.source || source === k.source || k.source.startsWith(source+":"))),
    [seated, table?.outside, c, sheet, kind, id, source]);
  const use = async (row: OutsideCard, answers:Record<string,Answer> = {}) => {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    if (seated) {
      table.outside?.use(row.id, close);
      setTimeout(() => { sent.current = false; setBusy(false); }, 500);
      return;
    }
    const out = await useStore.getState().update(c.id, x => useOwnCard(x, row, answers), row.name);
    sent.current = false;
    setBusy(false);
    const why = out.refusal ?? out.made;
    if (typeof why==="object") return ask({row,q:why,answers});
    ask(undefined);
    if (why) setReason(why);
    else close();
  };
  const why = reason || table?.stopped || (!rows.length ? "Недоступно" : "");
  return <div className="aa-options">
    {!seated && asking && <Ask key={asking.q.key} question={asking.q} close={()=>ask(undefined)}
      submit={a=>void use(asking.row,{...asking.answers,[asking.q.key]:a})}/>}
    {why && <SystemMessage role="status">{why}</SystemMessage>}
    {rows.map(row => <div key={row.id}>
      {row.reason && <SystemMessage role="status">{row.reason}</SystemMessage>}
      <ApplyButton disabled={busy || !!row.reason || table?.stopped !== undefined}
        onClick={() => void use(row)}>{[row.part || "Применить", price(row)].filter(Boolean).join(" · ")}</ApplyButton>
    </div>)}
  </div>;
}
