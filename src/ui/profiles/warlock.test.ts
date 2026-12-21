import { expect, it } from "vitest";
import type { RollResult } from "../../state/store";
import { canConfirmDefeat } from "./warlock";

const roll: RollResult = {id:"ray",at:0,label:"Мистический заряд",dice:"к10 + 4 + к6",total:12,parts:[]};
const hits = [
  {label:"Мистический заряд",type:"force",total:9,count:1,flat:4,formula:"1к10 + 4"},
  {label:"Сглаз",type:"necrotic",total:3,count:1,flat:0,formula:"1к6"},
];

it("offers Dark One’s Blessing for a single or mixed result, including a physical total",()=>{
  expect(canConfirmDefeat({...roll,damageType:"force"})).toBe(true);
  expect(canConfirmDefeat({...roll,effectKind:"damage"})).toBe(true);
  expect(canConfirmDefeat({...roll,groups:hits})).toBe(true);
  expect(canConfirmDefeat({...roll,declared:hits.map(({label,type,formula})=>({label,type,formula}))})).toBe(true);
  expect(canConfirmDefeat({...roll,groups:hits,total:0})).toBe(false);
  expect(canConfirmDefeat({...roll,groups:hits.map(hit=>({...hit,total:0}))})).toBe(false);
});

it("never treats a check, healing, temporary hp, or an unrelated die as a defeated enemy",()=>{
  expect(canConfirmDefeat(roll)).toBe(false);
  expect(canConfirmDefeat({...roll,damageType:"healing"})).toBe(false);
  for(const contextKind of ["attack","check","save"] as const)
    expect(canConfirmDefeat({...roll,contextKind,damageType:"force"})).toBe(false);
  for(const effectKind of ["heal","temp","other"] as const)
    expect(canConfirmDefeat({...roll,effectKind,groups:hits})).toBe(false);
  expect(canConfirmDefeat({...roll,declared:[{label:"Лечение",type:"healing",formula:"1к8"}]})).toBe(false);
});
