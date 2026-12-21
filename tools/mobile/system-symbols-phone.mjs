// Actual UI on isolated mobile browser storage. The development server deliberately
// skips service workers. An installed production build must pass again offline.
import { chromium, expect, webkit } from "@playwright/test";
import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { closeSheet, seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { systemSymbols, systemGlyphs } from "../../src/ui/library/symbolRegistry.ts";
import { mira } from "./profiles.mjs";
import { routes } from "./classRouteFixtures.mjs";
import { phoneFrame } from "./frame.mjs";
import { smallest, largest } from "./viewports.mjs";
import { browserBuild, verifyGameplay } from "./gameplay-build.mjs";

const baseURL=process.env.MOBILE_URL??"http://127.0.0.1:5174";
const root="test-results/mobile/system-symbols";
const records=[], errors=[];
const engines={chromium,webkit};
const run=process.env.SYMBOL_ENGINES?.split(",")??["chromium","webkit"];
const keys=new Set([...Object.keys(systemSymbols),...Object.keys(systemGlyphs)]);
const rogue=routes.find(([c])=>c.classes[0].classId==="rogue")[0];
const unique=values=>[...new Set(values)].sort();
const result={baseURL,records,errors};
const installLimit=120000;

async function checkPhone(engine,viewport) {
  const name=engine+"-"+viewport.width+"x"+viewport.height;
  const browser=await engines[engine].launch(engine==="chromium"?{executablePath:process.env.CHROMIUM_PATH||undefined}:{});
  const context=await browser.newContext({baseURL,viewport,screen:viewport,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"});
  const page=await context.newPage();
  const browserErrors=watchErrors(page), frames=[];
  const folder=root+"/"+name;
  mkdirSync(folder,{recursive:true});
  const record={name,engine,baseURL,...viewport,browser:browser.version(),frames};
  records.push(record);
  const button=(name)=>page.getByRole("button",{name,exact:true});
  const icon=id=>page.locator('[data-system-symbol="system:'+id+'"]');
  const tab=async name=>page.locator(".bottomnav").getByRole("button",{name,exact:true}).tap();
  page.setDefaultTimeout(12000);
  async function frame(step,...expected) {
    console.log(name,step);
    for(const name of expected)await expect(icon(name).last()).toBeVisible();
    const file="system-symbols/"+name+"/"+step+".png";
    const actual=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scale:100*(visualViewport?.scale??1)}));
    assert.deepEqual(actual,{...viewport,scale:100},step);
    await phoneFrame(page,{path:"test-results/mobile/"+file,animations:"disabled"});
    const geometry=JSON.parse(readFileSync("test-results/mobile/geometry/samples/"+file+".json","utf8"));
    assert.deepEqual(geometry.issues,[],step+" controls");
    const marks=await page.evaluate(()=>{
      const scope=Array.from(document.querySelectorAll("dialog[open]")).at(-1)??document.body;
      return [...scope.querySelectorAll("[data-system-symbol]")].map(el=>{
        const {width,height,left,right}=el.getBoundingClientRect(),key=el.dataset.systemSymbol;
        const rect=el.closest("button")?.getBoundingClientRect();
        return {key,tag:el.localName,hidden:el.getAttribute("aria-hidden"),width,height,
          stroke:el.getAttribute("stroke-width"),text:el.localName==="svg"?undefined:el.textContent,
          inside:!rect || left>=rect.left-1&&right<=rect.right+1};
      }).filter(item=>item.width||item.height);
    });
    frames.push({step,file,...actual,sha256:geometry.sha256,marks});
    for(const mark of marks) {
      assert(keys.has(mark.key),"Unknown "+mark.key);
      assert.equal(mark.hidden,"true");
      assert(mark.inside,step+" "+mark.key+" exceeds its button");
      assert(mark.width>0 && mark.height>0,mark.key);
      if(mark.tag==="svg") {
        assert(Object.hasOwn(systemSymbols,mark.key),mark.key);
        assert(Math.abs(mark.width-mark.height)<=1,step+" "+mark.key+" is not square: "+mark.width+"×"+mark.height);
      } else assert.equal(mark.text,systemGlyphs[mark.key].symbol);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,step);
  }
  try {
    // Watch the transient loading icon from the first render. A fast install
    // can replace it before page.goto returns.
    const observer=await page.addInitScript(()=>{
      const observed=new Set();
      new MutationObserver(()=>{
        for(const node of document.querySelectorAll(".offline-state [data-system-symbol]")) {
          if(node.getBoundingClientRect().width>0)observed.add(node.getAttribute("data-system-symbol"));
        }
      }).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:["data-system-symbol"]});
      window.observedOfflineIcons=observed;
    });
    await page.goto("/");
    await observer.dispose();
    await expect(button("+ Новый персонаж")).toBeVisible();
    Object.assign(record, await browserBuild(page));
    verifyGameplay(record);
    record.script=record.modules[0];
    record.production=/assets\/index-/.test(record.script);
    if(record.production) {
      const start=performance.now();
      try {
        await expect(icon("cloud-check")).toBeVisible({timeout:installLimit});
      } finally {
        record.installWaitMs=Math.round(performance.now()-start);
      }
      record.installation=await page.evaluate(()=>Array.from(window.observedOfflineIcons));
      assert.deepEqual(record.installation,["system:cloud-download","system:cloud-check"]);
      await page.reload();
      assert(await page.evaluate(()=>!!navigator.serviceWorker.controller),"No controlling worker");
      await context.setOffline(true);
      await page.reload();
      assert(await page.evaluate(()=>!!navigator.serviceWorker.controller),"No active worker");
      record.offline=true;
    }
    await frame("start","palette","file-check","download",...record.production?["cloud-check"]:[]);
    await seedCharacter(page,{...mira,vitals:{cast:1,effects:[{id:"web",remaining:60,slot:2,classId:"wizard",cast:1,concentration:true,target:"other"}]}});
    await frame("wizard","dots-vertical","dice-5","user","notes","sparkles");
    await button("Меню").tap();
    await frame("menu","edit","level-up","duplicate","close","download","file-download","file-check");
    await button("Оформление").tap();
    await frame("appearance","device-desktop","sun","moon");
    await button("Светлая").tap();
    await expect(button("Светлая")).toHaveAttribute("aria-pressed","true");
    await frame("light","sun");
    await button("Кремовый").tap();
    await frame("tint","check");
    await closeSheet(page);
    await tab("Заметки");
    await button("Искать в заметках").tap();
    await frame("search","lucide-search","lucide-x");
    await tab("Бой");
    await button("Отдых").tap();
    await frame("rest","coffee","moon","hourglass");
    await closeSheet(page);
    await tab("Магия");
    await page.locator('[data-kind="spell"] > .game-row-main:has([data-art="spell:fly"])').first().tap();
    await button("К применению").tap();
    await frame("replace","alert-triangle","book");
    await closeSheet(page);
    await seedCharacter(page,{...rogue,id:"symbol-rogue"});
    await tab("Бой");
    await page.getByRole("button",{name:/Метнуть кинжал/i}).tap();
    await frame("weapon","sword");
    assert.deepEqual(browserErrors,[]);
    record.keys=unique([...(record.installation??[]),...frames.flatMap(f=>f.marks.map(m=>m.key))]);
  } catch(error) {
    errors.push({name,message:String(error),browserErrors});
    throw error;
  } finally {
    await context.close();
    await browser.close();
    writeFileSync(root+"/phones.json",JSON.stringify(result,null,2)+"\n");
  }
}
if(process.argv.includes("--retry-install")) {
  // Retry one failed installation in an entirely new process and context.
  // Keep the first failure. Do not merge builds or retry later UI failures.
  const previous=JSON.parse(readFileSync(root+"/phones.json","utf8"));
  assert.equal(previous.baseURL,baseURL);
  assert.equal(previous.errors.length,1);
  const [error]=previous.errors;
  assert.match(error.message,/system:cloud-check/);
  assert(error.message.includes("Timeout: "+installLimit+"ms"));
  const failed=previous.records.find(record=>record.name===error.name);
  assert(failed?.production && !failed.offline && failed.frames.length===0);
  for(const record of previous.records) {
    verifyGameplay(record);
    if(record===failed)continue;
    assert(record.offline && record.frames.length===10);
    records.push(record);
  }
  result.installRetries=[...(previous.installRetries??[]),{failed,error,limitMs:installLimit}];
  const viewport=[smallest,largest].find(v=>v.width===failed.width&&v.height===failed.height);
  assert(viewport);
  const remaining=new Set(run.flatMap(engine=>[smallest,largest].map(v=>engine+"-"+v.width+"x"+v.height)));
  for(const record of records)assert(remaining.delete(record.name));
  assert.deepEqual([...remaining],[failed.name]);
  await checkPhone(failed.engine,viewport);
  console.log("Retry",failed.name,"cloud-check",records.at(-1).installWaitMs,"ms");
} else {
  for(const engine of run)for(const viewport of [smallest,largest])await checkPhone(engine,viewport);
}
console.log("System symbols observed",records.map(r=>[r.name,r.keys.length]));
