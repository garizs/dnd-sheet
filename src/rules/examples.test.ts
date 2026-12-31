import { arena } from '@garizs/dnd-core/engine/arena';
import { actor, type World, type Question, type Answer } from '@garizs/dnd-core/engine/world';
import { Pause, Run, normalizeRoll } from '@garizs/dnd-core/engine/runtime';
import { seed } from '@garizs/dnd-core/engine/frame';
import { check } from '@garizs/dnd-core/engine/checks';
import { perform } from '@garizs/dnd-core/engine/steps';

import { attack, save, test, d, sum, half, damage, abilities, damages, type Mod } from '@garizs/dnd-core/skills/kit/index';
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { examples, scene as example, type Example, type Faces, type Laid } from "@garizs/dnd-core/data/examples";
import { condition } from "@garizs/dnd-core/active";
import { rollFaces } from "@garizs/dnd-core/plan";
import { useStore } from "../state/store";
import { rollCheck, rollDamage } from "../ui/roll";
import { blankCharacter, type Character } from "./character";
import { advanceTime, setManualCondition } from "./vitals";
import { derive } from "./derive";
import { spendResources } from "./resources";
import { parseDice } from "./dice";
import { endReceived, receivedEffects } from "./heroEffects";
import { sheetBook } from "./sheetBook";
import { adventurer, field, oldMark } from "../test/round";
import { play } from "../test/play";

const book = sheetBook();
/* Общие примеры из Core (data/examples.ts) в листе: те же данные играют Core и сервер стола. Карты и чужого хода в листе нет, поэтому
 * сцены с картой он пропускает, это записано у каждой в in. Действия существ пропускает тоже: мобов в листе нет. */
type Of<K extends Example["kind"]> = Extract<Example, { kind: K }>;
/** Чего в листе проверить нечем: сцены на карте и удары существ. */
const apart = (one: Example) => one.kind === "scene" && !one.in.includes("sheet") || one.kind === "cast" && "creature" in one.by;
const each = <K extends Example["kind"]>(kind: K, run: (one: Of<K>) => void) => describe(kind, () => { for (const one of examples) if (one.kind === kind && !apart(one)) it(`${one.id}. ${one.title}`, () => run(one as Of<K>)); });

const state = useStore.getState, saved = useStore.getState();
function hero(change?: (c: Character) => void) {
  const c = blankCharacter();
  Object.assign(c, { created: true, classes: [{ classId: "monk", subclassId: null, level: 5, hpRolls: [] }] });
  c.hp.current = 30;
  change?.(c);
  useStore.setState({ chars: { [c.id]: c }, currentId: c.id, history: [], lastRoll: null, physicalPrompt: null, physicalDice: true, rollMode: "normal" });
  return c;
}
beforeEach(() => { hero(); });
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ ...saved, lastRoll: null, physicalPrompt: null }); });

function trial<T>(world: World, faces: Faces, op: (r: Run) => T) {
  const d20 = [...faces.d20 ?? []], other = [...faces.other ?? []];
  const face = (sides: number) => {
    const list = sides === 20 ? d20 : other;
    expect(list.length, "к" + sides).toBeGreaterThan(0);
    return list.shift()!;
  };
  const answers: Record<string, Answer> = {}, offers: string[] = [];
  let asked: Extract<Question, { kind:'roll' }> | undefined;
  for (let i = 0; i < 50; i++) {
    const r = new Run(world, answers);
    try {
      const result = op(r);
      expect([d20, other]).toEqual([[], []]);
      return { result, r, offers, asked };
    } catch (e) {
      if (!(e instanceof Pause)) throw e;
      const q = e.questions[0]!;
      if (q.kind === 'roll') {
        if (q.sides === 20) asked = q;
        answers[q.key] = q.plan ? {by:"hand",faces:rollFaces(q.plan,face)} : Array.from({ length:q.count }, () => face(q.sides));
      } else if ('options' in q && q.min === 0) {
        if (!offers.includes(q.title)) offers.push(q.title);
        answers[q.key] = [];
      } else throw Error(q.title);
    }
  }
  throw Error('Вопрос повторился');
}

