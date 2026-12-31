import { browser, check, career, hero, hp, slots, expect, gear, action, nav, prepared, rig, swapPrepared, passMinutes, enablePhysical, submitPhysical } from "./divine-browser.mjs";

import { smallest } from "./viewports.mjs";
const channel="channel-divinity", recovery="cleric-harness-divine-power";
const turn=channel+"-turn-undead", life=channel+"-preserve-life", war="war-war-priest";
const cleric=(sub="life",level=6,opts={})=>hero("Лада",[career("cleric",level,sub)],Math.min(35,3+level*7),{
  base:{str:13,dex:9,con:13,int:11,wis:17,cha:13},skills:["medicine","insight"],
  inventory:[gear(["arcana","grave","trickery","peace","knowledge","light"].includes(sub)?"scale-mail":"chain-mail"),gear("shield")],
  spells:prepared("cleric","sacred-flame","light","guidance","thaumaturgy",
    ...["healing-word","sanctuary","shield-of-faith","command","detect-evil-and-good","guiding-bolt","aid","silence","dispel-magic","spirit-guardians"].slice(0,4+level)),
  ...opts,
});
const blessing={concentration:"bless",concentrationSlot:1,slotsUsed:slots(1),
  vitals:{cast:1,effects:[{id:"bless",slot:1,classId:"cleric",target:"other",concentration:true,cast:1,remaining:60}]}};
