import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@garizs/dnd-ui/Button";
import { InitiativeTrack, type InitiativeTrackProps, type SeatView } from "@garizs/dnd-ui/table/InitiativeTrack";
import { LogEntry, LogFeed, type LogTarget, type LogView } from "@garizs/dnd-ui/table/LogFeed";
import type { FaceView, MarkView } from "@garizs/dnd-ui/table/model";
import type { Case } from "../cases";

const page: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 22, padding: 16, justifyItems: "center" };
const nothing = () => {};
const exact = (current: number, max: number, temp?: number) => ({ kind: "exact", current, max, temp }) as const;
const mark = (art: string, name: string, detail?: string): MarkView => ({ art, name, detail });
const long = "Высокородный хранитель северных врат Эльдрамир Златокудрый II";

const norn: SeatView = { id: "norn", name: "Норн", color: "#e0a55a", art: "badge:monk", side: "party", health: exact(31, 38), ac: 16, initiative: 21 };
const mira: SeatView = { id: "mira", name: "Мира", color: "#7fb4ff", art: "badge:wizard", side: "party", health: exact(9, 24, 5), ac: 12, initiative: 17, concentration: mark("spell:hold-person", "Удержание") };
const leva: SeatView = { id: "leva", name: "Лева", color: "#8fc46a", art: "badge:cleric", side: "party", health: exact(0, 27), ac: 18, initiative: 4, fate: "down" };
const wolf = (n: number, more: Partial<SeatView> = {}): SeatView => ({ id: "wolf" + n, name: "Лютый волк", tag: String(n), color: "#d08a5a", art: "beast:dire-wolf", side: "enemy", health: exact(37 - n, 37), ac: 14, initiative: 15 - n, ...more });
const flame: SeatView = { id: "flame", name: "Огненный дух", color: "#ff8a5a", art: "beast:fire-elemental", side: "enemy", health: exact(102, 102), ac: 13, initiative: null };
const seven = [norn, mira, wolf(1, { now: true, reaction: "spent" }), wolf(2, { marks: [mark("condition:poisoned", "Отравлен", "зелье Миры, 3 раунда")] }), wolf(3, { fate: "dead", health: exact(0, 37) }), flame, leva];
const crowd = Array.from({ length: 30 }, (_, i): SeatView => i % 6 ? wolf(i + 1, { now: i === 29, health: exact(37 - i, 37) }) : { ...[norn, mira, leva, flame, norn][i / 6], id: "hero" + i });
/** Without what the players do not know. */
const seenBy = (seats: readonly SeatView[]) => seats.map(({ health, ac, ...seat }) => seat.side === "party" ? { ...seat, health } : seat);

const checkNumber = (_: string, value: number) => value < -10 || value > 40 ? "Число от −10 до 40" : null;
/** The queue of the game master, alive: it is rearranged, chosen and edited. */
function Track({ seats: given, ...props }: Partial<InitiativeTrackProps> & { seats: readonly SeatView[] }) {
  const [seats, setSeats] = useState(given), [picked, pick] = useState<readonly string[]>([]), [said, say] = useState("ничего");
  return <div style={page}>
    <InitiativeTrack view="gm" phase="fight" round={3} data-testid="track" seats={seats.map(seat => picked.includes(seat.id) ? { ...seat, picked: true } : seat)}
      onPick={(id, add) => { pick(list => add ? list.includes(id) ? list.filter(x => x !== id) : [...list, id] : list.length === 1 && list[0] === id ? [] : [id]); say("выбор " + id); }}
      onOpen={id => say("карточка " + id)}
      onMove={(id, before) => {
        say(id + " перед " + (before ?? "концом"));
        setSeats(list => {
          const rest = list.filter(seat => seat.id !== id), at = before === null ? rest.length : rest.findIndex(seat => seat.id === before);
          return [...rest.slice(0, at), list.find(seat => seat.id === id)!, ...rest.slice(at)];
        });
      }}
      onInitiative={(id, initiative) => { setSeats(list => list.map(seat => seat.id === id ? { ...seat, initiative } : seat)); say("число " + initiative); }}
      checkInitiative={checkNumber} {...props}/>
    <output data-part="said" style={{ marginTop: 28 }}>Последнее: {said}</output>
    <Button data-part="next" onClick={() => setSeats(list => { const at = list.findIndex(seat => seat.now); return list.map((seat, i) => ({ ...seat, now: i === (at + 1) % list.length })); })}>Ход дальше</Button>
  </div>;
}
const Phone = (props: Partial<InitiativeTrackProps> & { seats: readonly SeatView[] }) => <InitiativeTrack view="phone" phase="fight" round={3} onPick={nothing} onOpen={nothing} style={{ marginInline: "auto" }} {...props}/>;
const Tv = (props: Partial<InitiativeTrackProps> & { seats: readonly SeatView[] }) => <div style={{ padding: "calc(30px * var(--tb-tv,1)) calc(46px * var(--tb-tv,1))" }}>
  <InitiativeTrack view="tv" phase="fight" round={3} {...props}/></div>;
