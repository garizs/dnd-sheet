import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@garizs/dnd-ui/Button";
import { Stepper } from "@garizs/dnd-ui/table/controls";
import { BrushPanel, ErasePanel, FitFrame, GridPanel, HeightPanel, SidePanel, WallPanel, type BrushShape, type HeightTool, type WallKind } from "@garizs/dnd-ui/table/EditorPanels";
import { FigureBar, MobPalette, WaveTabs, type PaletteMob, type WaveView } from "@garizs/dnd-ui/table/MobPalette";
import type { FaceView } from "@garizs/dnd-ui/table/model";
import { DifficultyMeter, EditorBar, PageTabs, SceneCard, SceneMini, type DifficultyView, type MiniView, type SceneView } from "@garizs/dnd-ui/table/Scenes";
import type { Case } from "../cases";

const page: CSSProperties = { display: "grid", gap: 22, padding: 24, alignContent: "start" };
const line: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 22 };
const Row = ({ title, children }: { title: string; children: ReactNode }) => <section style={{ display: "grid", gap: 12, minWidth: 0 }}>
  <small style={{ color: "var(--mobile-secondary)" }}>{title}</small><div style={line}>{children}</div></section>;
const nothing = () => {};
const long = "Засада у переправы через Чёрную реку на рассвете третьего дня";

/** Maps drawn by code. */
const drawn = (ground: string, water: string, w = 160, h = 90) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 8}" height="${h * 8}"><rect width="100%" height="100%" fill="${ground}"/><path d="M0 ${h * .7}Q${w * .3} ${h * .4} ${w * .55} ${h * .62}T${w} ${h * .3}" fill="none" stroke="${water}" stroke-width="14"/><circle cx="${w * .25}" cy="${h * .25}" r="9" fill="#0004"/><circle cx="${w * .8}" cy="${h * .75}" r="12" fill="#0004"/></svg>`);
const maps = [["forest", "Лес", "#2f4a33", "#3d7390"], ["cave", "Пещера", "#3a3540", "#7a4a3a"], ["road", "Дорога у старой каменной мельницы", "#5b5138", "#8d7c58"], ["snow", "Перевал", "#7f8c99", "#b9d2e2"]]
  .map(([id, name, ground, water]) => ({ id, name, src: drawn(ground, water) }));

const foes: readonly (FaceView & { count: number })[] = [
  ["Лютый волк", "#d08a5a", "beast:dire-wolf", 2], ["Волк", "#9aa7b5", "beast:wolf", 5], ["Огненный дух", "#e07a6a", "beast:fire-elemental", 1], ["Чародейка", "#c08ae6", "badge:wizard", 1], ["Наёмник", "#8fc46a", "badge:fighter", 12],
  ["Послушник", "#62c6d6", "badge:monk", 3], ["Жрец", "#e0a55a", "badge:cleric", 1], ["Стрелок", "#7f9cf0", "item:longbow", 4], ["Без рисунка", "#d7dbe2", undefined, 1],
].map(([name, color, art, count], i) => ({ id: "foe" + i, name: name as string, color: color as string, art: art as string | undefined, count: count as number }));

const level = (n: DifficultyView["level"], name: string, share: number, about: string): DifficultyView => ({ level: n, name, share, marks: [.25, .5, .75], about });
const levels = [level(0, "Пустяк", .08, "Врагов: 1"), level(1, "Лёгкий", .3, "Врагов: 2, вместе они опаснее: ×1,5"), level(2, "Средний", .55, "Врагов: 5, вместе они опаснее: ×2"), level(3, "Тяжёлый", .8, "Врагов: 8, вместе они опаснее: ×2,5"), level(4, "Смертельный", 1, "Врагов: 30, вместе они опаснее: ×4")];
const field = (i: number, cols = 16, rows = 9): MiniView => ({
  cols, rows, image: i % 4 === 3 ? undefined : { src: drawn(["#2f4a33", "#3a3540", "#5b5138"][i % 4], "#3d7390", cols * 10, rows * 10), x: 0, y: 0, w: cols, h: rows },
  dots: foes.slice(0, 2 + i % 5).map((foe, n) => ({ id: foe.id, color: foe.color, x: Math.min(cols - 2, 2 + n * 3), y: Math.min(rows - 2, 1 + (n * 2 + i) % 6), span: n ? 1 : 2 })),
});
const scene = (i: number): SceneView => ({
  id: "scene" + i, name: i % 7 === 1 ? long : ["Старый мост", "Лагерь", "Пещера духа", "Башня", "Перевал"][i % 5] + (i > 4 ? " " + (i + 1) : ""), status: i === 0 ? "live" : i % 4 === 2 ? "done" : "draft", shown: i === 0,
  map: i % 9 === 4 ? field(i, 10, 40) : i % 9 === 5 ? field(i, 50, 12) : field(i), foes: foes.slice(0, [3, 9, 1, 0, 6][i % 5]), difficulty: i % 5 === 3 ? undefined : levels[4 - i % 5],
  waves: i % 5 === 1 ? 3 : undefined, waveLevels: i % 5 === 1 ? [{ name: "Волна 1", value: levels[1] }, { name: "Волна 3", value: levels[4] }] : undefined, music: i % 5 === 1 ? "Тревожный лес, дождь и далёкий гром без единого слова" : undefined, note: i % 5 === 1 ? "Река по пояс, мост рухнет, если на него встанут трое" : undefined,
});

