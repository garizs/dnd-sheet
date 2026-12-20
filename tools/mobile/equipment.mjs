import assert from "node:assert/strict";
import { assertBG3 } from "../../docs/mobile/reference/assert-bg3.mjs";
import { leo } from "./profiles.mjs";
import { launch, collect, results, career, item, keyboard, usable, reserved } from "./equipment-guide.mjs";
import { phone, phones, smallest } from "./viewports.mjs";

const browser = await launch();
const run = (...args)=>collect(browser,...args);
const equipped = {equipped:true};
const linked = {...equipped,attuned:true};
const fighter = { ...leo, name:"Дан", classes:career("fighter",5,"champion"), asi:{}, base:{...leo.base,dex:15}, used:{} };
const simple = { ...leo, inventory:[] };
const dagger = '[data-attack="psy"] .game-row-main';
const rest = async h=>{
  await h.tap("Короткий отдых");
  await h.tap("Завершить короткий отдых");
  await h.tap("Готово");
};

try {
  await run("Поиск, смена группы и та же атака",["gear-01","REF-12"],leo,async ({page,tab,row,l,equip,open,close,state,snap,tap})=>{
    for (const [uid,key] of [["psy","blade"],["cloak","Cloak_Of_Protection_Faded"],["quarterstaff","Quarterstaff_Faded"],["dart","Dart"]]) {
      await assertBG3(row(uid).locator(".game-row-main > .game-art"),key);
    }
    const end=await row("dagger").boundingBox(), nav=await l(".bottomnav").boundingBox();
    assert.ok(end.y+end.height<nav.y);
    await snap("bag","Семь строк и меню до прокрутки, четыре изображения проверены пиксельно");
    await tap(l(".gear-summary button").nth(1));
    await snap("attune");
    await close();
    const search=page.getByLabel("Найти в вещах");
    await search.fill("кинжал");
    assert.equal(await l(".item-line").count(),2);
    await snap("matching");
    await open("psy"); await snap("item"); await close();
    await equip("psy");
    assert.equal(await search.inputValue(),"кинжал");
    assert.deepEqual((await state()).inventory.find(i=>i.uid==="dagger"),leo.inventory.at(-1));
    await snap("off");
    await tab("Бой");
    assert.equal(await l(dagger).count(),0);
    await snap("no-attack");
    await tab("Вещи"); await equip("psy"); await tab("Бой");
    await l(dagger).waitFor();
    await snap("attack");
    await tab("Вещи"); await equip("cloak"); await tab("Бой");
    assert.match(await l(".vital-ac").innerText(),/16/);
    await tab("Вещи"); await equip("cloak"); await tab("Бой");
    assert.match(await l(".vital-ac").innerText(),/17/);
    await snap("cloak-back");
  });

  await run("Отмена черновика, два способа добавить и расчёт у монаха",["gear-17","gear-02"],simple,async h=>{
    const {page,l,snap,close,tap,state,tab,hold,faces}=h;
    await page.setViewportSize(phone(390));
    const physical=["piercing","1к4"];
    const psychic=["psychic","3к6"];
    const calculated=[["piercing","1к6 + 3"],psychic];
    const proof=h.log.mechanics=[];
    const expectParts=async (stage,scope,mode,expected)=>{
      const parts=await scope.locator(`[data-mechanic=effects][data-mode="${mode}"] [data-effect=damage]`).evaluateAll(nodes=>
        nodes.map(el=>({type:el.dataset.damageType,formula:el.dataset.formula,total:el.dataset.total,
          die:el.querySelector('[data-art^="die:"]')?.dataset.art,typeSign:el.querySelector('[data-art^="damage:"]')?.dataset.art,
          visible:el.getBoundingClientRect().height>0})));
      assert.deepEqual(parts.map(p=>[p.type,p.formula]),expected,stage);
      assert.ok(parts.every(p=>p.visible&&p.die&&p.typeSign==="damage:"+p.type),stage);
      proof.push({stage,mode,parts});
    };
    await tap("+ Добавить");
    const query=page.getByLabel("Поиск в каталоге");
    await query.fill("кинжал");
    const edit=l(".catalog-item.preset-name .game-row-main").first();
    await expectParts("Каталог",edit,"row",[physical]);
    await tap(edit);
    await l("[name=title]").fill("Отмена");
    await tap("Отмена");
    assert.equal((await state()).inventory.length,0);
    assert.equal(await query.inputValue(),"кинжал");
    await snap("cancel");
    await tap(edit);
    await l("[name=title]").fill("Психический кинжал");
    await page.getByLabel("Надето или в руках",{exact:true}).check();
    await tap("+ Дополнительный урон");
    await l("[name=extra-0]").fill("3d6"); await l("[name=type-0]").selectOption("psychic");
    await tap("Без бонуса");
    assert.match(await l(".item-preview").innerText(),/7–27/);
    await expectParts("Редактор",h.active(),"card",calculated);
    await snap("preview");
    await tap("Добавить");
    const [blade]=(await state()).inventory;
    assert.equal(blade.stats.magical,true);
    assert.equal(blade.stats.extraDamage[0].type,"psychic");
    assert.equal(blade.stats.dice,undefined);
    assert.equal(blade.baseId,"dagger");
    assert.equal((await state()).inventory.length,1);
    await expectParts("Вещи",h.row(blade.uid),"row",[physical,psychic]);
    await snap("added");
    await h.open(blade.uid);
    await expectParts("Карточка из вещей",h.active(),"card",calculated);
    assert.equal(await h.active().locator(".item-range strong").innerText(),"7–27");
    await snap("from-bag");
    await close();
    await tap("+ Добавить"); await query.fill("dagger"); await tap("Сразу добавить «Кинжал»");
    await snap("ordinary"); await close();
    const inventory=(await state()).inventory;
    assert.equal(inventory.length,2); assert.ok(!inventory[1].stats);
    await tab("Бой");
    const attack=l(`[data-attack="${blade.uid}"] .game-row-main`);
    await expectParts("Бой",attack,"row",calculated);
    await hold(attack);
    await expectParts("Карточка из боя",h.active(),"card",calculated);
    assert.deepEqual(proof.filter(s=>s.mode==="card").map(s=>s.parts),Array(3).fill(proof[1].parts),
      "Редактор, карточка вещи и карточка атаки показывают одни группы, знаки и кубы");
    assert.match(await l(".item-card").innerText(),/7–27/);
    await snap("held");
    assert.equal((await state()).turn?.attacks??0,0);
    await tap("Вернуться в бой");
    await faces([20,11],[6,4],[6,4],[6,4],[6,4]);
    await tap(attack);
    await page.waitForTimeout(820);
    await snap("hit");
    assert.equal((await state()).log[0].total,17);
    await tap(page.getByRole("button",{name:/Урон/}).last());
    await page.waitForTimeout(860);
    await snap("damage");
    assert.equal((await state()).log[0].total,19);
    await expectParts("Итог",h.active(),"result",calculated);
    assert.deepEqual(proof.at(-1).parts.map(p=>Number(p.total)),[7,12]);
  });

  await run("Установить, снять и прекратить связь через короткий отдых",["gear-03","gear-21"],{
    ...leo,inventory:leo.inventory.map(i=>({...i,attuned:false})),
  },async h=>{
    const {bond,tap,snap,equip,close,tab,l,open,state,reload}=h;
    const ac=async (stage,n,save,links)=>{
      const summary=l(".gear-summary button").filter({hasText:"Настройка"});
      assert.match(await summary.innerText(),new RegExp(links+"/3"));
      await snap(stage+"-links","Настройка "+links+"/3");
      await tab("Бой");assert.match(await l(".vital-ac").innerText(),new RegExp(String(n)));
      await snap(stage+"-ac","КД "+n);await tab("Лист");
      const dex=l("button.main-check").filter({hasText:/^Ловкость\+/});
      assert.equal(await dex.count(),1);
      assert.match(await dex.innerText(),new RegExp("Ловкость\\s*\\+"+save+"\\s*Владение"));
      await dex.scrollIntoViewIfNeeded();await snap(stage+"-dex","Спасбросок ЛОВ +"+save);await tab("Вещи");
    };
    await ac("01-worn",16,6,0);await bond("cloak");await tap("Короткий отдых");await close();
    assert.equal((await state()).inventory[1].attuned,false);
    await ac("02-interrupted",16,6,0);
    await bond("cloak"); await rest(h);
    await ac("03-attuned",17,7,1);
    await open("cloak"); await tap("Показать расчёт");
    assert.match(await h.active().innerText(),/\+7/);
    await snap("save7"); await close(); await close();
    await equip("cloak");await ac("04-removed",16,6,1);await snap("still-linked");
    await bond("cloak"); await tap("Короткий отдых"); await close();
    assert.equal((await state()).inventory[1].attuned,true);
    await ac("05-cancelled",16,6,1);await snap("cancelled");
    await bond("cloak"); await rest(h);
    await reload(); await snap("not-linked");
    assert.equal((await state()).inventory[1].attuned,false);
    await ac("06-ended",16,6,0);await equip("cloak");await ac("07-again",16,6,0);
  });

  const links = [
    ...["cloak-of-protection","ring-of-protection","amulet-of-health"].map(k=>item(null,k,1,linked)),
    item(null,"gauntlets-of-ogre-power"),item(null,"ring-of-protection",1,{uid:"second"}),
  ];
  await run("Настройка четвёртой вещи, дубликат и уровни изобретателя",["gear-04"],{...leo,inventory:links},async h=>{
    const {bond,close,snap,active,enter,reload,state}=h;
    await bond("gauntlets-of-ogre-power");
    assert.match(await active().innerText(),/3\/3/);
    await snap("full"); await close();
    await enter({...leo,classes:career("artificer",10),inventory:links});
    await bond("second"); assert.match(await active().innerText(),/Вторая копия/); await snap("duplicate"); await close();
    await bond("gauntlets-of-ogre-power"); await snap("free-slot"); await rest(h);
    await reload(); await snap("four");
    assert.equal((await state()).inventory.filter(i=>i.attuned).length,4);
  });

  await run("Чешуйчатый доспех, две руки и щит",["gear-05"],{
    ...fighter,inventory:[item("scale-mail"),item("quarterstaff",null,1,equipped),item("shield")],
  },async ({equip,open,close,tab,l,page,snap,active})=>{
    await equip("scale-mail"); await open("scale-mail"); assert.match(await active().innerText(),/Помеха/);
    await snap("armor"); await close();
    await tab("Бой");assert.match(await l(".vital-ac").innerText(),/16/);await snap("unshielded");await tab("Вещи");
    await open("quarterstaff"); const grip=page.getByLabel(/Держать двумя руками/);
    assert.equal(await grip.getAttribute("data-field"),"checkbox");
    await grip.check(); assert.match(await active().innerText(),/1к8/); await snap("both"); await close();
    await equip("shield"); await tab("Бой"); assert.match(await l(".vital-ac").innerText(),/18/); await snap("shield");
    await tab("Вещи"); await open("quarterstaff");
    assert.equal(await grip.isDisabled(),true);
    assert.equal(await grip.isChecked(),false);
    assert.match(await grip.evaluate(el=>document.getElementById(el.getAttribute("aria-describedby"))?.textContent),/занята щитом/);
    assert.match(await l(".item-dice-list").innerText(),/1к6/); await snap("one");
  });

  await run("Ошибки кубов и типа, явный ноль магического бонуса",["gear-06"],{
    ...fighter,inventory:[item("longsword","weapon-1",1,equipped)],
  },async ({tap,open,l,close,snap,state,reload})=>{
    await open("weapon-1"); await tap("Изменить предмет"); await tap("+ Дополнительный урон");
    await l("[name=extra-0]").fill("21к6"); await tap("Сохранить"); await snap("bad-dice");
    assert.match(await l(".item-editor [role=alert]").innerText(),/20 кубов/);
    await l("[name=extra-0]").fill("3к6"); await tap("Сохранить"); await snap("missing-type");
    assert.match(await l(".item-editor [role=alert]").innerText(),/выберите тип урона/i);
    await l("[name=type-0]").selectOption("psychic"); await tap("Без бонуса"); await tap("Сохранить");
    await tap("Изменить предмет"); await l("[name=title]").fill("Другая"); await tap("Отмена"); await close();
    await reload();
    const inv=(await state()).inventory;
    assert.equal(inv.length,1); assert.equal(inv[0].stats.attackBonus,0);
    assert.equal(inv[0].stats.damageBonus,0); assert.equal(inv[0].stats.extraDamage[0].type,"psychic");
    await open("weapon-1"); await snap("saved");
  });

  await run("Дротики, перегруз и отмена удаления",["gear-08"],leo,async ({open,snap,tap,close,state,l})=>{
    await tap(l(".gear-summary button").first());
    assert.match(await l(".gear-component").filter({hasText:"Дротик"}).innerText(),/2 фнт/);await snap("eight");await close();
    await open("dart"); for(let i=0;i<4;i++) await tap("Меньше");
    assert.equal((await state()).inventory[3].qty,4);
    await close(); await tap(l(".gear-summary button").first()); await snap("four");
    assert.match(await l(".gear-component").filter({hasText:"Дротик"}).innerText(),/1 фнт/);
    await close(); await open("dart"); for(let i=0;i<3;i++) await tap("Меньше");
    await tap("Удалить"); await snap("confirm"); await tap("Отмена"); await close();
    assert.equal((await state()).inventory[3].qty,1);
    await tap(l(".gear-summary button").first()); await snap("one");
    assert.match(await l(".gear-component").filter({hasText:"Дротик"}).innerText(),/0,25 фнт/);
    await close(); await open("quarterstaff"); await tap("Изменить предмет");
    await l("[name=weight]").fill("230"); await tap("Сохранить"); await close();
    await l(".gear-warning").waitFor(); await snap("over");
  });

  await run("Выбор стартовых вещей и однократная выдача",["gear-09"],{
    ...simple,backgroundId:"acolyte",money:{...leo.money,gp:0},
  },async ({tap,page,snap,state,reload,l,open})=>{
    await tap("Стартовое снаряжение");
    await page.getByLabel("Набор путешественника").check();
    await snap("start"); await tap("Взять"); await reload();
    const c=await state();
    assert.equal(c.money.gp,15); assert.ok(c.startingGear);
    assert.ok(["shortsword","explorers-pack","dart","clothes-common","pouch"].every(id=>c.inventory.some(i=>i.baseId===id)));
    assert.equal(c.inventory.find(i=>i.baseId==="dart").qty,10);
    await snap("taken");
    await tap("+ Добавить"); await page.getByLabel("Поиск в каталоге").fill("набор путешественника");
    await tap("Сразу добавить «Набор путешественника»");
    await tap(l(".sheet-close").last()); await open(c.inventory.find(i=>i.baseId==="explorers-pack").uid);
    await tap("Распаковать один");
    const x=await state(); assert.equal(x.money.gp,15);
    assert.equal(x.inventory.filter(i=>i.baseId==="explorers-pack").length,1);
    assert.equal(x.inventory.find(i=>i.baseId==="torch").qty,10);
    await snap("unpacked");
  });

  await run("Опыт и раздельные монеты личного героя",["gear-10"],leo,async ({tap,page,l,state,snap,reload})=>{
    await tap("Опыт и деньги");
    await page.getByTestId("hero-money-gp").fill("42");
    await page.getByLabel("Опыт",{exact:true}).fill("8500");
    await page.getByTestId("hero-money-ep").fill("7000000000");
    await snap("money");
    await reload();
    const c=await state();
    assert.equal(c.xp,8500);
    assert.deepEqual(c.money,{...leo.money,gp:42,ep:1_000_000_000});
    assert.match(await l(".gear-summary").innerText(),/42/);
    await snap("after");
  });

  await run("Один набор из двух и масса содержимого",["gear-20"],{
    ...leo, inventory:[item("explorers-pack",null,2)],
  },async ({open,tap,snap,state,l})=>{
    const weight=l(".gear-summary b").first();
    assert.equal(await weight.innerText(),"118");
    await snap("two"); await open("explorers-pack"); await snap("pack");
    await tap("Распаковать один");
    const c=await state(); assert.equal(c.inventory.length,9);
    assert.equal(c.inventory[0].qty,1); assert.equal(new Set(c.inventory.map(i=>i.uid)).size,9);
    assert.equal(await weight.innerText(),"118");
    await tap(l(".gear-summary button").first()); await snap("weight");
  });

  await run("Сила от группы предметов и сохранение героя",["gear-16"],{
    ...fighter, base:{...fighter.base,str:15}, inventory:[item(null,null,3,{uid:"amulet",custom:{name:"Амулет мастера",weight:1},stats:{abilityBonuses:{str:2}}})],
  },async ({equip,snap,l,reload,state})=>{
    const weight=l(".gear-summary small").first();
    assert.match(await weight.innerText(),/240/); await snap("base");
    await equip("amulet"); assert.match(await weight.innerText(),/270/); await snap("wear");
    await equip("amulet"); await reload();
    assert.match(await weight.innerText(),/240/); assert.equal((await state()).base.str,15);
    await snap("reload");
  });

  await run("Длинное название, пять пар урона, клавиатура и панели браузера",["gear-22","UI-05"],{
    ...leo,inventory:[item("dagger",null,1,{stats:{name:"Именной кинжал из обители Красного Лотоса с очень длинным названием", extraDamage:
      ["fire","force","thunder","acid","psychic"].map(type=>({type,dice:"1d6"}))}})],
  },async ({page,open,tap,snap,l,reload,state,log})=>{
    await page.setViewportSize(smallest);
    await open("dagger"); await snap("long-name");
    assert.ok((await l("dialog[open] .sheet-title").last().innerText()).includes("с очень длинным названием"));
    await tap("Изменить предмет");
    const field=l("[name=extra-2]");
    await field.fill("21к6"); await tap("Сохранить");
    await field.page().waitForSelector("[name=extra-2][aria-invalid=true]:focus");
    assert.equal(await l(".item-editor button").filter({hasText:"+ Дополнительный урон"}).count(),0);
    assert.equal(await field.evaluate(el=>el===document.activeElement),true);
    await snap("input-error");
    await keyboard(page,true);
    await snap("keyboard");
    // Let the sheet respond to the viewport change without forced scrolling
    // or refocusing from Playwright.
    const layout=await field.evaluate(input=>{
      const rect=el=>{const {left,top,right,bottom,width,height}=el.getBoundingClientRect();return {left,top,right,bottom,width,height};};
      const root=input.closest("dialog");
      return {focus:document.activeElement===input,keyboardViewport:{width:visualViewport.width,height:visualViewport.height,top:visualViewport.offsetTop},
        label:rect(input.closest("label")),
        frame:rect(root.querySelector(".sheet")),field:rect(input),error:rect(input.closest(".item-damage").querySelector(".bad-box")),
        buttons:[...root.querySelectorAll(".item-save button")].map(rect)};
    });
    log.keyboard={...layout,reserved};
    assert.ok(layout.focus);
    assert.equal(layout.buttons.length,2);
    assert.ok(layout.error.top>=layout.field.bottom);
    assert.ok(layout.error.bottom<=Math.min(...layout.buttons.map(b=>b.top)));
    for(const box of [layout.label,layout.field,layout.error,...layout.buttons]){
      assert.ok(box.left>=layout.frame.left&&box.right<=layout.frame.right);
      assert.ok(box.top>=layout.frame.top&&box.bottom<=layout.frame.bottom);
    }
    assert.deepEqual(layout.keyboardViewport,{width:smallest.width,height:usable.bottom-usable.top,top:usable.top});
    assert.ok(layout.frame.top>=usable.top&&layout.frame.bottom<=usable.bottom);
    assert.ok(layout.buttons.every(b=>b.height>=44&&b.width>=44));
    await field.fill("20к6"); await tap("Удалить дополнительный урон 2"); await tap("Сохранить");
    await keyboard(page,false); await reload(); await open("dagger"); await snap("saved");
    const parts=(await state()).inventory[0].stats.extraDamage;
    assert.deepEqual(parts.map(p=>p.type),["fire","thunder","acid","psychic"]);
    assert.match(parts[1].dice,/20[dк]6/);
    for(const size of phones){
      if(size===smallest)continue;
      await page.setViewportSize(size);
      await snap("saved-"+size.width);
      const title=l("dialog[open] .sheet-title").last();
      assert.match(await title.innerText(),/с очень длинным названием/);
      assert.ok(await title.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    }
  });
} finally { await browser.close(); await results(); }
