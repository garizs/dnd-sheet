import { browser, check, career, hero, hp, slots, expect, gear, action, nav, prepared, rig, swapPrepared, enablePhysical, submitPhysical } from "./divine-browser.mjs";

import { phone, smallest } from "./viewports.mjs";
import { packedName } from "@garizs/dnd-ui/drawings";
import art from "@garizs/dnd-ui/registry/art-index.json" with {type:"json"};
import hashes from "@garizs/dnd-ui/registry/bg3-lock.json" with {type:"json"};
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
  const button=btn("Стать волком · ▲ · 1");
  await expect(button.locator("xpath=ancestor::dialog")).toHaveAttribute("data-mode","blocked");
  await expect(button.locator('[data-price="bonus"] [data-economy="bonus"]')).toBeVisible();
  await expect(button.locator('[data-price="resource"] [data-resource="wild-shape"]')).toHaveCount(1);
  expect((await snap("unfamiliar")).used[wild]??0).toBe(0);
  await mark(ctx);
  const preview=btn("Стать волком · ▲ · 1").locator('xpath=ancestor::dialog');
  await expect(preview).toHaveAttribute("data-mode","apply");
  await expect(preview.locator('[data-fact="armor"]')).toHaveCount(1);
  await expect(preview.locator('[data-art="resource:wild-shape"] img')).toBeVisible();
  await preview.locator("select").first().selectOption("worn");await expect(preview).toContainText("КД 16 → 13");
  expect((await snap("armor-preview")).used[wild]??0).toBe(0);
  await preview.locator("select").first().selectOption("merged");
  await preview.locator("select").last().selectOption("worn");await expect(preview).toContainText("КД 16 → 16");
  expect((await snap("worn-preview")).used[wild]??0).toBe(0);
  await preview.locator("select").last().selectOption("merged");await expect(preview).toContainText("КД 16 → 14");
  await snap("ready");
  await tap("Стать волком · ▲ · 1");
  await expect($(".vital-ac")).toContainText("КД 14");
  await expect($(".vital-hp")).toContainText("37/37");
  await expect($(".vital-initiative")).toContainText("+2");
  await expect($(".divine-body .game-row-main").filter({hasText:"Лечение ячейкой"}).locator('[data-art="feature:moon-combat-wild-shape#1"] img')).toHaveCount(1);
  await tap("Состояния");
  await expect(ctx.dialog().locator(".res-balance")).toHaveText("37/37");
  await expect(ctx.dialog().locator('[data-fact="speed"]')).toContainText("50 фт");await snap("conditions");await ctx.close();
  const paid=await snap("transformed");
  expect(paid.used[wild]).toBe(1);expect(paid.hp.current).toBe(23);expect(paid.slotsUsed[2]).toBe(1);
  expect(paid.concentration).toBe("call-lightning");expect(paid.turn.bonus).toContain("Лютый волк");
  await tap(nav($,"Лист"));await snap("sheet");
  await tap("Навыки");const perception=$(".main-skill-group .main-check").filter({hasText:"Внимательность"});
  await expect(perception).toContainText("+7");await perception.scrollIntoViewIfNeeded();await snap("perception");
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