function Scenes({ count }: { count: number }) {
  const [list, setList] = useState(() => Array.from({ length: count }, (_, i) => scene(i))), [tab, setTab] = useState<"scenes" | "own" | "srd">("scenes"), [said, say] = useState("ничего");
  const move = (id: string, by: number) => setList(old => {
    const from = old.findIndex(item => item.id === id), to = from + by, next = [...old];
    if (to >= 0 && to < next.length) next.splice(to, 0, ...next.splice(from, 1));
    return next;
  });
  return <div style={page}>
    <PageTabs data-part="pages" label="Подготовка" value={tab} onChange={setTab} tabs={[{ id: "scenes", name: "Сцены", sign: "map", count: list.length }, { id: "own", name: "Мои мобы", sign: "paw", count: 12 }, { id: "srd", name: "Бестиарий", sign: "search", count: 334 }]}/>
    <output data-part="said">Последнее: {said}</output>
    {!list.length && <p style={{ margin: 0 }}>Сцен ещё нет.</p>}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(330px,1fr))", gap: 16 }}>
      {list.map(item => <SceneCard key={item.id} scene={item} blocked={item.status !== "live" && item.id === "scene4" ? "Сначала закончите бой на сцене «Старый мост»" : undefined}
        onOpen={() => say("открыта " + item.name)} onStart={() => say("бой " + item.name)} onShow={item.foes?.length ? () => say("показана " + item.name) : undefined}
        onCopy={() => setList(old => [...old, { ...item, id: item.id + "+" + old.length, status: "draft", shown: false }])} onDelete={() => setList(old => old.filter(({ id }) => id !== item.id))} onMove={count > 1 ? by => move(item.id, by) : undefined} end={list.length < 2 ? "only" : item === list[0] ? "first" : item === list.at(-1) ? "last" : undefined}
        onName={name => setList(old => old.map(one => one.id === item.id ? { ...one, name } : one))} nameMax={48} kept={item.shown ? "Сцена сейчас на экранах" : undefined}/>)}
    </div>
  </div>;
}

function Bars() {
  const [name, setName] = useState(long), [eyes, setEyes] = useState(false), [undone, setUndone] = useState(3);
  return <div style={{ display: "grid", gap: 26 }}>
    <EditorBar data-part="bar" name={name} onName={setName} nameMax={48} onBack={nothing} onUndo={undone ? () => setUndone(undone - 1) : undefined} undoName={"Стена " + undone} onRedo={undone < 3 ? () => setUndone(undone + 1) : undefined}
      eyes={eyes} onEyes={setEyes} onShow={nothing} onStart={nothing}><DifficultyMeter value={levels[4]}/></EditorBar>
    <EditorBar name="Мост" onName={nothing} onBack={nothing} eyes onEyes={nothing} onStart={nothing} blocked="На карте нет зоны входа"><DifficultyMeter/></EditorBar>
    <output data-part="name-now" style={{ padding: "0 12px" }}>Записано: {name}</output>
  </div>;
}

