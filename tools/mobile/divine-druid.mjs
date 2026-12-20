import { browser, check, career, hero, hp, slots, expect, gear, action, nav, prepared, rig, swapPrepared } from "./divine-browser.mjs";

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
  const preview=btn("Стать волком · ▲ · 1").locator('xpath=ancestor::dialog');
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
  await tap("III"); await tap("Открыть · Призыв молнии");
  expect((await snap("spell")).slotsUsed[2]).toBe(0);await close();
  await tap("Открыть · Призыв молнии");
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
  await tap($(".game-row-main").filter({hasText:"Ударить снова"}));
  await tap(p.getByText("Точка под тучей выбрана"));
  await tap("Ударить снова · 3к10");
  const paid=await snap("repeat");expect(paid.slotsUsed[2]).toBe(1);expect(paid.turn.action).toBe("Ударить снова");
  await doneRoll(); await expect($(".divine-group .game-row").first()).toHaveAttribute("data-muted","true");
  await tap("I");await tap("Открыть · Лечащее слово");
  await snap("blocked");await expect(dialog()).toContainText(/облик/);await close();
  await tap("Прервать концентрацию · Призыв молнии");
  expect((await reload()).concentration).toBeNull();
  await expect($(".game-row-title").filter({hasText:"Ударить снова"})).toHaveCount(0);
});
for(const outcome of ["hit","miss","reaction"])await check("druid-04"+(outcome==="hit"?"":"-"+outcome),body(),async ({p,tap,$,hold,snap,face,dialog,close,reload,doubleTap})=>{
  await snap("before");await face(12);
  const row=$(".divine-group .game-row-main").filter({hasText:outcome==="reaction"?"Атака по возможности":"Укус"}).first();
  if(outcome==="hit")await doubleTap(row);else await tap(row);
  await expect($("dialog.roll[open] .total")).toHaveText("17");const attack=await snap("attack");
  expect(attack.history).toHaveLength(1);if(outcome!=="reaction")expect(attack.turn.reaction).toBeFalsy();
  if(outcome==="hit"){
    await hold($("dialog.roll[open] .roll-info"));await snap("hold");await close();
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
  await expect(spirit.locator('[data-fact="armor"]')).toContainText("КД 13");await tap(spirit);
  await tap("▲ Помощь");const order=await snap("order");expect(order.profiles.divine.spirit.order).toBe("Помощь");expect(order.used[wild]).toBe(1);
  await cross(tap);await expect(spirit).toContainText("Уклонение");
  const now=await reload();expect(now.profiles.divine.spirit.hp).toBe(35);expect(now.hp.current).toBe(23);
});
await check("druid-13",druid("stars",5,bolts),async({p,tap,$,snap,face,input,doneRoll,btn,reload})=>{
  await snap("before");await tap(action($,"stars-starry-form"));await tap("Дракон");await tap("Принять форму · ▲");
  const shape=await snap("dragon");expect(shape.used[wild]).toBe(1);expect(shape.profiles.divine.stars.type).toBe("dragon");
  await face(4);await input(4);await expect($("dialog.roll[open] .total")).toHaveText("5");await snap("four");
  await tap("Дракон · заменить 4 на 10");await expect($("dialog.roll[open] .total")).toHaveText("11");await snap("ten");
  await doneRoll();await tap(nav($,"Лист"));
  await face(4);await tap($("button").filter({hasText:/Телосложение.*1/}).first());
  await expect($("dialog.roll[open] .total")).toHaveText("5");await expect(btn(/Дракон · заменить/)).toHaveCount(0);await snap("ordinary");
  const now=await reload();expect(now.concentration).toBe("call-lightning");expect(now.hp.current).toBe(19);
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
await check("druid-15",druid("shepherd",5),async({p,tap,$,snap,rest,finish,reload})=>{
  const totem="shepherd-spirit-totem";
  await snap("before");await tap(action($,totem));await tap("Медведь");await tap(p.getByText(/Видимая точка до 60/));
  await tap(p.getByText("Включить себя"));await p.getByLabel(/Союзники в ауре/).fill("Веда и Лада");
  await tap("Призвать тотем · ▲");const initial=await snap("totem");expect(initial.hp.temp).toBe(10);expect(initial.used[totem]).toBe(1);
  await cross(tap);await tap(press($,"Переместить тотем"));const moved=await snap("moved");expect(moved.hp.temp).toBe(10);
  expect(moved.used[wild]??0).toBe(0);expect(moved.turn.bonus).toBe("Переместить тотем");
  await rest();await finish();await tap("Готово");expect((await reload()).used[totem]??0).toBe(0);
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
  await snap("before");await tap("I");await tap("Открыть · Направленный снаряд");await tap("Карта");
  await snap("free");await tap(/Наложить и бросить/);await tap("Промах");const paid=await snap("paid");
  expect(paid.used[map]).toBe(3);expect(paid.used[omen]??0).toBe(0);expect(paid.slotsUsed[0]).toBe(0);
  await tap(nav($,"Магия"));await p.getByLabel("Поиск в книге").fill("Направленный снаряд");await snap("book");await tap(nav($,"Бой"));
  await cross(tap);await tap("Открыть · Направленный снаряд");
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
    await tap("Открыть · "+name);await snap("gate-"+min);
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
await check("druid-access",body(13),async ({p,tap,$,snap,reload})=>{
  await p.evaluate(()=>{document.documentElement.style.fontSize="200%"});await snap("large");
  await tap($(".vital-hp"));await snap("editor");await tap("Отдых");await snap("rest");
  expect((await reload()).vitals.form.current).toBe(13);
},320,740);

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
  await tap("Открыть · Лечащее слово");await tap("На союзника");await tap(/Наложить и бросить/);await doneRoll();
  await tap(press($,"Дополнительное лечение"));await tap(p.getByText("Цель в 30 фт"));await tap(p.getByText("Лечить себя"));
  await rig(p,[3,8],[4,8]);await tap("Бросить и применить");await expect($("dialog.roll[open] .total")).toHaveText("11");
  await snap("rolled");await doneRoll();await expect(press($,"Дополнительное лечение")).toHaveCount(0);
  const now=await reload();expect(now.hp.current).toBe(34);expect(now.slotsUsed[0]).toBe(1);expect(now.used[wild]).toBe(1);
});
await check("druid-12-flame",druid("wildfire",10),async({p,tap,$,snap,btn,doneRoll,rest,finish,reload})=>{
  const key="wildfire-cauterizing-flames";
  await snap("before");await tap(action($,key));await tap(p.getByText("Лечить себя"));
  await expect(btn(/Лечение · 2к10/)).toBeDisabled();await tap(p.getByText(/Вижу, как цель/));
  await rig(p,[3,10],[6,10]);await tap(/Лечение · 2к10/);
  await expect($("dialog.roll[open] .total")).toHaveText("13");const now=await snap("success");expect(now.hp.current).toBe(36);expect(now.used[key]).toBe(1);
  await doneRoll();await rest("long");await finish();await tap("Готово");expect((await reload()).used[key]??0).toBe(0);
});

await check("druid-12-bond",druid("wildfire",6,{profiles:{divine:{spirit:{hp:40,max:40,expires:3600}}}}),async ({p,$,tap,btn,snap,face,dialog,reload})=>{
  await snap("before");await tap("Открыть · Лечащее слово");await tap("На союзника");await face(2,4);await tap(/Наложить и бросить/);
  await expect(dialog().locator(".total")).toHaveText("6");await snap("prompt");await face(5,8);await tap("Усиленная связь · +1к8");
  await expect(dialog().locator(".total")).toHaveText("11");await expect(btn("Усиленная связь · +1к8")).toHaveCount(0);
  await snap("result");const now=await reload();expect(now.history[0].total).toBe(11);expect(now.slotsUsed[0]).toBe(1);
});

await browser.close();
