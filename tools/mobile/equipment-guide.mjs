import { phoneFrame } from "./frame.mjs";
import { phone, smallest } from "./viewports.mjs";
import assert from "node:assert/strict";
import { chromium, webkit } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { captureLibrary } from "./equipment-library.mjs";
import { seedCharacter } from "../../e2e/helpers.ts";

export const dest = resolve(process.env.EQUIPMENT_OUTPUT || "test-results/mobile/equipment");
export const baseURL = process.env.SHEET_URL || "http://127.0.0.1:5374";
// Set EQUIPMENT_ENGINE=webkit and EQUIPMENT_OUTPUT=<MOBILE_FRAME_ROOT>/equipment
// for a second run without overwriting the primary Chromium evidence.
const browserName=process.env.EQUIPMENT_ENGINE||"chromium";
assert.ok(["chromium","webkit"].includes(browserName),"Unknown EQUIPMENT_ENGINE · "+browserName);
export const engine=browserName==="webkit"?"WebKit":"Chromium";
export const launch=()=>browserName==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
export const viewport = phone(430);
export const mobile = { baseURL, viewport, locale:"ru-RU", isMobile:true, hasTouch:true, reducedMotion:"reduce" };
// Keep the phone's layout viewport. Only the space available above the keyboard
// and between browser controls changes, as it does with an overlay keyboard.
export const reserved = {top:60, bottom:48, keyboard:302};
export const usable = {top:reserved.top, bottom:smallest.height-reserved.bottom-reserved.keyboard};
export async function keyboard(page, open) {
  assert.deepEqual(page.viewportSize(),smallest);
  await page.evaluate(({open,top,bottom})=>{
    const v=visualViewport;
    if(open)Object.defineProperties(v,{
      offsetTop:{configurable:true,get:()=>top},
      height:{configurable:true,get:()=>bottom-top},
    });
    else {delete v.height;delete v.offsetTop;}
    v.dispatchEvent(new Event("resize"));
    v.dispatchEvent(new Event("scroll"));
  },{open,...usable});
  await page.waitForTimeout(260);
}
export const item = (baseId, magicId = null, qty = 1, overrides = {}) =>
  ({ uid:magicId ?? baseId, baseId, magicId, custom:null, qty, equipped:false, attuned:false, ...overrides });
export const career = (classId, level, subclassId = null) => [{ classId, level, subclassId, hpRolls:[] }];
export const data = name => JSON.parse(readFileSyncText(name));
import { readFileSync } from "node:fs";
// The index of drawings lives with the shared components, the rest with the sheet.
const readFileSyncText = name => readFileSync(resolve(name==="art-index" ? "node_modules/@garizs/dnd-ui/dist/registry" : "src/data",name+".json"),"utf8");

