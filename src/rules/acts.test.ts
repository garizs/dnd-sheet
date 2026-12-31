import { expect, it } from "vitest";
import { formatDice } from "./dice";
import { derive } from "./derive";
import { adventurer, field, take } from "../test/round";
import { sheetBook } from "./sheetBook";

const monk = (level=5) => adventurer("monk",level,"open-hand");
const punch = {weapon:"unarmed-strike",targets:["other"]};

it("PHB 78. Боевые искусства. Та же атака и два дополнительных удара Шквала за одну ци", () => {
  const c = monk(), sheet = derive(c), hand = sheet.attacks.find(a=>a.unarmed)!;
  expect(sheet.attacksPerAction).toBe(2);
  expect(hand.toHit.value).toBe(6);
  expect(formatDice(hand.damage)).toBe("1к6 + 3");
  const f = field(c);
  const before = f.world.state.actors.self!;
  expect(before.stock["pool:ki"]).toMatchObject({max:5,used:0});
  expect(f.menu().some(k=>k.art==="wholeness-of-body")).toBe(false);
  expect(f.menu().some(k=>k.art==="dash")).toBe(true);
  const first=f.use("strike",punch,take("flurry-of-blows"));
  const second=f.use("strike",punch,take("flurry-of-blows"));
  const pair=f.use("flurry-of-blows",{},q=>q.kind==="choose" && !q.min ? q.options[0].id : take()(q));
  const rolls=[...first.rolls,...second.rolls,...pair.rolls].filter(q=>q.purpose==="damage");
  expect(rolls.map(q=>q.sides)).toEqual([6,6,6,6]);
  expect(pair.target.hp).toBe(100-4*6);
  expect(pair.hero.stock["pool:ki"]).toMatchObject({max:5,used:1,renew:"short"});
  expect(pair.hero.turn.bonus).toBe(0);
  expect(c.used.ki).toBeUndefined();
});

it("PHB 78. Удар после попадания, спасбросок Телосложения от Мудрости монаха", () => {
  const f = field(monk());
  const hit = f.use("strike",punch,take("stunning-strike"));
  expect(hit.rolls.find(q=>q.purpose==="save")).toMatchObject({ability:"con",dc:14});
  expect(hit.hero.stock["pool:ki"]?.used).toBe(1);
  expect(f.world.state.active.some(a=>a.bearer==="other" && a.ref==="effect:stunned")).toBe(true);
});

it("PHB 79. Исцеление тела появляется на 6-м уровне и даёт 18 хитов раз в день", () => {
  const f=field(monk(6));
  const row=f.menu().find(k=>k.art==="wholeness-of-body" && !k.reason)!;
  const cost=row.costs.find(p=>p.kind==="pool")!;
  expect(cost.count).toBe(1);
  const after=f.act(row.command).hero;
  expect(after.hp).toBe(28);
  expect(Object.values(after.stock)).toContainEqual(expect.objectContaining({max:1,used:1,renew:"long"}));
  after.turn.action=1;
  expect(f.menu().some(k=>k.art==="wholeness-of-body" && !k.reason)).toBe(false);
  expect(()=>f.act(row.command)).toThrow();
  expect(after.turn.action).toBe(1);
});

it("Время берётся из заклинания. Момент реакции задан собранным событием", () => {
  const spell=(id:string)=>sheetBook().of("spell","spell:"+id)!;
  expect(spell("healing-word").cast).toMatchObject({id:"bonus"});
  expect(spell("cure-wounds").cast).toMatchObject({id:"action"});
  expect(spell("hellish-rebuke").cast).toMatchObject({id:"react"});
  expect(spell("hellish-rebuke").parts[0].on).toMatchObject({at:"hurtBy"});
});
