import type { Beast } from "@garizs/dnd-core/data/beasts";
import { fromHero } from "@garizs/dnd-core/legacy";
import { resolve } from "@garizs/dnd-core/engine/battle";
import { applyChanges } from "@garizs/dnd-core/engine/changes";
import { cards } from "@garizs/dnd-core/engine/forecast";
import { actor, type Answer, type Command, type Question, type Use } from "@garizs/dnd-core/engine/world";
import { standard, view, type Choose } from "./play";
import { sheetBook } from "../rules/sheetBook";
import { blankCharacter, type Character } from "../rules/character";

/** Сохранённый след заклинания из файла v1, без обращения к снятым таблицам. */
export function oldMark(id: string, seconds = 60) {
  const rule = sheetBook().of("spell","spell:" + id);
  if (!rule) throw new Error("Нет записи " + id);
  return fromHero({ id:"self", conditions:[], exhaustion:0,
    effects:[{ id, target:"self", slot:rule.level, remaining:seconds }] })[0]!;
}

/** Полевой пример по данным реального листа. Враг в пяти футах, наводимся
 * только на разрешённое. У каждой команды отдельный набор ответов. */
export function field(c: Character, x = 1) {
  const { world, self, other, available } = view(c);
  if (!available) throw new Error("Уровни 1–12");
  Object.assign(world.state.clock, { current:self, order:[self,other], turn:1, round:1 });
  world.state.actors[other] = actor(other, { hp:100, ac:10, npc:true, position:{x,y:0} });
  const menu = () => cards(world,self);
  function act(cmd: Command, pick?: Choose) {
    const answers: Record<string,Answer> = {}, questions: Question[] = [];
    for (let i=0; i<64; i++) {
      const result = resolve(world,cmd,answers);
      if (result.kind === "invalid") throw new Error(result.reason);
      if (result.kind === "done") {
        world.state = applyChanges(world.state,result.changes);
        const rolls = questions.filter(q => q.kind === "roll");
        return { questions, rolls, notices:result.notices, hero:world.state.actors[self]!, target:world.state.actors[other]! };
      }
      for (const q of result.questions) {
        if (Object.hasOwn(answers,q.key)) throw new Error("Повтор вопроса " + q.title);
        questions.push(q);
        answers[q.key] = pick?.(q) ?? standard(q);
      }
    }
    throw new Error("Команда не завершилась");
  }
  function use(art: string, aim: Partial<Use> = {}, pick?: Choose) {
    const card = menu().find(k => k.art === art && !k.reason &&
      (aim.slot === undefined || k.level === aim.slot) && (aim.magic === undefined || k.command.magic === aim.magic) &&
      (aim.part === undefined || k.command.part === aim.part) && (aim.weapon === undefined || k.command.weapon === aim.weapon));
    if (!card) throw new Error("Нет доступной карточки " + art + " " + JSON.stringify(aim));
    const cmd = { ...card.command, ...aim };
    if (card.aim.kind === "target" && !cmd.targets)
      cmd.targets = [card.aim.targets?.includes(other) ? other : self];
    if (["point","area"].includes(card.aim.kind) && !cmd.point && !card.aim.fromSelf)
      cmd.point = { ...world.state.actors[other]!.position };
    return act(cmd,pick);
  }
  return { self, other, world, menu, use, act };
}

export function archivedForm(c: Character, b: Beast, worn = false) {
  (c.vitals ??= {}).form = { id: b.id, name: b.name, max: b.hp, current: b.hp, ac: b.ac, remaining: 3600,
    merged: worn ? [] : c.inventory.filter(i => i.equipped).map(i => i.uid) };
}

/** Выбираем заклинание в настоящем списке и применяем. Формулы или
 * шаблоны бросков из каталога не участвуют в проверке результата. */
export function castAt(c:Character, id:string, slot:number, aim:Partial<Use>={}, x=7) {
  const classId=c.classes[0].classId;
  const game = field({...c,spells:[...c.spells.filter(s=>s.id!==id),{id,classId,prepared:true}]},x);
  const result = game.use(id,{ ...aim,slot },q => {
    if (q.kind==="reaction" && q.source==="skill:empowered-evocation") return q.options[0].id;
    if (q.kind==="roll") return q.sides===20 ? q.purpose==="attack" ? 15 : 2 : Array(q.count).fill(3);
  });
  return { ...result, game, hits:result.notices.filter(n=>n.kind==="damage" && n.to===game.other),
    damage:result.rolls.filter(q=>q.purpose==="damage"), heals:result.notices.filter(n=>n.kind==="heal") };
}

/** Персонаж из листа с заполненными характеристиками и приготовленными заклинаниями. */
export function adventurer(classId:string, level:number, subclassId:string|null=null, spells:string[]=[]): Character {
  const c = blankCharacter();
  c.raceId = "human";
  c.classes = [{classId,level,subclassId,hpRolls:[]}];
  c.base = { str:14, dex:16, con:13, int:16, wis:15, cha:16 };
  c.hp.current = 10;
  c.spells = spells.map(id=>({id,classId,prepared:true}));
  return c;
}

export const take = (...sources:string[]): Choose => q => {
  if (q.kind==="roll" && q.sides===20) return q.purpose==="save"?2:16;
  if (q.kind==="reaction" && sources.some(s=>q.source==="skill:"+s || q.source==="spell:"+s)) return q.options[0].id;
  if (q.kind==="target" && "options" in q && q.options.some(o=>o.id==="other")) return "other";
};
