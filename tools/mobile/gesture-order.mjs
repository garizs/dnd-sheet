// Queue a real viewport movement on either side of pointerdown in a single
// frame. Synthetic pointer events give a deterministic ordering. Each gesture
// is followed by an independent, trusted browser touch in the live sheet.
import {chromium,webkit,expect} from "@playwright/test";
import {seedCharacter,watchErrors} from "../../e2e/helpers.ts";
import {leo} from "./profiles.mjs";
import {phones} from "./viewports.mjs";
import {phoneFrame} from "./frame.mjs";
import {mkdir,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";

const baseURL=process.env.MOBILE_URL||"http://localhost:4173";
const args=process.argv.slice(2);
const variants=phones.filter(p=>!args.length||args.includes(String(p.width)));
assert.ok(variants.length);
const folder=(process.env.MOBILE_TEST_ROOT||"test-results/mobile")+"/gesture-order";
await mkdir(folder,{recursive:true});
const runs=[];
for(const [name,engine] of [["chromium",chromium],["webkit",webkit]]){
  const browser=await engine.launch();
  try{
    for(const {width,height} of variants)for(const before of [true,false])for(const hold of [false,true]){
      const page=await browser.newPage({viewport:{width,height},screen:{width,height},isMobile:true,hasTouch:true,
        locale:"ru-RU",reducedMotion:"reduce",baseURL,serviceWorkers:"block"});
      const id=[name,width,before?"before":"during",hold?"hold":"tap"].join("-");
      await page.routeWebSocket(/^ws:\/\/(?:127\.0\.0\.1|localhost):\d+\/\?token=/,()=>{});
      const errors=watchErrors(page);
      const row=page.locator('[data-attack="psy"] .game-row-main');
      const dialog=page.locator("dialog[open]");
      try {
        await seedCharacter(page,leo);
        await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
        await expect(row).toBeVisible();
        assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),"16px");
        const timing=await row.evaluate(async(el,{before,hold})=>{
          await document.fonts.ready;
          const frame=()=>new Promise(f=>requestAnimationFrame(f));
          el.scrollIntoView({block:"center",behavior:"instant"});
          await frame();await frame();
          const log=[];
          const mark=event=>log.push({event,ms:Math.round(performance.now()),y:scrollY,
            top:el.getBoundingClientRect().top,holding:el.hasAttribute("data-holding")});
          const record=()=>mark("scroll");
          document.addEventListener("scroll",record,true);
          mark("initial");
          if(before)scrollBy(0,4);
          const r=el.getBoundingClientRect();
          const opt={bubbles:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2,
            pointerType:"touch",button:0,isPrimary:true,pointerId:9};
          el.dispatchEvent(new PointerEvent("pointerdown",opt));mark("down");
          if(!before)scrollBy(0,4);
          await frame();await frame();mark("settled");
          if(hold)await new Promise(f=>setTimeout(f,510));
          el.dispatchEvent(new PointerEvent("pointerup",opt));
          el.dispatchEvent(new MouseEvent("click",{...opt,detail:1}));
          await frame();await frame();
          document.removeEventListener("scroll",record,true);
          return log;
        },{before,hold});
        const state=async()=>page.evaluate(()=>{
          const {state}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
          const c=state.chars[state.currentId];
          return {dialogs:document.querySelectorAll("dialog[open]").length,
            title:document.querySelector("dialog[open] h2")?.textContent,
            throws:state.history.length,ki:c.used.ki,attacks:c.turn?.attacks||0};
        });
        const initial=timing.find(m=>m.event==="initial"),down=timing.find(m=>m.event==="down"),settled=timing.find(m=>m.event==="settled");
        const first=await state();
        const files=[];
        const add=async key=>{
          const path=id+"-"+key+".png";
          await phoneFrame(page,{path:folder+"/"+path,animations:"disabled"});
          files.push("gesture-order/"+path);
        };
        await add("timing");
        if(first.dialogs) {
          if(first.throws)await dialog.locator(".miss").tap();
          else await dialog.locator(".sheet-close").tap();
          await page.waitForFunction(()=>!document.querySelector("dialog[open]")&&!history.state?.__sheetLayer);
        }
        await row.tap();
        await expect(dialog.locator(".miss")).toBeVisible();
        const next=await state();
        await add("touch");
        const expected=before&&!hold?1:0;
        const passed=timing.some(m=>m.event==="scroll")&&settled.y-initial.y===4&&down.y-initial.y===(before?4:0)&&
          down.holding&&settled.holding===before&&first.dialogs===Number(before)&&first.throws===expected&&
          first.attacks===expected&&first.ki===2&&(!before||!hold||first.title==="Психический кинжал")&&
          next.dialogs===1&&next.throws===expected+1&&next.attacks===expected+1&&next.ki===2&&!errors.length;
        runs.push({id,width,height,timing,first,next,files,errors,passed});
        console.log(id,passed,JSON.stringify(first),JSON.stringify(next));
      }finally{await page.close();}
    }
  }finally{await browser.close();}
}
const passed=runs.length===8*variants.length&&runs.every(r=>r.passed);
await writeFile(folder+(args.length?"/preview.json":"/summary.json"),JSON.stringify({passed,runs},null,2)+"\n");
assert.ok(passed,"Событие прокрутки изменило действие");
