// An ordinal in the title stays one word in inventory, in an open sheet,
// and in a matched title when searching the character's private item notes.
import { phones } from "./viewports.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { leo } from "./profiles.mjs";
import { item } from "./equipment-guide.mjs";
import { phoneFrame } from "./frame.mjs";

const baseURL=process.env.MOBILE_URL||"http://localhost:4173";
const folder=process.argv.includes("--probe")?"test-results/scroll-levels-preview":"test-results/mobile/scroll-levels";
const all=JSON.parse(await readFile("src/data/gen/magicItems.json","utf8"));
const scrolls=all.filter(m=>m.cat==="scroll"&&!m.variants.length);
assert.equal(scrolls.length,10);
const inventory=scrolls.map(m=>item(null,m.id,1,{notes:"Сверить печать"}));
await mkdir(folder,{recursive:true});
const runs=[];
async function inspect(element, expected) {
  await expect(element).toHaveText(expected);
  const result=await element.evaluate(node=>{
    const ordinal=node.querySelector(".level-ordinal");
    if(!ordinal)return null;
    const range=document.createRange();
    range.selectNodeContents(ordinal);
    const rects=[...range.getClientRects()];
    return {level:ordinal.textContent,lines:new Set(rects.map(r=>Math.round(r.top))).size,
      inside:rects.every(r=>r.left>=-1&&r.right<=innerWidth+1)};
  });
  const level=expected.match(/\d-й/u)?.[0];
  assert.deepEqual(result,level?{level,lines:1,inside:true}:null,expected);
  return result;
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  try{
    for(const viewport of phones){
      const id=engine.name()+"-"+viewport.width;
      const page=await browser.newPage({baseURL,isMobile:true,hasTouch:true,screen:viewport,viewport,
        serviceWorkers:"block",locale:"ru-RU",reducedMotion:"reduce",colorScheme:"light"});
      const run={id,viewport,scale:100,engine:browser.version(),entry:null,items:[],files:[],matches:[],errors:watchErrors(page)};
      const snap=async suffix=>{
        const file=id+"-"+suffix+".png";
        await phoneFrame(page,{path:folder+"/"+file,animations:"disabled"});
        run.files.push("scroll-levels/"+file);
      };
      const tab=name=>page.locator(".bottomnav").getByRole("button",{name,exact:true}).tap();
      const dialog=page.locator("dialog[open]").last();
      try{
        await seedCharacter(page,{...leo,inventory});
        run.entry=await page.locator("script[type=module][src]").first().getAttribute("src");
        assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight,visualViewport.scale]),[viewport.width,viewport.height,1]);
        await tab("Вещи");
        await page.evaluate(()=>document.fonts.ready);
        for(const m of scrolls){
          const row=page.locator('[data-gear-uid="'+m.id+'"] .game-row-main');
          await row.scrollIntoViewIfNeeded();
          const list=await inspect(row.locator(".game-row-title"),m.name);
          if(m.id==="spell-scroll-2nd")await snap("list");
          await row.tap();
          await expect(dialog).toHaveAccessibleName(m.name);
          const card=await inspect(dialog.locator("h2").first(),m.name);
          run.items.push({id:m.id,list,card});
          if(m.id==="spell-scroll-2nd")await snap("title");
          await dialog.locator(".sheet-close").tap();
          await expect(dialog).toHaveCount(0);
          await page.waitForFunction(()=>!history.state?.__sheetLayer);
          await page.waitForTimeout(310);
        }
        await tab("Заметки");
        await page.getByRole("button",{name:"Искать в заметках"}).tap();
        for(const query of ["2","2-й","(2-й уровень)"]){
          await page.getByRole("searchbox").fill(query);
          const found=page.locator(".item-note .game-row-title");
          await expect(found).toHaveCount(1);
          await found.scrollIntoViewIfNeeded();
          const title=scrolls.find(s=>s.id==="spell-scroll-2nd").name;
          const marked=(await found.locator("mark").allTextContents()).join("");
          assert.equal(marked,query);
          run.matches.push({query,result:await inspect(found,title)});
          await snap("search-"+run.matches.length);
        }
        assert.deepEqual(run.errors,[]);
        runs.push(run);
        console.log(id,run.items.length,run.matches.length,run.files.length);
      }finally{await page.close()}
    }
  }finally{await browser.close()}
}
assert.equal(runs.length,phones.length*2);
await writeFile(folder+"/summary.json",JSON.stringify({passed:true,runs},null,2)+"\n");