await check("druid-01",druid(),async ({p,tap,$,snap,close,reload,dialog})=>{
  await snap("before");
  await tap("III"); await tap(/^Призыв молнии · /);
  expect((await snap("spell")).slotsUsed[2]).toBe(0);await close();
  await tap(/^Призыв молнии · /);
  await rig(p,[5,10],[7,10],[5,10]);
  await tap(/Наложить и бросить/);
  await expect($("dialog.roll[open] .total")).toHaveText("17");
  await expect(dialog()).toContainText("8");
  const cast=await snap("cast");
  expect(cast.slotsUsed[2]).toBe(1);expect(cast.turn.action).toContain("молнии");
  expect((await reload()).concentration).toBe("call-lightning");
});
await check("druid-03",body(),async ({p,tap,$,snap,close,doneRoll,reload,dialog})=>{
  await snap("before");
  const filter=await p.getByRole("button",{name:"Заговоры",exact:true}).boundingBox();
  expect(filter.y+filter.height).toBeLessThanOrEqual((await $(".bottomnav").boundingBox()).y);
  const repeat=$('[data-mechanic="row"][data-kind="spell"]').filter({hasText:"Ударить снова"});
  const repeatCost=async holder=>{
    await expect(holder.locator('[data-mechanic="effects"] [data-formula="3к10"][data-damage-type="lightning"]')).toHaveCount(1);
    await expect(holder.locator('[data-fact="save"][data-save-ability="ЛОВ"][data-dc="15"]')).toHaveCount(1);
    await expect(holder.locator('[data-price="action"]')).toHaveCount(1);
    await expect(holder.locator('[data-price="slot"]')).toHaveCount(0);
  };
  await repeatCost(repeat);
  await tap(repeat.locator(".game-row-main"));
  await repeatCost(dialog());
  await tap(p.getByText("Точка под тучей выбрана"));
  await tap("Ударить снова · 3к10");
  const paid=await snap("repeat");expect(paid.slotsUsed[2]).toBe(1);expect(paid.turn.action).toBe("Ударить снова");
  await doneRoll(); await expect($(".divine-group .game-row").first()).toHaveAttribute("data-muted","true");
  await repeatCost(repeat);
  await expect(repeat.locator('[data-fact="reason"]')).toBeVisible();
  await tap("I");await tap(/^Лечащее слово · /);
  await snap("blocked");await expect(dialog()).toContainText(/облик/);await close();
  await tap("Прервать концентрацию · Призыв молнии");
  expect((await reload()).concentration).toBeNull();
  await expect($(".game-row-title").filter({hasText:"Ударить снова"})).toHaveCount(0);
});
await check("druid-03-small",body(),async ({$,snap,reload})=>{
  await snap("first");
  const bottom=(await nav($,"Бой").boundingBox()).y;
  for(const level of [1,2,3]){
    const slot=$('.slot-price[data-mode="stock"][data-source="ordinary"][data-level="'+level+'"]').first();
    await expect(slot).toBeVisible();
    const r=await slot.boundingBox();
    expect(r.y+r.height).toBeLessThanOrEqual(bottom);
  }
  expect((await reload()).vitals.form.current).toBe(37);
},phone(390));
for(const outcome of ["hit","miss","reaction"])await check("druid-04"+(outcome==="hit"?"":"-"+outcome),body(),async ({p,tap,$,hold,snap,face,dialog,close,reload,doubleTap})=>{
  await snap("before");await face(12);
  const row=$(".divine-group .game-row-main").filter({hasText:outcome==="reaction"?"Атака по возможности":"Укус"}).first();
  if(outcome==="hit")await doubleTap(row);else await tap(row);
  await expect($("dialog.roll[open] .total")).toHaveText("17");const attack=await snap("attack");
  expect(attack.history).toHaveLength(1);if(outcome!=="reaction")expect(attack.turn.reaction).toBeFalsy();
  if(outcome==="hit"){
    await hold($("dialog.roll[open] .roll-info"));
    await expect(dialog().locator('[data-fact="save"][data-save-ability="СИЛ"][data-dc="13"]')).toHaveCount(1);
    await snap("hold");await close();
    await expect($("dialog.roll[open] .total")).toHaveText("17");
    await tap(/Попал/); await expect(dialog()).toContainText("СИЛ против 13");await snap("damage");
  } else await tap("Промах");
  const now=await reload();expect(now.turn[outcome==="reaction"?"reaction":"action"]).toContain("Укус");
  expect(now.turn[outcome==="reaction"?"action":"reaction"]).toBeFalsy();
});
await check("druid-07",body(13),async ({tap,$,snap,reload})=>{
  await snap("before");
  await tap($(".game-row-main").filter({hasText:"Вернуться"}).first());await tap("Вернуться · ▲");
  await expect($(".vital-ac")).toContainText("КД 16");
  const result=await reload();expect(result.hp.current).toBe(23);expect(result.vitals.form).toBeUndefined();
  expect(result.concentration).toBe("call-lightning");expect(result.slotsUsed[2]).toBe(1);expect(result.turn.bonus).toBe("Вернуться");
});
await check("druid-11",body(13),async ({p,tap,$,snap,doneRoll,reload})=>{
  await snap("before");await tap($(".game-row-main").filter({hasText:"Лечение ячейкой"}).first());
  await tap("Отметить только бонусное действие");
  const slot=$('.divine-stack button:has(.slot-price[data-source="ordinary"][data-level="2"][data-mode="choice"])');
  await expect(slot).toContainText(/II.*3\/3/);await tap(slot);
  await tap(/Отметить ячейку II/);await snap("manual");
  await rig(p,[4,8],[5,8]);await tap("Бросить 2к8");
  await expect($("dialog.roll[open] .total")).toHaveText("9");await snap("result");
  await doneRoll(); await tap("Внести 9 хитов");
  const now=await reload();expect(now.vitals.form.current).toBe(22);expect(now.slotsUsed).toEqual(slots(0,1,1));
  expect(now.used[wild]).toBe(1);expect(now.hp.current).toBe(23);
  await cross(tap);await tap($(".game-row-main").filter({hasText:"Вернуться"}).first());await tap("Вернуться · ▲");
  await expect($(".game-row-main").filter({hasText:"Лечение ячейкой"})).toHaveCount(0);
  const outside=await snap("outside");expect(outside.vitals.form).toBeUndefined();expect(outside.hp.current).toBe(23);
});
for(const source of ["created","pact"])await check("druid-11-"+source,body(29,{
  classes:[career("druid",5,"moon"),career("sorcerer",3,"draconic"),career("warlock",3,"fiend")],
  slotsUsed:slots(4),resourceEffects:{createdSlots:slots(1)}
}),async ({$,tap,btn,snap,reload})=>{
  await tap($(".game-row-main").filter({hasText:"Лечение ячейкой"}).first());
  const choice=(src,level)=>$('.divine-stack button:has(.slot-price[data-source="'+src+'"][data-level="'+level+'"][data-mode="choice"])');
  await expect(choice("ordinary",1)).toBeDisabled();
  await expect(choice("ordinary",1)).toContainText("0/4");
  await expect(choice("created",1)).toContainText("1/1");
  await expect(choice("pact",2)).toContainText("2/2");
  await snap("choices");await tap("Отметить только бонусное действие");
  await tap(choice(source,source==="pact"?2:1));
  const spend=btn("Отметить ячейку "+(source==="pact"?"Договор II":"Создана I"));
  await expect(spend.locator('.slot-price[data-source="'+source+'"][data-mode="preview"]')).toHaveCount(1);
  await tap(spend);await snap("paid");
  await expect($(".divine-modal [data-effect='heal']")).toHaveAttribute("data-formula",source==="pact"?"2к8":"1к8");
  const end=await reload();
  expect(end.slotsUsed).toEqual(slots(4));expect(end.pactUsed).toBe(source==="pact"?1:0);
  expect(end.resourceEffects.createdSlots).toEqual(slots(source==="created"?0:1));
  expect(end.vitals.form.current).toBe(29);expect(end.turn.bonus).toBeTruthy();
});
await check("druid-02-camel",druid(),async ({p,$,tap,close,snap,reload})=>{
  await tap(action($,moon));await p.getByLabel("Поиск облика").fill("верблюд");
  const row=$('[data-shape="camel"] [data-kind="choice"]');
  await expect(row).toContainText("Верблюд");
  const source=async scope=>{
    const img=scope.locator('[data-art="beast:camel"] img');
    await expect(img).toBeVisible();
    const asset=await img.evaluate(async el=>{await el.decode();return {width:el.naturalWidth,src:el.currentSrc}});
    expect(asset.width).toBeGreaterThan(0);
    return asset.src;
  };
  const listed=await source(row);
  await snap("search");await tap(row.locator(".game-row-main"));
  expect(await source($("dialog[open]").last())).toBe(listed);
  await snap("preview");await close();await close();
  expect((await reload()).used[wild]??0).toBe(0);
});
await check("druid-17",druid("moon",10,{used:{[wild]:1}}),async ({p,tap,$,btn,snap,rest,finish,close,reload,doubleTap})=>{
  const air=$('[data-shape="air-elemental"]');
  await tap(action($,moon)); await tap(air);await expect(btn("Принять облик · ▲ · 2")).toBeDisabled();
  await snap("one");await close();
  await expect($('[data-shape="dire-wolf"]')).toContainText("1");
  await close();await rest();await finish();await tap("Готово");
  await tap(action($,moon));await tap(air);await snap("two");
  await doubleTap(btn("Принять облик · ▲ · 2"));await expect($("dialog[open]")).toHaveCount(0);
  await expect($(".vital-hp")).toContainText("90/90");
  const paid=await snap("elemental");expect(paid.used[wild]).toBe(2);expect(paid.vitals.form.id).toBe("air-elemental");
  await tap("Завершить ход");await tap("Следующий ход");
  await tap($(".game-row-main").filter({hasText:"Вернуться"}).first()); await tap("Вернуться · ▲");
  const now=await reload();expect(now.used[wild]).toBe(2);expect(now.vitals.form).toBeUndefined();
});