type FogState = { adding: boolean; shape: BrushShape; radius: number; instant: boolean; changed: boolean };
function Brushes() {
  const [fog, setFog] = useState<FogState>({ adding: false, shape: "brush", radius: 1, instant: false, changed: true });
  const change = (next: Partial<FogState>) => setFog(old => ({ ...old, ...next }));
  const common = { adding: fog.adding, shape: fog.shape, radius: fog.radius, onAdding: (adding: boolean) => change({ adding }), onShape: (shape: BrushShape) => change({ shape }), onRadius: (radius: number) => change({ radius }) };
  const fogWords = { title: "Туман", tone: "fog", addName: "Открывать", cutName: "Закрывать", shapes: ["brush", "rect", "polygon"], maxRadius: 2, all: [{ id: "open", name: "Открыть всё", onPick: () => change({ changed: true }) }, { id: "close", name: "Закрыть всё", onPick: () => change({ changed: true }) }] } as const;
  const draft = { instant: fog.instant, onInstant: (instant: boolean) => change({ instant }), onApply: () => change({ changed: false }), onReset: () => change({ changed: false }) };
  return <div style={{ ...page, ...line }}>
    <BrushPanel data-part="fog" {...common} {...fogWords} hint="Черновик видите только вы." draft={{ ...draft, count: "34 из 144", changed: fog.changed, warning: fog.adding ? undefined : "Клетки пропадут с экранов, но увиденное игроки помнят." }}/>
    <BrushPanel {...common} {...fogWords} draft={{ ...draft, count: "144 из 144", changed: false }}/>
    <BrushPanel {...common} title="Трудная местность" tone="rough" adding addName="Трудная" cutName="Стереть" shapes={["brush"]} maxRadius={6} hint="Нажмите на клетку или проведите кистью по карте."/>
    <BrushPanel {...common} title="Зона входа" tone="zone" adding addName="Добавить" cutName="Стереть" shapes={["brush", "rect"]} maxRadius={2}/>
    <BrushPanel {...common} title="Кусты и укрытия, где можно спрятаться от взгляда" tone="cover" adding addName="Добавить" cutName="Стереть" shapes={["brush", "rect"]} shape="rect" maxRadius={2}/>
    <ErasePanel data-part="erase" hint="Стирает всё, чего коснётесь: стены, двери, окна, местность, высоты, зону входа, укрытия и туман." radius={fog.radius} maxRadius={2} onRadius={common.onRadius}/>
  </div>;
}

type Segment = { name: string; place: string; kind: Exclude<WallKind, "polyline">; closed?: boolean };
function Walls() {
  const [tool, setTool] = useState<"select" | WallKind>("select"), [secret, setSecret] = useState(true), [snap, setSnap] = useState(true), [at, setAt] = useState(3), [points, setPoints] = useState(5);
  const [list, setList] = useState<readonly Segment[]>([{ name: "Стена №1", place: "A1 → A9", kind: "wall" }, { name: "Стена №2", place: "A9 → H9", kind: "wall" }, { name: "Окно №3", place: "B2 → B3", kind: "window" }, { name: "Дверь №4", place: "C3 → C5", kind: "door", closed: true }]);
  const edit = (next: Partial<Segment>) => setList(old => old.map((item, i) => i === at ? { ...item, ...next } : item));
  const common = { tool, onTool: setTool, secret, onSecret: setSecret, snap, onSnap: setSnap, count: list.length, selected: list[at], onStep: (by: -1 | 1) => setAt((at + by + list.length) % list.length), onKind: (kind: Segment["kind"]) => edit({ kind, closed: kind === "door" ? true : undefined }),
    onDoor: () => edit({ closed: !list[at].closed }), onRemove: () => { setList(old => old.filter((_, i) => i !== at)); setAt(0); }, points, onFinish: () => setPoints(0) };
  return <div style={{ ...page, ...line }}>
    <WallPanel data-part="walls" {...common} reset={{ name: "Вернуть из UVTT", ask: "Вернуть стены из файла и убрать свои? Нажмите ещё раз", onReset: nothing }}/>
    <WallPanel {...common} tool="polyline"/><WallPanel {...common} tool="polyline" points={1}/><WallPanel {...common} tool="door"/>
    <WallPanel {...common} count={0} selected={undefined}/><WallPanel {...common} tool="select" selected={undefined} reset={{ name: "Очистить", ask: "Удалить все стены? Нажмите ещё раз", onReset: nothing }}/>
  </div>;
}

