// Run against a local app URL. Test-only random draws are injected into
// crypto in an isolated browser context. The character, persistence and UI are unmodified.
import { phoneFrame } from "./frame.mjs";
import { phone, phones } from "./viewports.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, expectNoOverflow, expectNoGarbage, watchErrors } from "../../e2e/helpers.ts";


const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const baseURL = process.env.MOBILE_URL || "http://127.0.0.1:5374";
const output = resolve("test-results/mobile", process.env.DIVINE_FOCUS ? "divine-focus" : "divine");
const requested = process.argv.slice(2);
const results = [];
const career = (classId, level, subclassId = null) => ({ classId, level, subclassId, hpRolls: [] });
const hero = (name, classes, current, extra = {}) => ({ created:true, raceId:"human", id:"hero-" + classes[0].classId,
  name, classes, hp:{current, temp:0, maxOverride:null}, ...extra });
const hp = (current = 21, temp = 0, maxOverride = null) => ({ current, temp, maxOverride });
const slots = (...used) => [...used, ...Array(9-used.length).fill(0)];

async function check(id, initial, scenario, viewport=phone(430)) {
  if (requested.length && !requested.includes(id)) return;
  const {width,height}=viewport;
  expect(phones).toContainEqual(viewport);
  const dir = resolve(output, id);
  await mkdir(dir, {recursive:true});
  const context = await browser.newContext({ baseURL, viewport:{width,height}, hasTouch:true, isMobile:true, locale:"ru-RU", serviceWorkers:"block",
    reducedMotion:"reduce", ...(process.env.RECORD_VIDEO || ["rest-02","rest-06","druid-04"].includes(id) ? {recordVideo:{dir,size:{width,height}}} : {}) });
  // Freeze the document while other mobile profiles are being edited on the shared Vite server.
  await context.routeWebSocket(/127\.0\.0\.1/, () => {});
  const p = await context.newPage();
  p.setDefaultTimeout(9000);
  p.setDefaultNavigationTimeout(45000);
  const errors = watchErrors(p);
  const $ = selector => p.locator(selector);
  const btn = name => p.getByRole("button",{name,exact:typeof name==="string"});
  const text = t => p.getByText(t,{exact:typeof t==="string"});
  const dialog = () => $("dialog[open]").last();
  const log = { id, initial, width, height, browser:browser.version(), baseURL, steps:[], observations:[], errors };
  let previousTap;
  const tap = async target => {
    const obj = typeof target === "string" || target instanceof RegExp ? btn(target) : target;
    log.steps.push((await obj.getAttribute("aria-label")) || (await obj.innerText()));
    // A newly exposed button can occupy the previous dialog's submit position.
    // Treat intentional sequential taps separately from the doubleTap tests below.
    const box = await obj.boundingBox();
    const point = box && {x:box.x+box.width/2,y:box.y+box.height/2};
    if(previousTap && point && Math.hypot(previousTap.x-point.x,previousTap.y-point.y)<=14){
      const delay = 300 - (Date.now()-previousTap.at);
      if(delay>0) await p.waitForTimeout(delay);
    }
    await obj.tap();
    previousTap=point && {...point,at:Date.now()};
  };
  const doubleTap = async target => {
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (!box) throw Error("Кнопка не видна");
    const x=Math.round(box.x+box.width/2), y=Math.round(box.y+box.height/2);
    log.steps.push((await target.innerText())+" · два касания в одной точке ("+x+", "+y+")");
    await p.touchscreen.tap(x,y);
    await p.touchscreen.tap(x,y);
  };
  const close = () => tap(dialog().locator(".sheet-close"));
  const state = () => p.evaluate(() => {
    const {state} = JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const {hp, turn, used, hitDiceUsed, slotsUsed, pactUsed, concentration, vitals, deathSaves, exhaustion, conditions, profiles, inventory, resourceEffects, classes, pendingAttack, pendingSpell, spells} = state.chars[state.currentId];
    return {hp, turn, used, hitDiceUsed, slotsUsed, pactUsed, concentration, vitals, deathSaves, exhaustion, conditions, profiles, inventory, resourceEffects, classes, pendingAttack, pendingSpell, spells, history:state.history.slice(0,4)};
  });
  const snap = async name => {
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled([...document.images].filter(e=>e.getBoundingClientRect().top<innerHeight).map(e=>e.decode()));
    });
    await phoneFrame(p,{path:resolve(dir, name+".png")});
    const current = await state();
    const currentSize=p.viewportSize();
    expect(phones).toContainEqual(currentSize);
    expect(await p.evaluate(()=>window.visualViewport?.scale??1)).toBe(1);
    log.observations.push({name, viewport:currentSize, state:current, step:log.steps.length});
    await expectNoGarbage(p,name);
    await expectNoOverflow(p,name);
    return current;
  };
  const enter = async () => {
    await tap($(".bottomnav").getByRole("button",{name:"Бой",exact:true}));
    await $(".vital-panel").waitFor();
  };
  const reload = async () => { await p.reload(); await enter(); return await snap("reopened"); };
  const doneRoll = async () => {
    const visible = $("dialog.roll[open] .sheet-footer button").last();
    if (await visible.count()) await tap(visible);
  };
  const face = (n, die=20) => p.evaluate(([n,die]) => {
    const random = crypto.getRandomValues.bind(crypto);
    let pending = true;
    crypto.getRandomValues = a => {
      if (pending && a instanceof Uint32Array && a.length === 1) {
        pending = false;
        a[0] = Math.floor((n - .5) / die * 2 ** 32);
        return a;
      }
      return random(a);
    };
  },[n,die]);
  const editor = async () => { if (!await $("#vital-amount").count()) await tap($(".vital-hp")); };
  const input = async (amount, action="Урон") => { await editor(); await $("#vital-amount").fill(String(amount)); await tap($(".vital-entry").getByText(action,{ exact:true })); };
  const rest = async (kind = "short") => { await tap("Отдых"); if (kind === "long") await tap("Продолжительный"); };
  const finish = () => tap($(".rest-modal .sheet-footer button.primary"));
  const hold = async target => {
    await target.scrollIntoViewIfNeeded();
    const r = await target.boundingBox();
    const cdp = await context.newCDPSession(p);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
    await p.waitForTimeout(600);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await cdp.detach();
  };
  try {
    await seedCharacter(p,initial);
    await enter();
    log.entry=await p.locator('script[type=module][src]').evaluateAll(nodes=>nodes.map(n=>new URL(n.src).pathname));
    await scenario({p,$,btn,text,tap,doubleTap,close,state,snap,face,reload,dialog,editor,input,rest,finish,hold,doneRoll});
    expect(errors).toEqual([]);
    log.status = "passed";
    console.log(id, "OK", log.observations.map(o=>o.name).join(" "));
  } catch (e) {
    log.status = "failed";
    process.exitCode = 1;
    log.error = String(e.stack || e);
    console.log(id, "FAILED", log.error.slice(0,630), errors.slice(0,1));
    await p.screenshot({ path:resolve(dir,"failure.png") }).catch(()=>{});
  } finally {
    await context.close();
    await writeFile(resolve(dir,"observations.json"), JSON.stringify(log,null,2));
    results.push({id,status:log.status});
  }
}