async function cross(tap) { await tap("Завершить ход");await tap("Следующий ход"); }
const press = ($,title) => $(".game-row-main").filter({hasText:title}).first();
const advance = async (ctx,n) => {
  const {p,tap,$,rest}=ctx;
  await rest();await tap($(".rest-clock summary"));await tap("Учесть время без отдыха");
  await p.getByLabel("Прошло минут").fill(String(n));await tap($("dialog[open]").last().getByText("Учесть время без отдыха"));
};
const land={"circle-of-the-land":["circle-of-the-land-forest"]};
await check("druid-10",druid("land",5,{choices:land,slotsUsed:slots(1,1),spells:prepared("druid","produce-flame","guidance","thorn-whip","healing-word","cure-wounds","entangle","goodberry","faerie-fire","moonbeam","dispel-magic")}),async({p,tap,$,snap,reload,rest,finish,close})=>{
  await snap("before");await rest();await tap("II · ячейка 1");await tap("I · ячейка 1");await snap("three");
  await finish();await tap("Готово");await rest();await snap("blocked");await close();
  await tap(nav($,"Магия"));await p.getByLabel("Поиск в книге").fill("Призыв молнии");
  await expect($('[data-spell-level="3"] .game-row')).toContainText("Всегда");await snap("spells");
  const now=await reload();expect(now.used["act:natural-recovery"]).toBe(1);expect(now.slotsUsed).toEqual(slots());
});
await check("druid-12",druid("wildfire",5),async({p,tap,$,snap,doneRoll,dialog,reload})=>{
  await snap("before");await tap(action($,"wildfire-summon-wildfire-spirit"));await tap(p.getByText("Видимое свободное место до 30 фт"));
  await tap("Призвать духа · ●");await expect(dialog()).toContainText("ЛОВ против 15");await snap("arrival");await doneRoll();
  const spirit=press($,"Дух огня");await expect(spirit.locator(".res-balance")).toContainText("35/35");
  await expect(spirit.locator('[data-art="feature:wildfire-summon-wildfire-spirit#1"] img')).toHaveCount(1);
  await expect(spirit.locator('[data-fact="armor"]')).toContainText("КД 13");await tap(spirit);
  await tap("▲ Помощь");const order=await snap("order");expect(order.profiles.divine.spirit.order).toBe("Помощь");expect(order.used[wild]).toBe(1);
  await cross(tap);await expect(spirit).toContainText("Уклонение");
  const now=await reload();expect(now.profiles.divine.spirit.hp).toBe(35);expect(now.hp.current).toBe(23);
});
await check("druid-13",druid("stars",5,bolts),async({p,tap,$,snap,face,input,doneRoll,btn,reload})=>{
  await snap("before");await tap(action($,"stars-starry-form"));
  for(const [index,label] of ["Лучник","Чаша","Дракон"].entries()){
    const tile=$('[data-mechanic="choice-tile"]').filter({hasText:label});
    await expect(tile.locator('[data-art="feature:stars-starry-form#'+(index+1)+'"] img')).toBeVisible();
    await tap(label);await expect(btn(label)).toHaveAttribute("aria-pressed","true");
  }
  await snap("constellations");await tap("Принять форму · ▲");
  const shape=await snap("dragon");expect(shape.used[wild]).toBe(1);expect(shape.profiles.divine.stars.type).toBe("dragon");
  await face(4);await input(4);await expect($("dialog.roll[open] .total")).toHaveText("5");await snap("four");
  await tap("Дракон · заменить 4 на 10");await expect($("dialog.roll[open] .total")).toHaveText("11");await snap("ten");
  await doneRoll();await tap(nav($,"Лист"));
  await face(4);await tap($("button").filter({hasText:/Телосложение.*1/}).first());
  await expect($("dialog.roll[open] .total")).toHaveText("5");await expect(btn(/Дракон · заменить/)).toHaveCount(0);await snap("ordinary");
  const now=await reload();expect(now.concentration).toBe("call-lightning");expect(now.hp.current).toBe(19);
});
await check("druid-13-archer",druid("stars",5),async({tap,$,snap,face,reload})=>{
  await tap(action($,"stars-starry-form"));await tap("Лучник");await tap("Принять форму · ▲");
  const archer=$('[data-kind="ability"] .game-row-main').filter({hasText:"Лучник"}).filter({has:$('[data-effect="damage"][data-damage-type="radiant"]')}).first();
  await expect(archer.locator('[data-art="feature:stars-starry-form#1"] img')).toHaveCount(1);
  await expect(archer.locator('[data-price="free"]')).toHaveCount(1);await snap("initial");
  await face(9);await tap(archer);await expect($("dialog.roll[open] .total")).toHaveText("16");
  await tap("Промах");const first=await snap("spent");
  expect(first.used[wild]).toBe(1);expect(first.profiles.divine.stars.initial).toBeUndefined();
  await expect(archer.locator('[data-fact="reason"]')).toHaveCount(1);
  await cross(tap);await expect(archer.locator('[data-price="bonus"]')).toHaveCount(1);
  await face(11);await tap(archer);await expect($("dialog.roll[open] .total")).toHaveText("18");await tap("Промах");
  const end=await reload();expect(end.turn.bonus).toBe("Лучник");expect(end.used[wild]).toBe(1);
});
await check("druid-14",druid("spores",5),async({p,tap,$,snap,input,doneRoll,reload,dialog})=>{
  const halo="spores-halo-of-spores";
  await snap("before");await tap(action($,"spores-symbiotic-entity"));await tap("Пробудить споры · ●");
  const ready=await snap("symbiosis");expect(ready.hp.temp).toBe(20);expect(ready.used[wild]).toBe(1);
  await tap(action($,halo));await tap(p.getByText(/Видимая цель входит/));await tap("Провал · 2к4 · ◆");
  await expect(dialog()).toContainText("ТЕЛ против 15");await snap("double");await doneRoll();
  await expect($('[data-act="'+halo+'"] .game-row').first()).toHaveAttribute("data-muted","true");
  await input(20);await cross(tap);await tap(action($,halo));await expect(dialog()).toContainText("1к4");
  await snap("base");const now=await reload();expect(now.hp.temp).toBe(0);expect(now.profiles.divine.symbiosis).toBeUndefined();
});
const totemImages={
  "Медведь":["#0","Bear_Companion_Icon.webp"],
  "Ястреб":["#1","Aspect_of_the_Beast_Eagle_Icon.webp"],
  "Единорог":["/unicorn","Aspect_of_the_Beast_Stallion_Icon.webp"],
};
async function totemImage(parent,type) {
  const [suffix,file]=totemImages[type],key="feature:shepherd-spirit-totem"+suffix;
  expect(art[key]).toBe(file);
  const image=parent.locator('[data-art="'+key+'"] img');
  await expect(image).toHaveCount(1);
  await image.scrollIntoViewIfNeeded();
  await expect(image).toBeVisible();
  const current=await image.evaluate(async img=>{
    await img.decode();
    const rect=img.getBoundingClientRect(),style=getComputedStyle(img);
    const shown=img.naturalWidth>0&&rect.top>=0&&rect.bottom<=innerHeight&&
      rect.left>=0&&rect.right<=innerWidth&&Number(style.opacity)>0;
    return {shown,file:new URL(img.currentSrc).pathname.split("/").at(-1)};
  });
  expect(current).toEqual({shown:true,file:packedName(file,hashes[file])});
}
await check("druid-15",druid("shepherd",5),async({p,tap,$,snap,rest,finish,reload})=>{
  const totem="shepherd-spirit-totem";
  await snap("before");await tap(action($,totem));
  const options=$('[data-mechanic="choice-tile"]');await expect(options).toHaveCount(3);
  for(const name of Object.keys(totemImages)) await totemImage(options.filter({hasText:name}),name);
  await tap("Медведь");await snap("choices");await tap(p.getByText(/Видимая точка до 60/));
  await tap(p.getByText("Включить себя"));await p.getByLabel(/Союзники в ауре/).fill("Веда и Лада");
  await tap("Призвать тотем · ▲");const initial=await snap("totem");expect(initial.hp.temp).toBe(10);expect(initial.used[totem]).toBe(1);
  await cross(tap);await tap(press($,"Переместить тотем"));const moved=await snap("moved");expect(moved.hp.temp).toBe(10);
  expect(moved.used[wild]??0).toBe(0);expect(moved.turn.bonus).toBe("Переместить тотем");
  await rest();await finish();await tap("Готово");expect((await reload()).used[totem]??0).toBe(0);
});
for(const type of ["Ястреб","Единорог"])await check("druid-15-"+(type==="Ястреб"?"hawk":"unicorn"),druid("shepherd",5),async({p,tap,$,snap,doneRoll,reload})=>{
  const totem="shepherd-spirit-totem";
  await tap(action($,totem));
  const heading=$("dialog[open] .sheet-title").last();
  await totemImage(heading,"Медведь");
  await totemImage($('[data-mechanic="choice-tile"]').filter({hasText:type}),type);
  await tap(type);await totemImage(heading,type);
  await expect(heading.locator('[data-art="feature:shepherd-spirit-totem#0"]')).toHaveCount(0);
  await snap("chosen");await tap(p.getByText(/Видимая точка до 60/));
  await tap("Призвать тотем · ▲");const summoned=await snap("summoned");
  expect(summoned.used[totem]).toBe(1);expect(summoned.profiles.divine.totem.type).toBe(type);
  expect(summoned.hp.temp).toBe(0);
  if(type==="Ястреб"){
    const hawk=press($,"Дух ястреба");
    await expect(hawk.locator('[data-art="feature:shepherd-spirit-totem#1"] img')).toHaveCount(1);
    await tap(hawk);await expect(hawk.locator('[data-fact=reason]')).toHaveCount(1);
    expect((await snap("advantage")).turn.reaction).toBe("Дух ястреба");
  }else{
    const move=press($,"Переместить тотем");
    await totemImage(move,type);await cross(tap);
    await tap(move);await totemImage(move,type);
    const moved=await snap("moved");
    expect(moved.turn.bonus).toBe("Переместить тотем");
    expect(moved.used[totem]).toBe(1);expect(moved.profiles.divine.totem.type).toBe(type);
    await cross(tap);await tap(/^Лечащее слово · /);await tap("На союзника");await tap(/Наложить и бросить/);await doneRoll();
    const healing=press($,"Дух единорога");
    await totemImage(healing,type);await snap("healing");
    await tap(healing);await totemImage(heading,type);
    await tap(p.getByText("Все выбранные в ауре духа"));await tap(p.getByText("Включить себя"));
    await snap("aura");await tap("Применить лечение · +5");
    const result=await snap("healed");expect(result.hp.current).toBe(28);expect(result.slotsUsed[0]).toBe(1);
    expect(result.profiles.divine.healing).toBeUndefined();await expect(healing).toHaveCount(0);
    await totemImage(move,type);
  }
  const end=await reload();expect(end.used[totem]).toBe(1);expect(end.used[wild]??0).toBe(0);
});
await check("druid-16",druid("dreams",5),async({p,tap,$,snap,rest,finish,btn,dialog,doneRoll,reload})=>{
  const balm="dreams-balm-of-the-summer-court";
  await snap("before");await tap(action($,balm));await p.getByLabel("Получатель",{exact:true}).fill("Лада");await tap(p.getByText(/Видна цель в 120/));
  await tap("Отметить только бонусное действие");await tap(/Потратить к6/);await tap(/Потратить к6/);
  await expect(btn(/Потратить к6/)).toBeDisabled();const ready=await snap("two");expect(ready.used[balm]).toBe(2);
  await rig(p,[3,6],[4,6]);await tap("Бросить 2к6");await expect(dialog()).toContainText("лечение 7 и 2 временных хитов");
  await snap("result");await doneRoll();await rest("long");await finish();await tap("Готово");
  const now=await reload();expect(now.used[balm]??0).toBe(0);
});
await check("druid-18",druid("stars",6,{used:{"stars-star-map-guiding-bolt":2,[wild]:1}}),async({p,tap,$,snap,rest,finish,btn,reload,dialog})=>{
  const map="stars-star-map-guiding-bolt",omen="stars-cosmic-omen";
  await snap("before");await tap("I");await tap(/^Направленный снаряд · /);await tap("Карта");
  await snap("free");await tap(/Наложить и бросить/);await tap("Промах");const paid=await snap("paid");
  expect(paid.used[map]).toBe(3);expect(paid.used[omen]??0).toBe(0);expect(paid.slotsUsed[0]).toBe(0);
  await tap(nav($,"Магия"));await p.getByLabel("Поиск в книге").fill("Направленный снаряд");await snap("book");await tap(nav($,"Бой"));
  await cross(tap);await tap(/^Направленный снаряд · /);
  await expect(dialog()).toContainText("Ячейка");await snap("slot");await tap(/Наложить и бросить/);await tap("Промах");
  expect((await snap("cost")).used[wild]).toBe(1);
  await rest();await finish();await tap("Готово");
  await expect($(".divine-group .res-bar").first()).toContainText("2/2");await tap(nav($,"Умения"));await tap(p.getByText(/Другие запасы/));
  await expect($('.res-bar[data-resource="'+map+'"]')).toContainText("0/3");
  await expect($('.res-bar[data-resource="'+omen+'"]')).toContainText("3/3");await snap("supplies");await tap(nav($,"Бой"));
  const now=await reload();expect(now.used[map]).toBe(3);expect(now.used[omen]??0).toBe(0);expect(now.used[wild]??0).toBe(0);expect(now.slotsUsed[0]).toBe(1);
});
for(const level of [17,18,20])await check("druid-19-"+level,druid("moon",level,{vitals:{form:wolf},
  spells:prepared("druid","healing-word","barkskin","stoneskin")}),async({p,tap,$,snap,dialog,close,reload})=>{
  const before=await snap("before");
  for(const [name,min] of [["Лечащее слово",18],["Дубовая кора",20],["Каменная кожа",21]]){
    await tap(new RegExp("^"+name+" · "));await snap("gate-"+min);
    if(min>level){await expect(dialog()).toContainText(/облик/i);await expect(dialog().locator(".sheet-footer button.primary")).toBeDisabled();}
    else await expect(dialog().locator(".sheet-footer button.primary")).toBeEnabled();
    await close();
  }
  if(level===20)await expect($(".divine-group .res-bar").first()).toContainText(/ез ограничений/);
  const restored=await reload();expect(restored.vitals.form.current).toBe(37);expect(restored.slotsUsed).toEqual(before.slotsUsed);
});
await check("druid-20",body(13,{turn:{bonus:"Занято"}}),async ctx=>{
  const {$,tap,snap,reload}=ctx;
  const a=await snap("before");const b=await reload();expect(b.vitals.form).toEqual(a.vitals.form);expect(b.hp.current).toBe(23);expect(b.used[wild]).toBe(1);
  await expect($(".divine-body [data-act]").first().locator(".game-row")).toHaveAttribute("data-muted","true");
  await advance(ctx,120);await expect($(".vital-ac")).toContainText("КД 16");expect((await snap("expired")).vitals.form).toBeUndefined();
});


