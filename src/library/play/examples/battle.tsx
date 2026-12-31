import type { Pull } from "@garizs/dnd-ui/ActionButton";
import { OfferPlate } from "@garizs/dnd-ui/Arc";
import { AreaMark, Field } from "@garizs/dnd-ui/Field";
import type { EffectPart } from "@garizs/dnd-ui/model";
import type { ActionPage, ActionTile, Hand, Spot, TokenView } from "@garizs/dnd-ui/play";
import { PlayBattle, type PlayBattleProps, type PlayMode } from "@garizs/dnd-ui/PlayBattle";
import type { SeatView } from "@garizs/dnd-ui/table/InitiativeTrack";
import { Token } from "@garizs/dnd-ui/Token";
import { useState, useSyncExternalStore } from "react";
import { people, Stage, type PlayExample } from "../stage";

export const group = { order: 5, title: "Экран боя целиком" };

const onResize = (changed: () => void) => {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
};
type Person = keyof typeof people;
const places: readonly [Person, Spot][] = [["mira", { x: 5, y: 6 }], ["lev", { x: 7, y: 5 }], ["norin", { x: 6, y: 3 }], ["veteran", { x: 9, y: 4 }], ["cultist", { x: 10, y: 3 }], ["wolf", { x: 9, y: 2 }]];
/** Карта закрывает весь экран, как у стола. */
function Board({ now, aimed }: { now: Person; aimed: boolean }) {
  const screen = useSyncExternalStore(onResize, () => innerWidth + "x" + innerHeight), [width, height] = screen.split("x").map(Number);
  const figure = (id: Person, at: Spot): TokenView => ({ id, ...people[id], at, active: id === now, mine: id === "mira", mark: aimed && people[id].side === "enemy" ? "target" : undefined });
  return <Field cols={16} rows={9} style={{ transform: `scale(${Math.max(width / 16, height / 9) / 52.75})`, transformOrigin: "0 0" }}>
    {aimed && <AreaMark shape={{ circle: { x: 9.5, y: 3 }, radius: 2 }} cells={[]} type="fire" label="Огненный шар"/>}
    {places.map(([id, at]) => <Token key={id} token={figure(id, at)}/>)}
  </Field>;
}

const seats = (now: Person): SeatView[] => (["norin", "wolf", "mira", "veteran", "lev", "cultist"] as const).map(id => ({
  id, ...people[id], now: id === now, health: people[id].side === "party" ? { kind: "exact", current: 21, max: 24 } : undefined,
  marks: id === "lev" ? [{ art: "condition:poisoned", name: "Отравлен" }] : undefined,
}));

const tile = (key: string, name: string, cost: ActionTile["cost"] = "action", more: Partial<ActionTile> = {}): ActionTile => ({ key, name, art: "spell:" + key, cost, ...more });
const circle = (level: number, left: number, max: number): ActionPage => ({ key: "circle-" + level, name: "Заклинания, круг " + level, level, pool: { left, max, look: "slot" } });
const pages: readonly ActionPage[] = [{ key: "attack", name: "Атака", symbol: "system:swords" }, { key: "common", name: "Общие действия", symbol: "system:walk" },
  circle(1, 3, 4), circle(2, 2, 3), circle(3, 1, 2), { key: "bag", name: "Вещи", symbol: "system:backpack" }];
const tiles: Readonly<Record<string, readonly ActionTile[]>> = {
  attack: [tile("dagger", "Кинжал", "action", { art: "item:dagger" }), tile("ray-of-frost", "Луч холода")],
  common: [tile("dash", "Рывок", "action", { art: "feature:base:dash" }), tile("dodge", "Уклонение", "action", { art: "feature:base:dodge" })],
  "circle-1": [tile("magic-missile", "Волшебная стрела"), tile("burning-hands", "Огненные ладони"), tile("sleep", "Усыпление"), tile("shield", "Щит", "reaction", { reason: "Только в ответ на удар" })],
  "circle-2": [tile("web", "Паутина"), tile("misty-step", "Туманный шаг", "bonus")],
  "circle-3": [tile("fireball", "Огненный шар"), tile("fly", "Полёт")],
  bag: [tile("potion", "Зелье лечения", "action", { art: "item:potion-of-healing", mark: "3" })],
};
const main = tile("fire-bolt", "Огненный снаряд");
const reactions = [tile("shield", "Щит", "reaction"), tile("counterspell", "Контрзаклинание", "reaction", { reason: "Нет ячейки" })];
const fire: readonly EffectPart[] = [{ formula: "8к6", type: "fire" }];

