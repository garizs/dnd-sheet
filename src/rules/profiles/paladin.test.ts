import { describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "../character";
import { derive } from "../derive";
import { damagePreview, protection, recordHit } from "../combat";
import { markFeatureEffect, advanceTime } from "../vitals";
import { actCards } from "../acts";
import { actsFor } from "../../data/personal";
import { repeatPayments, repeatUse } from "../resources";
import { available, classDC, distributionReason, handsQuote, oathCards, paladinReason, pay, SENSE } from "./paladinActions";
import { active, CONQUEROR, expirePaladin, markExempt, paladinImmunity, profile, SACRED, UNDYING, validPaladinState } from "./paladin";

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
  it("uses the actual CHA modifier for Divine Sense even at zero",()=>{
    const c=ada(1);
    c.base.cha=5;
    const low=derive(c);
    const card=actCards(c,low,actsFor(c)).find(row=>row.key===SENSE)!;
    expect(available(low,SENSE)).toBe(0);
    expect(paladinReason(card,c,low)).toBe("1 − 2 < 0 · доступно 0 применений");
    c.base.cha=7;
    expect(available(derive(c),SENSE)).toBe(0);
    c.base.cha=9;
    expect(available(derive(c),SENSE)).toBe(1);
    expect(available(derive(c),"lay-on-hands")).toBe(5);
  });
  it("removes protection only while unconscious and keeps sentinel conditional",()=>{
    const c=ada(7,"watchers");
    const awake=derive(c);
    expect([awake.initiative.value,awake.saves.con.calc.value,awake.saves.wis.calc.value]).toEqual([3,5,7]);
    c.conditions=["incapacitated"];
    expect(derive(c).initiative.value).toBe(0);
    expect(derive(c).saves.con.calc.value).toBe(5);
    c.conditions=["unconscious"];
    expect(derive(c).saves.con.calc.value).toBe(2);
    c.conditions=[];c.hp.current=0;
    expect(derive(c).saves.con.calc.value).toBe(2);
    expect(derive(c).deathSave.value).toBe(0);
  });
  it("applies the level 7 devotion and level 10 courage immunities only in consciousness",()=>{
    expect(paladinImmunity(ada(6),"charmed")).toBeUndefined();
    expect(paladinImmunity(ada(7),"charmed")).toBe("Аура преданности");
    expect(paladinImmunity(ada(9),"frightened")).toBeUndefined();
    const c=ada(10);
    expect(paladinImmunity(c,"frightened")).toBe("Аура отваги");
    c.conditions=["unconscious"];
    expect(paladinImmunity(c,"frightened")).toBeUndefined();
  });
  it("checks both the stale price and action before a second use",()=>{
    const c=ada();
    const sheet=derive(c);
    const k=oathCards(c,sheet).find(a=>a.key===SACRED)!;
    expect(pay(c,sheet,k)).toBe(true);
    expect(pay(c,sheet,k)).toBe(false);
    c.turn={};
    expect(pay(c,sheet,k)).toBe(false);
    expect(c.used["channel-divinity-paladin"]).toBe(1);
    expect(c.turn.action).toBeFalsy();
  });
  it("uses one shared channel while keeping each caster's DC",()=>{
    const c=ada(4);c.classes.unshift({classId:"cleric",level:6,subclassId:"war",hpRolls:[]});
    c.base.wis=13;
    const sheet=derive(c);
    expect(classDC(sheet)).toBe(15);
    expect(sheet.casting.find(k=>k.classId==="cleric")?.dc.value).toBe(14);
    expect(available(sheet,"channel-divinity")).toBe(2);
    expect(oathCards(c,sheet)).toHaveLength(2);
    expect(pay(c,sheet,oathCards(c,sheet)[0])).toBe(true);
    expect(c.used["channel-divinity"]).toBe(1);
    expect(c.used["channel-divinity-paladin"]).toBeUndefined();
  });
  it("adds sacred weapon to just the selected sword and ends it on loss",()=>{
    const c=ada();
    profile(c).weapon="longsword";markFeatureEffect(c,SACRED,"Священное оружие",60);
    const sword=()=>derive(c).attacks.find(a=>a.uid==="longsword");
    expect(sword()?.toHit.value).toBe(9);
    expect(sword()?.damage.flat).toBe(3);
    expect(derive(c).attacks.find(a=>a.uid==="shortsword")?.toHit.value).toBe(6);
    c.inventory[0].equipped=false;expirePaladin(c);
    expect(active(c,SACRED)).toBeDefined();
    c.inventory[0].equipped=true;
    expect(sword()?.toHit.value).toBe(9);
    c.hp.current=0;expirePaladin(c);c.hp.current=1;
    expect(sword()?.toHit.value).toBe(6);
    profile(c).weapon="longsword";markFeatureEffect(c,SACRED,"Священное оружие",60);
    c.inventory.shift();expirePaladin(c);
    expect(active(c,SACRED)).toBeUndefined();
  });
  it("quotes complete hand payments and validates distribution before writes",()=>{
    expect(handsQuote(30,"7",11)).toEqual({n:7,reason:"",after:23});
    for (const n of ["0","1.5","-1","12","31"]) expect(handsQuote(30,n,11).reason).toBeTruthy();
    expect(handsQuote(30,"",undefined,["Болезнь","Яд"]).after).toBe(20);
    expect(handsQuote(9,"",undefined,["Болезнь","Яд"]).reason).toBeTruthy();
    const target={target:"Страж",amount:7,distance:30};
    expect(distributionReason([target,{target:"Себе",amount:8,distance:0}],15)).toBe("");
    expect(distributionReason([target,{...target,amount:8}],15)).toBeTruthy();
    expect(distributionReason([{...target,distance:31}],15)).toBeTruthy();
    expect(distributionReason([{...target,amount:16}],15)).toBeTruthy();
  });
  it("offers Undying Sentinel before zero, once, never against instant death",()=>{
    const c=ada(15,"ancients");
    const sheet=derive(c);
    expect(damagePreview(c,sheet,c.hp.current+sheet.hpMax.value).sentinel).toBe(false);
    expect(damagePreview(c,sheet,c.hp.current).sentinel).toBe(true);
    recordHit(c,sheet,c.hp.current,false,{sentinel:true});
    expect(c.hp.current).toBe(1);expect(c.used[UNDYING]).toBe(1);
    expect(damagePreview(c,derive(c),1).sentinel).toBe(false);
    recordHit(c,derive(c),1,false,{sentinel:true});expect(c.hp.current).toBe(0);
  });
  it("limits the Conqueror's third attack, crit and resistance to its duration",()=>{
    const c=ada(20,"conquest");
    expect(derive(c).attacksPerAction).toBe(2);
    markFeatureEffect(c,CONQUEROR,"Непобедимый покоритель",60);
    const s=derive(c);
    expect(s.attacksPerAction).toBe(3);
    expect(s.attacks.find(a=>a.uid==="longsword")?.critFrom).toBe(19);
    expect(s.attacks.find(a=>a.uid==="unarmed")?.critFrom).toBe(20);
    expect(protection(c,s,"psychic").flags.resistant).toBe(true);
    advanceTime(c,60);
    expect(derive(c).attacksPerAction).toBe(2);
    expect(protection(c,derive(c),"psychic").flags.resistant).toBe(false);
  });
  it.each([["glory","glory-living-legend"],["watchers","watchers-mortal-bulwark"]])(
    "only accepts an explicit fifth-level repeat for %s", (oath,id)=>{
      const c=ada(20,oath);
      c.used[id]=1;
      const s=derive(c);
      const card=actCards(c,s,actsFor(c)).find(k=>k.key===id)!;
      const choices=repeatPayments(c,s,id,card);
      expect(choices).toHaveLength(1);expect(choices[0].slot?.level).toBe(5);
      expect(repeatUse(c,s,card,choices[0])).toBe(true);
      expect(repeatUse(c,s,card,choices[0])).toBe(false);
      expect(c.used[id]).toBe(1);expect(c.slotsUsed[4]).toBe(1);
    });
  it("validates personal oath records and bounded history",()=>{
    expect(validPaladinState({weapon:"sword",events:[{at:2,text:"Меч"}]})).toBe(true);
    expect(validPaladinState({events:[{at:"bad",text:"Меч"}]})).toBe(false);
    expect(validPaladinState({inspiring:{roll:"a",total:500,first:1,second:2}})).toBe(false);
    expect(validPaladinState({userToken:"test"})).toBe(false);
  });
  it("remembers each exempt opponent until a long rest, never as a global switch",()=>{
    const c=ada(20,"redemption");
    expect(markExempt(c,"Синий дракон")).toBe(true);
    expect(markExempt(c," синий дракон ")).toBe(false);
    expect(markExempt(c,"Огр")).toBe(true);
    advanceTime(c,3600);
    expirePaladin(c);
    expect(profile(c).exempt?.targets).toEqual(["Синий дракон","Огр"]);
    c.vitals!.lastLongRest=3600;
    expirePaladin(c);
    expect(profile(c).exempt).toBeUndefined();
  });
});