const fill=async(p,label,n)=>p.getByLabel(label,{exact:true}).fill(String(n));
const next=async tap=>{await tap("Завершить ход");await tap("Следующий ход");};
const spend="Применить за 1 канал";
const give=async(p,i,cur,max,amount)=>{
  await fill(p,"Цель "+i, i===1?"Глеб":"Яна");
  await fill(p,"Хиты "+i,cur);await fill(p,"Максимум "+i,max);await fill(p,"Прибавка "+i,amount);
};
for(const low of [true,false])await check(low?"cleric-09":"cleric-22",cleric("life",low?2:6,blessing),async ({p,tap,doubleTap,$,snap,btn,close,reload})=>{
  await snap("before");await tap(action($,life));await give(p,1,3,low?16:17,6);
  await expect(btn(spend).locator('[data-price="resource"] [data-resource="'+channel+'"]')).toHaveCount(1);
  await expect(btn(spend).locator('[data-price="action"]')).toHaveCount(1);
  await expect(btn(spend).locator("xpath=ancestor::dialog")).toHaveAttribute("data-mode","blocked");
  await expect(btn(spend)).toBeDisabled();await snap("excess");
  await fill(p,"Прибавка 1",5);
  if(low){
    await p.getByLabel("Вид цели 1").selectOption("construct");await expect(btn(spend)).toBeDisabled();
    await snap("construct");await p.getByLabel("Вид цели 1").selectOption("ally");
  }
  await tap("Добавить цель");await give(p,2,low?5:0,low?20:26,low?5:13);
  if(!low){
    await fill(p,"Хиты 2",4);await expect(btn(spend)).toBeDisabled();await snap("changed");
    await fill(p,"Хиты 2",0);await tap("Описание умения");await snap("help");await close();
    await expect(p.getByLabel("Прибавка 2")).toHaveValue("13");
  }
  await expect(btn(spend)).toBeEnabled();await snap("allocation");
  await expect(btn(spend).locator("xpath=ancestor::dialog")).toHaveAttribute("data-mode","apply");
  await expect(btn(spend).locator("[data-price=resource]")).toHaveCount(1);
  if(low) await tap(spend); else await doubleTap(btn(spend));
  const now=await snap("committed");expect(now.used[channel]).toBe(1);expect(now.turn.action).toContain("Сохранение жизни");
  await expect($("dialog[open]")).toHaveCount(0);
  await expect($(".divine-report")).toBeVisible();
  expect(now.pendingAttack).toBeFalsy();expect(now.pendingSpell).toBeFalsy();
  expect(now.history).toHaveLength(0);
  expect(now.profiles.divine.last.lines.join(" ")).toContain(low?"10/20":"13/26");
  expect((await reload()).used[channel]).toBe(1);
});
await check("cleric-04",cleric("life",6,{...blessing,used:{[channel]:1}}),async ({p,tap,$,snap,rest,finish,reload,dialog,close})=>{
  await snap("before");await tap(action($,turn));
  for(let i=0;i<3;i++)await tap("Добавить цель");
  await p.getByLabel("ПО цели 2").selectOption("1");await tap($(".divine-stack button").filter({hasText:"Провал"}).last());
  await snap("outcomes");await tap(spend);const result=await snap("spent");
  expect(result.used[channel]).toBe(2);
  expect(result.profiles.divine.last.lines.join(" ")).toMatch(/Уничтожена.*Изгнана.*без эффекта/);
  await expect($(".divine-head")).toContainText("После короткого отдыха");
  await expect($(".divine-head")).toContainText("0/2");
  await tap(action($,turn));await expect(dialog()).toContainText(/действие уже потрачено.*Нет зарядов.*После короткого отдыха/i);
  await snap("reasons");await close();
  await next(tap);await expect($('[data-act="'+life+'"] .game-row').first()).toHaveAttribute("data-muted","true");
  await snap("blocked");await rest();await finish();await tap("Готово");
  const now=await reload();expect(now.used[channel]??0).toBe(0);expect(now.slotsUsed[0]).toBe(1);
});
await check("cleric-06",cleric("life",6,{slotsUsed:slots(0,1,1),choices:{"optional:cleric":[recovery]}}),async({p,tap,$,snap,btn,rest,finish,reload})=>{
  await snap("before");
  const cost=async holder=>{
    await expect(holder.locator('[data-price="bonus"]')).toHaveCount(1);
    await expect(holder.locator('[data-price="resource"]')).toHaveCount(2);
    for(const id of [channel,recovery])await expect(holder.locator('[data-price="resource"] [data-resource="'+id+'"]')).toHaveCount(1);
  };
  await cost(action($,recovery));await tap(action($,recovery));
  await expect(btn("III · ячейка 2")).toBeDisabled();
  await tap("II · ячейка 3");await snap("choice");await cost(btn("Подтвердить восстановление · ▲"));await tap("Подтвердить восстановление · ▲");
  const spent=await snap("spent");expect(spent.used).toMatchObject({[channel]:1,[recovery]:1});expect(spent.slotsUsed).toEqual(slots(0,0,1));
  await rest();await finish();await tap("Готово");
  const short=await snap("short");expect(short.used[channel]??0).toBe(0);expect(short.used[recovery]).toBe(1);
  await rest("long");await finish();await tap("Готово");const now=await reload();
  expect(now.used[recovery]??0).toBe(0);
});
for(const pact of [false,true])await check(pact?"cleric-06-pact":"cleric-06-cell",cleric("life",6,{
  classes:[career("cleric",6,"life"),career("warlock",3,"fiend"),career("sorcerer",3,"draconic")],
  choices:{"optional:cleric":[recovery]},slotsUsed:slots(0,2),pactUsed:1,resourceEffects:{createdSlots:slots(0,1)}
}),async({tap,$,btn,snap,reload})=>{
  await tap(action($,recovery));
  await expect(btn("II · ячейка 1")).toBeDisabled();
  await expect(btn("II · ячейка 4")).toHaveCount(0);
  await expect(btn("II · ячейка 3")).toBeEnabled();
  const mark=btn((pact?"Договор ":"")+"II · ячейка 2");
  await tap(mark);
  await expect(mark).toHaveAttribute("aria-pressed","true");
  await expect(btn("II · ячейка 3")).toHaveAttribute("aria-pressed","false");
  await expect($(".slot-recovery[aria-pressed=true]")).toHaveCount(1);
  await expect(mark.locator("svg")).toHaveCount(1);
  await snap("selected");await tap("Подтвердить восстановление · ▲");
  const result=await reload();
  expect(result.slotsUsed).toEqual(slots(0,pact?2:1));
  expect(result.pactUsed).toBe(pact?0:1);expect(result.resourceEffects.createdSlots).toEqual(slots(0,1));
  expect(result.used).toMatchObject({[channel]:1,[recovery]:1});
});
await check("cleric-11",cleric("light",1,{base:{str:11,dex:9,con:13,int:9,wis:15,cha:11}}),async({p,tap,$,snap,btn,reload})=>{
  await snap("before");await tap(action($,"light-warding-flare"));await tap(p.getByText(/Видимая атака/));
  await tap(p.getByText("Есть иммунитет к ослеплению"));await expect(btn("Создать помеху · ◆")).toBeDisabled();await snap("immune");
  await tap(p.getByText("Есть иммунитет к ослеплению"));await tap("Создать помеху · ◆");await snap("used");
  const now=await reload();expect(now.used["light-warding-flare"]).toBe(1);expect(now.turn.reaction).toContain("вспышка");
});
await check("cleric-12",cleric("nature",6),async({p,tap,$,snap,editor,reload})=>{
  await snap("before");await editor();await tap("По типам");
  await fill(p,"яд",11);await expect(p.getByLabel(/Сдерживание стихий/)).toBeDisabled();
  await fill(p,"яд","");await fill(p,"огонь",11);
  await tap(p.getByText("◆ Сдерживание стихий"));await snap("resist");
  await tap($(".vital-type").filter({hasText:"огонь"}).getByLabel("Сопротивление"));
  await tap("Принять урон · 5"); const now=await reload();
  expect(now.hp.current).toBe(30);expect(now.turn.reaction).toContain("Сдерживание");
});
await check("cleric-14",cleric("trickery",2,blessing),async({p,tap,$,snap,close,btn,reload})=>{
  const key="trickery-channel-divinity-invoke-duplicity";
  await snap("before");await tap(action($,key));await tap(p.getByText(/Видимое свободное место/));
  await expect(btn(spend)).toBeDisabled();await close();expect((await snap("cancelled")).concentration).toBe("bless");
  await tap(action($,key));await tap(p.getByText(/Видимое свободное место/));await tap(p.getByText(/Прервать концентрацию ·/).last());
  await tap(spend);const active=await snap("effect");expect(active.concentration).toBe("feature:"+key);
  await tap($(".game-row-main").filter({hasText:"Переместить копию"}));await tap(p.getByText(/Видимое место в 30/));await tap("Переместить копию · ▲");
  const now=await reload();expect(now.turn.bonus).toContain("копию");expect(now.used[channel]).toBe(1);
});
await check("cleric-20",cleric("forge",1,{inventory:[gear("chain-mail"),gear("shield"),gear("plate-armor",{equipped:false,stats:{magical:true}})]}),async({p,tap,$,snap,rest,finish,reload})=>{
  await expect($(".vital-ac")).toContainText("КД 18");await snap("before");
  await rest("long");await expect($("#forge-item option[value=plate-armor]")).toBeDisabled();
  await $("#forge-item").selectOption("chain-mail");
  await snap("choice");await finish();await tap("Готово");
  await expect($(".vital-ac")).toContainText("КД 19");await snap("battle");
  await tap(nav($,"Лист"));await snap("sheet");await tap(nav($,"Вещи"));await snap("items");
  await tap(p.getByLabel(/Надето или в руках · Кольчуга/));await tap(nav($,"Бой"));
  await expect($(".vital-ac")).toContainText("КД 12");await snap("unequipped");
  await tap(nav($,"Вещи"));await tap(p.getByLabel(/Надето или в руках · Кольчуга/));
  expect((await reload()).profiles.divine.forge).toBe("chain-mail");
  await expect($(".vital-ac")).toContainText("КД 19");
});

