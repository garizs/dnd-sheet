import { describe, expect, it } from "vitest";
import { abilityList, actFacts } from "../rules/abilityList";
import type { ActCard } from "../rules/acts";
import { blankCharacter } from "../rules/character";
import { derive } from "../rules/derive";
import { editManualPool, manualPools } from "../rules/abilitySlots";
import { slotKey } from "../rules/resourcesSlot";
import { abilityEffects, abilityPrice, alternativePrice } from "./abilityModel";

function actor(classId:string,subclassId:string,level=5) {
  const c=blankCharacter();
  c.classes=[{classId,subclassId,level,hpRolls:[]}];
  c.base={str:9,dex:15,con:13,int:13,wis:15,cha:17};
  c.raceId="human";
  const sheet=derive(c);
  const cards=abilityList(c,sheet).flatMap(e=>e.cards);
  const get=(id:string)=>{
    const card=cards.find(k=>k.id===id);
    if (!card) throw Error(id);
    return card;
  };
  return {c,sheet,get};
}

describe("shared ability presentation",()=>{
  it("uses the attack profile for both strikes but charges one ki",()=>{
    const {c,sheet,get}=actor("monk","open-hand");
    const single=get("martial-arts#0"), pair=get("flurry-of-blows#0");
    const hit=abilityEffects(single,sheet);
    expect(hit).toMatchObject([{kind:"damage",type:"bludgeoning",formula:"1к6 + 3",times:1}]);
    expect(abilityEffects(pair,sheet)).toEqual(hit.map(p=>({...p,times:2})));
    expect(abilityPrice(single,c,sheet)).toBeUndefined();
    expect(abilityPrice(pair,c,sheet)).toMatchObject({kind:"resource",id:"ki",n:1});
    expect(actFacts(get("stunning-strike#0"))).toContainEqual({kind:"save",dc:14,ability:"ТЕЛ",brief:false});
    expect(c.used.ki).toBeUndefined();
  });
  it("keeps the bonus rays and the primary ray on the same radiant attack",()=>{
    const {c,sheet,get}=actor("monk","sun-soul");
    const single=get("sun-soul-radiant-sun-bolt#0"), pair=get("sun-soul-radiant-sun-bolt#1");
    expect(abilityEffects(single,sheet)).toMatchObject([{kind:"damage",type:"radiant",formula:"1к6 + 3",times:1}]);
    expect(abilityEffects(pair,sheet)).toMatchObject([{kind:"damage",type:"radiant",formula:"1к6 + 3",times:2}]);
    expect(abilityPrice(pair,c,sheet)).toMatchObject({kind:"resource",id:"ki",n:1});
  });
  it("does not preselect an ordinary slot or hide the second invocation cost",()=>{
    const {c,sheet,get}=actor("warlock","fiend");
    const base=get("base:dash#0");
    const slot:ActCard["cost"]={slot:1,label:"Ячейка"};
    expect(abilityPrice({...base,cost:slot},c,sheet)).toEqual({kind:"slot",level:1,minimum:true});
    expect(abilityPrice({...base,cost:slot,key:"eldritch-smite"},c,sheet))
      .toMatchObject({kind:"slot",source:"pact",level:3,minimum:false});
    const key="eldritch-invocation-mire-the-mind";
    const cost={res:key,label:key,left:1,max:1,n:1};
    expect(abilityPrice({...base,key,cost},c,sheet)).toMatchObject({kind:"all",prices:[
      {kind:"resource",id:key,n:1},{kind:"slot",source:"pact",level:3},
    ]});
    expect(alternativePrice({id:"slot",art:"",label:"",left:1,count:1,
      slot:{source:"spell",level:2,created:true,left:1}},c,sheet)).toEqual({kind:"slot",source:"ordinary",level:2,created:true});
  });
  it("keeps a costless first whisper separate from a depleted reserve",()=>{
    const {c,sheet,get}=actor("rogue","soulknife");
    const whisper=get("soulknife-psionic-power#2");
    expect(abilityPrice(whisper,c,sheet)).toMatchObject({kind:"free"});
    c.resourceEffects={whispers:true};
    expect(abilityPrice(whisper,c,sheet)).toMatchObject({kind:"resource",id:"soulknife-psionic-dice",n:1});
    expect(abilityEffects(get("sneak-attack#0"),sheet)).toMatchObject([{kind:"damage",formula:"3к6",additive:true}]);
  });

  it("allows one temporary-slot correction only for a charge spent in the open editor",()=>{
    const {c}=actor("wizard","scribes",6);
    c.classes.push({classId:"sorcerer",subclassId:"draconic",level:3,hpRolls:[]},
      {classId:"warlock",subclassId:"fiend",level:2,hpRolls:[]});
    c.resourceEffects={createdSlots:[1,0,0,0,0,0,0,0,0]};
    c.slotsUsed[0]=4;
    const sheet=derive(c);
    const pools=manualPools(c,sheet,{});
    const pool=(key:string)=>pools.find(p=>slotKey(p)===key)!;
    expect(pool("slot:1")).toMatchObject({max:4,left:0});
    expect(pool("pact")).toMatchObject({max:2,left:2});
    expect(editManualPool(c,sheet,pool("slot:1"),-1,{})).toBe(false);
    const temporary=pool("created:1");
    expect(editManualPool(c,sheet,temporary,0,{})).toBe(true);
    expect(editManualPool(c,sheet,temporary,0,{})).toBe(false);
    expect(c.slotsUsed[0]).toBe(4);
    expect(c.pactUsed).toBe(0);
    const after=derive(c);
    expect(manualPools(c,after,{}).some(s=>s.created)).toBe(false);
    const undo=manualPools(c,after,{1:1}).find(s=>s.created)!;
    expect(editManualPool(c,after,undo,1,{})).toBe(false);
    expect(editManualPool(c,after,undo,1,{1:1})).toBe(true);
    expect(editManualPool(c,after,undo,1,{1:1})).toBe(false);
    expect(c.resourceEffects.createdSlots?.[0]).toBe(1);
    expect(c.pactUsed).toBe(0);
    expect(c.slotsUsed[0]).toBe(4);
  });
});