const edges = [
  { id: "ledge", name: "Уступ", about: "не пройти", look: "ledge" }, { id: "steep", name: "Крутой склон", about: "вдвое дороже", look: "steep" }, { id: "gentle", name: "Плавный склон", about: "свободно", look: "gentle" },
  { id: "stairs", name: "Лестница", about: "свободно", look: "stairs" }, { id: "pass", name: "Проход", about: "сквозь стену или уступ", look: "pass" }, { id: "clear", name: "Стереть край", about: "вернуть обычный", look: "clear" },
] as const;
function Heights({ zones, first = "brush" }: { zones: readonly number[]; first?: HeightTool }) {
  const [tool, setTool] = useState<HeightTool>(first), [feet, setFeet] = useState(zones[0] ?? 5), [radius, setRadius] = useState(1), [edge, setEdge] = useState(first === "edge" ? "pass" : "ledge"), [way, setWay] = useState("both"), [whole, setWhole] = useState(false), [tv, setTv] = useState(true), [n, set] = useState(1);
  return <HeightPanel tool={tool} onTool={setTool} level={feet} onLevel={setFeet} levels={zones} radius={radius} onRadius={setRadius} edge={edge} edges={edges} onEdge={setEdge}
    ways={edge === "pass" ? { value: way, onChange: setWay, options: [{ id: "both", name: "В обе стороны" }, { id: "up", name: "Только вверх" }, { id: "down", name: "Только вниз" }] } : undefined}
    perimeter={whole} onPerimeter={setWhole} onAllEdges={zones.length ? nothing : undefined} points={2} onFinish={nothing} onTv={tv} onTvChange={setTv}>
    {first === "edge" && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><span>Проверка: размер фигуры</span><Stepper label="Размер фигуры" value={n} min={1} max={8} onChange={set}/></div>}
  </HeightPanel>;
}

function Grids() {
  const [grid, setGrid] = useState({ cell: 52.5, x: 0, y: -3 }), [map, setMap] = useState("forest"), [fitting, fit] = useState(false), [feet, setFeet] = useState(5), [lines, setLines] = useState({ shown: true, opacity: .2, thickness: 1 }), [file, setFile] = useState("");
  const common = { ...grid, onGrid: (change: Partial<typeof grid>) => setGrid(old => ({ ...old, ...change })), limits: { cell: [24, 260] as [number, number], shift: [-260, 260] as [number, number] }, accept: "image/*,.uvtt,.dd2vtt,.df2vtt", onFile: (next: File) => setFile(next.name), fitting, onFitting: fit, size: "16 × 9 клеток, 80 × 45 фт" };
  return <div style={{ ...page, ...line }}>
    <GridPanel data-part="grid-panel" {...common} maps={maps} map={map} onMap={setMap} onAuto={nothing} feet={{ value: feet, options: [5, 10, 15, 20], onChange: setFeet }} lines={{ ...lines, onChange: change => setLines(old => ({ ...old, ...change })) }} warning={file ? "Выбран файл " + file + ". Стены, туман и высоты прежней карты будут потеряны." : undefined}/>
    <GridPanel {...common} maps={maps} map="cave" busy={{ name: "Очень длинное имя файла с картой подземелья.dd2vtt", percent: 42, onCancel: nothing }} fitting onAuto={nothing} draft={{ onApply: nothing, onReset: nothing }}/>
    <GridPanel {...common} maps={[{ id: "none", name: "Без карты" }, ...maps]} map="none" busy={{ name: "crypt.uvtt", state: "Готовим карту…", onCancel: nothing }} draft={{ blocked: "Поле больше предела. Увеличьте клетку.", onApply: nothing, onReset: nothing }}/>
    <GridPanel {...common} imported="Сетка из UVTT" warning="Стены, туман и высоты прежней карты будут потеряны." lines={{ ...lines, shown: false, onChange: nothing }}/>
  </div>;
}

function Fit() {
  const [at, setAt] = useState({ cell: 60, x: 420, y: 200 });
  const drag = (size: boolean) => (event: { clientX: number; clientY: number }) => {
    const from = { x: event.clientX, y: event.clientY }, start = at, stop = new AbortController();
    window.addEventListener("pointermove", ({ clientX, clientY }) => setAt(size ? { ...start, cell: Math.max(24, start.cell + (clientX - from.x) / 3) } : { ...start, x: start.x + clientX - from.x, y: start.y + clientY - from.y }), stop);
    window.addEventListener("pointerup", () => stop.abort(), stop);
  };
  return <div style={{ position: "relative", height: "100dvh", overflow: "hidden" }}>
    <SceneMini map={{ cols: 16, rows: 9, image: { src: maps[0].src, x: 0, y: 0, w: 16, h: 9 }, dots: [] }}/>
    <FitFrame data-part="frame" {...at} onMoveStart={drag(false)} onSizeStart={drag(true)}/><FitFrame cell={30} x={1000} y={420} onMoveStart={nothing} onSizeStart={nothing}/>
  </div>;
}

