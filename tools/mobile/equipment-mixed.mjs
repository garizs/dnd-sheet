import assert from "node:assert/strict";
import { smallest } from "./viewports.mjs";
import {launch,results,item,career} from "./equipment-guide.mjs";
import {heroRun,tinker,ranger,mark,preferred,eye,attuned,enhance,defense} from "./equipment-cases.mjs";
const b=await launch();
const run=(id,title,hero,fn)=>heroRun(b,title,[id],hero,fn);
const slots=(...spent)=>[...spent,...Array(9-spent.length).fill(0)];
const art=s=>s.profiles.artificer;
const res=s=>art(s).infusions.find(i=>i.id==="infusion-mind-sharpener");
const wait=async h=>{await h.page.waitForTimeout(330);};
const hit=async(h,n,d)=>{
  if(!await h.l("#vital-amount").count()) await h.tap(h.l(".vital-hp"),"Хиты");
  await h.l("#vital-amount").fill(String(n));if(d)await h.faces([20,d]);
  await h.tap(h.exact("Урон",h.l(".vital-entry")),"Получить "+n);
};
const closeRoll=async h=>{await h.tap("Готово");await wait(h);};
const cast=(h,title)=>h.tap(h.exact(title),title);
const spell=async(h,name)=>{
  await h.tap(h.match(/Наложить «/,h.active()),"Наложить "+name);await wait(h);
  if(await h.btn("Готово").isVisible())await h.tap("Готово");
};
const speak="Разговор с животными",awe="ranger-primal-awareness";
try{
  const iva=ranger();
  iva.hp.current=38;iva.inventory=iva.inventory.filter(i=>i.uid!=="dagger");
  iva.inventory.find(i=>i.uid==="arrow").qty=20;iva.spells[3].id="pass-without-trace";
  iva.choices["favored-enemy-1-type"]=["Драконы"];iva.choices["natural-explorer-1-terrain-type"]=["Лес"];
  await run("ranger-01","Цена и цель Метки охотника",iva,async h=>{
    await h.fight();
    const draft=async()=>{
      await cast(h,"Метка охотника");
      await h.active().getByPlaceholder("Имя или метка").fill("Огр");await h.snap("target");
    };
    await draft();await h.close();assert.equal((await h.state()).slotsUsed[0],0);
    await draft();const castButton=h.match(/Наложить «/,h.active());
    await castButton.dblclick({delay:35});await wait(h);
    await h.snap("marked");await h.verify("mark",s=>{assert.equal(s.slotsUsed[0],1);assert.ok(s.turn.bonus);
      assert.ok(!s.turn.attacks);assert.equal(s.concentration,eye);assert.equal(s.vitals.effects.find(e=>e.id===eye).targetName,"Огр");});
    assert.match(await h.body(),/Стрела × 20/);assert.match(await h.body(),/Бесследное передвижение/);
    const heal=await h.l("#battle-spells .game-row").filter({hasText:"Лечение ран"}).first().boundingBox();
    assert.ok(heal&&heal.y+heal.height<=(await h.l(".bottomnav").boundingBox()).y);
    await h.page.setViewportSize(smallest);await h.snap("target-narrow");
    assert.ok((await h.l(".ranger-target").boundingBox()).height>=44);
  });
  await run("ranger-03","Перенос отметки без повторной оплаты",ranger("hunter",5,[],{...mark(),slotsUsed:slots(4)}),async h=>{
    await h.fight();const open=async()=>h.tap(h.match(/Цель · Огр/),"Открыть метку");
    await open();await h.tap(h.match(/Подтвердить 0 хитов/),"Подтвердить 0 хитов");
    assert.match(await h.dialog(),/со следующего своего хода/);await h.snap("blocked");await h.close();await h.next();
    const time=()=>h.state().then(s=>s.vitals.effects.find(x=>x.id===eye)?.remaining);
    const before=await time();await open();await h.active().getByLabel("Новая цель метки").fill("Орк");
    await h.tap(h.match(/Перенести ·/),"Перенести");await h.snap("moved");assert.equal(await time(),before);
    const s=await h.state();assert.equal(s.slotsUsed[0],4);assert.ok(s.turn.bonus);
    assert.equal(s.vitals.effects.find(x=>x.id===eye).targetName,"Орк");
    await hit(h,12,2);await h.roll("failed");await closeRoll(h);
    await h.verify("lost",s=>assert.ok(!s.concentration));
  });
  await run("ranger-05","Известные заклинания и переход с 4 на 5",ranger("hunter",4),async h=>{
    const plan=async()=>{
      await h.startLevel();await h.tap("Далее");await wait(h);
      if((await h.dialog()).includes("Умения и навыки"))await h.tap("Далее");
      assert.match(await h.dialog(),/Известно 3\/4/);assert.ok(!await h.btn("III").count());
      await h.chooseSpell("Бесследное передвижение");await h.snap("known");
      await h.tap(h.exact("Град шипов",h.active()),"Попытаться выбрать второе");
      assert.match(await h.dialog(),/Достигнут лимит известных/);assert.ok(await h.btn("Выбрать").isDisabled());
      await h.snap("limit");await h.close();await h.tap("К итогам");
    };
    await plan();await h.close();await wait(h);assert.equal((await h.state()).classes[0].level,4);
    await plan();await h.snap("fifth");await h.tap("Повысить уровень");
    await h.verify("level",s=>{assert.equal(s.classes[0].level,5);assert.equal(s.spells.length,4);
      assert.ok(s.spells.find(v=>v.id==="pass-without-trace"));});assert.match(await h.body(),/2 из 2/);
  });
  const multi=ranger("hunter",5,[preferred],{...mark("Огр",3),slotsUsed:slots(0,0,1),used:{[preferred]:2}});
  multi.classes.push(...career("wizard",3,"evocation"));
  await run("ranger-06","Отдых следопыта 5 и волшебника 3",multi,async h=>{
    await h.rest();await h.close();assert.equal((await h.state()).vitals.effects[0].remaining,28800);
    await h.rest();await h.finish("short");const s=await h.state();
    assert.equal(s.vitals.effects[0].remaining,25200);assert.equal(s.slotsUsed[2],1);assert.equal(s.used[preferred],2);
    await h.rest(true);await h.finish("long");await h.verify("multi",s=>{assert.ok(!s.used[preferred]);assert.equal(s.slotsUsed[2],0);});
    await h.enter({...multi,...mark()});await h.rest();await h.finish("first-level");assert.ok(!(await h.state()).concentration);
  });
  await run("ranger-14","Изначальная осведомлённость и два способа оплаты",ranger("hunter",5,[awe]),async h=>{
    await h.enter(ranger("hunter",2,[awe]));await h.fight();assert.doesNotMatch(await h.body(),/Разговор с животными/);
    await h.snap("second");
    await h.enter(ranger("hunter",3,[awe]));await h.fight();
    assert.doesNotMatch(await h.body(),/Животные чувства/);
    await cast(h,speak);await h.snap("third");await h.close();
    assert.equal((await h.state()).classes[0].level,3);
    assert.equal((await h.state()).slotsUsed[0],0);
    await h.enter();await h.tab("Магия");assert.match(await h.body(),/Известно 4\/4/);
    await h.fight();assert.doesNotMatch(await h.body(),/Первозданная осведомлённость/);
    await cast(h,speak);await h.snap("free");await spell(h,speak);
    const s=await h.state();assert.equal(s.used[awe+":speak-with-animals"],1);
    assert.ok(!s.used[awe+":beast-sense"]);assert.equal(s.slotsUsed[0],0);
    await h.next();await h.tap(h.l("#battle-spells .game-row-main").filter({hasText:speak}).first(),speak);
    await h.tap(h.exact("Следопыт · МДР",h.active()),"Источник следопыта");
    await h.snap("slot");await spell(h,speak);await h.verify("two",s=>assert.equal(s.slotsUsed[0],1));
  });
  await run("ranger-15","Проверка Выживания в лесу и за его пределами",iva,async h=>{
    for(const [key,terrain,favored] of [["forest",true,true],["mountain",false,true],["replaced",true,false]]){
      if(!favored){
        const alternate=ranger("hunter",5,[preferred]);alternate.choices["natural-explorer-1-terrain-type"]=["Лес"];
        await h.enter(alternate);
      }
      await h.tab("Лист");await h.tap(h.exact("Выживание"),"Выживание");
      assert.match(await h.dialog(),/Лес/);if(favored)assert.match(await h.dialog(),/Драконы/);
      if(terrain)await h.active().getByLabel("В избранной местности").check();
      if(favored)await h.active().getByLabel("Выслеживаю").check();
      else assert.ok(!await h.active().getByLabel("Выслеживаю").count());
      await h.snap(key);await h.faces([20,11],[20,4]);
      await h.tap(h.match(/Бросить к20/),"Бросить к20");await h.roll(key+"-roll");
      const r=(await h.state()).log[0];assert.equal(r.total,terrain?20:17);assert.equal(r.faces.length,favored?2:1);
      await closeRoll(h);
    }
  });
  const web=tinker("battle-smith",7,{concentration:"web",concentrationSlot:2});
  await run("artificer-04","Усилитель разума при провале и на рассвете",web,async h=>{
    await h.fight();await hit(h,12,3);await h.roll("failed");
    assert.equal((await h.state()).log[0].total,8);
    const save=h.match(/Сохранить · Усилитель разума/);
    assert.match(await save.innerText(),/Руна · Чешуйчатый доспех/);
    assert.equal(await save.locator(".res-balance").innerText(),"4/4");
    assert.equal(await save.locator('[data-price="reaction"]').count(),1);
    assert.equal(await save.locator('[data-price="quantity"]').innerText(),"1 заряд");
    h.log.steps.push("Двойное нажатие · Сохранить концентрацию");
    await h.match(/Сохранить · Усилитель разума/).dblclick({delay:36});
    await h.snap("saved");assert.equal((await h.state()).concentration,"web");
    assert.ok(!await h.match(/Сохранить · Усилитель разума/).count());await closeRoll(h);
    const s=await h.state();assert.equal(res(s).charges,3);assert.ok(s.turn.reaction);
    await h.rest();await h.finish("short");assert.equal(res(await h.state()).charges,3);
    await h.tab("Вещи");await h.open("scale-mail");await h.tap("Отметить рассвет");
    await h.faces([4,2]);await h.tap("Бросить 1к4");await h.roll("dawn");await closeRoll(h);
    await h.verify("restored",s=>assert.equal(res(s).charges,4));
    await h.enter({...web,turn:{reaction:"Щит"}});await h.fight();await hit(h,12,3);await h.roll("no-reaction");
    assert.ok(!await h.match(/Сохранить · Усилитель разума/).count());
    assert.equal(res(await h.state()).charges,4);await closeRoll(h);
    await h.enter(web);await h.fight();await hit(h,12,5);await h.roll("success");
    assert.equal((await h.state()).log[0].total,10);
    assert.equal(await save.count(),0);await closeRoll(h);assert.equal(res(await h.state()).charges,4);
    await h.tab("Вещи");await h.open("scale-mail");
    await h.tap(h.active().locator("summary").filter({hasText:"Передать союзнику"}),"Передать доспех");
    await h.active().getByLabel("Новый носитель").fill("Лев");
    await h.tap("Подтвердить передачу");await h.close();await h.fight();
    const mind=h.l("#combat-reactions .game-row-main").filter({hasText:"Усилитель разума"});
    assert.match(await mind.innerText(),/Лев · Чешуйчатый доспех/);await h.snap("ally");
    await hit(h,12,3);await h.roll("foreign-armor");
    assert.equal((await h.state()).log[0].total,8);assert.equal(await save.count(),0);
    assert.equal(res(await h.state()).charges,4);await closeRoll(h);
    await h.tap(mind,"Эффект носителя");
    const manual=h.active().getByRole("button",{name:"Сохранить концентрацию · реакция и 1 заряд"});
    assert.ok(await manual.isDisabled());
    await h.active().getByLabel(/Лев носит предмет/).check();
    await h.tap(manual,"Отметить провал носителя и потратить его реакцию");
    assert.ok(await manual.isDisabled());await h.snap("ally-spent");
    const ally=await h.state();assert.ok(res(ally).allyReaction);assert.equal(res(ally).charges,3);
    assert.ok(!ally.turn?.reaction);await h.close();
    await h.verify("ally",s=>{assert.equal(res(s).charges,3);assert.ok(!s.turn?.reaction);});
    assert.match(await mind.innerText(),/Реакция носителя уже занята/);
    await h.enter(web);await h.equip("scale-mail");await h.fight();assert.equal(await mind.count(),0);
    await hit(h,12,3);await h.roll("unworn");assert.equal(await save.count(),0);await closeRoll(h);
    assert.equal(res(await h.state()).charges,4);
    const empty=structuredClone(web);res(empty).charges=0;
    await h.enter(empty);await h.fight();assert.match(await mind.innerText(),/Нет зарядов до рассвета/);
    await h.snap("empty");await hit(h,12,3);await h.roll("spent");assert.equal(await save.count(),0);
    assert.equal(res(await h.state()).charges,0);
  });
  await run("artificer-05","Воровские инструменты и Проблеск гениальности",tinker(),async h=>{
    await h.tab("Лист");await h.tap("Проверка инструментами");await h.snap("bonus");assert.match(await h.dialog(),/Компетентность/);
    await h.faces([20,6]);await h.tap("Бросить к20 +8");await h.roll("check");assert.equal((await h.state()).log[0].total,14);
    await h.tap(h.match(/Проблеск гениальности \+4/),"Проблеск");await h.snap("flash");
    assert.equal((await h.state()).log[0].total,18);await closeRoll(h);
    assert.equal((await h.state()).used["flash-of-genius"],1);await h.fight();await h.snap("reaction");
    await h.tap(h.exact("Щит"),"Проверить Щит");
    await h.active().getByLabel(/Фокусировка изобретателя/).check();
    await h.snap("shield-blocked");
    assert.ok(await h.active().getByRole("button",{name:/Наложить/}).isDisabled());
    assert.match(await h.dialog(),/реакци.+потрачен|реакци.+занят/i);
    assert.equal((await h.state()).slotsUsed[0],0);await h.close();
    await h.rest(true);await h.finish("long");await h.verify("genius",s=>assert.ok(!s.used["flash-of-genius"]));
  });
  await run("artificer-06","Повышение до 8 уровня, одна замена инфузии",tinker(),async h=>{
    const level=async()=>{
      await h.startLevel();assert.match(await h.dialog(),/7 → 8/);
      await h.tap("Далее");await h.tap("МДР");await h.tap("МДР +1");await h.tap("Далее");
      await h.active().getByRole("checkbox",{name:"Улучшенное оружие"}).uncheck();
      await h.active().getByRole("checkbox",{name:"Возвращающееся оружие"}).check();
      assert.ok(await h.active().getByRole("checkbox",{name:"Усилитель разума"}).isDisabled());
      await h.snap("single");await h.tap("Далее");await wait(h);
      if(await h.btn("К итогам").isVisible()) await h.tap("К итогам");
      await h.snap("summary");
    };
    await level();await h.close();await h.fight();assert.equal(art(await h.state()).infusions.length,3);
    assert.match(await h.l('[data-attack="longsword"]').innerText(),/\+8/);await h.snap("cancel");
    await level();await h.tap("Повысить уровень");await wait(h);
    await h.verify("eighth",s=>{assert.equal(art(s).infusions.length,2);assert.equal(s.classes[0].level,8);});
    assert.match(await h.l('[data-attack="longsword"]').innerText(),/\+3/);
    await h.rest(true);assert.match(await h.dialog(),/7\/8/);await h.snap("free-slot");
    await h.tap(h.match(/Подготовка/,h.active()),"Подготовка");
    await h.tap(h.exact("Защита от яда",h.active()),"Защита от яда");
    await h.tap("Подготовить");assert.match(await h.dialog(),/Подготовлено 8\/8/);
    await h.finish("eight");await h.verify("filled",s=>assert.ok(s.spells.some(sp=>sp.id==="protection-from-poison"&&sp.prepared)));
  });
  const ten=tinker("battle-smith",9);
  ten.inventory.push(...["ring-of-jumping","ring-of-mind-shielding","ring-of-evasion"].map(id=>item(null,id,1,attuned)),
    item(null,"cloak-of-protection",1,{equipped:true}));
  await run("artificer-13","Четвёртое место настройки при повышении",ten,async h=>{
    const plan=async()=>{
      await h.rest(true);await h.tap(h.active().locator("summary").filter({hasText:"Инфузии"}),"Инфузии");
      await h.active().getByLabel("Известная инфузия").selectOption("infusion-repeating-shot");
    };
    assert.match(await h.body(),/3\/3/);await h.snap("three");
    await h.rest();await h.tap(h.active().locator("summary").filter({hasText:"Настройка"}),"Настройка при полном запасе");
    const unavailable=h.active().locator('.bond-choice').filter({hasText:"Плащ защиты"});
    assert.ok(await unavailable.locator("button.game-row-main").isDisabled());
    assert.match(await unavailable.locator("[data-fact=reason]").innerText(),/Занято 3\/3/);
    await h.snap("no-room");await h.close();await plan();
    assert.ok(await h.btn("Настроиться сейчас").isDisabled());await h.snap("later");await h.close();
    await h.startLevel();await h.tap("Далее");await wait(h);
    for(const key of ["Возвращающееся оружие","Доспех сопротивления"])
      await h.active().getByRole("checkbox",{name:key}).check();
    await h.tap("Далее");await wait(h);
    await h.chooseSpell("Брызги кислоты");
    if(await h.btn("К итогам").isVisible())await h.tap("К итогам");
    await h.snap("tenth");await h.tap("Повысить уровень");await wait(h);await h.page.reload();await h.tab("Вещи");
    assert.match(await h.body(),/3\/4/);await h.snap("fourth");
    await plan();await h.tap("Настроиться сейчас");await h.tap(h.match(/Арбалет, лёгкий/,h.active()),"Выбрать арбалет");
    await h.finish("long");await h.reload();
    assert.match(await h.body(),/4\/4/);await h.snap("bound");await h.bond("cloak-of-protection");
    assert.match(await h.dialog(),/Занято 4\/4/);await h.snap("fifth-closed");
    assert.ok(art(await h.state()).infusions.find(i=>i.id==="infusion-repeating-shot").linked);
  });
  const magic=tinker("battle-smith",3);
  magic.classes.push(...career("wizard",1));
  magic.spells.push({id:"mage-armor",classId:"wizard",prepared:true});
  await run("artificer-07","Общая II за Лечение ран при уровнях 3 и 1",magic,async h=>{
    await h.tab("Магия");await h.snap("first-only");assert.doesNotMatch(await h.body(),/Паутина/);
    await h.rest(true);await h.tap(h.match(/Подготовка/,h.active()),"Подготовка");
    for(const [n,label] of ["Изобретатель","Волшебник"].entries()){
      await h.tap(h.match(new RegExp(label+" "),h.active()),label);
      assert.doesNotMatch(await h.dialog(),/Паутина|\bII уровень/);await h.snap("book-"+n);
    }
    await h.close();
    await h.fight();const prepare=async()=>{
      await cast(h,"Лечение ран");
      const second=h.active().locator('button:has(.slot-price[data-source="ordinary"][data-level="2"])');
      assert.match(await second.innerText(),/II\s*·?\s*2\/2/);
      await h.tap(second,"Усилить");
      await h.active().getByLabel(/Подтверждаю компоненты/).check();await h.snap("second-slot");
    };
    await prepare();await h.close();assert.equal((await h.state()).slotsUsed[1],0);
    await prepare();await h.faces([8,3],[8,4]);await h.tap(h.match(/Наложить и бросить/),"Наложить");
    await h.roll("cure");const s=await h.state();assert.equal(s.log[0].total,11);assert.equal(s.slotsUsed[1],1);
    await h.verify("shared",s=>assert.equal(s.slotsUsed[1],1));
  });
  const soul=tinker("battle-smith",20);
  soul.hp.current=10;art(soul).infusions=[{id:defense,uid:"shield"},{id:enhance,uid:"longsword"}];
  soul.inventory.push(...["ring-of-protection","cloak-of-protection","ring-of-free-action","ring-of-jumping","ring-of-mind-shielding","ring-of-evasion"].map(id=>item(null,id,1,attuned)));
  await run("artificer-17","Душа изобретения при потере последнего хита",soul,async h=>{
    await h.snap("six");assert.match(await h.body(),/6\/6/);await h.fight();await hit(h,12);
    await h.snap("zero");await h.tap(h.exact("Душа изобретения · 1 хит"),"Душа изобретения");
    await h.tap(h.match(/Улучшенная защита/),"Завершить защиту");await h.snap("rescued");
    await h.verify("survive",s=>{assert.equal(s.hp.current,1);assert.equal(art(s).infusions.length,1);assert.ok(s.turn.reaction);
      assert.equal(s.inventory.filter(i=>i.attuned).length,6);});
    await h.enter({...soul,turn:{reaction:"Щит"}});await h.fight();await hit(h,12);await h.snap("spent");
    assert.doesNotMatch(await h.body(),/Душа изобретения · 1 хит/);
    await h.enter(soul);await h.fight();await hit(h,220);await h.snap("instant");
    assert.doesNotMatch(await h.body(),/Душа изобретения · 1 хит/);assert.equal(art(await h.state()).infusions.length,2);
  });
}finally{await b.close();await results();}
