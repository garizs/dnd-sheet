import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@garizs/dnd-ui/Button";
import { ActButton, DeathMarks, Face, HpBar, HpRing, Pips } from "@garizs/dnd-ui/table/base";
import { ArtPicker, Pick, Popover, Slider, Stepper, Swatches, Switch, TableWindow, ToolButton, TwoStep } from "@garizs/dnd-ui/table/controls";
import type { ActView, FaceView, Fate, Health, MarkView, Side } from "@garizs/dnd-ui/table/model";
import { Sign, signIds } from "@garizs/dnd-ui/table/Sign";
import type { Case } from "../cases";

const page: CSSProperties = { display: "grid", gap: 22, padding: 24, justifyItems: "start" };
const line: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 22 };
const Row = ({ title, children }: { title: string; children: ReactNode }) => <section style={{ display: "grid", gap: 12 }}>
  <small style={{ color: "var(--mobile-secondary)" }}>{title}</small><div style={line}>{children}</div></section>;
const nothing = () => {};

const long = "Высокородный хранитель северных врат Эльдрамир Златокудрый II";
const picture = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect width="60" height="40" fill="#345"/><circle cx="30" cy="20" r="12" fill="#fc8"/></svg>');
const wolf: FaceView = { id: "wolf", name: "Лютый волк", color: "#d08a5a", art: "beast:dire-wolf" };
const mira: FaceView = { id: "mira", name: "Мира", color: "#7fb4ff", art: "badge:wizard" };
const fates: readonly Fate[] = ["alive", "down", "stable", "dead"], sides: readonly Side[] = ["party", "enemy", "neutral"];

const healths: readonly [string, Health][] = [
  ["полные", { kind: "exact", current: 45, max: 45 }], ["больше половины", { kind: "exact", current: 23, max: 45 }],
  ["ровно половина", { kind: "exact", current: 20, max: 40 }], ["один", { kind: "exact", current: 1, max: 45 }], ["ноль", { kind: "exact", current: 0, max: 45 }],
  ["временные", { kind: "exact", current: 23, max: 45, temp: 5 }], ["временные сверх предела", { kind: "exact", current: 30, max: 40, temp: 20 }],
  ["трёхзначные", { kind: "exact", current: 546, max: 676, temp: 120 }], ["доля", { kind: "share", share: .7 }], ["малая доля", { kind: "share", share: .2 }],
  ["слово", { kind: "words", text: "Тяжело ранен" }],
];

const acts: readonly ActView[] = [
  { id: "bite", name: "Укус", art: "beastact:bite", cost: "action", hits: { left: 1, max: 2 } },
  { id: "claws", name: "Когти", art: "beastact:claws", cost: "action", hits: { left: 0, max: 3 }, reason: "Удары кончились" },
  { id: "breath", name: "Огненное дыхание", art: "feature:trait:breath-weapon/fire/cone", cost: "action", recharge: { from: 5, ready: true } },
  { id: "breath-off", name: "Огненное дыхание", art: "feature:trait:breath-weapon/fire/cone", cost: "action", recharge: { from: 5, ready: false }, reason: "Перезарядка" },
  { id: "roar", name: "Рёв", art: "condition:prone", cost: "bonus", recharge: { from: 6, ready: true } },
  { id: "hold", name: "Удержание", art: "spell:hold-person", cost: "action", day: { left: 1, max: 3 } },
  { id: "many", name: "Искра", art: "damage:fire", cost: "action", day: { left: 7, max: 12 } },
  { id: "fireball", name: "Огненный шар", art: "spell:fireball", cost: "action", slot: { level: 3, source: "spell", left: 2, max: 3 } },
  { id: "tail", name: "Удар хвостом", art: "beast:wolf", cost: "free", legendary: 2 },
  { id: "step", name: "Шаг", art: "badge:monk", cost: "bonus", mark: "30" },
  { id: "own", name: "Кинжал", art: "item:dagger", cost: "action", mark: "×2", own: true },
  { id: "parry", name: "Отбить удар", art: "badge:fighter", cost: "reaction", reason: "Нет реакции" },
  { id: "bow", name: "Длинный лук", art: "item:longbow", cost: "action" },
];
function Acts() {
  const [chosen, choose] = useState("bow"), [said, say] = useState("ничего");
  const bar = (size: 60 | 58 | 42) => acts.map(act => <ActButton key={act.id} act={act} size={size} chosen={chosen === act.id} onPick={() => { choose(act.id); say("выбрано " + act.name); }}
    onInfo={() => say("описание " + act.name)}/>);
  return <div style={page}>
    <Row title="60 точек">{bar(60)}</Row>
    <Row title="58 точек">{bar(58)}</Row>
    <Row title="42 точки, без знака цены">{bar(42)}</Row>
    <Row title="Сервер отвечает: нажать нельзя, вид прежний"><ActButton act={acts[0]} disabled onPick={nothing}/><ActButton act={acts[2]} disabled onPick={nothing}/></Row>
    <output data-part="said">Последнее: {said}</output>
  </div>;
}