export async function collect(browser, title, ids, hero, run, options = {}) {
  const filter = process.argv.slice(2);
  if (filter.length && !filter.some(k => ids.includes(k))) return;
  const dir = resolve(dest, ids[0]);
  await mkdir(dir, { recursive:true });
  const log = { ids, title, batch:process.env.EQUIPMENT_BATCH, engine, steps:[], shots:[], errors:[], status:"pending" };
  const page = options.page || await browser.newPage({ ...mobile, ...options.context });
  page.setDefaultTimeout(8400);
  page.setDefaultNavigationTimeout(25000);
  page.on("pageerror", e=>log.errors.push(String(e)));
  const l = s=>page.locator(s);
  const active = ()=>l("dialog[open]").last();
  const btn = (name,scope=page)=>scope.getByRole("button",{name,exact:true}).last();
  const row = uid=>l(`[data-gear-uid="${uid}"]`);
  const tap = async (locator, what) => {
    const el = typeof locator === "string" ? btn(locator) : locator;
    log.steps.push(what ?? (typeof locator==="string" ? locator : String(el)));
    await el.tap();
  };
  const tab = name=>tap(l(".bottomnav button").filter({hasText:name}),name);
  const enter = async (profile = hero)=>{
    await seedCharacter(page, profile);
    await tab("Вещи");
    await l(".inventory").waitFor();
  };
  const reload = async () => { await page.reload(); await tab("Вещи"); };
  const close = async () => { await tap(active().locator(".sheet-close"),"Закрыть"); await page.waitForTimeout(80); };
  const open = uid=>tap(row(uid).locator(".game-row-main"), "Открыть "+uid);
  const equip = uid=>tap(row(uid).locator("input[type=checkbox]"),"Экипировка "+uid);
  const bond = uid=>tap(row(uid).locator(".gear-bond-button"),"Настройка "+uid);
  const state = async () => page.evaluate(()=>{
    const {chars,currentId,history} = JSON.parse(localStorage["dnd-sheet-v1"]).state;
    return {...chars[currentId],log:history};
  });
  const snap = async (name,note="") => {
    const stem=name;
    let index=2;
    while(log.shots.some(s=>s.file===name+".png"))name=stem+"-"+index++;
    await page.waitForTimeout(120);
    const size = await page.evaluate(async ()=>{
      await document.fonts.ready;
      await Promise.allSettled([...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode()));
      const top=[...document.querySelectorAll("dialog[open]")].at(-1);
      const scope=top?.querySelector(".sheet-body")||document.documentElement;
      return { width:innerWidth,height:innerHeight,scroll:scope.scrollWidth,client:scope.clientWidth,
        visual:{width:visualViewport.width,height:visualViewport.height,top:visualViewport.offsetTop,scale:visualViewport.scale},
        font:getComputedStyle(document.documentElement).fontSize };
    });
    assert.deepEqual({width:size.width,height:size.height},phone(size.width));
    assert.equal(size.font,"16px");
    assert.equal(size.visual.scale,1);
    await phoneFrame(page,{path:resolve(dir,name+".png")});
    const {inventory,hp,money,used,turn,slotsUsed,startingGear,log:rolls,profiles,companions,concentration,vitals,choices,conditions,classes,spells,pendingAttack} = await state();
    log.shots.push({file:name+".png",note,size,library:await captureLibrary(page),inventory,hp,money,used,turn,slotsUsed,startingGear,rolls:rolls.slice(0,3),
      profiles,companions,concentration,vitals,choices,conditions,classes,spells,pendingAttack});
    assert.ok(size.scroll <= size.client + 1, `${name}: ${size.scroll} > ${size.client}`);
  };
  const hold = async target=>{
    log.steps.push("Удержать "+String(target));
    await target.hover(); await page.mouse.down(); await page.waitForTimeout(550); await page.mouse.up();
  };
  const faces = async (...values) => {
    log.steps.push("Грани · "+values.join(", "));
    await page.evaluate(values=>{
      const previous=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = arr => {
        if (arr instanceof Uint32Array && arr.length===1 && values.length) {
          const [d,v] = values.shift();
          arr[0] = Math.floor((v-.5) / d * 2 ** 32);
          return arr;
        }
        return previous(arr);
      };
    },values);
  };
  const save = async () => writeFile(resolve(dir,"result.json"),JSON.stringify(log,null,2));
  try {
    if (!options.page) await enter();
    await run({page,log,dir,l,active,btn,row,tap,tab,enter,reload,close,open,equip,bond,state,snap,hold,faces});
    assert.deepEqual(log.errors,[]);
    log.status = log.blockers?.length ? "blocked" : "passed";
    console.log(ids.join(" "),log.status,log.shots.length);
  } catch(e) {
    log.status="failed";
    log.error=String(e.stack || e);
    console.error(ids.join(" "),log.error.slice(0,540),log.errors);
    await page.screenshot({path:resolve(dir,"failure.png")}).catch(()=>{});
    process.exitCode=1;
  } finally {
    await save();
    if (!options.page) await page.context().close();
  }
}

export async function results() {
  const { readdir }=await import("node:fs/promises");
  const outcomes=[];
  for(const dir of await readdir(dest,{withFileTypes:true})) {
    if (!dir.isDirectory()) continue;
    const file=resolve(dest,dir.name,"result.json");
    const record=await readFile(file,"utf8").then(JSON.parse).catch(()=>null);
    if (record) outcomes.push({ids:record.ids,status:record.status,title:record.title,path:dir.name+"/result.json",
      blockers:record.blockers,error:record.error?.slice(0,190)});
  }
  await writeFile(resolve(dest,"results.json"),JSON.stringify(outcomes,null,2));
}
