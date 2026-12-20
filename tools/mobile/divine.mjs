import { browser, nav, expect, writeFile, resolve, career, hero, hp, slots, requested, results, check, output, rig } from "./divine-browser.mjs";
import { leo, mira, bard, thea } from "./profiles.mjs";
await check("rest-01", leo, async ({$,tap,editor,state,snap,reload,close}) => {
  await snap("closed");
  await editor();
  await $("#vital-amount").fill("7");
  await snap("draft");
  await tap($(".vital-hp"));
  await snap("collapsed");
  await tap("КД 17");
  expect((await snap("armor")).history).toHaveLength(0);
  await close();
  expect((await state()).hp.current).toBe(27);
  expect((await reload()).used.ki).toBe(2);
});

await check("rest-02", {...mira, concentration:null, hp:hp(21,5)}, async ({$,tap,input,state,snap,reload}) => {
  await input(3,"Врем.");
  await snap("decision");
  await tap(/^Оставить 5/);
  await input(8);
  expect((await snap("absorbed")).hp).toMatchObject({current:18,temp:0});
  await input(12,"Лечение");
  expect((await state()).hp.current).toBe(27);
  for (const bad of ["","-4","0","2.5"]) {
    await input(bad);
    await expect($("#vital-amount")).toBeFocused();
    expect((await state()).hp.current).toBe(27);
  }
  await input(5,"Врем.");
  await input(3,"Врем.");
  await tap(/^Заменить на 3/);
  await snap("replaced");
  expect((await reload()).hp.temp).toBe(3);
});

await check("rest-09", {...mira, slotsUsed:slots(3,1,1)}, async ({tap,rest,close,btn,snap,reload}) => {
  await rest();
  await snap("draft");
  for (const choices of [["III · ячейка 1"],["II · ячейка 1","I · ячейка 1"],["I · ячейка 1","I · ячейка 2","I · ячейка 3"]]) {
    for (const choice of choices) await tap(choice);
    await expect(btn("III · ячейка 1")).toHaveAttribute("aria-pressed",choices.length===1?"true":"false");
    if (choices.length>1) await expect(btn("III · ячейка 1")).toBeDisabled();
    await snap("limit-"+choices.length);
    for (const choice of choices) await tap(choice);
  }
  await close();
  const now = await reload();
  expect(now.slotsUsed).toEqual(slots(3,1,1));
  expect(now.concentration).toBe("web");
  expect(now.vitals?.elapsed).toBeUndefined();
});

await check("rest-10", mira, async ({$,tap,rest,snap,reload,close}) => {
  await rest();
  await tap("II · ячейка 1"); await tap("I · ячейка 1");
  await snap("chosen");
  await $(".rest-modal .sheet-footer button.primary").evaluate(b=>{b.click();b.click();});
  expect((await snap("result")).slotsUsed).toEqual(slots(0,0,1));
  await tap("Готово");
  await rest();
  expect((await snap("spent")).used["arcane-recovery"]).toBe(1);
  await close();
  const now = await reload();
  expect(now.concentration).toBeNull();
  expect(now.vitals.elapsed).toBe(3600);
});

await check("rest-11", leo, async ({$,tap,rest,close,snap,face,reload,finish,doneRoll}) => {
  await rest();
  await snap("preview");
  await $(".rest-modal input[type=number]").first().fill("29");
  await snap("meditate-29");
  await close();
  await rest();
  await tap($(".rest-healing summary"));
  await tap($(".rest-healing .rest-die"));
  await snap("chosen");
  await close();
  const cancelled=await snap("cancelled");expect(cancelled.hp.current).toBe(27);expect(cancelled.hitDiceUsed[8]??0).toBe(0);
  await rest();await tap($(".rest-healing summary"));await tap($(".rest-healing .rest-die"));
  await face(4,8);
  await finish();
  await snap("roll");
  await doneRoll();
  const now = await snap("healed");
  expect(now.hp.current).toBe(33);
  expect(now.hitDiceUsed[8]).toBe(1);
  expect(now.used.ki ?? 0).toBe(0);
  await tap("Готово");
  expect((await reload()).hp.current).toBe(33);
});

