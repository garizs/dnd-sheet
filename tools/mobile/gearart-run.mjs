// From the project root with a personal build in dist, run gearart-data.mjs,
// gearart-paladin.mjs, gearart-late.mjs and then gearart-ledger.mjs with Node.
// GEAR_BUILD may point to a separate personal build in a shared workspace.
import { referencePhone, phones } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { preview } from "vite";
import { seedCharacter } from "../../e2e/helpers.ts";

export const destination = resolve(process.env.GEAR_REPORT ?? "test-results/mobile/gearart");
export const key = "dnd-sheet-v1";
export const state = page => page.evaluate(k => JSON.parse(localStorage.getItem(k))?.state, key);
export const current = async page => {
  const s = await state(page);
  return s.chars[s.currentId];
};
export async function setup(page, heroes, selected = heroes[0].id) {
  // Previous modal dismissals move the Back stack. Re-entering at the same
  // URL in the middle of that navigation can accidentally reuse the old hero.
  if (page.url() !== "about:blank") await page.goto("about:blank");
  await seedCharacter(page, heroes[0]);
  const installed=await current(page);
  assert.equal(installed.id,heroes[0].id);
  assert.deepEqual(installed.classes,heroes[0].classes);
  if (heroes.length===1 && selected===heroes[0].id) return;
  // Assemble extra synthetic heroes before the app under test loads its store.
  await page.evaluate(({key, heroes, selected}) => {
    const saved = JSON.parse(localStorage.getItem(key));
    const template = Object.values(saved.state.chars)[0];
    for (const hero of heroes.slice(1)) {
      saved.state.chars[hero.id] = {
        ...template, inventory: [], notes: "", used: {}, spells: [], asi: {}, choices: {},
        concentration: null, concentrationSlot: undefined, slotsUsed: Array(9).fill(0), ...hero,
      };
    }
    saved.state.currentId = selected;
    localStorage.setItem(key, JSON.stringify(saved));
  }, {key, heroes, selected});
  await page.reload();
}
export const upload = async (button, data, filename = "герой.json") => {
  const chooser = button.page().waitForEvent("filechooser");
  await button.tap();
  await (await chooser).setFiles({
    name: filename, mimeType: filename.endsWith(".txt") ? "text/plain" : "application/json",
    buffer: Buffer.from(typeof data === "string" ? data : JSON.stringify(data)),
  });
};
export const download = async button => {
  const event = button.page().waitForEvent("download");
  await button.tap();
  return JSON.parse(await readFile(await (await event).path(), "utf8"));
};
export const button = (owner, name) => owner.getByRole("button", {name, exact:typeof name === "string"});
export const tab = (page, name) => button(page.locator(".bottomnav"),name).tap();
async function hideNotification(page) {
  const notice = button(page, "Скрыть");
  if (await notice.isVisible()) await notice.tap();
}
export async function menu(page) { await hideNotification(page); await button(page,"Меню").tap(); }
export async function list(page) { await hideNotification(page); await button(page,/К списку/).first().tap(); }
export const close = page => button(page.getByRole("dialog").last(), "Закрыть").first().tap();
export async function run(scenarios, {root = process.env.GEAR_BUILD || "dist"} = {}) {
  await mkdir(destination,{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  const port = Number(process.env.GEAR_PORT);
  const server = port ? null : await preview({build:{outDir:resolve(root)}, preview:{host:"127.0.0.1",port:0,open:false}});
  const baseURL = (port===5174 ? "http://localhost:" : "http://127.0.0.1:") + (port || server.httpServer.address().port);
  const sha = execFileSync("git", ["rev-parse","HEAD"], {encoding:"utf8"}).trim();
  const requested = process.argv.slice(2);
  const ids = requested.length ? requested : Object.keys(scenarios);
  const build = port ? "dev" : (await readFile(resolve(root,"index.html"), "utf8")).match(/assets\/index-[\w-]+\.js/)?.[0];
  try {
    for (const id of ids) {
      assert(scenarios[id], "Нет сценария " + id);
      const report = {id, sha, build, browser:"Chromium " + browser.version(), inputs:"synthetic",
        screens:[], observations:[], started:new Date().toISOString()};
      const context = await browser.newContext({baseURL,viewport:referencePhone,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"});
      context.setDefaultTimeout(12000);
      const errors = [];
      context.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
      const phone = await context.newPage();
      const get = id => phone.getByTestId(id);
      const record = (action, outcome) => report.observations.push({action,outcome});
      const capture = async (step, page = phone) => {
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.allSettled([...document.images].filter(x => x.getBoundingClientRect().top < innerHeight).map(x => x.decode()));
        });
        const file = id + "-" + step + ".png";
        await phoneFrame(page,{path:resolve(destination,file), animations:"disabled"});
        const viewport = page.viewportSize();
        assert(phones.some(p=>p.width===viewport.width && p.height===viewport.height), "Неизвестный профиль телефона");
        assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),"16px");
        report.screens.push({file,...viewport,scale:100});
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), "Горизонтальная прокрутка " + step);
      };
      try {
        await scenarios[id]({page:phone, context, get, record, capture});
        assert.deepEqual(errors,[]);
        report.status="checked";
        console.log("OK",id,report.screens.length);
      } catch (error) {
        report.status="open";
        report.problem=error.message.split("\n")[0].slice(0,300).replace(/\d{4,}/g,"…");
        console.error("OPEN",id, report.problem, error.stack.split("\n").find(x=>x.includes("gearart-") && x.includes(":")));
        if (process.env.GEAR_DEBUG) {
          console.error(error.stack.slice(0,800),errors.slice(0,3));
          await capture("failed").catch(()=>{});
        }
        process.exitCode=1;
      } finally {
        await Promise.all(browser.contexts().map(c=>c.close()));
        await writeFile(resolve(destination,id+".json"),JSON.stringify(report,null,2)+"\n");
      }
    }
  } finally { await browser.close(); await server?.close(); }
}
