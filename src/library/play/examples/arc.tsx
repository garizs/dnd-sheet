import { ActionButton, EconomyBar, MovementMeter, Pips, type Pull } from "@garizs/dnd-ui/ActionButton";
import { ActionArc, ActionPages, CornerActions, EndTurnButton, Toast } from "@garizs/dnd-ui/Arc";
import { Face, HeroBadge, HpBar, HpRing } from "@garizs/dnd-ui/Face";
import type { ActionPage, ActionTile, Fate, Hand, Health, Mark, Side } from "@garizs/dnd-ui/play";
import { useState, type ReactNode } from "react";
import { people, Stage, type PlayExample } from "../stage";

export const group = { order: 1, title: "Свой ход" };

const tile = (key: string, name: string, art: string, cost: ActionTile["cost"] = "action", more: Partial<ActionTile> = {}): ActionTile => ({ key, name, art, cost, ...more });
const circle = (level: number, left: number, max: number): ActionPage =>
  ({ key: "circle-" + level, name: "Заклинания, круг " + level, level, pool: { left, max, look: "slot" }, empty: left === 0 });

const attack: ActionPage = { key: "attack", name: "Атака", symbol: "system:swords" };
const common: ActionPage = { key: "common", name: "Общие действия", symbol: "system:walk" };
const bag: ActionPage = { key: "bag", name: "Вещи", symbol: "system:backpack" };
const basics = [
  tile("dash", "Рывок", "feature:base:dash"), tile("dodge", "Уклонение", "feature:base:dodge"), tile("disengage", "Отход", "feature:base:disengage"),
  tile("help", "Помощь", "feature:base:help"), tile("hide", "Засада", "feature:base:hide"), tile("ready", "Подготовка", "feature:base:ready"),
];
const things = [
  tile("potion", "Зелье лечения", "item:potion-of-healing", "action", { mark: "3" }), tile("torch", "Факел", "item:torch", "free"),
  tile("scroll", "Свиток заклинания", "item:spell-scroll-1st", "action", { mark: "1" }),
];
const staff = tile("staff", "Боевой посох", "item:quarterstaff");
const dagger = tile("dagger", "Кинжал", "item:dagger");
const thrown = tile("thrown", "Метнуть кинжал", "item:dagger", "action", { mark: "↗" });

/** Что произошло, видно и человеку, и сценарию. */
function useLog() {
  const [events, add] = useState<string[]>([]);
  const [toast, show] = useState<string | null>(null);
  const log = (event: string, text?: string) => { add(all => [...all, event]); if (text) show(text); };
  return { log, view: <><Toast text={toast}/><span hidden data-log={events.join(" ")}/></> };
}

type Turn = {
  hero: { name: string; art: string }; health: Health; ac: number; concentration?: Mark;
  pages: readonly ActionPage[]; first: string; tiles: Readonly<Record<string, readonly ActionTile[]>>; main?: ActionTile;
  spent?: Partial<Record<"action" | "bonus" | "reaction", boolean>>; feet?: readonly [left: number, max: number];
  hand?: Hand; ready?: boolean; climb?: boolean; stand?: number;
};
function OwnTurn({ hero, health, ac, concentration, pages, first, tiles, main, spent, feet = [30, 30], hand, ready = false, climb, stand }: Turn) {
  const [page, pick] = useState(first), [shake, tremble] = useState<string | null>(null), { log, view } = useLog();
  const shown = tiles[page] ?? [], find = (key: string) => key === main?.key ? main : shown.find(t => t.key === key)!;
  const tap = (key: string) => {
    const { name, reason } = find(key);
    tremble(reason ? key : null);
    log("tap:" + key, reason ? name + ". " + reason : name);
  };
  const pull = (key: string): Pull => ({
    start() { if (find(key).reason) { log("refuse:" + key); return false; } log("pull:" + key); return true; },
    move() {},
    end: (x, y) => log("drop:" + key, find(key).name + ". Точка " + Math.round(x) + ", " + Math.round(y)),
    cancel: () => log("cancel:" + key),
  });
  return <Stage>
    <HeroBadge {...hero} health={health} ac={ac} concentration={concentration} onClick={() => log("hero", hero.name)}/>
    <ActionPages pages={pages} current={page} onPick={pick} hand={hand}/>
    <ActionArc page={page} tiles={shown} main={main} spent={{ action: false, bonus: false, reaction: false, ...spent }} shake={shake} hand={hand}
      onTap={tap} onHold={key => log("hold:" + key, "Карточка. " + find(key).name)} pull={pull}/>
    <MovementMeter left={feet[0]} max={feet[1]} way={climb ? { symbol: "system:walk", name: "Ходьба", onTap: () => log("way") } : undefined}
      note={stand ? "Ползком" : undefined} stand={stand ? { feet: stand, onTap: () => log("stand") } : undefined}/>
    <EndTurnButton ready={ready} hand={hand} onTap={() => log("end", "Ход окончен")}/>
    {view}
  </Stage>;
}

