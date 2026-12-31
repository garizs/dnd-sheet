import { AimPanel, RollPlate } from "@garizs/dnd-ui/Aim";
import { CornerActions, Toast } from "@garizs/dnd-ui/Arc";
import type { EffectPart, FactList, Price, RollMode, RollView } from "@garizs/dnd-ui/model";
import type { ActionTile, Hand, Mark, PromptAnswer, Question } from "@garizs/dnd-ui/play";
import { CheckRequest, PlaceHint, ReactionPrompt } from "@garizs/dnd-ui/Prompt";
import { useEffect, useState } from "react";
import { people, Stage, type PlayExample } from "../stage";

export const group = { order: 4, title: "Прицел и вопросы" };

const reaction: Price = { kind: "reaction", text: "" };
const spell = (level: number, first: Price = reaction): Price => ({ kind: "all", prices: [first, { kind: "slot", level }] });
const action: Price = { kind: "action", text: "" };
const ki: Price = { kind: "resource", id: "ki", art: "resource:ki", name: "Ци", mark: "drop", n: 1 };

type Aim = {
  title: string; art: string; price?: Price; effects?: readonly EffectPart[]; facts?: FactList; ask?: string; breaks?: Mark;
  /** Ячейка, с которой начинается прицел: цена становится кнопкой. */
  level?: number; roll?: { mode: RollMode; byHand?: boolean };
};

function Aiming({ title, art, price, effects, facts, ask, breaks, level, roll }: Aim) {
  const [slot, raise] = useState(level ?? 0), [value, turn] = useState<RollMode | "secret">(roll?.mode ?? "normal"), [toast, show] = useState<string | null>(null);
  return <Stage>
    <AimPanel title={title} price={level ? spell(slot, action) : price} effects={level ? [{ formula: slot + 5 + "к6", type: "fire" }] : effects} facts={facts} ask={ask} breaks={breaks}
      onUpcast={level ? () => raise(slot >= 5 ? level : slot + 1) : undefined}
      roll={roll && { value, mode: value === "secret" ? "normal" : value, byHand: roll.byHand, onPick: turn }}/>
    <CornerActions main={{ art, label: "Применить. " + title, disabled: !!ask, onTap: () => show(title) }} cancel={{ label: "Отмена", onTap: () => show("Отмена") }}/>
    <Toast text={toast}/>
  </Stage>;
}

const hit: RollView = {
  label: "Безоружный удар", dice: "к20: 14 и 5", total: 21, contextKind: "attack", followUp: true, verdict: "Попал",
  parts: [{ label: "к20", value: 14 }, { label: "Ловкость", value: 4 }, { label: "Владение", value: 3 }], faces: [{ d: 20, v: 14 }, { d: 20, v: 5, dropped: true }],
};
const fire: RollView = {
  label: "Огненный шар", dice: "8к6: 4, 6, 1, 3, 5, 2, 6, 4", total: 31, formula: "8к6", damageType: "fire", parts: [{ label: "8к6", value: 31 }],
  faces: [4, 6, 1, 3, 5, 2, 6, 4].map(v => ({ d: 6, v })),
};
const ways: readonly (ActionTile & { price: Price; detail?: FactList })[] = [
  { key: "stun", name: "Ошеломляющий удар", art: "feature:stunning-strike", cost: "free", price: ki, detail: { kind: "save", ability: "ТЕЛ", dc: 14 } },
  { key: "push", name: "Оттолкнуть", art: "feature:maneuver-pushing-attack", cost: "free", price: ki },
  { key: "trip", name: "Сбить с ног", art: "feature:maneuver-trip-attack", cost: "free", price: ki },
];
function Hit() {
  const [picked, pick] = useState<string | null>("stun"), [landed, land] = useState(false), way = ways.find(w => w.key === picked);
  return <Stage>
    <RollPlate roll={hit} animate landed={landed} land={() => land(true)} chosen={way && { label: way.name, price: way.price, detail: way.detail }}/>
    <CornerActions main={{ art: "damage:bludgeoning", label: "Бросить урон", disabled: !landed, onTap() {} }}
      options={ways.map(w => ({ ...w, pressed: w.key === picked }))} onOption={key => pick(key === picked ? null : key)}/>
  </Stage>;
}

type Asked = { question: Question; answers: readonly PromptAnswer[]; decline?: string; hand?: Hand };
/** Всё, что ушло в ответ, лежит в data-sent. Стол отвечает не сразу: видно, что кнопки заперты. */
function Ask({ question, answers, decline, hand }: Asked) {
  const [sent, send] = useState<readonly (string | null)[]>([]), [pending, wait] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const answer = window.setTimeout(() => wait(false), 600);
    return () => window.clearTimeout(answer);
  }, [pending]);
  return <Stage>
    <ReactionPrompt question={question} answers={answers} decline={decline ? { label: decline } : undefined} pending={pending} hand={hand}
      onAnswer={key => { send(all => [...all, key]); wait(true); }}/>
    <span hidden data-sent={JSON.stringify(sent)}/>
  </Stage>;
}
function Check() {
  const [rolled, roll] = useState(0);
  return <Stage><CheckRequest name="Внимательность" bonus={7} onRoll={() => roll(rolled + 1)} pending={rolled > 0}/><span hidden data-rolled={rolled}/></Stage>;
}

const shield: Asked = {
  question: { kind: "hit", total: 16, ac: 13 }, decline: "Принять удар",
  answers: [
    { key: "shield", label: "Щит", art: "spell:shield", reaction: true, price: spell(1), ac: 18 },
    { key: "absorb", label: "Поглощение стихий", art: "spell:absorb-elements", reaction: true, price: spell(2) },
  ],
};
const go: PromptAnswer = { key: "go", label: "Идти под удар", art: "feature:base:opportunity-attack", reaction: true };
const roll = (label: string): PromptAnswer => ({ key: "roll", label, art: "die:D20" });
const { veteran, cultist, wolf } = people;
const foes = [veteran, cultist, wolf];