for(const f of [10,11,20])await check("cleric-08"+(f===10?"":"-"+f),cleric("life",f===20?20:10),async({p,tap,$,snap,rest,finish,dialog,face,reload})=>{
  await snap("before");await tap(action($,"divine-intervention"));
  if(f===20)await expect(dialog()).toContainText("Успех без броска");else await face(f,100);
  await tap(/Подтвердить просьбу/);const used=await snap("outcome");
  expect(!!used.resourceEffects?.interventionUntil).toBe(f!==11);
  if(f!==20)await expect(dialog()).toContainText("к100 · "+f);
  await tap("Готово");await rest("long");await finish();await tap("Готово");
  const now=await reload();expect(!!now.resourceEffects?.interventionUntil).toBe(f!==11);
});
await check("cleric-03",cleric("life",6,blessing),async({p,tap,$,btn,snap,dialog,doneRoll,hold,close,reload})=>{
  await snap("before");await tap("I");await tap(/^Лечащее слово · /);
  await tap(dialog().getByRole("button",{name:/II 3\/3/}).first());await tap("На союзника");await snap("payment");
  await rig(p,[2,4],[3,4]);await tap(/Наложить и бросить/);
  await expect($("dialog.roll[open] .total")).toHaveText("13");
  const now=await snap("healing");expect(now.hp.current).toBe(39);expect(now.slotsUsed).toEqual(slots(1,1));
  await hold($("dialog.roll[open] .roll-info"));await snap("rule");await close();await expect($("dialog.roll[open] .total")).toHaveText("13");
  await doneRoll();
  const bolt=$('.game-row:has([aria-label^="Направленный снаряд · "])');
  await expect(bolt).toHaveAttribute("data-muted","true");await bolt.scrollIntoViewIfNeeded();await snap("after");
  await tap("Заговоры");
  const fire=$('.game-row:has([aria-label^="Священное пламя · "])');
  await expect(fire).toBeVisible();await expect(fire).not.toHaveAttribute("data-muted","true");await fire.scrollIntoViewIfNeeded();await snap("cantrip");expect((await reload()).turn.bonus).toContain("Лечащее слово");
});
await check("cleric-13",cleric("tempest",2),async({p,tap,$,snap,close,dialog,reload})=>{
  await snap("before");await tap("I");await tap(/^Волна грома · /);await tap("Разрушительный гнев");
  await snap("choice");await close();expect((await snap("cancel")).used[channel]??0).toBe(0);
  await tap(/^Волна грома · /);await tap("Разрушительный гнев");await tap(/Наложить и бросить/);
  await expect($("dialog.roll[open] .total")).toHaveText("16");await expect(dialog()).toContainText("8");
  await snap("maximum");expect((await reload()).used[channel]).toBe(1);
});
await check("cleric-16",cleric("arcana",6),async({p,tap,$,snap,dialog,btn,reload})=>{
  await tap("I");await tap(/^Лечащее слово · /);
  await tap(dialog().getByRole("button",{name:/II 3\/3/}).first());await tap("На союзника");await snap("before");
  await tap(/Наложить и бросить/);await tap(p.getByText(/Разрушитель заклинаний · до/));
  await fill(p,"Заклинание на союзнике","Паутина");await expect(dialog().getByRole("button",{name:"III",exact:true})).toBeDisabled();
  const levels=dialog().locator(".divine-levels button");
  const checkTargets=async()=>{
    await expect(levels).toHaveCount(10);
    const broken=await levels.evaluateAll(buttons=>buttons.filter(b=>{
      const r=document.createRange();r.selectNodeContents(b);
      return b.offsetWidth<44 || b.offsetHeight<44 || b.scrollWidth>b.clientWidth || r.getClientRects().length!==1;
    }).map(b=>b.innerText));
    expect(broken).toEqual([]);
  };
  await tap(dialog().getByRole("button",{name:"II",exact:true}));await snap("choose");await checkTargets();
  const initial=p.viewportSize();
  await p.setViewportSize(smallest);
  await levels.nth(2).scrollIntoViewIfNeeded();
  await expect(levels.nth(2)).toHaveAttribute("aria-pressed","true");await checkTargets();
  await snap("choose-"+smallest.width);
  await expect(levels.last()).toBeDisabled();await btn("Прекратить одно заклинание").scrollIntoViewIfNeeded();
  await snap("limit-"+smallest.width);
  await tap("Прекратить одно заклинание");
  await p.setViewportSize(initial);
  await expect(btn("Прекратить одно заклинание")).toHaveCount(0);await snap("ended");
  expect((await reload()).profiles.divine.last.lines[0]).toContain("Паутина");
});
await check("cleric-21",cleric("grave",2),async({p,tap,$,snap,reload})=>{
  await snap("before");await tap(action($,"grave-channel-divinity-path-to-the-grave"));
  await fill(p,"Видимая цель","Василиск");await tap(p.getByText("Цель видна в 30 фт"));await tap(spend);
  const mark=$(".game-row-main").filter({hasText:"первое попадание"});await tap(mark);await tap("Промах · сохранить метку");
  await next(tap);const before=await snap("kept");expect(before.profiles.divine.path.target).toBe("Василиск");
  await tap(mark);await tap("Первое попадание");
  const now=await reload();expect(now.profiles.divine.path).toBeUndefined();expect(now.used[channel]).toBe(1);
  expect(now.profiles.divine.last.lines[0]).toContain("уязвимость");
});
await check("cleric-17",cleric("peace",2),async({p,tap,$,snap,doneRoll,btn,reload})=>{
  await snap("before");await tap(action($,"peace-channel-divinity-balm-of-peace"));
  await tap(p.getByText(/Двигаюсь до/));await tap(spend);
  await tap($(".game-row-main").filter({hasText:"Цель в 5 фт"}).first());await fill(p,"Цель в 5 фт","Глеб");
  await rig(p,[3,6],[5,6]);await tap("Бросить 2к6 + МДР");
  await expect($("dialog.roll[open] .total")).toHaveText("12");await snap("result");await doneRoll();
  await fill(p,"Цель в 5 фт","Глеб");await expect(btn("Бросить 2к6 + МДР")).toBeDisabled();await snap("once");
  await tap("Завершить движение");expect((await reload()).used[channel]).toBe(1);
});
for(const replace of [false,true])await check("cleric-19"+(replace?"-replace":""),cleric("twilight",2,{hp:hp(17,8)}),async({p,tap,$,snap,face,doneRoll,btn,reload,input})=>{
  await snap("before");await tap(action($,"twilight-channel-divinity-twilight-sanctuary"));
  await tap(p.getByText("Показываю священный символ"));await tap(spend);await tap("Завершить ход");
  await tap($(".game-row-main").filter({hasText:/В конце хода.*30 фт/}));await tap(p.getByText("Конец хода в пределах 30 фт"));
  await face(4,6);await tap("Временные хиты · 1к6 + 2");await expect($("dialog.roll[open] .total")).toHaveText("6");await doneRoll();
  await expect(btn(/Заменить на 6/)).toBeVisible();await snap("temp");await tap(replace?/Заменить на 6/:/Оставить 8/);
  const now=await reload();expect(now.used[channel]).toBe(1);expect(now.hp.temp).toBe(replace?6:8);
  if(replace){
    await input(2);await tap($(".game-row-main").filter({hasText:/В конце хода.*30 фт/}));
    await tap(p.getByText("Конец хода в пределах 30 фт"));await expect(btn("Временные хиты · 1к6 + 2")).toBeDisabled();
    const repeat=await snap("once");expect(repeat.hp.temp).toBe(4);expect(repeat.used[channel]).toBe(1);
  }
});