const master: SeatView = { id: "secret", name: "", color: "", kind: "master", now: true };
const quiet = (seats: readonly SeatView[]) => seats.map(seat => ({ ...seat, now: false }));

const everything = wolf(4, {
  reaction: "spent", surprised: true, hidden: true, waiting: "Ждём спасбросок Мудрости", concentration: mark("spell:hold-person", "Удержание"), health: exact(12, 37, 8),
  marks: [mark("condition:poisoned", "Отравлен", "зелье Миры, 3 раунда"), mark("condition:prone", "Сбит с ног"), mark("damage:fire", "Горит"), mark("condition:poisoned", "Ослаблен"), mark("condition:prone", "Замедлен")],
});

const faceOf = ({ id, name, color, art, tag, side }: SeatView): FaceView => ({ id, name, color, art, tag, side });
const beast = faceOf(wolf(1)), other = faceOf(wolf(2)), hero = faceOf(norn), mage = faceOf(mira), priest = faceOf(leva);
const d20 = (v: number, dropped?: boolean) => ({ d: 20, v, dropped });
const strike = (id: string, target: Partial<LogTarget>, more: Partial<LogView> = {}): LogView =>
  ({ id, kind: "fight", round: 3, title: "Кинжал", art: "item:dagger", who: hero, targets: [{ unit: beast, ...target }], ...more });
const fire = [6, 3, 5, 1, 4, 6, 2, 5].map(v => ({ d: 6, v, type: "fire" }));

const entries: readonly LogView[] = [
  strike("hit", { d20: [d20(18), d20(7, true)], total: 23, need: 15, mark: "hit", parts: [{ amount: 9, type: "piercing" }] }, { round: 1, dice: [{ d: 4, v: 4, type: "piercing" }] }),
  strike("miss", { d20: [d20(4)], total: 9, need: 14, mark: "miss" }, { round: 1 }),
  strike("crit", { d20: [d20(20)], total: 25, need: 14, mark: "crit", parts: [{ amount: 13, type: "piercing" }, { amount: 6, type: "fire" }], status: mark("condition:poisoned", "Отравлен") }, { round: 1, dice: [{ d: 4, v: 3, type: "piercing" }, { d: 4, v: 4, type: "piercing" }, { d: 6, v: 6, type: "fire" }] }),
  strike("chase", { unit: mage, d20: [d20(15)], total: 20, need: 12, mark: "miss", blocked: mark("badge:fighter", "Щит чародея") }, { round: 2, who: beast, title: "Укус", art: "beastact:bite", chase: true }),
  { id: "area", kind: "fight", round: 2, title: "Огненный шар", art: "spell:fireball", who: mage, dice: fire, targets: [
    { unit: beast, d20: [d20(3)], total: 5, need: 14, mark: "fail", parts: [{ amount: 32, type: "fire" }] },
    { unit: other, d20: [d20(17)], total: 19, need: 14, mark: "ok", parts: [{ amount: 16, type: "fire" }] },
    { unit: priest, d20: [d20(11)], total: 12, need: 14, mark: "fail", blocked: mark("badge:cleric", "Покров"), parts: [{ amount: 0, type: "fire" }] }] },
  strike("heal", { unit: hero, heal: true, parts: [{ amount: 7 }] }, { round: 2, who: priest, title: "Лечение ран", art: "badge:cleric" }),
  strike("temp", { unit: hero, temp: true, parts: [{ amount: 5 }] }, { round: 2, who: priest, title: "Поддержка", art: "badge:cleric", by: "ГМ" }),
  strike("absorbed", { unit: hero, d20: [d20(12)], total: 17, need: 16, mark: "hit", parts: [{ amount: 11, type: "slashing" }], absorbed: 5, status: mark("condition:prone", "Сбит с ног") }, { round: 3, who: beast, title: "Когти", art: "beastact:claws", answers: ["Норн: отказался от реакции"] }),
  strike("secret", { unit: mage, d20: [d20(9)], total: 14, need: 12, mark: "hit" }, { who: beast, title: "Укус", art: "beastact:bite", secret: true, waiting: true }),
  strike("pending", { pending: "действует ли сопротивление" }, { title: "Удержание", art: "spell:hold-person", who: mage, pending: "видит ли маг цель" }),
  strike("undone", { d20: [d20(16)], total: 21, need: 14, mark: "hit", parts: [{ amount: 8, type: "piercing" }] }, { undone: true, kept: ["зелье лечения", "ход уже передан"] }),
  strike("locked", { d20: [d20(16)], total: 21, need: 14, mark: "hit", parts: [{ amount: 8, type: "piercing" }] }, { locked: "Герой уже вышел" }),
  { id: "field", kind: "field", title: "Открыта дверь", note: "Западный коридор" },
  { id: "show", kind: "show", title: "На ТВ показан рисунок", by: "ГМ" },
  { id: "party", kind: "party", title: "Норн получил 150 опыта", sign: "star", by: "ГМ" },
  { id: "scene", kind: "scene", title: long, note: "Сцена «Старый мост» открыта, отряд стоит у входа", by: "ГМ" },
];
const twoHundred = Array.from({ length: 200 }, (_, i): LogView => ({ ...entries[i % entries.length], id: "n" + i, round: 1 + Math.floor(i / 16) }));