export { browser, expect, writeFile, resolve, career, hero, hp, slots, requested, results, check, output };

export const enablePhysical=async({tap,dialog})=>{
 await tap(/^к20 обычно/);await dialog().getByRole("checkbox",{name:"Физические кости"}).check();
 await tap("Готово");
};
export const submitPhysical=async({p,tap,dialog},value)=>{
 await expect(dialog()).toContainText("Физический бросок");await dialog().locator("input").first().fill(String(value));
 await p.waitForTimeout(300);await tap(/^Подтвердить/);await p.waitForTimeout(300);
};

export const gear = (baseId, rest={}) => ({uid:baseId,baseId,magicId:null,custom:null,qty:1,equipped:true,attuned:false,...rest});
export const prepared = (classId, ...ids) => ids.map(id=>({id,classId,prepared:true}));
export const action = ($,id) => $('[data-act="'+id+'"] .game-row-main').first();
export const nav = ($,name) => $(".bottomnav").getByRole("button",{name,exact:true});
export const rig = (p,...faces) => p.evaluate(faces=>{
  const random=crypto.getRandomValues.bind(crypto);
  const remaining=faces.slice();
  crypto.getRandomValues=values=>{
    if(remaining.length && values instanceof Uint32Array && values.length===1){
      const [n,d]=remaining.shift();
      values[0]=Math.floor((n-.5)/d*2**32);
      return values;
    }
    return random(values);
  };
},faces);
export const inspect = async p => console.log((await p.locator('body').innerText()).slice(0,1600));

export async function swapPrepared(ctx,old,cap) {
  const {p,tap,$,rest,finish,close,snap}=ctx;
  const book=$(".rest-book");
  const box=name=>book.getByRole("checkbox",{name:"Подготовка · "+name,exact:true});
  const query=async name=>book.getByLabel("Поиск в книге").fill(name);
  const begin=async()=>{
    await rest("long");await tap(book.locator(".rest-die"));await query(old);
    await tap(box(old));await expect($(".rest-modal .sheet-footer")).toContainText((cap-1)+"/"+cap);
  };
  await begin();await snap("draft");await close();
  const cancelled=await snap("cancelled");expect(cancelled.spells.find(s=>s.id==="detect-magic"&&s.prepared)).toBeFalsy();
  await begin();await query("Обнаружение магии");await tap(box("Обнаружение магии"));await snap("full");
  await query(old);await tap(box(old));await expect(box(old)).toHaveAttribute("aria-checked","false");
  await snap("over");await expect($(".rest-modal .sheet-footer")).toContainText(cap+"/"+cap);
  if(cap===10){await query("Лечение ран");await expect(box("Лечение ран")).toHaveCount(0);await snap("domain");}
  await finish();await tap("Готово");
}

export async function passMinutes(ctx,n) {
  const {p,tap,$,rest}=ctx;
  await rest();await tap($(".rest-clock summary"));await tap("Учесть время без отдыха");
  await p.getByLabel("Прошло минут").fill(String(n));await tap($("dialog[open]").last().getByText("Учесть время без отдыха"));
}
