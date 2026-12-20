// Functional ART probes, including a restarted page under a real service worker.
// Run after npm run build. This complements docs/mobile/check-app-art.mjs.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createServer, preview } from "vite";
import { seedCharacter } from "../../e2e/helpers.ts";
import { assertBG3 } from "../../docs/mobile/reference/assert-bg3.mjs";
import { leo, mira } from "./profiles.mjs";

const out = process.argv[2] ?? "test-results/mobile/art";
await mkdir(out, {recursive:true});
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
const observations = [];
const viewport = {width:430, height:932};
const verify = async(page, hero, mode, negative) => {
  const nav=page.locator(".bottomnav");
  await nav.getByRole("button",{name:"Бой",exact:true}).tap();
  await nav.locator('[aria-current="page"]').filter({hasText:"Бой"}).waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(200);
  const match = hero.id===leo.id ? [["badge:open-hand","palm"],["item:dagger","blade"],["feature:flurry-of-blows","blows"]]
    : [["badge:evocation","evoke"],["spell:fireball","fire"],["spell:fire-bolt","Fire_Bolt"],["spell:fly","fly"]];
  const target = id => page.locator('[data-art="'+id+'"],[data-art^="'+id+'#"]').filter({visible:true}).first();
  const shots=[];
  const snap = async label => {
    const path=mode+"-"+hero.id+"-"+label+".png";
    await page.screenshot({path:join(out,path)});
    shots.push(path);
  };
  await snap("start");
  const matches = [];
  for (const [id,key] of match) {
    const node=target(id);
    await node.waitFor();
    await assertBG3(node,key);
    const url=await node.locator("img").getAttribute("src");
    matches.push({id, key, url:url.startsWith("data:")?url.slice(0,url.indexOf(",")):url});
    await snap(key);
  }
  const rejections = [];
  if (negative && hero.id===mira.id) {
    const fire=target("spell:fireball"), bolt=target("spell:fire-bolt");
    const src=await fire.locator("img").getAttribute("src");
    await fire.locator("img").evaluate((el, value)=>{el.src=value},await bolt.locator("img").getAttribute("src"));
    await assert.rejects(assertBG3(fire,"fire"),/рисунок отличается/);
    rejections.push("fire-bolt");
    await fire.evaluate(el=>el.replaceChildren(document.createElementNS("http://www.w3.org/2000/svg","svg")));
    await assert.rejects(assertBG3(fire,"fire"),/ожидалось одно изображение/);
    rejections.push("svg");
    await fire.evaluate(el=>el.replaceChildren());
    await assert.rejects(assertBG3(fire,"fire"),/ожидалось одно изображение/);
    rejections.push("absent");
    await fire.evaluate((el, src)=>{const img=new Image();img.src=src;el.append(img)},src);
    await assertBG3(fire,"fire");
  }
  observations.push({hero:hero.id,mode,matches,rejections,shots});
  console.log(mode,hero.name,matches.length,"совпадений,",rejections.length,"отвергнутых подмен");
};
try {
  for (const prod of [false,true]) {
    const address = {host:"127.0.0.1",port:0,open:false};
    const server=prod?await preview({preview:address}):await (await createServer({server:address})).listen();
    try {
      const baseURL="http://127.0.0.1:"+server.httpServer.address().port;
      for (const hero of [leo,mira]) {
        const context=await browser.newContext({baseURL,viewport,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"});
        const page=await context.newPage();
        await seedCharacter(page,hero);
        await verify(page,hero,prod?"preview":"dev",true);
        if(prod) {
          await page.evaluate(async () => {
            const { active } = await Promise.race([
              navigator.serviceWorker.ready,
              new Promise((_, reject) => setTimeout(() => reject(Error("Превышено время установки PWA")), 120000)),
            ]);
            if (active.state !== "activated") await new Promise(resolve=>active.addEventListener("statechange",resolve,{once:true}));
            if (active.state !== "activated") throw Error("Ошибка активации PWA");
          });
          const cached = await page.evaluate(async()=> (await Promise.all((await caches.keys()).map(async name=>(await (await caches.open(name)).keys()).length))).reduce((a,b)=>a+b,0));
          assert.ok(cached>0);
          const controlled = await page.reload();
          assert.ok(controlled?.fromServiceWorker(), "Первый перезапуск ушёл мимо service worker");
          console.log("Кэш установки",cached);
          const reopened=await context.newPage();
          await page.close();
          await context.setOffline(true);
          const response=await reopened.goto(baseURL+"/");
          assert.ok(response?.fromServiceWorker());
          await verify(reopened,hero,"offline",false);
          observations.at(-1).cached=cached;
        }
        await context.close();
      }
    } finally {await server.close();}
  }
} finally {
  await writeFile(join(out,"report.json"), JSON.stringify({engine:"Chromium "+browser.version(), viewport,observations},null,2)+"\n");
  await browser.close();
}
