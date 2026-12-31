import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@garizs/dnd-ui/Button";
import { AskCheck, DecisionQueue, MusterPanel, type Decision, type Recruit } from "@garizs/dnd-ui/table/GmPanels";
import type { FaceView, Side, UnitView } from "@garizs/dnd-ui/table/model";
import { ConditionPicker, DamageTypePicker, QuickEditor, type ConditionChange, type ConditionView, type Flag, type FlagName, type QuickEditorProps } from "@garizs/dnd-ui/table/QuickEditor";
import type { Case } from "../cases";

const page: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 24, padding: 24 };
const Said = ({ children }: { children: ReactNode }) => <output data-part="said" style={{ flexBasis: "100%" }}>{children}</output>;
const nothing = () => {};
const long = "Высокородный хранитель северных врат Эльдрамир Златокудрый II";

const wolf: UnitView = { id: "wolf", name: "Лютый волк", color: "#d08a5a", art: "beast:dire-wolf", ac: 14, side: "enemy", health: { kind: "exact", current: 23, max: 37, temp: 5 } };
const party: readonly FaceView[] = [
  { id: "mira", name: "Мира", color: "#7fb4ff", art: "badge:wizard" }, { id: "torvin", name: "Торвин", color: "#ffb46b", art: "badge:fighter" },
  { id: "lia", name: "Лиа", color: "#8fdc9a", art: "badge:cleric" }, { id: "shen", name: "Шэнь", color: "#62ddcd", art: "badge:monk" },
  { id: "elder", name: long, color: "#d9a6ff", art: "badge:wizard" }, { id: "rook", name: "Рук", color: "#f28b82", art: "badge:fighter" },
  { id: "nela", name: "Нела", color: "#f6d365", art: "badge:cleric" }, { id: "oz", name: "Оз", color: "#a0b4c8" },
];
const pack = (length: number, from = 0): UnitView[] => Array.from({ length }, (_, i) => ({ ...wolf, id: "wolf-" + (i + from), tag: String(i + from + 1), fate: "dead" as const }));
const crowd = (length: number) => pack(length).map(unit => ({ ...unit, fate: undefined }));

const names: readonly [string, string][] = [["blinded", "Ослеплён"], ["charmed", "Очарован"], ["deafened", "Оглох"], ["frightened", "Испуган"], ["grappled", "Схвачен"], ["incapacitated", "Недееспособен"], ["invisible", "Невидим"], ["paralyzed", "Парализован"],
  ["petrified", "Окаменел"], ["poisoned", "Отравлен"], ["prone", "Сбит с ног"], ["restrained", "Опутан"], ["stunned", "Ошеломлён"], ["unconscious", "Без сознания"], ["exhaustion", "Истощение"]];
const conditionsOf = (on: (index: number) => Flag): ConditionView[] => names.map(([id, name], i) => ({ id, name, art: "condition:" + id, on: on(i), ...(i === 14 ? { level: { value: on(i) === true ? 3 : 0, max: 6 } } : {}) }));
const sources = [...party.slice(0, 4), wolf].map(({ id, name }) => ({ id, name }));
const terms = [{ id: "turn", name: "До конца хода цели" }, { id: "save", name: "Повторный спасбросок" }, { id: "minute", name: "Одна минута" }];
const saves = [["str", "СИЛ", 3], ["dex", "ЛОВ", 2], ["con", "ТЕЛ", 2], ["int", "ИНТ", -4], ["wis", "МДР", 1], ["cha", "ХАР", -2]].map(([id, name, value]) => ({ id: String(id), name: String(name), value: Number(value) }));

/** The screen of the game master in small: it keeps the state and listens to nothing else. */
function Quick({ units, start = conditionsOf(() => false), ...props }: { units: readonly UnitView[]; start?: ConditionView[] } & Partial<QuickEditorProps>) {
  const [amount, setAmount] = useState(props.amount ?? "12"), [half, setHalf] = useState(false), [type, setType] = useState(props.type ?? null), [side, setSide] = useState<Side | "mixed">(props.side ?? "enemy");
  const [conditions, setConditions] = useState(start), [flags, setFlags] = useState(props.flags ?? { visible: true, health: false, reaction: true }), [said, say] = useState("ничего");
  function change(id: string, next: ConditionChange) {
    say(id + " " + JSON.stringify(next));
    setConditions(list => list.map(view => view.id !== id ? view : {
      ...view, on: next.on, level: view.level && { ...view.level, value: next.level ?? view.level.value },
      source: next.on ? next.source === null ? undefined : next.source ?? view.source : undefined, term: next.on ? next.term === null ? undefined : next.term ?? view.term : undefined,
    }));
  }
  return <div style={{ display: "grid", gap: 8, width: 328 }}><QuickEditor onOpen={() => say("карточка")} onRemove={() => say("снята")} saves={saves} {...props} units={units} amount={amount} onAmount={setAmount} half={half} onHalf={setHalf} type={type} onType={setType}
    onApply={kind => say(kind + " " + amount)} conditions={{ conditions, sources, terms, onChange: change }} onSave={id => say("спасбросок " + id)}
    flags={flags} onFlag={(name: FlagName, on) => setFlags({ ...flags, [name]: on })} side={side} onSide={setSide}/><small data-part="said">Последнее: {said}</small></div>;
}

