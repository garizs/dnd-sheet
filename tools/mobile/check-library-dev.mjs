// Exercise the developer entry in the same origin as an existing personal hero.
// The exported HTML is verified separately with the network off.
import { chromium, webkit, expect } from "@playwright/test";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { seedCharacter } from "../../e2e/helpers.ts";
import { mira } from "./profiles.mjs";

const folder="test-results/mobile/library";
const key="dnd-sheet-v1";
const digest=s=>createHash("sha256").update(s).digest("hex");
const runs=[];
await mkdir(folder,{recursive:true});
const server=await createServer({
  logLevel:"error",
  // Avoid replacing a running sheet's optimized modules during this check.
  cacheDir:"node_modules/.vite-mobile-library",
  server:{host:"127.0.0.1",port:0,strictPort:true,open:false,hmr:false},
});
try {
  await server.listen();
  const baseURL=server.resolvedUrls.local[0];
  for(const engine of [chromium,webkit]) {
    const viewport=engine===chromium?{width:390,height:844}:{width:320,height:640};
    const browser=await engine.launch();
    try {
      const ctx=await browser.newContext({baseURL,isMobile:true,hasTouch:true,reducedMotion:"reduce",
        locale:"ru-RU",viewport,screen:viewport,deviceScaleFactor:1});
      const page=await ctx.newPage();
      const run={name:engine.name(),engine:browser.version(),viewport,files:[],errors:[],access:[]};
      const read=()=>page.evaluate(k=>localStorage.getItem(k),key);
      page.setDefaultTimeout(25000);
      page.on("pageerror",e=>run.errors.push(e.message));
      await seedCharacter(page,mira);
      const hero=page.getByText(mira.name,{exact:true}).first();
      await expect(hero).toBeVisible();
      const initial=await read();
      assert.equal(JSON.parse(initial).state.currentId,mira.id);
      run.before=digest(initial);
      await page.addInitScript(()=>{
        if(location.pathname!=="/library.html")return;
        window.changes=[];
        for(const method of ["getItem","setItem","removeItem","clear"]){
          const original=Storage.prototype[method];
          Storage.prototype[method]=function(...args){
            window.changes.push([method,args[0]]);
            return original.apply(this,args);
          };
        }
      });
      const modules=new Set();
      const watch=req=>{
        const path=new URL(req.url()).pathname;
        if(path.startsWith("/src/state/")||path.includes("/preview/store.ts"))modules.add(path);
      };
      page.on("request",watch);
      await page.goto("/library.html#payment");
      const stage=page.locator("[data-example]");
      await expect(stage).toHaveAttribute("data-example","payment");
      await stage.locator(".game-row-main").tap();
      const card=page.locator("dialog[open]");
      await card.locator("button:has(.slot-price[data-source=pact])").tap();
      await card.locator(".sheet-footer button.primary").tap();
      await expect(stage.locator("[data-mechanic=history]")).toContainText("Договор");
      async function capture(label){
        const file="dev-"+run.name+"-"+label+".png";
        await page.evaluate(async()=>{
          await document.fonts.ready;
          await Promise.all([...document.images].map(i=>i.decode()));
        });
        await page.screenshot({path:folder+"/"+file,fullPage:true,animations:"disabled"});
        run.files.push("library/"+file);
      }
      await capture("paid");
      const choose=page.locator('select[aria-label="Состояние"]');
      await choose.selectOption("inspiration");
      await expect(stage).toHaveAttribute("data-example","inspiration");
      await capture("source");
      await choose.selectOption("comparison");
      await expect(stage.locator("[data-mechanic=row]")).toHaveCount(4);
      await capture("comparison");
      await choose.selectOption("illustrations");
      await stage.getByRole("searchbox").fill("верблюд");
      const pair=stage.locator(".demo-art [data-art] img");
      await expect(pair).toHaveCount(2);
      await capture("camels");
      run.drawings=await pair.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("src")));
      assert.equal(new Set(run.drawings).size,2);
      for (const file of run.drawings) assert.match(file,/bg3-p\d+-[0-9a-f]{24}\.webp$/);
      run.access=await page.evaluate(()=>window.changes);
      run.modules=[...modules];
      assert.deepEqual(run.modules,["/src/library/preview/store.ts"]);
      assert.deepEqual(run.access,[]);
      page.off("request",watch);
      await page.goto("/");
      await expect(hero).toBeVisible();
      run.after=digest(await read());
      assert.equal(run.after,run.before);
      assert.deepEqual(run.errors,[]);
      runs.push(run);
      console.log(run.name,"same hero after preview",run.before===run.after,"storage calls",run.access.length);
      await ctx.close();
    }finally{await browser.close()}
  }
  await writeFile(folder+"/dev.json",JSON.stringify({passed:true,runs},null,2)+"\n");
}finally{await server.close()}
