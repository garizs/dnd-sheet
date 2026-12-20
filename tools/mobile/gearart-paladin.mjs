import { expect } from "@playwright/test";
import { button, run } from "./gearart-run.mjs";
import { ada, channel, classEntry, equipped, scene } from "./gearart-ada.mjs";

const ids={};
const test=(n,fn)=>{ids["paladin-"+String(n).padStart(2,"0")]=ctx=>fn(scene(ctx));};
const filled=(...levels)=>[...levels,...Array(9-levels.length).fill(0)];
const has=(c,id)=>!!c.vitals?.features?.some(f=>f.id===id);
const used=(c,id=channel)=>c.used[id]??0;
const count=(hero,type)=>(hero.history[0].groups??[]).filter(g=>g.type===type).reduce((n,g)=>n+g.count,0);
const active=(x,what)=>x.getByText(what,{exact:true}).first();
const summary=(x,what)=>x.locator("summary").filter({hasText:what}).first();

test(1,async({enter,strike,tap,smite,select,hold,modal,close,snap,loc,again})=>{
  await enter(ada());await snap("start");await strike();await select("II");
  expect((await snap("choose")).history[0].total).toBe(17);
  await hold(smite);await expect(modal).toContainText("Книга игрока");await snap("help");await close();
  await expect(button(modal,/Обычная II ·/)).toHaveAttribute("aria-pressed","true");
  await expect(modal.locator(".total")).toHaveText("17");
  await snap("return");await tap(loc(".roll .miss"));
  const miss=await snap("miss");
  expect(miss.turn.attacks).toBe(1);expect(miss.slotsUsed[1]).toBe(0);expect(miss.history).toHaveLength(1);
  await strike(11,"unarmed");await expect(smite).toHaveCount(0);await snap("unarmed");
  await tap(loc(".roll .miss"));await again();expect((await snap("reload")).slotsUsed[1]).toBe(0);
});
test(2,async({page,enter,strike,select,modal,snap,loc,roll,again,faces,done,record})=>{
  for (const physical of [false,true]) {
    const name=physical?"touch-":"";
    await enter(ada());await strike(20);await select("II");await modal.getByLabel("Нежить или исчадие").check();
    await expect(modal).toContainText("8к8");await snap(name+"critical");
    await faces(Array(10).fill([8,4]));
    if (physical) {
      const box=await loc(".roll .hit").boundingBox();
      const point={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
      for(let i=0;i<2;i++)await page.touchscreen.tap(point.x,point.y);
      record("Два касания по одной точке",point);
    } else await loc(".roll .hit").evaluate(b=>{b.click();b.click();});
    await expect(loc(".roll .hit")).toHaveCount(0);await roll();
    const result=await snap(name+"damage");
    expect(result.history).toHaveLength(2);expect(result.history[0].total).toBe(43);
    expect(count(result,"slashing")).toBe(2);expect(count(result,"radiant")).toBe(8);
    expect(result.slotsUsed[1]).toBe(1);
    await done();await again();const saved=await snap(name+"reload");
    expect(saved.slotsUsed[1]).toBe(1);expect(saved.history).toHaveLength(2);
  }
});
test(3,async({enter,spell,tap,snap,strike,loc,modal,select,land,next,again,done,hide})=>{
  await enter(ada());await tap(spell("wrathful-smite"));await snap("cast");
  await tap("Наложить «Гневная кара»");await hide();await strike();await tap(loc(".roll .miss"));
  const first=await snap("miss");expect(first.slotsUsed[0]).toBe(1);expect(first.concentration).toBe("wrathful-smite");
  await strike();await select();await land();await expect(modal.locator('[data-fact="save"][data-save-ability="МДР"][data-dc="14"]')).toContainText("МДР · Сл 14");
  const result=await snap("both");expect(result.slotsUsed[0]).toBe(2);
  expect(count(result,"psychic")).toBe(1);expect(count(result,"radiant")).toBe(2);
  await tap("Провал · испуг");await done();await again();
  expect((await snap("fear")).profiles.paladin.frightened).toBeTruthy();
  await next();await strike();await land();
  const after=await snap("next");expect(count(after,"psychic")).toBe(0);expect(after.history[0].total).toBe(6);expect(after.slotsUsed[0]).toBe(2);
});
test(4,async({enter,spell,tap,btn,page,hide,snap,faces,roll,modal,done,condition,nav,again})=>{
  await enter(ada());await tap(spell("shield-of-faith"));await tap("На себя");await tap("Наложить «Щит веры»");await hide();
  await expect(btn("КД 20")).toBeVisible();await tap(btn(/^Хиты/));
  const amount=page.getByLabel("Итог после защиты").first();
  await amount.fill("12");await faces([[20,5]]);await tap(btn(/^Урон$/));await roll();
  const saved=await snap("save");expect(saved.history[0].total).toBe(10);expect(saved.hp.current).toBe(29);
  await expect(modal).toContainText("Аура защиты");expect(saved.concentration).toBe("shield-of-faith");await done();
  await condition("Бессознательный");await expect(btn("КД 18")).toBeVisible();
  expect((await snap("fallen")).concentration).toBeNull();
  await nav("Лист");await expect(btn(/Телосложение/).first()).toContainText("+2");await snap("lost");
  await nav("Бой");await condition("Бессознательный");await again("Лист");
  await expect(btn(/Телосложение/).first()).toContainText("+5");await snap("awake");
  await nav("Бой");await expect(btn("КД 18")).toBeVisible();expect((await snap("after")).concentration).toBeNull();
});
test(5,async({enter,act,tap,modal,input,close,snap,again,hide})=>{
  await enter(ada());await tap(act("lay-on-hands"));await input("Сколько хитов восстановить",7);
  await expect(modal).toContainText("Останется 23");await snap("quote");await close();
  const before=await snap("cancel");expect(before.hp.current).toBe(41);expect(used(before,"lay-on-hands")).toBe(0);
  await tap(act("lay-on-hands"));
  for(const amount of ["0","2.5","12","31"]){
    await input("Сколько хитов восстановить",amount);
    await expect(button(modal,/Восстановить/)).toBeDisabled();
  }
  await input("Сколько хитов восстановить",7);await tap("Восстановить 7 хитов");await hide();
  const result=await snap("paid");expect(result.hp.current).toBe(48);expect(used(result,"lay-on-hands")).toBe(7);expect(result.turn.action).toBeTruthy();
  await again();expect((await snap("reload")).hp.current).toBe(48);
  await enter(ada("devotion",6,{used:{"lay-on-hands":26}}));await tap(act("lay-on-hands"));
  await expect(button(modal,"Болезни и яды")).toBeDisabled();await snap("four");
});
test(6,async({enter,tap,btn,snap,modal,close,loc,again,spell})=>{
  await enter(ada());
  const choose=async()=>{
    await tap("Отдых");await tap("Продолжительный");await tap(btn(/Подготовка /));
    await tap(modal.getByText("I уровень",{exact:true}));
    await modal.getByLabel("Подготовка · Приказ").uncheck();
    await modal.getByLabel("Подготовка · Божественное благоволение").check();
    const pinned=modal.locator(".game-row").filter({hasText:"Убежище"}).first();
    await expect(pinned).toContainText("всегда подготовлено");
    await expect(pinned.getByRole("checkbox")).toHaveCount(0);
    await tap(pinned.getByText("Всегда",{exact:true}));
    await expect(modal).toContainText("Убежище");
    await expect(button(modal,/^(Снять с подготовки|Подготовить)$/)).toHaveCount(0);
    await close();
    await expect(pinned).toContainText("всегда подготовлено");
    await expect(modal).toContainText("6/6");
  };
  await choose();await snap("draft");await close();
  await expect(spell("command")).toBeVisible();await expect(spell("divine-favor")).toHaveCount(0);
  await snap("cancel");await choose();await tap(loc(".rest-modal .sheet-footer button.primary"));
  await again();await expect(spell("divine-favor")).toBeVisible();await expect(spell("command")).toHaveCount(0);
  await expect(spell("sanctuary")).toBeVisible();await snap("prepared");await again("Магия");await snap("book");
});
test(7,async({enter,strike,tap,smite,modal,snap,rest,again,land,done})=>{
  const multi=ada("devotion",5,{classes:[classEntry("paladin","devotion",5),classEntry("wizard","evocation",3),classEntry("warlock","fiend",3)],
    base:{str:15,dex:9,con:13,int:13,wis:11,cha:15}});
  await enter(multi);await strike();await tap(smite);
  const slot=button(modal,/Договор.*II/i);await tap(slot);await snap("choice");await land();
  const after=await snap("paid");expect(after.pactUsed).toBe(1);expect(after.slotsUsed[1]).toBe(0);
  await done();await rest("short","rest");await again();
  const restored=await snap("reload");expect(restored.pactUsed).toBe(0);expect(restored.slotsUsed[1]).toBe(0);
  await enter({...multi,pactUsed:2});await strike();await tap(smite);
  await expect(slot).toHaveCount(0);await expect(button(modal,/Обычная II ·/)).toHaveAttribute("aria-pressed","false");
  await snap("empty");
});
test(8,async({enter,tap,act,snap,next,again,rest,apply,modal,loc,hide,hold,close})=>{
  const multi=ada("devotion",4,{classes:[classEntry("cleric","war",6),classEntry("paladin","devotion",4)],
    base:{str:15,dex:9,con:13,int:7,wis:13,cha:15}});
  await enter(multi);
  await hold(act("channel-divinity-turn-undead"));await expect(modal).toContainText(/Сл\s*14/);
  await snap("cleric-dc");await close();await tap(act("channel-divinity-turn-undead"));
  await expect(modal.locator('[data-fact="save"][data-save-ability="МДР"][data-dc="14"]')).toBeVisible();
  await tap(button(modal,"Применить за 1 канал"));await hide();
  const first=await snap("cleric");
  expect(used(first,"channel-divinity")).toBe(1);
  await next();await tap(act("channel-divinity-turn-the-unholy"));
  await expect(modal).toContainText("Сл 15");await snap("oath");await apply();
  expect(used(await snap("spent"),"channel-divinity")).toBe(2);
  await next();
  for(const key of ["channel-divinity-turn-undead","channel-divinity-turn-the-unholy"])
    await expect(loc('[data-act="'+key+'"] .game-row').first()).toHaveAttribute("data-muted","true");
  await rest();await again();const back=await snap("reset");expect(used(back,"channel-divinity")).toBe(0);
});
test(9,async({enter,strike,land,done,select,snap,again})=>{
  await enter(ada("devotion",11));await strike();await land();
  const first=await snap("free");expect(count(first,"radiant")).toBe(1);expect(first.slotsUsed[0]).toBe(0);await done();
  await strike();await select();await land();
  const second=await snap("both");expect(count(second,"radiant")).toBe(3);expect(second.slotsUsed[0]).toBe(1);await done();
  await again();expect((await snap("saved")).slotsUsed[0]).toBe(1);
  await enter(ada("devotion",11,{slotsUsed:filled(4,3,3)}));await strike();await land();
  expect(count(await snap("empty"),"radiant")).toBe(1);
});

const order=["devotion","ancients","vengeance","crown","glory","watchers","treachery","redemption","conquest"];
const oathTest=(n,fn)=>test(n,async s=>{
  const {enter,tap,btn,loc,modal,hide,again,snap,record}=s;
  const oath=order[n-10];
  await enter(ada(null,2));
  const badge=loc('[data-art="badge:'+oath+'"] img');
  await expect(loc('[data-art="badge:paladin"] img').first()).toBeVisible();
  await expect(badge).toHaveCount(0);
  await expect(loc('button.res-bar[data-resource="'+channel+'"]')).toHaveCount(0);
  await snap("level2");await tap("Меню");await tap(btn(/Повысить уровень/));
  if(oath==="treachery"){
    await expect(badge).toHaveCount(0);await snap("ua-off");
    await modal.getByLabel("UA согласовано").check();
  }
  await tap(modal.locator('[data-art="badge:'+oath+'"]'));
  await snap("oath-choice");await tap("Далее");await tap("Повысить уровень");await hide();await again();
  const after=await snap("level3");
  expect(after.classes[0]).toMatchObject({level:3,subclassId:oath});
  await expect(badge.first()).toBeVisible();expect(await badge.first().evaluate(e=>e.naturalWidth)).toBeGreaterThan(0);
  record("Выбрать клятву на третьем уровне",{oath,badge:await badge.first().evaluate(e=>e.currentSrc.split("/").at(-1).slice(0,80))});
  await fn(s,oath);
});

oathTest(10,async({enter,snap,nav,attack,oath,modal,apply,again,tap,btn,rest},id)=>{
  const hero=ada(id,6);
  await enter({...hero,inventory:[...hero.inventory,equipped("shortsword","second")]});
  await nav("Вещи");await snap("weapons");await nav("Бой");
  await expect(attack()).toContainText("+6");
  await oath("channel-divinity-sacred-weapon#0");await snap("choice");
  const bonuses=modal.locator('.game-row[data-kind="weapon"]').first().locator('[data-fact="attack"]');
  await expect(bonuses).toHaveText([/к20\s*\+6/,/к20\s*\+9/]);await apply();
  await again();await expect(attack()).toContainText("+9");
  await expect(attack()).toContainText("1к8 + 3");await expect(attack("second")).toContainText("+6");
  expect(used(await snap("enhanced"))).toBe(1);
  await tap(btn(/Передать оружие/));await expect(attack()).toContainText("+6");
  expect(used(await snap("sent"))).toBe(1);
  await rest();await again();expect(used(await snap("rested"))).toBe(0);
});

oathTest(11,async({oath,modal,input,snap,tap,apply,again,rest,page})=>{
  await oath("ancients-natures-wrath#0");await input("Цель","Ворог");await input("Расстояние, фт","15");
  await modal.getByLabel("Вижу цель").check();await modal.locator("select").selectOption("dex");
  await tap("Провал");await expect(modal.locator('[data-fact="save"]')).toContainText("ЛОВ · Сл 13");
  await expect(button(modal,"Применить")).toBeDisabled();expect(used(await snap("far"))).toBe(0);
  await input("Расстояние, фт",10);await apply();await again();
  const held=await snap("restrained");expect(used(held)).toBe(1);expect(held.profiles.paladin.restrained).toBe("Ворог");
  await tap(summary(page,"Ворог"));await tap("Успех · освободить");await again();
  expect(has(await snap("freed"),"ancients-natures-wrath")).toBe(false);await rest();expect(used(await snap("rested"))).toBe(0);
});

oathTest(12,async({oath,input,modal,apply,again,btn,faces,tap,attack,snap,loc,next,roll,rest})=>{
  await oath("vengeance-vow-of-enmity#0");await input("Цель","Огр");await modal.getByLabel("Вижу цель").check();
  await snap("choose");await apply();await again();await faces([[20,4],[20,13]]);await tap(attack());await roll();
  const first=await snap("advantage");expect(first.history[0].total).toBe(18);expect(first.history[0].faces).toHaveLength(2);expect(used(first)).toBe(1);
  await tap(loc(".roll .miss"));await next();await tap(btn(/сменить цель/));await faces([[20,4]]);await tap(attack());await roll();
  const other=await snap("other");expect(other.history[0].total).toBe(9);expect(other.history[0].faces).toHaveLength(1);
  await tap(loc(".roll .miss"));await tap("У цели 0 хитов");await again();
  expect(has(await snap("ended"),"vengeance-vow-of-enmity")).toBe(false);await rest();expect(used(await snap("rested"))).toBe(0);
});

oathTest(13,async({enter,tap,act,modal,input,snap,apply,again,next},id)=>{
  await enter(ada(id,7));await tap(act("crown-divine-allegiance"));await input("Цель","Страж");
  await input("Расстояние, фт",10);await input("Урон от атаки",9);
  await expect(button(modal,"Применить")).toBeDisabled();expect((await snap("far")).hp.current).toBe(41);
  await input("Расстояние, фт",5);await expect(modal).toContainText("9 урона без снижения");await apply();
  await again();const saved=await snap("received");expect(saved.hp.current).toBe(32);
  expect(saved.turn.reaction).toBeTruthy();expect(used(saved)).toBe(0);
  await next();expect((await snap("ready")).turn.reaction).toBeFalsy();
});

oathTest(14,async({enter,tap,modal,strike,select,land,faces,snap,done,again,rest},id)=>{
  const start=async busy=>{
    await enter(ada(id,6,busy?{turn:{bonus:"Уже потрачено"}}:{}));
    await strike();await select();await land();
  };
  await start(false);await snap("damage");await faces([[8,4],[8,5]]);
  await tap(active(modal,"Впечатляющий удар"));await expect(modal.locator('[data-effect="temp"][data-formula="4 + 5 + 6"][data-total="15"]')).toBeVisible();
  await modal.getByLabel("Хиты",{exact:true}).first().fill("16");await expect(button(modal,"Распределить 16")).toBeDisabled();await snap("too-many");
  await modal.getByLabel("Хиты",{exact:true}).first().fill("7");await tap("Добавить цель");
  await modal.getByLabel("Получатель 2").fill("Союзник");await modal.getByLabel("Хиты",{exact:true}).last().fill("8");
  await modal.getByLabel("Футы").last().fill("31");await expect(button(modal,"Распределить 15")).toBeDisabled();
  await modal.getByLabel("Футы").last().fill("30");await snap("grant");await tap("Распределить 15");await done();
  await again();const paid=await snap("paid");expect(paid.hp.temp).toBe(7);expect(used(paid)).toBe(1);expect(paid.turn.bonus).toBeTruthy();
  await rest();expect(used(await snap("rested"))).toBe(0);
  await start(true);await expect(modal).toContainText("Уже потрачено");expect(used(await snap("busy"))).toBe(0);
});

oathTest(15,async({enter,tap,btn,faces,roll,modal,done,snap,input,close,again,condition,hide},id)=>{
  await enter(ada(id,7));await faces([[20,11]]);await tap(btn(/Инициатива/));await roll();
  await expect(modal).toContainText("Аура стража · мастерство");expect((await snap("initiative")).history[0].total).toBe(14);await done();
  await tap(btn(/^Ауры/));await input("Выбранный союзник","Страж");await input("Расстояние, фт",15);
  await expect(button(modal,"Отметить бонус союзника")).toBeDisabled();await input("Расстояние, фт",10);
  await expect(modal).toContainText("Примените вручную +3");await snap("ally");await tap("Отметить бонус союзника");await close();await hide();
  await condition("Недееспособный");await again();await expect(btn(/Инициатива/).first()).toContainText("+0");
  expect(used(await snap("off"))).toBe(0);await condition("Недееспособный");
  await expect(btn(/Инициатива/).first()).toContainText("+3");await snap("back");
});

oathTest(16,async({enter,oath,modal,close,apply,again,snap,rest},id)=>{
  await enter(ada(id,3,{concentration:"bless",concentrationSlot:1,slotsUsed:filled(1)}));
  const choose=async()=>{await oath("treachery-duplicate#0");await modal.getByLabel("Место видно и свободно").check();};
  await choose();await expect(button(modal,"Применить")).toBeDisabled();
  await snap("replace");await close();await close();const cancel=await snap("cancel");
  expect(cancel.concentration).toBe("bless");expect(used(cancel)).toBe(0);
  await choose();await modal.getByLabel(/Заменить концентрацию/).check();await apply();await again();
  const saved=await snap("illusion");expect(saved.concentration).toBe("feature:treachery-duplicate");expect(used(saved)).toBe(1);
  expect(saved.vitals.effects.filter(e=>e.concentration)).toHaveLength(1);
  await rest();const after=await snap("rested");expect(after.concentration).toBeNull();expect(used(after)).toBe(0);
});

oathTest(17,async({enter,tap,act,input,modal,snap,apply,again,rest},id)=>{
  for(const [result,n] of [["Провал",11],["Успех",5]]){
    await enter(ada(id,3));await tap(act("redemption-channel-divinity"));await input("Цель","Огр");await input("Урон от атаки",11);
    await tap(result);await expect(modal.locator('[data-fact="save"]')).toContainText("МДР · Сл 13");
    await modal.getByLabel("Удар пришёлся по мне").check();await expect(button(modal,"Применить")).toBeDisabled();
    expect(used(await snap("self-"+n))).toBe(0);await modal.getByLabel("Удар пришёлся по мне").uncheck();
    await expect(modal.locator(`[data-damage-type="radiant"][data-formula="${n}"]`)).toBeVisible();await snap("result-"+n);await apply();await again();
    const saved=await snap("spent-"+n);expect(used(saved)).toBe(1);expect(saved.turn.reaction).toBeTruthy();
    expect(saved.profiles.paladin.events[0].text).toContain(n+" излучением");
    await rest();expect(used(await snap("reset-"+n))).toBe(0);
  }
});

oathTest(18,async({strike,tap,modal,loc,again,snap,rest})=>{
  await strike(7);expect((await snap("before")).history[0].total).toBe(12);
  await tap(active(modal,"Направленный удар"));await expect(modal.locator(".total")).toHaveText("22");
  expect(used(await snap("boost"))).toBe(1);await tap(loc(".roll .miss"));await again();
  const after=await snap("miss");expect(used(after)).toBe(1);expect(after.history[0].total).toBe(22);
  expect(after.pendingAttack).toBeUndefined();await expect(loc(".roll")).toHaveCount(0);
  await rest();expect(used(await snap("rested"))).toBe(0);
});

test(19,async({enter,tap,act,input,modal,snap,loc,apply,again})=>{
  await enter(ada());await tap(act("fighting-style-protection"));
  await input("Цель","Союзник");await expect(button(modal,"Применить")).toBeDisabled();
  await modal.getByLabel("Вижу атакующего до броска").check();await expect(modal).toContainText("Помеха атакующему");
  await snap("ready");await apply();await tap(loc(".play-next"));await again();
  const other=await snap("reaction");expect(other.turn.reaction).toBeTruthy();expect(other.turn.outsideTurn).toBe(true);
  const row=loc('[data-act="base:opportunity-attack"] .game-row');
  await expect(row).toHaveAttribute("data-muted","true");
  await tap(loc(".play-next"));expect((await snap("own")).turn.reaction).toBeFalsy();
  await expect(row).not.toHaveAttribute("data-muted","true");
  const hero=ada();await enter({...hero,inventory:hero.inventory.filter(i=>i.baseId!=="shield")});
  await tap(act("fighting-style-protection"));await expect(modal).toContainText("наденьте щит");await snap("unarmed");
});

test(20,async({enter,tap,btn,modal,close,snap,again,hide,nav,loc})=>{
  await enter(ada());
  const compare=async()=>{
    await tap("Меню");await tap(btn(/Повысить уровень/));
    await expect(modal).toContainText("2 → 3");
    await tap("Далее");await expect(modal).toContainText("Аура преданности");
    await expect(modal).toContainText("30/30 → 35/35");
  };
  await compare();await snap("level-preview");await close();
  const old=await snap("cancel");expect(old.classes[0].level).toBe(6);expect(used(old)).toBe(0);
  await tap(btn(/^Ауры/));await expect(modal).toContainText("+3 к спасброскам");await expect(modal).not.toContainText("Аура преданности");await close();
  await compare();await tap("Повысить уровень");await hide();await again();
  const now=await snap("level7");expect(now.classes[0].level).toBe(7);expect(used(now)).toBe(0);
  await tap(btn(/^Ауры/));await expect(modal).toContainText("Аура преданности");await expect(modal).toContainText("10 фт");
  await snap("auras");await tap(modal.locator('.game-row-main:has([data-art="feature:aura-of-devotion#0"])'));
  await expect(modal).toContainText(/очарован/);await snap("rule");await close();await close();
  await nav("Лист");await expect(btn(/Телосложение/).first()).toContainText("+5");await snap("sheet");
});

test(21,async({enter,act,tap,modal,input,snap,hide,again})=>{
  for(const left of [30,9]){
    await enter(ada("devotion",6,{used:{"lay-on-hands":30-left}}));await tap(act("lay-on-hands"));
    await modal.getByLabel("Цель касания").selectOption("other");await input("Имя цели","Союзник, 19/35");
    await tap("Болезни и яды");await modal.getByLabel("Болезнь",{exact:true}).check();
    if(left===9) {
      await expect(modal.getByLabel("Яд",{exact:true})).toBeDisabled();expect(used(await snap("too-low"),"lay-on-hands")).toBe(21);continue;
    }
    await modal.getByLabel("Яд",{exact:true}).check();await expect(modal).toContainText("Останется 20 из 30");
    await snap("both");await tap("Устранить за 10");await hide();await again();
    const after=await snap("cured");expect(used(after,"lay-on-hands")).toBe(10);expect(after.hp.current).toBe(41);
    expect(after.turn.action).toBeTruthy();expect(after.profiles.paladin.events[0].text).toContain("Болезнь, Яд");
  }
});
test(22,async({enter,act,tap,modal,input,snap,again,close,hide})=>{
  await enter(ada());
  const choose=async()=>{
    await tap(act("lay-on-hands"));await modal.getByLabel("Цель касания").selectOption("other");
    await input("Имя цели","Союзник");await input("Сколько хитов восстановить",7);
    await expect(modal).toContainText("вручную");await expect(modal).toContainText("Останется 23");
  };
  await choose();await snap("manual");await close();expect(used(await snap("cancel"),"lay-on-hands")).toBe(0);
  await choose();await tap("Восстановить 7 хитов");await hide();await again();
  const after=await snap("paid");expect(used(after,"lay-on-hands")).toBe(7);expect(after.hp.current).toBe(41);
  expect(after.resourceHistory.filter(e=>e.changes.some(d=>d.id==="lay-on-hands"))).toHaveLength(1);
});
test(23,async({enter,act,tap,apply,page,btn,snap,again,modal,rest,hide,loc})=>{
  const key="act:holy-nimbus";
  await enter(ada("devotion",20));await tap(act("holy-nimbus"));await snap("activate");await apply();await again();
  await tap(summary(page,"ход врага"));await page.getByLabel("Расстояние до врага, фт").fill("31");
  await expect(btn(/В ярком свете/)).toBeDisabled();await page.getByLabel("Расстояние до врага, фт").fill("15");
  for(const n of [1,2]){
    await tap(btn(/В ярком свете/));const tick=await snap("turn"+n);
    expect(used(tick,key)).toBe(1);expect(used(tick)).toBe(0);
    expect(tick.profiles.paladin.events.filter(e=>e.text.includes("начало хода врага"))).toHaveLength(n);
  }
  await tap("Отдых");await tap(summary(modal,"Игровое время"));await tap(button(modal,"Учесть время без отдыха"));
  await modal.getByLabel("Прошло минут").fill("1");await tap(button(modal,"Учесть время без отдыха"));await hide();
  await again();expect(has(await snap("expired"),"holy-nimbus")).toBe(false);
  await expect(summary(page,"ход врага")).toHaveCount(0);await rest("short","short");
  expect(used(await snap("short-rest"),key)).toBe(1);await rest("long","long");await again();
  const refreshed=await snap("reset");expect(used(refreshed,key)).toBe(0);expect(used(refreshed)).toBe(0);
});

test(24,async({enter,tap,act,apply,again,snap,rest,modal,nav,loc,next})=>{
  await enter(ada("devotion",6,{used:{[channel]:1}}));await tap(act("divine-sense"));
  await expect(modal).toContainText("60 фт");await expect(modal).toContainText("Останется 3 из 4");
  await snap("before");await apply();await again();
  const now=await snap("sense");expect(used(now,"divine-sense")).toBe(1);expect(now.slotsUsed[0]).toBe(0);
  expect(has(now,"divine-sense")).toBe(true);await next();
  expect(has(await snap("next"),"divine-sense")).toBe(true);await tap(loc(".play-next"));
  expect(has(await snap("ended"),"divine-sense")).toBe(false);await tap(loc(".play-next"));
  await rest();const after=await snap("short");expect(used(after,"divine-sense")).toBe(1);expect(used(after)).toBe(0);
  await rest("long");await again("Умения");
  const rested=await snap("long");expect(used(rested,"divine-sense")).toBe(0);expect(rested.slotsUsed[0]).toBe(0);
});
test(25,async({enter,tap,act,modal,snap,rest,again,close,btn,page,apply})=>{
  const low=ada(null,1);low.base.cha=5;await enter(low);
  await expect(act("divine-sense")).toContainText("1 − 2 < 0 · доступно 0 применений");await snap("below-zero");
  const start=ada(null,1);start.base.cha=7;await enter(start);
  await expect(act("divine-sense")).toContainText("1 − 1 = 0");
  await tap(act("divine-sense"));await expect(modal).toContainText("1 − 1 = 0");await snap("zero");await close();
  await rest("long");await again();await expect(act("divine-sense")).toContainText("1 − 1 = 0");await snap("rest");
  await tap("Меню");await tap(btn(/Редактировать/));const field=page.getByLabel("База · Харизма");
  await field.fill("9");await field.blur();await snap("edit");await tap("Готово");await again();
  await expect(act("lay-on-hands").locator('.res-balance[data-resource="lay-on-hands"]')).toHaveText("5/5");
  await tap(act("divine-sense"));await expect(modal).toContainText("Останется 0 из 1");
  const changed=await snap("one");expect(changed.base.cha).toBe(9);expect(used(changed,"divine-sense")).toBe(0);
  await apply();expect(used(await snap("spent"),"divine-sense")).toBe(1);
});

await run(ids);