await check("cleric-01",cleric(),async ctx=>{
  const {snap,reload,tap,$}=ctx;await snap("before");await swapPrepared(ctx,"Убежище",10);
  await tap("I");await expect($('button[aria-label^="Убежище · "]')).toHaveCount(0);
  const now=await reload();expect(now.spells.find(s=>s.id==="detect-magic").prepared).toBe(true);
});
await check("cleric-02",cleric("life",6,{...blessing,slotsUsed:slots(4,3,3),spells:prepared("cleric","detect-magic")}),async({p,$,tap,snap,dialog,reload})=>{
  await snap("before");await tap(nav($,"Магия"));await tap("Ритуалы");
  await tap($('.game-row-main:has([data-art="spell:detect-magic"])').first());await tap("Ритуал · без ячейки");
  await expect(dialog()).toContainText(/Прервёт концентрацию/);await snap("warning");await tap(/Начать ритуал/);
  const begun=await snap("casting");expect(begun.concentration).toBe("detect-magic");expect(begun.pendingSpell.stage).toBe("casting");
  await tap(p.getByText(/Сохранялась концентрация/));await tap("Завершить ритуал");
  const now=await reload();expect(now.pendingSpell).toBeUndefined();expect(now.slotsUsed).toEqual(slots(4,3,3));expect(now.vitals.elapsed).toBeGreaterThanOrEqual(600);
});
await check("cleric-05",cleric("life",6,blessing),async ctx=>{
  const {p,$,tap,snap,reload}=ctx;
  await snap("before");await tap(/^Божественное оружие · /);await tap("Наложить и бросить к20");await tap("Промах");
  const one=await snap("first");expect(one.slotsUsed[1]).toBe(1);expect(one.concentration).toBe("bless");
  const row=$('.effect-read:has([data-art="spell:spiritual-weapon"])');
  await next(tap);await tap(row);await snap("repeat");await tap("Атаковать снова · к20");await tap("Промах");
  const two=await snap("second");expect(two.slotsUsed[1]).toBe(1);expect(two.turn.bonus).toBeTruthy();expect(two.concentration).toBe("bless");
  await tap(row);await expect(ctx.btn("Атаковать снова · к20")).toBeDisabled();await ctx.close();
  await passMinutes(ctx,1);await expect(row).toHaveCount(0);expect((await reload()).slotsUsed[1]).toBe(1);
});
for(const level of [4,3])await check(level===4?"cleric-07":"cleric-07-pal3",cleric("life",6,{classes:[career("cleric",6,"life"),career("paladin",level,"devotion")]}),async({p,$,tap,dialog,rest,finish,snap,reload})=>{
  const oath="channel-divinity-turn-the-unholy";
  await snap("before");await tap(action($,turn));await expect(dialog().locator('[data-fact="save"][data-save-ability="МДР"][data-dc="16"]')).toBeVisible();await snap("cleric");await tap(spend);
  const one=await snap("spent");expect(one.used[channel]).toBe(1);await next(tap);await tap(action($,oath));
  await expect(dialog()).toContainText("Сл 14");await snap("paladin");await tap(dialog().getByRole("button",{name:"Применить"}));
  await next(tap);const two=await reload();expect(two.used[channel]).toBe(2);expect(two.used["channel-divinity-paladin"]).toBeFalsy();
  for(const id of [turn,oath])await expect($('[data-act="'+id+'"] .game-row').first()).toHaveAttribute("data-muted","true");
  await tap(nav($,"Магия"));await snap("magic");await tap(nav($,"Бой"));
  await rest();await finish();await tap("Готово");expect((await snap("reset")).used[channel]??0).toBe(0);
});
await check("cleric-10",cleric("knowledge",2),async ctx=>{
  const {p,$,tap,snap,dialog,reload}=ctx;
  const key="knowledge-channel-divinity-knowledge-of-the-ages";
  await tap(nav($,"Умения"));await tap($('[data-ability="'+key+'"] .game-row-main').first());
  await snap("description");await tap("К бою");await tap(action($,key));
  const known=dialog().locator('option[value="medicine"]');
  await expect(known).toBeDisabled();
  await expect(known).toContainText("уже есть владение");
  await expect(ctx.btn(spend)).toBeDisabled();await snap("already-known");
  await dialog().locator("select").selectOption("stealth");await snap("skill");await tap(spend);
  await tap(nav($,"Лист"));await tap("Навыки");
  const med=$(".main-skill-group .main-check").filter({hasText:"Медицина"});await expect(med).toContainText("+6");
  const stealth=$(".main-skill-group .main-check").filter({hasText:"Скрытность"}); await expect(stealth).toContainText("+2");await stealth.scrollIntoViewIfNeeded();await snap("temporary");await tap(nav($,"Бой"));await passMinutes(ctx,10);
  await tap(nav($,"Лист"));await tap("Навыки");await expect(stealth).toContainText("+0");await stealth.scrollIntoViewIfNeeded();await snap("expired");
  const now=await reload();expect(now.profiles.divine.knowledge).toBeUndefined();expect(now.used[channel]).toBe(1);
});
await check("cleric-18",cleric("order",1,{spells:prepared("cleric","bless")}),async({p,$,tap,snap,dialog,reload,btn})=>{
  await snap("before");await tap(/^Благословение · /);await tap(p.getByText("Цели · 3"));
  await fill(p,"Цель 1","Глеб");await fill(p,"Цель 2","Яна");await tap("Наложить «Благословение»");
  await tap($(".game-row-main").filter({hasText:"Голос авторитета"}).first());await dialog().locator("select").selectOption("Яна");
  await fill(p,"Видимая жрецу цель атаки","Кобольд");
  await expect(btn("Отметить атаку союзника")).toBeDisabled();await snap("declined");
  const available=p.getByRole("checkbox",{name:"Союзник может потратить Реакция",exact:true});
  await tap(available);await tap("Отметить атаку союзника");
  const result=await reload();expect(result.turn.reaction).toBeFalsy();expect(result.profiles.divine.last.lines[0]).toContain("Яна");
});
for(const lv of [17,18])await check(lv===17?"cleric-24":"cleric-24-18",cleric("life",lv),async({p,$,tap,snap,dialog,reload})=>{
  await snap("before");await expect($(".divine-group .res-bar").first()).toContainText(lv===17?"2/2":"3/3");
  await tap(/^Лечение ран · /);await tap(dialog().getByRole("button",{name:/II 3\/3/}).first());
  await tap("На союзника");await expect(dialog()).toContainText("2к8 максимум");await snap("max");await tap("Наложить «Лечение ран»");
  await expect($(".divine-report")).toContainText("24");await snap("result");
  const now=await reload();expect(now.hp.current).toBe(39);expect(now.slotsUsed[1]).toBe(1);
});
for(const low of [true,false])await check(low?"cleric-15":"cleric-23",cleric("war",low?2:6,{inventory:[gear("mace"),gear("chain-mail"),gear("shield")],used:{[war]:low?0:3,[channel]:low?0:1}}),async({p,$,tap,snap,face,dialog,rest,finish,reload})=>{
  await snap("before");await face(8);await tap($("#combat-attacks .game-row-main").filter({hasText:"Булава"}).first());
  if(!low){await tap("Промах");await face(7);await tap(action($,war));}
  await expect($("dialog.roll[open] .total")).toHaveText("12");await snap("attack");
  await tap(/Направленный удар \+10/);await expect($("dialog.roll[open] .total")).toHaveText("22");await snap("boost");
  await tap("Промах");const now=await reload();expect(now.used[channel]).toBe(low?1:2);
  if(!low){
    expect(now.used[war]).toBe(4);await rest();await finish();await tap("Готово");
    const short=await snap("short");expect(short.used[war]).toBe(4);expect(short.used[channel]??0).toBe(0);
    await rest("long");await finish();await tap("Готово");expect((await snap("long")).used[war]??0).toBe(0);
  }
});
for(const blessed of [true,false])await check("cleric-bless-"+blessed,cleric("life",6,{...blessing,vitals:{...blessing.vitals,effects:[{...blessing.vitals.effects[0],target:blessed?"self":"other"}]}}),async({p,$,tap,face,input,snap,btn,reload})=>{
  // The d4 of Bless is rolled right after the d20, without a tap.
  await snap("before");if(blessed)await face(2,4);await face(8);await input(24);
  await expect($("dialog.roll[open] .total")).toHaveText(blessed?"12":"10");await snap("save");
  const die=$("dialog.roll[open]").getByText("Благословение · к4");
  if(blessed)await expect(die.first()).toBeVisible();else await expect(die).toHaveCount(0);
  await expect(btn("Благословение · добавить к4")).toHaveCount(0);
  expect((await reload()).concentration).toBe(blessed?"bless":null);
});

