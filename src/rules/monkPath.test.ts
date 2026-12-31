import { expect, it } from "vitest";
import { value } from "@garizs/dnd-core/engine/value";
import { stats } from "@garizs/dnd-core/skills/kit/index";
import { derive } from "./derive";
import { gearItem } from "./itemGear";
import { adventurer, field, take } from "../test/round";

const monk = (path="open-hand", level=5) => adventurer("monk",level,path);
const punch = {weapon:"unarmed-strike", targets:["other"]};
const has = (f:ReturnType<typeof field>, id:string) => f.menu().some(c=>c.art===id && !c.reason);
const strike = (f:ReturnType<typeof field>)=>f.use("strike",punch,take());
const flurry = (f:ReturnType<typeof field>)=>{
  strike(f);
  strike(f);
  expect(has(f,"flurry-of-blows")).toBe(true);
};

it("PHB 78–79. Приём открытой ладони доступен в Шквале, промах не отнимает второй удар",()=>{
  const f=field(monk());
  const initial=strike(f);
  expect(initial.questions.some(q=>q.source==="skill:open-hand-technique")).toBe(false);
  strike(f);
  const hits=[1,18];
  const out=f.use("flurry-of-blows",{},q=>{
    if(q.kind==="choose" && !q.min)return q.options[0].id;
    if(q.kind==="roll" && q.purpose==="attack")return hits.shift();
    if(q.kind==="reaction" && q.source==="skill:open-hand-technique")return q.options[0].id;
    if(q.kind==="choose" && q.options.some(o=>o.id==="option:open-hand-no-reactions"))
      return "option:open-hand-no-reactions";
    return take()(q);
  });
  expect(hits).toEqual([]);
  expect(out.questions.filter(q=>q.source==="skill:open-hand-technique" && q.kind==="reaction")).toHaveLength(1);
  expect(out.target.hp).toBe(82);
  expect(out.hero.stock["pool:ki"]!.used).toBe(1);
  expect(f.world.state.active.some(a=>a.bearer===f.other && a.ref==="effect:open-hand-technique")).toBe(true);
});

it("TCE 48. Ци платят при подтверждении лечения. Бонусная атака открывается после расхода действием",()=>{
  const c=monk();
  c.choices["optional:monk"]=["ki-fueled-attack","quickened-healing"];
  const f=field(c);
  expect(has(f,"ki-fueled-attack")).toBe(false);
  expect(has(f,"quickened-healing")).toBe(true);
  expect(f.world.state.actors.self!.stock["pool:ki"]!.used).toBe(0);
  const heal=f.use("quickened-healing").hero;
  expect([heal.hp,heal.turn.action,heal.stock["pool:ki"]!.used]).toEqual([16,0,2]);
  expect(has(f,"ki-fueled-attack")).toBe(true);
  const result=f.use("ki-fueled-attack",{},take());
  expect([result.target.hp,result.hero.turn.bonus,result.hero.stock["pool:ki"]!.used]).toEqual([94,0,2]);
  expect(has(f,"ki-fueled-attack")).toBe(false);
});

it.each([false,true])("TCE 48. Выбор Фокусировки на цели при промахе и остатке в две ци — %s",enabled=>{
  const c=monk();
  if (enabled) c.choices["optional:monk"]=["focused-aim"];
  c.used.ki=3;
  const f=field(c);
  f.world.state.actors.other!.ac=15;
  const out=f.use("strike",punch,q=>{
    if(q.kind==="roll" && q.purpose==="attack")return 5;
    if(q.kind==="reaction" && q.source==="skill:focused-aim"){
      expect(q.options.map(o=>o.costs?.find(k=>k.kind==="pool")?.count)).toEqual([1,2]);
      return q.options[1].id;
    }
    return take()(q);
  });
  expect(out.questions.some(q=>q.source==="skill:focused-aim")).toBe(enabled);
  expect([out.target.hp,out.hero.stock["pool:ki"]!.used]).toEqual(enabled?[94,5]:[100,3]);
});

it.each([4,6,11])("TCE 50–51. Лечение вместо части Шквала и цена на уровне %i",level=>{
  const f=field(monk("mercy",level));
  if(level===4) strike(f); else flurry(f);
  const result=f.use("flurry-of-blows",{},q=>{
    if(q.kind==="choose" && !q.min)return q.options[0].id;
    if(q.kind==="reaction" && q.source==="skill:mercy-hand-of-healing")return q.options[0].id;
    if(q.kind==="target" && q.options.some(o=>o.id===f.self))return f.self;
    return take()(q);
  });
  const count=level<11?1:2;
  expect(result.rolls.filter(q=>q.purpose==="heal")).toHaveLength(count);
  expect(result.rolls.filter(q=>q.purpose==="attack")).toHaveLength(2-count);
  expect(result.hero.hp).toBe(10+count*(level===4?5:level===6?6:7));
  expect([result.hero.turn.bonus,result.hero.stock["pool:ki"]!.used]).toEqual([0,1]);
});

