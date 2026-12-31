import { expect,it } from "vitest";
import { adventurer, field } from "../test/round";
import { gearItem } from "./itemGear";

const oath="paladin-harness-divine-power", channel="cleric-harness-divine-power";
function build(paladin=6, cleric=0, pact=0) {
  const c=adventurer("paladin",paladin,"devotion");
  if (cleric) c.classes.push({classId:"cleric",subclassId:"war",level:cleric,hpRolls:[]});
  if (pact) c.classes.push({classId:"warlock",subclassId:"fiend",level:pact,hpRolls:[]});
  c.choices={"optional:paladin":[oath],"optional:cleric":[channel]};
  c.inventory.push(gearItem("holy-symbol"));
  c.slotsUsed[0]=1;
  return c;
}
it.each([0,1,6])("PHB 164, TCE 30, 53. Один канал у паладина 6 и жреца %i, собственные суточные пределы",cleric=>{
  const f=field(build(6,cleric));
  const rows=f.menu().filter(k=>k.art===oath || k.art===channel);
  expect(rows.map(k=>k.art).sort()).toEqual(cleric===6 ? [channel,oath] : [oath]);
  for(const row of rows) {
    const price=row.costs.filter(x=>x.kind==="pool");
    expect(price.map(x=>x.count)).toEqual([1,1]);
    // Событие «потратил» относится к исходному умению. Сам расход один.
    expect(price[0].ref).toBe(row.art===oath ? "pool:channel-divinity-paladin" : "pool:channel-divinity");
  }
  const out=f.use(oath,{},q=>q.kind==="choose" ? "1":undefined);
  expect(out.hero.stock["pool:channel-divinity"]).toMatchObject({used:1,max:cleric===6?2:1});
  expect(out.hero.slots[1]).toBe(out.hero.slotMax[1]);
  expect(out.hero.turn.bonus).toBe(0);
  out.hero.turn.bonus=1;
  expect(f.menu().some(k=>k.art===oath && !k.reason)).toBe(false);
  if (cleric===6) {
    out.hero.slots[1]!--;
    const last=f.use(channel,{},q=>q.kind==="choose"?"1":undefined);
    expect(last.hero.stock["pool:channel-divinity"]!.used).toBe(2);
  }
});

it.each(["pact","2"])("Праведное восстановление возвращает выбранную ячейку II круга — %s",id=>{
  const c=build(3,3,3);
  c.classes.push({classId:"sorcerer",subclassId:"draconic",level:3,hpRolls:[]});
  c.slotsUsed[1]=2;
  c.slotsUsed[2]=1;
  c.pactUsed=1;
  c.resourceEffects={createdSlots:[0,1,0,0,0,0,0,0,0]};
  const f=field(c), before=f.world.state.actors.self!;
  const answer=f.use(oath,{},q=>{
    if (q.kind==="choose") {
      expect(q.options.map(o=>o.id)).toEqual(["1","2","pact"]);
      return id;
    }
  });
  expect(answer.hero.pact!.left).toBe(before.pact!.left+Number(id==="pact"));
  expect(answer.hero.slots[2]).toBe(before.slots[2]!+Number(id==="2"));
  expect(answer.hero.slots[3]).toBe(before.slots[3]);
});
it("Праведное восстановление. Бонус мастерства 3 допускает II круг, но не ячейку договора III",()=>{
  const c=build(3,0,5);
  c.pactUsed=1;
  const f=field(c);
  const out=f.use(oath,{},q=>{
    if(q.kind==="choose") {
      expect(q.options.map(o=>o.id)).toEqual(["1"]);
      return "1";
    }
  });
  expect(out.hero.slots[1]).toBe(out.hero.slotMax[1]);
  expect(out.hero.pact).toMatchObject({level:3,left:1,max:2});
});