const arts = ["beast:wolf", "beast:dire-wolf", "beast:fire-elemental", "badge:fighter", "badge:monk", undefined], colors = ["#9aa7b5", "#d08a5a", "#e07a6a", "#8fc46a", "#62c6d6", "#c08ae6"];
const mobs = (count: number, own: boolean): PaletteMob[] => Array.from({ length: count }, (_, i) => ({ id: (own ? "own" : "srd") + i, name: i === 1 ? "Высокородный хранитель северных врат Эльдрамир Златокудрый" : (own ? "Свой моб " : "Зверь ") + (i + 1), color: colors[i % 6], art: arts[i % 6], cr: own ? "≈ " + (i + 1) : ["1/8", "1/4", "1/2"][i] ?? String(i % 30), own }));
function Palette({ count, own = 0, waves = 0, more }: { count: number; own?: number; waves?: number; more?: number }) {
  const [query, setQuery] = useState(count ? "" : "ыыы"), [brush, setBrush] = useState<string | null>("srd2"), [said, say] = useState("ничего"), [wave, setWave] = useState<string | null>(waves ? "w1" : null);
  const [list, setList] = useState<readonly WaveView[]>(() => Array.from({ length: waves }, (_, i) => ({ id: "w" + i, number: i + 1, round: i % 2 ? 3 + i : null, count: i * 3 })));
  const [groups] = useState(() => [{ name: "Мои", mobs: mobs(own, true) }, { name: "Бестиарий", mobs: mobs(count - own, false) }]);
  const found = groups.map(group => ({ ...group, mobs: group.mobs.filter(({ name }) => name.toLowerCase().includes(query.toLowerCase())) }));
  return <div style={{ display: "grid", gap: 8 }}>
    <SidePanel title="Мобы сцены" onClose={own ? nothing : undefined} style={{ height: 700 }}>
      <WaveTabs data-part="waves" now={7} waves={list} value={wave} onChange={setWave} onAdd={() => { const id = "w" + Date.now(); setList(old => [...old, { id, number: Math.max(0, ...old.map(wave => wave.number)) + 1, round: null, count: 0 }]); setWave(id); }}
        onRound={(id, round) => setList(old => old.map(item => item.id === id ? { ...item, round } : item))} onRemove={id => { setList(old => old.filter(item => item.id !== id)); setWave(null); }}/>
      <MobPalette data-part="palette" query={query} onQuery={setQuery} groups={found} brush={brush} onBrush={id => { setBrush(id); say("кисть " + id); }} onGrab={id => say("тянут " + id)} onInfo={id => say("осмотр " + id)}
        placed={count ? foes.slice(0, own ? 9 : 2) : []} onPlaced={id => say("показан " + id)} more={more}/>
    </SidePanel>
    <output data-part="said">Последнее: {said}</output>
  </div>;
}

function Waves() {
  const one = (n: number, value: string | null, round: number | null = null) => <div key={n + String(value) + round} style={{ width: 284 }}><WaveTabs now={n ? 4 : 0} value={value} onChange={nothing} onAdd={nothing} onRound={nothing} onRemove={nothing}
    waves={Array.from({ length: n }, (_, i) => ({ id: "w" + i, number: i + 1, round: i ? 4 : round, count: i === 2 ? 30 : i }))}/></div>;
  return <div style={page}><Row title="Нет, одна по кнопке, одна на раунде, шесть, шесть и выбрано «Сразу»">{one(0, null)}{one(1, "w0")}{one(1, "w0", 20)}{one(6, "w2")}{one(6, null)}</Row></div>;
}

