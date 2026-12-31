import { rollFaces } from "@garizs/dnd-core/plan";
import { cards, type Card } from "@garizs/dnd-core/engine/forecast";
import type { Answer, Command, Question, Use } from "@garizs/dnd-core/engine/world";
import type { Character } from "../rules/character";
import { derive } from "../rules/derive";
import { decide, ownFight } from "../table/personalFight";

/** Вопросы и цены выдаёт настоящая книга. Фиксируем только выбор игрока и грани костей. */
export function view(c: Character) {
  return ownFight(c, derive(c));
}
export function offers(c: Character, outside = false) {
  const { world, self, available } = view(c);
  return available ? cards(world, self, outside) : [];
}
export function standard(q: Question): Answer {
  if (q.kind === "roll") return q.plan ? { by: "hand", faces: rollFaces(q.plan, d => Math.ceil(d / 2)) }
    : Array.from({ length: q.count }, () => Math.ceil(q.sides / 2));
  if (q.kind === "point") return { x: q.from.x + 1, y: q.from.y };
  if (q.kind === "number") return q.min;
  if (!q.min) return [];
  if (!q.options.length) throw new Error("Нет вариантов для " + q.title);
  return q.max === 1 ? q.options[0].id : q.options.slice(0, q.min).map(x => x.id);
}
export type Choose = (q: Question) => Answer | undefined;
export function play(c: Character, command: Command, choose?: Choose) {
  const game = view(c), questions: Question[] = [], answers: Record<string, Answer> = {};
  for (let n = 0; n < 64; n++) {
    const out = game.play(command, answers);
    if (out.kind === "invalid") return { done: false, questions, reason: out.reason } as const;
    if (out.kind === "done") {
      const problem = decide(c, command, answers);
      if (problem) throw new Error(problem);
      return { done: true, questions, notices: out.carry.notices ?? [] } as const;
    }
    for (const q of out.questions) {
      if (Object.hasOwn(answers, q.key)) throw new Error("Повторный вопрос " + q.key);
      questions.push(q);
      answers[q.key] = choose?.(q) ?? standard(q);
    }
  }
  throw new Error("Действие не завершилось");
}
export function enter(c: Character) {
  if (!c.fight) return play(c, { type: "start", actor: "self" }).done;
  return true;
}
export function use(c: Character, card: Card, pick: Partial<Use> = {}, choose?: Choose) {
  const cmd = { ...card.command, ...pick };
  if (!cmd.targets && card.aim.kind === "target" && card.aim.targets?.length === 1) cmd.targets = [...card.aim.targets];
  return play(c, cmd, choose);
}
