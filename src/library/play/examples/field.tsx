import { areaCells, areaPolygon, type Area } from "@garizs/dnd-core/geometry/areas";
import { Button } from "@garizs/dnd-ui/Button";
import { damageColor } from "@garizs/dnd-ui/damage";
import { AreaMark, CellMarks, Field, ReachRing, RouteLayer, SpellPatch, SpellThing } from "@garizs/dnd-ui/Field";
import type { AreaShape, FieldFx, Mark, Spot, TokenView } from "@garizs/dnd-ui/play";
import { Token } from "@garizs/dnd-ui/Token";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { people, Stage, type PlayExample } from "../stage";

export const group = { order: 2, title: "Поле" };

const onResize = (changed: () => void) => {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
};
/** Поле целиком на экране: масштаб задаёт страница, как карта стола. */
function Board({ cols = 16, rows = 9, corner, children }: { cols?: number; rows?: number; corner?: ReactNode; children: ReactNode }) {
  const screen = useSyncExternalStore(onResize, () => innerWidth + "x" + innerHeight), [width, height] = screen.split("x").map(Number);
  const scale = Math.min(width / cols, height / rows) / 52.75;
  return <Stage field={<Field cols={cols} rows={rows} style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}>{children}</Field>}>
    {corner && <div className="stand-corner">{corner}</div>}
  </Stage>;
}
/** Подпись под фигурой, верх в клетках. */
const Note = ({ at, children }: { at: Spot; children: ReactNode }) => <span style={{
  position: "absolute", left: at.x * 52.75, top: at.y * 52.75, width: 100, translate: "-50% 0", textAlign: "center",
  font: "600 12px/1.15 var(--mobile-font-body)", color: "var(--mobile-ink)", overflowWrap: "normal",
}}>{children}</span>;

type Person = keyof typeof people;
const who = (person: Person, x: number, y: number, more: Partial<TokenView> = {}): TokenView => ({ id: person, ...people[person], at: { x, y }, ...more });
const mark = (id: string, title: string): Mark => ({ art: "condition:" + id, title });
const hurt: Mark[] = [mark("poisoned", "Отравлен"), mark("frightened", "Испуган"), mark("restrained", "Опутан"), mark("blinded", "Ослеплён"),
  mark("charmed", "Очарован"), mark("grappled", "Схвачен"), mark("deafened", "Оглох"), mark("stunned", "Ошеломлён")];

const states: [string, Person, Partial<TokenView>][] = [
  ["своя", "mira", { mine: true }], ["ходит", "mira", { mine: true, active: true }], ["выбрана ГМом", "veteran", { selected: true }],
  ["враг, цель", "veteran", { mark: "target" }], ["свой, цель", "lev", { mark: "target" }], ["можно", "veteran", { mark: "possible" }],
  ["можно, свой", "lev", { mark: "possible" }], ["далеко", "veteran", { mark: "far" }],
  ["не пострадает", "lev", { mark: "spared" }], ["уже выбран", "cultist", { mark: "locked" }], ["ударит вслед", "wolf", { mark: "chaser" }],
  ["без сознания", "norin", { fate: "down" }], ["стабилен", "norin", { fate: "stable" }], ["погиб", "wolf", { fate: "dead" }],
  ["лежит", "cultist", { prone: true }], ["скрыт", "mira", { hidden: true, mine: true }],
  ["шанс", "veteran", { mark: "possible", odds: { percent: 65, mode: "normal" }, health: { kind: "share", share: .7 } }],
  ["преимущество", "veteran", { mark: "target", odds: { percent: 88, mode: "advantage" }, health: { kind: "share", share: .7 } }],
  ["помеха", "wolf", { mark: "possible", odds: { percent: 42, mode: "disadvantage" }, health: { kind: "share", share: .3 } }],
  ["укрытие +2", "cultist", { cover: 2 }], ["укрытие +5", "cultist", { cover: 5 }],
  ["цель ходит", "wolf", { mark: "target", active: true }], ["цель выбрана", "wolf", { mark: "target", selected: true }],
  ["лежит, цель", "veteran", { mark: "target", prone: true, health: { kind: "share", share: .5 }, tag: "2" }],
];

