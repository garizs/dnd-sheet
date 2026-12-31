import { expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { adventurer, field } from "../test/round";
import { view } from "../test/play";
import { sheetBook } from "./sheetBook";

const paths=Object.values(catalog.subclasses).filter(s=>["monk","rogue"].includes(s.class));
it("PHB 78, 96. Все традиции монаха и архетипы плута",()=>expect(paths).toHaveLength(18));

it.each(paths)("Выдача умений и порог по уровню · $id",path=>{
  for(let level=1;level<=20;level++) {
    const c=adventurer(path.class,level,level<3?null:path.id);
    const v=view(c), u=v.world.state.actors[v.self]!;
    expect(v.available).toBe(level<=12);
    if(!v.available) {
      const before=structuredClone(c);
      expect(v.play({type:"start",actor:v.self},{}).kind).toBe("invalid");
      expect(c).toEqual(before);
      continue;
    }
    const earned=sheetBook().entries.filter(e=>e.kind==="skill" && "from" in e && "sub" in e.from &&
      e.from.sub.id===path.id && !e.from.selected && e.from.level<=level);
    expect(earned.length>0,path.id+" "+level).toBe(level>=3);
    expect(u.build?.subclasses?.includes(path.id)).toBe(level>=3);
    const granted=sheetBook().owned(u.build!);
    for (const e of earned) expect(granted.filter(k=>k==="skill:"+e.id),e.id+" "+level).toHaveLength(1);
    const f=field(c);
    const menu=f.menu();
    const ids=menu.map(k=>JSON.stringify(k.command));
    expect(new Set(ids).size,path.id+" "+level).toBe(ids.length);
    for(const k of menu) {
      expect(k.name).toBeTruthy();
      expect(k.art).not.toContain("undefined");
    }
  }
}, 30_000);