for(const asleep of [false,true])await check("druid-07-"+(asleep?"sleep":"rest"),body(11),async ({p,$,tap,rest,finish,doneRoll,snap,reload,face})=>{
  await rest();await tap($(".rest-healing summary"));
  const die=$(".rest-healing .rest-die");
  await expect(die).toContainText("к10 +2");await tap(die);await snap("selected");
  if(asleep){
    await tap($(".rest-clock summary"));await p.getByLabel("Сон, мин").fill("30");
    await expect(die).toContainText("к8 +1");
    await expect(die).toHaveAttribute("aria-pressed","false");
    await tap(die);await snap("body");
  }
  await face(8,asleep?8:10);await finish();
  await expect($("dialog.roll[open] .total")).toHaveText(asleep?"9":"10");
  await snap("rolled");await doneRoll();
  const summary=$(".rest-hp");
  if(asleep)await expect(summary).toContainText("23/33 → 32/33");
  else {
    await expect(summary).toContainText("Лютый волк");
    await expect(summary).toContainText("11/37 → 21/37");
    await expect(summary).toContainText("23/33");
    await expect(summary).toContainText("1 ч");
  }
  await snap("result");await tap("Готово");
  const end=await reload();expect(end.hp.current).toBe(asleep?32:23);
  if(asleep)expect(end.vitals.form).toBeUndefined();
  else expect(end.vitals.form).toMatchObject({current:21,diceUsed:1,remaining:3600});
  expect(end.hitDiceUsed[8]??0).toBe(asleep?1:0);
});
await check("druid-08",druid("moon",5,{used:{[wild]:2},slotsUsed:slots(0,0,1)}),async ctx=>{
  const {snap,reload,tap,rest,finish,$}=ctx;
  await snap("before");await rest();await finish();await tap("Готово");
  const short=await snap("short");expect(short.used[wild]??0).toBe(0);expect(short.slotsUsed[2]).toBe(1);
  await swapPrepared(ctx,"Лунный луч",9);
  const final=await reload();expect(final.spells.find(s=>s.id==="detect-magic")?.prepared).toBe(true);
  expect(final.slotsUsed[2]).toBe(0);
});
await check("druid-09",druid("land",3,{choices:land,classes:[career("druid",3,"land"),career("wizard",2,"evocation")],
  spells:prepared("druid","cure-wounds","healing-word","faerie-fire")}),async({p,tap,$,dialog,rest,close,reload,snap})=>{
  await snap("before");await tap(nav($,"Магия"));await p.getByLabel("Поиск в книге").fill("Лечение ран");await snap("book");
  await tap($('[data-spell-level="1"] .game-row-main').filter({hasText:"Лечение ран"}));
  await tap(dialog().getByRole("button",{name:/III 2\/2/}));await expect(dialog()).toContainText("3к8 + 4");
  await snap("shared");await close();await tap(nav($,"Бой"));await tap($(".divine-group .game-row-main").first());
  await p.getByLabel("Поиск облика").fill("акула");await expect(dialog()).toContainText("Плавание с 4 уровня");await expect(dialog()).toContainText("1 ч");
  await snap("swim");await close();
  await rest("long");await tap($(".rest-book .rest-die"));await $(".rest-book").getByLabel("Поиск в книге").fill("Призыв молнии");
  await expect($(".rest-book").getByRole("checkbox",{name:/Призыв молнии/})).toHaveCount(0);await snap("limited");await close();
  expect((await reload()).slotsUsed[2]).toBe(0);
});
await check("druid-20-ground",druid(),async ctx=>{
  const {p,tap,$,snap,reload}=ctx;
  await snap("before");await pick(ctx);await mark(ctx);await p.getByLabel("Щит",{exact:false}).filter({visible:true}).last().selectOption("ground");
  await tap("Стать волком · ▲ · 1");await snap("wolf");await advance(ctx,120);
  await expect($(".vital-ac")).toContainText("КД 14");const now=await reload();
  expect(now.inventory.find(i=>i.uid==="shield").equipped).toBe(false);expect(now.profiles.divine.ground).toContain("shield");
  await tap(press($,"Подобрать · Щит"));await expect($(".vital-ac")).toContainText("КД 14");await snap("picked");
  await tap(nav($,"Вещи"));await tap(p.getByLabel(/Надето или в руках · Щит/));await tap(nav($,"Бой"));
  await expect($(".vital-ac")).toContainText("КД 16");expect((await snap("equipped")).profiles.divine.ground).toBeUndefined();
});
await check("druid-access",body(13),async ({tap,$,snap,reload})=>{
  await snap("opening");
  await tap($(".vital-hp"));await snap("editor");await tap("Отдых");await snap("rest");
  expect((await reload()).vitals.form.current).toBe(13);
},smallest);

