import { Toast } from "@garizs/dnd-ui/Arc";
import { Button } from "@garizs/dnd-ui/Button";
import { HeroBadge } from "@garizs/dnd-ui/Face";
import { MechanicCard } from "@garizs/dnd-ui/Mechanics";
import { DeathMarks, DownPanel, EffectList, EffectPile, FreePad, InitiativeWait, SkillGrid } from "@garizs/dnd-ui/Moments";
import type { EffectView, SkillView, SpellSetView } from "@garizs/dnd-ui/play";
import { SpellSetCard } from "@garizs/dnd-ui/SpellSetCard";
import { useState, type ComponentProps, type ReactNode } from "react";
import { people, Stage, type PlayExample } from "../stage";

export const group = { order: 6, title: "Вокруг боя" };

const { mira, norin } = people, { name, art, color } = norin;
/** Что произошло, видно и человеку, и сценарию. */
function useLog() {
  const [events, add] = useState<string[]>([]), [toast, show] = useState<string | null>(null);
  return { log(event: string, text = event) { add(all => [...all, event]); show(text); }, view: <><Toast text={toast}/><span hidden data-log={events.join(" ")}/></> };
}

function Down(state: Pick<ComponentProps<typeof DownPanel>, "ok" | "fail" | "fate" | "waiting">) {
  const { log, view } = useLog();
  return <Stage><DownPanel name={name} art={art} color={color} {...state} onRoll={() => log("death", "Спасбросок")}/>{view}</Stage>;
}
const List = ({ children, wide }: { children: ReactNode; wide?: boolean }) => <div className="stand-panel" data-scroll="" style={{ background: "var(--bg)", ...(wide && { width: "min(520px, calc(100% - 24px))", maxWidth: "none" }) }}>{children}</div>;

const web: EffectView = { key: "web", art: "spell:web", name: "Паутина", what: "Держишь концентрацию. Урон может её прервать.", left: "Ещё 9 минут", tone: "own" };
const effects: readonly EffectView[] = [
  { key: "bless", art: "spell:bless", name: "Благословение", what: "+1к4 к броскам атаки и спасброскам", from: name, left: "Ещё 7 ходов", tone: "good" },
  { key: "poisoned", art: "condition:poisoned", name: "Отравление", what: "Помеха на атаки и проверки", from: "Фанатик 2", left: "До конца хода", tone: "bad" }, web,
];
const fury: EffectView = { key: "rage", art: "feature:rage", name: "Ярость", what: "+2 вблизи через СИЛ · преимущество на проверки и спасброски СИЛ", tone: "good", end: "Закончить ярость" };
const many = (count: number) => Array.from({ length: count }, (_, i) => ({ ...effects[i % 3], key: "e" + i, name: effects[i % 3].name + (i > 2 ? " " + (i + 1) : "") }));

function Effects({ list }: { list: readonly EffectView[] }) {
  const [open, show] = useState(false), [shown, change] = useState(list), { log, view } = useLog();
  return <Stage>
    <HeroBadge name={mira.name} art={mira.art} health={{ kind: "exact", current: 21, max: 24 }} ac={15}/>
    <EffectPile effects={shown} onTap={() => show(true)}/>
    <div style={{ position: "absolute", left: 16, top: 90, display: "flex", gap: 16 }}><span><EffectPile effects={shown.slice(0, 1)} onTap={() => show(true)}/></span><span><EffectPile effects={many(8)} onTap={() => show(true)}/></span></div>
    <MechanicCard open={open} onClose={() => show(false)} kind="effect" mode="read" title="Что на мне">
      <EffectList effects={shown} onEnd={key => { change(shown.filter(e => e.key !== key)); log("end:" + key); }}/></MechanicCard>
    {view}
  </Stage>;
}

function Free() {
  const { log, view } = useLog();
  return <Stage><FreePad onSheet={() => log("sheet", "Лист")} onCheck={() => log("check", "Проверка")}/>{view}</Stage>;
}
const skills: readonly SkillView[] = ["Акробатика", "Анализ", "Атлетика", "Внимательность", "Выживание", "Выступление", "Запугивание", "История", "Ловкость рук",
  "Магия", "Медицина", "Обман", "Природа", "Проницательность", "Религия", "Скрытность", "Убеждение", "Уход за животными"]
  .map((name, i) => ({ id: "skill-" + (i + 1), name, bonus: i % 4 === 3 ? 7 : i % 5 - 1, proficient: i % 4 === 3 }));
