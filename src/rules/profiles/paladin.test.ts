import { describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "../character";
import { derive } from "../derive";
import { validPaladinState } from "./paladin";

function ada(level=6,subclassId="devotion"): Character {
  const c=blankCharacter();
  c.name="Ада";
  c.classes=[{classId:"paladin",subclassId:level>=3?subclassId:null,level,hpRolls:[]}];
  c.base={str:15,dex:9,con:13,int:7,wis:11,cha:15};
  c.hp.current=41;
  c.inventory=["longsword","shortsword","chain-mail","shield"].map(baseId=>({
    baseId,uid:baseId,qty:1,magicId:null,custom:null,equipped:true,attuned:false,
  }));
  return c;
}

describe("paladin, personal sheet",()=>{
  it("removes protection only while unconscious and keeps sentinel conditional",()=>{
    const c=ada(7,"watchers");
    const awake=derive(c);
    expect([awake.initiative.value,awake.saves.con.calc.value,awake.saves.wis.calc.value]).toEqual([3,5,7]);
    c.conditions=["incapacitated"];
    expect(derive(c).initiative.value).toBe(0);
    expect(derive(c).saves.con.calc.value).toBe(5);
    c.conditions=["unconscious"];
    expect(derive(c).saves.con.calc.value).toBe(2);
    expect(derive(c).deathSave.value).toBe(0);
  });
  it("validates personal oath records and bounded history",()=>{
    expect(validPaladinState({weapon:"sword",events:[{at:2,text:"Меч"}]})).toBe(true);
    expect(validPaladinState({events:[{at:"bad",text:"Меч"}]})).toBe(false);
    expect(validPaladinState({inspiring:{roll:"a",total:500,first:1,second:2}})).toBe(false);
    expect(validPaladinState({userToken:"test"})).toBe(false);
  });
});
