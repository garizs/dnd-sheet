import type { CSSProperties, ReactNode } from "react";
import { InitiativeTrack, type SeatView } from "@garizs/dnd-ui/table/InitiativeTrack";
import type { FaceView } from "@garizs/dnd-ui/table/model";
import { TvFrame, TvNow, TvPlace, TvTurn, type TvEvent } from "@garizs/dnd-ui/table/TvParts";
import type { Case } from "../cases";

const long = "Высокородный хранитель северных врат Эльдрамир Златокудрый II";
const norn: FaceView = { id: "norn", name: "Норн", color: "#e0a55a", art: "badge:monk", side: "party" };
const mira: FaceView = { id: "mira", name: "Мира", color: "#7fb4ff", art: "badge:wizard", side: "party" };
const leva: FaceView = { id: "leva", name: "Лева", color: "#8fc46a", art: "badge:cleric", side: "party" };
const wolf: FaceView = { id: "wolf2", name: "Лютый волк", tag: "2", color: "#d08a5a", art: "beast:dire-wolf", side: "enemy" };
const heroes = [norn, mira, leva, { ...norn, id: "eldramir", name: "Эльдрамир Златокудрый", art: "badge:fighter" }, { ...mira, id: "tor", name: "Тор" },
  { ...leva, id: "bella", name: "Белладонна" }, { ...norn, id: "ash", name: "Аш" }, { ...mira, id: "max", name: "Максимилиан" }];

const seats = (count: number, now = 1): SeatView[] => Array.from({ length: count }, (_, i) => {
  const unit = i % 4 ? { ...wolf, tag: String(i) } : heroes[i / 4 % 3];
  return { ...unit, id: "seat" + i, now: i === now, health: i % 4 ? undefined : { kind: "exact", current: 30 - i % 27, max: 38 } };
});
const queue = (count = 6, now?: number) => <InitiativeTrack view="tv" phase="fight" round={3} seats={seats(count, now)}/>;

/** Instead of a map: a sheet with squares, fitted by its shorter side as the screen does it. */
function Ground({ ratio = 16 / 9 }: { ratio?: number }) {
  const style: CSSProperties = {
    position: "absolute", left: "50%", top: "50%", translate: "-50% -50%", aspectRatio: ratio, ...(ratio < 16 / 9 ? { height: "100%" } : { width: "100%" }),
    background: "repeating-linear-gradient(0deg,#0003 0 1px,#0000 1px 5%),repeating-linear-gradient(90deg,#0003 0 1px,#0000 1px 5%),linear-gradient(135deg,#66795b,#a08a5f 45%,#4d6672)",
  };
  return <div style={style}/>;
}
const frame = (bottom: ReactNode, more: { top?: ReactNode; ratio?: number; banner?: string; end?: string; title?: string } = {}) => {
  const { ratio, top = queue(), ...rest } = more;
  return <TvFrame map={<Ground ratio={ratio}/>} top={top} bottom={bottom} {...rest}/>;
};

const d20 = (v: number, dropped?: boolean) => ({ d: 20, v, dropped });
const dice = (values: readonly number[], d: number, type?: string) => values.map(v => ({ d, v, type }));
const dagger: TvEvent = {
  id: "dagger", who: norn, title: "Кинжал", art: "item:dagger", target: wolf, d20: [d20(18), d20(7, true)], total: 23, outcome: "hit",
  dice: dice([4], 4, "piercing"), damage: [{ amount: 9, type: "piercing" }],
};
const bite: TvEvent = { id: "bite", who: wolf, title: "Укус", art: "beastact:bite", target: mira, total: 18, outcome: "hit", damage: [{ amount: 9, type: "piercing" }] };
const fire: TvEvent = { id: "fire", who: mira, title: "Огненный шар", art: "spell:fireball", targets: 6, dice: dice([6, 3, 5, 1, 4, 6, 2, 5], 6, "fire"), damage: [{ amount: 32, type: "fire" }] };
const act = (id: string, title: string, summary: string, event: TvEvent, more?: Parameters<typeof frame>[1]): Case =>
  ({ id, title, summary, on: ["tv"], render: () => frame(<TvNow event={event}/>, more) });
const place = (list: readonly FaceView[]) => <TvPlace heroes={list.map((hero, i) => ({ ...hero, state: (["place", "roll", "ready"] as const)[i % 3], total: i % 3 === 2 ? 12 + i : undefined }))}/>;

