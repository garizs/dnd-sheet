import assert from "node:assert/strict";
import { launch,results } from "./equipment-guide.mjs";
import { heroRun,ranger,mark,preferred } from "./equipment-cases.mjs";
const b=await launch();
const run=(id,title,hero,fn)=>heroRun(b,title,["ranger-"+String(id).padStart(2,"0")],hero,fn);
const oath={profiles:{ranger:{target:"Огр",wounded:true}}};
const pre="monster-slayer-slayers-prey",planar="horizon-walker-planar-warrior";
const row=(h,title)=>h.l("dialog .roll-rider .game-row-main").filter({hasText:title}).first();
const rider=(h,title)=>h.tap(row(h,title),title);
const pick=async(h,name)=>{
  await h.tap(h.l("button.game-row-main,button.ranger-target").filter({hasText:/Цель ·|Выбрать цель/}).first(),"Цель атаки");
  await h.active().getByLabel("Имя цели").fill(name);await h.tap(h.btn("Выбрать цель",h.active()),"Выбрать "+name);
};
const appoint=async(h,id,feet)=>{
  await h.act(id);
  await h.active().getByLabel("Цель",{exact:true}).fill(id===pre?"Огр":"Орк");
  await h.active().getByLabel("Вижу цель").check();
  const input=h.active().getByLabel("Расстояние");
  await input.fill("65");assert.ok(await h.btn("Подтвердить цель").isDisabled());
  await h.snap("too-far");await input.fill(String(feet));await h.tap("Подтвердить цель");
};
const count=(r,k)=>r.faces.filter(f=>f.d===k).length;
const defeated="Промах";
try{
  await run(2,"Промах, чтение добавки и другая цель",ranger("hunter",5,[],mark()),async h=>{
    await h.fight();const initial=await h.shot();
    assert.equal(initial.total,20);
    await h.hold(row(h,"Метка охотника"));await h.snap("mark-info");assert.match(await h.dialog(),/Метка охотника/);
    await h.close();assert.equal((await h.state()).log[0].total,20);
    await h.tap(defeated);assert.equal((await h.state()).turn.attacks,1);
    await pick(h,"Орк");await h.shot("longbow",14,"other");
    const r=await h.damage();assert.equal(count(r,6),0);assert.equal(count(r,8),1);
    await h.verify("other",s=>assert.equal(s.vitals.effects[0].targetName,"Огр"));
  });
  await run(4,"Переход со старой концентрации на классовую отметку",ranger("hunter",5,[preferred],mark()),async h=>{
    await h.fight();await pick(h,"Орк");await h.shot();
    await rider(h,"Предпочтительный противник");await h.snap("warning");
    assert.match(await h.dialog(),/Завершить.*Метка охотника/);
    await rider(h,"Предпочтительный противник");assert.equal((await h.state()).used[preferred],undefined);
    assert.equal((await h.state()).concentration,"hunters-mark");
    await rider(h,"Предпочтительный противник");await h.active().getByLabel(/Завершить/).check();
    const r=await h.damage();assert.equal(count(r,4),1);assert.equal(count(r,6),0);
    await h.shot("longbow",14,"next");assert.equal(count(await h.damage("next-dmg"),4),0);
    await h.verify("foe",s=>{assert.equal(s.used[preferred],1);assert.equal(s.concentration,"feature:"+preferred);
      assert.equal(s.slotsUsed[0],0);assert.ok(!s.turn.bonus);});
  });
  await run(7,"Критический удар по раненой цели и повтор в один ход",ranger("hunter",5,[],{...oath,...mark()}),async h=>{
    await h.growth();await h.fight();await h.shot("longbow",20);
    await rider(h,"Метка охотника");await rider(h,"Убийца колоссов");const first=await h.damage();
    assert.equal(count(first,8),4);assert.equal(count(first,6),2);
    await h.shot("longbow",13,"next");assert.match(await h.dialog(),/Уже в этот ход/);
    await rider(h,"Метка охотника");const next=await h.damage("second");assert.equal(count(next,8),1);assert.equal(count(next,6),1);
    await h.next();await pick(h,"Целый огр");await h.shot("longbow",9,"whole");assert.match(await h.dialog(),/неполные хиты/);
    await h.tap(defeated);await h.verify("hunter",s=>assert.equal(s.profiles.ranger.wounded,false));
    const high=ranger("hunter",11);high.choices.multiattack=["multiattack-volley"];
    await h.enter(high);await h.fight();await h.act("multiattack-volley");
    const targets=h.active().getByLabel("Имена целей");
    await targets.fill("Орк, Орк");await h.active().getByLabel(/Вижу точку/).check();await h.snap("duplicate");
    assert.match(await h.dialog(),/Каждая цель участвует только один раз/);
    await targets.fill("Орк, Огр, Волк");await h.tap("Выбрать цели · 3");
    for(const [i,target] of ["Орк","Огр","Волк"].entries()){
      assert.match(await h.body(),new RegExp("Цель · "+target));
      await h.shot("longbow",10,"volley-"+i);
      if(i===1)await h.damage("volley-hit");else await h.tap(defeated);
    }
    await h.verify("volley",s=>{assert.equal(s.turn.attacks,3);assert.equal(s.inventory.find(i=>i.baseId==="arrow").qty,9);});
  });
  await run(9,"Разные цели Ужасающих ударов",ranger("fey-wanderer",5,[],oath),async h=>{
    await h.growth();await h.fight();
    await h.shot();await rider(h,"Ужасающие удары");assert.equal(count(await h.damage(),4),1);
    await h.shot("longbow",15,"same");assert.match(await h.dialog(),/Уже применено/);
    await h.tap(defeated);await h.next();
    for(const [n,name] of ["Орк","Огр"].entries()){
      await pick(h,name);await h.shot("longbow",11,"new"+n);await rider(h,"Ужасающие удары");
      assert.equal(count(await h.damage("new-dmg"+n),4),1);
    }
    await h.verify("fey",s=>assert.deepEqual(s.profiles.ranger.fey,["Орк","Огр"]));
    const arcane=ranger("fey-wanderer");
    arcane.classes.push({classId:"wizard",level:1,subclassId:null,hpRolls:[]});
    arcane.spells.push({id:"fire-bolt",classId:"wizard",prepared:true});
    await h.enter(arcane);await h.fight();await h.tap(h.exact("Огненный снаряд"),"Дальняя атака заклинанием");
    await h.faces([20,11]);await h.tap("Наложить и бросить к20");await h.roll("spell");
    assert.doesNotMatch(await h.dialog(),/Ужасающие удары/);await h.tap(h.l("dialog .hit").last(),"Урон заклинания");
    await h.roll("spell-damage");assert.equal(count((await h.state()).log[0],4),0);
  });
  await run(10,"Рой, СИЛ 14 и оба исхода",ranger("swarmkeeper"),async h=>{
    await h.growth();await h.fight();
    for(const [n,status] of ["failed","passed"].entries()){
      if(n)await h.next();
      await h.shot("longbow",10,"try"+n);await rider(h,"Сдвинуть цель");
      await h.active().getByLabel(/СИЛ против 14/).selectOption(status);
      await h.snap("save"+n);await h.damage("outcome"+n);
      assert.match((await h.state()).profiles.ranger.moved,n?/0 фт/:/15 фт/);
      await h.shot("longbow",11,"blocked"+n);assert.match(await h.dialog(),/Рой уже действовал/);
      await h.tap(defeated);
    }
    await h.verify("swarm",s=>assert.match(s.profiles.ranger.moved,/0 фт/));
  });
  await run(11,"Расстояние, промах и урон Планарного воина",ranger("horizon-walker"),async h=>{
    await h.growth();await h.fight();await appoint(h,planar,25);
    await h.shot();await h.tap(defeated);assert.equal((await h.state()).profiles.ranger.planar,"Орк");
    await h.shot("longbow",12,"second");const r=await h.damage();
    assert.equal(count(r,8),2);assert.match(JSON.stringify(r),/силов|force/);
    await h.next();await appoint(h,planar,25);await h.turn();
    await h.verify("planar",s=>assert.ok(!s.profiles.ranger.planar));
    await h.enter(ranger("horizon-walker",11));await h.fight();
    await pick(h,"Пёс");await h.shot("longbow",10,"dog");await h.tap(defeated);
    await pick(h,"Волк");await h.shot("longbow",10,"wolf");await h.tap(defeated);
    assert.match(await h.body(),/третья цель/);await h.snap("third");
    await pick(h,"Орк");await h.shot("longbow",10,"orc");await h.tap(defeated);
    await h.verify("distant",s=>{assert.deepEqual(s.profiles.ranger.struck,["Пёс","Волк","Орк"]);assert.equal(s.turn.attacks,3);});
  });
  await run(12,"Первый ход и третья атака из засады",ranger("gloom-stalker"),async h=>{
    await h.growth();await h.fight();await h.faces([20,10]);
    await h.tap(h.match(/Инициатива/),"Инициатива");await h.roll("initiative");
    assert.equal((await h.state()).log[0].total,17);await h.tap("Готово");
    assert.equal(await h.l('[data-score="passive"]').filter({hasText:"Скорость, фт"}).locator("b").innerText(),"40");await h.snap("first-turn");
    for(let i=0;i<3;i++){
      await h.shot("longbow",13,"hit"+i);const d=await h.damage("damage"+i);
      assert.equal(count(d,8),i===2?2:1);
    }
    await h.next();assert.equal(await h.l('[data-score="passive"]').filter({hasText:"Скорость, фт"}).locator("b").innerText(),"30");assert.match(await h.body(),/2 из 2/);
    await h.verify("ambush",s=>assert.ok(!s.profiles.ranger.first));
    await h.enter(ranger("gloom-stalker"));await h.fight();await h.faces([20,8]);
    await h.tap(h.match(/Инициатива/),"Инициатива");await h.roll("new-fight");await h.tap("Готово");
    for(let i=0;i<3;i++){await h.shot("longbow",7,"miss-attempt-"+i);await h.tap(defeated);}
    await h.next();await h.shot("longbow",10,"after-miss");assert.equal(count(await h.damage("no-transfer"),8),1);
    await h.enter(ranger("gloom-stalker",11));await h.fight();await h.shot("longbow",9,"miss");await h.tap(defeated);
    await h.snap("offer");await h.tap(h.match(/Охотничья ярость/),"Охотничья ярость");
    for(let n=0;n<2;n++){await h.shot("longbow",9,"flurry-"+n);await h.tap(defeated);}
    await h.verify("flurry",s=>assert.equal(s.turn.attacks,3));
    assert.equal(await h.l(".game-row-main").filter({hasText:/Охотничья ярость/}).count(),0);
  });
  await run(13,"Метка вместе с Добычей убийцы",ranger("monster-slayer",5,[],mark()),async h=>{
    await h.growth();await h.fight();await appoint(h,pre,40);
    await h.shot();await rider(h,"Метка охотника");assert.equal(count(await h.damage(),6),2);
    await h.shot("longbow",12,"again");await rider(h,"Метка охотника");assert.equal(count(await h.damage("again-damage"),6),1);
    await h.turn();await h.faces([20,12]);await h.tap(h.match(/Провоцированная атака/),"Чужой ход");
    await h.tap(h.match(/Кинжал/,h.active()),"Кинжал");
    await h.roll("other-turn");await rider(h,"Метка охотника");assert.equal(count(await h.damage("other-damage"),6),2);
    await h.rest();await h.finish();
    await h.verify("slayer",s=>assert.ok(!s.profiles.ranger.prey));
  });
  await run(8,"Спутник следопыта, укус, приказ и Уклонение",ranger("beast-master"),async h=>{
    await h.growth();
    const command=async()=>{await h.tap(h.match(/Волк · Приказ/),"Приказ");await h.tap(h.btn("Атака",h.active()),"Атака волка");};
    await h.enter(ranger("beast-master",3));await h.fight();await command();
    await h.close();await h.snap("no-shot");assert.equal((await h.state()).turn.attacks,undefined);
    assert.ok((await h.state()).turn.action);
    await h.enter(ranger("beast-master"));await h.fight();await command();
    await h.snap("wolf");const bite=h.btn("Укус · к20 +7",h.active());
    assert.equal(await bite.locator("[data-fact=attack] b").innerText(),"+7");
    assert.equal(await bite.locator("[data-damage-type=piercing]").count(),1);
    await h.faces([20,12]);await h.tap(h.match(/Укус · к20/,h.active()),"Укус");
    await h.roll("bite");assert.equal((await h.state()).log[0].total,19);
    await h.damage("bite-dmg");
    await h.tap("Отметить реакцию зверя");await h.close();assert.ok(!(await h.state()).turn.reaction);
    await h.shot();await h.tap(defeated);
    assert.equal((await h.state()).turn.attacks,2);await h.next();await h.turn();
    await h.verify("beast",s=>assert.equal(s.companions["beast-master-rangers-companion"].action,"Уклонение"));
    await h.enter(ranger("beast-master",11));await h.fight();await h.tap(h.match(/Волк · Приказ/),"Приказ");
    await h.active().getByLabel(/Ускоренный приказ/).check();assert.ok(await h.btn("Атака",h.active()).isDisabled());await h.snap("bonus-command");
    await h.tap(h.btn("Помощь",h.active()),"Помощь");await h.close();
    assert.ok((await h.state()).turn.bonus);assert.ok(!(await h.state()).turn.action);
    await h.next();await command();
    for(let n=0;n<2;n++){
      await h.faces([20,8]);await h.tap(h.match(/Укус · к20/,h.active()),"Укус");await h.roll("bite-"+n);await h.tap(defeated);
    }
    await h.close();await h.verify("double-bite",s=>assert.equal(s.companions["beast-master-rangers-companion"].attacks,2));
  });
  const sense="monster-slayer-hunters-sense",nemesis="monster-slayer-magic-users-nemesis";
  await run(16,"Два независимых запаса Убийцы монстров",ranger("monster-slayer",11,[],{used:{[sense]:2}}),async h=>{
    await h.fight();
    for(const id of [sense,nemesis]){
      await h.act(id);await h.active().getByLabel("Цель",{exact:true}).fill("Маг");
      await h.active().getByLabel("Вижу цель").check();
      await h.active().getByLabel("Расстояние").fill("45");await h.snap(id);
      await h.tap("Подтвердить цель");
    }
    const check=(s,n,m)=>{assert.equal(s.used[sense]??0,n);assert.equal(s.used[nemesis]??0,m);};
    check(await h.state(),3,1);await h.rest();await h.finish("short");check(await h.state(),3,0);
    await h.rest(true);await h.finish("long");await h.verify("stocks",s=>check(s,0,0));
  });
  const tire="deft-explorer-tireless",veil="natures-veil";
  await run(17,"Неутомимый и Природная завеса",ranger("hunter",10,[preferred,"deft-explorer",veil]),async h=>{
    await h.fight();await h.act(tire);await h.close();assert.ok(!(await h.state()).used[tire]);
    await h.act(tire);await h.faces([8,5]);await h.tap("Применить");await h.roll("temp");await h.tap("Готово");
    await h.act(veil);await h.tap("Применить");assert.ok((await h.state()).conditions.includes("invisible"));
    await h.snap("invisible");await h.next();
    await h.verify("veil",s=>{assert.equal(s.hp.temp,8);assert.ok(!s.conditions.includes("invisible"));
      assert.equal(s.used[tire],1);assert.equal(s.used[veil],1);assert.ok(!s.used[preferred]);});
  });
  await run(18,"Убийца врагов · выбрать попадание или урон",ranger("hunter",20,[],{profiles:{ranger:{target:"Дракон",favored:true}}}),async h=>{
    await h.fight();await h.shot("longbow",2);
    await h.tap(h.match(/Убийца врагов.*К попаданию/),"К попаданию");await h.snap("boost");
    assert.match(await h.dialog(),/17/);
    await h.damage("plain");await h.shot("longbow",8,"spent");
    assert.doesNotMatch(await h.dialog(),/К попаданию ·/);await h.tap(defeated);await h.next();
    await h.shot("longbow",7,"boost-damage");await rider(h,"Убийца врагов");
    await h.faces([8,2]);const d=await h.damage("bonus");assert.equal(d.total,9);
    await h.turn();await h.tap(h.match(/Провоцированная атака/),"Чужой ход");
    await h.tap(h.match(/Кинжал/,h.active()),"Кинжал");await h.roll("outside");
    assert.doesNotMatch(await h.dialog(),/Убийца врагов/);await h.tap(defeated);
    await h.verify("slayer",s=>assert.ok(s.turn.outsideTurn));
  });
  await run(19,"Последняя стрела и свободная попытка",ranger(),async h=>{
    const hero=ranger();hero.inventory.find(i=>i.baseId==="arrow").qty=1;
    await h.enter(hero);await h.fight();await h.shot();await h.tap(defeated);
    const bow=h.l('[data-attack="longbow"] .game-row-main');
    await h.snap("empty");await h.hold(bow);await h.snap("blocked");await h.close();
    assert.equal((await h.state()).turn.attacks,1);
    await h.shot("dagger",9,"knife");await h.tap(defeated);
    await h.verify("arrows",s=>{assert.equal(s.turn.attacks,2);assert.ok(!s.inventory.find(i=>i.baseId==="arrow")?.qty);});
  });
}finally{await b.close();await results();}