await check("rest-03",{...mira, hp:hp(5)},async ({tap,face,input,snap,reload,doneRoll})=>{
  await input(31);
  const fallen=await snap("fallen");
  expect(fallen.hp.current).toBe(0);
  expect(fallen.deathSaves.fail).toBe(0);
  await face(1);
  await tap(/Спасбросок от смерти к20/);
  expect((await snap("natural-1")).deathSaves.fail).toBe(2);
  await doneRoll();
  await tap("Завершить ход");
  await tap("Следующий ход");
  await face(20);
  await tap(/Спасбросок от смерти к20/);
  const natural=await snap("natural-20");
  expect(natural.hp.current).toBe(1);
  expect((await reload()).deathSaves.fail).toBe(0);
});

await check("rest-03-massive",{...mira,hp:hp(5)},async ({input,snap,reload})=>{
  await input(32);
  expect((await snap("dead")).deathSaves.fail).toBe(3);
  expect((await reload()).hp.current).toBe(0);
});

await check("rest-04",{...mira, hp:hp(0), deathSaves:{ok:2,fail:1}, concentration:null}, async ({p,tap,face,input,editor,snap,reload,doneRoll})=>{
  await face(10);
  await tap(/Спасбросок от смерти к20/);
  await doneRoll();
  expect((await snap("stable")).deathSaves.stable).toBe(true);
  await editor();
  await p.getByLabel("Критическое попадание").check();
  await input(2);
  expect((await snap("critical")).deathSaves.fail).toBe(2);
  await input(1);
  expect((await snap("dead")).deathSaves.fail).toBe(3);
  expect((await reload()).deathSaves.fail).toBe(3);
});

await check("rest-05",{...mira,hp:hp(21,3)}, async ({input,face,snap,reload})=>{
  await face(9);
  await input(3);
  const now=await snap("passed");
  expect(now.hp).toMatchObject({current:21,temp:0});
  expect(now.history[0].total).toBe(10);
  expect((await reload()).concentration).toBe("web");
});

await check("rest-05-fail",{...mira,hp:hp(27)},async ({tap,input,snap,face,reload,doneRoll})=>{
  await face(9);
  await input(23);
  const now=await snap("failed");
  expect(now.concentration).toBeNull();
  expect(now.history[0].total).toBe(10);
  await doneRoll();
  await tap("Отменить");
  const result=await reload();
  expect(result.hp.current).toBe(4);
  expect(result.concentration).toBe("web");
});

await check("rest-06",mira,async ({$,btn,tap,hold,state,close,snap,reload})=>{
  await tap("Состояния");
  await hold(btn("Схваченный"));
  await snap("hold");
  await close();
  expect((await state()).conditions).toEqual([]);
  await tap("Схваченный");
  expect((await snap("grapple")).concentration).toBe("web");
  await tap("Ошеломлённый");
  await close();
  const stunned=await snap("stunned");
  await expect($('[data-mechanic="status-group"].effect-summary [data-fact="condition"]')).toHaveCount(2);
  expect(stunned.concentration).toBeNull();
  expect(stunned.history).toHaveLength(0);
  await tap("Состояния");
  await tap("Ошеломлённый");
  await close();
  await expect($(".effect-summary")).toContainText("Скорость 0");
  expect((await reload()).concentration).toBeNull();
});

await check("rest-07",mira,async ({$,tap,snap,close,reload})=>{
  await tap("Открыть · Щит");
  await snap("reaction");
  await tap("Наложить «Щит»");
  const result=await snap("response");
  await expect($('[data-mechanic="row"][data-kind="effect"] [data-fact="concentration"]')).toHaveCount(1);
  expect(result.concentration).toBe("web");
  expect(result.slotsUsed[0]).toBe(2);
  await tap("КД 18");
  await tap($(".vital-attack summary"));
  await $(".vital-attack input[inputmode=numeric]").fill("17");
  await expect($(".vital-attack")).toContainText("Промах");
  await snap("miss");
  await close();await tap(nav($,"Лист"));
  await expect($(".main-stat").filter({hasText:"КД"})).toContainText("18");await snap("sheet18");
  await tap(nav($,"Бой"));await expect($(".vital-ac")).toContainText("КД 18");
  await tap("Завершить ход");
  expect((await snap("other")).turn.reaction).toBeTruthy();
  await tap("Следующий ход");
  await expect($(".vital-ac")).toContainText("КД 13");
  expect((await reload()).turn?.reaction).toBeFalsy();
});