export const cases: readonly Case[] = [
  { id: "place-one", title: "До боя: один герой", summary: "Название сцены, герой по центру, «выбирает место».", on: ["tv"], render: () => frame(place([norn]), { top: null, title: "Старая мельница" }) },
  { id: "place-eight", title: "До боя: восемь героев", summary: "Все в один ряд. Имя сжато и не разорвано посреди слова, у готовых золотое кольцо и число.", on: ["tv"], render: () => frame(place(heroes), { top: null, title: "Старая мельница" }) },
  { id: "title", title: "Название сцены в бою", summary: "Полоса над картой: ни клетки, ни очереди она не закрывает.", on: ["tv"], render: () => frame(<TvTurn unit={norn} title="Норн"/>, { top: queue(12, 0), title: "Старая мельница" }) },
  { id: "title-long", title: "Название сцены в 48 знаков", summary: "Помещается целиком в одну строку.", on: ["tv"], render: () => frame(null, { top: null, title: "Заброшенные каменоломни у подножия Северных гор 2" }) },
  { id: "turn-hero", title: "Ход героя", summary: "Портрет и имя слева внизу.", on: ["tv"], render: () => frame(<TvTurn unit={norn} title="Норн"/>, { top: queue(6, 0) }) },
  { id: "turn-enemy", title: "Ход врага", summary: "Портрет с номером копии и имя.", on: ["tv"], render: () => frame(<TvTurn unit={wolf} title="Лютый волк"/>) },
  { id: "turn-master", title: "Ход мастера", summary: "Ходит скрытый моб: ни имени, ни портрета, ни пустого круга.", on: ["tv"],
    render: () => frame(<TvTurn unit={{ id: "secret", name: "", color: "" }} title="Ход мастера"/>, { top: <InitiativeTrack view="tv" phase="fight" round={3} seats={[{ id: "secret", name: "", color: "", kind: "master", now: true }, ...seats(5, -1)]}/> }) },
  { id: "turn-down", title: "Ход лежащего героя", summary: "Отметки смерти рядом с именем, у портрета красная рамка.", on: ["tv"],
    render: () => frame(<TvTurn unit={{ ...leva, fate: "down" }} death={{ ok: 1, fail: 2 }} title="Лева"/>, { top: queue(6, 0) }) },
  act("hit", "Попал", "Две к20, одна отброшена. Итог, «Попал», кость и урон.", dagger),
  act("hit-enemy", "Попал враг", "Итог, исход и урон. Костей нет, места под них тоже.", bite),
  act("crit", "Крит", "Золотая к20 и слово «Крит» крупнее прочих.", { ...dagger, id: "crit", d20: [d20(20)], total: 25, outcome: "crit", dice: dice([4, 3], 4, "piercing"), damage: [{ amount: 12, type: "piercing" }, { amount: 6, type: "fire" }] }),
  act("crit-enemy", "Крит врага", "Слово вместо итога, кроме урона чисел нет.", { ...bite, id: "crit-enemy", total: undefined, outcome: "crit" }),
  act("miss", "Мимо", "Единица на к20 красная, «Мимо» со знаком.", { ...dagger, id: "miss", d20: [d20(1)], total: 6, outcome: "miss", dice: undefined, damage: undefined }),
  act("save", "Спасбросок врага", "Только исход, числа нет.", { id: "save", who: mira, title: "Удержание", art: "spell:hold-person", target: wolf, outcome: "fail" }),
  act("save-hero", "Спасбросок героя", "Кость, итог и «Устоял».", { id: "save-hero", who: wolf, title: "Вой", art: "beast:dire-wolf", target: norn, d20: [d20(15)], total: 17, outcome: "ok" }),
  act("freed", "Вырвался", "Герой один, цели нет. Кость, итог и своё слово «Вырвался».", { id: "freed", who: norn, title: "Вырваться: Опутан паутиной", d20: [d20(14)], total: 16, outcome: "ok", word: "Вырвался" }),
  act("held", "Не вышло", "Враг один. Только слово «Не вышло», чисел нет.", { id: "held", who: wolf, title: "Вырваться: Опутан паутиной", outcome: "fail", word: "Не вышло" }),
  act("area", "Область на шесть целей", "Вместо портрета знак цели и число 6.", fire),
  act("heal", "Лечение", "Число с плюсом и сердцем, зелёное.", { id: "heal", who: leva, title: "Лечение ран", art: "badge:cleric", target: norn, dice: dice([5], 8), heal: 8 }),
  act("temp", "Временные хиты", "Число с плюсом и щитом, не похоже на лечение.", { id: "temp", who: leva, title: "Поддержка", art: "badge:cleric", target: mira, temp: 5 }),
  act("long", "Длинное имя", "Название в две строки, слова целые, конец многоточием.", { ...dagger, id: "long", who: { ...norn, name: long }, title: long + ", " + long }),
  act("many", "Четырнадцать костей", "Восемь костей и «ещё 6», всё в пределах кадра.", { ...fire, id: "many", dice: dice([6, 3, 5, 1, 4, 6, 2, 5, 3, 3, 6, 1, 2, 4], 6, "fire"), damage: [{ amount: 51, type: "fire" }] }),
  act("undone", "Отменено", "Числа и кости зачёркнуты и погашены, исхода нет.", { ...dagger, id: "undone", undone: true }),
  act("waiting", "Ждём ответа", "Итог есть, вместо исхода многоточие.", { ...bite, id: "waiting", outcome: undefined, damage: undefined, waiting: true }),
  act("banner", "Плашка вместе с действием", "«Подкрепление» полосой под очередью, действие видно целиком.", bite, { banner: "Подкрепление" }),
  { id: "banner-long", title: "Плашка с длинным именем", summary: "Одна строка с многоточием.", on: ["tv"], render: () => frame(<TvTurn unit={wolf} title="Лютый волк"/>, { banner: long + ", " + long }) },
  { id: "end", title: "Победа", summary: "Слово во весь экран, действия под ним нет.", on: ["tv"], render: () => frame(<TvNow event={dagger}/>, { end: "Победа" }) },
  act("queue-twelve", "Очередь из 12, карта 4:3", "Все двенадцать и действие видны, поля по бокам тёмные.", dagger, { top: queue(12, 5), ratio: 4 / 3 }),
  act("queue-thirty", "Очередь из 30, вертикальная карта", "Очередь начинается с ходящего, остаток числом.", { ...fire, id: "queue-thirty" }, { top: queue(30, 27), ratio: 3 / 4 }),
];
