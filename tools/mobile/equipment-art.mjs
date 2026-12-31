import { waitForOfflineArt } from "./offline-ready.mjs";
import assert from "node:assert/strict";
import { phones } from "./viewports.mjs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect } from "@playwright/test";
import lockedArt from "@garizs/dnd-ui/registry/bg3-lock.json" with { type: "json" };
import { packedName } from "@garizs/dnd-ui/drawings";
import { assertBG3 } from "../../docs/mobile/reference/assert-bg3.mjs";
import { assetRoot, assetName, prepareImage } from "./art-source.mjs";
import { launch, collect, results, item, data } from "./equipment-guide.mjs";
import { leo } from "./profiles.mjs";

const sha = bytes=>createHash("sha256").update(bytes).digest("hex");
const discarded = "Black_Hole_Icon.webp";

// Validate the source file independently from the asset actually returned by the browser.
async function approvedItem(uid) {
  const key="item:"+uid;
  const file=data("art-index")[key];
  assert.ok(file,"Нет утверждённого рисунка для "+key);
  const record=data("mobile-art")[key];
  assert.equal(record?.file,file,key);
  assert.ok(["generated","analogue","original"].includes(record.kind),key);
  assert.ok(record.reason?.trim(),key);
  assert.notEqual(file,uid==="abacus"?"Lanceboard_Faded.png":discarded);
  const hash=lockedArt[file];
  assert.match(hash,/^[0-9a-f]{64}$/);
  const generated=record.kind==="generated";
  if(generated)assert.equal(record.source,"src/assets/mobile-art/"+file);
  else assert.match(record.source,/^https:\/\/bg3\.wiki\/wiki\/File:/);
  const path=generated?resolve(record.source):resolve(assetRoot,assetName(file,hash));
  assert.equal(sha(await readFile(path)),hash,key);
  const prepared=await prepareImage({file,path});
  return {uid,key,file,kind:record.kind,source:record.source,hash,expected:sha(prepared),
    path:"/assets/"+packedName(file,hash),prepared};
}

async function inspectItem(node,asset,responses,missing=false) {
  await expect(node).toHaveCount(1);
  await expect(node).toHaveAttribute("data-art",asset.key);
  const image=node.locator("img");
  if(missing){
    await expect(node).toHaveAttribute("data-art-error","failed");
    await expect(image).toHaveCount(0);
  } else {
    await expect(image).toHaveCount(1);
    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeInViewport();
    assert.equal(await node.getAttribute("data-art-error"),null);
  }
  const delivered=responses.get(asset.path);
  assert.ok(delivered,"Нет запроса за "+asset.key);
  const receipt={status:delivered.status(),path:new URL(delivered.url()).pathname};
  if(missing)return {...receipt,visible:false};
  const rendered=await image.evaluate(async (img,expected)=>{
    await img.decode();
    const ref=new Image();
    ref.src=expected;
    await ref.decode();
    const {width,height}=img.getBoundingClientRect();
    const canvas=document.createElement("canvas");
    canvas.width=Math.round(width);canvas.height=Math.round(height);
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    const pixels=source=>{
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(source,0,0,canvas.width,canvas.height);
      return ctx.getImageData(0,0,canvas.width,canvas.height).data;
    };
    const actual=pixels(img),wanted=pixels(ref);
    return {src:new URL(img.currentSrc).pathname,width,height,visible:img.checkVisibility({opacityProperty:true,visibilityProperty:true}),
      pixels:actual.every((v,i)=>v===wanted[i]),nonblank:actual.some((v,i)=>i%4===3&&v>0)};
  },"data:image/"+(asset.file.endsWith(".webp")?"webp":"png")+";base64,"+asset.prepared.toString("base64"));
  assert.equal(rendered.src,asset.path);
  assert.ok(rendered.width>0&&rendered.height>0&&rendered.visible&&rendered.nonblank);
  return {...receipt,sha256:sha(await delivered.body()),...rendered};
}

