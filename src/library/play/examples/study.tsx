import { RollPlate } from "@garizs/dnd-ui/Aim";
import { Button } from "@garizs/dnd-ui/Button";
import type { RollView } from "@garizs/dnd-ui/model";
import type { StudyPart, StudyView, StudyWay } from "@garizs/dnd-ui/play";
import { StudyPanel } from "@garizs/dnd-ui/Study";
import { useState } from "react";
import { people, Stage, type PlayExample } from "../stage";

export const group = { order: 5, title: "Осмотр" };

const { name, art, color } = people.cultist;
const poisoned = { art: "condition:poisoned", title: "Отравлен" };
const ways: readonly StudyWay[] = [
  { key: "lore", name: "История", symbol: "system:book", bonus: 5 },
  { key: "perception", name: "Внимательность", symbol: "system:eye", bonus: 3 },
  { key: "insight", name: "Проницательность", symbol: "system:mood-search", bonus: -1 },
];
const unknown: StudyView = { name, art, color, kind: "Гуманоид", conditions: [poisoned] };
const partial: StudyView = { ...unknown, conditions: [], ac: 17, defence: [{ type: "fire", how: "immune" }, { type: "necrotic", how: "resist" }, { type: "radiant", how: "weak" }] };
const full: StudyView = {
  ...partial, conditions: [poisoned], wound: "Тяжело ранен", mood: "Готов сбежать", hp: { current: 14, max: 33 }, speed: 30,
  stats: ["СИЛ", "ЛОВ", "ТЕЛ", "ИНТ", "МДР", "ХАР"].map((label, i) => ({ label, score: [11, 14, 12, 10, 13, 14][i], save: [0, 2, 1, 0, 3, 2][i] })),
  acts: [
    { key: "dagger", title: "Кинжал ×2", art: "item:dagger", effects: [{ formula: "1к4 + 2", type: "piercing" }], detail: [{ kind: "attack", bonus: 4 }, { kind: "range", text: "20/60 фт" }] },
    { key: "hold", title: "Удержание личности", art: "spell:hold-person", detail: [{ kind: "save", ability: "МДР", dc: 11 }], price: { kind: "slot", level: 2 } },
  ],
  traits: [{ name: "Тёмная преданность", text: "Преимущество на спасброски от очарования и испуга." }],
};
const empty: StudyView = { ...unknown, conditions: [], wound: "Невредим", ac: 10, hp: { current: 4, max: 4 }, speed: 30, stats: full.stats, defence: [], acts: [], traits: [] };
const types = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const long: StudyView = {
  ...full, name: "Верховный хранитель затопленных северных катакомб", defence: types.map((type, i) => ({ type, how: (["immune", "resist", "weak"] as const)[i % 3] })),
  acts: Array.from({ length: 30 }, (_, i) => ({ ...full.acts![i % 2], key: "act" + i, title: full.acts![i % 2].title + ", приём " + (i + 1) })),
};
const lore: RollView = { label: "История", dice: "к20: 12 и 19", total: 24, contextKind: "check", parts: [{ label: "к20", value: 19 }, { label: "Бонус", value: 5 }],
  faces: [{ d: 20, v: 12, dropped: true }, { d: 20, v: 19 }] };

/** Окно открыто сразу. Бросок и закрытие видны сценарию. */
function Look({ study, blocked, waits, fresh, roll }: { study: StudyView; blocked?: string; waits?: boolean; fresh?: readonly StudyPart[]; roll?: RollView }) {
  const [open, show] = useState(true), [rolled, add] = useState<readonly string[]>([]), [taken, take] = useState(false);
  return <Stage>
    <div className="stand-corner" data-rolled={rolled.join(" ")} data-taken={taken || undefined}><Button data-open="study" onClick={() => show(true)}>Осмотреть врага</Button></div>
    {open && <StudyPanel study={study} ways={ways} blocked={blocked} onBlocked={waits ? () => take(true) : undefined} fresh={fresh} onRoll={key => add([...rolled, key])} onClose={() => show(false)}
      outcome={roll && <RollPlate corner roll={roll} animate={false} landed land={() => {}}/>}/>}
  </Stage>;
}

export const examples: PlayExample[] = [
  { id: "unknown", title: "Ничего не известно", about: "Разделы закрыты замками. «Отравлен» видно всем.", view: () => <Look study={unknown}/> },
  { id: "partial", title: "После первого броска", about: "КД и защита проявились.", view: () => <Look study={partial} fresh={["ac", "defence"]}/> },
  { id: "full", title: "Известно всё", about: "Фанатик целиком, намерение назвал ГМ.", view: () => <Look study={full}/> },
  { id: "empty", title: "Известно, что пусто", about: "Защита обычная, действий и особенностей нет. Замков нет.", view: () => <Look study={empty}/> },
  { id: "long", title: "Длинный враг", about: "Имя в 48 знаков, тринадцать видов защиты, тридцать действий.", view: () => <Look study={long}/> },
  { id: "blocked", title: "Не твой ход", about: "Смотреть можно, бросать нельзя.", view: () => <Look study={partial} blocked="Не твой ход"/> },
  { id: "waits", title: "Бросок ждёт", about: "Окно кубиков закрыли без броска. Причина сама кнопка и возвращает к кубикам.", view: () => <Look study={partial} blocked="Бросок ждёт" waits/> },
  { id: "outcome", title: "С броском", about: "Плашка под крестиком, разделы и кнопки открыты.", view: () => <Look study={partial} fresh={["ac", "defence"]} blocked="Действие потрачено" roll={lore}/> },
];
