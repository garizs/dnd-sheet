import { browser, check, career, hero, hp, slots, expect, gear, action, nav, prepared, rig, inspect } from "./divine-browser.mjs";

const wild="wild-shape", moon="moon-combat-wild-shape";
const wolf={id:"dire-wolf",name:"Лютый волк",max:37,current:37,ac:14,con:2,remaining:7200,merged:["leather-armor","shield"]};
const druid=(sub="moon",level=5,opts={})=>hero("Веда",[career("druid",level,sub)],23,{
  base:{str:9,dex:15,con:11,int:11,wis:17,cha:9},skills:["perception","nature"],
  inventory:[gear("leather-armor"),gear("shield")],
  spells:prepared("druid","produce-flame","guidance","thorn-whip","healing-word","cure-wounds","entangle","goodberry","faerie-fire","barkskin","moonbeam","call-lightning","dispel-magic"),
  ...opts
});
const bolts={concentration:"call-lightning",concentrationSlot:3,slotsUsed:slots(0,0,1),
  vitals:{cast:1,effects:[{id:"call-lightning",slot:3,classId:"druid",target:"other",concentration:true,cast:1,remaining:600}]}};
const body=(current=37,opts={})=>druid("moon",5,{...bolts,used:{[wild]:1},vitals:{...bolts.vitals,form:{...wolf,current}},...opts});
const pick=async ({p,tap,$},id=moon)=>{
  await tap(action($,id));
  await p.getByLabel("Поиск облика").fill("лютый");
  await tap($('[data-shape="dire-wolf"]'));
};
const mark=async ({tap,p})=>tap(p.getByText("Видели зверя · согласовано с мастером"));

await check("druid-02",druid("moon",5,{...bolts,turn:{action:"Призыв молнии"}}),async ctx=>{
  const {p,tap,$,snap,reload,btn,state}=ctx;
  await snap("before");
  await pick(ctx);
  await expect(btn("Стать волком · ▲ · 1")).toBeDisabled();
  expect((await snap("unfamiliar")).used[wild]??0).toBe(0);
  await mark(ctx);
  await snap("ready");
  await tap("Стать волком · ▲ · 1");
  await expect($(".vital-ac")).toContainText("КД 14");
  await expect($(".vital-hp")).toContainText("37/37");
  await expect($(".vital-initiative")).toContainText("+2");
  const paid=await snap("transformed");
  expect(paid.used[wild]).toBe(1);expect(paid.hp.current).toBe(23);expect(paid.slotsUsed[2]).toBe(1);
  expect(paid.concentration).toBe("call-lightning");expect(paid.turn.bonus).toContain("Лютый волк");
  await tap(nav($,"Лист"));await snap("sheet");
  expect((await reload()).vitals.form).toMatchObject({max:37,ac:14,current:37});
});

for(const n of [10,9])await check("druid-05"+(n===9?"-fail":""),body(),async ({p,$,tap,snap,face,editor,reload})=>{
  await snap("before");await editor();await $("#vital-amount").fill("24");
  await face(n);
  await $("#vital-amount").press("Enter");
  await expect($("dialog.roll[open] .total")).toHaveText(String(n+2));
  const now=await snap("concentration");
  expect(now.vitals.form.current).toBe(13);
  expect(now.history[0].label).toContain("Сл 12");
  expect((await reload()).concentration).toBe(n===10?"call-lightning":null);
});
for(const n of [9,4])await check("druid-06"+(n===4?"-exact":""),body(4,{turn:{bonus:"Занято"}}),async ({$,input,face,snap,reload})=>{
  await snap("before");await face(12);await input(n);
  const now=await snap("overflow");expect(now.hp.current).toBe(23-(n-4));
  expect(now.vitals.form).toBeUndefined();expect(now.deathSaves).toMatchObject({ok:0,fail:0});
  await expect($(".vital-ac")).toContainText("КД 16");
  expect((await reload()).hp.current).toBe(now.hp.current);
});
await browser.close();