function requireApproved(probe,asset) {
  assert.equal(probe.status,200,"HTTP · "+asset.key);
  assert.equal(probe.path,asset.path);
  assert.equal(probe.sha256,asset.expected,"SHA-256 · "+asset.key);
  assert.equal(probe.pixels,true,"Отличаются пиксели · "+asset.key);
}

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
    for(const size of phones){
      const {width}=size;
      await page.setViewportSize(size);
      await row(potions[0].uid).scrollIntoViewIfNeeded();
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

  const free=item(null,null,1,{uid:"free",custom:{name:"Кинжал",desc:"Никакой основы"}});
  const inventory=[free,item("abacus"),item(null,"portable-hole")];
  await run("Личная вещь, недоступный рисунок и подмена по правильному адресу",["GEARART-05"],
    {...leo,inventory:[free]},async h=>{
    const {row,open,snap,close,reload,state,log,page,active,enter}=h;
    const inList=uid=>row(uid).locator(".game-row-main > .game-art");
    const inCard=()=>active().locator(".sheet-title > .game-art");
    const checkFree=async()=>{
      await expect(row("free").locator('[data-mechanic="row"][data-without-art=true]')).toHaveCount(1);
      await expect(row("free").locator("[data-art],img")).toHaveCount(0);
      await expect(row("free")).toContainText("Кинжал");
    };
    await checkFree();
    await open("free");
    await expect(active().locator("[data-art],img")).toHaveCount(0);
    await expect(active().getByRole("textbox",{name:/^Описание/})).toHaveValue(free.custom.desc);
    await snap("free","Личное название не присваивает основу или рисунок.");
    await close();

    const abacus=await approvedItem("abacus"),hole=await approvedItem("portable-hole");
    assert.notEqual(abacus.expected,hole.expected);
    const rejectedHash=lockedArt[discarded];
    const rejected=await readFile(resolve(assetRoot,assetName(discarded,rejectedHash)));
    assert.equal(sha(rejected),rejectedHash);
    assert.notEqual(rejectedHash,hole.expected);
    log.art={custom:{uid:free.uid,matched:false},controls:{},approved:{}};
    const responses=new Map();
    page.on("response",r=>{
      if(r.request().resourceType()==="image")responses.set(new URL(r.url()).pathname,r);
    });

    // Only this isolated, service-worker-free page receives bad responses.
    // The rejected asset is deliberately served under the approved URL.
    const bad=new Map([[abacus.path,{status:404,body:""}],[hole.path,{status:200,contentType:"image/webp",body:rejected}]]);
    const match=url=>bad.has(url.pathname);
    const corrupt=route=>route.fulfill(bad.get(new URL(route.request().url()).pathname));
    await page.route(match,corrupt);
    try {
      await enter({...leo,inventory});
      for(const asset of [abacus,hole]){
        const absent=asset===abacus;
        const probe=async node=>{
          const actual=await inspectItem(node,asset,responses,absent);
          assert.equal(actual.path,asset.path);
          assert.equal(actual.status,absent?404:200);
          if(!absent){
            assert.equal(actual.sha256,rejectedHash);
            assert.equal(actual.pixels,false);
          }
          assert.throws(()=>requireApproved(actual,asset),absent?/HTTP/:/SHA-256/);
          return actual;
        };
        const list=await probe(inList(asset.uid));
        await open(asset.uid);
        const card=await probe(inCard());
        await close();
        log.art.controls[asset.key]={previous:absent?"pending":"rejected",accepted:false,
          candidate:absent?null:discarded,expected:asset.expected,list,card};
      }
      assert.deepEqual((await state()).inventory,inventory);
    } finally {
      await page.unroute(match,corrupt);
      responses.clear();
    }

    // Pass the requests through unchanged. Keeping interception enabled disables
    // the browser cache, so each reload provides actual response bytes, not a 304.
    await page.route(match,route=>route.continue());
    await reload();
    await checkFree();
    await snap("rows","Ответы без подмены. Обе каталожные вещи имеют собственные рисунки.");
    for(const asset of [abacus,hole]){
      const verify=async node=>{
        const actual=await inspectItem(node,asset,responses);
        requireApproved(actual,asset);
        return actual;
      };
      const list=await verify(inList(asset.uid));
      await open(asset.uid);
      const card=await verify(inCard());
      await expect(active().locator(".sheet-title h2")).toHaveText(asset===abacus?"Абак":"Переносная дыра");
      if(asset===abacus)await expect(active().locator(".gear-basis")).toContainText("2 фнт");
      else await expect(active()).toContainText("круглое полотно диаметром 6 футов");
      await snap(asset.uid,asset.file);
      await close();
      log.art.approved[asset.key]={file:asset.file,kind:asset.kind,source:asset.source,hash:asset.hash,expected:asset.expected,list,card};
    }
    responses.clear();
    await reload();
    await checkFree();
    for(const asset of [abacus,hole]){
      const after=await inspectItem(inList(asset.uid),asset,responses);
      requireApproved(after,asset);
      log.art.approved[asset.key].reopened=after;
    }
    assert.deepEqual((await state()).inventory,inventory);
    await snap("reopened","Те же три записи и два утверждённых рисунка после перезапуска.");
  },{context:{serviceWorkers:"block"}});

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
    await waitForOfflineArt(page);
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
