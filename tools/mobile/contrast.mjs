// A gradient is not a solid panel. Measure the pixels behind rendered text at
// multiple positions on each visible line, including system settings and tints.
import { smallest, referencePhone } from "./viewports.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";
import assert from "node:assert/strict";
import { seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { leo, mira, thea } from "./profiles.mjs";
import { phoneFrame } from "./frame.mjs";

const baseURL=process.env.MOBILE_URL||"http://localhost:4173";
const dry=process.argv.includes("--probe");
const quick=process.argv.includes("--quick");
const folder=dry?"test-results/contrast-probe":"test-results/mobile/contrast";
await mkdir(folder,{recursive:true});
const report={screens:[],errors:[],issues:[],checked:0};
function brightness(rgb) {
  const [r,g,b]=rgb.map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}
function measure() {
  const root=[...document.querySelectorAll("dialog[open]")].at(-1)||document.body;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  const rgba=c=>{
    ctx.clearRect(0,0,1,1);ctx.fillStyle=c;ctx.fillRect(0,0,1,1);
    return Array.from(ctx.getImageData(0,0,1,1).data);
  };
  const list=[];
  while(walker.nextNode()){
    const n=walker.currentNode,el=n.parentElement;
    if(!n.data.trim()||!el||el.closest("style,script,option,svg,.sr-only,.mechanic-voice,[hidden],[inert]"))continue;
    // Unusable controls may be muted. The amount remaining and its source
    // still convey information, even if payment itself is impossible.
    const blocked=!!el.closest(":disabled,[aria-disabled=true]");
    if(blocked&&!el.closest(".slot-price"))continue;
    const s=getComputedStyle(el);
    if(s.visibility!=="visible"||!el.getClientRects().length)continue;
    let alpha=1;
    for(let p=el;p;p=p.parentElement)alpha*=Number(getComputedStyle(p).opacity);
    if(!alpha)continue;
    const color=rgba(s.color);
    const range=document.createRange();range.selectNodeContents(n);
    for(const r of range.getClientRects()){
      const left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),y=Math.floor((r.top+r.bottom)/2);
      if(y<0||y>=innerHeight||right-left<2)continue;
      const xs=[.075,.5,.925].map(q=>Math.floor(left+q*(right-left))).filter(x=>{
        const target=document.elementFromPoint(x,y);
        // A clipped line can sit below the dialog, over its own backdrop.
        return target && (el===target||el.contains(target));
      });
      if(!xs.length)continue;
      const size=parseFloat(s.fontSize),large=size>=24||size>=56/3&&Number(s.fontWeight)>=700;
      list.push({text:n.data.trim().slice(0,68),tag:el.className||el.tagName,blocked,
        area:el.closest(".sheet-title")?"title":el.closest(".sheet-footer")?"footer":"body",
        color:color.slice(0,3),alpha:alpha*color[3]/255,xs,y,target:large?3:4.5});
    }
  }
  // Symbols: compare a check to the filled square below it, and the double
  // outline of an empty pact slot to the actual background inside the outline.
  for(const icon of root.querySelectorAll('.rest-slots [aria-pressed=true] svg,.slot-square[data-pact][data-empty]')){
    const r=icon.getBoundingClientRect(),empty=icon.classList.contains("slot-square");
    const x=Math.floor(r.left+r.width/2),y=Math.floor(r.top+r.height/2);
    const target=document.elementFromPoint(x,y);
    if(!target||!icon.contains(target)&&!target.contains(icon))continue;
    const s=getComputedStyle(icon),color=rgba(empty?s.borderTopColor:s.color);
    list.push({text:empty?"Пустая ячейка Договора":"Отметка восстановления",tag:empty?"pact":"recovery",
      area:"symbol",target:3,color:color.slice(0,3),alpha:color[3]/255,xs:[x],y});
  }
  return {list,bundle:document.querySelector('script[src*="assets/index-"]')?.getAttribute("src"),
    theme:document.documentElement.dataset.theme,tint:document.documentElement.hasAttribute("data-tinted")?
      document.documentElement.style.getPropertyValue("--tint"):null};
}
async function capture(page,id) {
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  });
  const file=id+".png";
  const image=await phoneFrame(page,{path:folder+"/"+file,animations:"disabled"});
  const {list,...details}=await page.evaluate(measure);
  assert.ok(list.length,id);
  // Keep geometry, gradients and element backgrounds. Only the glyphs are
  // made transparent on this second, unsaved pass.
  const background=await page.screenshot({animations:"disabled",style:"*{-webkit-text-fill-color:transparent!important;text-shadow:none!important}.rest-slots svg{visibility:hidden!important}"});
  const {data,info}=await sharp(background).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,page.viewportSize().width);
  assert.equal(info.channels,3);
  const record={id,file:"contrast/"+file,sha256:createHash("sha256").update(image).digest("hex"),...details,lines:[]};
  for(const {xs,y,alpha,...part} of list){
    const samples=xs.map(x=>{
      const start=3*(info.width*y+x);
      const bg=Array.from(data.subarray(start,start+3));
      const a=brightness(part.color.map((fg,i)=>fg*alpha+bg[i]*(1-alpha))),b=brightness(bg);
      return {x,y,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    });
    const worst=samples.sort((a,b)=>a.ratio-b.ratio)[0];
    const line={...part,...worst};
    record.lines.push(line);
    if(worst.ratio<part.target)report.issues.push({id,...line});
    report.checked+=samples.length;
  }
  report.screens.push(record);
  return record;
}