for(const empty of [true,false])await check("rest-07-"+(empty?"empty":"higher"),{
  ...mira,slotsUsed:empty?slots(4,3,2):slots(4,2,2)
},async ({$,tap,close,editor,snap,reload,dialog})=>{
  const shield='[data-mechanic="row"][data-kind="spell"]:has([data-art="spell:shield"])';
  const initial=$(shield).first();
  const summary=async row=>row.locator("[data-price]").evaluateAll(prices=>prices.map(p=>[p.dataset.price,p.innerText]));
  const price=await summary(initial);
  expect(price.length).toBeGreaterThan(2);
  await editor();
  const reaction=$(".vital-defenses "+shield);
  expect(await summary(reaction)).toEqual(price);
  await expect(reaction.locator("[data-price=reaction]")).toHaveCount(1);
  if(empty)await expect(reaction.locator('[data-fact="reason"]')).toContainText("Нет подходящей ячейки");
  else await expect(reaction.locator('.slot-price[data-source="ordinary"][data-level="2"]')).toHaveCount(1);
  await snap("entry");await tap(reaction.locator(".game-row-main"));
  await expect(dialog()).toContainText("Щит");await snap("card");
  if(empty)await close();
  else await tap(dialog().locator(".sheet-footer button.primary"));
  const end=await reload();
  expect(end.slotsUsed).toEqual(slots(4,3,2));expect(end.hp.current).toBe(21);
  expect(!!end.turn?.reaction).toBe(!empty);expect(end.concentration).toBe("web");
});
await check("rest-08",mira,async ({$,tap,close,state,snap,reload})=>{
  const choose = async () => { await tap("Открыть · Полёт"); await tap("На союзника"); };
  await choose(); await close();
  expect((await state()).concentration).toBe("web");
  await choose(); await snap("replace");
  await tap("Наложить «Полёт»");
  const next=await snap("applied");
  expect(next.concentration).toBe("fly");
  expect(next.slotsUsed[2]).toBe(2);
  expect(next.vitals.effects[0].target).toBe("other");
  await tap($(".effect-read"));
  await snap("read");
  await close();
  await tap(/Прервать концентрацию/);
  const after=await reload();
  expect(after.slotsUsed[2]).toBe(2);
  expect(after.concentration).toBeNull();
});

await check("rest-13",{...mira,hitDiceUsed:{6:3}},async ({p,$,tap,rest,finish,snap,reload,close})=>{
  const choose = async (reading) => {
    await rest("long");
    await tap($(".rest-book .rest-die"));
    const ball=$('.rest-book .game-row-main:has([data-art="spell:fireball"])');
    await tap(ball);await expect($("dialog[open]").last()).toContainText("Огненный шар");await snap(reading);await close();
    await tap(p.getByRole("checkbox",{name:/Подготовка · Огненный шар/i}));
    await expect($(".rest-modal .sheet-footer")).toContainText("8/9");
  };
  await choose("read-before-cancel"); await snap("draft");
  await close();
  expect((await snap("cancel")).spells.find(s=>s.id==="fireball").prepared).toBe(true);
  await choose("read-before-commit"); await finish();
  const result=await snap("prepared");
  expect(result.spells.find(s=>s.id==="fireball").prepared).toBe(false);
  expect(result.hitDiceUsed[6]).toBe(1);
  expect(result.hp.current).toBe(27);
  await tap("Готово");
  await tap("III");
  await expect($('[aria-label="Открыть · Огненный шар"]')).toHaveCount(0);
  await expect($('[aria-label="Открыть · Полёт"]')).toBeVisible();await snap("remaining");
  await tap(nav($,"Магия"));const header=$('[data-spell-level="3"] > button');
  if(await header.getAttribute("aria-expanded")==="false")await tap(header);
  const book=$('.game-row:has([data-art="spell:fireball"])');
  await expect(book).toContainText("не подготовлено");await book.scrollIntoViewIfNeeded();await snap("in-book");
  await tap(nav($,"Бой"));await rest("long");
  await expect($(".rest-modal .sheet-footer .primary")).toBeDisabled();
  await close();
  expect((await reload()).slotsUsed).toEqual(slots());
});