const board = { cols: 16, rows: 9 };
const area = (kind: Area["kind"], x: number, y: number, size: number, angle = 0): Area => ({ kind, origin: { x, y }, size, width: 5, angle });
const shapeOf = (a: Area): AreaShape => a.kind === "sphere" ? { circle: a.origin, radius: a.size / 5 } : { polygon: areaPolygon(a) };
const Shape = ({ value, type, label, draft }: { value: Area; type?: string; label: string; draft?: boolean }) =>
  <AreaMark shape={shapeOf(value)} cells={areaCells(value, board)} type={type} label={label} draft={draft}/>;

const fire = area("sphere", 9, 4, 20);
const shapes: [Area, string, string][] = [
  [area("cone", 1, 2.5, 15), "cold", "Конус холода"], [area("line", 5, 1.5, 50), "lightning", "Молния"],
  [area("cube", 7, 5.5, 15), "thunder", "Волна грома"], [area("sphere", 13, 5, 15), "fire", "Огненный шар"],
];

/** Путь по серединам фигуры. */
const path = (...points: [number, number][]) => points.map(([x, y]) => ({ x: x + .5, y: y + .5 }));
const cells = (x: number, y: number, width: number, height: number) => Array.from({ length: width * height }, (_, i) => ({ x: x + i % width, y: y + Math.floor(i / width) }));

let throws = 0;
/** Три героя и враги с бросками. «Бросить» даёт новые события, «Перерисовать» создаёт те же фигуры заново. */
function Rolls() {
  const [turn, roll] = useState(() => ++throws), [copy, redraw] = useState(0);
  const id = (name: string) => "rolls-" + turn + "-" + name;
  const stamps: [NonNullable<Extract<FieldFx, { kind: "stamp" }>["outcome"]>, boolean][] = [["hit", true], ["crit", true], ["miss", false], ["ok", true], ["fail", false]];
  return <Board cols={13} rows={6} corner={<>
    <Button data-open="roll" onClick={() => roll(++throws)}>Бросить</Button>
    <Button data-open="again" onClick={() => redraw(copy + 1)}>Перерисовать</Button>
  </>}>
    <Token key={"a" + copy} token={who("mira", 2.4, 2, { fx: [{ id: id("own"), kind: "save", ok: true, face: 14, total: 19, need: 15 }] })}/>
    <Token key={"b" + copy} token={who("lev", 5.1, 2, { fx: [{ id: id("low"), kind: "save", ok: false, face: 7, total: 9, need: 12 }] })}/>
    <Token key={"c" + copy} token={who("norin", 7.4, 2, { fx: [{ id: id("sum"), kind: "save", ok: true, face: 11, total: 13 }] })}/>
    <Token key={"d" + copy} token={who("veteran", 9, 2, { health: { kind: "words", text: "Ранен" }, fx: [{ id: id("foe"), kind: "save", ok: false }] })}/>
    <Token key={"e" + copy} token={who("cultist", 11, 2, { fx: [{ id: id("foe-ok"), kind: "save", ok: true }] })}/>
    {stamps.map(([outcome, good], i) => <Token key={outcome + copy} token={{ ...who("wolf", .7 + i * 2.6, 4.6, { fx: [{ id: id(outcome), kind: "stamp", outcome, good }] }), id: outcome }}/>)}
    <Token key={"t" + copy} token={{ ...who("wolf", .4, 2.4, { fx: [{ id: id("text"), kind: "stamp", text: "Щит", good: true }] }), id: "text" }}/>
    <Note at={{ x: 3.5, y: 3.1 }}>14 + 5 против 15</Note><Note at={{ x: 5.5, y: 3.1 }}>7 + 2 против 12</Note>
    <Note at={{ x: 7.5, y: 3.1 }}>без сложности</Note><Note at={{ x: 9.5, y: 3.1 }}>враг, скрыто</Note><Note at={{ x: 11.5, y: 3.1 }}>враг, скрыто</Note>
  </Board>;
}