/** The journal, alive: entries come, older ones are loaded, any can be undone. */
function Feed({ start, height = 560, room = 0, folds }: { start: readonly LogView[]; height?: number; room?: number; folds?: boolean }) {
  const [open, setOpen] = useState(!folds);
  const [list, setList] = useState(start), [filter, setFilter] = useState<"all" | "fight">("all"), [older, setOlder] = useState(room), [said, say] = useState("ничего");
  const [loading, load] = useState(false);
  return <div style={{ display: "grid", gap: 8 }}>
    <div style={{ height }}><LogFeed data-testid="feed" entries={list} filter={filter} onFilter={setFilter} loading={loading} open={open} onOpen={folds ? setOpen : undefined}
      onUndo={id => { say("отмена " + id); setList(all => all.map(entry => entry.id === id ? { ...entry, undone: true } : entry)); }}
      onTarget={(entry, unit) => say(entry + " → " + unit)}
      onOlder={older ? () => {
        load(true);
        window.setTimeout(() => {
          setList(all => [...Array.from({ length: 10 }, (_, i): LogView => ({ ...entries[i], id: "old" + older + "-" + i, round: 0 })), ...all]);
          setOlder(older - 1); load(false);
        }, 150);
      } : undefined}/></div>
    <Button data-part="add" onClick={() => setList(all => [...all, { ...entries[all.length % 3], id: "new" + all.length, round: 14 }])}>Новая запись</Button>
    <output data-part="said">Последнее: {said}</output>
  </div>;
}
const Columns = ({ children }: { children: ReactNode }) => <div style={{ ...page, gridTemplateColumns: "232px 320px", justifyContent: "center", alignItems: "start" }}>{children}</div>;
const List = ({ part }: { part: readonly LogView[] }) => <div style={{ display: "grid", gap: 6, minWidth: 0, width: "100%" }}>
  {part.map(entry => <LogEntry key={entry.id} entry={entry} onUndo={nothing} onTarget={nothing}/>)}</div>;