function Conditions() {
  const [list, setList] = useState(conditionsOf(i => i === 14)), [type, setType] = useState<string | null>("fire");
  return <div style={page}>
    <div style={{ width: 420 }}><ConditionPicker conditions={list} columns={6} onChange={(id, { on, level }) => setList(list.map(view => view.id === id ? { ...view, on, level: view.level && { ...view.level, value: level ?? view.level.value } } : view))}/></div>
    <div style={{ width: 420 }}><DamageTypePicker size="grid" value={type} onChange={setType} guards={{ fire: "resist", cold: "weak", poison: "immune" }}/></div>
  </div>;
}

function Muster({ heroes, blocked }: { heroes: readonly Recruit[]; blocked?: string }) {
  const [list, setList] = useState(heroes), [placing, place] = useState<string | null>(null), [said, say] = useState("ничего");
  const ready = (id: string, total: number, d20?: number) => setList(list.map(unit => unit.id === id ? { ...unit, state: unit.state === "place" ? "place" : "ready", total, d20 } : unit));
  return <div style={{ padding: 24 }}>
    <MusterPanel heroes={list} placing={placing ?? undefined} blocked={blocked} onPlace={place} onRoll={id => ready(id, 14, 11)} onTotal={ready} onCancel={() => say("отменён")} onStart={force => say("начат " + force)}/>
    <Said>Последнее: {said}</Said></div>;
}
const recruits = (length: number, done: number): Recruit[] => party.slice(0, length).map((hero, i) => ({
  ...hero, side: "party", ...(i < done ? { state: "ready" as const, d20: 20 - i * 3, total: 23 - i * 4 } : { state: i % 2 ? "roll" as const : "place" as const }), seat: ["у мастера", undefined, "нет связи"][i % 3],
}));

const skills = [["Сила", "Атлетика"], ["Ловкость", "Акробатика,Ловкость рук,Скрытность"], ["Интеллект", "Анализ,История,Магия,Природа,Религия"], ["Мудрость", "Внимательность,Выживание,Медицина,Проницательность,Уход за животными"], ["Харизма", "Выступление,Запугивание,Обман,Убеждение"]]
  .flatMap(([group, list]) => list.split(",").map(name => ({ id: name, name, group })));
function Ask({ heroes = party.slice(0, 4) }: { heroes?: readonly FaceView[] }) {
  const [open, setOpen] = useState(true), [said, say] = useState("ничего");
  return <div style={page}><Button variant="secondary" data-part="open" onClick={() => setOpen(true)}>Попросить</Button>
    {open && <AskCheck heroes={heroes} skills={skills} onAsk={ask => say(JSON.stringify(ask))} onClose={() => setOpen(false)}/>}<Said>{said}</Said></div>;
}

const decisions = (length: number): Decision[] => Array.from({ length }, (_, i) => ({
  id: "d" + i, who: party[i % party.length], title: i % 5 === 1 ? "Удержание чудовища, которое слишком далеко от заклинателя" : i % 2 ? "Удержание" : "Огненный шар", art: i % 2 ? "spell:hold-person" : "spell:fireball", targets: crowd(i ? 1 + i % 4 : 5),
  price: { kind: "all", prices: [{ kind: "action", text: "" }, { kind: "slot", level: 3 }] }, effects: i % 2 ? undefined : [{ formula: "8к6", type: "fire", kind: "damage" }],
  facts: [{ kind: "save", ability: i % 2 ? "МДР" : "ЛОВ", dc: 15 }, { kind: "range", text: "150 футов" }], note: i % 3 ? undefined : "Две цели стоят за стеной, стол не уверен, достаёт ли огонь.", since: i * 40_000,
  choices: [{ id: "yes", name: "Принять", tone: "yes" }, { id: "no", name: "Отклонить", tone: "no" }, ...(i % 3 ? [] : [{ id: "area", name: "Показать область" }])],
}));
function Decisions({ length }: { length: number }) {
  const [items, setItems] = useState(() => decisions(length)), [said, say] = useState("ничего");
  return <div style={page}><DecisionQueue items={items} now={1_500_000} onOpen={id => say("описание " + id)} onChoose={(id, choice) => { say(id + " " + choice); setItems(list => list.filter(item => item.id !== id)); }}/>
    <Button variant="secondary" data-part="more" onClick={() => setItems(list => [...list, { ...decisions(1)[0], id: "new" + list.length, since: 1_400_000 }])}>Пришло новое</Button><Said>{said}</Said></div>;
}

