import { expect, it } from "vitest";
import { heroAfter } from "@garizs/dnd-core/engine/hero";
import { heroProfile } from "../table/profile";
import { value, statSpeed } from "@garizs/dnd-core/engine/value";
import { adventurer, field, take } from "../test/round";
import { gearItem } from "./itemGear";
const rogue = (path:string,level=5)=>adventurer("rogue",level,path);

it("TCE 62. Прицеливание до первого шага, преимущество у одной атаки, запрет шага до конца хода",()=>{
  const c=rogue("thief");
  c.choices["optional:rogue"]=["steady-aim"];
  const f=field(c);
  const speed=()=>value(f.world,statSpeed("walk"),f.self).value;
  const aim=f.menu().find(k=>k.art==="steady-aim" && !k.reason)!;
  expect(speed()).toBe(30);
  const me=f.world.state.actors[f.self]!;
  me.turn.moved=5;
  expect(()=>f.act(aim.command)).toThrow();
  expect(me.turn.bonus).toBe(1);
  me.turn.moved=0;
  expect(f.act(aim.command).hero.turn.bonus).toBe(0);
  expect(speed()).toBe(0);
  const hit=f.use("strike",{weapon:"unarmed-strike",targets:[f.other]},q=>
    q.kind==="roll" && q.purpose==="attack" ? [16,10]:take()(q));
  expect(hit.rolls[0].plan?.mode).toBe("advantage");
  expect(f.world.state.active.some(a=>a.ref==="effect:steady-aim")).toBe(false);
  expect(speed()).toBe(0);
  f.act({type:"next",actor:f.self}); f.act({type:"next",actor:f.other});
  expect(speed()).toBe(30);
});
it("XGE 45. Проницательный бой. Провал повторного состязания не снимает предыдущую метку",()=>{
  const f=field(rogue("inquisitive"));
  const read=(high:boolean)=>f.use("inquisitive-insightful-fighting",{targets:[f.other]},q=>{
    if (q.kind==="roll") return (q.who===f.self)===high ? 19:2;
  });
  const first=read(true);
  expect(first.hero.turn.bonus).toBe(0);
  const marked=()=>f.world.state.active.find(a=>a.ref==="effect:insightful-fighting");
  const key=marked()!.key;
  expect(marked()?.bearer).toBe(f.other);
  f.act({type:"next",actor:f.self}); f.act({type:"next",actor:f.other});
  read(false);
  expect(marked()?.key).toBe(key);
});
it.each([false,true])("TCE 63. Психические клинки, вторая рука занята — %s",busy=>{
  const c=rogue("soulknife");
  if(busy)c.inventory.push({...gearItem("dagger"),equipped:true});
  const f=field(c), first=f.menu().find(k=>k.command.weapon==="psychic-blade" && k.command.part===0)!;
  const out=f.act({...first.command,targets:[f.other]},take());
  expect(out.target.hp).toBe(94);
  const again=f.menu().find(k=>k.command.active && k.costs.some(p=>p.kind==="bonus") && !k.reason);
  expect(!!again).toBe(!busy);
  expect(f.menu().some(k=>k.command.weapon==="psychic-blade-second")).toBe(false);
  if(again){
    const twice=f.act(again.command,take());
    expect(twice.target.hp).toBe(89);
    expect(twice.hero.turn.bonus).toBe(0);
    expect(twice.rolls.find(q=>q.purpose==="damage")).toMatchObject({sides:4});
  }
  expect(f.world.state.actors.self!.items.some(i=>i.id.includes("psychic"))).toBe(false);
});

it("TCE 63. Наследуемая стопка безделушек учитывается до реакции и изменяется по описи",()=>{
  const c=rogue("phantom",9);
  const id="phantom-tokens-of-the-departed";
  c.inventory.push({...gearItem(null),uid:id+":1",custom:{name:"Безделушка"},qty:4});
  const full=field(c);
  const kill=(f:ReturnType<typeof field>)=>f.act({type:"manual",actor:f.other,change:{op:"damage",n:200}},take(id));
  const first=kill(full);
  expect(first.hero.stock["pool:soul-trinkets"]).toMatchObject({used:0,max:4});
  expect(first.hero.turn.reaction).toBe(1);
  c.inventory[0].qty=3;
  const f=field(c);
  const incoming=kill(f);
  expect(incoming.hero.turn.reaction).toBe(0);
  expect(incoming.hero.stock["pool:soul-trinkets"]).toMatchObject({used:0,max:4});
  const profile = heroProfile(c,undefined,true);
  const returned = heroAfter(profile, incoming.hero, f.world.state.active);
  expect(returned.inventory?.filter(i=>i.uid.startsWith(id+":")).map(i=>i.qty)).toEqual([3,1]);
  expect(profile.inventory?.[0].qty).toBe(3);
  const ask=f.use(id,{part:3});
  expect(ask.hero.turn.action).toBe(0);
  expect(ask.hero.stock["pool:soul-trinkets"]!.used).toBe(1);
  const paid = heroAfter(profile, ask.hero, f.world.state.active);
  expect(paid.inventory).toEqual(profile.inventory);
});
it.each([["stealth",true],["religion",false]] as const)("TCE 63. Пси-усиленная сноровка требует владения, %s",(skill,trained)=>{
  const c=rogue("soulknife");
  c.skills=["stealth"];
  const f=field(c);
  const check=f.act({type:"manual",actor:f.self,change:{op:"check",targets:[f.self],skill,dc:20}},q=>{
    if(q.kind==="roll")return q.sides===20 ? [2]:[1];
    return take("soulknife-psionic-power")(q);
  });
  expect(check.rolls.some(q=>q.sides===8)).toBe(trained);
  expect(check.hero.stock["pool:soulknife-psionic-energy"]?.used??0).toBe(0);
});
it("TCE 63. Психический шёпот. Первый раз бесплатно, повторно за кость",()=>{
  const f=field(rogue("soulknife"));
  const use=()=>f.use("soulknife-psionic-power",{part:1,targets:[f.other]},q=>{
    if(q.kind==="choose")return q.options[0].id;
    return take()(q);
  });
  const first=use();
  expect(first.hero.stock["pool:soulknife-psionic-energy"]?.used??0).toBe(0);
  f.act({type:"next",actor:f.self}); f.act({type:"next",actor:f.other});
  const second=use();
  expect(second.hero.stock["pool:soulknife-psionic-energy"]!.used).toBe(1);
});
