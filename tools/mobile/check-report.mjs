import { chromium, webkit, expect } from "@playwright/test";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import {createHash} from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const input=process.argv[2]||"test-results/mobile/report/index.html";
const file=pathToFileURL(resolve(input)).href;
const folder="test-results/mobile/report/check/";
mkdirSync(folder,{recursive:true});
for (const [engine,width,height] of [[chromium,390,844],[webkit,320,640]]) {
  const tag=engine.name()+"-"+width;
  const browser=await engine.launch();
  const page=await browser.newPage({viewport:{width,height},screen:{width,height},isMobile:true,hasTouch:true,
    reducedMotion:"reduce",locale:"ru-RU",offline:true,deviceScaleFactor:1});
  page.setDefaultTimeout(9000);
  const log={tag,engine:browser.version(),visits:[],errors:[]};
  page.on("pageerror",e=>log.errors.push(e.message));
  page.on("request",r=>{ if(/^https?:/.test(r.url()))log.errors.push("Ожидался автономный запуск"); });
  const locate=sel=>page.locator(sel);
  const nav=async name=>{await locate("#menu").selectOption(name);await expect(page).toHaveURL(new RegExp("#"+name+"$")); await page.waitForFunction(key=>document.querySelector("main").dataset.page===key,name)};
  const snap=async step=>{
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all(Array.from(document.querySelectorAll("main img"),im=>im.decode()));
    });
    const problems=await page.evaluate(()=>{
      const issues=[];
      if(document.documentElement.scrollWidth>innerWidth+1)issues.push("ширина страницы");
      for(const el of document.querySelectorAll("button,a,summary,select,input")){
        if(!el.getClientRects().length || el.closest("details:not([open]) :not(summary)"))continue;
        const r=el.getBoundingClientRect();
        if(r.width<43.9||r.height<43.9||r.left< -1||r.right>innerWidth+1)
          issues.push([el.outerHTML.split(">")[0].slice(0,72),r.width,r.height]);
      }
      return issues;
    });
    if(problems.length)log.errors.push([step,problems.slice(0,5)]);
    log.visits.push(step);
    await page.screenshot({path:folder+tag+"-"+step+".png",animations:"disabled"});
  };
  try {
    await page.goto(file,{timeout:40000});
    await expect(locate("h1")).toContainText("Проверка листа");
    await snap("home");
    await locate('a[href="#pairs/blade"]').first().tap();
    await expect(locate("h1")).toHaveText("Сравнение экранов");
    await expect(locate("main .pair img")).toHaveCount(2);
    await snap("pair");
    await locate("main .pair button").last().tap();
    await expect(locate("dialog")).toBeVisible();
    await locate("#scale").tap();await locate("#close").tap();
    await locate("main > .pager button").last().tap();
    await expect(page).toHaveURL(/#pairs\/rider$/);
    await nav("classes");
    const owner=locate('main select').first(),sub=locate("main select").nth(1);
    await expect(owner.locator("option")).toHaveCount(13);
    for(const key of ["bard","warlock","artificer"]) {
      await owner.selectOption(key);
      await page.waitForFunction(s=>document.querySelector("main").dataset.page===s,"classes/"+key);
      const last=await sub.locator("option").last().getAttribute("value");
      await sub.selectOption(last); await page.waitForFunction(s=>document.querySelector("main").dataset.page===s,"classes/"+key+"/"+last);
      await snap(key);
    }
    await nav("mechanics");
    const example=locate("main > details").first();
    await example.locator(":scope > summary").tap();
    await expect(example.locator("figcaption")).toHaveText("Строки четырёх источников");
    for(const kind of ["Вещь","Оружие","Заклинание","Умение"]) {
      for(const state of ["описание","результат","история"]) {
        await example.locator(".pager button").last().tap();
        await expect(example.locator("figcaption")).toHaveText(kind+" · "+state);
        await example.locator("img").evaluate(img=>img.decode());
      }
    }
    await expect(example.locator(".pager button").last()).toBeDisabled();
    await snap("comparison");
    const gear=locate("main > details").nth(1);
    await gear.locator(":scope > summary").tap();
    await expect(gear.locator("figcaption")).toHaveText("Жезл до настройки");
    for(let i=0;i<8;i++) {
      if(i)await gear.locator(".pager button").last().tap();
      await gear.locator("img").evaluate(img=>img.decode());
    }
    await expect(gear.locator("figcaption")).toHaveText("Переносная дыра · ручное действие");
    await expect(gear.locator(".pager button").last()).toBeDisabled();
    await snap("equipment");
    const recovery=locate("main > details").nth(2);
    await recovery.locator(":scope > summary").tap();
    for(const caption of ["До выбора","Обычная ячейка","Ячейка Договора","Выбор отменён"]){
      if(caption!=="До выбора")await recovery.locator(".pager button").last().tap();
      await expect(recovery.locator("figcaption")).toHaveText(caption);
      await recovery.locator("img").evaluate(img=>img.decode());
    }
    await snap("recovery");
    if(process.argv.includes("--library")) {
      for(const [which,id,title] of [[gear,"offhand","Оружие второй руки"],[recovery,"slots",""]]){
        await which.locator('a[href$="#'+id+'"]').tap();
        await expect(locate(".demo [data-example]")).toHaveAttribute("data-example",id);
        if(title)await expect(locate(".demo h2")).toHaveText(title);
        await page.goBack();
        await expect(locate("h1")).toHaveText("Одна механика на разных экранах");
        if(!await gear.evaluate(e=>e.open))await gear.locator(":scope > summary").tap();
        if(!await recovery.evaluate(e=>e.open))await recovery.locator(":scope > summary").tap();
      }
      await gear.locator('a[href$="#equipment"]').tap();
      await expect(locate(".demo h2")).toHaveText("Снаряжение и настройка");
      await page.goBack();
      await expect(locate("h1")).toHaveText("Одна механика на разных экранах");
      await locate('a[href$="#comparison"]').tap();
      await expect(locate(".demo h2")).toHaveText("Один урон в четырёх источниках");
      await page.goBack();
      await expect(locate("h1")).toHaveText("Одна механика на разных экранах");
    }
    await locate('main select').first().selectOption("pact-320");
    await page.waitForFunction(()=>document.querySelector("main").dataset.page==="mechanics/pact-320");
    await locate("main .pager button").last().tap();
    await snap("mechanics");
    await nav("journal");await expect(locate("main .go")).toHaveCount(506);
    for(const [option,count] of [["оговорка",53],["заблокировано",2],["неприменимо",17],["подтверждено",487],["",506]]){
      await locate('main select[aria-label="Результат"]').selectOption(option);
      await expect(locate("main .go")).toHaveCount(count);
    }
    await locate('main input').fill("gear-22");
    await expect(locate("main .go")).toHaveCount(1);
    await snap("found");await locate("main .go").tap();
    await expect(locate("h1")).toHaveText("gear-22");await snap("entry");
    await nav("art");
    await locate("main input").fill("абак");
    await expect(locate("main .flat > details")).toHaveCount(1);
    await locate("main .flat summary").first().tap();await snap("art");
    await nav("audit");await expect(locate("audio")).toHaveCount(4);
    const audio=await page.evaluate(async()=>Promise.all([...document.querySelectorAll("audio")].map(a=>new Promise(resolve=>{
      a.onloadedmetadata=()=>resolve(a.duration);a.onerror=()=>resolve(0);a.load();setTimeout(()=>resolve(null),2500);
    }))));
    log.audio=audio;
    // WebKit on Windows can defer all media loading until playback.
    // Confirm exact bytes on both platforms without playing on the host.
    if(engine===chromium)assert.ok(audio.every(n=>n>0));
    const tracks=await locate("main a[download]").evaluateAll(links=>links.map(a=>({name:a.download,src:a.href})));
    assert.equal(tracks.length,4);
    log.wave=tracks.map(({name,src})=>{
      const buf=src.startsWith("data:")?Buffer.from(src.split(",")[1],"base64"):readFileSync(fileURLToPath(src));
      assert.equal(buf.toString("ascii",0,4),"RIFF");assert.equal(buf.toString("ascii",8,12),"WAVE");
      assert.ok(buf.equals(readFileSync("test-results/mobile/speech/"+name)));
      const start=buf.indexOf("data",36);assert.ok(start>=36);
      const seconds=buf.readUInt32LE(start+4)/buf.readUInt32LE(28);
      assert.ok(seconds>1);
      return {name,seconds,sha256:createHash("sha256").update(buf).digest("hex")};
    });
    await snap("speech");
    await nav("fixes");await expect(locate("main .pair img")).toHaveCount(14);await snap("changes");
    await nav("home");
    if(process.argv.includes("--library")){
      await locate("main a.gold").tap();
      await expect(locate(".demo")).toBeVisible();
      await page.goBack();
      await expect(locate("h1")).toContainText("Проверка листа");
    }
  } finally{
    writeFileSync(folder+tag+".json",JSON.stringify(log,null,2)+"\n");
    await browser.close();
  }
  console.log(tag,log.visits.length,log.errors);
  assert.deepEqual(log.errors,[]);
}