await check("cleric-20-death",cleric("forge",1,{profiles:{divine:{forge:"chain-mail"}}}),async({$,snap,input,reload})=>{
  await expect($(".vital-ac")).toContainText("КД 19");await snap("before");
  await input(20);
  const current=await reload();expect(current.deathSaves.fail).toBe(3);expect(current.profiles.divine.forge).toBeUndefined();
  await expect($(".vital-ac")).toContainText("КД 18");
});
await check("cleric-13-roll",cleric("tempest",2),async({p,tap,$,snap,reload})=>{
  await snap("before");await tap("I");await tap(/^Волна грома · /);
  await rig(p,[4,8],[5,8]);await tap(/Наложить и бросить/);
  await expect($("dialog.roll[open] .total")).toHaveText("9");await snap("ordinary");
  expect((await reload()).used[channel]??0).toBe(0);
});
await check("cleric-21-expire",cleric("grave",2),async({p,tap,$,snap,reload})=>{
  await snap("before");await tap(action($,"grave-channel-divinity-path-to-the-grave"));
  await fill(p,"Видимая цель","Василиск");await tap(p.getByText("Цель видна в 30 фт"));await tap(spend);
  await next(tap);expect((await snap("next")).profiles.divine.path.target).toBe("Василиск");
  await tap("Завершить ход");expect((await reload()).profiles.divine.path).toBeUndefined();
});
await check("cleric-02-ritual",cleric(),async({p,$,tap,snap,dialog,btn,reload})=>{
  await tap(nav($,"Магия"));
  await p.getByLabel("Поиск в книге").fill("Обнаружение магии");
  const row=$('.game-row:has([data-art="spell:detect-magic"])').first();
  await expect(row).toContainText("Не подготовлено");await snap("before");await tap(row.locator(".game-row-main"));
  await expect(btn("Ритуал · без ячейки")).toHaveCount(0);await snap("blocked");
  expect((await reload()).pendingSpell).toBeUndefined();
});

