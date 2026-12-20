// Geometry of touch controls in the actual player interface. Check the active
// modal alone when the rest of the DOM is inert. Visual icons can be smaller.
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, expectNoGarbage } from "../../e2e/helpers.ts";
import {leo,mira,thea,bard,warlock} from "./profiles.mjs";
import assert from "node:assert/strict";

const root=resolve("test-results/mobile/targets");
const url=process.env.MOBILE_URL??"http://localhost:5174";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
await mkdir(root,{recursive:true});
const records=[],issues=[];
const heroes={leo,mira:{...mira,inventory:leo.inventory,notes:leo.notes},thea,bard,warlock};
const subsets=process.argv.slice(2);
const actions=[["КД",/^КД /],["Состояния",/^Состояния$/],["Отдых",/^Отдых$/],
  ["Показатели",/^Показатели магии$/],["Шар",/^Огненный шар\s/],["Кинжал",/^Психический кинжал\s/],
  ["Настройка",/^Настройка 1\/3/],["Деньги",/^Опыт и деньги$/],["Правка",/^Изменить$/],
  ["Эффекты",/^Мастер воплощения/],["Книга",/^Подготовка$/],["Ци",/^Отражение снарядов/]];
for(const [name,h] of Object.entries(heroes))for(const [width,height,scale] of [[320,640,100],[430,932,100],[320,640,200]]) {
  const id=[name,width,scale].join("-");
  if(subsets.length&&!subsets.some(k=>id.includes(k)))continue;
  const viewport={width,height};
  const p=await browser.newPage({isMobile:true,hasTouch:true,baseURL:url,screen:viewport,viewport,reducedMotion:"reduce",
    locale:"ru-RU",deviceScaleFactor:1});
  p.setDefaultTimeout(6000);
  const results={id,engine:"Chromium "+browser.version(),hero:h.name,viewport,scale,steps:[],errors:[]};
  records.push(results);
  p.on("pageerror",e=>results.errors.push(e.message));
  const nav=p.locator(".bottomnav"),modal=p.locator("dialog[open]"),content=p.locator(".content");
  async function scan(tag) {
    await expectNoGarbage(p,tag);
    const data=await p.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const scope=[...document.querySelectorAll("dialog[open]")].at(-1)??document;
      const nodes=scope.querySelectorAll('button,summary,[role="button"],a[href],input:not([type="hidden"]),select,textarea,[role="checkbox"]');
      let count=0;
      const failures=[];
      for(const node of nodes) {
        if(!node.checkVisibility({visibilityProperty:true})||node.closest("[inert]"))continue;
        const c=node.getBoundingClientRect();
        if(c.width<1||c.height<1)continue;
        const label=node.labels?.[0];
        const rect=label?.contains(node)?label.getBoundingClientRect():c;
        const w=Math.max(c.width,rect.width),h=Math.max(c.height,rect.height);
        const text=node.getAttribute("aria-label")||label?.innerText||node.innerText||node.getAttribute("title")||node.getAttribute("placeholder")||"";
        count++;
        if(w<43.99||h<43.99)failures.push({name:text.trim().replaceAll("\n"," ").slice(0,66),
          type:node.tagName.toLowerCase(),cls:node.className,parent:node.parentElement.className,
          w:Math.round(w*10)/10,h:Math.round(h*10)/10});
      }
      return {n:count,failures,extent:document.documentElement.scrollWidth,body:innerWidth};
    });
    assert.equal(data.body,width,tag+" ширина");
    assert.ok(data.extent<=width+1,tag+" переполнение");
    assert.ok(data.n>0,tag+" нет кнопок");
    results.steps.push({tag,...data});
    for(const issue of data.failures)issues.push({id,tag,...issue});
  }
  try{
    await seedCharacter(p,h);await nav.waitFor();
    await p.evaluate(scale=>document.documentElement.style.fontSize=scale+"%",scale);
    for(const section of await nav.locator("button").all()) {
      await section.tap();await expect(section).toHaveAttribute("aria-current","page");
      const tab=(await section.innerText()).trim();
      await scan(tab);
      if(!["leo","mira"].includes(name))continue;
      for(const [title,find] of actions) {
        const open=content.getByRole("button",{name:find}).first();
        if(!await open.isVisible())continue;
        if(title==="Деньги")continue; // In-page link. The entire tab was measured above.
        await open.tap();
        await expect(modal,id+" · "+tab+" → "+title).toHaveCount(1,{timeout:1600});
        await scan(tab+" → "+title);
        await modal.locator(".sheet-close").tap();
        await expect(modal).toHaveCount(0);
      }
    }
    await p.getByRole("button",{name:"Кубы",exact:true}).tap();
    await expect(modal).toHaveCount(1);
    await scan("Кубы");
  }catch(e){results.errors.push(e.message.slice(0,260));console.error(id,e.message.slice(0,140),e.stack.split("\n").find(x=>x.includes("targets.mjs")));}
  finally{await p.context().close();}
}
await browser.close();
const filesuffix=subsets.length?"-"+subsets.join("-"):"";
const save=(k,o)=>writeFile(resolve(root,k+filesuffix+".json"),JSON.stringify(o,null,2)+"\n");
await save("metrics",records);
await save("issues",issues);
console.log("Телефоны",records.length,"экраны",records.reduce((s,r)=>s+r.steps.length,0),
 "кнопки",records.flatMap(r=>r.steps).reduce((s,r)=>s+r.n,0),"маленькие",issues.length,"ошибки",records.reduce((s,r)=>s+r.errors.length,0));
for(const [key,a] of Object.entries(Object.groupBy(issues,f=>f.type+"."+f.cls+" / "+f.parent)))
 console.log(a.length,key,a[0].w,a[0].h,a[0].name);
if(records.some(r=>r.errors.length)||issues.length)process.exitCode=1;