function give(c: Character, m: Laid) {
  if (m.state) return setManualCondition(c,m.state,true);
  // В переносимом файле входящее наложение указывает эффект цели.
  // У самого заклинателя той же магией может держаться вторая запись.
  const mark = oldMark(m.spell!);
  ((c.vitals ??= {}).active ??= []).push({ ...mark, key:m.spell!, from:m.from, on:c.id,
    uid:mark.uid + "/" + m.from, chosen:m.chosen });
}
it("E-1 и E-3. Кнопка броска собирает к20 и изменения из листа ровно по одному разу", () => {
  for (const key of ["E-1","E-3"]) {
    const one = examples.find(e=>e.id===key)!;
    if(one.kind!=="roll") throw new Error(key);
    const c=hero();
    for (const m of one.on ?? []) give(c,m);
    rollCheck(one.title,{value:one.bonus,parts:[{label:"Свой",value:one.bonus}]},
      {context:{kind:"attack",character:c,sheet:derive(c),ability:one.ability}});
    const prompt=state().physicalPrompt!;
    expect(prompt.plan?.groups[0]?.flat).toBe(one.bonus);
    expect(prompt.plan?.groups[0]?.dice.map(d=>d.d)).toEqual([20,...one.faces.other!.map(()=>4)]);
    prompt.onRoll!({by:"hand",faces:[...one.faces.d20!,...one.faces.other!]});
    expect(state().lastRoll!.total).toBe(one.total);
  }
});

each("roll", one => {
  const c = hero(x=>{ x.classes[0]!.classId = 'cleric'; });
  for (const m of one.on ?? []) give(c,m);
  const { ability, bonus, roll } = one;
  const total = (faces: Faces) => {
    const { world:w, self, other } = field(c);
    const me = w.state.actors[self]!, target = w.state.actors[other]!;
    me.skills[ability] = me.saves[ability] = bonus;
    if (one.ac) target.ac = one.ac;
    if (one.critFrom === 19) me.known.push("skill:improved-critical");
    const a = abilities[ability];
    return trial(w, faces, r => roll === "attack" ? check(seed(r,self,other),attack("melee","weapon",{total:bonus}))
      : roll === "check" ? check(seed(r,self),test(a,10))
      : check(seed(r,other,self),save(a,10)));
  };
  const { result, asked, offers } = total(one.faces);
  expect([result.total, asked?.plan?.mode]).toEqual([one.total, one.mode ?? "normal"]);
  if (one.offers) expect(offers).toEqual(one.offers);
  if (one.refused) expect(normalizeRoll(asked!, {by:"self",totals:[one.refused.said]}))
    .toEqual({bad:{min:one.refused.min, max:one.refused.max}});
  if (one.hit) expect(result.crit ? "crit" : result.pass ? "hit" : "miss").toBe(one.hit);
  if (one.then) {
    for (const e of receivedEffects(c)) if (e.from === one.then.without) endReceived(c, e.uid);
    expect(total(one.then.faces).result.total).toBe(one.then.total);
  }
});
function formula(s: string) {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(s);
  if (!m) throw Error(s);
  const dice = d(Number(m[1]), Number(m[2]));
  return m[3] ? sum(dice, Number(m[3])) : dice;
}

