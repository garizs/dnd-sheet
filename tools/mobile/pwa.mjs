// npm run build && npx vite build --outDir test-results/mobile/pwa-next && node tools/mobile/pwa.mjs
// Two complete production releases served sequentially from the same loopback origin.
import { phoneFrame } from "./frame.mjs";
import { createServer } from "node:http";
import { resolve, extname, sep } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { seedCharacter, waitRoll } from "../../e2e/helpers.ts";
import { leo, mira } from "./profiles.mjs";
import { assertBG3 } from "../../docs/mobile/reference/assert-bg3.mjs";

const folder = "test-results/mobile/pwa";
await mkdir(folder,{recursive:true});
const builds = ["dist",process.argv[2] ?? "test-results/mobile/pwa-next"].map(s=>resolve(s));
const indexes = await Promise.all(builds.map(b=>readFile(resolve(b,"index.html"),"utf8")));
const bundles = indexes.map(html=>html.match(/src="[^"]*?(index-[^"]+\.js)"/)?.[1]);
assert.ok(bundles.every(Boolean) && bundles[0] !== bundles[1],"Для проверки обновления нужны два отдельных запуска сборки");
const types = {".css":"text/css",".js":"text/javascript",".html":"text/html",".woff2":"font/woff2",
  ".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".webmanifest":"application/manifest+json"};
let active = 0;
const requests = [0,0];
const server = createServer(async (req,res)=>{
  const build = builds[active];
  try {
    const uri = new URL(req.url,"http://localhost").pathname;
    const path = resolve(build,uri === "/" ? "index.html" : "." + decodeURIComponent(uri));
    if (!path.startsWith(build + sep)) throw Error();
    requests[active]++;
    const bytes = await readFile(path);
    res.writeHead(200,{"Content-Type":types[extname(path)] ?? "application/octet-stream","Cache-Control":"no-cache"});
    res.end(bytes);
  } catch {res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const baseURL = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
const viewport = {width:430,height:932};
const context = await browser.newContext({baseURL,viewport,hasTouch:true,isMobile:true,locale:"ru-RU",
  reducedMotion:"reduce",recordVideo:{dir:folder,size:viewport}});
const log = {engine:"Chromium "+browser.version(),viewport,requests,bundles,actions:[],states:[],errors:[]};
const ledger = [];
let page;
const next = async name=>{
  page = await context.newPage();
  const view = page;
  view.setDefaultTimeout(12500);
  view.on("pageerror",e=>log.errors.push(e.message));
  view.on("close",()=>{});
  return async () => {
    await view.close();
    await view.video().saveAs(resolve(folder,name+".webm"));
  };
};
const button = name => page.getByRole("button",{name,exact:true});
const tap = async el=>{
  log.actions.push(await el.getAttribute("aria-label") ?? await el.innerText());
  await el.tap();
};
const combat = () => tap(page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}));
const snap = async name=>{
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.allSettled([...document.images].map(i=>i.decode()));
  });
  await phoneFrame(page,{path:resolve(folder,name+".png")});
  const rec = await page.evaluate(async()=>{
    const {state:s}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const c=s.chars[s.currentId];
    const focus=document.activeElement;
    return {id:s.currentId,hero:c.name,ki:c.used.ki,slots:c.slotsUsed,concentration:c.concentration,
      turn:c.turn,history:s.history,remaining:c.resourceHistory,dialog:document.querySelector("dialog[open] h2")?.innerText,
      active:focus.getAttribute("aria-label")??focus.innerText?.slice(0,70),bundle:[...document.scripts].find(x=>x.type==="module")?.src.split("/").pop(),
      online:navigator.onLine,controlled:!!navigator.serviceWorker.controller,waiting:!!(await navigator.serviceWorker.getRegistration())?.waiting};
  });
  log.states.push({name,taps:log.actions.length,...rec});
  return rec;
};
const checkRecord = (id,hero,steps,result,files) => ledger.push({id,hero,status:"подтверждено",engine:log.engine,
  viewport:"430×932",checks:["ui","action","rules"],steps,result,script:"tools/mobile/pwa.mjs",
  evidence:[...files,"events.json"].map(f=>"pwa/"+f)});
try {
  const closeFirst=await next("lev");
  await seedCharacter(page,leo);
  await page.evaluate(async()=>{
    const reg=await Promise.race([navigator.serviceWorker.ready,
      new Promise((_,reject)=>setTimeout(()=>reject(Error("Нет service worker")),120000))]);
    if (reg.active.state!=="activated") await new Promise(resolve=>reg.active.addEventListener("statechange",resolve,{once:true}));
  });
  const initial = await page.reload();
  assert.ok(initial.fromServiceWorker());
  await combat();
  const before = await snap("before");
  assert.equal(before.ki,2);
  await page.evaluate(()=>{
    const get=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=a=>{if(a instanceof Uint32Array && a.length===1){a[0]=Math.floor(.51*2**32);return a;}return get(a);};
  });
  await tap(page.locator('[data-attack="psy"] .game-row-main'));
  await waitRoll(page);
  await tap(page.locator(".roll-rider .game-row-main").filter({hasText:"Ошеломляющий удар"}));
  await tap(page.locator("dialog.roll button.hit"));
  await waitRoll(page);
  const spent = await snap("spent");
  assert.equal(spent.ki,3);
  assert.equal(spent.history[0].total,19);
  assert.ok(spent.dialog);
  const closeOffline = await next("offline");
  await closeFirst();
  await context.setOffline(true);
  const offline = await page.goto("/");
  assert.ok(offline.fromServiceWorker());
  await combat();
  await assertBG3(page.locator('[data-attack="psy"] [data-art="item:dagger"]'),"blade");
  const saved = await snap("offline");
  assert.equal(saved.online,false);
  for(const k of ["id","ki","turn","history","remaining","bundle"])assert.deepEqual(saved[k],spent[k]);
  checkRecord("data-02","Лев, монах Открытой ладони 5",["Завершить установку, открыть Бой с 3/5 ци",
    "Кинжал → Ошеломляющий удар → Попал, закрыть вкладку, отключить сеть и войти снова"],
    "Потрачена одна ци. После перезапуска в новом окне без сети 2/5 ци, одна атака, результат 19, журнал и рисунок кинжала совпали. Проверка обновления приведена в screen-05.",
    ["before.png","spent.png","offline.png","lev.webm","offline.webm"]);
  await context.setOffline(false);
  const closeUpdate = await next("update");
  await closeOffline();
  await seedCharacter(page,mira);
  await combat();
  await tap(page.locator('.game-row-main:has([data-art="spell:fireball"])').first());
  const summary=page.locator("dialog[open] summary").filter({hasText:"Правила и компоненты"}).last();
  await summary.focus();
  const choice=await snap("choice");
  active=1;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
  await page.locator(".notice").filter({hasText:"Обновить"}).waitFor({state:"visible",timeout:120000});
  await expect(summary).toBeFocused();
  const pending=await snap("waiting");
  assert.ok(pending.waiting && choice.dialog === pending.dialog && choice.bundle===pending.bundle && choice.active===pending.active);
  await summary.press("Enter");
  await expect(page.locator("dialog[open] details[open] summary").filter({hasText:"Правила и компоненты"})).toBeVisible();
  await snap("rules");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const cancelled=await snap("cancelled");
  assert.deepEqual(cancelled.slots,choice.slots);
  assert.equal(cancelled.history.length,0);
  assert.equal(cancelled.concentration,"web");
  await Promise.all([page.waitForEvent("load",{timeout:40000}),tap(button("Обновить"))]);
  await combat();
  const updated=await snap("updated");
  assert.equal(updated.bundle,bundles[1]);
  assert.equal(updated.waiting,false);
  for (const k of ["id","slots","history","turn","concentration"]) assert.deepEqual(updated[k],choice[k]);
  assert.deepEqual(log.errors,[]);
  await closeUpdate();
  checkRecord("screen-05","Мира, волшебник Воплощения 5",["Открыть Огненный шар, поставить фокус на правила",
    "Опубликовать вторую сборку на том же локальном порту. Прочитать правила, отменить, нажать Обновить"],
    "Новая версия дождалась явного нажатия. Карточка и фокус сохранены. Выбор отменён, заклинание не оплачено. Вторая сборка открыла ту же Миру с Паутиной и исходными остатками I–III.",["choice.png","waiting.png","rules.png","cancelled.png","updated.png","update.webm"]);
  console.log("OK",bundles,requests);
} catch(e) {
  log.failure=e.stack;
  await page?.screenshot({path:resolve(folder,"failure.png")}).catch(()=>{});
  throw e;
} finally {
  await context.close();
  await browser.close();
  server.close();
  await writeFile(resolve(folder,"events.json"),JSON.stringify(log,null,2)+"\n");
  await writeFile(resolve(folder,"ledger.json"),JSON.stringify(ledger,null,2)+"\n");
}
