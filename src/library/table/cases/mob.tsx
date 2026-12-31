import { useState, type CSSProperties, type ReactNode } from "react";
import { DAMAGE_TYPES } from "@garizs/dnd-core/damageTypes";
import { Button } from "@garizs/dnd-ui/Button";
import type { ActView, MarkView } from "@garizs/dnd-ui/table/model";
import { Stepper } from "@garizs/dnd-ui/table/controls";
import { CreatureTile, CrFilter, PlaceList, TypeFilter, type CreatureView, type PlaceView } from "@garizs/dnd-ui/table/CreatureTiles";
import {
  ActComposer, ActTray, BodyEditor, ChallengeMeter, TrialRoll, type ActChange, type ActDraft, type BodyChange, type BodyView, type NumberView,
} from "@garizs/dnd-ui/table/MobBuilder";
import { ExamineWindow, StatBlock, type RevealPart, type StatBlockView } from "@garizs/dnd-ui/table/StatBlock";
import type { Case } from "../cases";

const page: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 22, padding: 24 };
const panel: CSSProperties = { padding: 14, border: "1px solid var(--ui-edge)", borderRadius: 18, background: "var(--ui-panel)" };
const Row = ({ title, children }: { title: string; children: ReactNode }) => <section style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 10 }}>
  <small style={{ color: "var(--mobile-secondary)" }}>{title}</small>{children}</section>;
const nothing = () => {};
const long = "Высокородный хранитель северных врат Эльдрамир Златокудрый II";
const picture = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" fill="#345"/><circle cx="30" cy="30" r="16" fill="#fc8"/></svg>');

// ── Library ──
const places: readonly PlaceView[] = [
  { id: "bridge", name: "Мост", count: 2 }, { id: "crypt", name: "Склеп под старой часовней у северной дороги", count: 1, stale: true }, { id: "wood", name: "Лес", count: 4 },
  { id: "tower", name: "Башня", count: 1, live: true, stale: true }, { id: "port", name: "Порт", count: 12 },
];
const arts = ["beast:wolf", "beast:dire-wolf", "beast:fire-elemental", "badge:fighter", "badge:monk", "badge:wizard", "badge:cleric"];
const colors = [["#e07a6a", "Красный"], ["#e0a55a", "Янтарный"], ["#8fc46a", "Зелёный"], ["#62c6d6", "Бирюзовый"], ["#7f9cf0", "Синий"], ["#c08ae6", "Лиловый"], ["#d7dbe2", "Белый"]]
  .map(([value, name]) => ({ value, name }));