each("damage", one => {
  const [first, ...rest] = one.parts, faces = [...one.faces];
  useStore.setState({ physicalDice: false });
  // Кости листа: грань считается от случайного числа и величины кости.
  const sides = one.parts.flatMap(({ dice }) => parseDice(dice).dice.flatMap(({ n, d }) => Array<number>(n * (one.crit ? 2 : 1)).fill(d)));
  vi.spyOn(crypto, "getRandomValues").mockImplementation(a => { (a as unknown as Uint32Array)[0] = Math.floor((faces.shift()! - .5) / sides.shift()! * 2 ** 32); return a; });
  rollDamage(one.title, parseDice(first.dice), { damageType: first.type, crit: one.crit, extraDamage: rest.map(({ dice, type }) => ({ label: type, type, expr: parseDice(dice) })) });
  expect([faces, sides]).toEqual([[], []]);
  const { groups, total } = state().lastRoll!, parts = groups?.length ? groups.map(g => ({ type: g.type!, amount: g.total })) : [{ type: first.type as string, amount: total }];
  expect(parts).toHaveLength(one.parts.length);
  const guards = Object.entries(one.guard ?? {}).flatMap(([type, list]) => list!.map((how): Mod =>
    ({ m: 'guard', how, to: [damages[type as keyof typeof damages]] })));
  const target = actor('b', { species:'mob:trial', hp:100, maxHp:100, ac:10, position:{x:1,y:0} });
  const w = arena(book.extend([{ ...target, species:target.species!, guards, parts:[] }]), [actor('a'), target]);
  const { r } = trial(w, { d20: [one.crit ? 20 : 15], other: one.faces }, r =>
    perform(seed(r, 'a'), ['b'], { check: attack('melee','weapon',{total:9}), do:one.parts.map(p => damage(formula(p.dice), damages[p.type])) }));
  const pieces = r.notices.filter(n => n.kind === 'damage').map(n => ({ type:n.damageType, amount:n.amount }));
  expect(parts.reduce((n,p)=>n+p.amount,0)).toBe(total);
  expect([pieces, 100 - r.actor('b').hp]).toEqual([one.dealt, one.total]);
});

each('area', one => {
  const targets = one.saves.map(({ bonus }, i) => actor(String(i), { hp:100, maxHp:100, saves:{ [one.ability]:bonus } }));
  const w = arena(book, [actor('a'), ...targets]), n = formula(one.dice), type = damages[one.type];
  const { r } = trial(w, { d20:one.saves.map(t => t.d20), other:one.faces }, r =>
    perform(seed(r, 'a'), targets.map(u => u.id), { check:save(abilities[one.ability],one.dc), do:[damage(n,type)], orElse:[damage(half(n),type)] }));
  expect(targets.map(u => 100-r.actor(u.id).hp)).toEqual(one.dealt);
});

each("life", one => {
  const c = hero(x => { x.hp.maxOverride = one.max; x.hp.current = one.current; x.deathSaves = { ok: one.ok ?? 0, fail: one.fail ?? 0 }; if (!one.current) x.conditions.push("prone", "unconscious"); }), sheet = derive(c);
  expect(sheet.hpMax.value).toBe(one.max);
  for (const step of one.steps) {
    const change = "hurt" in step ? { op:"damage", n:step.hurt, critical:step.crit } as const
      : "heal" in step ? { op:"heal", n:step.heal } as const : { op:"deathSave" } as const;
    const result = play(c,{type:"manual",actor:"self",change},
      q=>"death" in step && q.kind==="roll" ? [step.death] : undefined);
    expect(result.done, !result.done ? result.reason : "").toBe(true);
    const { after } = step;
    expect([c.hp.current, !!c.personal?.state?.actors.self?.dead]).toEqual([after.current, !!after.dead]);
    if (after.prone) expect(c.conditions).toContain("prone");
    if (!after.dead) expect([c.deathSaves.ok,c.deathSaves.fail]).toEqual([after.ok??0,after.fail??0]);
  }
});

each("stat", one => {
  // Свой КД у героя листа другой: сверяется прибавка. Скорость та же, 30 футов.
  const c = hero(), seen = () => { const { ac, speed } = derive(c); return { ac: ac.value - own, speed: speed.value }; }, own = derive(c).ac.value;
  c.classes[0]!.classId = "cleric";
  const base = derive(c), from = (after: { ac?: number; speed?: number }) => ({ ac: after.ac! - one.ac, speed: after.speed! });
  expect(base.speed.value).toBe(one.speed);
  const bare = base.ac.value - own;
  for (const m of one.on) give(c,m);
  expect({ ...seen(), ac: seen().ac - bare }).toEqual(from(one.after));
  if (!one.then) return;
  for (const e of receivedEffects(c)) if (e.from === one.then.without) endReceived(c, e.uid);
  expect({ ...seen(), ac: seen().ac - bare }).toEqual(from(one.then.after));
});

