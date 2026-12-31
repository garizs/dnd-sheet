import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { catalog } from "../data/catalog";
import { derive } from "../rules/derive";
import { gearItem } from "../rules/itemGear";
import { adventurer, field, take } from "../test/round";
import { GearStep } from "./StartingGear";

const symbols = ["amulet","emblem","reliquary"];
const turn = "channel-divinity-turn-undead";

it.each(["cleric","paladin"])("PHB 57, 84, 150–151. Старт %s действительно даёт один символ", classId => {
  const c=adventurer(classId,2);
  const takeRef: { current:(() => void) | null }={current:null};
  const html=renderToStaticMarkup(<GearStep c={c} sheet={derive(c)} initialGold={0}
    upd={update=>update(c)} takeRef={takeRef}/>);
  expect([...catalog.ref.categoryItems["holy-symbols"]].sort()).toEqual(symbols);
  expect(html).toContain("Священные символы");
  expect(takeRef.current).toBeTypeOf("function");
  takeRef.current!();
  expect(c.inventory.filter(i=>symbols.includes(i.baseId!))).toHaveLength(1);
  expect(field(c).world.state.actors.self!.items.filter(i=>i.ref==="item:holy-symbol")).toHaveLength(1);
});

it.each(symbols)("PHB 59, 150–151. %s даёт Изгнание нежити. При отдаче прежняя команда отклоняется", id => {
  const c=adventurer("cleric",2,"light");
  c.inventory=[gearItem(id)];
  const setup = () => {
    const f=field(c);
    f.world.state.actors.other!.type="undead";
    return f;
  };
  const f=setup();
  const row=f.menu().find(k=>k.art===turn && !k.reason)!;
  const result=f.act(row.command,take());
  expect(result.rolls.find(r=>r.purpose==="save")).toMatchObject({ability:"wis",dc:13});
  expect(result.hero.stock["pool:channel-divinity"]?.used).toBe(1);
  expect(f.world.state.active.some(a=>a.bearer==="other" && a.origin==="skill:"+turn)).toBe(true);
  c.inventory=[];
  const next=setup(), before=structuredClone(next.world.state);
  expect(next.menu().some(k=>k.art===turn && !k.reason)).toBe(false);
  expect(()=>next.act(row.command)).toThrow();
  expect(next.world.state).toEqual(before);
});
