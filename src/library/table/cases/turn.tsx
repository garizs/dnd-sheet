import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@garizs/dnd-ui/Button";
import { Slider, Stepper } from "@garizs/dnd-ui/table/controls";
import { EndFight, FightOver, ToolRail, WaveCalls, type RailTool } from "@garizs/dnd-ui/table/FightTools";
import type { ActView, FaceView, UnitView } from "@garizs/dnd-ui/table/model";
import { ActHint, HeroPanel, LegendaryStrip, TurnPanel, type HeroPanelProps, type MoveView, type TurnPanelProps } from "@garizs/dnd-ui/table/TurnPanel";
import type { Case } from "../cases";

const page: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 30, padding: "24px 0", justifyItems: "center" };
const Row = ({ title, children }: { title: string; children: ReactNode }) => <section style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 16, justifyItems: "center", width: "100%", minWidth: 0 }}>
  <small style={{ color: "var(--mobile-secondary)" }}>{title}</small>{children}</section>;
const nothing = () => {};
const both = ["gm", "tablet"] as const;

const veteran: UnitView = { id: "veteran", name: "Ветеран", color: "#d08a5a", art: "badge:fighter", side: "enemy", tag: "2", health: { kind: "exact", current: 41, max: 58 } };
const dragon: UnitView = { id: "dragon", name: "Пепельный змей", color: "#ff8a5a", art: "beast:fire-elemental", side: "enemy", health: { kind: "exact", current: 187, max: 256 } };
const fanatic: UnitView = { id: "fanatic", name: "Фанатик", color: "#c08ae6", art: "badge:cleric", side: "enemy", health: { kind: "exact", current: 12, max: 33, temp: 5 } };
const mira: UnitView = { id: "mira", name: "Мира", color: "#7fb4ff", art: "badge:wizard", side: "party", health: { kind: "exact", current: 27, max: 38 } };
const tarn: UnitView = { id: "tarn", name: "Тарн", color: "#8fc46a", art: "badge:monk", side: "party", health: { kind: "exact", current: 31, max: 31 } };

const basics: readonly ActView[] = [
  { id: "dash", name: "Рывок", art: "badge:monk", cost: "action" }, { id: "disengage", name: "Отход", art: "beast:wolf", cost: "action" },
  { id: "dodge", name: "Уклонение", art: "badge:fighter", cost: "action" }, { id: "prone", name: "Лечь", art: "condition:prone", cost: "free" },
  { id: "object", name: "Предмет", art: "item:dagger", cost: "free" }, { id: "ready", name: "Подготовка", art: "item:longbow", cost: "action" },
];
const sword: ActView = { id: "sword", name: "Длинный меч", art: "item:dagger", cost: "action", hits: { left: 2, max: 3 } };
const six: readonly ActView[] = [
  { id: "bite", name: "Укус", art: "beastact:bite", cost: "action", hits: { left: 1, max: 1 } }, { id: "claws", name: "Когти", art: "beastact:claws", cost: "action", hits: { left: 2, max: 2 } },
  { id: "breath", name: "Огненное дыхание", art: "feature:trait:breath-weapon/fire/cone", cost: "action", recharge: { from: 5, ready: false }, reason: "Перезарядка" },
  { id: "step", name: "Шаг", art: "badge:monk", cost: "bonus", mark: "30" }, { id: "hold", name: "Удержание", art: "spell:hold-person", cost: "action", day: { left: 1, max: 3 } },
  { id: "parry", name: "Отбить удар", art: "badge:fighter", cost: "reaction" },
];
const casts: readonly ActView[] = [
  { id: "knife", name: "Кинжал", art: "item:dagger", cost: "action", hits: { left: 2, max: 2 } },
  { id: "hold", name: "Удержание", art: "spell:hold-person", cost: "action", slot: { level: 2, source: "spell", left: 2, max: 3 } },
  { id: "fire", name: "Огненный шар", art: "spell:fireball", cost: "action", slot: { level: 3, source: "spell", left: 1, max: 2 } },
  { id: "spark", name: "Искра", art: "damage:fire", cost: "bonus", slot: { level: 1, source: "spell", left: 0, max: 4 }, reason: "Ячейки кончились" },
];
const many: readonly ActView[] = Array.from({ length: 14 }, (_, i) => ({ ...[...six, ...casts][i % 10], id: "act" + i, name: [...six, ...casts][i % 10].name + " " + (i + 1) }));
const fresh = { action: "ready", bonus: "ready", reaction: "ready" } as const;
const gone = { action: "spent", bonus: "spent", reaction: "spent" } as const;