const mage: Turn = {
  hero: people.mira, health: { kind: "exact", current: 21, max: 24 }, ac: 15, concentration: { art: "spell:web", title: "Концентрация. Паутина" },
  pages: [attack, common, circle(1, 3, 4), circle(2, 2, 3), circle(3, 1, 2), bag], first: "circle-1", main: tile("bolt", "Огненный снаряд", "spell:fire-bolt"),
  tiles: {
    attack: [staff, tile("frost", "Луч холода", "spell:ray-of-frost"), dagger, thrown], common: basics, bag: things,
    "circle-1": [tile("missile", "Волшебная стрела", "spell:magic-missile"), tile("hands", "Огненные ладони", "spell:burning-hands"),
      tile("wave", "Волна грома", "spell:thunderwave", "action", { reason: "Действие потрачено" }), tile("sleep", "Усыпление", "spell:sleep"),
      tile("armor", "Доспехи мага", "spell:mage-armor"), tile("shield", "Щит", "spell:shield", "reaction"), tile("detect", "Обнаружение магии", "spell:detect-magic")],
    "circle-2": [tile("web", "Паутина", "spell:web"), tile("step", "Туманный шаг", "spell:misty-step", "bonus"), tile("rays", "Палящий луч", "spell:scorching-ray"), tile("mirror", "Отражения", "spell:mirror-image")],
    "circle-3": [tile("fireball", "Огненный шар", "spell:fireball"), tile("counter", "Контрзаклинание", "spell:counterspell", "reaction"), tile("fly", "Полёт", "spell:fly")],
  },
};
const spentBonus = "Бонусное действие потрачено";
const monk: Turn = {
  hero: people.lev, health: { kind: "exact", current: 14, max: 33 }, ac: 16, feet: [15, 45], climb: true, ready: true, spent: { bonus: true, reaction: true },
  pages: [attack, common, { key: "focus", name: "Ци", art: "resource:ki", pool: { left: 3, max: 5, look: "drop" } }, bag], first: "focus",
  main: tile("fist", "Безоружный удар", "feature:unarmed-strike", "action", { pool: { left: 1, max: 2, look: "dot" } }),
  tiles: {
    attack: [staff, thrown], common: basics, bag: things,
    focus: [tile("flurry", "Шквал ударов", "feature:flurry-of-blows", "bonus", { reason: spentBonus }), tile("patient", "Терпеливая оборона", "feature:patient-defense", "bonus", { reason: spentBonus }),
      tile("wind", "Поступь ветра", "feature:step-of-the-wind", "bonus", { reason: spentBonus }), tile("stun", "Ошеломляющий удар", "feature:stunning-strike", "free")],
  },
};
const cleric: Turn = {
  hero: people.norin, health: { kind: "exact", current: 38, max: 51, temp: 9 }, ac: 18, concentration: { art: "spell:spirit-guardians", title: "Концентрация. Духовные стражи" },
  pages: [attack, common, circle(1, 4, 4), circle(2, 2, 3), circle(3, 1, 3), circle(4, 0, 3), circle(5, 1, 1),
    { key: "channel", name: "Божественный канал", art: "resource:channel-divinity", pool: { left: 1, max: 2, look: "dot" } }, bag,
    { key: "answers", name: "Реакции", symbol: "system:shield", empty: true }, { key: "hands", name: "Наложение рук", art: "resource:lay-on-hands", pool: { left: 11, max: 20, look: "dot" } }],
  first: "circle-3", main: tile("flame", "Священное пламя", "spell:sacred-flame"),
  tiles: {
    attack: [tile("mace", "Булава", "item:mace")], common: basics, bag: things,
    "circle-3": [tile("guardians", "Духовные стражи", "spell:spirit-guardians"), tile("revive", "Возрождение", "spell:revivify", "action", { reason: "Нет цели рядом" }),
      tile("word", "Лечащее слово", "spell:healing-word", "bonus"), tile("weapon", "Духовное оружие", "spell:spiritual-weapon", "bonus")],
    channel: [tile("life", "Сохранение жизни", "feature:channel-divinity-preserve-life"), tile("turn", "Изгнание нежити", "feature:channel-divinity-turn-undead")],
  },
};
const long = "Кинжал хранителя подземных библиотек Серебряной крепости";
const crowd = Object.values(mage.tiles).flat().slice(0, 14).concat(basics);
const many = Array.from({ length: 30 }, (_, i) => ({ ...crowd[i % crowd.length], key: "n" + (i + 1), ...(i ? { name: crowd[i % crowd.length].name + " " + (i + 1) } : { name: long, art: "item:dagger" }) }));

