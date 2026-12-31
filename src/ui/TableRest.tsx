import { HpBar } from "@garizs/dnd-ui/Face";
import { Button } from "@garizs/dnd-ui/Button";
import { ApplyButton, EffectsPreview } from "@garizs/dnd-ui/Mechanics";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { RolledDie } from "@garizs/dnd-ui/RolledDice";
import type { Rest } from "@garizs/dnd-core/resources";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Character } from "../rules/character";
import { derive, type Sheet } from "../rules/derive";
import { formatMod } from "../rules/dice";
import { tableRestPlan } from "../rules/rest";
import { heldSpells } from "../rules/vitals";
import {
  fitTableRest, hasRestChoice, projectTableRest, rollTableRest, tableRestResult,
  type RestDie, type TableRestPlan,
} from "../table/tableRest";
import { RestFields } from "./Rest";
import "./Rest.css";

type HitDie = 6 | 8 | 10 | 12;
interface Props {
  c: Character; sheet: Sheet; kind: Rest;
  /** The number of this rest. */
  rest: string;
  /** What the table has already thrown for this hero, in order. */
  dice: readonly RestDie[]; song?: RestDie;
  done: boolean;
  /** The numbers of the hero have changed since the last answer. */
  stale: boolean;
  /** The table is busy or away. It takes one command at a time. */
  disabled: boolean;
  onDie(die: HitDie): void;
  onResult(result: ReturnType<typeof tableRestResult>, done: boolean): void;
}

// Slots and spells already marked survive a closed window. The phone stores nothing of a hero at the table. One rest at a time.
interface Draft { rest: string; plan: TableRestPlan; /** The last answer said that the hero is ready. */ done: boolean }
let kept: Draft | undefined;
export const readRestDraft = (rest: string, plan: TableRestPlan): Draft =>
  kept?.rest === rest && kept.plan.kind === plan.kind ? kept : { rest, plan, done: false };
export const keepRestDraft = (draft: Draft) => { kept = draft; };

/** What the phone answers without the player. Undefined: nothing. The caller remembers that it has asked. */
export function restStep({ choice, done, stale, disabled, problem, changed, was, asked }: {
  choice: boolean; done: boolean; stale: boolean; disabled: boolean; problem: string | null;
  /** The table has taken away something chosen. */
  changed: boolean;
  /** The last answer of this phone said "done". */
  was: boolean;
  /** These numbers have already been answered. */
  asked: boolean;
}): { done: boolean } | undefined {
  if (disabled || problem || asked) return;
  if (stale) return { done: !changed && (was || !choice) };
  if (!choice && !done && !was) return { done: true };
}

export function TableRest(props: Props) {
  return <Panel key={props.rest} {...props}/>;
}

function Panel({ c, sheet, kind, rest, dice, song, done, stale, disabled, onDie, onResult }: Props) {
  const [draft, keep] = useState(() => readRestDraft(rest, tableRestPlan(c, sheet, kind)));
  const [note, warn] = useState("");
  const long = kind === "long";
  // Only what is still there is counted and shown. The effect below keeps it and asks to look again.
  const d = useMemo(() => fitTableRest(c, sheet, draft.plan), [c, sheet, draft.plan]);
  const changed = d !== draft.plan;
  const { next, ended, rolls, problem } = useMemo(() => projectTableRest(c, d, dice, song), [c, d, dice, song]);
  const after = useMemo(() => derive(next), [next]);
  const choice = useMemo(() => hasRestChoice(c, sheet, kind), [c, sheet, kind]);
  const answered = useRef<Character>(undefined);

  // Whoever has gone on choosing is not ready until he says so again.
  const edit = (plan: TableRestPlan) => { warn(""); keep({ rest, plan, done: false }); };
  function answer(plan: TableRestPlan, done: boolean) {
    const rolled = done ? rollTableRest(sheet, plan) : plan;
    try {
      const { next, problem } = projectTableRest(c, rolled, dice, song);
      if (problem) return warn(problem);
      const result = tableRestResult(c, next, rest);
      keep({ rest, plan: rolled, done });
      onResult(result, done);
    } catch (error) { warn((error as Error).message); }
  }

  useEffect(() => { keepRestDraft(draft); }, [draft]);
  useEffect(() => {
    if (changed) {
      keep({ rest, plan: d, done: false });
      warn("Числа героя изменились. Сверьте выбор ещё раз.");
    }
    // Every new view of the table brings a new hero, so a refused answer is sent again with fresh numbers.
    const step = restStep({ choice, done, stale, disabled, problem, changed, was: draft.done, asked: stale ? answered.current === c : !!answered.current });
    if (!step) return;
    answered.current = c;
    answer(d, step.done);
  });

  const form = next.vitals?.form;
  const hp = form ? { current: form.current, max: form.max } : { current: next.hp.current, max: after.hpMax.value, temp: next.hp.temp };
  const full = hp.current >= hp.max, stock = after.hitDice.some(h => h.used < h.total);
  const active = heldSpells(next);
  return <section className="rest-modal table-rest" data-part="table-rest" data-kind={kind}>
    {!long && <div className="table-rest-dice" data-part="rest-dice">
      <div className="rest-between"><h3>{form ? form.name : "Хиты"}</h3><HpBar health={{ kind: "exact", ...hp }} label="Хиты после отдыха"/></div>
      {after.hitDice.map(h => {
        const left = h.total - h.used, formula = `к${h.die} ${formatMod(after.mods.con)}`;
        return <Button key={h.die} className="rest-die" data-id={"d" + h.die} aria-label={`${formula}, осталось ${left}`}
          disabled={disabled || full || !hp.current || !left} onClick={() => { edit(d); onDie(h.die as HitDie); }}>
          <EffectsPreview parts={[{ kind: "heal", formula }]}/><strong>осталось {left}</strong>
        </Button>;
      })}
      {(!c.hp.current || full || !stock) && <p className="rest-note">{!c.hp.current ? "Сначала лечение"
        : full ? "Хиты полны." : "Кости хитов закончились."}</p>}
      {rolls.map((roll, i) => <div className="table-rest-roll" data-part="rest-roll" key={i}>
        <RolledDie face={{ d: roll.die, v: roll.face }}/>
        {i === 0 && song && <><span>Песнь отдыха</span><RolledDie face={{ d: song.die, v: song.face }}/></>}
        <strong>Хиты +{roll.healed}</strong>
      </div>)}
    </div>}
    <RestFields {...{ c, sheet, d, next, after, ended, active }} set={edit}/>
    {long && d.omen && <p>Космическое знамение · {d.omen} · {d.omen % 2 ? "Горе" : "Благо"}</p>}
    {long && !!d.equipment?.bottles && !!d.elixirs?.length && <p>Эликсиры · грани к6 · {d.elixirs.slice(0, d.equipment.bottles).join(", ")}</p>}
    <footer className="table-rest-foot">
      {(problem || note) && <SystemMessage as="small" role="alert">{problem || note}</SystemMessage>}
      <ApplyButton data-part="rest-done" disabled={disabled || !!problem} onClick={() => { warn(""); answer(d, true); }}>Готово</ApplyButton>
    </footer>
  </section>;
}