/** Everything reacts, so a scenario can press it and read the last press. */
function Mob({ prone, ...props }: Partial<TurnPanelProps> & { prone?: boolean }) {
  const [economy, setEconomy] = useState(props.economy ?? fresh), [move, setMove] = useState<MoveView>(props.move ?? { left: 20, max: 30, prone, standCost: "15 фт" });
  const [chosen, choose] = useState(props.chosen), [secret, hide] = useState(props.secret ?? false), [said, say] = useState("ничего"), [hint, setHint] = useState<string | null>(null);
  return <><TurnPanel unit={veteran} acts={six} basics={basics} next={{ ready: false }} onOpen={() => say("карточка")} onAct={id => { choose(id); say("выбрано " + id); }} onNext={() => say("следующий ход")}
    onHint={setHint} onInfo={id => say("описание " + id)} onEconomy={kind => setEconomy({ ...economy, [kind]: economy[kind] === "spent" ? "ready" : "spent" })}
    onMove={() => say("исправить движение")} onStand={() => { setMove({ ...move, prone: false, left: move.left - 15 }); say("встал"); }} onSecret={() => hide(!secret)}
    {...props} economy={economy} move={move} chosen={chosen} secret={secret} asPlayer={props.asPlayer && { onReturn: () => say("вернул игроку") }}/>
    <output data-part="said" style={{ color: "var(--mobile-secondary)" }}>Последнее: {said}. Наведено: {hint ?? "нет"}</output></>;
}
function Hero(props: Partial<HeroPanelProps>) {
  const [economy, setEconomy] = useState(props.economy ?? fresh), [secret, hide] = useState(false), [said, say] = useState("ничего");
  return <><HeroPanel unit={mira} move={{ left: 25, max: 30 }} onOpen={() => say("карточка")} onSkip={() => say("ход пропущен")} onTakeOver={() => say("ходит ГМ")} onMove={() => say("исправить движение")}
    onStand={() => say("встал")} onEconomy={kind => setEconomy({ ...economy, [kind]: economy[kind] === "spent" ? "ready" : "spent" })} {...props} economy={economy} secret={secret} onSecret={() => hide(!secret)}/>
    <output data-part="said" style={{ color: "var(--mobile-secondary)" }}>Последнее: {said}</output></>;
}
/** The save is thrown once: the button goes away and the face stays. */
function Fallen({ face = 14, total }: { face?: number; total?: number }) {
  const [thrown, roll] = useState(false);
  return <Hero unit={{ ...mira, fate: "down", health: { kind: "exact", current: 0, max: 38 } }} death={{ ok: thrown ? 2 : 1, fail: 1 }} move={{ left: 0, max: 0, prone: true }} onStand={undefined}
    onTakeOver={undefined} offline onDeathSave={thrown ? undefined : () => roll(true)} deathRoll={thrown ? face : undefined} deathTotal={thrown ? total : undefined}/>;
}
const slots = (...stock: readonly (readonly [number, number])[]) => stock.map(([left, max], i) => ({ level: i + 1, source: "spell" as const, left, max }));