const faces = [6, 3, 5, 1, 4, 2, 6, 5].map(v => ({ d: 6, v, type: "fire" }));
const three: Person[] = ["veteran", "cultist", "wolf"], heroes: Person[] = ["mira", "lev", "norin"];
const events = (i: number): FieldFx[] => [
  [{ kind: "save" as const, ok: i % 3 === 0 }], [{ kind: "number" as const, amount: i + 3, tone: "damage" as const, type: "fire" }],
  [{ kind: "stamp" as const, outcome: "miss" as const, good: false }], [{ kind: "dice" as const, faces: faces.slice(0, 3) }],
  [{ kind: "icon" as const, art: "spell:bless" }], [{ kind: "number" as const, amount: 9, tone: "heal" as const }],
][i % 6].map(fx => ({ ...fx, id: "crowd-" + i }));
function Crowd() {
  const [step, move] = useState(0), [picked, pick] = useState<readonly number[]>([]), [held, hold] = useState<number>();
  return <Board corner={<Button data-open="move" onClick={() => move(step + 1)}>Сдвинуть</Button>}>
    <CellMarks cells={cells(0, 0, 16, 9)} look="move"/>
    {Array.from({ length: 30 }, (_, i) => {
      const person = i % 5 ? three[i % 3] : heroes[i / 5 % 3];
      return <Token key={i} onHold={() => hold(i)} onTap={({ shift }) => pick(shift ? [...picked, i] : [i])} token={{ ...who(person, 1 + i % 10 * 1.5 + step % 2 * .5, 1.5 + Math.floor(i / 10) * 2.5, {
        health: { kind: "share", share: (i % 7 + 1) / 7 }, statuses: hurt.slice(0, i % 5), tag: i % 5 ? String(i) : undefined,
        mark: i % 4 === 1 ? "target" : undefined, active: i === 0, selected: picked.includes(i), prone: i === held, fx: events(i),
      }), id: "crowd-" + i }}/>;
    })}
  </Board>;
}

function Things() {
  const [left, remove] = useState(true);
  const weapon = (id: string, x: number, y: number) => ({ id, name: "Божественное оружие", art: "spell:spiritual-weapon", color: people.norin.color, at: { x, y } });
  return <Board cols={19} rows={7}>
    <ReachRing at={{ x: 2.5, y: 2.5 }} radius={1.5}/>
    <Token token={who("norin", 2, 2, { mine: true })}/>
    <SpellThing thing={weapon("free", 4, 2)}/><Note at={{ x: 4.5, y: 3.1 }}>свободно</Note>
    <Token token={who("veteran", 6, 2)}/><SpellThing thing={{ ...weapon("shared", 6, 2), shared: true }}/><Note at={{ x: 6.5, y: 3.1 }}>в занятой клетке</Note>
    <SpellThing thing={{ ...weapon("ghost", 8, 2), ghost: true }}/><Note at={{ x: 8.5, y: 3.1 }}>куда встанет</Note>
    {left && <SpellThing thing={weapon("own", 4, 4)} onRemove={() => remove(false)}/>}<Note at={{ x: 4.5, y: 5.1 }}>с крестиком</Note>
    <Token token={who("wolf", 6, 4)}/><SpellThing thing={{ ...weapon("both", 6, 4), shared: true }} onRemove={() => {}} removeLabel="Убрать оружие"/>
    <SpellPatch patch={{ id: "web", name: "Паутина", art: "spell:web", cells: cells(9, 1, 4, 4).filter(c => c.x !== 9 || c.y !== 1) }}/>
    <Token token={who("cultist", 11, 3, { statuses: [mark("restrained", "Опутан")] })}/>
    <SpellThing thing={{ id: "guard", name: "Страж веры", art: "spell:guardian-of-faith", color: people.norin.color, at: { x: 14, y: 1 }, width: 2 }}/><Note at={{ x: 15, y: 3.1 }}>2 клетки</Note>
    <SpellThing thing={{ ...weapon("secret", 17, 1), secret: "Скрыто от игроков" }}/>
    <SpellPatch patch={{ id: "smoke", name: "Дым", art: "spell:fog-cloud", cells: cells(8, 5, 4, 2), heavy: true }}/>
    <SpellPatch patch={{ id: "lava", name: "Лава", art: "damage:fire", color: damageColor("fire"), cells: cells(12, 4, 3, 3), secret: "Скрыто от игроков" }}/>
    <SpellPatch patch={{ id: "chosen", name: "Ток", art: "damage:lightning", color: damageColor("lightning"), cells: cells(15, 4, 3, 2), picked: true }}/>
  </Board>;
}