for(const level of [8,14])await check("cleric-strike-"+level,cleric("life",level,{inventory:[gear("mace")]}),async({p,$,tap,snap,dialog,face,doneRoll,reload})=>{
  await snap("before");await face(12);await tap($("#combat-attacks .game-row-main").filter({hasText:"Булава"}).first());
  const strike=dialog().locator(".rider .game-row-main").filter({hasText:"Божественный удар"});
  await expect(strike).toContainText(level===8?"1к8":"2к8");await tap(strike);await snap("chosen");
  await tap(dialog().locator(".hit"));await expect(dialog()).toContainText("Божественный удар");
  const paid=await snap("damage");expect(paid.turn.once["divine-strike"]).toBe(1);await doneRoll();
  expect((await reload()).turn.once["divine-strike"]).toBe(1);
});

await check("cleric-blessed-strikes",cleric("life",8,{choices:{"optional:cleric":["blessed-strikes"]},inventory:[gear("mace")]}),async ({p,$,tap,btn,dialog,snap,reload,face,doneRoll})=>{
  await snap("before");await tap("Заговоры");await tap(/^Священное пламя · /);
  await rig(p,[4,8],[5,8]);await tap(/Наложить и бросить/);await expect(dialog().locator(".total")).toHaveText("9");
  const offer=/Благословлённые удары ·/;await snap("prompt");await face(3,8);await tap(offer);await expect(dialog().locator(".total")).toHaveText("12");
  await expect(btn(offer)).toHaveCount(0);await snap("boosted");await doneRoll();await tap("Завершить ход");
  expect((await snap("other")).turn.once["blessed-strikes"]).toBe(1);
  await tap("Следующий ход");await face(12);await tap($("#combat-attacks .game-row-main").filter({hasText:"Булава"}).first());
  await expect(dialog()).toContainText("Благословлённые удары");await expect(dialog()).not.toContainText("Божественный удар");await snap("weapon");
  await tap("Промах");expect((await reload()).turn?.once?.["blessed-strikes"]).toBeFalsy();
});

