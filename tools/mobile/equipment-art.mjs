import assert from "node:assert/strict";
import { assertBG3 } from "../../docs/mobile/reference/assert-bg3.mjs";
import { launch, collect, results, item } from "./equipment-guide.mjs";
import { leo } from "./profiles.mjs";

const browser=await launch();
const run=(...a)=>collect(browser,...a);
try {
  await run("Один кинжал в вещах, карточке, бою и результате после переименования",["GEARART-01"],leo,async h=>{
    const {l,tap,row,open,snap,close,tab,state,faces,active}=h;
    const check=scope=>assertBG3(scope.locator('[data-art="item:dagger"]').first(),"blade");
    await check(row("psy")); await snap("before");
    await open("psy"); await check(active()); await snap("original");
    await tap("Изменить предмет"); await l("[name=title]").fill("Шёпот снов"); await tap("Сохранить");
    await check(active()); await snap("after"); await close();
    await check(row("psy"));
    assert.match(await row("dagger").innerText(),/Кинжал/);
    assert.doesNotMatch(await row("psy").innerText(),/\+1/);
    await tab("Бой");
    const attack=l('[data-attack="psy"] .game-row-main'); await check(attack); await snap("battle");
    await faces([20,11]); await tap(attack); await h.page.waitForTimeout(830);
    assert.equal((await state()).log[0].total,17);
    await check(active()); await snap("result"); await tap("Промах");
    assert.equal((await state()).log.length,1);
  });

  await run("Основа вариативного оружия +1, отмена и добавление",["GEARART-02"],{...leo,inventory:[]}, async h=>{
    const {tap,page,l,snap,close,active,state,reload,row}=h;
    await tap("+ Добавить"); await tap("Магические");
    await page.getByLabel("Поиск в каталоге").fill("Оружие, +1");
    const choice=l(".catalog-item").filter({hasText:"Оружие, +1"}).locator(".game-row-main");
    assert.equal(await choice.count(),1);
    await snap("base"); await tap(choice);
    const dagger=active().locator(".preset-name").filter({hasText:/^Кинжал/}).locator(".game-row-main");
    await tap(dagger);
    const base = active().locator('[data-mechanic="row"][data-kind="weapon"]').filter({hasText:"Основа · Кинжал"});
    await assertBG3(base.locator('[data-art="item:dagger"]'),"blade");
    assert.equal(await base.locator(".game-row-title").innerText(),"Кинжал +1");
    assert.equal(await l("[name=title]").inputValue(),"Кинжал +1");
    await snap("draft"); await tap("Отмена"); await close();
    assert.equal((await state()).inventory.length,0); await snap("cancelled");
    await tap(choice); await tap(dagger); await tap("Добавить"); await reload();
    const c=await state(); assert.equal(c.inventory.length,1);
    assert.equal(c.inventory[0].baseId,"dagger"); assert.equal(c.inventory[0].magicId,"weapon-1");
    await assertBG3(row(c.inventory[0].uid).locator('.game-row-main > .game-art'),"blade");
    await snap("saved");
  });

  const potions=["common","greater","superior","supreme"].map((k,i)=>item(null,"potion-of-healing-"+k,i+2));
  const rings=["fire","cold"].map(k=>item(null,"ring-of-resistance-"+k));
  await run("Четыре зелья и два кольца в рабочем размере",["GEARART-03"],{...leo,inventory:[...potions,...rings]},async h=>{
    const {page,row,snap,open,close}=h;
    for(const width of [430,320]){
      await page.setViewportSize({width,height:932});
      const files=[];
      for(const [i,p] of potions.entries()) {
        const text=await row(p.uid).innerText();
        assert.ok(text.includes(["2к4 + 2","4к4 + 4","8к4 + 8","10к4 + 20"][i]));
        assert.ok(text.includes("●") && text.includes("×"+p.qty));
        files.push(await row(p.uid).locator(".game-row-main > .game-art img").getAttribute("src"));
      }
      assert.equal(new Set(files).size,4);
      for(const ring of rings) assert.match(await row(ring.uid).innerText(),/Сопротивление/);
      await snap("rows-"+width);
      await row(rings[1].uid).scrollIntoViewIfNeeded(); await snap("rings-"+width);
      await open(potions[3].uid); await snap("potion-"+width); await close();
      await open(rings[0].uid); await snap("ring-"+width); await close();
    }
  });

  await run("Личная вещь без основы и два разных отказа рисунка",["GEARART-05"],{
    ...leo,inventory:[item(null,null,1,{uid:"free",custom:{name:"Кинжал",desc:"Никакой основы"}}),item("abacus"),item(null,"portable-hole")],
  },async h=>{
    const {row,open,snap,close,reload,state,log}=h;
    const cases=[["free","","Личная вещь без привязки по ID"],["abacus","item:abacus","Иллюстрация счётов отсутствует"],
      ["portable-hole","item:portable-hole","Вихрь без расстилаемой ткани отклонён"]];
    for(const [uid,key,why] of cases){
      const art=row(uid).locator(".game-row-main > .game-art");
      if (key) {
        assert.equal(await art.getAttribute("data-art"),key);
        assert.equal(await art.getAttribute("data-art-error"),"unmapped");
      } else {
        assert.equal(await row(uid).locator('[data-mechanic="row"][data-without-art=true]').count(),1);
        assert.equal(await row(uid).locator("[data-art]").count(),0);
      }
      assert.equal(await row(uid).locator("img").count(),0);
      await open(uid); await snap(uid,why); await close();
    }
    await reload(); assert.equal((await state()).inventory.length,3);
    log.blockers=cases.slice(1).map(([,key,why])=>key+" · "+why);
  });

  await run("Сохранение связи и действующего плаща в автономном запуске",["GEARART-04"],leo,async h=>{
    const {page,tap,equip,snap,tab,row,l,reload,open}=h;
    await assertBG3(row("cloak").locator(".game-row-main > .game-art"),"Cloak_Of_Protection_Faded");
    await equip("cloak"); await tab("Бой"); assert.match(await l(".vital-ac").innerText(),/16/);
    await tab("Вещи"); await equip("cloak"); await open("cloak");
    await tap("Показать расчёт");
    const calc=l("dialog .breakdown").first();
    assert.equal((await calc.innerText()).match(/Плащ защиты/g)?.length,1);
    await snap("online");
    await page.evaluate(async()=>{
      await Promise.race([navigator.serviceWorker.ready,new Promise((_,fail)=>setTimeout(()=>fail("Нет установленного приложения"),120000))]);
    });
    const controlled=await page.reload();
    assert.ok(controlled?.fromServiceWorker());
    await page.context().setOffline(true);
    await reload();
    await assertBG3(row("cloak").locator(".game-row-main > .game-art"),"Cloak_Of_Protection_Faded");
    await snap("offline");
    await open("cloak"); await tap("Показать расчёт");
    assert.equal((await calc.innerText()).match(/Плащ защиты/g)?.length,1);
    assert.match(await calc.innerText(),/17/);
    await snap("offline-ac");
  });
}finally{await browser.close();await results();}
