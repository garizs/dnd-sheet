// Verify legibility without assuming the browser's default font metrics.
import { phoneFrame } from "./frame.mjs";
import { phones, smallest } from "./viewports.mjs";
import { browserBuild, verifyGameplay } from "./gameplay-build.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { resolve } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { seedCharacter, expectNoOverflow } from "../../e2e/helpers.ts";
import { mira } from "./profiles.mjs";

const baseURL=process.env.MOBILE_URL || "http://127.0.0.1:5374";
const path=resolve("test-results/mobile/gameplay/type");
const evidence=[];
await mkdir(path,{recursive:true});
for(const driver of [webkit,chromium]){
  const browser=await driver.launch({executablePath:driver===chromium ? process.env.CHROMIUM_PATH : undefined});
  try{
    for(const viewport of phones){
      const {width,height}=viewport;
      const page=await browser.newPage({baseURL,viewport,screen:viewport,hasTouch:true,isMobile:true,reducedMotion:"reduce"});
      await seedCharacter(page,mira);
      await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
      await page.locator(".vital-initiative").waitFor();
      try {
        const name=driver.name()+"-"+width+"x"+height+"-100";
        const buttons=await page.locator(".vital-actions button").evaluateAll(async elements=>{
          await document.fonts.ready;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          return elements.map(el=>{
            const box=el.getBoundingClientRect();
            const range=document.createRange();
            range.selectNodeContents([...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim()));
            return {title:range.toString(),x:box.left,y:box.top,w:box.width,h:box.height,lines:range.getClientRects().length};
          });
        });
        const actual=await page.evaluate(()=>({
          width:innerWidth,height:innerHeight,scale:100*(visualViewport?.scale??1),
          fontSize:getComputedStyle(document.documentElement).fontSize,
        }));
        expect(actual).toMatchObject({width,height,scale:100});
        const sample={name,engine:driver.name(),baseURL,browser:browser.version(),...await browserBuild(page),...actual,buttons};
        verifyGameplay(sample);
        evidence.push(sample);
        await phoneFrame(page,{path:resolve(path,name+".png")});
        await expectNoOverflow(page,name);
        console.log(name,buttons.map(b=>[b.title,b.lines,b.y,b.h]));
        expect(buttons.map(b=>b.lines)).toEqual([1,1,1]);
        expect(buttons[1].y).toBe(buttons[2].y);
        expect(buttons[0].y===buttons[1].y).toBe(width>smallest.width);
        for(const button of buttons)expect(Math.min(button.h,button.w)).toBeGreaterThanOrEqual(43.99);
      } finally { await page.close(); }
    }
  }finally{await browser.close();}
}
expect(new Set(evidence.map(x=>x.name)).size).toBe(phones.length*2);
await writeFile(resolve(path,"checks.json"),JSON.stringify(evidence,null,2));