type Start = "turn" | "aim" | "ask" | "watch" | "wait";
export type Model = { start: Start; hand?: Hand; ready?: boolean; more?: Partial<PlayBattleProps> };
/** Хозяин экрана держит всё состояние. Плитка открывает прицел, «да» и крестик возвращают свой ход. */
export function Battle({ start, hand, ready = false, more }: Model) {
  const [kind, go] = useState<Start>(start), [page, turn] = useState("circle-3"), [picked, pick] = useState<ActionTile>(tiles["circle-3"][0]);
  const [toast, show] = useState<string | null>(null), [shake, tremble] = useState<string | null>(null), [spent, spend] = useState({ action: ready, bonus: ready, reaction: false });
  const shown = kind === "watch" ? reactions : tiles[page], find = (key: string) => key === main.key ? main : shown.find(one => one.key === key)!;
  const say = (text: string, next = kind) => { show(text); go(next); };
  const refused = ({ key, name, reason }: ActionTile) => { tremble(reason ? key : null); if (reason) show(name + ". " + reason); return !!reason; };
  function tap(key: string) {
    const one = find(key);
    if (refused(one)) return;
    if (kind === "watch") { spend({ ...spent, reaction: true }); return show(one.name); }
    pick(one);
    show(null);
    go("aim");
  }
  const pull = (key: string): Pull => ({ start: () => !refused(find(key)), move() {}, end: () => tap(key), cancel() {} });
  const modes: Record<Start, PlayMode> = {
    turn: { kind: "turn", ready: spent.action && spent.bonus },
    aim: { kind: "aim", aim: { title: picked.name, price: { kind: "action", text: "" }, effects: fire, facts: [{ kind: "save", ability: "ЛОВ", dc: 15 }], breaks: { art: "spell:web", title: "Паутина" } },
      yes: { art: picked.art, label: "Применить. " + picked.name, onTap() { spend({ ...spent, action: true }); say(picked.name, "turn"); } }, onCancel: () => go("turn") },
    ask: { kind: "ask", ask: { question: { kind: "hit", total: 16, ac: 13 }, decline: { label: "Принять удар" },
      answers: [{ key: "shield", label: "Щит", art: "spell:shield", reaction: true, ac: 18, price: { kind: "all", prices: [{ kind: "reaction", text: "" }, { kind: "slot", level: 1 }] } }],
      onAnswer(key) { if (key) spend({ ...spent, reaction: true }); say(key ? "Щит" : "Удар принят", "watch"); } } },
    watch: { kind: "watch", reactions },
    wait: { kind: "wait" },
  };
  const now: Person = kind === "turn" || kind === "aim" ? "mira" : "veteran";
  return <Stage>
    <PlayBattle field={<Board now={now} aimed={kind === "aim"}/>} mode={modes[kind]} hand={hand} toast={toast} shake={shake} spent={spent}
      hero={{ ...people.mira, health: { kind: "exact", current: 21, max: 24, temp: 5 }, ac: 13, concentration: { art: "spell:web", title: "Концентрация. Паутина" }, onClick: () => show(people.mira.name) }}
      queue={{ phase: "fight", round: 2, seats: seats(now), onPick: id => show(people[id as Person].name) }}
      pages={pages} page={page} onPage={turn} tiles={tiles[page]} main={main} onTile={tap} onHold={key => show("Карточка. " + find(key).name)} pull={pull}
      move={{ left: 15, max: 30 }} onEndTurn={() => { spend({ action: false, bonus: false, reaction: false }); say("Ход окончен", "watch"); }} {...more}/>
  </Stage>;
}

const ways: ActionTile[] = [["smite", "Божественная кара", "feature:divine-smite"], ["trip", "Сбить с ног", "feature:maneuver-trip-attack"], ["scare", "Испугать", "feature:maneuver-menacing-attack"]]
  .map(([key, name, art]) => ({ key, name, art, cost: "free" }));
function AfterHit() {
  const [open, set] = useState(true);
  return <Battle start="turn" more={{ offer: open && <OfferPlate options={ways} onOption={() => set(false)} onClose={() => set(false)}/> }}/>;
}

const example = (id: string, title: string, about: string, data: Model): PlayExample => ({ id, title, about, view: () => <Battle {...data}/> });
export const examples: PlayExample[] = [
  example("turn", "Свой ход", "Плитка открывает прицел, «Щит» недоступен и называет причину.", { start: "turn" }),
  example("ready", "Всё потрачено", "«Конец хода» светится, стол прислал отказ, последний бросок под очередью.", { start: "turn", ready: true, more: { notice: "Стол не принял ход",
    roll: { roll: { label: "Огненный шар", dice: "8к6", total: 31, damageType: "fire", parts: [{ label: "8к6", value: 31 }], faces: [4, 6, 1, 3, 5, 2, 6, 4].map(v => ({ d: 6, v })) }, animate: false, landed: true, land() {} } } }),
  { id: "offer", title: "После попадания", about: "Приём берут, убирают крестиком или просто играют дальше: дуга и «Конец хода» работают.", view: AfterHit },
  example("aim", "Прицел", "Страниц, движения и «Конца хода» нет, в углу «да» и крестик.", { start: "aim" }),
  example("ask", "Вопрос", "«Щит» против удара 16. После ответа открывается чужой ход.", { start: "ask" }),
  example("watch", "Чужой ход", "Две реакции. После траты большой знак гаснет.", { start: "watch" }),
  example("wait", "Ожидание", "Стол ждёт остальных.", { start: "wait" }),
  example("offline", "Нет связи", "Всё, что решает стол, приглушено. Страницы листаются, удержание открывает карточку.", { start: "turn", more: { notice: "Нет связи. Подключаемся снова, пока можно только смотреть.", busy: true, offline() {} } }),
  example("offline-aim", "Прицел без связи", "Выбор остался, крестик работает, «да» ждёт связи.", { start: "aim", more: { notice: "Нет связи. Подключаемся снова, пока можно только смотреть.", busy: true, offline() {}, shakeNotice: true } }),
  example("left", "Левша", "Дуга слева, страницы справа, портрет на месте.", { start: "turn", hand: "left" }),
  example("left-aim", "Левша, прицел", "Плашка справа от угла, очередь не сдвинулась.", { start: "aim", hand: "left" }),
];
