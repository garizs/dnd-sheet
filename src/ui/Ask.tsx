import "./Abilities.css";
import { useState } from "react";
import { ApplyButton, Facts, MechanicCard } from "@garizs/dnd-ui/Mechanics";
import { SlotPayment } from "@garizs/dnd-ui/SlotPayment";
import type { Fact } from "@garizs/dnd-ui/model";
import type { Answer, Question } from "@garizs/dnd-core/engine/world";
import { DiceEntry } from "@garizs/dnd-ui/DiceEntry";
import { UiRoot } from "@garizs/dnd-ui/Root";
import { Button } from "@garizs/dnd-ui/Button";
import { NumericField } from "@garizs/dnd-ui/Fields";
import * as rules from "@garizs/dnd-core/plan";
import { formatDice } from "@garizs/dnd-core/notation";
import type { RollPlan } from "@garizs/dnd-core/mechanic";
import { rollDie } from "../rules/dice";
import { useStore } from "../state/store";
import { words } from "./OwnDice";
import { slotOf } from "../table/slotOf";

/** What is thrown and what is added to it: the die of the check with its bonus, or the dice of the damage by type. */
function planFacts(plan: RollPlan): Fact[] {
  const text = (dice: RollPlan["groups"][number]["dice"], flat = 0) =>
    formatDice({ dice: [...new Set(dice.map(d => d.d))].map(d => ({ n: dice.filter(x => x.d === d).length, d })), flat });
  if (plan.kind === "damage") return [{ kind: "effects", parts: plan.groups.map(g => ({ kind: "damage", formula: text(g.dice, g.flat), type: g.type, label: g.type ? undefined : g.label })) }];
  const more = plan.groups.flatMap(g => g.dice).slice(plan.mode === "normal" ? 1 : 2), signed = (minus: boolean) => {
    const dice = more.filter(d => !!d.negative === minus);
    return dice.length ? (minus ? "−" : "+") + text(dice) : "";
  };
  return [{ kind: "attack", bonus: plan.groups.reduce((n, g) => n + g.flat, 0), dice: signed(false) + signed(true) || undefined },
    ...(plan.mode === "normal" ? [] : [plan.mode === "advantage" ? "Преимущество" : "Помеха"])];
}

export function Ask({ question: q, submit, close }: { question: Question; submit(a: Answer): void; close(): void }) {
  const hand = useStore(s => s.physicalDice), own = useStore(s => s.ownTotals);
  const [list, choose] = useState<string[]>([]);
  const [n, number] = useState(q.kind === "number" ? q.min : 0);
  const [y, row] = useState(0);
  if (q.kind === "roll" && q.plan) {
    const plan = q.plan;
    const cast = () => submit({ by: "table", faces: rules.rollFaces(plan, sides => rollDie(sides)) });
    if (!hand) return <MechanicCard open title={q.title} kind="roll" mode="apply" onClose={close}
      footer={<ApplyButton onClick={cast}>Бросить</ApplyButton>}><Facts items={planFacts(plan)}/></MechanicCard>;
    return <UiRoot labels={words}><DiceEntry plan={plan} mode={own ? "self" : "hand"}
      rules={rules} onSubmit={submit} onClose={close} onTable={cast}/></UiRoot>;
  }
  // The same answer paid by different slots is one choice: the slot.
  const slots = "options" in q && q.max === 1 && q.options.length > 1 && q.options.every(o => o.name === q.options[0]!.name)
    ? q.options.flatMap(o => { const slot = slotOf(o.costs); return slot ? [{ ...slot, option: o.id }] : []; }) : [];
  const paid = "options" in q && slots.length === q.options.length;
  const confirm = "options" in q && q.max === 1 && q.min === 1;
  return <MechanicCard open kind="choice" mode="choose" title={q.title} onClose={close}
    footer={"options" in q && !confirm ?
      <ApplyButton disabled={list.length < q.min || list.length > q.max}
        onClick={() => submit(list)}>{!list.length ? "Пропустить" : paid ? "Применить" : "Выбрать · " + list.length}</ApplyButton> :
      q.kind === "number" || q.kind === "point" ? <ApplyButton onClick={() => submit(q.kind === "number" ? n : { x: n, y })}>Выбрать</ApplyButton> : undefined}>
    {paid && <SlotPayment payment={{ slots, slot: slots.find(s => s.option === list[0]),
      select: s => confirm ? submit(s.option) : choose(list[0] === s.option ? [] : [s.option]) }}/>}
    {"options" in q && !paid && <div className="aa-options">
      {q.options.map(o => <Button key={o.id} variant={list.includes(o.id) ? "primary" : "secondary"} onClick={() => {
        if (confirm) return submit(o.id);
        if (list.includes(o.id) && !q.repeat) choose(list.filter(x => x !== o.id));
        else if (q.max === 1) choose([o.id]);
        else if (list.length < q.max) choose([...list, o.id]);
      }}>{[o.name, o.price, o.note, q.repeat && list.filter(id => id === o.id).length || ""].filter(Boolean).join(" · ")}</Button>)}
      {q.repeat && list.length > 0 && <Button onClick={() => choose(list.slice(0, -1))}>Убрать последнее</Button>}
    </div>}
    {q.kind === "number" && <label>{q.min}–{q.max}<NumericField type="number" min={q.min} max={q.max} value={n} onChange={e => number(+e.target.value)}/></label>}
    {q.kind === "point" && <>
      <label>Клетка по горизонтали<NumericField type="number" value={n} onChange={e => number(+e.target.value)}/></label>
      <label>Клетка по вертикали<NumericField type="number" value={y} onChange={e => row(+e.target.value)}/></label>
    </>}
  </MechanicCard>;
}