await check("rest-14",{...mira,exhaustion:3},async ({tap,close,rest,finish,snap,reload})=>{
  await tap("Состояния");
  await tap("Больше");
  expect((await snap("four")).hp.current).toBe(13);
  await tap("Меньше");
  expect((await snap("three")).hp.current).toBe(13);
  await tap("Больше");
  await close();
  await rest("long");
  await finish();
  expect((await snap("fed")).exhaustion).toBe(3);
  await tap("Готово");
  expect((await reload()).hp.current).toBe(27);
});

await check("REF-06",mira,async ({$,tap,snap,close,reload,dialog})=>{
  await expect($(".effect-read")).toHaveCount(1);
  await tap("Показатели магии");
  await expect(dialog()).toContainText("15");
  await expect(dialog()).toContainText("+7");
  await snap("spell-stats");
  await close();
  expect((await reload()).concentration).toBe("web");
},390,844);

await check("REF-09",mira,async ({$,tap,snap,close,reload})=>{
  await tap("Открыть · Доспехи мага");
  await tap("На себя");
  await tap("Наложить «Доспехи мага»");
  await expect($(".vital-ac")).toContainText("КД 16");
  await snap("sixteen");
  await tap("Открыть · Щит");
  await tap("Наложить «Щит»");
  await expect($(".vital-ac")).toContainText("КД 21");
  await snap("twenty-one");
  await tap($(".bottomnav").getByText("Лист",{exact:true}));
  await expect($(".main-stat").filter({hasText:"КД"})).toContainText("21");
  await snap("sheet");
  await tap($(".bottomnav").getByText("Бой",{exact:true}));
  await tap("Завершить ход");
  await tap("Следующий ход");
  await tap("КД 16");
  await snap("new-turn");
  await close();
  expect((await reload()).concentration).toBe("web");
  await expect($(".vital-ac")).toContainText("КД 16");
});

for(const slot of [1,3]) await check("rest-12"+(slot===1?"-first":""),hero("Сава",[career("ranger",9,"hunter")],54,{
  base:{str:11,dex:17,con:11,int:9,wis:15,cha:11},spells:[{classId:"ranger",id:"hunters-mark",prepared:true}],
  slotsUsed:slot===3?slots(0,0,1):slots(1),concentration:"hunters-mark",concentrationSlot:slot,
  vitals:{effects:[{id:"hunters-mark",remaining:slot===3?5400:3600,slot,classId:"ranger",target:"other",concentration:true}]}
}),async ({tap,snap,rest,finish,reload})=>{
  await rest();
  await snap("preview");
  await finish(); await tap("Готово");
  if(slot===1){
    const ended=await reload();expect(ended.concentration).toBeNull();expect(ended.slotsUsed[0]).toBe(1);
    return;
  }
  expect((await snap("thirty")).vitals.effects[0].remaining).toBe(1800);
  await rest();
  await finish(); await tap("Готово");
  const final = await reload();
  expect(final.concentration).toBeNull();
  expect(final.slotsUsed[2]).toBe(1);
});

await check("rest-15",{...thea,pactUsed:1,slotsUsed:slots(0,1)},async ({rest,finish,tap,snap,reload})=>{
  await rest(); await snap("preview"); await finish();
  const now=await snap("recovered");
  expect(now.pactUsed).toBe(0);
  expect(now.slotsUsed[1]).toBe(1);
  expect(now.used["bardic-inspiration"]??0).toBe(0);
  await tap("Готово");
  await rest("long"); await finish(); await tap("Готово");
  expect((await reload()).slotsUsed[1]).toBe(0);
});

await check("rest-16",hero("Нор",[career("barbarian",5)],55,{hp:hp(55,0,55),toggles:{rage:true}}),async ({p,tap,editor,snap,reload})=>{
  await editor(); await tap("По типам");
  const fill=(name,n)=>p.getByLabel(name,{exact:true}).fill(String(n));
  await fill("рубящий",5);
  await tap("Ещё часть · рубящий");
  await fill("рубящий 2",4);
  await fill("огонь",5);
  await snap("parts");
  await tap("Принять урон · 9");
  expect((await snap("applied")).hp.current).toBe(46);
  expect((await reload()).hp.current).toBe(46);
});