await check("druid-19-unlimited",druid("moon",20),async ctx=>{
  const {p,tap,$,snap,reload}=ctx;
  await snap("before");await pick(ctx);await mark(ctx);await tap("Стать волком · ▲ · Без ограничений");
  await expect($(".divine-group .res-bar").first()).toContainText(/ез ограничений/);
  await tap($(".divine-small summary"));await tap("Продлить без ограничений");
  const extend=$("dialog[open] .sheet-footer").getByRole("button",{name:"Продлить без ограничений"});
  await expect(extend).toContainText(/без ограничений/i);await tap(extend);
  expect((await snap("extend")).vitals.form.remaining).toBe(20*3600);
  const now=await reload();expect(now.used[wild]??0).toBe(0);expect(now.turn.bonus).toContain("Лютый волк");expect(now.vitals.form.max).toBe(37);
});
await check("druid-08-ritual",druid(),async({p,$,tap,snap,dialog,btn,reload})=>{
  await tap(nav($,"Магия"));
  await p.getByLabel("Поиск в книге").fill("Обнаружение магии");
  const row=$('.game-row:has([data-art="spell:detect-magic"])').first();
  await expect(row).toContainText("Не подготовлено");await snap("before");await tap(row.locator(".game-row-main"));
  await expect(btn("Ритуал · без ячейки")).toHaveCount(0);await snap("blocked");
  expect((await reload()).pendingSpell).toBeUndefined();
});

