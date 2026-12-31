import assert from "node:assert/strict";
import { smallest } from "./viewports.mjs";
import { expect } from "@playwright/test";
import { launch, collect, results, career, item } from "./equipment-guide.mjs";
import { leo } from "./profiles.mjs";
import { diceMode } from "./own-dice.mjs";

const browser=await launch();
const run=(...args)=>collect(browser,...args);
const worn={equipped:true};
const base={...leo,asi:{},base:{...leo.base,dex:15},used:{}};
const ranger={...base,classes:career("ranger",5,"hunter")};
async function next({l,tap}){
  await tap(l("button").filter({hasText:"Завершить ход"}).first());
  await tap(l("button").filter({hasText:"Следующий ход"}).first());
}
async function rolled({page,snap},name) {
  await page.waitForTimeout(820);
  await snap(name);
}
async function shoot(h,tag,hit){
  const {tap,l,faces,state}=h;
  await faces([20,11],[8,4]);
  await tap(l('[data-attack="bow"] .game-row-main'));
  await rolled(h,tag);
  if (hit) {
    await tap(l("dialog .hit"));
    await rolled(h,tag+"-damage"); await tap("Готово");
  } else await tap("Промах");
  return (await state()).inventory.find(i=>i.baseId==="arrow")?.qty??0;
}
try {
  await run("Зажечь клинок, попасть, применить ручной эффект и убрать",["gear-07"],{
    ...base,classes:career("fighter",5),inventory:[item("longsword","flame-tongue",1,{...worn,attuned:true,stats:{effectDice:"2d8"}})],
  },async h=>{
    const {tap,l,open,close,state,faces,tab,equip,snap}=h;
    await open("flame-tongue");
    await tap(l(".gear-use > button").first()); await tap("Зажечь");
    assert.ok((await state()).turn.bonus);
    assert.match(await l(".item-dice-list").innerText(),/2к6/);
    await snap("ignited"); await close(); await tab("Бой");
    await faces([20,11],[8,4],[6,4],[6,4]);
    await tap(l('[data-attack="flame-tongue"] .game-row-main[aria-label^="Атака"]'));
    await rolled(h,"attack"); await tap(l("dialog .hit")); await rolled(h,"fire");
    assert.deepEqual((await state()).log[0].faces.map(f=>f.d),[8,6,6]);
    await tap("Готово");
    await faces([8,3],[8,6]); await tap("Бросить эффект · 2к8"); await rolled(h,"manual");
    assert.deepEqual((await state()).log[0].faces.map(f=>f.d),[8,8]);
    await tap("Готово"); await tab("Вещи"); await equip("flame-tongue"); await equip("flame-tongue");
    await open("flame-tongue"); await snap("after-sheathing");
    assert.doesNotMatch(await l(".item-dice-list").innerText(),/2к6/);
  });
  await run("Выпить зелье, проверить предел и отменить второе на следующем ходу",["gear-11"],{
    ...base,hp:{current:17,temp:0,maxOverride:20},inventory:[item(null,"potion-of-healing-common",2,{uid:"p"})],
  },async h=>{
    const {tap,l,open,close,state,faces,tab,snap,active,page}=h;
    await open("p"); await tap(l(".gear-use .gear-buttons button").first());
    assert.equal(await active().locator("[data-effect=heal]").getAttribute("data-formula"),"2к4 + 2");
    assert.equal(await active().locator(".res-balance").innerText(),"2 → 1");
    await snap("potion-price");
    await faces([4,2],[4,3]);
    const confirm=active().locator(".sheet-footer .primary");
    const pos=await confirm.boundingBox();
    await page.touchscreen.tap(pos.x+pos.width/2,pos.y+pos.height/2);
    await page.touchscreen.tap(pos.x+pos.width/2,pos.y+pos.height/2);
    await rolled(h,"healing");
    const c=await state();
    assert.equal(c.hp.current,20);
    assert.equal(c.inventory[0].qty,1);
    assert.equal(c.log[0].total,7);
    assert.ok(c.turn.action);
    assert.match(await active().innerText(),/\+3, хиты 20/);
    await tap("Готово"); await close(); await tab("Бой"); await next(h);
    await tab("Вещи"); await open("p"); await tap(l(".gear-use .gear-buttons button").first());
    await tap("Отмена"); await snap("cancelled"); assert.equal((await state()).inventory[0].qty,1);
  });

  const mage={...base,classes:career("wizard",5,"evocation"),used:{"gear:charges:w":5},
    inventory:[item(null,"wand-of-magic-missiles",1,{...worn,uid:"w"})]};
  await run("Последние заряды палочки, оба исхода и восстановление на рассвете",["gear-12"],mage,async h=>{
    const {tap,l,open,state,faces,enter,snap,active}=h;
    for (const d20 of [11,1]) {
      if (d20===1) await enter();
      await open("w");
      await tap(l(".gear-use button").first());
      const missiles=active().locator('[data-effect=damage][data-damage-type=force]');
      assert.equal(await missiles.getAttribute("data-times"),"3");
      await active().locator("select").selectOption("2");
      assert.equal(await missiles.getAttribute("data-times"),"4");
      assert.equal(await active().locator(".res-balance").innerText(),"2/7 → 0/7");
      await snap("confirm-"+d20);
      await faces([20,d20],[4,3]);
      await tap("Выпустить снаряды");
      await rolled(h,"empty-"+d20);
      const c=await state();
      assert.deepEqual(c.slotsUsed,Array(9).fill(0));
      if(d20===1){
        assert.equal(c.inventory.length,0);
        assert.match(await active().innerText(),/уничтожена/);
      }else{
        assert.equal(c.used["gear:charges:w"],7);
        await tap("Готово");
        await tap(l(".gear-use button").first());
        assert.match(await active().innerText(),/исчерпаны/);
        assert.equal(await active().getAttribute("data-mode"),"blocked");
        assert.ok(await active().locator(".sheet-footer .primary").isDisabled());
        await snap("blocked");
        await tap("Отмена"); await tap(l(".gear-use button").last());
        await faces([6,4]); await tap("Подтвердить рассвет"); await rolled(h,"dawn");
        assert.equal((await state()).used["gear:charges:w"],2);
      }
    }
  });

  const bow = item("longbow",null,1,{uid:"bow",...worn});
  await run("Две стрелы, промах, отмена, попадание и пустой запас",["gear-13"],{
    ...ranger,inventory:[bow,item("arrow",null,2)],
  },async h=>{
    await h.tab("Бой");await h.snap("two");assert.equal(await shoot(h,"miss",false),1);
    await h.hold(h.l('[data-attack="bow"] .game-row-main'));
    await h.tap("Вернуться в бой");
    assert.equal((await h.state()).inventory[1].qty,1);
    const physical=async value=>{
      await h.tap(h.l(".mode-btn"),"Режим броска");await diceMode(h.page,value?"hand":"table");await h.tap("Готово");
    };
    await physical(true);await h.tap(h.l('[data-attack="bow"] .game-row-main'),"Подготовить выстрел");
    await h.snap("pending");await h.tap("Закрыть");await h.snap("cancelled");
    const cancel=await h.state();
    assert.equal(cancel.inventory[1].qty,1);assert.equal(cancel.turn.attacks,1);assert.equal(cancel.log.length,1);
    await physical(false);
    assert.equal(await shoot(h,"hit",true),0);
    await next(h);
    await h.tap(h.l('[data-attack="bow"] .game-row-main'));
    await h.snap("blocked");
    assert.equal((await h.state()).log.length,3);
    assert.match(await h.l("body").innerText(),/Нужен боеприпас|пополните запас/);
    await expect(h.active().locator(".gear-ammo")).toContainText("Пополните запас");

    const focus=()=>h.page.evaluate(()=>document.activeElement?.closest("[data-attack]")?.dataset.attack);
    const pack=async(id="arrow",count=20)=>{
      await h.tap("Пополнить в вещах");
      await expect(h.active().locator('[data-art="item:'+id+'"] img')).toHaveCount(1);
      await expect(h.btn("Добавить ×"+count)).toBeEnabled();
    };
    const back=async(uid="bow")=>{
      await expect(h.l("dialog[open]")).toHaveCount(0);
      await expect.poll(focus).toBe(uid);
      await h.page.waitForTimeout(330);
    };
    const empty=await h.state();
    await pack();await h.snap("refill");
    await h.tap("Меньше");await expect(h.btn("Добавить ×19")).toBeEnabled();
    await h.tap("Отмена");await back();await h.snap("refill-cancelled");
    assert.deepEqual((await h.state()).inventory,empty.inventory);
    await h.tap(h.l('[data-attack="bow"] .game-row-main'));
    await pack();await h.close();await back();
    assert.deepEqual((await h.state()).inventory,empty.inventory);
    await h.tap(h.l('[data-attack="bow"] .game-row-main'));
    await pack();await h.tap("Добавить ×20");await back();await h.snap("refilled");
    const filled=await h.state();
    assert.deepEqual(filled.money,empty.money);assert.deepEqual(filled.turn,empty.turn);
    assert.equal(filled.inventory.filter(i=>i.baseId==="arrow").length,1);
    assert.equal(filled.inventory.find(i=>i.baseId==="arrow").qty,20);
    await expect(h.l('[data-attack="bow"] .game-row-main')).toContainText("Стрела × 20");
    assert.equal(await shoot(h,"refill-shot",false),19);
    await h.reload();await expect(h.l("dialog[open]")).toHaveCount(0);
    assert.equal((await h.state()).inventory.find(i=>i.baseId==="arrow").qty,19);
    await h.snap("refill-reload");
    h.log.refill={focus:"bow",cancelled:0,added:20,afterMiss:19};
    for(const [weapon,id,count] of [["crossbow-light","crossbow-bolt",20],["sling","sling-bullet",20],["blowgun","blowgun-needle",50]]){
      await h.enter({...ranger,inventory:[item(weapon,null,1,worn)]});await h.tab("Бой");
      await h.tap(h.l('[data-attack="'+weapon+'"] .game-row-main'));
      await pack(id,count);await h.tap("Меньше");await h.snap("pack-"+id);
      await h.tap("Добавить ×"+(count-1));await back(weapon);
      assert.deepEqual((await h.state()).inventory.map(i=>[i.baseId,i.qty]),[[weapon,1],[id,count-1]]);
    }

    // A different stack selected through the actual weapon card must survive
    // closing it and reopening the same attack without spending either stack.
    await h.page.setViewportSize(smallest);
    await h.enter({...ranger,inventory:[bow,item("arrow",null,3),item("arrow","ammunition-1",2)]});
    await h.open("bow");
    const ammo=h.active().getByRole("group",{name:"Боеприпас"});
    const packs=ammo.locator('[data-kind=choice] .game-row-main');
    await expect(packs).toHaveCount(2);
    await expect(packs.first()).toHaveAttribute("aria-pressed","true");
    await expect(packs.last()).toContainText("×2");
    await h.tap(packs.last(),"Выбрать боеприпас +1");
    await expect(packs.last()).toHaveAttribute("aria-pressed","true");
    await expect(packs.first()).toHaveAttribute("aria-pressed","false");
    await ammo.scrollIntoViewIfNeeded();
    await h.snap("choice");
    await h.close();await h.reload();await h.tab("Бой");
    await h.hold(h.l('[data-attack="bow"] .game-row-main'));
    await expect(packs.last()).toHaveAttribute("aria-pressed","true");
    await expect(h.active().locator(".item-range strong")).toHaveText("5–12");
    assert.equal((await h.state()).toggles["gear:ammo:bow:ammunition-1"],true);
    assert.deepEqual((await h.state()).inventory.map(i=>i.qty),[1,3,2]);
    await ammo.scrollIntoViewIfNeeded();await h.snap("retained");
    await h.tap("Вернуться в бой");
    await shoot(h,"enchanted",false);
    assert.deepEqual((await h.state()).inventory.map(i=>i.qty),[1,3,1]);
  });

  await run("Два кинжала и бонусная атака второй рукой",["gear-15"],{
    ...base,classes:career("rogue",1),inventory:[item("dagger",null,1,worn),item("dagger",null,1,{...worn,uid:"second"})],
  },async h=>{
    const {page,tap,l,open,close,snap,faces,tab,state}=h;
    await open("second"); await page.getByRole("checkbox",{name:"Закрепить во второй руке",exact:true}).check();
    await expect(page.getByRole("checkbox",{name:"Закрепить во второй руке",exact:true})).toHaveAttribute("data-field","checkbox");
    await expect(page.locator(".item-card [data-fact=grip]")).toHaveText("Во второй руке");
    await close();
    await tab("Бой");
    const other=l(".play-hand .game-row-main");
    assert.equal(await other.count(),0); await snap("first");
    await faces([20,11],[4,4],[20,11],[4,4]);
    await tap(l('[data-attack="dagger"] .game-row-main')); await rolled(h,"main");
    await tap(l("dialog .hit")); await rolled(h,"main-damage"); await tap("Готово");
    await snap("available"); await tap(other); await rolled(h,"second");
    assert.equal((await state()).log[0].total,16);
    await tap(l("dialog .hit")); await rolled(h,"second-damage");
    assert.equal((await state()).log[0].total,4);
    await tap("Готово"); assert.ok((await state()).turn.bonus);
    await snap("spent");
    if (await other.count()) {
      assert.match(await other.innerText(),/потрачено/);
      const before=await state(); await tap(other);
      assert.equal((await state()).log.length,before.log.length);
      assert.equal((await state()).turn.bonus,before.turn.bonus);
    }
  });

  await run("Три выстрела и одна минута поисков",["gear-19"],{
    ...ranger,inventory:[bow,item("arrow",null,20),item("dart",null,8)],
  },async h=>{
    const {tap,tab,snap,l,close,state,reload}=h;
    const mass = async (n,text)=>{
      await tap(l(".gear-summary button").first()); const arrows=l(".gear-component").filter({hasText:"Стрела"});
      assert.match(await arrows.innerText(),new RegExp(text+" фнт"));
      await snap("weight-"+n); await close();
    };
    await mass(20,"1"); await tab("Бой");
    assert.equal(await shoot(h,"first",true),19);
    assert.equal(await shoot(h,"second",false),18);
    await next(h); assert.equal(await shoot(h,"third",true),17);
    await tab("Вещи"); await mass(17,"0,85");
    const search=l("button").filter({hasText:"Поиск стрел"});
    await tap(search); await snap("minute"); await tap("Минута прошла"); await mass(18,"0,9"); await reload();
    assert.equal(await search.count(),0);
    assert.equal((await state()).inventory.find(i=>i.baseId==="dart").qty,8);
  });
}finally{await browser.close(); await results();}