await check("rest-17",hero("Веда",[career("druid",5,"moon")],23,{vitals:{form:{name:"Волк",current:4,max:11,ac:13,remaining:3600}}}),
  async ({input,snap,reload})=>{
  await snap("shape");
  await input(9);
  const final=await snap("overflow");
  expect(final.vitals.form).toBeUndefined();
  expect((await reload()).hp.current).toBe(18);
});

await check("rest-17-preview",hero("Веда",[career("druid",5,"moon")],23,{hp:hp(23,2,33),
  vitals:{form:{name:"Волк",current:4,max:11,ac:13,remaining:3600}}}),async ({p,$,editor,snap,reload,tap,dialog})=>{
  await editor();await tap("По типам");await p.locator(".vital-type").getByLabel("огонь",{exact:true}).fill("11");
  const preview=dialog().locator('[role="status"]');
  for(const part of ["Врем. 2 → 0","Волк 4 → 0","Остаток урона 5","Веда 23 → 18"])await expect(preview).toContainText(part);
  const draft=await snap("preview");
  expect(draft.hp).toMatchObject({current:23,temp:2});expect(draft.vitals.form.current).toBe(4);
  await tap("Принять урон · 11");
  for(const part of ["Врем. 2 → 0","Волк 4 → 0","Остаток урона 5","Веда 23 → 18"])await expect($(".vital-editor [role=status]")).toContainText(part);
  expect((await snap("overflow")).vitals.form).toBeUndefined();
  expect((await reload()).hp).toMatchObject({current:18,temp:0});
},390,844);
await check("rest-17-rage",hero("Нор",[career("barbarian",11)],3,{toggles:{rage:true}}),async ({p,$,editor,snap,reload,tap,face})=>{
  await editor(); await tap("По типам");await p.locator(".vital-type").getByLabel("огонь",{exact:true}).fill("4");await snap("fire");await tap("Принять урон · 4");
  await face(6);
  await tap(/Непреклонная ярость · ТЕЛ/);
  const final=await snap("rage");await expect($("dialog.roll[open] .total")).toHaveText("10");await expect($(".vital-death")).toHaveCount(0);
  expect(final.vitals.relentlessDC).toBe(15);
  expect((await reload()).hp.current).toBe(1);
});

for (const level of [4,5]) await check("rest-18-"+level,{...bard,classes:[career("bard",level,"lore")]},async ({rest,close,finish,tap,snap,reload})=>{
  await rest(); await snap("preview"); await close();
  expect((await snap("cancelled")).used["bardic-inspiration"]).toBe(3);
  await rest(); await finish();
  await snap("after"); await tap("Готово");
  expect((await reload()).used["bardic-inspiration"]??0).toBe(level===4?3:0);
});

await check("rest-19",hero("Арн",[career("fighter",3),career("wizard",2)],20,{hitDiceUsed:{6:2,10:3}}),async ({$,rest,finish,tap,snap,reload,close})=>{
  await rest("long");
  const buttons=$(".rest-regain button[aria-label=Больше]");
  await tap(buttons.first()); await tap(buttons.last());
  await expect(buttons.first()).toBeDisabled();
  await expect(buttons.last()).toBeDisabled();
  await snap("mixed");await close();expect((await snap("cancelled")).hitDiceUsed).toEqual({6:2,10:3});
  await rest("long");await tap(buttons.first());await tap(buttons.last());
  await finish(); await tap("Готово");
  expect((await reload()).hitDiceUsed).toEqual({6:1,10:2});
});

for(const passed of [true,false])await check("rest-21"+(passed?"":"-fail"),{...mira,hp:hp(50,0,50)},async ({p,$,tap,input,editor,snap,reload,face,doneRoll})=>{
  await editor(); await tap("По типам");
  await p.locator(".vital-type").getByLabel("огонь",{exact:true}).fill("6");
  await p.locator(".vital-type").getByLabel("холод",{exact:true}).fill("7");
  await face(passed?13:3);
  await tap("Принять урон · 13");
  const one=await snap("first");
  expect(one.hp.current).toBe(37);
  expect(one.history[0].label).toContain("Сл 10");
  await tap("Описание броска");
  const info=$("dialog[open]").filter({hasText:"Для каждого источника урона"});
  await expect(info).toContainText("Спасбросок ТЕЛ · Сл 10");
  const read=await snap("read");
  expect(read.history).toEqual(one.history);
  expect(read.hp).toEqual(one.hp);
  expect(read.concentration).toEqual(one.concentration);
  await tap(info.locator(".sheet-close"));
  await doneRoll();
  await face(14);
  await input(24);
  const final=await reload();
  expect(final.hp.current).toBe(13);
  expect(final.history[0].label).toContain(passed?"Сл 12":"Сл 10");
  expect(final.history).toHaveLength(passed?2:1);if(!passed)expect(final.concentration).toBeNull();
});