it.each([true,false])("XGE 41. Парирование кенсэя после безоружного удара, выбранный клинок в руке — %s",held=>{
  const c=monk("kensei");
  const sword=gearItem("longsword");
  sword.equipped=held;
  c.inventory.push(sword);
  c.choices["kensei-melee"]=[sword.uid];
  c.choices["kensei-ranged"]=["longbow"];
  const f=field(c);
  const ac=()=>value(f.world,stats.ac,f.self).value;
  const start=ac()!;
  expect(start).toBe(derive(c).ac.value);
  strike(f);
  expect(ac()).toBe(start+(held ? 2:0));
  f.act({type:"next",actor:f.self}); f.act({type:"next",actor:f.other});
  expect(ac()).toBe(start);
});

it("XGE 43. За одну ци два дополнительных луча, тот же тип урона и кость",()=>{
  const f=field(monk("sun-soul"),5);
  const first=f.use("sun-soul-radiant-sun-bolt",{},take());
  const extra=f.menu().find(k=>k.command.active && !k.reason && k.costs.some(p=>p.kind==="pool"))!;
  expect(extra.costs.find(p=>p.kind==="pool")?.count).toBe(1);
  const pair=f.act({...extra.command,targets:[f.other,f.other]},take());
  expect([...first.rolls,...pair.rolls].filter(q=>q.purpose==="damage").map(q=>q.sides)).toEqual([6,6,6]);
  expect([...first.notices,...pair.notices].filter(n=>n.kind==="damage").map(n=>n.damageType)).toEqual(["radiant","radiant","radiant"]);
  expect([pair.target.hp,pair.hero.stock["pool:ki"]!.used]).toEqual([82,1]);
});

it("PHB 78. Скорость без доспехов. Доспех и щит выключают прибавку",()=>{
  const c=monk();
  expect(derive(c).speed.value).toBe(40);
  for(const id of ["shield","leather-armor"]) {
    c.inventory=[{...gearItem(id),equipped:true}];
    expect(derive(c).speed.value,id).toBe(30);
  }
});

it.each([[1, 14, 5], [1, 1, 1], [2, 14, 0]])("SCAG 130. Касание смерти в %i кл. с МДР %i до поправки расы даёт %i временных хитов",(x,wis,hp)=>{
  const c=monk("long-death",3);
  c.base.wis=wis;
  const knife={...gearItem("dagger"),equipped:true};
  c.inventory.push(knife);
  const f=field(c,x);
  f.world.state.actors[f.other]!.hp=1;
  const hit=f.use("strike",{weapon:knife.uid,part:x===1?0:1,targets:[f.other]},take());
  expect(hit.target.hp).toBe(0);
  expect(hit.hero.temp).toBe(hp);
});

it("К-10, Н-21. Отказ от второго удара оставляет лечение, трату ци и бонусное действие",()=>{
  const f=field(monk("mercy"));
  flurry(f);
  const out=f.use("flurry-of-blows",{},q=>{
    if(q.kind==="reaction" && q.source==="skill:mercy-hand-of-healing") return q.options[0].id;
    if(q.kind==="target" && q.options.some(o=>o.id===f.self))return f.self;
    if(q.kind==="choose" && !q.min)return [];
    return take()(q);
  });
  expect(out.rolls.map(q=>q.purpose)).toEqual(["heal"]);
  expect([out.hero.hp,out.hero.turn.bonus,out.hero.stock["pool:ki"]!.used]).toEqual([16,0,1]);
  expect(has(f,"flurry-of-blows")).toBe(false);
});

it("Н-21. Одно лечение другому, второе себе в том же Шквале",()=>{
  const f=field(monk("mercy",11));
  flurry(f);
  const first=f.world.state.actors.other!.hp;
  const aims=[f.other,f.self];
  const heals=f.use("flurry-of-blows",{},q=>{
    if(q.kind==="reaction" && q.source==="skill:mercy-hand-of-healing") return q.options[0].id;
    if(q.kind==="target")return aims.shift();
    if(q.kind==="choose" && !q.min)return q.options[0].id;
    return take()(q);
  });
  expect(aims).toEqual([]);
  expect(heals.rolls.map(q=>q.purpose)).toEqual(["heal","heal"]);
  expect([heals.hero.hp,heals.target.hp,heals.hero.stock["pool:ki"]!.used]).toEqual([17,first+7,1]);
});
