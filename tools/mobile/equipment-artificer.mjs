import assert from "node:assert/strict";
import { phones, smallest, referencePhone } from "./viewports.mjs";
import { expect } from "@playwright/test";
import { launch,results,item,career } from "./equipment-guide.mjs";
import { heroRun,tinker,rep,defense,enhance,shield,strength,worn } from "./equipment-cases.mjs";
const b=await launch();
const run=(id,title,hero,fn)=>heroRun(b,title,["artificer-"+String(id).padStart(2,"0")],hero,fn);
const steel="battle-smith-steel-defender",gun="artillerist-eldritch-cannon",brew="alchemist-experimental-elixir";
const art=s=>s.profiles.artificer;
const guns=s=>art(s).cannons;
const links=s=>art(s).infusions;
const flashRow=h=>h.l('[data-variant="artificer-flash-of-genius#0"] .game-row-main').first();
const rowFor=(h,title)=>h.l(".game-row-main").filter({has:h.page.getByText(title,{exact:true})}).first();
async function badge(h,subclass) {
  const icon=h.l('[data-art="badge:'+subclass+'"] img').first();
  await expect(icon).toBeInViewport();
  assert.ok(await icon.evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
  if(subclass!=="battle-smith")
    await expect(rowFor(h,"Приказ · Стальной защитник")).toHaveCount(0);
}
async function flashCost(h){
  const row=flashRow(h);
  await expect(row).toContainText("+4 до исхода");
  await expect(row).toContainText("30 фт");
  await expect(row.locator('[data-price="reaction"]')).toHaveCount(1);
  const price=row.locator('.res-price[data-resource="flash-of-genius"]');
  await expect(price).toHaveCount(1);
  await expect(price).toHaveText("1");
  return price.getAttribute("data-owner");
}
async function opening(h,owner) {
  const sword=h.l('[data-attack="longsword"] .game-row-main');
  const order=rowFor(h,"Приказ · Стальной защитник");
  const shield=rowFor(h,"Щит");
  const flash=flashRow(h),mind=rowFor(h,"Усилитель разума");
  const text=(await h.body()).replace(/\s+/g," ");
  await badge(h,"battle-smith");
  for(const expected of [/Руна Изобретатель 7/,/Инициатива к20 \+2 Состояния Отдых/,/39\/52 КД 19/,
    /Спасбросок цели 15 Атака магией \+7/,/Действие.*Бонус.*Реакция.*Завершить ход/,/Атаки 2 из 2/])
    assert.match(text,expected);
  assert.match((await sword.innerText()).replace(/\s+/g," "),/Длинный меч 1к8 \+ 5 рубящий.*к20 \+8/);
  await expect(order.locator('[data-price="bonus"]')).toHaveCount(1);
  assert.match((await order.innerText()).replace(/\s+/g," "),/КД 15 41\/41 хитов Уклонение/);
  assert.equal(await flashCost(h),owner);
  assert.equal(owner,"Изобретатель");
  await expect(h.l('#combat-reactions h2 [data-resource="flash-of-genius"]').first()).toContainText("4/4");
  await expect(h.l('#battle-spells [data-mode="stock"][data-level="1"]').first()).toHaveAttribute("aria-label",/4\/4/);
  await expect(h.l('#battle-spells [data-mode="stock"][data-level="2"]').first()).toHaveAttribute("aria-label",/3\/3/);
  assert.match(await h.l("#combat-reactions h2").first().innerText(),/Руна/);
  assert.match((await h.l("#combat-reactions").innerText()).replace(/\s+/g," "),/Проблеск.*4\s*\/\s*4/);
  await expect(shield.locator('[data-price="reaction"]')).toHaveCount(1);
  await expect(shield.locator('[data-price="slot"] [data-level="1"]')).toHaveCount(1);
  await expect(mind.locator('[data-price="reaction"]')).toHaveCount(1);
  await expect(mind.locator('[data-price="quantity"]')).toHaveText("1 заряд");
  await expect(mind.locator(".res-balance")).toHaveText("4/4");
  await expect(mind).toContainText("Руна · Чешуйчатый доспех");
  await expect(mind).toContainText("При провале ТЕЛ на концентрацию");
  const rows={sword,order,flash,shield,mind};
  const defender=h.l('[data-variant="battle-smith-steel-defender#2"] .game-row-main');
  const chance=h.l("#combat-reactions .game-row-main").filter({hasText:/Провоцированная атака|Атака по возможности/});
  await expect(chance).toHaveCount(1);
  await expect(defender).toHaveCount(1);
  const image=async row=>row.locator(".game-art img").first().getAttribute("src");
  const swordImage=await image(sword),barrier=await image(shield);
  const frames=h.log.opening=[];
  for(const size of [referencePhone,...phones.filter(p=>p!==referencePhone)]){
    await h.page.setViewportSize(size);
    await h.snap(size===referencePhone?"main":"opening-"+size.width);
    const bounds={};
    const nav=(await h.l(".bottomnav").boundingBox()).y;
    for(const [name,row] of Object.entries(rows)){
      const box=await row.boundingBox();
      assert.ok(box&&box.x>=0&&box.x+box.width<=size.width,name);
      bounds[name]=[box.y,box.y+box.height];
    }
    frames.push({size,nav,bounds});
    let bottom=0;
    for(const [name,[start,end]] of Object.entries(bounds)){
      assert.ok(start>=bottom,name+" · порядок");
      if(size===referencePhone&&name!=="mind")assert.ok(end<=nav,name+" · целиком до прокрутки");
      bottom=end;
    }
    const opportunity=await chance.boundingBox(),deflect=await defender.boundingBox();
    assert.ok(opportunity.y>=bottom&&deflect.y>=opportunity.y+opportunity.height);
  }
  await h.page.setViewportSize(referencePhone);
  const before=await h.state();
  await h.tap(mind,"Усилитель без провала");
  await expect(h.active()).toContainText("Чешуйчатый доспех");
  assert.equal(await h.active().getByRole("button",{name:/Сохранить концентрацию/}).count(),0);
  await h.snap("sharpener-read");await h.close();
  const after=await h.state();
  assert.deepEqual(links(after),links(before));
  assert.deepEqual(after.turn,before.turn);
  await h.tap(h.l(".vital-ac"),"КД и источник инфузии");
  assert.match((await h.dialog()).replace(/\s+/g," "),/Класс доспеха 19 Чешуйчатый доспех 14 ЛОВ .*\+2 Щит \+2 Улучшенная защита · Щит \+1/);
  await h.snap("defense");await h.close();
  await h.tab("Вещи");
  assert.equal(await image(h.row("longsword")),swordImage);
  assert.notEqual(await image(h.row("shield")),barrier);
  for(const [uid,id] of [["shield",defense],["longsword",enhance],["scale-mail","infusion-mind-sharpener"]]){
    const image=h.row(uid).locator('[data-fact="uses"] [data-art="feature:'+id+'"] img');
    assert.ok(await image.evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
  }
  await h.snap("infusion-icons");await h.fight();
  return swordImage;
}
const order=async h=>{
  await h.tap(h.match(/Приказ · Стальной защитник/),"Приказ");await h.tap("Атака");
  const wait=h.l(".game-row-main").filter({hasText:"Приказ · Стальной защитник"}).first();
  await expect(wait).toContainText("Удар после хода героя");
  await expect(wait.locator('[data-price="bonus"]')).toHaveCount(0);
  assert.ok((await h.state()).turn.bonus);
  await h.snap("ordered");
  await h.turn();await h.tap(h.l(".game-row-main").filter({hasText:/Стальной защитник · Атака/}).first(),"Ход защитника");
  await h.faces([20,11]);await h.tap(h.match(/Силовой удар · к20/,h.active()),"Удар");await h.roll("guardian");
};
const long=async h=>h.rest(true);
const select=async(h,label,value)=>h.active().getByLabel(label).selectOption(value);
const expand=async(h,title)=>h.tap(h.active().locator("summary").filter({hasText:title}).first(),title);
const apply=async(h,id)=>{await long(h);await expand(h,"Инфузии");await select(h,"Известная инфузия",id);};
const send=async(h,to="Лев")=>{
  await expand(h,"Передать союзнику");await h.active().getByLabel("Новый носитель").fill(to);await h.tap("Подтвердить передачу");
};
const record=async(h,uid)=>{
  await long(h);await expand(h,"Хранящий заклинания предмет");
  assert.equal(await h.active().getByLabel("Заклинание за действие").locator('option[value="shield"]').count(),0);
  const options=await h.active().getByLabel("Заклинание за действие").locator('option').allTextContents();
  assert.ok(options.length>2&&options.slice(1).every(x=>/^[12] · /.test(x)));
  h.log.steps.push("Проверены все варианты записи · "+options.slice(1).join(", "));
  await select(h,"Оружие или фокусировка",uid);await select(h,"Заклинание за действие","web");
  await h.tap(h.match(/Записать при завершении/),"Записать Паутину");
};
const power=async(h,title)=>h.tap(h.match(title,h.active()),String(title));
try{
  await run(1,"Меч Руны, удержание, попадание и промах",tinker(),async h=>{
    await h.tab("Умения");await h.tap(h.exact("Инфузирование предмета"),"Инфузирование предмета");
    assert.match((await h.dialog()).replace(/\s+/g," "),/Изучено 6\/6 · На предметах 3\/3/);
    assert.equal(await h.active().locator("input[type=checkbox]").count(),0);await h.snap("known");await h.close();
    const owner=await flashCost(h);
    await h.fight();const swordImage=await opening(h,owner);
    const r=await h.shot("longsword",9);assert.equal(r.total,17);
    await h.hold(h.active().locator(".sheet-caption").first());
    await h.snap("info");await h.close();assert.equal((await h.state()).log[0].total,17);
    await h.faces([8,4]);await h.tap(h.l("dialog .hit").last(),"Попал · урон");await h.roll("damage");
    assert.equal((await h.state()).log[0].total,9);
    assert.equal(await h.active().locator('[data-art="item:longsword"] img').first().getAttribute("src"),swordImage);
    await h.tap("Готово");
    assert.equal((await h.state()).turn.attacks,1);await h.shot("longsword",4,"second");await h.tap("Промах");
    await h.verify("sword",s=>assert.equal(s.turn.attacks,2));
  });
  const arm=tinker();arm.inventory.push(item("crossbow-light",null,1,{uid:"magic",stats:{name:"Лунный арбалет",magical:true}}));
  await run(2,"Смена старейшей инфузии по подтверждению",arm,async h=>{
    const selectCrossbow=async()=>{
      await apply(h,rep);
      assert.ok(await h.match(/Лунный арбалет/,h.active()).isDisabled());
      await h.tap("Позже");await power(h,/Арбалет, лёгкий/);await h.snap("replacement");
      assert.match(await h.dialog(),/КД 19 → 18/);
    };
    await selectCrossbow();await h.close();assert.equal(links(await h.state())[0].id,defense);
    await selectCrossbow();await h.finish("changed");
    await h.verify("infusion",s=>{assert.equal(links(s).length,3);assert.equal(links(s)[2].id,rep);assert.ok(!links(s)[2].linked);});
    assert.match(await h.body(),/КД 18/);await h.rest();await expand(h,"Настройка");
    await power(h,/Арбалет, лёгкий/);await h.finish("linked");assert.ok(links(await h.state())[2].linked);
  });
  const two=tinker();two.inventory.push(item("longsword",null,1,{uid:"second"}));
  await run(3,"Смена носителя улучшенного меча",two,async h=>{
    await h.open("longsword");await send(h);await h.snap("given");await h.close();await h.equip("second");await h.fight();
    const sword=uid=>h.l('[data-attack="'+uid+'"] .game-row-main');
    await h.snap("basic");assert.match(await sword("second").innerText(),/\+3/);assert.ok(!await sword("longsword").count());
    await h.tab("Вещи");await h.equip("second");await h.open("longsword");await h.tap("Вернуть себе");
    await h.tap("Взять в руку");await h.close();await h.fight();
    await h.snap("returned");assert.match(await sword("longsword").innerText(),/\+8/);
    await h.tab("Вещи");await h.open("longsword");await h.tap("Изменить предмет");
    await h.active().locator("[name=title]").fill("Светоч");await h.tap("Сохранить");await h.close();await h.fight();
    const named=await sword("longsword").innerText();
    assert.match(named,/Светоч/);assert.match(named,/\+8/);assert.match(named,/1к8 \+ 5/);
    await h.snap("renamed");
    await h.verify("holder",s=>{assert.equal(links(s).length,3);assert.equal(s.inventory.filter(i=>i.baseId==="longsword").length,2);});
  });
  await run(8,"Выпуск сохранённой Паутины носителем",tinker("battle-smith",11),async h=>{
    await record(h,"quarterstaff");await h.finish("recorded");
    await h.tab("Вещи");await h.open("quarterstaff");await send(h);
    await h.snap("eight");await power(h,/Отметить выпуск союзником/);await h.snap("seven");
    assert.match(await h.dialog(),/Концентрация у союзника/);await h.close();
    await h.rest();await h.finish();
    await h.verify("staff",s=>{assert.equal(art(s).stored.left,7);assert.equal(s.concentration,null);assert.equal(s.slotsUsed[1],0);});
  });
  const al=tinker("alchemist",6);al.inventory.push(item("alchemists-supplies"),item("vial",null,2));
  await run(9,"Эликсиры алхимика и занятые ёмкости",al,async h=>{
    await h.growth();await long(h);await expand(h,"Экспериментальный эликсир");
    await select(h,"Количество","2");await h.faces([6,1],[6,3]);await h.finish("brewed");
    assert.deepEqual(art(await h.state()).elixirs.map(x=>x.kind),[1,3]);
    await h.fight();await badge(h,"alchemist");await h.snap("opening");
    const vial=h.l('#combat-attacks .game-row-main').filter({hasText:"Устойчивость"}).first();
    await expect(vial).toBeInViewport();await h.tap(vial,"Проверить выбор получателя");
    await h.active().getByLabel("Недееспособный союзник").fill("Лев");
    await expect(h.active().getByRole("button",{name:"Дать эликсир · действие"})).toBeEnabled();
    await h.snap("recipient");await h.close();assert.equal(art(await h.state()).elixirs.length,2);
    await h.act(brew,1);assert.match(await h.dialog(),/Нет свободной ёмкости/);await h.snap("full");await h.close();
    await h.tab("Вещи");await h.snap("elixirs");
    await h.tap(h.match(/Устойчивость · КД/),"Эликсир устойчивости");await power(h,/Выпить · действие/);if(await h.l("dialog[open]").count())await h.close();
    await h.verify("alchemy",s=>assert.equal(art(s).elixirs.length,1));assert.match(await h.body(),/КД 20/);
    await h.rest();await expand(h,"Игровое время");await h.tap("Учесть время без отдыха");
    await h.active().getByLabel("Прошло минут").fill("1440");await h.tap("Учесть время без отдыха");
    await long(h);await h.finish("next-rest");await h.verify("expired",s=>assert.equal(art(s).elixirs?.length??0,0));
    const master=tinker("alchemist",15);
    master.inventory.push(item("alchemists-supplies"),item("vial"));
    art(master).elixirs=[{uid:"vial",kind:3}];
    await h.enter(master);await h.fight();await h.tap(h.match(/Устойчивость · КД/),"Устойчивость · Алхимик 15");
    await power(h,/Выпить · действие/);
    await h.verify("pending-reagents",s=>assert.equal(art(s).reagents.bonus,4));
    await h.faces([6,3],[6,5]);await h.tap(h.match(/Восстанавливающие реагенты/),"Временные хиты");
    await h.roll("reagents");assert.equal((await h.state()).hp.temp,12);await h.tap("Готово");await h.next();
    await h.tap(h.exact("Лечение ран"),"Лечение ран");await h.active().getByLabel(/Через инструменты алхимика/).check();
    assert.match(await h.dialog(),/1к8 \+ 8/);await h.snap("focus");await h.close();
    await h.act("alchemist-chemical-mastery",1);await h.snap("mastery");
    assert.doesNotMatch(await h.dialog(),/алмазная пыль|подтверждаю компоненты/i);
  });
  await run(10,"Создание и активация Огнемёта",tinker("artillerist",5),async h=>{
    await h.growth();await h.fight();await badge(h,"artillerist");
    const turret=rowFor(h,"Мистическая пушка");
    await expect(turret).toBeInViewport();await expect(turret.locator('[data-price="action"]')).toHaveCount(1);
    await h.snap("opening");await h.act(gun);await h.active().getByLabel("Свободная поверхность").check();
    await h.tap("Создать · без ячейки");
    await h.snap("placed");assert.match(await h.dialog(),/КД 18\s*25\/25/);
    assert.equal(await h.active().locator('[data-effect=damage][data-damage-type=fire]').first().getAttribute("data-formula"),"2к8");assert.match(await h.dialog(),/Достигнут предел/);
    await h.active().getByLabel("До пушки").fill("61");assert.ok(await h.match(/Активировать/,h.active()).isDisabled());
    await h.active().getByLabel("До пушки").fill("55");await h.faces([8,3],[8,4]);
    await power(h,/Активировать/);await h.roll("fire");assert.match(await h.dialog(),/ЛОВ против 15/);
    await h.tap("Готово");await h.close();
    await expect(turret.locator('[data-price="bonus"]')).toHaveCount(1);
    await h.snap("activation");await h.rest();await h.finish();
    await h.verify("fire",s=>{assert.equal(s.used["eldritch-cannon"],1);assert.equal(guns(s).length,0);});
    await h.act(gun);assert.match(await h.dialog(),/за ячейку/);await h.snap("new-cost");
    const ace=tinker("artillerist",15);
    ace.spells[0].id="fire-bolt";art(ace).firearm="quarterstaff";
    await h.enter(ace);await h.fight();
    await h.tap(h.exact("Огненный снаряд"),"Огненный снаряд");
    await h.active().getByLabel(/Через магическое огнестрельное/).check();await h.snap("focus");
    assert.match(await h.dialog(),/3к10 \+ 1к8/);
    await h.faces([20,10]);await h.tap("Наложить и бросить к20");await h.roll("spell-attack");
    await h.faces([10,3],[10,4],[10,5],[8,7]);await h.tap(h.l("dialog .hit").last(),"Урон");
    await h.roll("spell-damage");assert.equal((await h.state()).log[0].total,19);await h.tap("Готово");
    await h.next();await h.act(gun);await h.active().getByLabel("Свободная поверхность").check();
    await h.tap("Создать · без ячейки");await h.close();await h.next();await h.act(gun);
    await select(h,"Вид пушки","protect");await h.active().getByLabel("Свободная поверхность").check();
    await h.tap("Создать · за ячейку");await h.snap("two");
    assert.equal(guns(await h.state()).length,2);await h.faces([8,5]);
    await power(h,/Активировать · бонусное/);await h.roll("temp");assert.equal((await h.state()).hp.temp,9);await h.tap("Готово");
    await h.active().locator("select").first().selectOption("0");await h.wait();await h.snap("second");
    await h.faces([8,3],[8,4],[8,5]);await power(h,/Активировать вторую/);await h.roll("another");
    assert.equal((await h.state()).log[0].total,12);await h.tap("Готово");
    assert.ok(await h.match(/Активировать/,h.active()).isDisabled());
    await h.close();await h.next();await h.act(gun);await power(h,/Подорвать/);await h.roll("explosion");await h.tap("Готово");
    await h.verify("one-cannon",s=>{assert.equal(guns(s).length,1);assert.equal(guns(s)[0].mode,"protect");});

    // Same level, three independent sources. Changing the selected price is free.
    await h.enter(tinker("artillerist",5,{
      base:{str:9,dex:13,con:13,int:17,wis:11,cha:14},
      classes:[...career("artificer",5,"artillerist"),...career("warlock",3,"fiend"),...career("sorcerer",3,"draconic")],
      used:{"eldritch-cannon":1,"sorcery-points":3},
      resourceEffects:{createdSlots:[0,1,0,0,0,0,0,0,0]},
    }));
    await h.page.setViewportSize(smallest);
    await h.fight();await h.act(gun);
    const dialog=h.active();
    await dialog.getByLabel("Свободная поверхность").check();
    const pay=h.match(/Создать · за ячейку/,dialog);
    const picked=dialog.locator(".slot-options [aria-pressed=true]");
    await expect(pay).toBeDisabled();
    await expect(picked).toHaveCount(0);
    const balances=async()=>{
      const s=await h.state();
      return {ordinary:s.slotsUsed,pact:s.pactUsed,created:s.resourceEffects?.createdSlots?.[1]??0,action:s.turn?.action};
    };
    const before=await balances();
    assert.equal(before.created,1);
    await h.snap("payment-initial");
    for (const [source,text] of [["ordinary","Обычная II"],["pact","Договор II"],["created","Создана II"]]){
      const selected='[data-level="2"][data-source="'+source+'"]';
      const option=dialog.locator(".slot-choice").filter({has:h.page.locator(selected)});
      await h.tap(option,text);
      await expect(picked).toHaveCount(1);
      await expect(picked.locator(selected+"[data-mode=preview]")).toContainText(text);
      await expect(pay.locator(selected+"[data-mode=cost]")).toContainText(text);
      await expect(pay).toBeEnabled();
      assert.deepEqual(await balances(),before);
      await h.snap("payment-"+source);
    }
    await h.tap(pay,"Создать пушку за созданную ячейку II");
    const after=await balances();
    assert.deepEqual(after,{...before,created:0,action:"Мистическая пушка"});
    assert.equal(guns(await h.state()).length,1);
    h.log.slotPayment={before,after};
    await h.snap("payment-result");
  });
  await run(11,"Отдельный ход стального защитника и реакция",tinker(),async h=>{
    await h.growth();await h.fight();await order(h);assert.equal((await h.state()).log[0].total,18);
    await h.faces([8,3]);assert.equal((await h.damage()).total,6);
    await h.close();await h.act(steel,2);await h.active().getByLabel(/Цель атаки/).check();
    await h.active().getByLabel("От защитника до атакующего").fill("5");
    await h.active().getByLabel(/Защитник видит/).check();
    assert.ok(await h.btn("Потратить реакцию защитника").isDisabled());await h.snap("self");
    await h.active().getByLabel(/Цель атаки/).uncheck();await h.tap("Потратить реакцию защитника");await h.snap("deflect");
    const s=await h.state();assert.ok(s.companions[steel].reaction);assert.ok(!s.turn.reaction);
    await h.close();await h.start();await h.turn();
    await h.verify("defend",s=>assert.equal(s.companions[steel].action,"Уклонение"));
    await h.enter(tinker("battle-smith",15));await h.fight();await h.act(steel,2);
    assert.match(await h.dialog(),/КД 17/);
    await h.active().getByLabel("От защитника до атакующего").fill("5");
    await h.active().getByLabel(/Защитник видит/).check();await h.faces([4,3]);
    await h.tap("Потратить реакцию защитника");const improved=await h.roll("improved");
    assert.equal((await h.state()).log[0].total,7);
    await h.tap(h.btn("Готово",improved),"Завершить бросок защитника");await h.close();
    await h.tap(h.match(/Приказ · Стальной защитник/),"Открыть защитника");
    await h.active().getByLabel("Текущие хиты спутника").fill("0");
    assert.equal(await h.btn("Атака",h.active()).count(),0);
    const restore=h.match(/Вернуть · действие/,h.active());assert.ok(await restore.isDisabled());await h.snap("dead");
    await h.active().getByLabel(/Защитник в пределах 5 фт/).check();await h.tap(restore,"Вернуть");
    await h.snap("minute");assert.equal((await h.state()).slotsUsed[0],1);
    await h.tap("Прошло 60 сек.");await h.close();
    await h.verify("revived",s=>assert.equal(s.companions[steel].hp,81));
    await h.enter(tinker("battle-smith",7,{turn:{bonus:"Помощь"}}));await h.fight();
    const used=rowFor(h,"Приказ · Стальной защитник");
    await expect(used).toContainText("бонусное уже потрачено");
    await h.tap(used,"Открыть защитника при занятом бонусе");
    await expect(h.btn("Атака",h.active())).toBeDisabled();
    assert.equal((await h.state()).turn.bonus,"Помощь");await h.snap("bonus-used");
  });
  const suit=tinker("armorer",9);suit.profiles.artificer={model:"guardian",armor:"scale-mail",infusions:[{uid:"scale-mail",id:defense,part:"armor"}]};
  await run(12,"Сохранение инфузии при смене модели",suit,async h=>{
    await h.growth();await h.fight();await badge(h,"armorer");assert.match(await h.body(),/освободите руку/);await h.snap("hands");
    await h.tab("Вещи");await h.equip("longsword");await h.fight();
    assert.match(await h.body(),/Громовые перчатки/);await h.snap("guardian");
    await expect(rowFor(h,"Защитное поле")).toBeInViewport();
    await expect(rowFor(h,"Громовые перчатки")).toBeInViewport();
    await h.tap(h.exact("Защитное поле"),"Защитное поле");await h.tap("Получить хиты · бонусное действие");assert.equal((await h.state()).hp.temp,9);
    await h.rest();await expand(h,"Модель особого доспеха");await select(h,"Модель","infiltrator");await h.finish("switched");
    await h.verify("armor",s=>{assert.equal(links(s)[0].part,"armor");assert.equal(s.used["defensive-field"],1);assert.equal(s.hp.temp,0);});
    assert.match(await h.body(),/Метатель молний/);assert.equal(await h.l('[data-score="passive"]').filter({hasText:"Скорость, фт"}).locator("b").innerText(),"35");
    assert.equal(await h.l(".game-row-main").filter({hasText:"Защитное поле"}).count(),0);
    await apply(h,enhance);assert.match(await h.dialog(),/1\/5/);await h.snap("parts");await h.close();
    const missing=structuredClone(suit);missing.inventory=missing.inventory.filter(i=>i.baseId!=="smiths-tools");
    await h.enter(missing);await h.rest();await expand(h,"Модель особого доспеха");
    assert.match(await h.dialog(),/нужны инструменты/);await h.snap("no-tools");
    const high=tinker("armorer",15);high.inventory[0].equipped=false;
    high.profiles.artificer={model:"guardian",armor:"scale-mail"};
    await h.enter(high);await h.fight();await h.turn();await h.tap(h.exact("Притяжение Стража"),"Притяжение");
    await h.active().getByLabel("Расстояние до цели").fill("30");await h.active().getByLabel(/Вижу существо/).check();
    await select(h,/СИЛ против/,"failed");await h.snap("pull");await h.tap("Потратить реакцию");
    await h.snap("pulled");await h.faces([20,12]);await h.tap(h.match(/После притяжения · Громовые/),"Громовые перчатки");
    await h.roll("pull-hit");await h.damage("pull-damage");
    assert.equal(await h.l(".game-row-main").filter({hasText:"После притяжения"}).count(),0);
    assert.equal((await h.state()).used["armorer-guardian-pull"],1);
    high.profiles.artificer.model="infiltrator";await h.enter(high);await h.fight();
    await h.shot("armorer-lightning-launcher",11,"launcher");const first=await h.damage("launch-damage");
    assert.equal(first.faces.filter(f=>f.d===6).length,2);
    await h.l("body").getByLabel("Атакую подсвеченную цель").check();await h.snap("glow");
    await h.faces([20,12]);const shot=await h.shot("armorer-lightning-launcher",10,"second-shot");
    assert.equal(shot.faces.filter(f=>f.d===20).length,2);
    const again=await h.damage("glow-damage");assert.equal(again.faces.filter(f=>f.d===6).length,2);
  });
  await run(14,"Встряска · кузнец и защитник, один запас",tinker("battle-smith",9),async h=>{
    await h.fight();await h.shot("longsword",11,"first");
    await power(h,/Магическая встряска · урон/);
    assert.equal((await h.damage()).faces.filter(f=>f.d===6).length,2);
    assert.equal((await h.state()).used["arcane-jolt"],1);
    await h.shot("longsword",12,"second");assert.match(await h.dialog(),/Уже в этот ход/);
    await h.damage("base");assert.equal((await h.state()).used["arcane-jolt"],1);
    await order(h);await power(h,/Магическая встряска · лечение/);await h.tap(h.l("dialog .hit").last(),"Попал");
    await h.roll("jolt");await power(h,/Лечение · 2к6/);await h.roll("heal");
    assert.equal((await h.state()).used["arcane-jolt"],2);await h.tap("Готово");await h.wait();await h.close();
    if(await h.l("dialog[open]").count()){assert.match(await h.dialog(),/Стальной защитник/);await h.wait();await h.close();}
    await h.rest();await h.finish("short");assert.equal((await h.state()).used["arcane-jolt"],2);
    await long(h);await h.finish("long");await h.verify("shared",s=>assert.ok(!s.used["arcane-jolt"]));
  });
  const armor=tinker();armor.profiles.artificer.infusions=[{id:strength,uid:"scale-mail",linked:true,charges:6}];
  await run(15,"Доспех магической силы берёт ИНТ носителя",armor,async h=>{
    await h.open("scale-mail");await send(h);await h.active().getByLabel("Лев настроен").check();
    await h.active().getByLabel("Модификатор ИНТ").fill("1");await h.active().getByLabel("Проверка или спасбросок").fill("12");
    await power(h,/Применить \+1/);await h.snap("score");assert.match(await h.dialog(),/= 13/);
    await power(h,/Устоять/);await h.snap("reaction");assert.equal(links(await h.state())[0].charges,4);
    await h.tap("Отметить рассвет");await h.faces([6,5]);await h.tap("Бросить 1к6");await h.roll("dawn");await h.tap("Готово");
    await h.verify("owner",s=>{assert.equal(links(s)[0].charges,6);assert.ok(!s.turn?.reaction);});
  });
  const push=tinker();push.profiles.artificer.infusions=[{id:shield,uid:"shield",linked:true,charges:4}];
  await run(16,"Отталкивающий щит, два типа попадания",push,async h=>{
    await h.open("shield");await select(h,"Попадание по носителю","ranged");await h.snap("arrow");
    assert.match(await h.dialog(),/после рукопашного попадания/);assert.equal(links(await h.state())[0].charges,4);
    await select(h,"Попадание по носителю","melee");await power(h,/Оттолкнуть/);await h.snap("pushed");
    await h.verify("shield",s=>{assert.equal(links(s)[0].charges,3);assert.ok(s.turn.reaction);});
    assert.match(await h.body(),/КД 19/);
  });
  const stored=tinker("battle-smith",11);art(stored).stored={uid:"quarterstaff",spell:"web",max:8,left:3};
  await run(18,"Замена записи после отмены",stored,async h=>{
    await record(h,"longsword");await h.snap("confirm");await h.close();
    assert.equal(art(await h.state()).stored.left,3);await record(h,"longsword");await h.finish();
    await h.verify("replacement",s=>{assert.equal(art(s).stored.uid,"longsword");assert.equal(art(s).stored.left,8);});
    await h.tab("Вещи");await h.open("quarterstaff");assert.doesNotMatch(await h.dialog(),/Выпустить заклинание/);
    await h.snap("blank-staff");
  });
}finally{await b.close();await results();}
