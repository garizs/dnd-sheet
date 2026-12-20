import assert from "node:assert/strict";
import { launch,results,item } from "./equipment-guide.mjs";
import { heroRun,tinker,rep,defense,enhance,shield,strength,worn } from "./equipment-cases.mjs";
const b=await launch();
const run=(id,title,hero,fn)=>heroRun(b,title,["artificer-"+String(id).padStart(2,"0")],hero,fn);
const steel="battle-smith-steel-defender",gun="artillerist-eldritch-cannon",brew="alchemist-experimental-elixir";
const art=s=>s.profiles.artificer;
const guns=s=>art(s).cannons;
const links=s=>art(s).infusions;
const order=async h=>{
  await h.tap(h.match(/Стальной защитник · Приказ/),"Приказ");await h.tap("Атака");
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
  await select(h,"Оружие или фокусировка",uid);await select(h,"Заклинание за действие","web");
  await h.tap(h.match(/Записать при завершении/),"Записать Паутину");
};
const power=async(h,title)=>h.tap(h.match(title,h.active()),String(title));
try{
  await run(1,"Меч Руны, удержание, попадание и промах",tinker(),async h=>{
    await h.fight();await h.snap("main");const sword=h.l('[data-attack="longsword"] .game-row-main');
    assert.match(await sword.innerText(),/1к8 \+ 5/);
    const r=await h.shot("longsword",9);assert.equal(r.total,17);
    await h.active().locator(".roll-info").first().tap();
    await h.snap("info");await h.close();assert.equal((await h.state()).log[0].total,17);
    await h.faces([8,4]);assert.equal((await h.damage()).total,9);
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
    await h.act(brew,1);assert.match(await h.dialog(),/Нет свободной ёмкости/);await h.snap("full");await h.close();
    await h.tab("Вещи");await h.snap("elixirs");
    await h.tap(h.match(/Устойчивость · КД/),"Эликсир устойчивости");await power(h,/Выпить · действие/);if(await h.l("dialog[open]").count())await h.close();
    await h.verify("alchemy",s=>assert.equal(art(s).elixirs.length,1));assert.match(await h.body(),/КД 20/);
  });
  await run(10,"Создание и активация Огнемёта",tinker("artillerist",5),async h=>{
    await h.growth();await h.fight();await h.act(gun);await h.active().getByLabel("Свободная поверхность").check();
    await h.tap("Создать · без ячейки");
    await h.snap("placed");assert.match(await h.dialog(),/КД 18.*25\/25/);assert.match(await h.dialog(),/Достигнут предел/);
    await h.active().getByLabel("До пушки").fill("61");assert.ok(await h.match(/Активировать/,h.active()).isDisabled());
    await h.active().getByLabel("До пушки").fill("55");await h.faces([8,3],[8,4]);
    await power(h,/Активировать/);await h.roll("fire");assert.match(await h.dialog(),/ЛОВ против 15/);
    await h.tap("Готово");await h.close();await h.rest();await h.finish();
    await h.verify("fire",s=>{assert.equal(s.used["eldritch-cannon"],1);assert.equal(guns(s).length,0);});
    await h.act(gun);assert.match(await h.dialog(),/за ячейку/);await h.snap("new-cost");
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
  });
  const suit=tinker("armorer",9);suit.profiles.artificer={model:"guardian",armor:"scale-mail",infusions:[{uid:"scale-mail",id:defense,part:"armor"}]};
  await run(12,"Сохранение инфузии при смене модели",suit,async h=>{
    await h.growth();await h.fight();assert.match(await h.body(),/Громовые перчатки/);await h.snap("guardian");
    await h.rest();await expand(h,"Модель особого доспеха");await select(h,"Модель","infiltrator");await h.finish("switched");
    await h.verify("armor",s=>assert.equal(links(s)[0].part,"armor"));
    assert.match(await h.body(),/Метатель молний/);assert.match(await h.body(),/35 фт/);
    await apply(h,enhance);assert.match(await h.dialog(),/1\/5/);await h.snap("parts");await h.close();
    const missing=structuredClone(suit);missing.inventory=missing.inventory.filter(i=>i.baseId!=="smiths-tools");
    await h.enter(missing);await h.rest();await expand(h,"Модель особого доспеха");
    assert.match(await h.dialog(),/нужны инструменты/);await h.snap("no-tools");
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
    assert.equal((await h.state()).used["arcane-jolt"],2);await h.tap("Готово");await h.close();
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
