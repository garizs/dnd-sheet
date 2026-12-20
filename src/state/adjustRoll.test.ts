import { afterEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { blankCharacter } from "../rules/character";
import { derive } from "../rules/derive";
import { DamageBreakdown } from "../ui/DamageType";
import { rollDamage } from "../ui/roll";
import { personalAttack } from "../ui/tabs/useWeaponAttack";
import { applyRollBonus, markHit, replaceD20 } from "./adjustRoll";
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