await check("druid-12-revival",druid("wildfire",14,bolts),async({p,tap,$,snap,doneRoll,dialog,input,close,reload,rest,finish})=>{
  const key="wildfire-blazing-revival";
  await snap("before");await tap(action($,"wildfire-summon-wildfire-spirit"));await tap(p.getByText("Видимое свободное место до 30 фт"));
  await tap("Призвать духа · ●");await doneRoll();
  await input(23);await expect(dialog()).toContainText("Огненное возрождение");await snap("choice");await close();
  const untouched=await snap("cancelled");expect(untouched.used[key]??0).toBe(0);expect(untouched.hp.current).toBe(23);
  await input(23);await tap(/Огненное возрождение · 43\/87/);
  const back=await snap("alive");expect(back.used[key]).toBe(1);expect(back.hp.current).toBe(43);
  expect(back.profiles.divine.spirit).toBeUndefined();expect(back.concentration).toBeNull();
  await rest("long");await finish();await tap("Готово");expect((await reload()).used[key]??0).toBe(0);
});
await check("druid-14-infection",druid("spores",6),async({p,tap,$,snap,btn,rest,finish,reload})=>{
  const key="spores-fungal-infestation";
  await snap("before");await tap(action($,key));await p.getByLabel("Цель",{exact:true}).fill("Гоблин");
  await p.getByLabel("Вид существа").selectOption("Гуманоид");await p.getByLabel("Размер").selectOption("Крошечный");
  await tap(p.getByText("Существо гибнет в 10 фт"));await expect(btn("Поднять зомби · ◆")).toBeDisabled();await snap("blocked");
  await p.getByLabel("Размер").selectOption("Маленький");await tap("Поднять зомби · ◆");
  const paid=await snap("raised");expect(paid.used[key]).toBe(1);expect(paid.turn.reaction).toContain("Грибковая инфекция");
  await expect($(".effect-read").filter({hasText:"Гоблин"})).toContainText("1 хит");
  await rest();await finish();await tap("Готово");const next=await reload();expect(next.used[key]).toBe(1);
  await expect($(".effect-read").filter({hasText:"Гоблин"})).toHaveCount(0);
});
await check("druid-07-companion",druid("moon",5,{choices:{"optional:druid":["wild-companion"]}}),async ctx=>{
  const {p,tap,$,snap,reload}=ctx;
  await snap("before");await tap(action($,"wild-companion"));
  await p.getByLabel("Вид фамильяра").fill("Сова");await tap(p.getByText("Свободное место в 10 фт"));await tap("Призвать фею · ●");
  const paid=await snap("familiar");expect(paid.used[wild]).toBe(1);expect(paid.vitals.form).toBeUndefined();
  expect(paid.vitals.features[0].remaining).toBe(7200);await advance(ctx,120);
  const next=await reload();expect(next.vitals.features).toHaveLength(0);expect(next.hp.current).toBe(23);
});
await check("druid-17-faces",druid("moon",14,{used:{[wild]:2},slotsUsed:slots(4,3,3,3,2,1,1)}),async({p,tap,$,snap,dialog,reload})=>{
  await snap("before");await tap(action($,"moon-thousand-forms"));await snap("spell");await expect(dialog()).toContainText("Без траты");
  await tap(dialog().locator(".sheet-footer button.primary"));
  const now=await reload();expect(now.concentration).toBe("alter-self");expect(now.slotsUsed).toEqual(slots(4,3,3,3,2,1,1));expect(now.used[wild]).toBe(2);
});