const mobs: readonly CreatureView[] = [
  { id: "own", name: "Страж моста", color: "#e0a55a", art: "badge:fighter", cr: "≈ 2", ac: 17, hp: 58, own: true, from: "Рыцарь", places },
  { id: "long", name: long, color: "#7f9cf0", art: "badge:wizard", cr: "≈ 1/8", ac: 12, hp: 9, own: true, from: long, places: [places[1]] },
  { id: "new", name: "Новый моб", color: "#8fc46a", cr: "0", ac: 10, hp: 4, own: true, places: [] },
  { id: "picture", name: "С картинкой", color: "#c08ae6", image: picture, cr: "30", ac: 25, hp: 676, own: true, places: [places[3]] },
];
const books: readonly CreatureView[] = Array.from({ length: 26 }, (_, i) => ({
  id: "book" + i, name: i === 3 ? long : "Зверь " + (i + 1), color: "#5b6879", art: arts[i % arts.length], cr: ["0", "1/8", "3", "12"][i % 4], ac: 11 + i % 8, hp: 7 + i * 23, own: false,
}));
function Tiles({ mobs, wide }: { mobs: readonly CreatureView[]; wide?: boolean }) {
  const [at, select] = useState(mobs[0]?.id), [said, say] = useState("ничего");
  return <div style={page}>
    {mobs.length ? <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill,minmax(${wide ? 290 : 222}px,1fr))`, gap: 8 }}>
      {mobs.map(mob => <CreatureTile key={mob.id} mob={mob} selected={mob.id === at} onSelect={() => select(mob.id)} onOpen={() => say("открыт " + mob.name)} onCopy={() => say("копия " + mob.name)}/>)}
    </div> : <p style={{ margin: 0 }}>Плиток нет, место пустое.</p>}
    <output data-part="said">Последнее: {said}</output>
  </div>;
}

const types = [
  ["aberration", "Аберрация", "badge:great-old-one"], ["beast", "Зверь", "beast:wolf"], ["celestial", "Небожитель", "badge:light"], ["construct", "Конструкт", "badge:artificer"],
  ["dragon", "Дракон", "feature:trait:breath-weapon/fire/cone"], ["elemental", "Элементаль", "beast:fire-elemental"], ["fey", "Фея", "badge:archfey"], ["fiend", "Исчадие", "badge:fiend"],
  ["giant", "Великан", "badge:barbarian"], ["humanoid", "Гуманоид", "badge:fighter"], ["monstrosity", "Чудовище", "spell:polymorph"], ["ooze", "Слизь", "spell:acid-splash"],
  ["plant", "Растение", "spell:entangle"], ["undead", "Нежить", "badge:necromancy"], ["swarm", "Стая", "spell:insect-plague"],
].map(([id, name, art]) => ({ id, name, art }));
const steps = ["0", "1/8", "1/4", "1/2", "1", "2", "3", "5", "8", "12", "17", "30"];
function Filters() {
  const [type, setType] = useState<string | null>("beast"), [cr, setCr] = useState(7), [said, say] = useState("ничего");
  return <div style={{ ...page, gridTemplateColumns: "auto minmax(0,340px)", justifyContent: "start" }}>
    <TypeFilter types={types} value={type} onChange={setType}/>
    <div style={{ display: "grid", gap: 22, alignContent: "start" }}>
      <Row title="Опасность"><CrFilter steps={steps} value={cr} onChange={setCr}/></Row>
      <Row title="Сцены моба"><PlaceList places={places} onOpen={id => say("сцена " + id)} onRefresh={id => say("обновить " + id)}/></Row>
      <Row title="Нигде не стоит"><PlaceList places={[]} onOpen={nothing} onRefresh={nothing}/></Row>
      <output data-part="said">Последнее: {said}</output>
    </div>
  </div>;
}

// ── Card ──
const abilities = [["str", "СИЛ"], ["dex", "ЛОВ"], ["con", "ТЕЛ"], ["int", "ИНТ"], ["wis", "МДР"], ["cha", "ХАР"]].map(([id, name]) => ({ id, name }));
const scores = (...list: readonly (readonly [number, number])[]) => abilities.map((ability, i) => ({ ...ability, score: list[i][0], save: list[i][1] }));
const wolf: StatBlockView = {
  id: "wolf", name: "Лесной волк", color: "#d08a5a", art: "beast:wolf", about: "Средний зверь · опасность 1/4", ac: 13, health: { kind: "exact", current: 11, max: 11 }, speeds: [{ feet: 40 }],
  scores: scores([12, 1], [15, 2], [12, 1], [3, -4], [12, 1], [6, -2]), acts: [{ id: "bite", title: "Укус", art: "beastact:bite", effects: [{ formula: "2к4 + 2", type: "piercing" }], facts: [{ kind: "attack", bonus: 4 }], price: { kind: "action", text: "" } }], traits: [],
};
const dragon: StatBlockView = {
  id: "dragon", name: "Древний пепельный дракон", tag: "2", color: "#e07a6a", art: "beast:fire-elemental", about: "Громадный дракон · опасность 24", ac: 22, health: { kind: "exact", current: 231, max: 546, temp: 20 },
  speeds: [{ feet: 40 }, { name: "Лазание", feet: 40 }, { name: "Полёт", feet: 80 }], scores: scores([30, 10], [10, 7], [29, 16], [18, 4], [15, 9], [23, 13]).map((score, i) => ({ ...score, own: i === 2 })),
  senses: ["слепое зрение 60 фт", "тёмное зрение 120 фт", "пассивная Внимательность 26"], languages: "Общий, драконий", skills: [{ name: "Внимательность", bonus: 16 }, { name: "Скрытность", bonus: 7 }],
  conditions: [{ art: "condition:poisoned", name: "Отравлен", detail: "Кинжал Миры, до конца хода" }, { art: "condition:prone", name: "Сбит с ног" }],
  guards: [{ art: "damage:fire", name: "Огонь", how: "immune" }, { art: "damage:cold", name: "Холод", how: "weak" }, { art: "damage:necrotic", name: "Некротическая энергия", how: "resist" }, { art: "condition:frightened", name: "Испуг", how: "immune" }],
  acts: Array.from({ length: 24 }, (_, i) => ({
    id: "act" + i, title: i === 1 ? "Удар, у которого очень длинное и подробное название, в две строки" : ["Укус", "Когти", "Дыхание", "Хвост"][i % 4] + " " + (i + 1), art: ["beastact:bite", "beastact:claws", "feature:trait:breath-weapon/fire/cone", "beastact:tail"][i % 4],
    effects: [{ formula: "2к10 + 10", type: "piercing" }, ...(i % 4 ? [] : [{ formula: "4к6", type: "fire" }])], facts: [i % 4 === 2 ? { kind: "save" as const, ability: "ЛОВ", dc: 24 } : { kind: "attack" as const, bonus: 17 }, { kind: "range" as const, text: "15 фт" }],
    own: i === 0, ...(i > 16 && { book: "Решает ГМ по тексту книги" }), group: i < 18 ? undefined : i < 20 ? "reaction" : i < 23 ? "legendary" : "lair",
  })),
  traits: [{ name: "Упрямство", book: "Решает ГМ по тексту книги", text: "Три раза в день может превратить проваленный спасбросок в успешный." }, { name: "Жар", text: "Рядом с ним плавится снег." }], manual: 3, note: "Бережёт дыхание до второго раунда.\nНе добивает упавших.",
  source: { title: "Текст источника", text: "Вымышленный дракон\nЖивёт в старом вулкане.\n**Дыхание.** Описание для примера.\n- первое\n- второе" },
};
const mage: StatBlockView = {
  id: "mage", name: long, color: "#7f9cf0", art: "badge:wizard", about: "Средний гуманоид · опасность 6", ac: 12, health: { kind: "exact", current: 14, max: 40 }, speeds: [{ feet: 30 }], scores: scores([9, -1], [14, 2], [11, 0], [17, 6], [12, 4], [11, 0]), languages: "Общий",
  acts: [
    { id: "ball", title: "Огненный шар", art: "spell:fireball", effects: [{ formula: "8к6", type: "fire" }], facts: [{ kind: "save", ability: "ЛОВ", dc: 14 }, { kind: "area", text: "20 фт" }], price: { kind: "slot", level: 3, payment: { source: "spell", level: 3, left: 2, max: 3 } } },
    { id: "hold", title: "Удержание", art: "spell:hold-person", facts: [{ kind: "save", ability: "МДР", dc: 14 }], price: { kind: "slot", level: 2, payment: { source: "spell", level: 2, left: 0, max: 3 } } },
  ],
  traits: [],
};
const hero: StatBlockView = { ...mage, id: "mira", name: "Мира", color: "#74b4ff", about: "Волшебница 5 уровня", health: { kind: "exact", current: 27, max: 32 }, acts: [], traits: [] };
function useReveal() {
  const [reveal, set] = useState<Partial<Record<RevealPart, boolean>>>({ ac: true, wound: true });
  const [value, onWords] = useState("");
  return { reveal, onReveal: (part: RevealPart, on: boolean) => set(old => ({ ...old, [part]: on })), words: { value, limit: 160, onWords } };
}
function Card({ view, eyes = true, compact }: { view: StatBlockView; eyes?: boolean; compact?: boolean }) {
  const known = useReveal();
  return <div style={{ padding: 16 }}><StatBlock view={view} compact={compact} {...(eyes ? known : {})}/></div>;
}
function Examine({ view, span }: { view: StatBlockView; span: number }) {
  const known = useReveal(), [open, setOpen] = useState(true), [turn, setTurn] = useState(90), [heard, hear] = useState(0);
  return <div data-part="field" style={{ minHeight: "100dvh", padding: 24 }} onWheel={() => hear(heard + 1)} onKeyDown={() => hear(heard + 1)}>
    <Button variant="secondary" onClick={() => setOpen(true)}>Осмотреть</Button> <output data-part="heard">До карты дошло: {heard}</output>
    <ExamineWindow open={open} view={view} span={span} onClose={() => setOpen(false)} onEdit={() => setOpen(false)} {...known}>
      <Stepper data-part="turn" label="Поворот" value={turn} min={0} max={315} by={45} show={turn + "°"} onChange={setTurn}/>
    </ExamineWindow>
  </div>;
}

// ── Builder ──
const conditionNames = {
  blinded: "Ослеплён", charmed: "Очарован", deafened: "Оглох", frightened: "Испуган", grappled: "Схвачен", incapacitated: "Недееспособен", invisible: "Невидим", paralyzed: "Парализован",
  petrified: "Окаменел", poisoned: "Отравлен", prone: "Сбит с ног", restrained: "Опутан", stunned: "Ошеломлён", unconscious: "Без сознания", exhaustion: "Истощён",
};
const conditions = Object.entries(conditionNames).map(([id, name]) => ({ id, name, art: "condition:" + id }));
const number = (value: number, rule?: number, min = 0, max = 30, by?: number): NumberView => ({ value, min, max, by, rule });
const bodyOf = (own: boolean): BodyView => ({
  face: { id: "guard", name: own ? long : "Страж моста", color: "#e0a55a", art: "badge:fighter", image: own ? picture : undefined }, note: own ? "Просит плату за проход.\nНе отступает." : "",
  type: own ? "Каменный страж" : "humanoid", types, size: "medium", sizes: [["tiny", "Крошечный", "К"], ["small", "Маленький", "М"], ["medium", "Средний", "С"], ["large", "Большой", "Б"], ["huge", "Огромный", "О"], ["gargantuan", "Громадный", "Г"]].map(([id, name, short]) => ({ id, name, short })),
  ac: number(own ? 17 : 15, 15), dice: number(9, own ? 7 : undefined, 1, 60), hpText: "9к8 + 27", hp: number(own ? 120 : 67, 67, 1, 999),
  speeds: [["walk", "Ходьба"], ["fly", "Полёт"], ["swim", "Плавание"], ["climb", "Лазание"], ["burrow", "Копание"]].map(([id, name], i) => ({ id, name, number: own || !i ? number(own ? 45 : 30, 30, 0, 999, 5) : null })),
  senses: [["dark", "Тёмное зрение"], ["blind", "Слепое зрение"], ["tremor", "Чувство вибрации"], ["true", "Истинное зрение"]].map(([id, name], i) => ({ id, name, number: own || !i ? number(own ? 90 : 60, 60, 0, 999, 5) : null })),
  scores: abilities.map((ability, i) => ({ ...ability, score: number(own ? 30 : 10 + i, own ? 12 : undefined, 1), save: own ? 10 : i - 1, trained: i === 0 || own, ...(own && { saveRule: 5 }) })),
  guards: Object.entries(DAMAGE_TYPES).map(([id, name], i) => ({ id, name, how: own || i < 4 ? ([null, "resist", "immune", "weak"] as const)[i % 4] : null })),
  sturdy: conditions.map((condition, i) => ({ ...condition, on: own ? i % 2 === 0 : i === 10 })),
  traits: [
    { id: "pack", name: "Стая", about: "Преимущество рядом с союзником", sign: "paw", on: true }, { id: "ward", name: "Против магии", about: "Преимущество на спасброски от заклинаний", sign: "sparkles", on: own },
    { id: "regen", name: "Регенерация", about: "Лечится в начале хода", sign: "refresh", on: own, number: number(10, undefined, 1, 999, 5) },
  ],
  skills: [["perception", "Внимательность"], ["stealth", "Скрытность"], ["athletics", "Атлетика"], ["religion", "Религия"]].map(([id, name], i) => ({ id, name, number: own || !i ? number(own ? 9 : 4, own ? 4 : undefined, -999, 999) : null, twice: own && i === 1 })),
  numbers: [["mastery", "Бонус мастерства"], ["passive", "Пассивная Внимательность"], ["initiative", "Инициатива"], ["save", "Спасбросок ЛОВ"]].map(([id, name], i) => ({ id, name, plain: i === 1, quiet: !own && i === 3, number: number(own ? 7 : 2, own ? 2 : undefined, -999, 999) })),
  languages: own ? "Всеобщий, Дварфский, понимает Подземный, но не говорит" : "", photos: own ? [{ id: "p1", name: "Портрет 1", image: picture }, { id: "p2", name: long, image: picture }] : [],
});
/** What the screen does with a change. A real one asks Core for the numbers by the rules. */
function applyBody(body: BodyView, change: BodyChange): BodyView {
  const by = (view: NumberView, value: number | null): NumberView => ({ ...view, value: value ?? view.rule ?? view.value });
  const distance = (list: BodyView["speeds"], id: string, value: number | null) => list.map(item => item.id !== id ? item : { ...item, number: value === null ? null : { ...item.number ?? number(0, undefined, 0, 999, 5), value } });
  switch (change.set) {
    case "name": case "color": return { ...body, face: { ...body.face, [change.set]: change.value } };
    case "art": return { ...body, face: { ...body.face, art: change.value, image: undefined } };
    case "image": return { ...body, face: { ...body.face, image: change.file ? URL.createObjectURL(change.file) : undefined } };
    case "photo": return { ...body, face: { ...body.face, image: body.photos?.find(({ id }) => id === change.value)?.image } };
    case "skill": return { ...body, skills: body.skills?.map(item => item.id === change.id ? { ...item, twice: change.level === 2, number: change.level && number(2 + 2 * change.level, undefined, -999, 999) } : item) };
    case "number": return { ...body, numbers: body.numbers?.map(item => item.id === change.id ? { ...item, number: by(item.number, change.value) } : item),
      scores: body.scores.map(item => "saves." + item.id === change.id ? { ...item, save: item.saveRule ?? item.save, saveRule: undefined } : item),
      skills: body.skills?.map(item => "skills." + item.id === change.id && item.number ? { ...item, number: by(item.number, change.value) } : item) };
    case "note": case "languages": case "type": case "size": return { ...body, [change.set]: change.value };
    case "ac": case "dice": case "hp": return { ...body, [change.set]: by(body[change.set], change.value) };
    case "speed": return { ...body, speeds: distance(body.speeds, change.id, change.value) };
    case "sense": return { ...body, senses: distance(body.senses, change.id, change.value) };
    case "score": return { ...body, scores: body.scores.map(item => item.id === change.id ? { ...item, score: by(item.score, change.value) } : item) };
    case "trained": return { ...body, scores: body.scores.map(item => item.id === change.id ? { ...item, trained: change.on } : item) };
    case "sturdy": return { ...body, sturdy: body.sturdy.map(item => item.id === change.id ? { ...item, on: change.on } : item) };
    case "trait": return { ...body, traits: body.traits.map(item => item.id === change.id ? { ...item, on: change.on } : item) };
    case "traitNumber": return { ...body, traits: body.traits.map(item => item.id === change.id && item.number ? { ...item, number: by(item.number, change.value) } : item) };
    case "guard": return { ...body, guards: body.guards.map(item => item.id === change.id ? { ...item, how: change.how } : item) };
  }
}
const faces: readonly MarkView[] = [...arts, "beast:bat", "beast:boar", "beast:eagle", "beast:lion", "beast:owl"].map((art, i) => ({ art, name: "Рисунок " + (i + 1) }));
function Body({ own = false }) {
  const [body, set] = useState(() => bodyOf(own));
  return <div style={{ ...panel, margin: 12 }}><BodyEditor body={body} colors={colors} faces={faces} onChange={change => set(old => applyBody(old, change))}/></div>;
}

const draft: ActDraft = {
  id: "new", name: "Новое действие", art: "beastact:claws", cost: "action", limit: { kind: "none", count: 0 }, shape: "one", reach: number(5, undefined, 5, 300, 5), size: number(20, undefined, 5, 120, 5),
  check: { kind: "attack", number: number(5, 5), own: "str", versus: "dex", half: true }, parts: [{ id: "a", n: 1, d: 6, plus: 0, mod: true, type: "slashing" }], status: null,
};
const terms = [{ id: "turn", name: "До конца хода цели", sign: "clock" as const }, { id: "save", name: "Спасбросок в конце каждого хода", sign: "refresh" as const }, { id: "stay", name: "Пока не снимут", sign: "infinity" as const }];
const kits = [["blade", "Удар оружием", "beastact:claws"], ["dagger", "Кинжал", "item:dagger"], ["breath", "Дыхание", "feature:trait:breath-weapon/fire/cone"], ["self", "На себя", "badge:monk"]].map(([id, name, art]) => ({ id, name, art }));
const icons: readonly MarkView[] = ["item:dagger", "item:longbow", "beastact:bite", "beastact:claws", "spell:fireball", "spell:hold-person", "damage:fire", "badge:monk"].map((art, i) => ({ art, name: "Рисунок " + (i + 1) }));
function change(act: ActDraft, { reach, size, check, number: value, price, long, width, count, statusNumber, drop, ...rest }: ActChange): ActDraft {
  const next = { ...act, ...rest, check: { ...act.check, ...check } };
  if (reach !== undefined) next.reach = { ...act.reach, value: reach };
  if (size !== undefined) next.size = { ...act.size, value: size };
  for (const [key, to] of Object.entries({ price, long, width, count }) as ["price" | "long" | "width" | "count", number | undefined][]) if (to !== undefined && act[key]) next[key] = { ...act[key], value: to };
  if (statusNumber !== undefined && act.status && typeof act.status.dc === "object") next.status = { ...act.status, dc: { ...act.status.dc, value: statusNumber ?? act.status.dc.rule ?? act.status.dc.value } };
  if (drop) next.rest = act.rest?.filter(({ id }) => id !== drop);
  if (value !== undefined) next.check.number = { ...act.check.number, value: value ?? act.check.number.rule ?? act.check.number.value };
  // This rule belongs to the screen: an attack roll has one target.
  if (rest.shape && rest.shape !== "one" && rest.shape !== "self" && next.check.kind === "attack") next.check.kind = "save";
  return next;
}
function Compose({ start }: { start: Partial<ActDraft> }) {
  const [act, set] = useState<ActDraft>({ ...draft, ...start });
  return <div style={panel}><ActComposer act={act} abilities={abilities} conditions={conditions} terms={terms} arts={icons} onChange={patch => set(old => change(old, patch))} onCopy={nothing} onRemove={nothing}/></div>;
}
type Result = NonNullable<Parameters<typeof TrialRoll>[0]["result"]>;
/** The whole path of the builder: a kit, its parts, a trial. */
function Builder() {
  const [acts, setActs] = useState<readonly ActDraft[]>([]), [at, pick] = useState<string | null>(null), [multi, setMulti] = useState<Record<string, number>>({}), [result, setResult] = useState<Result>(), [next, setNext] = useState(1);
  const act = acts.find(({ id }) => id === at) ?? null;
  function add(start: ActDraft) {
    const id = "act" + next;
    setNext(next + 1); setActs([...acts, { ...start, id }]); pick(id);
  }
  function roll() {
    if (!act) return;
    const die = (d: number) => 1 + Math.floor(Math.random() * d);
    const dice = act.parts.flatMap(({ n, d, type }) => Array.from({ length: n }, () => ({ d, v: die(d), type }))), v = die(20);
    setNext(next + 1);
    setResult({ id: "roll" + next, d20: [{ d: 20, v }], total: v + act.check.number.value, dice, sums: act.parts.map(({ type }) => ({ type, amount: dice.filter(face => face.type === type).reduce((sum, face) => sum + face.v, 0) })) });
  }
  const views: readonly ActView[] = acts.map(({ id, name, art, cost, limit }) => ({ id, name, art, cost: cost === "legendary" ? "free" : cost, ...(limit.kind === "recharge" ? { recharge: { from: limit.count, ready: true } } : limit.kind === "day" ? { day: { left: limit.count, max: limit.count } } : {}) }));
  return <div style={page}>
    <ActTray acts={views} chosen={at} onPick={pick} multi={multi} onMulti={(id, count) => setMulti({ ...multi, [id]: count })} kits={kits}
      onAdd={kit => { const { name, art } = kits.find(({ id }) => id === kit)!; add({ ...draft, name, art, shape: kit === "self" ? "self" : "one", parts: kit === "dagger" ? [{ id: "a", n: 1, d: 4, plus: 0, mod: true, type: "piercing" }] : draft.parts }); }}/>
    <div data-part="scroll" style={{ ...panel, height: 330, overflow: "auto" }}><ActComposer act={act} abilities={abilities} conditions={conditions} terms={terms} arts={icons} onChange={patch => setActs(acts.map(old => old.id === at ? change(old, patch) : old))} onCopy={() => act && add(act)}
      onRemove={acts.length > 1 ? () => { const rest = acts.filter(({ id }) => id !== at); setActs(rest); pick(rest[0].id); } : undefined}/></div>
    <TrialRoll result={result} onRoll={roll}/>
  </div>;
}
const manyActs: readonly ActView[] = Array.from({ length: 64 }, (_, i) => ({ id: "a" + i, name: "Действие " + (i + 1), art: icons[i % icons.length].art, cost: (["action", "action", "bonus", "reaction"] as const)[i % 4], ...(i === 1 ? { recharge: { from: 5, ready: true } } : i === 4 ? { day: { left: 2, max: 3 } } : {}) }));
function Tray() {
  const [at, pick] = useState("a0"), [multi, setMulti] = useState<Record<string, number>>({ a0: 2, a1: 0, a4: 1 });
  const bar = (acts: readonly ActView[]) => <ActTray acts={acts} chosen={at} onPick={pick} multi={multi} onMulti={(id, count) => setMulti({ ...multi, [id]: count })} kits={kits} onAdd={nothing}/>;
  return <div style={page}><Row title="Пусто">{bar([])}</Row><Row title="Три">{bar(manyActs.slice(0, 3))}</Row><Row title="64: ряд переносится, добавить нельзя">{bar(manyActs)}</Row></div>;
}

const six = Object.keys(DAMAGE_TYPES).slice(0, 6).map((type, i) => ({ id: "p" + i, n: i * 6, d: [4, 6, 8, 10, 12, 6][i], plus: i * 5 - 5, mod: i === 1, type }));
const save = { ...draft.check, kind: "save" as const, number: number(15, 15) };
const rolled = (id: string, v: number): Result => ({ id, d20: [{ d: 20, v }], total: v + 5, dice: [{ d: 4, v: 3, type: "piercing" }, ...[2, 5, 6].map(v => ({ d: 6, v, type: "necrotic" }))], sums: [{ amount: 6, type: "piercing" }, { amount: 13, type: "necrotic" }] });
function Trials() {
  const [turn, set] = useState(0);
  const live = turn ? rolled("live" + turn, 1 + turn * 7 % 20) : undefined;
  return <div style={page}>
    <Row title="До броска, по нажатию кости катятся"><TrialRoll data-part="live" result={live} onRoll={() => set(turn + 1)}/></Row>
    <Row title="После"><TrialRoll result={rolled("a", 12)} onRoll={nothing}/></Row>
    <Row title="Крит"><TrialRoll result={rolled("b", 20)} onRoll={nothing}/></Row>
    <Row title="Естественная единица и помеха"><TrialRoll result={{ ...rolled("c", 1), d20: [{ d: 20, v: 17, dropped: true }, { d: 20, v: 1 }] }} onRoll={nothing}/></Row>
    <Row title="Без проверки, больше двенадцати костей"><TrialRoll result={{ id: "d", dice: Array.from({ length: 20 }, (_, i) => ({ d: 6, v: 1 + i % 6, type: "fire" })), sums: [{ amount: 66, type: "fire" }] }} onRoll={nothing}/></Row>
    <Row title="Опасность: 0, ≈ 1/8, 30, с разбором по нажатию"><div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
      <ChallengeMeter cr="0" defence={{ cr: "0", share: 0 }} offence={{ cr: "0", share: 0 }} about="Урон за раунд 0"/>
      <ChallengeMeter cr="≈ 1/8" defence={{ cr: "0", share: .04 }} offence={{ cr: "1/4", share: .1 }} about="Урон за раунд ≈ 3 · мастерство +2"/>
      <ChallengeMeter cr="30" defence={{ cr: "30", share: 1 }} offence={{ cr: "30", share: 1 }} about="Урон за раунд ≈ 310 · мастерство +9"/>
      <ChallengeMeter cr="≈ 5" defence={{ cr: "5", share: .24 }} offence={{ cr: "4", share: .21 }} about="Урон за раунд ≈ 30 · мастерство +3"><p style={{ margin: 0, maxWidth: 300 }}>По нажатию экран показывает разбор: хиты, КД, урон, бонус атаки и то, что не учтено.</p></ChallengeMeter>
    </div></Row>
  </div>;
}

const both = ["gm", "tablet"] as const;
const composeCase = (id: string, title: string, summary: string, list: readonly [string, Partial<ActDraft>][]): Case => ({
  id, title, summary, on: both, render: () => <div style={page}>{list.map(([name, start]) => <Row key={name} title={name}><Compose start={start}/></Row>)}</div>,
});
export const cases: readonly Case[] = [
  { id: "tiles", title: "Плитки своих мобов", on: both, summary: "У своих рамка и знак. До трёх сцен, идущий бой первым и со словом, дальше «+2». Длинное имя в две строки с многоточием. Нигде не стоит — сказано словами.", render: () => <Tiles mobs={mobs} wide/> },
  { id: "tiles-two", title: "Две плитки бестиария", summary: "Книжные без знака, сцен и основы.", render: () => <Tiles mobs={books.slice(2, 4)}/> },
  { id: "tiles-many", title: "Тридцать плиток", on: both, summary: "Свои и книжные различимы сразу, ряды ровные.", render: () => <Tiles mobs={[...mobs, ...books]}/> },
  { id: "tiles-none", title: "Плиток нет", summary: "Пустое место без ошибок.", render: () => <Tiles mobs={[]}/> },
  { id: "filters", title: "Отборы и сцены моба", on: both, summary: "Выбранный тип в рамке. Прежняя версия с кнопкой обновления, идущий бой зелёным и словом.", render: () => <Filters/> },
  { id: "card-beast", title: "Карточка зверя", on: both, width: 440, summary: "Один укус. Нет разделов защиты, навыков, особенностей.", render: () => <Card view={wolf}/> },
  { id: "card-dragon", title: "Карточка дракона", on: both, width: 440, summary: "24 действия группами: обычные, реакции, легендарные, логово. Глаза у КД и ран открыты, у состояний глаза нет.", render: () => <Card view={dragon}/> },
  { id: "card-compact", title: "Карточка в правой колонке", width: 340, summary: "Без разделителей и глаз, даже если их передали.", render: () => <Card view={{ ...dragon, acts: dragon.acts.filter((_, i) => i % 5 === 0) }} compact/> },
  { id: "card-mage", title: "Карточка мага", on: both, width: 440, summary: "Имя из 60 букв, ячейки в цене заклинаний.", render: () => <Card view={mage}/> },
  { id: "card-hero", title: "Карточка героя", width: 440, summary: "Ни одного глаза.", render: () => <Card view={hero} eyes={false}/> },
  { id: "examine", title: "Окно осмотра", on: ["gm", "tablet", "phone"], summary: "Фигура слева на своём цвете, справа прокрутка. Колесо и клавиши до карты не доходят.", render: () => <Examine view={dragon} span={4}/> },
  { id: "examine-narrow", title: "Осмотр зверя", summary: "Мало сведений, пустых разделов нет.", render: () => <Examine view={wolf} span={1}/> },
  { id: "body", title: "Тело", on: both, width: 380, summary: "Ходьба видна всегда, остальные по «+». Тип урона идёт по кругу.", render: () => <Body/> },
  { id: "body-own", title: "Тело, все числа свои", on: both, width: 380, summary: "Каждое своё число голубое, рядом карандаш и возврат. Тип вписан вручную, своя картинка.", render: () => <Body own/> },
  { id: "tray", title: "Панель действий", on: both, summary: "Пусто, три и 64 действия. При 64 «+» заперт с причиной.", render: () => <Tray/> },
  composeCase("act-check", "Действие: проверки", "Атака, спасбросок, без проверки, своё число.", [
    ["Атака", {}], ["Спасбросок, перезарядка", { check: save, limit: { kind: "recharge", count: 5 }, mean: "≈ 12" }], ["Без проверки, раз в день", { check: { ...draft.check, kind: "auto" }, limit: { kind: "day", count: 3 }, cost: "bonus" }],
    ["Своё число, последствие со спасброском", { name: long, check: { ...draft.check, number: number(9, 5) }, cost: "reaction", status: { id: "poisoned", resist: "con", dc: 13, term: "save" }, manual: "Цель не может лечиться до рассвета" }],
  ]),
  composeCase("act-shape", "Действие: формы", "У каждой формы свои числа. «На себя» без проверки и урона.", (["self", "cone", "line", "sphere", "cube", "cylinder"] as const).map(shape => [shape, { shape, check: save, cost: shape === "self" ? "free" : "action" }])),
  composeCase("act-damage", "Действие: урон", "Ни одной, одна и шесть частей. Цвет рамки по типу, ничего не обрезано.", [["Нет урона", { parts: [] }], ["Одна часть", { mean: "≈ 6" }], ["Шесть частей", { parts: six, mean: "≈ 214" }]]),
  composeCase("act-more", "Действие: книжное и заклинание", "Чего кнопками не выразить, видно строками, каждую можно убрать. Корона — решает ГМ.", [
    ["Выстрел с дальней дистанцией, строки", { check: { ...draft.check, mode: "ranged" }, long: number(320, undefined, 0, 9999, 5), count: number(2, undefined, 1, 99), reach: number(80, undefined, 0, 9999, 5),
      rest: [{ id: "a", text: "Действует как магия." }, { id: "b", text: "«Схваченный» (Опутанный), пока не снимут, вырваться: проверка СИЛ (Атлетика или Акробатика), Сл 16." }, { id: "c", text: "Подтягивает на 20 футов только существо не больше Огромного размера.", gm: true }] }],
    ["Заклинание за ячейку", { name: "Огненный шар", art: "spell:fireball", circle: 3, limit: { kind: "slot", count: 3 }, shape: "sphere", check: save }],
    ["Легендарное, линия", { cost: "legendary", price: number(2, undefined, 1, 9), shape: "line", width: number(5, undefined, 0, 9999, 5), check: save }],
    ["Своя сложность последствия, тип урона спросят", { check: { ...draft.check, mode: "melee" }, parts: [{ id: "a", n: 2, d: 6, plus: 3, mod: true, type: "" }], status: { id: "poisoned", resist: "con", own: "con", dc: number(18, 13), term: "save" } }],
  ]),
  { id: "act-none", title: "Действия нет", summary: "Одна строка.", render: () => <div style={page}><div style={panel}><ActComposer act={null} abilities={abilities} conditions={conditions} terms={terms} arts={icons} onChange={nothing} onCopy={nothing}/></div></div> },
  { id: "builder", title: "Сборка с нуля", on: both, summary: "Собирается «Проклятый кинжал». Колесо прокручивает колонку и не меняет ни одного числа.", render: () => <Builder/> },
  { id: "trial", title: "Проба и опасность", on: both, summary: "Суммы появляются после костей. Крит зелёный, единица красная, отброшенная кость зачёркнута. У опасности две полоски.", render: () => <Trials/> },
];