function Corner() {
  const [picked, pick] = useState("trip"), { log, view } = useLog();
  const ways = [tile("trip", "Сбить с ног", "feature:maneuver-trip-attack", "free"), tile("push", "Оттолкнуть", "feature:maneuver-pushing-attack", "free"),
    tile("scare", "Испугать", "feature:maneuver-menacing-attack", "free"), tile("disarm", "Обезоружить", "feature:maneuver-disarming-attack", "free"),
    tile("aim", "Точный удар", "feature:maneuver-precision-attack", "free")];
  return <Stage>
    <CornerActions main={{ art: "damage:slashing", label: "Бросить урон", onTap: () => log("yes", "Да") }} cancel={{ label: "Отмена", onTap: () => log("no", "Нет") }}
      options={ways.map(way => ({ ...way, pressed: way.key === picked }))} onOption={key => { pick(key); log("tap:" + key); }} onHold={key => log("hold:" + key, "Карточка")}/>
    {view}
  </Stage>;
}

function Reaction() {
  const [auto, set] = useState(true), { log, view } = useLog();
  const ways = [tile("chase", "Провоцированная атака, бью сам", "feature:base:opportunity-attack", "reaction", { pressed: auto }),
    tile("shield", "Щит", "spell:shield", "reaction"), tile("counter", "Контрзаклинание", "spell:counterspell", "reaction", { reason: "Нет ячейки" })];
  return <Stage>
    <HeroBadge {...people.mira} health={{ kind: "exact", current: 9, max: 24 }} ac={15}/>
    <CornerActions main={{ art: "spell:shield", label: "Ответить. Щит", reaction: true, onTap: () => log("yes", "Щит") }}
      options={ways} onOption={key => key === "chase" ? set(!auto) : log("tap:" + key, ways.find(way => way.key === key)!.reason ?? "Щит")}/>
    {view}
  </Stage>;
}

const Row = ({ children, gap = 16 }: { children: ReactNode; gap?: number }) => <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap }}>{children}</div>;
const fates: Fate[] = ["alive", "down", "stable", "dead"], sides: Side[] = ["party", "enemy", "neutral"];
const wounds: Health[] = [{ kind: "exact", current: 21, max: 24, temp: 5 }, { kind: "share", share: .4 }, { kind: "words", text: "Ранен" }];