await check("druid-13-switch",druid("stars",10),async({p,tap,$,snap,btn,doneRoll,reload})=>{
  await snap("before");await tap(action($,"stars-starry-form"));await tap("Дракон");await tap("Принять форму · ▲");
  const current=await snap("dragon");expect(current.profiles.divine.stars.type).toBe("dragon");
  await cross(tap);const row=press($,"Звёздная форма · Дракон");await tap(row);await snap("switch");
  await tap("Чаша");const state=await snap("chalice");expect(state.used[wild]).toBe(1);expect(state.turn.bonus).toBeFalsy();
  await tap(/^Лечащее слово · /);await tap("На союзника");await tap(/Наложить и бросить/);await doneRoll();
  await tap(press($,"Дополнительное лечение"));await tap(p.getByText("Цель в 30 фт"));await tap(p.getByText("Лечить себя"));
  await rig(p,[3,8],[4,8]);await tap("Бросить и применить");await expect($("dialog.roll[open] .total")).toHaveText("11");
  await snap("rolled");await doneRoll();await expect(press($,"Дополнительное лечение")).toHaveCount(0);
  const now=await reload();expect(now.hp.current).toBe(34);expect(now.slotsUsed[0]).toBe(1);expect(now.used[wild]).toBe(1);
});
await check("druid-12-flame",druid("wildfire",10),async({p,tap,$,snap,btn,doneRoll,rest,finish,reload})=>{
  const key="wildfire-cauterizing-flames";
  await snap("before");await tap(action($,key));
  const choices=$('[data-mechanic="choice-tile"]');await expect(choices).toHaveCount(2);
  await tap(choices.filter({hasText:"Огонь"}).locator("button"));await expect($("dialog[open] [data-effect=damage][data-damage-type=fire]")).toHaveCount(1);
  await snap("fire");await tap(choices.filter({hasText:"Лечение"}).locator("button"));await tap(p.getByText("Лечить себя"));
  await expect(btn(/Лечение · 2к10/)).toBeDisabled();await tap(p.getByText(/Вижу, как цель/));
  await rig(p,[3,10],[6,10]);await tap(/Лечение · 2к10/);
  await expect($("dialog.roll[open] .total")).toHaveText("13");const now=await snap("success");expect(now.hp.current).toBe(36);expect(now.used[key]).toBe(1);
  await doneRoll();await rest("long");await finish();await tap("Готово");expect((await reload()).used[key]??0).toBe(0);
});

await check("druid-12-bond",druid("wildfire",6,{profiles:{divine:{spirit:{hp:40,max:40,expires:3600}}}}),async ({p,$,tap,btn,snap,face,dialog,reload})=>{
  await snap("before");await tap(/^Лечащее слово · /);await tap("На союзника");await face(2,4);await tap(/Наложить и бросить/);
  await expect(dialog().locator(".total")).toHaveText("6");await snap("prompt");await face(5,8);await tap("Усиленная связь · +1к8");
  await expect(dialog().locator(".total")).toHaveText("11");await expect(btn("Усиленная связь · +1к8")).toHaveCount(0);
  await snap("result");const now=await reload();expect(now.history[0].total).toBe(11);expect(now.slotsUsed[0]).toBe(1);
});

const druidBond = druid("wildfire",6,{used:{[wild]:1},profiles:{divine:{spirit:{hp:40,max:40,expires:3600}}}});
const mixed = {...druidBond,base:{...druidBond.base,cha:13},classes:[career("druid",6,"wildfire"),career("warlock",1,"fiend")],
 spells:[...druidBond.spells,...prepared("warlock","eldritch-blast","hex","armor-of-agathys")],
 concentration:"hex",concentrationSlot:1,pactUsed:1,
 vitals:{cast:1,effects:[{id:"hex",slot:1,classId:"warlock",target:"other",targetName:"Огр",concentration:true,cast:1,remaining:3600}]}};

