import { expect, it } from "vitest";
import type { RollResult } from "../../state/store";
import { spellDieEffect } from "./divineRoll";

const roll: RollResult = {
  id:"test",at:1,label:"Сотворение пламени",total:12,dice:"2к8 + 1к6",parts:[],
  faces:[{d:8,v:4},{d:8,v:5},{d:6,v:3}],effectKind:"damage",
  spellAfter:{spellId:"produce-flame",classId:"druid",slot:0,access:"",source:"",target:"other"},
};
const fire = {type:"fire",count:2,flat:0,total:9,label:"Огонь",formula:"2к8"};
const hex = {type:"necrotic",count:1,flat:0,total:3,label:"Сглаз",formula:"1к6"};

it("uses the spell’s own element, independently of damage riders or a transmuted type", () => {
  expect(spellDieEffect({...roll,damageType:"fire"})).toBe("fire");
  expect(spellDieEffect({...roll,groups:[fire,hex]})).toBe("fire");
  expect(spellDieEffect({...roll,groups:[hex,fire]})).toBe("damage");
  expect(spellDieEffect({...roll,damageType:"cold"})).toBe("damage");
});

it("keeps a physical total eligible without using a d20 or a fixed effect as damage", () => {
  const physical: RollResult = {...roll,dice:"Физический бросок · 2к8 + 1к6",faces:undefined,declared:[fire,hex]};
  expect(spellDieEffect(physical)).toBe("fire");
  expect(spellDieEffect({...physical,declared:[hex,fire]})).toBe("damage");
  expect(spellDieEffect({...physical,face:14,contextKind:"attack"})).toBeUndefined();
  expect(spellDieEffect({...roll,faces:[],dice:"70",effectKind:"heal"})).toBeUndefined();
  expect(spellDieEffect({...roll,spellAfter:undefined})).toBeUndefined();
});

it("accepts a real healing roll, never a temporary hit point roll", () => {
  const heal: RollResult = {...roll,effectKind:"heal",total:6,dice:"1к4 + 4",faces:[{d:4,v:2}],
    spellAfter:{...roll.spellAfter!,spellId:"healing-word",slot:1}};
  expect(spellDieEffect(heal)).toBe("healing");
  expect(spellDieEffect({...heal,faces:undefined,dice:"Физический бросок · 1к4 + 4"})).toBe("healing");
  expect(spellDieEffect({...heal,effectKind:"temp"})).toBeUndefined();
  expect(spellDieEffect({...heal,effectKind:"other"})).toBeUndefined();
});