await check("rest-20",mira,async ({p,btn,tap,snap,rest,finish,reload,state})=>{
  await rest();
  await tap("I · ячейка 1"); await tap("II · ячейка 1");
  await snap("before-external-event");
  // Simulate a concurrent local correction. Only opening the other editor is
  // synthetic. Its real refund button and the draft both use the shipped app.
  await p.locator('button:has(.slot-price[data-mode="stock"][data-level="2"])').first().dispatchEvent("click");
  const slotEditor=p.locator('dialog[open]').filter({has:p.locator('button[aria-label="Вернуть · II"]')});
  await tap(slotEditor.getByRole("button",{name:"Вернуть · II",exact:true}));
  await expect(slotEditor.getByRole("button",{name:"Вернуть · II",exact:true})).toBeDisabled();
  expect((await state()).slotsUsed).toEqual(slots(1,0,1));
  await snap("slot-editor");await tap(slotEditor.locator(".sheet-close"));
  await expect(btn("II · ячейка 1")).toBeDisabled();
  await expect(btn("I · ячейка 1")).toHaveAttribute("aria-pressed","true");
  await expect(btn("III · ячейка 1")).toHaveAttribute("aria-pressed","false");
  const reviewed=await snap("revised");
  expect(reviewed.vitals?.elapsed).toBeUndefined();
  expect(reviewed.concentration).toBe("web");
  expect(reviewed.used["arcane-recovery"]).toBeUndefined();
  await tap("Подтвердить пересмотр");
  await finish();
  await tap("Готово");
  const now=await reload();
  expect(now.slotsUsed).toEqual(slots(0,0,1));
  expect(now.used["arcane-recovery"]).toBe(1);
});

await check("DMG-03",leo,async ({$,tap,close,snap,reload})=>{
  await tap("Состояния"); await tap("Схваченный"); await tap("Опутанный"); await tap("Схваченный");
  await close(); await snap("restrained");
  await expect($(".effect-summary")).toContainText("Скорость 0");
  await tap($(".bottomnav").getByText("Лист",{exact:true}));
  await snap("sheet");
  await expect($(".effect-summary")).toContainText("Скорость 0");
  await tap($(".effect-summary")); await tap("Опутанный");
  await close();
  await snap("released");
  expect((await reload()).conditions).toHaveLength(0);
},320,720);

await check("DMG-04",leo,async ({$,p,btn,tap,close,snap,reload,state})=>{
  const all = ["Ослеплённый","Очарованный","Оглохший","Испуганный","Схваченный","Недееспособный","Невидимый","Парализованный","Окаменевший","Отравленный","Сбитый с ног","Опутанный","Ошеломлённый","Бессознательный"];
  await p.evaluate(()=>{
    const backup=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const s=backup.state;
    s.chars.extra={...s.chars[s.currentId],id:"extra",name:"Сергей",inventory:[]};
    localStorage.setItem("dnd-sheet-v1",JSON.stringify(backup));
  });
  await p.reload();await tap(nav($,"Бой"));await tap("Состояния");
  for(const name of all) {
    await tap(name);
    if(["Очарованный","Испуганный"].includes(name)) {
      await p.getByPlaceholder("Имя существа или эффекта").fill("Культист");
      await tap("Отметить вручную");
    }
    await expect(btn(name)).toHaveAttribute("aria-pressed","true");
    await tap("О состоянии «"+name+"»");
    await expect($("dialog[open]").last()).toContainText(name);
    await close();
    await close();
    await expect($(".effect-summary")).toContainText(name);await snap(name+"-combat");
    await tap(nav($,"Лист"));await expect($(".effect-summary")).toContainText(name);await snap(name+"-sheet");
    await tap("Сменить героя · Лев");await tap(/^Сергей/);await tap(nav($,"Бой"));
    await expect($(".effect-summary")).toHaveCount(0);expect((await state()).conditions).toHaveLength(0);
    if(name==="Испуганный")await snap("other");
    await tap("Сменить героя · Сергей");await tap(/^Лев/);await tap(nav($,"Бой"));
    await expect($(".effect-summary")).toContainText(name);await tap("Состояния");await tap(name);
    expect((await state()).conditions).toHaveLength(0);
  }
  await tap("Больше"); await tap($(".effect-fatigue .game-row-main")); await snap("exhaustion-read"); await close(); await tap("Меньше");
  await close();
  expect((await reload()).conditions).toEqual([]);
});