await check("cleric-15-late",cleric("war",2,{inventory:[gear("mace"),gear("chain-mail"),gear("shield")]}),async({p,$,tap,btn,snap,face,reload})=>{
  await snap("before");await face(8);await tap($("#combat-attacks .game-row-main").filter({hasText:"Булава"}).first());
  const boost=btn(/Направленный удар \+10/);
  await expect(boost).toBeVisible();await expect($("dialog.roll[open] .total")).toHaveText("12");
  const attack=await snap("offer");await tap("Промах");
  await expect(boost).toHaveCount(0);await expect($("dialog.roll[open]")).toHaveCount(0);
  const miss=await snap("too-late");expect(miss.history).toEqual(attack.history);expect(miss.history).toHaveLength(1);
  expect(miss.used[channel]??0).toBe(0);expect(miss.pendingAttack).toBeFalsy();
  expect((await reload()).used[channel]??0).toBe(0);await expect(boost).toHaveCount(0);
});
for(const partial of [false,true])await check("cleric-24-growth"+(partial?"-4":""),cleric("life",17,partial?{}:{spells:[...cleric("life",17).spells,...prepared("cleric","mending")]}),async({p,$,tap,dialog,snap,reload,close})=>{
  const supply=$(".divine-group .res-bar").first();
  await expect(supply).toContainText("2/2");await snap("seventeen");
  if(partial){
    await tap("Меню");await tap(/Повысить уровень/);await tap("Далее");await expect(dialog()).toContainText("4/5");
    await tap("Выбрать: Починка");await tap("К итогам");await expect(dialog()).toContainText("Сейчас → После");
    await tap("Назад");await expect(dialog()).toContainText("5/5");await snap("back-to-selection");await tap("Назад");await tap("Отмена");
    if(await $("dialog[open]").count())await close();
    const cancelled=await snap("cancelled");expect(cancelled.classes[0].level).toBe(17);
    expect(cancelled.spells.some(s=>s.id==="mending")).toBe(false);
    await expect(supply).toContainText("2/2");
  }
  await tap("Меню");await tap(/Повысить уровень/);
  await p.getByLabel("Повысить уровень класса").selectOption("cleric");
  await expect(dialog()).toContainText("Божественный канал");await snap("preview");
  await tap("Далее");
  if(partial){
    await expect(dialog()).toContainText("4/5");await snap("four");
    await tap("Выбрать: Починка");await expect(dialog()).toContainText("5/5");await snap("complete");
    await tap("К итогам");
  }
  await snap("review");
  await tap("Повысить уровень");await p.reload();await tap(nav($,"Бой"));
  await expect(supply).toContainText("3/3");const eighteen=await snap("eighteen");expect(eighteen.classes[0].level).toBe(18);
  expect(eighteen.spells.some(s=>s.id==="mending" && s.classId==="cleric")).toBe(true);
  await tap(action($,life));await give(p,1,0,60,24);await snap("allocation");await tap(spend);
  await expect($(".divine-report")).toContainText("24/60");await expect(supply).toContainText("2/3");
  const after=await snap("channel");expect(after.used[channel]).toBe(1);
  expect(after.hp.current).toBe(eighteen.hp.current);expect((await reload()).hp.current).toBe(eighteen.hp.current);
});

