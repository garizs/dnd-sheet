import type { RollInput, RollPlan } from "@garizs/dnd-core/mechanic";
import * as rules from "@garizs/dnd-core/plan";
import { Button } from "@garizs/dnd-ui/Button";
import { DiceEntry, DiceModeChoice } from "@garizs/dnd-ui/DiceEntry";
import type { DiceMode, PastRoll } from "@garizs/dnd-ui/play";
import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Stage, type PlayExample } from "../stage";

export const group = { order: 3, title: "Свои кубики" };

const { planD20, planDamage } = rules;
const attack = planD20({ kind: "attack", label: "Короткий меч", bonus: 6 });
const blessed = planD20({ kind: "attack", label: "Короткий меч", bonus: 6, advantage: true, dice: [{ d: 4, source: "Благословение" }] });
const lucky = planD20({ kind: "attack", label: "Длинный лук", bonus: 5, reroll: [1] });
const wound = (crit: boolean) => planDamage("Короткий меч", [
  { label: "Короткий меч", type: "piercing", dice: { n: 1, d: 6, plus: 3 } },
  { label: "Психический урон", type: "psychic", dice: { n: 3, d: 6 } },
], crit);
const damage = wound(false), crit = wound(true);
const holding = planD20({ kind: "save", label: "Концентрация · Паутина", bonus: 2, dice: [{ d: 4, source: "Благословение" }] });
const burnt: PastRoll = { label: "Адская гончая · Огненное дыхание", signs: [{ total: 11, outcome: "fail", good: false }, { amount: 18, tone: "damage", type: "fire" }] };
const many = planDamage("Огненный шар", [{ label: "Огненный шар", type: "fire", dice: { n: 40, d: 6 } }]);

type Shown = { plan: RollPlan; mode: "hand" | "self"; error?: string; past?: PastRoll };

/** Ввод над сценой. Всё, что ушло в ответ, лежит в data-sent. Сценарий подставляет свой план и отказ событием dice-plan. */
function Throw({ art, children, ...start }: Shown & { art?: string; children?: ReactNode }) {
  const [shown, change] = useState<Shown>(start);
  const [open, show] = useState(true);
  const [pending, wait] = useState(false);
  const [sent, send] = useState<readonly (RollInput | "table")[]>([]);
  useEffect(() => {
    const listen = (e: Event) => flushSync(() => {
      change(old => ({ ...old, error: undefined, ...(e as CustomEvent<Partial<Shown>>).detail }));
      wait(false);
      show(true);
    });
    window.addEventListener("dice-plan", listen);
    return () => window.removeEventListener("dice-plan", listen);
  }, []);
  // Стол отвечает не сразу: видно, что «Готово» заперто.
  useEffect(() => {
    if (!pending) return;
    const answer = window.setTimeout(() => { wait(false); show(false); }, 600);
    return () => window.clearTimeout(answer);
  }, [pending]);
  return <Stage>
    <div className="stand-corner" data-plan={JSON.stringify(shown.plan)} data-sent={JSON.stringify(sent)}>
      <Button data-open="dice" onClick={() => show(true)}>Открыть ввод</Button>
    </div>
    {children}
    {open && <DiceEntry {...shown} rules={rules} art={art} pending={pending} onClose={() => show(false)}
      onSubmit={input => { send([...sent, input]); wait(true); }} onTable={() => { send([...sent, "table"]); show(false); }}/>}
  </Stage>;
}

function Modes() {
  const [mode, choose] = useState<DiceMode>("hand");
  return <div className="stand-panel" style={{ maxWidth: "min(560px, calc(100% - 24px))", background: "var(--bg)" }} data-scroll="">
    <DiceModeChoice mode={mode} onChange={choose} testIds={{ table: "dice-table", hand: "dice-hand", self: "dice-self" }}/>
  </div>;
}

export const examples: PlayExample[] = [
  { id: "attack", title: "Атака", about: "Одна к20. Прибавку +6 добавит стол.", view: () => <Throw plan={attack} mode="hand" art="item:shortsword"/> },
  { id: "blessed", title: "Преимущество и «Благословение»", about: "Две к20, считается лучшая. Кость «Благословения» лежит отдельно и подписана.",
    view: () => <Throw plan={blessed} mode="hand" art="item:shortsword"/> },
  { id: "lucky", title: "«Везучий»", about: "Выпала 1: появляется место для переброса, а первая кость больше не считается.",
    view: () => <Throw plan={lucky} mode="hand" art="item:longbow"/> },
  { id: "damage", title: "Урон двух типов", about: "Две кучки, каждая в цвете своего урона.", view: () => <Throw plan={damage} mode="hand" art="item:shortsword"/> },
  { id: "crit", title: "Критический урон", about: "Костей вдвое больше, прибавка та же. Значок суммы меняет ввод граней на ввод суммы.",
    view: () => <Throw plan={crit} mode="hand" art="item:shortsword"/> },
  { id: "many", title: "Сорок костей", about: "Больше шести костей сразу вводятся суммой: от 40 до 240.", view: () => <Throw plan={many} mode="hand" art="spell:fireball"/> },
  { id: "self", title: "Считаю сам", about: "Готовый итог атаки +6: от 7 до 26.", view: () => <Throw plan={attack} mode="self" art="item:shortsword"/> },
  { id: "self-blessed", title: "Считаю сам с «Благословением»", about: "По итогу не видно, что выпало на к20, поэтому 1 и 20 нужно назвать.",
    view: () => <Throw plan={blessed} mode="self" art="item:shortsword"/> },
  { id: "past", title: "Два броска подряд", about: "Исход прошлого броска стоит над кнопкой, пока вводится следующий.",
    view: () => <Throw plan={holding} mode="self" art="spell:web" past={burnt}/> },
  { id: "mode", title: "Кто бросает", about: "Личная настройка: кидает стол, кидаю сам, считаю сам.", view: () => <Stage><Modes/></Stage> },
  { id: "light", title: "Урон на светлой теме", about: "Тот же ввод в личном листе. Под ним выбор режима.", light: true,
    view: () => <Throw plan={damage} mode="hand" art="item:shortsword"><Modes/></Throw> },
  { id: "light-mode", title: "Кто бросает на светлой теме", about: "Выбор режима в личном листе.", light: true, view: () => <Stage><Modes/></Stage> },
];
