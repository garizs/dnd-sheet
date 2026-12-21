import { afterEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { blankCharacter } from "../rules/character";
import { derive } from "../rules/derive";
import { listedSpells, spellListKey } from "../rules/listedSpells";
import { markSpellEffect } from "../rules/vitals";
import { divineState } from "../rules/profiles/divineState";
import { physicalDamage } from "../rules/spellReroll";
import { DamageBreakdown, rollEffects } from "../ui/DamageType";
import { rollDamage } from "../ui/roll";
import { resolveSpell } from "../ui/tabs/spellRoll";
import { personalAttack } from "../ui/tabs/useWeaponAttack";
import { applyRollBonus, applyRollDie, markHit, replaceD20 } from "./adjustRoll";
import { normalizeSavedState } from "./saves";
import { useStore } from "./store";

const state = useStore.getState;
const initial = state();
const current = () => state().chars[state().currentId!];
const roll = () => state().lastRoll!;
afterEach(() => {
  vi.restoreAllMocks();
  useStore.setState(initial);
});

function start() {
  const c = blankCharacter();
  c.classes = [{classId:"rogue",subclassId:"thief",level:20,hpRolls:[]}];
  c.base.dex = 16;
  c.hp.current = 70;
  c.inventory.push({ uid:"blade",baseId:"dagger",magicId:null,custom:null,qty:1,equipped:true,attuned:false });
  useStore.setState({ chars:{[c.id]:c},currentId:c.id,history:[],physicalDice:true,rollMode:"disadvantage" });
  const sheet = derive(c);
  const attack = personalAttack(c, sheet);
  attack.shoot(sheet.attacks[0]);
  return attack;
}

function reopen() {
  const saved = normalizeSavedState(JSON.parse(JSON.stringify({
    chars:state().chars, currentId:state().currentId, history:state().history,
  })), true);
  expect(saved.quarantined).toEqual([]);
  useStore.setState({ ...saved, lastRoll:null, physicalPrompt:null });
  personalAttack(current(), derive(current())).resume();
}

it("preserves a forced hit on a natural 1 without turning it into a critical or a second action", () => {
  start();
  expect(state().rollMode).toBe("disadvantage");
  state().physicalPrompt!.submit(1);
  const {id, total} = roll();
  expect(roll().fumble).toBe(true);
  expect(state().rollMode).toBe("normal");
  expect(markHit(id,"Удача")).toBe(true);
  expect(markHit(id,"Удача")).toBe(false);
  expect(replaceD20(id,20,"Поздний переброс")).toBe(false);
  reopen();
  expect(roll()).toMatchObject({id,total,face:1,forcedHit:"Удача",crit:false,fumble:false});
  expect(state().history[0]).toMatchObject({id,total,face:1,forcedHit:"Удача",crit:false,fumble:false});
  expect(current().turn?.attacks).toBe(1);
  const hit = roll().followUp!;
  hit.run(false,[]);
  expect(state().physicalPrompt?.formula).toBe("1к4 + 3");
  state().physicalPrompt!.submit(6);
  hit.run(false,[]);
  expect(current().pendingAttack).toBeUndefined();
  expect(state().history).toHaveLength(2);
  expect(markHit(id,"Удача")).toBe(false);
});

it("resumes the lower replacement face and the exact paid bonus, once per source", () => {
  start();
  state().physicalPrompt!.submit(19);
  const {id,total} = roll();
  expect(applyRollBonus(id,4,"Вдохновение")).toBe(true);
  expect(applyRollBonus(id,6,"Вдохновение")).toBe(false);
  expect(replaceD20(id,0,"Переброс")).toBe(false);
  expect(replaceD20(id,6,"Переброс")).toBe(true);
  expect(replaceD20(id,20,"Переброс")).toBe(false);
  reopen();
  expect(roll()).toMatchObject({ id, total:total-13+4,face:6,applied:["Вдохновение","Переброс"] });
  expect(roll().dice).toContain("Физический");
  expect(roll().faces).toBeUndefined();
  expect(applyRollBonus(id,4,"Вдохновение")).toBe(false);
  expect(applyRollBonus(id,5,"Вдохновение","undo")).toBe(false);
  expect(applyRollBonus(id,4,"Вдохновение","undo")).toBe(true);
  expect(applyRollBonus(id,4,"Вдохновение","undo")).toBe(false);
  expect(current().pendingAttack?.last.total).toBe(total-13);
  expect(state().history).toHaveLength(1);
  expect(state().history[0].total).toBe(total-13);
});

it("treats a negative modifier as an actual change and updates the outcome", () => {
  const onAdjust = vi.fn();
  useStore.getState().pushRoll({label:"Проверка",dice:"к20: 13",face:13,total:13,
    parts:[{label:"к20",value:13}],contextKind:"check",describe:n=>n>=12?"Успех":"Провал",onAdjust});
  const {id}=roll();
  expect(applyRollBonus(id,-2,"Вспышка гения")).toBe(true);
  expect(applyRollBonus(id,-2,"Вспышка гения")).toBe(false);
  expect(roll()).toMatchObject({total:11,verdict:"Провал"});
  expect(state().history[0].parts[1]).toEqual({label:"Вспышка гения",value:-2});
  expect(applyRollBonus(id,-2,"Вспышка гения","undo")).toBe(true);
  expect(roll()).toMatchObject({total:13,verdict:"Успех"});
  expect(onAdjust.mock.calls).toEqual([[11],[13]]);
});

it("shows both dice of one type in the dialog and saved history without using up the next d20 mode", () => {
  useStore.setState({rollMode:"advantage", physicalDice:false});
  rollDamage("Огненный снаряд",{dice:[{d:10,n:2},{d:8,n:1}],flat:3},{damageType:"fire",maxDice:true});
  expect(roll().total).toBe(31);
  expect(state().rollMode).toBe("advantage");
  const saved=normalizeSavedState(JSON.parse(JSON.stringify({chars:{},history:state().history})));
  for (const history of [false,true]) {
    const html=renderToStaticMarkup(createElement(DamageBreakdown,{roll:history?saved.history![0]:roll(),history}));
    expect(html).toContain("2к10 + 1к8 + 3");
  }
});

const bond = "Усиленная связь";
const strikes = "Благословлённые удары";
const fire = { d:8, type:"fire" } as const;
const radiant = { d:8, type:"radiant" } as const;

function flame(physicalDice: boolean) {
  const c=blankCharacter();
  c.classes=[
    {classId:"druid",subclassId:"wildfire",level:6,hpRolls:[]},
    {classId:"warlock",subclassId:"fiend",level:1,hpRolls:[]},
    {classId:"sorcerer",subclassId:"draconic",level:3,hpRolls:[]},
  ];
  c.hp.current=12;
  c.spells=[{id:"produce-flame",classId:"druid",prepared:true},{id:"hex",classId:"warlock",prepared:true}];
  c.concentration="hex";
  markSpellEffect(c,"hex",1,"other");
  divineState(c).spirit={hp:35,max:35,expires:3600};
  const list=listedSpells(c,derive(c)).find(l=>l.spell.id==="produce-flame")!;
  useStore.setState({currentId:c.id,chars:{[c.id]:c},history:[],lastRoll:null,physicalDice,rollMode:"normal"});
  // A second target keeps the first damage available across a reload.
  resolveSpell(c,{classId:"druid",spellId:"produce-flame",access:spellListKey(list),target:"other",
    slot:0,source:"",meta:"twinned",throwFlame:true,targets:["Огр","Тролль"]});
  if (physicalDice) state().physicalPrompt!.submit(15);
  expect(roll().riders?.some(r=>r.id==="hex")).toBe(true);
  roll().followUp!.run(false,["hex"]);
  if (physicalDice) state().physicalPrompt!.submit(13);
  expect(current().pendingSpell?.stage).toBe("damage");
  return roll();
}

function reopenSpell() {
  const original=roll();
  const saved=normalizeSavedState(JSON.parse(JSON.stringify({
    chars:state().chars,currentId:state().currentId,history:state().history,
  })),true);
  expect(saved.quarantined).toEqual([]);
  useStore.setState({...saved,lastRoll:null,physicalPrompt:null});
  const c=current(), pending=c.pendingSpell!;
  resolveSpell(c,pending,undefined,pending);
  for(const item of [roll(),pending.last!,state().history[0]]) {
    expect(item.id).toBe(original.id);
    expect(item.total).toBe(original.total);
    expect(item.parts).toEqual(original.parts);
    expect(item.faces).toEqual(original.faces);
    expect(item.dice).toEqual(original.dice);
    expect(item.applied).toEqual(original.applied);
    expect(item.groups).toEqual(original.groups);
    expect(item.declared).toEqual(original.declared);
    expect(item.formula).toBe(original.formula);
    expect(item.damageType).toBe(original.damageType);
  }
  expect(rollEffects(roll())).toEqual(rollEffects(state().history[0]));
  expect(state().history).toHaveLength(2);
}

it("keeps the fire d8 before Hex and preserves the paid mark, groups and first target on resume",()=>{
  const original=flame(false);
  const [base,hex]=original.groups!;
  expect([base.type,hex.type]).toEqual(["fire","necrotic"]);
  expect(original.faces?.map(f=>f.d)).toEqual([8,8,6]);
  const use=vi.fn(()=>{
    state().update(current().id,x=>{divineState(x).spirit!.enhanced=true;},bond);
    return true;
  });
  expect(applyRollBonus(original.id,5,bond)).toBe(false);
  expect(applyRollDie(original.id,5,bond,fire,use)).toBe(true);
  expect(roll().total).toBe(original.total+5);
  expect(roll().groups).toEqual([{...base,count:3,total:base.total+5,formula:"2к8 + 1к8"},hex]);
  expect(roll().faces).toEqual([...original.faces!.slice(0,2),{d:8,v:5},original.faces![2]]);
  expect(rollEffects(roll())).toMatchObject([
    {type:"fire",dice:[8,8,8],total:base.total+5},
    {type:"necrotic",dice:[6],total:hex.total},
  ]);
  expect(roll().parts.reduce((n,p)=>n+Number(p.value),0)).toBe(roll().total);
  reopenSpell();
  expect(current().profiles?.divine?.spirit?.enhanced).toBe(true);
  expect(applyRollDie(roll().id,6,bond,fire,use)).toBe(false);
  expect(use).toHaveBeenCalledTimes(1);
  roll().next!.run();
  expect(current().pendingSpell?.outcomes).toEqual(["Огр · "+(original.total+5)]);
  expect(applyRollDie(original.id,4,bond,fire,use)).toBe(false);
  expect(use).toHaveBeenCalledTimes(1);
});

it("preserves a hand-entered combined total and the separately confirmed d8 without reconstructing faces",()=>{
  const original=flame(true);
  const pay=vi.fn(()=>true);
  for(const v of [0,9,2.5,NaN]) expect(applyRollDie(original.id,v,bond,fire,pay)).toBe(false);
  expect(pay).not.toHaveBeenCalled();
  expect(applyRollDie(original.id,4,bond,fire,()=>false)).toBe(false);
  expect(roll()).toBe(original);
  expect(applyRollDie(original.id,4,bond,fire,pay)).toBe(true);
  expect(roll().total).toBe(17);
  expect(roll().faces).toBeUndefined();
  expect(roll().groups).toBeUndefined();
  expect(roll().declared?.slice(0,2)).toEqual(original.declared);
  expect(roll().declared?.[2]).toMatchObject({type:"fire",formula:"1к8",label:expect.stringContaining(bond)});
  expect(roll().note).toBe(original.note);
  expect(rollEffects(roll()).every(g=>g.total===undefined)).toBe(true);
  expect(physicalDamage(roll().dice)?.counts.get(8)).toBe(3);
  expect(roll().parts).toEqual([{label:bond+" · 1к8",value:4}]);
  reopenSpell();
  expect(applyRollDie(original.id,4,bond,fire,pay)).toBe(false);
  expect(pay).toHaveBeenCalledTimes(1);
});

it("keeps a radiant addition separate from fire and Hex, including when it was added first",()=>{
  const original=flame(false);
  expect(applyRollDie(original.id,4,strikes,radiant)).toBe(true);
  expect(roll().groups?.slice(0,2)).toEqual(original.groups);
  expect(applyRollDie(original.id,3,bond,fire)).toBe(true);
  expect(roll().total).toBe(original.total+7);
  expect(rollEffects(roll())).toMatchObject([
    {type:"fire",dice:[8,8,8],total:original.groups![0].total+3},
    {type:"necrotic",dice:[6],total:original.groups![1].total},
    {type:"radiant",dice:[8],total:4},
  ]);
  reopenSpell();
});

it("adds the die once to an existing type or healing, even after a critical, and rejects incompatible dice",()=>{
  useStore.setState({physicalDice:false});
  rollDamage("Лечение",{dice:[{n:1,d:8}],flat:3},{effectKind:"heal",maxDice:true});
  expect(applyRollDie(roll().id,5,strikes,radiant)).toBe(false);
  expect(applyRollDie(roll().id,5,bond,{type:"healing",d:8})).toBe(true);
  expect(rollEffects(roll())).toMatchObject([{kind:"heal",formula:"1к8 + 3 + 1к8",total:16,dice:[8,8]}]);
  rollDamage("Сияние",{dice:[{n:1,d:6}],flat:0},{damageType:"radiant",crit:true,maxDice:true});
  expect(applyRollDie(roll().id,6,bond,fire)).toBe(false);
  expect(applyRollDie(roll().id,3,strikes,radiant)).toBe(true);
  expect(rollEffects(roll())).toMatchObject([{type:"radiant",formula:"2к6 + 1к8",total:15,dice:[6,6,8]}]);
  rollDamage("Лёд",{dice:[{n:1,d:6}],flat:2},{damageType:"cold",maxDice:true});
  expect(applyRollDie(roll().id,5,strikes,radiant)).toBe(true);
  expect(roll().damageType).toBeUndefined();
  expect(rollEffects(roll())).toMatchObject([{type:"cold",total:8,dice:[6]},{type:"radiant",total:5,dice:[8]}]);
});

it("restores missing expressions in older rolls and refuses an inconsistent group before paying",()=>{
  const original=flame(false);
  const groups=original.groups!.map(({formula,...g})=>g);
  const pay=vi.fn(()=>true);
  useStore.setState({lastRoll:{...original,groups:groups.map((g,i)=>({...g,total:g.total+(i===0?1:-1)}))}});
  expect(applyRollDie(original.id,4,bond,fire,pay)).toBe(false);
  expect(pay).not.toHaveBeenCalled();
  useStore.setState({lastRoll:{...original,groups}});
  expect(applyRollDie(original.id,4,bond,fire,pay)).toBe(true);
  expect(rollEffects(roll()).map(g=>g.formula)).toEqual(["2к8 + 1к8","1к6"]);
  reopenSpell();
  state().pushRoll({label:"Лечение",dice:"Физический бросок · 1к4 + 4",total:6,parts:[],damageType:"healing"});
  expect(applyRollDie(roll().id,5,bond,{type:"healing",d:8})).toBe(true);
  expect(rollEffects(roll())).toMatchObject([{kind:"heal",formula:"1к4 + 4 + 1к8",total:11}]);
  expect(roll().faces).toBeUndefined();
  expect(roll().note).toContain(bond);
});