for (const ray of [true,false]) for(const manual of [false,true]) {
 const id="druid-12-"+(ray?"ray":"bond")+"-"+(manual?"manual":"hex");
 await check(id,mixed,async ctx=>{
 const {p,tap,$,snap,face,dialog,btn,reload}=ctx;
 if(manual) await enablePhysical(ctx);
 const spell=ray?"scorching-ray":"produce-flame";
 await tap(ray?"II":"Заговоры");await tap($('.game-row-main:has([data-art="spell:'+spell+'"])').first());
 if(!ray)await tap("Метнуть сразу");
 if(!manual)await face(13);
 await tap(/^Наложить/);
 if(manual)await submitPhysical(ctx,13);
 await tap(/^Отмеченная цель/);
 if(!manual)await rig(p,[4,ray?6:8],[5,ray?6:8],[3,6]);
 await tap(/^Попал/);
 if(manual)await submitPhysical(ctx,12);
 const base=(await snap("base")).history[0];
 expect(base.total).toBe(12);
 expect((base.declared??base.groups).map(k=>k.type)).toEqual(["fire","necrotic"]);
 const bonus=btn("Усиленная связь · +1к8");
 if(manual){
   await expect(bonus).toBeDisabled();
   const field=dialog().getByLabel("Усиленная связь · грань к8");
   await field.fill("9");await expect(bonus).toBeDisabled();await field.fill("5");await expect(bonus).toBeEnabled();
 } else await face(5,8);
 await tap(bonus);await expect(bonus).toHaveCount(0);
 const boosted=await snap("extra");const r=boosted.history[0];
 expect(r.total).toBe(17);
 expect(boosted.profiles.divine.spirit.enhanced).toBe(true);
 if(manual){
   // The own dice are entered type by type, so the die of the spirit goes to the fire alone.
   expect(r.faces).toBeUndefined();expect(r.declared).toBeUndefined();
   expect(r.groups).toHaveLength(2);
   expect(r.groups[0]).toMatchObject({type:"fire", total:base.groups[0].total+5, formula:base.groups[0].formula+" + 1к8"});
   expect(r.groups[1]).toEqual(base.groups[1]);
 }else{
   expect(r.groups.map(g=>g.total)).toEqual([14,3]);expect(r.groups.map(g=>g.count)).toEqual([3,1]);
   expect(r.faces.map(f=>f.v)).toEqual([4,5,5,3]);expect(r.groups[1]).toEqual(base.groups[1]);
 }
 const reopened=await reload();expect(reopened.history[0]).toEqual(r);
 expect(reopened.concentration).toBe("hex");
 if(!ray){expect(reopened.vitals.effects.some(e=>e.id==="produce-flame")).toBe(false);return;}
 expect(reopened.pendingSpell.last.total).toBe(17);
 expect(reopened.pendingSpell.last.groups).toEqual(r.groups);
 expect(reopened.pendingSpell.last.declared).toEqual(r.declared);
 await tap("Продолжить · 1");await expect(bonus).toHaveCount(0); await expect(dialog().locator(".total")).toHaveText("17");
 // The sheet remembers who throws the dice, and the spell with its spent die survives.
 if(!manual)await face(13);
 await tap("Следующий луч");
 if(manual)await submitPhysical(ctx,13);
 else await rig(p,[2,6],[3,6]);
 await tap(/^Попал/);
 if(manual)await submitPhysical(ctx,5);
 await expect(dialog().locator(".total")).toHaveText("5");await expect(bonus).toHaveCount(0);
 const second=await snap("second");expect(second.slotsUsed[1]).toBe(1);
});
}

await check("druid-12-bond-late",mixed,async ({p,tap,$,snap,face,btn,dialog,reload})=>{
 await tap("Заговоры");await tap($(".game-row-main:has([data-art='spell:produce-flame'])").first());
 await tap(/^Наложить/);
 const effect=$(".effect-read:has([data-art='spell:produce-flame'])").first();
 await expect(effect).toContainText("Метнуть");await expect(effect).toContainText("10 мин");
 await effect.evaluate(el=>el.scrollIntoView({block:"center"}));
 await expect(effect.locator('[data-price="action"]')).toHaveCount(1);
 const held=await snap("held");expect(held.concentration).toBe("hex");expect(held.turn.action).toBeTruthy();
 await tap("Завершить ход");await tap("Следующий ход");
 await effect.evaluate(el=>el.scrollIntoView({block:"center"}));await snap("active");await tap(effect);await snap("throw");await face(13);await tap(/Метнуть пламя · к20/);
 await tap(/^Отмеченная цель/);await rig(p,[4,8],[5,8],[3,6]);await tap(/^Попал/);
 await expect(dialog().locator(".total")).toHaveText("12");await face(5,8);
 await tap("Усиленная связь · +1к8");
 const final=await snap("extra");expect(final.history[0].groups.map(g=>g.total)).toEqual([14,3]);
 expect(final.concentration).toBe("hex");expect(final.vitals.effects.some(e=>e.id==="produce-flame")).toBe(false);
 expect((await reload()).history[0].total).toBe(17);
});

await check("druid-12-bond-heal",druidBond,async ctx=>{
 const {p,tap,$,btn,dialog,snap,reload}=ctx;
 await enablePhysical(ctx);
 await tap($(".game-row-main:has([data-art='spell:healing-word'])").first());
 await tap("На союзника");await tap(/^Наложить/);await submitPhysical(ctx,6);
 const offer=btn("Усиленная связь · +1к8");
 await expect(offer).toBeDisabled();
 const first=await snap("base");expect(first.history[0].total).toBe(6);
 await dialog().getByLabel("Усиленная связь · грань к8").fill("5");await tap(offer);
 await expect(offer).toHaveCount(0);const extra=await snap("extra");
 expect(extra.history[0].effectKind).toBe("heal");expect(extra.history[0].total).toBe(11);expect(extra.hp).toEqual(first.hp);
 expect((await reload()).history[0]).toEqual(extra.history[0]);
});

await browser.close();