function Figures() {
  const [hidden, hide] = useState(false), [wave, setWave] = useState(0), [gone, setGone] = useState(false);
  return <div style={page}>
    <Row title="Обычная, скрытая без волн, длинное имя">
      {gone ? <Button onClick={() => setGone(false)}>Вернуть</Button> : <FigureBar data-part="bar" name="Лютый волк 2" hidden={hidden} onHidden={hide} onCopy={nothing} wave={{ name: wave ? String(wave) : "Сразу", onNext: () => setWave((wave + 1) % 3) }} onInfo={nothing} onRemove={() => setGone(true)}/>}
      <FigureBar name="Волк" hidden onHidden={nothing} onInfo={nothing} onRemove={nothing}/>
      <FigureBar name={long} hidden={false} onHidden={nothing} onCopy={nothing} onInfo={nothing} onRemove={nothing}/>
    </Row>
  </div>;
}

const both = ["gm", "tablet"] as const;
export const cases: readonly Case[] = [
  { id: "scenes-0", title: "Сцен нет", on: both, summary: "Вкладки ходят стрелками, Home и End и сразу выбирают.", render: () => <Scenes count={0}/> },
  { id: "scenes-1", title: "Одна сцена, идёт бой", on: both, summary: "Рамка и слово «Идёт бой», кнопка «Продолжить», вместо показа «На экранах».", render: () => <Scenes count={1}/> },
  { id: "scenes-3", title: "Три сцены", on: both, summary: "Идёт, черновик с длинным именем и девятью видами врагов, проведённая приглушена.", render: () => <Scenes count={3}/> },
  { id: "scenes-30", title: "Тридцать сцен", on: both, summary: "Плитки ровные при карте любой формы. Без врагов сказано словом. Удаление переспрашивает.", render: () => <Scenes count={30}/> },
  {
    id: "difficulty", title: "Сложность и миниатюры", on: both, summary: "Пять уровней различаются словом, цветом и длиной. Пороги видны и на заполненной полосе. Волны строками.",
    render: () => <div style={page}>
      <Row title="Уровни">{levels.map(value => <div key={value.level} style={{ width: 160 }}><DifficultyMeter value={value}/></div>)}<DifficultyMeter/></Row>
      <Row title="С волнами"><div style={{ width: 240 }}><DifficultyMeter value={levels[2]} waves={[1, 4, 0].map((n, i) => ({ name: "Волна " + (i + 1), value: levels[n] }))}/></div></Row>
      <Row title="Поле 16 × 9, без картинки, высокое">{[field(0), field(3), field(1, 10, 20)].map((map, i) => <div key={i} style={{ width: 240 }}><SceneMini map={map}/></div>)}</Row>
    </div>,
  },
  { id: "bar", title: "Шапка редактора", on: both, summary: "Одна строка на 1366. Длинное имя сжимается, Enter и уход из поля записывают, пустое возвращает прежнее.", render: () => <Bars/> },
  { id: "brush", title: "Туман, местность, зона, укрытия", on: both, summary: "Черновик в нижней части, без изменений «Применить» заперта. Цвет у каждой кисти свой.", render: () => <Brushes/> },
  { id: "walls", title: "Стены", on: both, summary: "Стрелки ходят по отрезкам, дверь открывается, ломаная с одной вершиной не завершается.", render: () => <Walls/> },
  { id: "height", title: "Высота", on: both, summary: "Виды края различаются рисунком линии, штрихи уступа смотрят вниз.", render: () => <div style={{ ...page, ...line }}><Heights zones={[-10, 5, 10, 20, 120]}/><Heights zones={[]} first="polygon"/><Heights zones={[15]} first="edge"/></div> },
  { id: "grid", title: "Карта и сетка", on: both, summary: "Файл выбирается и перетаскивается на плитку. Сетка из UVTT не двигается.", render: () => <Grids/> },
  { id: "fit", title: "Рамка подгонки", on: both, summary: "Тянется за середину, угол меняет размер.", render: () => <Fit/> },
  { id: "palette", title: "Палитра мобов", on: both, summary: "Колонка прокручивается сама, поиск остаётся сверху. Нажатие берёт кисть, перетаскивание отдаёт моба карте.", render: () => <div style={{ ...page, ...line }}><Palette count={0}/><Palette count={40} own={6} waves={2}/><Palette count={300} more={214}/></div> },
  { id: "waves", title: "Волны", on: both, summary: "Шесть волн переносятся на вторую строку, раунд от 2 до 20.", render: () => <Waves/> },
  { id: "figure", title: "Панель фигуры", on: both, summary: "Глаз закрыт у скрытой. Подсказки с клавишами H и Del.", render: () => <Figures/> },
];