async function run(browser,engine,kind,theme,colorScheme="light",tint=null) {
  const viewport=colorScheme==="light" ? smallest : referencePhone;
  const page=await browser.newPage({baseURL,viewport,screen:viewport,colorScheme,deviceScaleFactor:1,
    isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"});
  page.setDefaultTimeout(30000);
  const errors=watchErrors(page);
  const btn=(name,scope=page)=>scope.getByRole("button",{name,exact:true});
  const modal=page.locator("dialog[open]").last();
  const id=[engine,kind,tint||theme,colorScheme].join("-").replace("#","custom-");
  const snap=key=>capture(page,id+"-"+key);
  const close=async()=>{
    await modal.locator(".sheet-close").tap();
    await page.waitForFunction(()=>!document.querySelector("dialog[open]")&&!history.state?.__sheetLayer);
  };
  try {
    await seedCharacter(page,kind==="fire"?mira:kind==="pact"?{...thea,pactUsed:2,slotsUsed:[4,3,2,0,0,0,0,0,0]}:leo);
    await btn("Меню").tap();await btn("Оформление",modal).tap();
    if(tint?.startsWith("#"))await modal.locator('input[type=color]').fill(tint);
    else await btn(tint||theme,modal).tap();
    await btn("Готово",modal).tap();
    await page.waitForFunction(()=>!document.querySelector("dialog[open]")&&!history.state?.__sheetLayer);
    const expected=theme==="Система"?colorScheme:theme==="Тёмная"?"dark":"light";
    await expect(page.locator("html")).toHaveAttribute("data-theme",expected);
    if(tint)await expect(page.locator("html")).toHaveAttribute("data-tinted","");
    const open=async name=>{
      const tab=btn(name,page.locator(".bottomnav"));await tab.tap();
      await expect(tab).toHaveAttribute("aria-current","page");
    };
    if(kind==="weapon"){
      await open("Вещи");
      if(!tint)await snap("inventory");
      for(const uid of ["psy","cloak"]){
        await page.locator('[data-gear-uid="'+uid+'"] .game-row-main').first().tap();
        await expect(modal.locator(".sheet-title")).toBeVisible();
        const entry=await snap(uid);
        assert.ok(entry.lines.some(l=>l.area==="title" && l.tag==="H2"));
        assert.ok(entry.lines.some(l=>l.area==="title" && l.tag!=="H2"));
        if(uid==="cloak")assert.ok(entry.lines.some(l=>l.tag==="item-rarity"));
        await close();
      }
      if(tint)return;
      await open("Бой");await snap("combat");
      await btn("Об атаке · Психический кинжал").tap();await snap("read");await close();
      await page.locator(".vital-hp").first().tap();
      await page.locator("#vital-amount").fill("-1");
      await btn("Урон",page.locator(".vital-entry")).tap();
      await page.locator(".vital-editor [role=alert]").scrollIntoViewIfNeeded();
      const entry=await snap("error");
      assert.ok(entry.lines.some(l=>l.text.includes("положительное")),id);
    }else if(kind==="fire"){
      await open("Бой");await btn("III").tap();
      await page.locator('[data-spell-level] .game-row').filter({has:page.locator('[data-art="spell:fireball"]')}).first().locator(".game-row-main").tap();
      await snap("spell");await close();
      await btn("Отдых").tap();
      await btn("I · ячейка 1",modal).tap();
      const icon=modal.locator('.rest-slots [aria-pressed=true] svg');
      await expect(icon).toBeVisible();
      const entry=await snap("recovery");
      assert.ok(entry.lines.some(l=>l.tag==="recovery"),id);
    }else{
      await open("Бой");
      const slot=page.locator(".slot-square[data-pact][data-empty]").first();
      await expect(slot).toBeVisible();
      await slot.evaluate(el=>el.scrollIntoView({block:"center"}));
      const stock=await snap("combat");
      assert.ok(stock.lines.some(l=>l.tag==="pact"),id);
      await btn("I").tap();
      await page.locator('[data-spell-level] .game-row').filter({has:page.locator('[data-art="spell:healing-word"]')}).first().locator(".game-row-main").tap();
      const entry=await snap("empty");
      assert.ok(entry.lines.some(l=>l.blocked && l.text.includes("Договор")),id);
      assert.ok(entry.lines.some(l=>l.blocked && l.text.includes("Обычная")),id);
    }
  }finally{
    report.errors.push(...errors);
    await page.close();
  }
}
for(const [name,engine] of [["chromium",chromium],["webkit",webkit]]){
  const browser=await engine.launch();
  try{
    for(const scheme of ["light","dark"]) {
      for(const kind of ["weapon","fire","pact"])await run(browser,name,kind,"Система",scheme);
      if(quick)break;
      await run(browser,name,"weapon",scheme==="dark"?"Тёмная":"Светлая",scheme);
    }
    if(!quick)for(const tint of ["Кремовый","Песочный","Бежевый","Пудровый","Персиковый","Айвори","#000000","#ffffff","#0000ff"])
      await run(browser,name,"weapon","Тёмная","dark",tint);
  }finally{
    await browser.close();
    report.passed=!report.errors.length&&!report.issues.length;
    await writeFile(folder+"/summary.json",JSON.stringify(report,null,2)+"\n");
    console.log(name,report.screens.length,report.checked,report.errors.length,report.issues.length);
  }
  if(quick)break;
}
if(!report.passed){console.error(report.errors,report.issues.slice(0,3));process.exitCode=1;}
