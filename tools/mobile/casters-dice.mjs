// Touch tests of the actual personal sheet and its saved roll history.
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, expectNoOverflow, expectNoGarbage, watchErrors, waitRoll } from "../../e2e/helpers.ts";
import { mira } from "./profiles.mjs";
import { phones, referencePhone } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";

const baseURL=process.env.MOBILE_URL ?? "http://localhost:5174";
const root=resolve(process.env.CASTER_TEST_RESULTS ?? "test-results/mobile/dice");
const filter=process.argv.slice(2);
const report={baseURL,runs:[]};
await mkdir(root,{recursive:true});
for(const launcher of [chromium,webkit]){
  const engine=launcher.name();
  if(filter.length&&!filter.some(name=>name.startsWith(engine)))continue;
  const browser=await launcher.launch();
  try{
    for(const {width,height} of phones){
      const font=100,animate=width===referencePhone.width;
      const name=engine+"-"+width;
      if(filter.length&&!filter.includes(engine)&&!filter.includes(name))continue;
      const ctx=await browser.newContext({locale:"ru-RU",baseURL,viewport:{width,height},isMobile:true,hasTouch:true,
        reducedMotion:animate?"no-preference":"reduce",deviceScaleFactor:1});
      const page=await ctx.newPage();
      const run={name,engine,version:browser.version(),width,height,font,actions:[],frames:[],errors:watchErrors(page)};
      report.runs.push(run);
      page.setDefaultTimeout(6200);
      const loc=s=>page.locator(s);
      const button=label=>page.getByRole("button",{name:label,exact:true});
      const modal=loc("dialog[open]").last();
      const tap=async reference=>{
        const b=typeof reference==="string"?button(reference):reference;
        run.actions.push(await b.getAttribute("aria-label")||await b.innerText());
        await b.tap();
      };
      const snap=async step=>{
        await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled([...document.images].map(i=>i.decode()))});
        const filename=name+"-"+step+".png";
        await phoneFrame(page,{path:resolve(root,filename)});
        run.frames.push(filename);
        await expectNoOverflow(page,step);await expectNoGarbage(page,step);
      };
      const faces=async queue=>page.evaluate(q=>{
        const rng=crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues=a=>{
          if(a instanceof Uint32Array && a.length===1 && q.length){
            const [die,value]=q.shift();a[0]=Math.floor((value-.5)/die*2**32);return a;
          }
          return rng(a);
        };
      },queue);
      const roll=async(values,total)=>{
        const box=await waitRoll(page);
        await expect(box.locator('[data-mechanic="rolled-die"]')).toHaveCount(values.length);
        await expect(box.locator(".die-num")).toHaveText(values.map(String));
        await expect(box.locator(".total")).toHaveText(String(total));
        return box;
      };
      const history=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("dnd-sheet-v1")).state.history);
      try{
        await seedCharacter(page,mira);
        run.entry=await page.evaluate(percent=>{
          document.documentElement.style.fontSize=percent+"%";
          return [...document.scripts].find(s=>s.type==="module"&&s.src&&!s.src.includes("@vite"))?.src;
        },font);
        await tap("Кубы");
        const quick=loc('[data-mechanic="roll-die"]');
        await expect(quick).toHaveCount(8);
        await snap("tray");
        run.buttons=await quick.evaluateAll(nodes=>nodes.map(node=>{
          const {width,height,top}=node.getBoundingClientRect();
          return {label:node.getAttribute("aria-label"),width,height,top};
        }));
        expect(run.buttons.every(({width,height})=>width>=44&&height>=44)).toBe(true);
        expect(new Set(run.buttons.map(button=>button.top)).size).toBe(2);
        const dice=[4,6,8,10,12,20,100];
        for(const sides of dice){
          const ctl=button("к"+sides);
          const art=ctl.locator("[data-art]");
          if(sides!==100)await expect(art).toHaveCount(1);
          await faces([[sides,sides]]);
          await tap(ctl);
          if(sides===4&&animate){
            await expect(loc('.roll [data-state="rolling"] [data-mechanic="rolled-die"]')).toBeVisible();
            await expect(button("Готово")).toBeDisabled();
            await snap("rolling");
          }
          const box=await roll([sides],sides);
          await expect(box.locator(".die")).toHaveAttribute("data-sides",String(sides));
          await expect(box.locator(".roll-critical")).toHaveCount(0);
          if(sides===4||sides===100)await snap("d"+sides);
          await tap("Готово");
          if(sides===4)await page.getByLabel("Анимация бросков").uncheck();
        }
        await faces([[6,1],[6,4],[6,5],[6,6]]);
        await tap("4к6");await roll([1,4,5,6],16);await snap("four");await tap("Готово");
        const input=page.getByLabel("Формула броска");
        await input.fill("101к6");await tap("Бросить");
        await expect(input).toHaveAttribute("aria-invalid","true");
        await expect(input).toHaveAccessibleDescription("Не больше 100 кубов за один бросок");
        await snap("invalid");expect(await history()).toHaveLength(8);
        await input.fill("2к8 - 1к4 + 3");
        await expect(input).toHaveAttribute("aria-invalid","false");
        await faces([[8,4],[8,7],[4,3]]);await input.press("Enter");
        await roll([4,7,"−3"],11);await snap("signed");await tap("Готово");
        await expect(input).toBeFocused();expect(await history()).toHaveLength(9);
        await tap(modal.locator(".sheet-close"));await page.waitForTimeout(300);
        for(const [mode,kept]of [["С преимуществом",18],["С помехой",4]]){
          await tap("к20 обычно");await tap(mode);await faces([[20,4],[20,18]]);
          await tap(loc('[data-score="ability"]').filter({hasText:"ИНТ"}).first());
          const result=await roll([4,18],kept+4);
          await expect(result.locator(".die:not(.dropped)")).toHaveAttribute("data-face",String(kept));
          await expect(result.locator(".die.dropped")).toHaveAttribute("aria-description","Не учитывается");
          await snap(kept===18?"advantage":"disadvantage");await tap("Готово");
          await expect(loc(".mode-btn")).toHaveText("к20 обычно");
        }
        const check=loc('[data-score="check"]').first();
        await tap(check.locator(".main-info"));await expect(modal.locator(".breakdown")).toBeVisible();await snap("breakdown");
        await tap(modal.locator(".sheet-close"));
        const bonus=Number((await check.locator('[data-mechanic="modifier"]').innerText()).replace("−","-"));
        await faces([[20,12]]);await tap(check.locator(".main-check"));await roll([12],12+bonus);
        await snap("check");await tap("Готово");
        await tap(loc(".bottomnav").getByRole("button",{name:"Бой",exact:true}));
        const bolt=loc('[data-kind="spell"] > .game-row-main:has([data-art="spell:fire-bolt"])').first();
        const cast=async(value)=>{
          await tap(bolt);await faces([[20,value],[10,6],[10,3],[10,8],[10,9]]);
          await tap("Наложить и бросить к20");return roll([value],value+7);
        };
        const failed=await cast(1);
        await expect(failed.locator(".die.fumble")).toHaveCount(1);await expect(failed.locator(".hit")).toHaveCount(0);
        await snap("fumble");await tap("Промах");expect(await history()).toHaveLength(13);
        await tap("Завершить ход");await tap("Следующий ход");
        const critical=await cast(20);
        await expect(critical.locator(".die.crit")).toHaveCount(1);
        await expect(critical.locator(".hit")).toContainText("Крит");await snap("critical");
        await tap(critical.locator(".hit"));await roll([6,3,8,9],26);await snap("damage");await tap("Готово");
        await page.reload();const saved=await history();
        expect(saved).toHaveLength(15);expect(saved[0].total).toBe(26);
        expect(saved[1].crit).toBe(true);expect(saved[2].fumble).toBe(true);
        run.saved=saved.map(r=>({label:r.label,total:r.total,faces:r.faces,crit:r.crit,fumble:r.fumble}));
        expect(run.errors).toEqual([]);
        run.status="passed";console.log(name,run.frames.length,"OK");
      }catch(e){
        run.message=String(e.stack||e);
        run.status="failed";process.exitCode=1;
        console.error(name,run.message.slice(0,520));
        await page.screenshot({path:resolve(root,name+"-failure.png")}).catch(()=>{});
      }finally{
        await ctx.close();
        await writeFile(resolve(root,"observations.json"),JSON.stringify(report,null,2)+"\n");
      }
    }
  } finally{await browser.close()}
}
