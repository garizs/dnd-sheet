import { expect, it } from "vitest";
import { resolve } from "@garizs/dnd-core/engine/battle";
import { adventurer, field, take } from "../test/round";

const armed = () => field(adventurer("fighter",5,"champion"));
const punch={weapon:"unarmed-strike",targets:["other"]};

it("PHB 189–190. Действие, бонус и реакция тратятся независимо до начала своего хода",()=>{
  const f=armed();
  for (const what of ["bonus","action","reaction"] as const) {
    const cmd={type:"manual",actor:f.self,change:{op:"pay",what}} as const;
    const before=f.world.state.actors.self!.turn;
    const out=f.act(cmd);
    expect(out.hero.turn[what]).toBe(0);
    for (const k of ["action","bonus","reaction"] as const) if (what!==k) expect(out.hero.turn[k]).toBe(before[k]);
    expect(()=>f.act(cmd)).toThrow();
  }
  f.act({type:"next",actor:f.self});
  expect(f.world.state.actors.self!.turn.reaction).toBe(0);
  const renewed=f.act({type:"next",actor:f.other});
  expect(renewed.hero.turn).toMatchObject({action:1,bonus:1,reaction:1});
});

it("PHB 72. Всплеск даёт одно действие после пары атак, Рывок его тратит",()=>{
  const f=armed();
  const initial=f.world.state;
  const card=f.menu().find(k=>k.art==="strike" && k.command.weapon===punch.weapon)!;
  expect(resolve(f.world,{...card.command,...punch}).kind).toBe("ask");
  expect(initial.actors.self!.turn).toMatchObject({action:1,attacks:0});
  expect(f.use("strike",punch,take()).hero.turn).toMatchObject({action:0,attacks:1});
  expect(f.use("strike",punch,take()).hero.turn).toMatchObject({action:0,attacks:0});
  expect(f.use("action-surge-1-use").hero.turn.action).toBe(1);
  expect(f.use("dash").hero.turn.action).toBe(0);
  expect(()=>f.use("dash")).toThrow();
  expect(()=>f.use("action-surge-1-use")).toThrow();
});

it("PHB 192. После Уклонения отказ в атаке не добавляет ударов",()=>{
  const f=armed();
  const first=f.menu().find(k=>k.command.weapon===punch.weapon)!;
  f.use("dodge");
  const before=structuredClone(f.world.state);
  expect(()=>f.act({...first.command,...punch})).toThrow();
  expect(f.world.state).toEqual(before);
  expect(before.actors.self!.turn).toMatchObject({action:0,attacks:0});
});

it("PHB 78. После потраченного действия Шквал оплачивает оба удара, третьего нет",()=>{
  const f=field(adventurer("monk",3,"open-hand"));
  const used=f.use("strike",punch,take());
  expect(used.hero.turn.action).toBe(0);
  const out=f.use("flurry-of-blows",{},q=>q.kind==="choose" && !q.min?q.options[0].id:take()(q));
  expect(out.rolls.filter(q=>q.purpose==="attack")).toHaveLength(2);
  expect(out.hero.turn).toMatchObject({action:0,attacks:0,bonus:0});
  expect(()=>f.use("strike",punch)).toThrow();
});