await check("small",mira,async ({$,p,tap,editor,snap,rest,close,reload})=>{
  await snap("opening");
  await tap("Состояния"); await snap("conditions"); await close();
  await editor(); await snap("editor");
  await tap("По типам"); await snap("typed"); await close();
  await rest(); await snap("recovery"); await close();
  await p.evaluate(()=>{document.documentElement.style.fontSize="125%"});
  await rest("long"); await snap("long-large");
  await tap($(".rest-book .rest-die")); await snap("prepare-large");
  await close();
  await p.evaluate(()=>{document.documentElement.style.fontSize="200%"});
  await snap("opening-200");await tap("Состояния");await snap("conditions-200");await close();
  await rest("long");await snap("long-200");await tap($(".rest-book .rest-die"));await snap("prepare-200");await close();
  expect((await reload()).concentration).toBe("web");
},320,680);

for(const mode of ["cap","negative","song"])await check("rest-11-"+mode,{
  ...leo,hp:hp(mode==="cap"?37:20,0,38),base:{...leo.base,con:mode==="cap"?13:5}
},async ({p,$,rest,finish,tap,snap,reload,doneRoll})=>{
  const capped=mode==="cap",song=mode==="song";
  const expected=capped?38:song?24:20;
  const roll=capped?6:song?3:-1;
  const healed=capped?1:song?4:0;
  await rest();await tap($(".rest-healing summary"));await tap($(".rest-healing .rest-die"));
  if(song)await p.getByLabel("Песнь отдыха").selectOption("6");
  await snap("choice");await rig(p,[capped?4:1,8],...(song?[[4,6]]:[]));await finish();
  const outcome=$("dialog.roll[open]");
  await expect(outcome.locator(".result-bonus")).toHaveText(capped?"+2":"−2");
  await expect(outcome.locator(".total")).toHaveText(String(roll));
  await expect(outcome.locator(".roll-note")).toContainText("Восстановлено хитов · "+healed);
  if(!capped)await expect(outcome.locator(".roll-note")).toContainText("Кость Хитов даёт 0");
  await snap("outcome");await doneRoll();
  await expect($(".rest-hp")).toContainText((capped?"37":"20")+"/38 → "+expected+"/38");
  await expect($(".rest-roll")).toContainText("Восстановлено хитов · "+healed);
  await snap("summary");await tap("Готово");
  const final=await reload();expect(final.hp.current).toBe(expected);expect(final.hitDiceUsed[8]).toBe(1);
  expect(final.history[0].total).toBe(roll);expect(final.history[0].parts[1].value).toBe(capped?2:-2);
});
await check("rest-11-29",leo,async ({$,rest,finish,tap,snap,reload})=>{
  await rest();
  await $(".rest-modal input[type=number]").first().fill("29");
  await snap("29");
  await finish();await tap("Готово");
  expect((await reload()).used.ki).toBe(2);
});

await check("rest-14-dry",{...mira,hp:hp(13),exhaustion:4},async ({p,rest,finish,tap,snap,reload})=>{
  await rest("long");
  await p.getByLabel("Были еда и питьё").uncheck();
  await snap("dry"); await finish();await tap("Готово");
  const after=await reload();
  expect(after.exhaustion).toBe(4);
  expect(after.hp.current).toBe(13);
});