export const cases: readonly Case[] = [
  { id: "seven", title: "Очередь: обычный бой", summary: "Ходит первый волк, у него потрачена реакция. Третий волк погиб, жрица без сознания. Перетащите место, нажмите дважды, подержите.", on: ["gm", "tablet"], render: () => <Track seats={seven}/> },
  { id: "crowd", title: "Очередь: 30 мест, ходит последний", summary: "Ходящий виден сразу, левый край затемнён. Колесо крутит ряд, страница стоит.", on: ["gm", "tablet"], render: () => <Track seats={crowd}/> },
  { id: "long-name", title: "Очередь: длинное имя", summary: "Имя целиком в подсказке, место не шире других.", render: () => <Track seats={[norn, { ...mira, name: long, now: true }, wolf(1, { health: { kind: "words", text: "Тяжело ранен" } })]}/> },
  { id: "place", title: "Очередь: до боя", summary: "Числа инициативы, у духа пусто. Нажмите число: 99 вернёт причину отказа.", on: ["gm", "tablet"], render: () => <Track seats={quiet(seven)} phase="place"/> },
  { id: "signs", title: "Очередь: все знаки сразу", summary: "Реакция, врасплох, концентрация, скрыт, ждём ответа, три состояния и «+2». Рядом ходящий и выбранный.", on: ["gm", "tablet"], render: () => <Track seats={[norn, { ...everything, now: true }, { ...everything, id: "e2" }, { ...mira, picked: true }, flame]}/> },
  { id: "lair", title: "Очередь: логово", summary: "Свой знак и число 20.", render: () => <Track seats={[norn, { id: "lair", name: "Логово дракона", color: "#c08ae6", kind: "lair", now: true }, mira, wolf(1)]}/> },
  { id: "empty", title: "Очередь: пусто", summary: "Одна строка.", render: () => <Track seats={[]} phase="place"/> },
  { id: "phone", title: "Очередь: телефон", summary: "У врагов нет ни хитов, ни КД. Значки состояний видны.", on: ["phone"], render: () => <Phone seats={seenBy(seven)}/> },
  { id: "phone-crowd", title: "Очередь: телефон, 30 мест", summary: "Ряд прокручивается, ходящий виден.", on: ["phone"], render: () => <Phone seats={seenBy(crowd)}/> },
  { id: "phone-master", title: "Очередь: телефон, ход мастера", summary: "Безымянный знак и слово «Ход мастера».", on: ["phone"], render: () => <Phone seats={[norn, master, ...seenBy(quiet([mira, wolf(1), leva]))]}/> },
  { id: "tv5", title: "Очередь: ТВ, 5 мест", summary: "Все места в своём порядке, ходящий крупнее.", on: ["tv"], render: () => <Tv seats={seenBy(seven.slice(0, 5))}/> },
  { id: "tv12", title: "Очередь: ТВ, 12 мест", summary: "Все двенадцать в одну строку.", on: ["tv"], render: () => <Tv seats={seenBy(crowd.slice(18))}/> },
  { id: "tv30", title: "Очередь: ТВ, 30 мест", summary: "Первым стоит ходящий, дальше по кругу, в конце «+N».", on: ["tv"], render: () => <Tv seats={seenBy(crowd)}/> },
  { id: "tv-master", title: "Очередь: ТВ, ход мастера", summary: "Ни имени, ни рисунка, ни цвета.", on: ["tv"], render: () => <Tv seats={[norn, master, ...seenBy(quiet([mira, wolf(1), leva]))]}/> },
  { id: "tv-place", title: "Очередь: ТВ, до боя", summary: "Числа инициативы, у духа прочерк.", on: ["tv"], render: () => <Tv seats={seenBy(quiet(seven))} phase="place"/> },
  { id: "entries", title: "Журнал: виды и исходы", summary: "Ширина 232 и 320: попадание, промах, крит, удар вслед, область, лечение, временные, поглощённое, тайная, решение мастера, отменённая, запертая и записи не боя.", on: ["gm", "tablet"], render: () => <Columns><List part={entries}/><List part={entries}/></Columns> },
  { id: "feed200", title: "Журнал: 200 записей", summary: "Открыт на последней. Прокрутите вверх и добавьте запись: лента стоит, внизу «Новое: 1».", on: ["gm", "tablet"], render: () => <Columns><Feed start={twoHundred} room={2}/><Feed start={twoHundred} room={2}/></Columns> },
  { id: "feed-short", title: "Журнал: пустой и короткий", summary: "Одна строка «Пока ничего». Короткий прижат к низу.", render: () => <Columns><Feed start={[]} height={260}/><Feed start={entries.slice(0, 2)} height={260}/></Columns> },
  { id: "feed-folded", title: "Журнал: свёрнутый", summary: "Видна одна последняя запись. Нажмите: раскроется список с отменой и отбором, та же кнопка внизу свернёт. Новая запись меняет строку.", on: ["gm", "tablet"], render: () => <Columns><Feed start={entries.slice(0, 3)} height={360} folds/><Feed start={entries} height={360} folds/></Columns> },
];