const both = ["gm", "tablet"] as const;
export const cases: readonly Case[] = [
  {
    id: "quick-mob", title: "Правки: один моб", on: both, summary: "Имя, КД, хиты с карандашом. Тип урона не выбран. У огня перечёркнуто, у холода «×2», у кислоты «½». Без числа кнопки заперты.",
    render: () => <div style={page}><Quick units={[wolf]} onExact={nothing} onBody={nothing} guards={{ fire: "immune", cold: "weak", acid: "resist" }} flags={{ visible: true, health: false, reaction: true, defeated: false }}/>
      <Quick units={[{ ...wolf, name: long, tag: "12", health: undefined }]} amount="" onExact={nothing} side="neutral"/><Quick units={[wolf]} amount="999" type="fire" blocked="Сервер не отвечает" onBody={nothing}/></div>,
  },
  {
    id: "quick-hero", title: "Правки: герой", on: both, summary: "Спасброски со знаком телефона. Вслед и вдохновение есть, видимости нет.",
    render: () => <div style={page}><Quick units={[{ ...party[0], ac: 12, health: { kind: "exact", current: 9, max: 24 } }]} onExact={nothing} keepHealth savesAsk side="party" type="cold" flags={{ reaction: false, auto: true, inspired: true, defeated: false }}/></div>,
  },
  {
    id: "quick-many", title: "Правки: 5, 12 и 30 фигур", on: both, summary: "Не больше семи портретов и общее число. У части отметок пунктир. Вместо бонусов спасбросков к20.",
    render: () => <div style={page}>{[5, 12, 30].map(n => <Quick key={n} units={crowd(n)} amount="28" type="fire" side="mixed" flags={{ visible: "mixed", health: false, reaction: "mixed" }} start={conditionsOf(i => i % 3 === 0 ? "mixed" : i % 3 === 1)}/>)}</div>,
  },
  {
    id: "conditions", title: "Все состояния, половина, ни одного", on: both, summary: "Включённое с рамкой, фоном и галочкой, на истощении число. Иммунитет перечёркнут, но нажимается.",
    render: () => <div style={page}><Quick units={[wolf]} start={conditionsOf(() => true)}/><Quick units={[wolf]} start={conditionsOf(i => i % 2 === 0)}/><Quick units={[wolf]} start={conditionsOf(() => false).map((view, i) => i === 1 || i === 9 ? { ...view, blocked: "Иммунитет" } : view)}/></div>,
  },
  { id: "pickers", title: "Состояния и типы отдельно", on: both, summary: "Шесть в ряд, крупные типы урона без «без типа».", render: () => <Conditions/> },
  { id: "muster-1", title: "Расстановка: один герой", on: both, summary: "Герой один, ждём его.", render: () => <Muster heroes={recruits(1, 0)}/> },
  { id: "muster-4", title: "Расстановка: четверо", on: both, summary: "Двое готовы, у них галочка, кость и итог. Кнопка ждёт двоих.", render: () => <Muster heroes={recruits(4, 2)}/> },
  { id: "muster-8", title: "Расстановка: восемь", on: both, summary: "Ряд прокручивается, кнопки справа всегда видны.", render: () => <Muster heroes={recruits(8, 5)}/> },
  { id: "muster-ready", title: "Расстановка: готовы все", on: both, summary: "Кнопка «Начать бой». Ниже то же без связи.", render: () => <><Muster heroes={recruits(3, 3)}/><Muster heroes={recruits(3, 3)} blocked="Сервер не отвечает"/></> },
  { id: "ask", title: "Просьба о проверке", on: both, summary: "Восемнадцать навыков по характеристикам, имена не обрезаны. Все герои выбраны.", render: () => <Ask/> },
  { id: "ask-many", title: "Просьба: восемь героев и никого", on: both, summary: "Портреты переносятся. Справа героев нет, навыки заперты.", render: () => <div style={page}><AskCheck heroes={party} skills={skills} onAsk={nothing} onClose={nothing}/><AskCheck heroes={[]} skills={skills} onAsk={nothing} onClose={nothing}/></div> },
  ...[1, 5, 30].map((length): Case => ({ id: "decisions-" + length, title: "Решений: " + length, on: both, summary: "Старое сверху и раскрыто. Остальные строкой, новое его не сдвигает.", render: () => <Decisions length={length}/> })),
];