export const examples: PlayExample[] = [
  { id: "stand", title: "Состояния фигуры", about: "Каждое состояние видно формой или знаком, не только цветом.", view: () => <Board cols={16} rows={7.2}>
    {states.map(([name, person, more], i) => {
      const x = i % 8 * 2 + .5, y = Math.floor(i / 8) * 2.4 + .4;
      return <div key={name}><Token token={{ ...who(person, x, y, more), id: "stand-" + i }}/><Note at={{ x: x + .5, y: y + (more.odds ? 1.6 : 1.3) }}>{name}</Note></div>;
    })}
  </Board> },
  { id: "sides", title: "Стороны и размеры", about: "Свои щит, враг ромб, нейтральный круг. Поворачиваются только портрет и указатель.", view: () => <Board cols={16} rows={7.4}>
    <Token token={who("mira", .5, .5, { facing: 0 })}/><Note at={{ x: 1, y: 1.65 }}>свои</Note>
    <Token token={who("veteran", 2.5, .5, { facing: 90, tag: "3" })}/><Note at={{ x: 3, y: 1.65 }}>враг, 90°</Note>
    <Token token={who("wolf", 4.5, .5, { side: "neutral", facing: 215, tag: "12" })}/><Note at={{ x: 5, y: 1.65 }}>нейтральный, 215°</Note>
    <Token token={{ id: "letter", name: "Архимаг", color: "#9bccff", side: "enemy", at: { x: 6.5, y: .5 }, facing: 45 }}/><Note at={{ x: 7, y: 1.65 }}>без портрета</Note>
    <Token token={{ id: "long", name: "Хранитель подземных библиотек Серебряной крепости", color: "#d9b3ff", side: "neutral", at: { x: .5, y: 3 }, tag: "10" }}/>
    <Note at={{ x: 1, y: 4.15 }}>длинное имя</Note>
    {([[2.5, 3], [3, 3], [2.5, 3.5], [3, 3.5]] as const).map(([x, y], i) => <Token key={i} token={{ ...who("wolf", x, y, { span: .5, facing: i * 90, tag: String(i + 1), health: { kind: "share", share: 1 - i / 4 } }), id: "tiny-" + i }}/>)}
    <Note at={{ x: 3, y: 4.25 }}>крошечные</Note>
    <Token token={{ ...who("wolf", 4.5, 3, { span: 2, facing: 0, tag: "4", health: { kind: "share", share: .4 }, prone: true, statuses: hurt.slice(0, 2) }), id: "large" }}/><Note at={{ x: 5.5, y: 5.4 }}>2 клетки</Note>
    <Token token={{ ...who("veteran", 8, 3.2, { span: 3, facing: 180, health: { kind: "share", share: .8 }, mark: "target" }), id: "huge" }}/><Note at={{ x: 9.5, y: 6.65 }}>3 клетки</Note>
    <Token token={{ ...who("cultist", 11.7, 1.6, { span: 4, facing: 300, health: { kind: "share", share: .6 }, statuses: hurt }), id: "giant" }}/><Note at={{ x: 13.7, y: 6.05 }}>4 клетки</Note>
  </Board> },
  { id: "hits", title: "Хиты, номер, состояния", about: "Точные хиты и доля полосой, слова только в имени для чтения с экрана.", view: () => <Board cols={13} rows={6}>
    {([["21 из 24", who("mira", 1, 1, { health: { kind: "exact", current: 21, max: 24 } })],
      ["9 из 31", who("lev", 3, 1, { health: { kind: "exact", current: 9, max: 31 } })],
      ["20 и 5 временных", who("norin", 5, 1, { health: { kind: "exact", current: 20, max: 27, temp: 5 } })],
      ["полные и 10 временных", { ...who("norin", 7, 1, { health: { kind: "exact", current: 27, max: 27, temp: 10 } }), id: "full" }],
      ["около 60 %", who("veteran", 9, 1, { health: { kind: "share", share: .6 }, tag: "2" })],
      ["около 20 %", who("wolf", 11, 1, { health: { kind: "share", share: .2 }, tag: "14" })],
      ["словами", who("cultist", 1, 3.5, { health: { kind: "words", text: "Едва стоит" } })],
      ["0 хитов", { ...who("lev", 3, 3.5, { health: { kind: "exact", current: 0, max: 31 }, fate: "down" }), id: "zero" }],
      ["1 состояние", { ...who("mira", 5, 3.5, { statuses: hurt.slice(0, 1) }), id: "one" }],
      ["3 состояния", { ...who("mira", 7, 3.5, { statuses: hurt.slice(0, 3) }), id: "three" }],
      ["8 состояний", { ...who("veteran", 9, 3.5, { statuses: hurt, tag: "7", health: { kind: "share", share: .5 }, cover: 2 }), id: "eight" }],
      ["всё сразу", { ...who("wolf", 11, 3.5, { statuses: hurt, tag: "11", prone: true, cover: 5, mark: "target", health: { kind: "share", share: .3 }, odds: { percent: 35, mode: "disadvantage" } }), id: "all" }],
    ] as [string, TokenView][]).map(([text, token]) => <div key={token.id}><Token token={token}/>
      <Note at={{ x: token.at.x + .5, y: token.at.y + (token.odds ? 1.6 : 1.28) }}>{text}</Note></div>)}
  </Board> },
  { id: "aim", title: "Прицел «Огненного шара»", about: "Радиус 4 клетки. Враги под ударом, Лев защищён.", view: () => <Board>
    <Shape value={fire} type="fire" label="Огненный шар, радиус 20 футов"/>
    <Token token={who("mira", 1, 5, { mine: true, active: true })}/><Token token={who("lev", 7, 4, { mark: "spared" })}/><Token token={who("norin", 2, 7)}/>
    <Token token={who("veteran", 9, 2, { mark: "target", tag: "1" })}/><Token token={{ ...who("veteran", 10, 5, { mark: "target", tag: "2" }), id: "veteran-2" }}/>
    <Token token={who("cultist", 7, 2, { mark: "target" })}/><Token token={who("wolf", 14, 6)}/>
  </Board> },
  { id: "shapes", title: "Формы областей", about: "Конус, линия, куб и круг четырёх типов урона, внизу область до подтверждения.", view: () => <Board>
    {shapes.map(([value, type, label]) => <Shape key={label} value={value} type={type} label={label}/>)}
    <Shape value={area("sphere", 3, 7, 10)} type="necrotic" label="Ещё не выбрано" draft/>
    <CellMarks cells={cells(5, 8, 1, 1)} look="move"/><CellMarks cells={cells(6, 8, 1, 1)} look="risk"/><CellMarks cells={cells(7, 8, 1, 1)} look="jump"/>
    <CellMarks cells={cells(8, 8, 1, 1)} look="entry"/><CellMarks cells={cells(9, 8, 1, 1)} look="cover"/><CellMarks cells={cells(10, 8, 1, 1)} look="call"/>
    <CellMarks cells={cells(11, 8, 1, 1)} look="hazard"/>
  </Board> },
  { id: "route", title: "Маршрут", about: "Безопасный путь сплошной, под удар пунктиром с линиями от врагов, через лаву со значками.", view: () => <Board>
    <CellMarks cells={cells(0, 0, 6, 3)} look="move"/><CellMarks cells={cells(4, 3, 7, 3)} look="risk"/><CellMarks cells={cells(5, 7, 3, 1)} look="hazard"/>
    <RouteLayer route={{ path: path([1, 1], [2, 1], [3, 2], [5, 2]), tone: "safe" }}/>
    <RouteLayer route={{ path: path([3, 4], [5, 4], [7, 4], [9, 5], [11, 5]), tone: "danger", hits: [{ from: { x: 5.5, y: 3.5 }, at: { x: 6.5, y: 4.5 } }, { from: { x: 9.5, y: 3.5 }, at: { x: 9.5, y: 5.5 } }] }}/>
    <RouteLayer route={{ path: path([2, 7], [9, 7]), tone: "danger", hazards: path([5, 7], [6, 7], [7, 7]).map(at => ({ at, art: "spell:wall-of-fire" })) }}/>
    <Token token={who("mira", 1, 1, { mine: true, active: true })}/><Token token={who("lev", 3, 4)}/><Token token={who("norin", 2, 7)}/>
    <Token token={who("veteran", 5, 3, { mark: "chaser" })}/><Token token={who("cultist", 9, 3, { mark: "chaser" })}/><Token token={who("wolf", 13, 2)}/>
  </Board> },
  { id: "rolls", title: "Броски над фигурами", about: "Свой бросок виден целиком, у врага только исход. Перерисовка не бросает снова.", view: Rolls },
  { id: "damage", title: "Урон и лечение", about: "Четыре типа урона на одной фигуре, лечение, временные хиты, кости 8к6.", view: () => <Board cols={13} rows={6}>
    <Token token={who("veteran", 2, 3, { fx: ([["fire", 9], ["cold", 14], ["radiant", 7], ["necrotic", 0]] as const).map(([type, amount], i) =>
      ({ id: "damage-" + type, kind: "number", tone: "damage", type, amount, delay: i * 150 })) })}/><Note at={{ x: 2.5, y: 4.2 }}>четыре типа, один 0</Note>
    <Token token={who("lev", 5, 3, { fx: [{ id: "damage-heal", kind: "number", tone: "heal", amount: 9 }] })}/><Note at={{ x: 5.5, y: 4.2 }}>лечение</Note>
    <Token token={who("norin", 6.4, 3, { fx: [{ id: "damage-temp", kind: "number", tone: "temp", amount: 5 }] })}/><Note at={{ x: 6.9, y: 4.2 }}>временные</Note>
    <Token token={who("cultist", 9.2, 3, { fx: [{ id: "damage-dice", kind: "dice", faces }] })}/><Note at={{ x: 9.7, y: 4.2 }}>8к6, потом число</Note>
    <Token token={who("mira", 11.9, 3, { fx: [{ id: "damage-icon", kind: "icon", art: "spell:bless" }] })}/><Note at={{ x: 12.4, y: 4.2 }}>рисунок</Note>
  </Board> },
  { id: "things", title: "Предметы заклинаний", about: "Оружие свободно, в занятой клетке, призраком и с крестиком, рядом паутина.", view: Things },
  { id: "crowd", title: "Тридцать фигур", about: "Поле 16 × 9, у каждой фигуры событие, «Сдвинуть» двигает всех. Касание выбирает, удержание кладёт на землю.", view: Crowd },
];
