import { Button } from "@garizs/dnd-ui/Button";
import { EffectPile, FreePad } from "@garizs/dnd-ui/Moments";
import type { EffectView, Hand, PromptAnswer } from "@garizs/dnd-ui/play";
import type { PlayBattleProps, PlayMode } from "@garizs/dnd-ui/PlayBattle";
import { CheckRequest } from "@garizs/dnd-ui/Prompt";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { people, type PlayExample } from "../stage";
import { Battle } from "./battle";

export const group = { order: 6, title: "Телефон стоя" };

const nothing = () => {};
const effects = (count: number): EffectView[] => Array.from({ length: count }, (_, i) => ({ key: "e" + i, art: ["spell:bless", "condition:poisoned", "spell:web"][i % 3]!, name: "Эффект " + (i + 1), what: "", tone: (["good", "bad", "own"] as const)[i % 3]! }));
const signs = (count: number) => <><EffectPile effects={effects(count)} onTap={nothing}/>
  <Button className="play-table-home" aria-label="К герою" style={{ width: 44, height: 44 }}><SystemSymbol id="system:focus-2" size={22}/></Button></>;
const calm = (hand: Hand = "right", hide = true): PlayMode => ({ kind: "custom", content: <FreePad hand={hand} onSheet={nothing} onItems={nothing} onActs={nothing} onHide={hide ? nothing : undefined} onCheck={nothing}/> });
const answers = (count: number): PromptAnswer[] => Array.from({ length: count }, (_, i) => ({ key: "a" + i, label: ["Щит", "Поглощение стихий", "Парирование", "Неуловимый уход", "Режущее слово", "Адское возмездие"][i % 6]! + (i > 5 ? " " + i : ""),
  art: ["spell:shield", "spell:absorb-elements", "feature:maneuver-parry", "feature:base:dodge", "spell:vicious-mockery", "spell:hellish-rebuke"][i % 6]!, reaction: true }));
const asks = (count: number): PlayMode => ({ kind: "ask", ask: { question: { kind: "hit", total: 16, ac: 13 }, decline: { label: "Принять удар" }, answers: answers(count), onAnswer: nothing } });
const roll: PlayBattleProps["roll"] = { roll: { label: "Огненный шар", dice: "8к6", total: 131, damageType: "fire", parts: [{ label: "8к6", value: 131 }], faces: [4, 6, 1, 3, 5, 2, 6, 4].map(v => ({ d: 6, v })) }, animate: false, landed: true, land: nothing };
const health = { ...people.mira, name: "Максимилиан Ветреный-Каменный", health: { kind: "exact" as const, current: 121, max: 144, temp: 15 }, ac: 13, onClick: nothing };

const example = (id: string, title: string, about: string, more: Partial<PlayBattleProps>, start: "turn" | "aim" = "turn"): PlayExample =>
  ({ id, title, about, view: () => <Battle start={start} more={{ upright: true, queue: undefined, move: undefined, effects: signs(1), hero: health, ...more }}/> });
/** Очередь боя остаётся: вопрос приходит и в чужой ход. */
const asked = (id: string, title: string, about: string, mode: PlayMode, more: Partial<PlayBattleProps> = {}): PlayExample =>
  ({ id, title, about, view: () => <Battle start="ask" more={{ upright: true, effects: signs(3), hero: health, ...more, mode }}/> });
export const examples: PlayExample[] = [
  example("free", "Мирная сцена", "Большая кнопка под пальцем, остальные вдоль края.", { mode: calm() }),
  example("free-left", "Мирная сцена, левша", "То же слева.", { mode: calm("left"), hand: "left" }),
  example("free-many", "Двенадцать эффектов и отказ", "Стопка и отказ стола не ложатся на портрет.", { mode: calm(), effects: signs(12), notice: "Нет связи. Подключаемся снова, пока можно только смотреть." }),
  example("free-roll", "Бросок на мирной сцене", "Кости лежат над кнопками.", { mode: calm(), roll }),
  example("acts", "Действия открыты", "Дуга и страницы рядом, закрывается справа вверху.", { mode: { kind: "turn", ready: false, onClose: nothing } }),
  example("aim", "Прицел на мирной сцене", "Плашка над кнопками.", {}, "aim"),
  asked("ask", "Вопрос, один ответ", "Отвечает, не поворачивая телефон.", asks(1), { roll }),
  asked("ask-three", "Вопрос, три ответа", "Плашка поднялась над дугой.", asks(3)),
  asked("ask-six", "Вопрос, шесть ответов", "Вся дуга занята.", asks(6)),
  asked("ask-list", "Вопрос списком", "Имена столбцами между очередью и плашкой.", asks(24)),
  asked("check", "Проверка от мастера", "Имя проверки, бонус и бросок.", { kind: "custom", asks: true, content: <CheckRequest name="Уход за животными" bonus={12} onRoll={nothing} onLater={nothing}/> }),
];
