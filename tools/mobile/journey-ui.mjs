// Execute from the project root against the normal Vite or preview server.
// node tools/mobile/journey-sheet.mjs [scenario name ...]
import { phone, referencePhone } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { seedCharacter, expectNoOverflow, expectNoGarbage } from "../../e2e/helpers.ts";

const root = resolve(process.env.MOBILE_TEST_ROOT || "test-results/mobile","journey");
const baseURL = process.env.MOBILE_URL || "http://127.0.0.1:5374";
const version = execFileSync("git", ["rev-parse", "--short", "HEAD"], {encoding:"utf8"}).trim();

export async function runCases(cases) {
  const selection = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH || undefined });
  for (const [name, [ids, initial, procedure]] of Object.entries(cases)) {
    if (selection.length && !selection.includes(name) && !ids.some(id => selection.includes(id))) continue;
    const dest = resolve(root, name);
    await mkdir(dest, {recursive:true});
    const profile=name.match(/^phone-.+-(\d+)-100$/);
    const viewport=profile ? phone(Number(profile[1])) : referencePhone;
    const record = process.env.RECORD_VIDEO ? {recordVideo:{dir:dest,size:viewport}} : {};
    const context = await browser.newContext({ baseURL, viewport,
      isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce", ...record });
    // A dev hot-reload from another editor must not dismiss a modal during a recorded tap.
    await context.routeWebSocket(/^ws:\/\/(?:127\.0\.0\.1|localhost):\d+\/\?token=/, () => {});
    const p = await context.newPage();
    p.setDefaultTimeout(7000);
    p.setDefaultNavigationTimeout(28000);
    const log = {name, ids, version, browser:browser.version(), profile:initial?.name, classes:initial?.classes, actions:[], observations:[], errors:[]};
    p.on("pageerror", e => log.errors.push(e.message));
    p.on("console", m => { if (m.type() === "error") log.errors.push(m.text().slice(0,260)); });
    const loc = s => p.locator(s);
    const button = (name, scope=p) => scope.getByRole("button", {name,exact:typeof name === "string"}).first();
    const tap = async(target, title) => {
      const el = typeof target === "string" || target instanceof RegExp ? button(target) : target;
      log.actions.push(title || await el.getAttribute("aria-label") || (await el.innerText()).slice(0,100));
      await el.tap();
    };
    const nav = async label => {
      const control = button(label,loc(".bottomnav"));
      await tap(control);
      await expect(control).toHaveAttribute("aria-current","page");
    };
    const hold = async (target, scroll=false) => {
      await target.evaluate(el => el.scrollIntoView({block:"center"}));
      await p.waitForTimeout(140);
      const box = await target.boundingBox();
      const x = box.x + box.width/2, y = box.y + box.height/2;
      const cdp = await context.newCDPSession(p);
      const touch = (type,y) => cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
      log.actions.push((scroll?"Прокрутка при удержании · ":"Удержание · ") + (await target.innerText()).slice(0,65));
      await touch("touchStart",y);
      if (scroll) { await touch("touchMove",y-36); await p.waitForTimeout(70); await touch("touchMove",y-90); }
      await p.waitForTimeout(540);
      await touch("touchEnd",y);
      await cdp.detach();
    };
    const dialog = loc("dialog[open]").last();
    const state = () => p.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1"))?.state);
    const hero = async () => { const s=await state(); return s.chars[s.currentId]; };
    const close = async () => {
      const panel = await dialog.elementHandle();
      await tap(dialog.locator(".sheet-close"),"Закрыть");
      await panel.waitForElementState("hidden");
      // Two successive close buttons can share a position. Separate deliberate
      // taps past the 270 ms guard against hitting the newly exposed control.
      await p.waitForTimeout(310);
    };
    const seed = async character => {
      await seedCharacter(p,character);
      await p.locator(".main-tab, .wiz-step-title").first().waitFor();
      log.actions.push("Открыт профиль · " + character.name);
    };
    const dismiss = async () => {
      for (let i=0; i<2 && await button("Понятно",loc(".main-tab")).count(); i++) await tap(button("Понятно",loc(".main-tab")));
    };
    const shot = async (tag,note,extra) => {
      await p.evaluate(async () => {
        await document.fonts.ready;
        await Promise.allSettled([...document.images].filter(img=>img.getBoundingClientRect().y<innerHeight).map(img=>img.decode()));
      });
      const missing = await loc("[data-art-error]").evaluateAll(els => els.filter(el=>el.getBoundingClientRect().height).map(el=>el.getAttribute('data-art')));
      const file = tag + ".png";
      await phoneFrame(p,{path:resolve(dest,file)});
      const assets=await p.evaluate(()=>({
        bundle:document.querySelector("script[src*='assets/index-']")?.getAttribute("src"),
        stylesheet:document.querySelector("link[rel=stylesheet][href*='assets/index-']")?.getAttribute("href"),
      }));
      const sheet = await state();
      const ch = sheet?.chars[sheet?.currentId];
      expect(p.viewportSize()).toEqual(phone(p.viewportSize().width));
      const text=await p.evaluate(()=>getComputedStyle(document.documentElement).fontSize);
      expect(text).toBe('16px');
      log.observations.push({tag, note, file, ...assets, text, size:p.viewportSize(), action:log.actions.length, missing, extra,
        state:ch && {id:ch.id, created:ch.created, classes:ch.classes, base:ch.base, hp:ch.hp, slotsUsed:ch.slotsUsed,
          pactUsed:ch.pactUsed, used:ch.used, concentration:ch.concentration,
          spells:ch.spells, choices:ch.choices, notes:ch.notes, story:ch.story,
          inventory:ch.inventory.map(i=>[i.uid,i.baseId,i.equipped,i.notes]), gp:ch.money.gp,
          history:sheet.history?.slice(0,4)}});
      await expectNoOverflow(p,tag);
      await expectNoGarbage(p,tag);
    };
    // Only the next physical source of random faces is prescribed by the case.
    // The application still owns its d20 rules, timers and arithmetic.
    const faces = (sides,...rolls) => p.evaluate(({sides,rolls}) => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = a => {
        if (a instanceof Uint32Array && a.length === 1 && rolls.length) {
          a[0] = Math.floor((rolls.shift()-.5) / sides * 2**32);
          if (!rolls.length) crypto.getRandomValues = random;
          return a;
        }
        return random(a);
      };
    }, {sides,rolls});
    const menu = async name => { if (await button("Скрыть",loc(".notice")).count()) await tap(button("Скрыть",loc(".notice"))); await tap("Меню"); await tap(button(name,dialog)); };
    const edit = () => menu(/Редактировать/);
    const up = () => menu(/Повысить уровень/);
    const reload = async () => {
      log.actions.push("Перезапуск");
      await p.reload();
      await loc(".main-tab, .wiz-step-title").first().waitFor();
    };
    const check = (value, details) => { expect(value).toBeTruthy(); log.actions.push(details); };
    try {
      if (initial) await seed(initial);
      else await p.goto("/");
      await procedure({ p,loc,tap,button,nav,dialog,close,shot,state,hero,dismiss,seed,faces,hold,edit,up,reload,check,log });
      expect(log.errors).toEqual([]);
      const missing = [...new Set(log.observations.flatMap(x=>x.missing))];
      log.status = missing.length ? "missing-art" : "passed";
      console.log(name,log.status,ids.join(" "),missing.slice(0,6).join(" "));
    } catch (error) {
      log.status = "failed";
      log.error = String(error.stack || error);
      console.error(name,log.error.slice(0,660),log.errors.slice(0,2));
      console.error((await loc("body").innerText().catch(()=>"")).slice(-310));
      await p.screenshot({path:resolve(dest,"failure.png")}).catch(()=>{});
      process.exitCode=1;
    } finally {
      const video = p.video();
      await context.close();
      if (video) {
        await video.saveAs(resolve(dest,"run.webm"));
        await video.delete();
      }
      await writeFile(resolve(dest,"observations.json"),JSON.stringify(log,null,2));
    }
  }
  await browser.close();
}