const palette = [["#e07a6a", "Красный"], ["#e0a55a", "Янтарный"], ["#8fc46a", "Зелёный"], ["#62c6d6", "Бирюзовый"], ["#7f9cf0", "Синий"], ["#c08ae6", "Лиловый"], ["#d7dbe2", "Белый"]]
  .map(([value, name]) => ({ value, name }));
function Controls() {
  const [n, set] = useState(12), [bonus, setBonus] = useState(-1), [width, setWidth] = useState(3), [on, turn] = useState(true), [color, paint] = useState(palette[2].value);
  const [picks, setPicks] = useState<readonly string[]>(["action", "gold"]), [gone, setGone] = useState(0), [fog, setFog] = useState(true);
  const flip = (id: string) => setPicks(list => list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  return <div style={page}>
    <Row title="Шаг: обычный, со знаком, у края, у другого края, выключен, вписан ГМом, длинный">
      <Stepper data-part="step" label="Хиты" value={n} min={0} max={999} onChange={set}/>
      <Stepper label="Бонус" value={bonus} min={-5} max={10} show={bonus < 0 ? "−" + -bonus : "+" + bonus} onChange={setBonus}/>
      <Stepper label="Сила" value={1} min={1} max={30} onChange={nothing}/><Stepper label="Ловкость" value={30} min={1} max={30} onChange={nothing}/>
      <Stepper label="Опыт" value={7} min={1} max={30} disabled onChange={nothing}/><Stepper label="Сложность" value={15} min={1} max={30} own onChange={nothing}/>
      <Stepper label="Дальность" value={120} by={5} min={0} max={600} show="120 футов" onChange={nothing}/>
    </Row>
    <Row title="Ползунок"><Slider label="Ширина кисти" value={width} min={1} max={9} show={width + " кл."} onChange={setWidth}/><Slider label="Прозрачность" value={40} min={0} max={100} by={10} show="40 %" disabled onChange={nothing}/></Row>
    <Row title="Выключатель"><Switch on={on} onChange={turn}>Дать опыт</Switch><Switch on={!on} onChange={value => turn(!value)}>Дать добычу</Switch><Switch on disabled onChange={nothing}>Недоступен</Switch></Row>
    <Row title="Выбор: да, нет, у части, цвет цены">
      <Pick on={picks.includes("gold")} hint="Проклятие" onClick={() => flip("gold")}><Sign id="moon" size={20}/></Pick><Pick on={picks.includes("none")} hint="Свет" onClick={() => flip("none")}><Sign id="sun" size={20}/></Pick>
      <Pick on="mixed" hint="Скрыты не все" onClick={nothing}><Sign id="eye-off" size={20}/></Pick><Pick on={false} disabled hint="Недоступно" onClick={nothing}>Слово</Pick>
      {(["action", "bonus", "reaction"] as const).map((cost, i) => <Pick key={cost} on={picks.includes(cost)} tone={cost} hint={["Действие", "Бонусное действие", "Реакция"][i]} onClick={() => flip(cost)}>{"●▲◆"[i]}</Pick>)}
      <Pick on tone="bonus" hint="Бонусное действие, выбрано" onClick={nothing}>▲</Pick><Pick on tone="reaction" hint="Реакция, выбрана" onClick={nothing}>◆</Pick>
    </Row>
    <Row title="Цвета"><Swatches label="Цвет" colors={palette} value={color} onChange={paint}/></Row>
    <Row title="Кнопки с подсказкой: нажата, обычная, закрыта с причиной, со словом, переспрашивает">
      <ToolButton sign="fog" hint="Туман" hotkey="F" pressed={fog} onClick={() => setFog(!fog)}/><ToolButton sign="ruler" hint="Линейка" hotkey="R"/>
      <ToolButton data-part="blocked" sign="undo" hint="Отменить" blocked="Отменять нечего" onClick={() => setGone(99)}/><ToolButton sign="heal" hint="Вернуть хиты всем" variant="secondary">Лечить</ToolButton>
      <TwoStep data-part="remove" sign="trash" hint="Удалить" ask="Нажми ещё раз, чтобы удалить" onConfirm={() => setGone(gone + 1)}/>
      <TwoStep sign="next" hint="Закончить ход за игрока" ask="Нажми ещё раз" variant="secondary" onConfirm={() => setGone(gone + 1)}>Пропустить</TwoStep>
      <output data-part="gone">Удалено: {gone}</output>
    </Row>
  </div>;
}

const beasts: readonly MarkView[] = ("ape axe-beak baboon badger bat black-bear blood-hawk boar brown-bear camel cat constrictor-snake crab crocodile deer dire-wolf draft-horse eagle earth-elemental elephant "
  + "elk fire-elemental flying-snake frog giant-badger giant-bat giant-boar giant-centipede giant-constrictor-snake giant-crab giant-crocodile giant-eagle giant-elk giant-fire-beetle giant-frog giant-goat giant-hyena "
  + "giant-lizard giant-octopus giant-owl giant-rat giant-scorpion giant-shark giant-spider giant-toad giant-vulture giant-wasp giant-weasel goat hawk hyena jackal lion lizard mammoth mastiff mule octopus owl panther")
  .split(" ").map((id, i) => ({ art: "beast:" + id, name: "Зверь " + (i + 1) }));
function Arts() {
  const [art, pick] = useState("beast:badger");
  return <div style={page}>
    <Row title="60 рисунков, восемь в ряд"><ArtPicker data-part="arts" label="Рисунок" options={beasts} value={art} onPick={pick}/></Row>
    <Row title="Мелкие, шесть в ряд, ничего не выбрано"><ArtPicker label="Состояние" options={beasts.slice(0, 15)} size={28} columns={6} onPick={nothing}/></Row>
    <Row title="Узкое место: рядов больше, ничего не обрезано"><div style={{ width: 200 }}><ArtPicker label="Рисунок узко" options={beasts.slice(0, 9)} value={art} onPick={pick}/></div></Row>
  </div>;
}

/** Panels at every edge: they open towards the free side and stay in the window. */
function Panels({ still = false }) {
  const [open, setOpen] = useState<readonly string[]>(still ? ["a", "b", "c", "d", "e"] : []), [inner, setInner] = useState(false), [n, set] = useState(5);
  const corners: readonly [string, CSSProperties, "below" | "above" | "right"][] = [
    ["a", { left: 12, top: 12 }, "below"], ["b", { right: 12, top: 12 }, "below"], ["c", { left: 12, bottom: 12 }, "below"], ["d", { right: 12, bottom: 12 }, "right"], ["e", { left: "42%", top: "42%" }, "right"],
  ];
  return <div style={{ position: "relative", height: "100dvh" }}>{corners.map(([id, place, side]) => <span key={id} style={{ position: "absolute", ...place }}>
    <ToolButton data-part={"open-" + id} sign="edit" hint={"Панель " + id} variant="secondary" expanded={open.includes(id)} onClick={() => setOpen(open.includes(id) ? open.filter(x => x !== id) : [...open, id])}>Панель {id}</ToolButton>
    <Popover data-part={"panel-" + id} open={open.includes(id)} side={side} label={"Панель " + id} onClose={() => { if (!still) setOpen(list => list.filter(x => x !== id)); }}>
      <div style={{ display: "grid", gap: 8, width: 240 }}><b>{side === "right" ? "Справа" : "Снизу"}</b><Stepper data-part={"step-" + id} label="Число" value={n} min={0} max={20} onChange={set}/>
        <span style={{ position: "relative" }}><Button data-part={"more-" + id} variant="secondary" onClick={() => setInner(!inner)}>Ещё панель</Button>
          {id === "e" && <Popover data-part="inner" open={inner} label="Вторая" onClose={() => setInner(false)}>Вторая панель поверх первой</Popover>}</span></div>
    </Popover></span>)}</div>;
}

/** The field under the window counts everything that reaches it. */
function Windowed({ wide = false }) {
  const [open, setOpen] = useState(true), [heard, hear] = useState<readonly string[]>([]), [n, set] = useState(5), [panel, setPanel] = useState(false);
  const note = (event: { type: string }) => hear(list => [...list, event.type]);
  return <div data-part="field" style={{ minHeight: "100dvh", padding: 24 }} onPointerDown={note} onPointerMove={note} onPointerUp={note} onWheel={note} onDoubleClick={note} onContextMenu={note} onKeyDown={note}>
    <Button data-part="open" variant="secondary" onClick={() => setOpen(true)}>Открыть окно</Button>
    <output data-part="heard">{heard.join(" ")}</output>
    <TableWindow open={open} wide={wide} onClose={() => setOpen(false)} art={wide ? undefined : "beast:dire-wolf"} title={wide ? "Конец боя у северных врат, где стража до рассвета держала мост против стаи лютых волков" : "Лютый волк"} subtitle={wide ? "Хиты и места на карте сохранятся" : undefined}
      footer={<><ToolButton hint="Вернуться к бою" variant="secondary" onClick={() => setOpen(false)}>К бою</ToolButton><Button variant="primary" onClick={() => setOpen(false)}>Закончить</Button></>}>
      <span style={{ position: "relative", display: "inline-block" }}><ToolButton data-part="panel-open" sign="edit" hint="Изменить" expanded={panel} onClick={() => setPanel(!panel)}/>
        <Popover data-part="window-panel" open={panel} label="Правка" onClose={() => setPanel(false)}><Stepper label="Число в панели" value={n} min={0} max={20} onChange={set}/></Popover></span>
      <Stepper data-part="window-step" label="Опыт" value={n} min={0} max={20} onChange={set}/>
      {Array.from({ length: wide ? 24 : 8 }, (_, i) => <p key={i} style={{ display: "flex", alignItems: "center", gap: 10, margin: "10px 0" }}><Face unit={{ ...wolf, tag: String(i + 1) }} size={36}/>Строка {i + 1}. {i === 2 && long}</p>)}
    </TableWindow>
  </div>;
}

export const cases: readonly Case[] = [
  {
    id: "signs", title: "Значки", on: ["gm", "tablet"],
    summary: "У каждого имени свой значок, пустых нет. Похожие по смыслу различаются: глаз и глаз закрытый, метка и метка пройденная, стрелка и шеврон.",
    render: () => <ul className="lib-signs">
      {signIds.map(id => <li key={id}><Sign id={id} size={28}/><small>{id}</small></li>)}
    </ul>,
  },
  {
    id: "faces", title: "Портреты", on: ["gm", "tablet"],
    summary: "Живой, без сознания, стабилен и погиб различаются без цвета. Стороны различаются формой: щит, ромб, круг. Номер и знак не закрывают рисунок, буква стоит по центру.",
    render: () => <div style={page}>
      {sides.map(side => <Row key={side} title={"Сторона " + side}>{fates.map(fate => <Face key={fate} unit={{ ...(side === "party" ? mira : wolf), side, fate, tag: "2" }} size={64} named/>)}</Row>)}
      <Row title="Без стороны, без рисунка, своя картинка, имя из 60 букв, номер 12"><Face unit={wolf} size={64}/><Face unit={{ ...wolf, art: undefined }} size={64}/><Face unit={{ ...wolf, image: picture }} size={64}/>
        <Face unit={{ ...mira, name: long, art: undefined, tag: "12" }} size={64} named/></Row>
      <Row title="24, 34, 46, 66, 86, 124">{[24, 34, 46, 66, 86, 124].map(size => <Face key={size} unit={{ ...wolf, tag: "3", side: "enemy" }} size={size}/>)}</Row>
      <Row title="То же буквой, стабилен">{[24, 34, 46, 66, 86, 124].map(size => <Face key={size} unit={{ ...wolf, art: undefined, side: "neutral", fate: "stable" }} size={size}/>)}</Row>
    </div>,
  },
  {
    id: "health", title: "Полосы и кольца хитов", on: ["gm", "tablet"],
    summary: "Ровно половина уже жёлтая. Временные хиты отделены от обычных. У доли и слова нет ни одной цифры. Число кольца не закрывает лицо.",
    render: () => <div style={{ ...page, justifyItems: "stretch" }}>
      <div style={{ display: "grid", gridTemplateColumns: "12rem 260px 60px 66px", gap: "20px 24px", alignItems: "center" }}>
        {healths.map(([title, health]) => [<small key={title}>{title}</small>, <HpBar key={title + 1} health={health} numbers/>, <HpBar key={title + 2} health={health} size="seat"/>, <HpRing key={title + 3} unit={{ ...wolf, health, side: "enemy", tag: "2" }} size={66}/>])}
        <small>хиты не пришли</small><span><HpBar/></span><span/><HpRing unit={wolf} size={66}/>
      </div>
    </div>,
  },
  {
    id: "dots", title: "Точки и отметки смерти",
    summary: "До пяти рисуются фигуры, дальше число. Пустая отличается от полной контуром. Успехи и провалы различаются знаком.",
    render: () => <div style={page}>
      {(["dot", "slot", "drop"] as const).map(shape => <Row key={shape} title={shape}>{[[0, 0], [0, 1], [1, 1], [2, 3], [3, 5], [5, 5], [6, 6], [7, 12]].map(([left, max]) => <Pips key={left + "/" + max} label="Запас" shape={shape} stock={{ left, max }}/>)}</Row>)}
      <Row title="Начало, посередине, стабилен, погиб"><DeathMarks death={{ ok: 0, fail: 0 }} fate="down"/><DeathMarks death={{ ok: 1, fail: 2 }} fate="down"/><DeathMarks death={{ ok: 3, fail: 1 }} fate="stable"/><DeathMarks death={{ ok: 0, fail: 3 }} fate="dead"/></Row>
    </div>,
  },
  {
    id: "tv", title: "Хиты и отметки на ТВ", on: ["tv"], summary: "Читается с дивана: слова не мельче 32 точек на экране 1920.",
    render: () => <div style={{ display: "grid", gap: "4%", padding: "4%", width: "60%", boxSizing: "border-box" }}>
      {[healths[1][1], healths[6][1], healths[8][1], healths[10][1]].map((health, i) => <HpBar key={i} health={health} size="tv" numbers/>)}<DeathMarks death={{ ok: 1, fail: 2 }} fate="down" size="tv"/>
    </div>,
  },
  { id: "acts", title: "Кнопки действия", on: ["gm", "tablet"], summary: "Сверху одна метка, снизу знак цены. Недоступная приглушена, но нажимается ради причины. Выбранная в золотом кольце, вписанное ГМом число голубое и подчёркнуто.", render: () => <Acts/> },
  { id: "controls", title: "Шаг, ползунок, выбор", on: ["gm", "tablet"], summary: "Колесо чисел не меняет, удержание повторяет. Удаление переспрашивает и само забывает вопрос.", render: () => <Controls/> },
  { id: "arts", title: "Выбор рисунка", on: ["gm", "tablet"], summary: "Выбранный с рамкой и галочкой. Стрелки ходят по сетке, прокрутка внутри.", render: () => <Arts/> },
  { id: "edges", title: "Выпадающие панели у краёв", on: ["gm", "tablet"], summary: "Все открыты сразу и не закрываются. Ни одна не вышла за окно, нижние раскрылись вверх.", render: () => <Panels still/> },
  { id: "panels", title: "Выпадающие панели живые", on: ["gm", "tablet"], summary: "Закрывают Esc, щелчок мимо и уход фокуса, фокус возвращается на кнопку. Вторая панель закрывается раньше первой.", render: () => <Panels/> },
  { id: "window", title: "Окно узкое", on: ["gm", "tablet", "phone"], summary: "Окно с рисунком, прокрутка внутри. На телефоне прокручивается всё окно вместе с кнопками.", render: () => <Windowed/> },
  { id: "window-wide", title: "Окно широкое", on: ["gm", "tablet"], summary: "До 960 точек. Длинный заголовок переносится и не заходит под крестик, прокрутка внутри.", render: () => <Windowed wide/> },
];