function Faces() {
  const { log, view } = useLog(), { veteran, wolf, norin } = people;
  const button = (size: 78 | 60 | 58 | 54 | 42, one: ActionTile) => <ActionButton key={size} size={size} tile={one} onTap={() => log("tap:" + one.key, one.name)}/>;
  return <Stage>
    <div data-scroll="" style={{ position: "absolute", inset: 0, overflowY: "auto", touchAction: "pan-y", padding: "14px 16px", display: "grid", gap: 14, alignContent: "start" }}>
      <Row>
        {[24, 46, 78, 124].map((size, i) => <Face key={size} {...veteran} tag={String(i + 1)} size={size} named/>)}
        {fates.map(fate => <Face key={fate} {...norin} fate={fate} size={46} named/>)}
        {sides.map(side => <Face key={side} name={wolf.name} color={wolf.color} side={side} size={46} named/>)}
        <Face {...wolf} fate="dead" size={24} named/>
      </Row>
      <Row gap={22}>
        {button(78, tile("claw", "Мультиатака", "damage:slashing", "action", { pool: { left: 2, max: 3, look: "dot" } }))}
        {button(60, tile("breath", "Дыхание", "resource:breath-weapon", "action", { recharge: { from: 5, ready: true } }))}
        {button(58, tile("roar", "Рёв", "damage:thunder", "bonus", { recharge: { from: 6, ready: false }, reason: "Ещё не готово" }))}
        {button(54, tile("daily", "Невидимость, в день", "spell:invisibility", "action", { pool: { left: 1, max: 3, look: "dot" }, mark: "↗" }))}
        {button(42, tile("slot", "Ячейка", "spell:hold-person", "action", { pool: { left: 2, max: 3, look: "slot" } }))}
        <EconomyBar spent={{ action: true, bonus: false, reaction: false }}/>
        <EconomyBar layout="column" spent={{ action: false, bonus: false, reaction: true }}/>
        <MovementMeter look="panel" left={20} max={30}/>
        <Pips label="Ци" pool={{ left: 3, max: 5, look: "drop" }}/><Pips label="Очки" pool={{ left: 11, max: 20, look: "dot" }}/>
      </Row>
    </div>
    {view}
  </Stage>;
}

function Wounds() {
  const { veteran } = people;
  return <Stage>
    <div style={{ position: "absolute", inset: 0, padding: "24px 16px", display: "grid", gap: 26, alignContent: "start" }}>
      {(["thin", "panel", "tv"] as const).map(size => <Row key={size} gap={22}>{wounds.map(health => <HpBar key={health.kind} size={size} health={health} label={veteran.name}/>)}</Row>)}
      <Row>{wounds.map(health => <HpRing key={health.kind} health={health} art={veteran.art} color={veteran.color} size={66}/>)}</Row>
    </div>
  </Stage>;
}

const turn = (id: string, title: string, about: string, data: Turn): PlayExample => ({ id, title, about, view: () => <OwnTurn {...data}/> });
export const examples: PlayExample[] = [
  turn("mage", "Маг", "Семь заклинаний первого круга, одно недоступно. Рядом с хитами концентрация.", mage),
  turn("monk", "Монах", "Одна из двух атак потрачена, ци три из пяти, «Конец хода» светится.", monk),
  turn("cleric", "Жрец", "Одиннадцать страниц в два столбца, временные хиты.", cleric),
  turn("many", "Тридцать действий", "Восьмое место перебирает порции, остальные места не двигаются.", { ...mage, pages: [attack, common], first: "attack", tiles: { attack: many, common: basics } }),
  turn("empty", "Пустая страница", "Действий и главной кнопки нет, герой лежит.", { ...monk, pages: [{ ...attack, empty: true }, common], first: "attack", main: undefined, tiles: { common: basics }, climb: false, stand: 15, feet: [0, 45], ready: false }),
  turn("left", "Левша", "Те же данные, что у мага. Портрет на месте.", { ...mage, hand: "left" }),
  { id: "corner", title: "Да, нет и приёмы", about: "Один приём из пяти выбран.", view: Corner },
  { id: "reaction", title: "Чужой ход", about: "Три реакции, «бью сам» включено.", view: Reaction },
  { id: "faces", title: "Портреты и кнопки", about: "Все размеры, судьбы и стороны.", view: Faces },
  { id: "wounds", title: "Хиты", about: "Точные числа с временными, доля и слово: полоса трёх размеров и кольцо.", view: Wounds },
];