const aim = (id: string, title: string, about: string, data: Aim): PlayExample => ({ id, title, about, view: () => <Aiming {...data}/> });
const ask = (id: string, title: string, about: string, data: Asked): PlayExample => ({ id, title, about, view: () => <Ask {...data}/> });

export const examples: PlayExample[] = [
  aim("aim-fire", "Огненный шар", "Касание цены берёт ячейку выше. Концентрация на «Паутине» прервётся.", {
    title: "Огненный шар", art: "spell:fireball", level: 3, facts: [{ kind: "save", ability: "ЛОВ", dc: 15 }], breaks: { art: "spell:web", title: "Паутина" } }),
  aim("aim-attack", "Кинжал", "Два типа урона, к20 с преимуществом вручную.", {
    title: "Кинжал", art: "item:dagger", price: action, effects: [{ formula: "1к4 + 4", type: "piercing" }, { formula: "1к6", type: "poison" }],
    facts: [{ kind: "attack", bonus: 7 }], roll: { mode: "advantage", byHand: true } }),
  aim("aim-none", "Нет цели", "Длинное название и пять типов урона.", {
    title: "Кинжал хранителя подземных библиотек старой Серебряной крепости", art: "item:dagger", price: action, ask: "Нет цели рядом",
    effects: ["fire", "cold", "acid", "lightning", "thunder"].map(type => ({ formula: "2к6", type })), facts: [{ kind: "attack", bonus: 11 }], roll: { mode: "disadvantage" } }),
  { id: "roll-hit", title: "Попадание и приёмы", about: "Три приёма на дуге, один выбран за ци.", view: Hit },
  { id: "roll-damage", title: "Урон", about: "Восемь костей после остановки.", view: () => <Stage>
    <RollPlate roll={fire} animate={false} landed land={() => {}}/><CornerActions main={{ art: "spell:fireball", label: "Нанести урон", onTap() {} }}/></Stage> },
  ask("shield", "Щит", "Удар 16 против КД 13. Касание второго ответа меняет число и цену.", shield),
  ask("crit", "Крит", "Итога нет, ответить нечем.", { question: { kind: "hit", ac: 13 }, answers: [], decline: "Принять удар" }),
  ask("soften", "Отражение снарядов", "Урон двух типов и сколько снимет реакция.", { decline: "Принять удар",
    question: { kind: "soften", damage: [{ amount: 9, type: "piercing" }, { amount: 4, type: "fire" }] },
    answers: [{ key: "deflect", label: "Отражение снарядов", art: "feature:deflect-missiles", reaction: true, price: reaction, softens: [{ formula: "1к10 + 6", kind: "other" }] }] }),
  ask("strike", "Удар вслед", "Оружие, бонус и урон.", { decline: "Сберечь реакцию",
    question: { kind: "strike", art: "item:longsword", bonus: 5, effects: [{ formula: "1к8 + 3", type: "slashing" }] },
    answers: [{ key: "strike", label: "Ударить вслед", art: "feature:base:opportunity-attack", reaction: true, price: reaction }] }),
  ask("path", "Путь под удар", "Один враг изучен, про второго известен только тип урона. По дороге лава.", { decline: "Остаться", answers: [go],
    question: { kind: "path", ac: 15, hazards: [{ art: "damage:fire", name: "Лава", count: 3 }], hits: [
      { name: veteran.name, color: veteran.color, tag: "1", bonus: 5, effects: [{ formula: "1к8 + 3", type: "slashing" }] },
      { name: cultist.name, color: cultist.color, tag: "2", type: "slashing" }] } }),
  ask("path-many", "Семь врагов", "Плашка растёт вверх и не выходит на угол.", { decline: "Остаться", answers: [go],
    question: { kind: "path", ac: 15, hits: Array.from({ length: 7 }, (_, i) => ({ name: foes[i % 3].name, color: foes[i % 3].color, tag: String(i + 1),
      ...(i % 2 ? { type: "piercing" } : { bonus: 4 + i, effects: [{ formula: "2к6 + 4", type: "slashing" }] }) })) } }),
  ask("save", "Спасбросок", "Отказаться нельзя, крестика нет.", { answers: [roll("Бросить спасбросок Мудрости")],
    question: { kind: "roll", art: "spell:hold-person", ability: "МДР", bonus: 3, dc: 11, mode: "advantage" } }),
  ask("save-hidden", "Спасбросок без сложности", "Сложность не пришла, помеха видна.", { answers: [roll("Бросить спасбросок Ловкости")],
    question: { kind: "roll", art: "spell:fireball", ability: "ЛОВ", bonus: -1, mode: "disadvantage" } }),
  ask("choice", "Нокаут или смерть", "Готовая фраза и два ответа.", { decline: "Добить",
    question: { kind: "choice", text: "Фанатик падает. Оглушить его, чтобы допросить?", art: "condition:unconscious" }, answers: [{ key: "knock", label: "Оглушить", art: "condition:unconscious" }] }),
  { id: "check", title: "Просьба о проверке", about: "Навык и бонус. Сложности нет.", view: Check },
  { id: "place", title: "Место перед боем", about: "Подсказка до броска инициативы.", view: () => <Stage><PlaceHint text="Где встанешь?"/></Stage> },
  ask("left", "Левша", "Тот же вопрос про «Щит», всё зеркально.", { ...shield, hand: "left" }),
];