const legendary: readonly ActView[] = [
  { id: "tail", name: "Удар хвостом", art: "beastact:claws", cost: "free", legendary: 1 }, { id: "look", name: "Заметить", art: "beast:wolf", cost: "free", legendary: 1 },
  { id: "wings", name: "Взмах крыльев", art: "beastact:bite", cost: "free", legendary: 2 }, { id: "flame", name: "Вспышка", art: "damage:fire", cost: "free", legendary: 3 },
];
function Legendary({ left }: { left: number }) {
  const [points, spend] = useState(left), [said, say] = useState("ничего");
  return <><LegendaryStrip unit={dragon} points={{ left: points, max: 3 }} acts={legendary.map(act => act.legendary! > points ? { ...act, reason: "Мало легендарных" } : act)}
    onAct={id => { spend(points - legendary.find(act => act.id === id)!.legendary!); say(id); }} onSkip={() => say("дальше")}/>
    <output data-part="said" style={{ color: "var(--mobile-secondary)" }}>Последнее: {said}</output></>;
}

function Radius() {
  const [size, set] = useState(20);
  return <Stepper label="Радиус" value={size} by={5} min={5} max={100} show={size + " фт"} onChange={set}/>;
}
function Brush() {
  const [size, set] = useState(3);
  return <Slider label="Ширина кисти" value={size} min={1} max={9} show={size + " кл."} onChange={set}/>;
}
const tools: readonly (RailTool | "gap")[] = [
  { id: "select", sign: "pointer", name: "Выбор", hotkey: "V" }, { id: "area", sign: "area", name: "Область", hotkey: "A", badge: "20", settings: <Radius/> }, { id: "ruler", sign: "ruler", name: "Линейка", hotkey: "R" },
  { id: "fog", sign: "fog", name: "Туман", hotkey: "F", settings: <Brush/> }, "gap", { id: "ask", sign: "ask", name: "Попросить проверку", hotkey: "Q" }, { id: "undo", sign: "undo", name: "Отменить", blocked: "Отменять нечего" },
];
const more: readonly (RailTool | "gap")[] = [...tools, "gap",
  ...(["wall", "door", "window", "cover", "light", "stairs", "erase", "brush", "polygon", "rect", "fill", "sample"] as const).map((sign, i) => ({ id: sign, sign, name: "Инструмент " + (i + 1) }))];
function Rail({ list = tools, side, height }: { list?: readonly (RailTool | "gap")[]; side?: "right" | "left"; height?: number }) {
  const [value, choose] = useState<string | null>("area");
  return <div style={{ height }}><ToolRail label="Инструменты" tools={list} value={value} onChange={choose} side={side}/></div>;
}

const goblins = (count: number): readonly FaceView[] => Array.from({ length: count }, (_, i) => ({ id: "g" + i, name: "Волк", color: "#d08a5a", art: i % 2 ? "beast:dire-wolf" : "beast:wolf", tag: String(i + 1) }));
const waves = [
  { id: "wood", name: "Из леса", round: 3, faces: goblins(3) }, { id: "gate", name: "Стража северных врат у старого моста", round: 12, faces: goblins(9) },
  { id: "boss", name: "Вожак", faces: goblins(1) }, { id: "empty", name: "Тишина", faces: [] },
];
function Waves({ count }: { count: number }) {
  const [list, set] = useState(waves.slice(0, count));
  return <WaveCalls waves={list} onCall={id => set(list.filter(wave => wave.id !== id))}/>;
}
function Ending() {
  const [ended, end] = useState(0);
  return <div style={{ display: "flex", alignItems: "center", gap: 12 }}><EndFight onEnd={() => end(ended + 1)}/><EndFight blocked="Сначала закончите бросок" onEnd={nothing}/><output data-part="ended">Закончен: {ended}</output></div>;
}
function Over() {
  const [open, show] = useState(true);
  const close = () => show(false);
  return open ? <div style={page}><FightOver onEnd={close} onStay={close}/><FightOver fallen="party" onEnd={close} onStay={close}/></div> : <Button data-part="again" onClick={() => show(true)}>Показать снова</Button>;
}