await check("ward",{...mira,classes:[career("wizard",5,"abjuration")],resourceEffects:{ward:true}},async ({p,tap,editor,face,snap,reload})=>{
  await editor();
  await tap("По типам");
  await p.locator(".vital-type").getByLabel("огонь",{exact:true}).fill("10");
  await snap("preview");
  await tap("Принять на преграду");
  const now=await snap("absorbed");
  expect(now.hp.current).toBe(21);
  expect(now.used["abjuration-arcane-ward"]).toBe(10);
  expect(now.history).toHaveLength(0);
  await tap("По типам");
  await p.locator(".vital-type").getByLabel("огонь",{exact:true}).fill("12");
  await p.getByLabel("Сопротивление",{exact:true}).check();
  await face(12);
  await tap("Принять урон · 4");
  const after=await reload();
  expect(after.hp.current).toBe(17);
  expect(after.history).toHaveLength(1);
});

await check("DMG-05",leo,async ({p,$,tap,editor,snap,close,reload})=>{
  await editor(); await tap("По типам");
  const rows=$(".vital-type");
  await expect(rows).toHaveCount(13);
  const types=await rows.locator("[data-damage-type]").evaluateAll(nodes=>nodes.map(n=>n.dataset.damageType));
  expect(new Set(types).size).toBe(13);
  for (const theme of ["dark","light","monochrome"]) {
    await p.emulateMedia({colorScheme:theme==="light"?"light":"dark",forcedColors:theme==="monochrome"?"active":"none"});
    for (let i=0;i<13;i++) {
      const row=rows.nth(i);
      await row.scrollIntoViewIfNeeded();
      const name=(await row.locator(".vital-hit-name").innerText()).split("\n")[0].trim();
      expect(name.length).toBeGreaterThan(1);
      const icon=row.locator('[data-art^="damage:"] img');
      await expect(icon).toHaveCount(1);
      await expect.poll(()=>icon.evaluate(el=>el.naturalWidth)).toBeGreaterThan(0);
      if([0,7,12].includes(i))await snap(theme+"-"+i);
    }
  }
  await close(); expect((await reload()).hp.current).toBe(27);
});

await check("REF-09-other",mira,async ({$,tap,snap,close,reload})=>{
  await snap("before");await tap("Открыть · Доспехи мага");await tap("На союзника");await tap("Наложить «Доспехи мага»");
  await expect($(".vital-ac")).toContainText("КД 13");await snap("ally");
  await tap(nav($,"Лист"));await expect($(".main-stat").filter({hasText:"КД"})).toContainText("13");await snap("sheet");
  const next=await reload();expect(next.concentration).toBe("web");
  expect(next.vitals.effects.find(e=>e.id==="mage-armor").target).toBe("other");
});
await check("REF-10-empty",{...mira,spells:mira.spells.map(s=>s.id==="fireball"?{...s,prepared:false}:s),slotsUsed:slots(0,0,2)},async ({$,tap,snap,reload})=>{
  await snap("before");await tap("III");
  const row=$('.game-row:has([aria-label="Открыть · Полёт"])');
  await expect(row).toHaveAttribute("data-muted","true");await row.scrollIntoViewIfNeeded();await snap("empty");
  await expect($('[aria-label="Открыть · Огненный шар"]')).toHaveCount(0);
  const next=await reload();expect(next.slotsUsed[2]).toBe(2);expect(next.spells.find(s=>s.id==="fly").prepared).toBe(true);
});

await check("rest-10-empty",mira,async ({tap,rest,finish,snap,reload})=>{
  await rest();await snap("nothing");await finish();await tap("Готово");const now=await reload();
  expect(now.used["arcane-recovery"]??0).toBe(0);expect(now.slotsUsed).toEqual(slots(1,1,1));expect(now.concentration).toBeNull();
});
await check("rest-13-zero",{...mira,hp:hp(0),concentration:null},async({$,rest,snap,reload})=>{
  await rest("long");await expect($(".rest-modal .sheet-footer .primary")).toBeDisabled();await snap("blocked");
  const now=await reload();expect(now.hp.current).toBe(0);expect(now.spells.find(s=>s.id==="fireball").prepared).toBe(true);
});
await check("rest-16-total",hero("Нор",[career("barbarian",5)],55,{hp:hp(55,0,55),toggles:{rage:true}}),async({input,snap,reload})=>{
  await snap("before");await input(9);expect((await reload()).hp.current).toBe(46);
});

await browser.close();
if (!requested.length) await writeFile(resolve(output,"results.json"),JSON.stringify(results,null,2));
