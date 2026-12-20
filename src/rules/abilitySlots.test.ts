import { describe, expect, it } from "vitest";
import { blankCharacter } from "./character";
import { actCards } from "./acts";
import { actsFor } from "../data/personal";
import { derive } from "./derive";
import { CHANNEL, OATH } from "./resourcesBase";
import { manualResourceIds, manualPools, editManualPool } from "./abilitySlots";
import { slotKey } from "./resourcesSlot";
import { abilityPrice } from "../ui/abilityModel";

const feature = "paladin-harness-divine-power";
const priest = "cleric-harness-divine-power";
function build(paladin = 6, cleric = 0, warlock = 0) {
  const c = blankCharacter();
  c.classes = [{classId:"paladin",subclassId:"devotion",level:paladin,hpRolls:[]}];
  if (cleric) c.classes.push({classId:"cleric",subclassId:"war",level:cleric,hpRolls:[]});
  if (warlock) c.classes.push({classId:"warlock",subclassId:"fiend",level:warlock,hpRolls:[]});
  c.choices = {"optional:paladin":[feature],"optional:cleric":[priest]};
  return c;
}

describe("manual Harness Divine Power", () => {
  it.each([[6,0,OATH],[6,1,OATH],[6,6,CHANNEL]] as const)(
    "resolves the same payer in the guide and price for paladin %i / cleric %i", (paladin,cleric,channel) => {
      const c = build(paladin,cleric);
      const sheet = derive(c);
      expect([...manualResourceIds(sheet,feature,OATH)]).toEqual([channel,feature]);
      for (const id of cleric>=2 ? [feature,priest] : [feature]) {
        const card = actCards(c,sheet,actsFor(c)).find(card=>card.key===id)!;
        expect(abilityPrice(card,c,sheet)).toMatchObject({kind:"all",prices:[
          {kind:"resource",id:channel,n:1},{kind:"resource",id,n:1},
        ]});
      }
    });
  it("does not merge other sources when the cleric channel is present", () => {
    const s = derive(build(6,6));
    expect([...manualResourceIds(s,CHANNEL,OATH)]).toEqual([CHANNEL]);
    expect([...manualResourceIds(s,"psi-warrior-bulwark-of-force","psi-warrior-psionic-dice")])
      .toEqual(["psi-warrior-psionic-dice","psi-warrior-bulwark-of-force"]);
    expect([...manualResourceIds(s,feature,priest)]).toEqual([priest,feature]);
  });
  it("keeps pact and ordinary II independent, rejects temporary and over-limit edits", () => {
    const c = build(3,3,3);
    c.classes.push({classId:"sorcerer",subclassId:"draconic",level:3,hpRolls:[]});
    c.resourceEffects={createdSlots:[0,1,0,0,0,0,0,0,0]};
    c.slotsUsed[1]=2;
    c.slotsUsed[2]=1;
    c.pactUsed=1;
    const sheet=derive(c);
    expect(sheet.prof.value).toBe(4);
    const all = manualPools(c,sheet,{});
    expect(all.map(slotKey)).toEqual(["slot:1","slot:2","created:2","slot:3","slot:4","pact"]);
    const selected = (key:string)=>all.find(p=>slotKey(p)===key)!;
    for (const id of [feature,priest]) {
      expect(manualPools(c,sheet,{2:1},id).map(slotKey)).toEqual(["slot:1","slot:2","pact"]);
      expect(editManualPool(c,sheet,selected("slot:3"),3,{},id)).toBe(false);
      expect(editManualPool(c,sheet,selected("created:2"),0,{},id)).toBe(false);
    }
    expect(editManualPool(c,sheet,selected("pact"),2,{},feature)).toBe(true);
    expect(editManualPool(c,sheet,selected("pact"),2,{},feature)).toBe(false);
    expect(c.pactUsed).toBe(0);
    expect(c.slotsUsed.slice(1,3)).toEqual([2,1]);
    expect(editManualPool(c,derive(c),selected("slot:2"),2,{},feature)).toBe(true);
    expect(c.slotsUsed.slice(1,3)).toEqual([1,1]);
    expect(c.resourceEffects.createdSlots?.[1]).toBe(1);
  });
  it("rounds proficiency up but refuses an over-limit pact slot", () => {
    const c=build(3,0,5);
    const s=derive(c);
    expect(s.prof.value).toBe(3);
    expect(s.pact?.level).toBe(3);
    expect(manualPools(c,s,{},feature).map(slotKey)).toEqual(["slot:1"]);
    const high=build(7,6);
    expect(manualPools(high,derive(high),{},feature).map(slotKey)).toEqual(["slot:1","slot:2","slot:3"]);
  });
});