await check("cleric-blessed-manual",cleric("life",8,{choices:{"optional:cleric":["blessed-strikes"]},inventory:[gear("mace")]}),async ctx=>{
 const {tap,$,btn,dialog,snap,reload}=ctx;
 const weapon=$('[data-act="base:opportunity-attack"] [data-art="item:mace"] img');
 await expect(weapon).toBeVisible();await snap("mace");
 await enablePhysical(ctx);await tap("Заговоры");
 await tap($(".game-row-main:has([data-art='spell:sacred-flame'])").first());
 await tap(/^Наложить/);await submitPhysical(ctx,9);
 const offer=btn(/^Благословлённые удары ·/);
 await expect(offer).toBeDisabled();
 expect((await snap("manual")).history[0].total).toBe(9);
 await dialog().getByLabel("Благословлённые удары · грань к8").fill("3");
 await tap(offer);
 await expect(offer).toHaveCount(0);
 const current=await snap("boosted");
 expect(current.turn.once["blessed-strikes"]).toBe(1);
 const result=current.history[0];
 expect(result.total).toBe(12);expect(result.faces).toBeUndefined();expect(result.damageType).toBe("radiant");
 const reopened=await reload();
 expect(reopened.history[0]).toEqual(result);
 expect(reopened.turn.once["blessed-strikes"]).toBe(1);
});

await browser.close();