function Skills() {
  const [open, show] = useState(true), { log, view } = useLog();
  return <Stage>
    <div className="stand-corner"><Button data-open="skills" onClick={() => show(true)}>Проверка</Button></div>
    {open && <SkillGrid skills={skills} onPick={id => log(id)} onClose={() => show(false)}/>}{view}
  </Stage>;
}

const spells = [["bless", "Благословение"], ["bane", "Порча"], ["healing-word", "Лечащее слово"], ["spirit-guardians", "Духовные стражи"], ["revivify", "Возрождение"], ["hold-person", "Удержание личности"]];
const pack = (count: number, off = 0): SpellSetView["spells"] => Array.from({ length: count }, (_, i) => ({ art: "spell:" + spells[i % 6][0], name: spells[i % 6][1],
  state: i < count - off ? "ready" : i === count - 1 ? "missing" : "over" }));
const sets: readonly SpellSetView[] = [
  { key: "boss", name: "Против босса", goal: "Удержать и пережить", limit: 9, spells: pack(6) },
  { key: "crowd", name: "Против толпы", goal: "Стражи и лечение на расстоянии", limit: 9, on: true, spells: pack(9) },
  { key: "social", name: "Социальный", limit: 9, spells: pack(12, 3) },
  { key: "all", name: "Всё сразу", limit: 30, spells: pack(30) },
  { key: "long", name: "Долгий поход через затопленные северные катакомбы", limit: 9, spells: pack(3) },
];
function Sets() {
  const { log, view } = useLog();
  return <Stage><List wide><div style={{ display: "grid", gap: 8 }}>{sets.map((set, i) => <SpellSetCard key={set.key} set={set} use={i === 4 ? "open" : "prepare"}
    onTap={() => log("tap:" + set.key, set.name)} onEdit={i === 4 ? undefined : () => log("edit:" + set.key, "Правка")}/>)}</div></List>{view}</Stage>;
}

const down = (id: string, title: string, about: string, state: ComponentProps<typeof Down>): PlayExample => ({ id, title, about, view: () => <Down {...state}/> });
export const examples: PlayExample[] = [
  down("down", "Ноль хитов", "Один успех и два провала. Одна кнопка.", { ok: 1, fail: 2, fate: "down" }),
  down("waiting", "Ждёшь хода", "Счёт виден, кнопки нет.", { ok: 1, fail: 0, fate: "down", waiting: true }),
  down("stable", "Стабилен", "Счёт обнулён книгой, отметки пустые.", { ok: 3, fail: 1, fate: "stable" }),
  down("dead", "Погиб", "Три провала.", { ok: 1, fail: 3, fate: "dead" }),
  { id: "marks", title: "Отметки трёх размеров", about: "ГМ, телефон, ТВ.", view: () => <Stage><div style={{ position: "absolute", inset: 16, display: "grid", gap: 14, alignContent: "start", justifyItems: "start" }}>
    {(["panel", "phone", "tv"] as const).map(size => <DeathMarks key={size} ok={1} fail={2} size={size} text={name}/>)}<DeathMarks ok={0} fail={0} fate="stable"/></div></Stage> },
  { id: "effects", title: "Что на мне", about: "Стопка из трёх у портрета, ниже из одного и из восьми. Касание открывает список.", view: () => <Effects list={effects}/> },
  { id: "effects-own", title: "Включённое своим умением", about: "Прекращается кнопкой в том же списке.", view: () => <Effects list={[fury, ...effects.slice(1, 2)]}/> },
  { id: "effects-many", title: "Тридцать эффектов", about: "Список прокручивается.", view: () => <Stage><List><EffectList effects={many(30)}/></List></Stage> },
  { id: "effects-light", title: "Эффекты на светлой теме", about: "Тот же список в личном листе и пустой.", light: true, view: () => <Stage><List><EffectList effects={effects} onEnd={() => {}}/><br/><EffectList effects={[]}/></List></Stage> },
  { id: "free", title: "Вне боя", about: "Лист и проверка.", view: Free },
  { id: "skills", title: "Навыки", about: "Восемнадцать кнопок на одном экране.", view: Skills },
  { id: "wait", title: "Ждём остальных", about: "Инициатива брошена.", view: () => <Stage><InitiativeWait/></Stage> },
  { id: "sets", title: "Наборы заклинаний", about: "Обычный, подготовленный, с лишними, тридцать заклинаний, длинное имя.", view: Sets },
  { id: "sets-light", title: "Наборы на светлой теме", about: "Те же карточки в личном листе.", light: true, view: Sets },
];