export const cases: readonly Case[] = [
  {
    id: "mob", title: "Ход моба", on: both, summary: "Одно действие, шесть и четырнадцать. Длинный ряд прокручивается сам, основные действия и «Следующий ход» всегда на месте. Высота 92.",
    render: () => <div style={page}><Row title="Одно действие, две атаки из трёх"><Mob acts={[sword]}/></Row><Row title="Шесть действий"><Mob/></Row><Row title="Четырнадцать действий"><Mob unit={dragon} acts={many}/></Row></div>,
  },
  {
    id: "mob-narrow", title: "Ход моба в ширине 840", on: both, width: 840, summary: "Место между журналом и инструментами при ширине экрана 1366. Панель не шире 840, прокручивается только ряд действий.",
    render: () => <div style={page}><Row title="Шесть действий"><Mob/></Row><Row title="Четырнадцать действий"><Mob unit={dragon} acts={many}/></Row><Row title="Лежит, за игрока"><Mob acts={many} prone asPlayer={{ onReturn: nothing }}/></Row></div>,
  },
  {
    id: "mob-states", title: "Ход моба: состояния", on: both, summary: "Потраченное отличается контуром, а не только цветом. Занятая панель не мигает. Закрытая кнопка хода говорит причину в подсказке.",
    render: () => <div style={page}>
      <Row title="Всё потрачено, ход пора закончить"><Mob economy={gone} move={{ left: 0, max: 30 }} acts={six.map(act => ({ ...act, hits: act.hits && { left: 0, max: act.hits.max }, reason: "Действие потрачено" }))} next={{ ready: true }} secret/></Row>
      <Row title="Фанатик с ячейками, выбрано заклинание, полёт"><Mob unit={fanatic} acts={casts} chosen="hold" move={{ left: 45, max: 60, mode: "Полёт" }}/></Row>
      <Row title="Длинное имя действия: полное в подсказке"><Mob acts={[{ ...sword, name: "Сокрушительный удар древнего хранителя северных врат, от которого дрожит земля" }]}/></Row>
      <Row title="Сервер отвечает"><Mob busy next={{ ready: true }}/></Row>
      <Row title="Игроки видят картинку: всё приглушено и говорит причину"><Mob acts={casts} prone blocked="Сначала верните карту"/></Row>
      <Row title="Ждём игрока, лежит и не может встать"><Mob next={{ ready: false, blocked: "Сначала решите вопрос игроку" }} move={{ left: 0, max: 0, prone: true, standCost: "0 фт", standReason: "Скорость 0" }}/></Row>
      <Row title="За игрока"><Mob unit={mira} acts={casts} asPlayer={{ onReturn: nothing }}/></Row>
      <Row title="Запас и движение только показаны"><Mob onEconomy={undefined} onMove={undefined} onStand={undefined} prone economy={{ ...fresh, bonus: "spent" }}/></Row>
    </div>,
  },
  {
    id: "hero", title: "Ход героя", on: both, summary: "Видно запас героя. «Ходить за игрока» и «Пропустить ход» срабатывают со второго нажатия. Без связи знак красный и есть слово.",
    render: () => <div style={page}>
      <Row title="Обычный"><Hero slots={slots([3, 4], [1, 3], [0, 2])} status="думает 0:42" unit={{ ...mira, concentration: { art: "spell:hold-person", name: "Удержание" } }}/></Row>
      <Row title="Девять кругов, ячейки договора и запасы"><Hero slots={[...slots([4, 4], [3, 3], [2, 3], [1, 3], [3, 3], [1, 2], [0, 2], [1, 1], [1, 1]), { level: 5, source: "pact", left: 1, max: 2 }]} pools={[{ id: "arcane", name: "Магическое восстановление", stock: { left: 1, max: 1 } }]}/></Row>
      <Row title="Запасы"><Hero unit={tarn} pools={[{ id: "ki", name: "Ки", stock: { left: 3, max: 5 }, shape: "drop" }, { id: "luck", name: "Удача", stock: { left: 7, max: 12 } }]} status="ходит"/></Row>
      <Row title="На нуле хитов"><Hero unit={{ ...mira, fate: "down", health: { kind: "exact", current: 0, max: 38 } }} slots={slots([1, 4])} death={{ ok: 1, fail: 2 }} move={{ left: 0, max: 0, prone: true }} onStand={undefined}/></Row>
      <Row title="На нуле хитов, стол ждёт спасбросок"><Fallen/></Row>
      <Row title="Спасбросок от смерти с прибавкой"><Fallen face={9} total={10}/></Row>
      <Row title="Без связи"><Hero slots={slots([3, 4], [1, 3])} offline status="нет связи"/></Row>
      <Row title="Ходить за игрока нельзя"><Hero onTakeOver={undefined}/></Row>
    </div>,
  },
  {
    id: "hero-narrow", title: "Ход героя в ширине 840", on: both, width: 840, summary: "Девять кругов ячеек помещаются в два ряда, кнопки на месте.",
    render: () => <div style={page}><Hero slots={slots([4, 4], [3, 3], [2, 3], [1, 3], [3, 3], [1, 2], [0, 2], [1, 1], [1, 1])} status="думает 0:42"/></div>,
  },
  {
    id: "legendary", title: "Легендарные действия", on: both, summary: "Очки и цена каждого действия. На что не хватает, погашено, причина в подсказке. Esc и «Дальше» пропускают.",
    render: () => <div style={page}><Row title="Три из трёх"><Legendary left={3}/></Row><Row title="Ничего не осталось"><Legendary left={0}/></Row></div>,
  },
  {
    id: "hint", title: "Строка прицела", on: both, summary: "Имя, цена, урон, проверка, состояние. Последствие попадания отделено чертой и стрелкой.",
    render: () => <div style={page}>
      <Row title="Атака"><ActHint name="Длинный меч" price={{ kind: "attack", bonus: 5 }} effects={[{ formula: "1к8 + 3", type: "slashing" }]} facts={{ kind: "range", text: "5 фт" }}/></Row>
      <Row title="Дыхание"><ActHint name="Огненное дыхание" effects={[{ formula: "12к6", type: "fire" }]} facts={[{ kind: "save", ability: "Ловкость", dc: 17 }, { kind: "area", text: "Конус 30 фт" }]}/></Row>
      <Row title="Заклинание с состоянием"><ActHint name="Удержание" price={{ kind: "slot", level: 2 }} facts={[{ kind: "save", ability: "Мудрость", dc: 13 }, { kind: "range", text: "60 фт" }]} status={{ art: "condition:concentration", name: "Парализован", detail: "до 1 минуты" }}/></Row>
      <Row title="Атака с последствием"><ActHint name="Укус" price={{ kind: "attack", bonus: 5 }} effects={[{ formula: "2к6 + 3", type: "piercing" }, { formula: "1к6", type: "fire" }]} then={{ facts: { kind: "save", ability: "Телосложение", dc: 13 }, status: { art: "condition:poisoned", name: "Отравлен" } }}/></Row>
      <Row title="Длинное имя, больше ничего"><ActHint name="Сокрушительный удар древнего хранителя северных врат, от которого дрожит земля"/></Row>
    </div>,
  },
  {
    id: "rail", title: "Инструменты", on: both, summary: "Настройки открываются удержанием, правой кнопкой или стрелкой, у таких кнопок уголок. Не влезает по высоте: второй столбик внутри той же рамки.",
    render: () => <div style={{ display: "flex", alignItems: "flex-start", gap: 260, padding: 24 }}><Rail/><Rail list={more} height={520}/><Rail side="left"/></div>,
  },
  {
    id: "waves", title: "Подкрепления и конец боя", on: both, summary: "Одна волна вызывается одним нажатием, несколько спрятаны за одной кнопкой. Второе нажатие двойного щелчка никого не вызывает. До четырёх портретов и число остальных, длинное имя обрезано. Флажок срабатывает с первого нажатия: переспрашивает окно, которое он открывает.",
    render: () => <div style={page}><Row title="Одна волна"><Waves count={1}/></Row><Row title="Четыре волны"><Waves count={4}/></Row><Row title="Закончить бой"><Ending/></Row></div>,
  },
  {
    id: "over", title: "Врагов не осталось", on: both, summary: "Сообщение объявляется вслух, фокус остаётся где был.",
    render: () => <div style={page}><Over/></div>,
  },
];
