import { expect, it } from "vitest";
import { adventurer, field, take } from "../test/round";
import { gearItem } from "../rules/itemGear";

it("PHB 53. Вдохновение барда. Прицел ничего не расходует. Один адресат, одна цена и отказ повторной команды", () => {
  const c=adventurer("bard",3,"lore");
  const f=field(c), before=structuredClone(f.world.state);
  const row=f.menu().find(k=>k.art==="bardic-inspiration-d6" && !k.reason)!;
  expect(row.aim).toMatchObject({kind:"target",range:60});
  expect(row.aim.targets).toEqual(["other"]);
  expect(f.world.state).toEqual(before);
  expect(()=>f.act({...row.command,targets:[f.self]})).toThrow();
  expect(f.world.state).toEqual(before);
  const cmd={...row.command,targets:[f.other]};
  const out=f.act(cmd);
  expect(out.hero.turn.bonus).toBe(0);
  expect(f.world.state.active.some(a=>a.bearer===f.other && a.source===f.self)).toBe(true);
  const once=structuredClone(f.world.state);
  expect(()=>f.act(cmd)).toThrow();
  expect(f.world.state).toEqual(once);
  expect(c.used).toEqual({});
});

it.each([["red","cone",15],["black","line",30]] as const)("PHB 34. Выбранное происхождение %s задаёт область", (ancestry,s,size) => {
  const c=adventurer("fighter",3,"champion");
  c.raceId="dragonborn";
  c.choices["draconic-ancestry"]=["draconic-ancestry-"+ancestry];
  const f=field(c);
  const row=f.menu().find(k=>k.art==="breath-weapon" && !k.reason)!;
  expect(row.aim).toMatchObject({fromSelf:true,shape:{s,size}});
  expect(f.world.state.actors.self!.turn.action).toBe(1);
});

it("PHB 60. Сияние рассвета. Отмена и повторный ответ не удваивают 2к10 + 3", () => {
  const c=adventurer("cleric",3,"light");
  c.inventory=[gearItem("emblem")];
  const f=field(c,6);
  const row=f.menu().find(k=>k.art==="light-channel-divinity-radiance-of-the-dawn" && !k.reason)!;
  const far=field(c,7);
  const beyond=far.act(row.command,take());
  expect(beyond.target.hp).toBe(100);
  const used=f.act(row.command,take());
  expect(used.rolls.filter(q=>q.purpose==="damage")).toMatchObject([{count:2,sides:10}]);
  expect(used.target.hp).toBe(87);
  expect(used.hero.stock["pool:channel-divinity"]?.used).toBe(1);
  expect(()=>f.act(row.command,take())).toThrow();
  expect(f.world.state.actors.other!.hp).toBe(87);
});

it("PHB 72. Второе дыхание и Всплеск действий оплачиваются ровно при исполнении", () => {
  const c=adventurer("fighter",3,"champion");
  c.hp.current=2;
  const f=field(c);
  const stale=f.menu().find(k=>k.art==="second-wind" && !k.reason)!;
  const healed=f.act(stale.command);
  expect(healed.hero.hp).toBe(10);
  expect(healed.rolls.filter(q=>q.purpose==="heal")).toMatchObject([{count:1,sides:10}]);
  expect(()=>f.act(stale.command)).toThrow();
  const more=f.use("action-surge-1-use").hero;
  expect(more.turn.action).toBe(2);
  expect(()=>f.use("action-surge-1-use")).toThrow();
  expect(f.world.state.actors.self!.turn.action).toBe(2);
});

it("PHB 202. Дальность не извлекается из русского описания. У себя, касание и цель на расстоянии различимы", () => {
  const w=adventurer("wizard",5,"evocation",["burning-hands","fire-bolt"]);
  const list=field(w).menu();
  expect(list.find(k=>k.art==="burning-hands")?.aim).toMatchObject({fromSelf:true,shape:{s:"cone",size:15}});
  expect(list.find(k=>k.art==="fire-bolt")?.aim.range).toBe(120);
  const c=adventurer("cleric",3,"life",["cure-wounds"]);
  expect(field(c).menu().find(k=>k.art==="cure-wounds")?.aim.range).toBe(5);
});
