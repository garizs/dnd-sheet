import { phoneFrame } from "./frame.mjs";
import { phone } from "./viewports.mjs";
import { strict as assert } from "node:assert";
import { chromium } from "@playwright/test";
import { seedCharacter } from "../../e2e/helpers.ts";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const baseURL = process.env.MOBILE_URL || process.env.BASE_URL || "http://127.0.0.1:5374";
const root = resolve(process.env.MARTIAL_PROBE ? "test-results/mobile/martial-probe" : "test-results/mobile/martial");
export async function suite(cases, viewport=phone(430)) {
  await mkdir(root, {recursive:true});
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const requested = process.argv.slice(2);
  for (const [name,test] of Object.entries(cases)) {
    if (requested.length && !requested.includes(name)) continue;
    const errors = [], checks = [], screenshots = [];
    const assets = new Set();
    const dest = resolve(root,name);
    await mkdir(dest,{recursive:true});
    const page = await browser.newPage({
      baseURL, viewport, isMobile:true,hasTouch:true,locale:"ru-RU",deviceScaleFactor:1,
      reducedMotion:"reduce",recordVideo:{dir:dest,size:viewport},
    });
    page.setDefaultTimeout(6800);
    page.setDefaultNavigationTimeout(35000);
    page.on("pageerror", e => errors.push(e.message));
    page.on("response", response => {
      const url = new URL(response.url());
      if (url.origin === new URL(baseURL).origin && /^\/assets\/index-[^/]+\.(js|css)$/.test(url.pathname) && response.ok())
        assets.add(url.pathname.split("/").pop());
    });
    page.on("console", msg => {
      if(msg.type() === "error" && !msg.text().startsWith("Failed to load resource")) errors.push(msg.text().slice(0,250));
    });
    const button = (name,scope = page) => scope.getByRole("button",{name,exact:typeof name === "string"});
    const tap = async(name,scope = page) => button(name,scope).first().tap();
    const nav = async label => {
      await page.locator(".bottomnav button",{hasText:label}).tap();
      await page.waitForTimeout(145);
    };
    const dialog = page.locator("dialog[open]").last();
    const close = async () => {
      await dialog.locator(".sheet-close").tap();
      await page.waitForTimeout(150);
    };
    const ability = key => page.locator('[data-ability="' + key + '"]').first();
    const action = key => page.locator('[data-act="' + key + '"]').first();
    const hero = () => page.evaluate(() => {
      const {state} = JSON.parse(localStorage.getItem("dnd-sheet-v1"));
      return state.chars[state.currentId];
    });
    const shot = async (title) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.allSettled([...document.images].filter(x=>x.loading!=="lazy").map(x=>x.decode()));
      });
      await page.waitForTimeout(190);
      assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight,getComputedStyle(document.documentElement).fontSize]),
        [viewport.width,viewport.height,"16px"],title+" viewport");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false, title+" overflow");
      const filename = title + ".png";
      const missingArt = await page.locator("[data-art-error]:visible").evaluateAll(els=>els.map(x=>x.dataset.art));
      screenshots.push({filename,missingArt});
      await phoneFrame(page,{path:resolve(dest,filename)});
    };
    const face = async (value,sides) => page.evaluate(([value,sides]) => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = x => {
        if (x instanceof Uint32Array && x.length === 1) {
          x[0] = Math.floor((value - .5) / sides * 2 ** 32);
          return x;
        }
        return random(x);
      };
    },[value,sides]);
    const seed = async c => {
      await seedCharacter(page,c);
      await page.locator(".bottomnav").waitFor();
    };
    const note = (message,details) => checks.push({message,details});
    const hold = async locator => {
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
      await page.mouse.down();
      await page.waitForTimeout(610);
      await page.mouse.up();
    };
    try {
      await test({page,seed,face,dialog,button,tap,nav,close,ability,action,hero,shot,hold,note});
      if (process.env.MARTIAL_BUNDLE) assert(assets.has(process.env.MARTIAL_BUNDLE), "Сценарий не загрузил ожидаемую сборку");
      if (process.env.MARTIAL_CSS) assert(assets.has(process.env.MARTIAL_CSS), "Сценарий не загрузил ожидаемые стили");
      assert.deepEqual(errors,[],"browser errors");
      console.log("PASS",name,"missing images", [...new Set(screenshots.flatMap(x=>x.missingArt))].join(" "));
    } catch(e) {
      console.error("FAIL",name,e.message,errors);
      console.error((await page.locator("body").innerText().catch(()=>"")).slice(-850));
      await page.screenshot({path:resolve(dest,"error.png")}).catch(()=>{});
      errors.push(String(e));
      process.exitCode=1;
    } finally {
      const video = page.video();
      await page.close();
      await video.saveAs(resolve(dest,"run.webm"));
      await video.delete();
      const {width,height}=page.viewportSize();
      await writeFile(resolve(dest,"evidence.json"),JSON.stringify({name,assets:[...assets],viewport:width+" × "+height,font:100,screenshots,checks,errors},null,2));
    }
  }
  await browser.close();
}
