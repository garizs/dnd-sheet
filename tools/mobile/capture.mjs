import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { seedCharacter } from "../../e2e/helpers.ts";
import { leo, mira, bard, warlock, thea } from "./profiles.mjs";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
const dest=resolve(process.argv[2]??"test-results/mobile");
await mkdir(dest,{recursive:true});
const server=await (await createServer({server:{host:"127.0.0.1",port:0,open:false}})).listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
try{
  const page=await browser.newPage({baseURL:"http://127.0.0.1:"+server.httpServer.address().port, viewport:{width:430,height:932},isMobile:true,hasTouch:true,reducedMotion:"reduce",locale:"ru-RU"});
  page.setDefaultTimeout(6000);
  page.on("pageerror",e=>console.error(e.message));
  for (const [id,profile] of Object.entries({leo,mira,bard,warlock,thea})){
    if (process.argv[3] && !process.argv.slice(3).includes(id))continue;
    await seedCharacter(page,profile);
    const tabs=page.locator(".bottomnav button");
    await tabs.first().waitFor();
    for(let i=0;i<await tabs.count();i++){
      const button=tabs.nth(i), title=await button.innerText();
      await button.tap();
      await page.waitForTimeout(180);
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.allSettled([...document.images].filter(x=>x.loading!=="lazy"||x.getBoundingClientRect().top<innerHeight).map(x=>x.decode()));
      });
      await page.screenshot({path:resolve(dest,id+"-"+title.trim()+".png")});
      console.log(id,title.trim(), (await page.locator("body").innerText()).slice(0,90).replaceAll("\n"," "));
    }
  }
} finally {await browser.close();await server.close();}