const scenes: Record<string, () => void> = {
  "M-14"() {
    const {given, after, faces}=example("M-14"), c=adventurer("cleric",5,null,["bless"]);
    c.hp.maxOverride=c.hp.current=60;
    c.base.con=10;
    const f=field(c);
    f.use("bless",{targets:[f.other],slot:1},q=>q.kind==="choose" ? q.options[0]?.id : undefined);
    const out=f.act({type:"manual",actor:f.self,change:{op:"damage",n:given.damage!}},
      q=>q.kind==="roll" ? [...faces] : undefined);
    expect(out.rolls.find(q=>q.sides===20)?.dc).toBe(after.dc);
    expect(out.notices.find(n=>n.kind==="roll" && n.purpose==="save")?.total).toBe(given.total);
    expect(+!!out.hero.focus).toBe(after.kept);
  },
  "M-16"() {
    const { given, after } = example("M-16");
    const c = hero(), since = { round: 0, turn: c.id, n: 0 };
    c.conditions = ["poisoned"];
    c.vitals = { active: [
      { ...condition("poisoned", [{ rounds: given.rounds!, edge: { of: "source", at: "turnStart" } }]), uid: "first", from: "Орк", on: c.id, power: 1, since },
      { ...condition("poisoned", [{ minutes: given.minutes! }]), uid: "second", from: "Мира", on: c.id, power: 1, since },
    ] };
    advanceTime(c, given.rounds! * 6);
    expect(receivedEffects(c)).toHaveLength(Number(after.left));
    expect(c.conditions).toEqual(["poisoned"]);
    advanceTime(c, given.minutes! * 60 - given.rounds! * 6);
    expect(receivedEffects(c)).toEqual([]);
    expect(c.conditions).toEqual([]);
  },
  "C-5"() {
    const { given, after } = example("C-5"), c = hero(x => {
      x.classes[0]!.level = given.max!;
      x.used.ki = given.used!;
    });
    const pay = () => spendResources(c, derive(c), { ki: given.cost! });
    expect(pay()).toBe(true);
    expect(c.used.ki).toBe(after.used);
    expect(pay()).toBe(false);
    expect(c.used.ki).toBe(after.used);
  },
  "M-21"() {
    const {given,after,faces}=example("M-21");
    for (const slot of [given.slot!, given.against!]) {
      const c=adventurer("wizard",9,"evocation",["counterspell"]);
      c.base.int=10;
      const f=field(c), other=f.world.state.actors[f.other]!;
      other.known.push("spell:magic-missile");
      other.magic={"spell:magic-missile":[{id:"wizard",cls:"wizard",ability:"int"}]};
      other.slots[given.against!]=1;
      f.world.state.clock.current=f.other;
      const out=f.act({type:"use",actor:f.other,skill:"spell:magic-missile",part:0,slot:given.against,
        targets:Array(given.against!+2).fill(f.self)},q=>{
        if (q.kind==="reaction" && q.source==="spell:counterspell")
          return q.options.find(o=>o.costs?.some(d=>d.level===slot))!.id;
        if (q.kind==="roll"&& q.sides===20) return [...faces];
      });
      const thrown=out.notices.find(n=>n.kind==="roll" && n.purpose==="check");
      if (slot===given.slot) {
        expect(thrown?.total).toBe(given.total);
        expect(+(thrown!.total! >= Number(after.dc))).toBe(after.stopped);
      } else expect(thrown).toBeUndefined();
      expect(+!out.notices.some(n=>n.kind==="damage")).toBe(slot===given.slot ? after.stopped : 1);
    }
  },
  "M-17"() {
    const { given,after }=example("M-17");
    const c=adventurer("wizard",5,"evocation",["shield"]), own=derive(c).ac.value;
    give(c,{spell:"shield",from:c.id});
    const ac=derive(c).ac.value-own+given.ac!;
    expect([ac,[given.first!,given.second!].filter(x=>x>=ac).length]).toEqual([after.ac,after.hits]);
    const f=field(c);
    f.act({type:"next",actor:f.self});
    f.act({type:"next",actor:f.other});
    expect(f.world.state.active.some(a=>a.origin==="spell:shield")).toBe(false);
  },
};
each("scene", one => { expect(Object.keys(scenes)).toContain(one.id); scenes[one.id]!(); });
