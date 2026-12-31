import { it, expect } from "vitest";
import { examples, type Faces } from "@garizs/dnd-core/data/examples";
import { castScene, withinExampleLimit } from "@garizs/dnd-core/engine/example-setup";
import { canJoin } from "@garizs/dnd-core/engine/hero";
import { states } from "@garizs/dnd-core/engine/heroMarks";
import { proficiencyBonus } from "@garizs/dnd-core/character";
import { heroProfile as schema } from "@garizs/dnd-vtt-client/protocol";
import { heroProfile } from "../table/profile";
import { sheetBook } from "./sheetBook";
import { gearItem } from "./itemGear";
import { field, adventurer } from "../test/round";
import type { Choose } from "../test/play";
import { derive } from "./derive";

const book=sheetBook();
for (const one of examples) if(one.kind==="cast" && "hero" in one.by) {
  const {by}=one;
  it(one.id+". "+one.title,()=>{
    const level=by.level??5, slot=one.slot??0;
    const c=adventurer(by.hero,level,by.subclass??null,[one.act]);
    c.base.int=c.base.cha=c.base.wis=18;
    c.hp.current=10;
    const picked = by.features?.filter(id=>id.startsWith("eldritch-invocation-"));
    if(picked?.length)c.choices["eldritch-invocations"]=picked;
    if(by.affinity)c.choices["dragon-ancestor"]=["dragon-ancestor-red---fire-damage"];
    const spell=book.of("spell","spell:"+one.act);
    if(spell?.material) c.inventory.push({...gearItem(null),custom:{name:"Компонент"},stats:{component:"spell:"+one.act,gold:spell.material.gold}});
    const sheet=derive(c);
    expect(sheet.level).toBe(level);
    const profile=heroProfile(c,sheet,true);
    if (!withinExampleLimit(one)) {
      expect(canJoin(profile)).toBe(false);
      expect(()=>castScene(book,one)).toThrow("Уровни 1–12");
      expect(c.spells.some(k=>k.id===one.act)).toBe(true);
      return;
    }
    const record=schema.parse(profile).spells.find(k=>k.id===one.act)!;
    expect(record).toBeDefined();
    const attack=proficiencyBonus(level)+4;
    expect([record.attack,record.dc,record.mod]).toEqual([attack,attack+8,4]);
    const f=field(c), caster=f.world.state.actors[f.self]!;
    expect(caster.magic?.["spell:"+one.act]?.some(m=>m.cls===by.hero)).toBe(true);
    const scene=castScene(book,one,caster);
    f.world.state=scene.w.state;
    const {ids,start,pick}=scene;
    const next=(faces:Faces)=>{
      const d20=[...faces.d20??[]], other=[...faces.other??[]];
      const answer:Choose=q=>{
        if(q.kind!=="roll")return pick(q);
        const queue=q.sides===20 ? d20 : other;
        expect(queue.length,"к"+q.sides).toBeGreaterThanOrEqual(q.count);
        return queue.splice(0,q.count);
      };
      return {answer, done:()=>expect([d20,other]).toEqual([[],[]])};
    };
    const dice=next(one.faces);
    const result=f.act(start,dice.answer);
    dice.done();
    const current=()=>f.world.state;
    const status=(id:string)=>[...new Set(current().active.filter(a=>a.bearer===id && a.kind==="effect")
      .flatMap(a=>states(book.of("effect",a.ref))).filter(c=>c!=="incapacitated"))].sort();
    for(const [i,want] of one.after.entries()){
      const id=ids[i];
      expect(current().actors[id]!.hp,id).toBe(want.hp);
      if(want.states)expect(status(id),id).toEqual(want.states);
      if(want.on)expect(current().active.filter(a=>a.bearer===id && a.kind==="effect")
        .map(a=>a.origin.slice(6)),id).toEqual(want.on);
    }
    for (const i of one.protect?.ids ?? []) {
      expect(result.rolls.filter(q=>q.who===ids[i] && q.purpose==="save")).toHaveLength(0);
      expect(current().actors[ids[i]]!.hp).toEqual(one.to[i].hp);
    }
    if (one.chosen?.type && one.after[0].hp < one.to[0].hp)
      expect(result.notices.find(n=>n.kind==="damage")?.damageType).toBe(one.chosen.type);
    expect(!!result.hero.focus).toBe(!!one.holds);
    if (slot) expect(result.hero.slots[slot]).toBe(0);
    if(one.turnEnd){
      const after=next(one.turnEnd.faces);
      for (const actor of [caster.id,ids[0]]) f.act({type:"next",actor},after.answer);
      after.done();
      expect([status(ids[0]),!!current().actors.self!.focus]).toEqual([one.turnEnd.states,!!one.turnEnd.holds]);
    }
  });
}
