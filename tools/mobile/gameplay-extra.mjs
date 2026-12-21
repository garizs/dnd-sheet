// Additional mobile checks invoked by the gameplay-evidence.mjs audit.
// Run all groups or pass narrow, roll, gestures or repeat to retry a group.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, webkit, expect } from "@playwright/test";
import { seedCharacter, expectNoOverflow, watchErrors } from "../../e2e/helpers.ts";
import { browserBuild, verifyGameplay } from "./gameplay-build.mjs";
import { phoneFrame } from "./frame.mjs";
import { smallest, referencePhone, largest } from "./viewports.mjs";
import { leo } from "./profiles.mjs";
import { ada } from "./gearart-ada.mjs";
import { current } from "./gearart-run.mjs";
import { pathChecks } from "./gameplay-paths.mjs";

const baseURL=process.env.MOBILE_URL;
assert(baseURL && process.env.MOBILE_BUILD && process.env.MOBILE_SHA,"Specify MOBILE_URL, MOBILE_BUILD and MOBILE_SHA");

async function capture(page,options) {
  const actual=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scale:100*visualViewport.scale}));
  const build=await browserBuild(page);
  verifyGameplay({name:options.path,baseURL,...actual,...build});
  assert.deepEqual(actual,{...page.viewportSize(),scale:100});
  return phoneFrame(page,options);
}

async function narrow() {
  const out='test-results/mobile/gameplay-extra/narrow-'+smallest.width+'x'+smallest.height;
  await mkdir(out,{recursive:true}); const data=[];
  for(const driver of [chromium,webkit]){
   const browser=await driver.launch({executablePath:driver===chromium?process.env.CHROMIUM_PATH:undefined});
   try{
   const page=await browser.newPage({baseURL,viewport:smallest,screen:smallest,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
   page.setDefaultTimeout(8000);
   await seedCharacter(page,leo);
   await page.locator('.bottomnav').getByRole('button',{name:'Бой',exact:true}).tap();

   const snap=async(name,selector)=>{
     const row=page.locator(selector).first(); await row.waitFor();
     await row.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
     await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
     await capture(page,{animations:'disabled',path:out+'/'+driver.name()+'-'+smallest.width+'x'+smallest.height+'-'+name+'.png'});
     await expectNoOverflow(page,name);
     const item=await row.evaluate(e=>{
       const parts=[e,...e.querySelectorAll('button,.game-row-price,.game-row-title,.game-row-main,.game-row-copy,[data-effect],.mechanic-line,.game-row')];
       const clips=parts.filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2);
       const title=e.querySelector('.sheet-title h2'), range=e.querySelector('[data-fact="range"]');
       const metrics={};
       if(title) {
         const node=title.firstChild,first=node.textContent.split(" ")[0];
         const txt=document.createRange(); txt.setStart(node,0); txt.setEnd(node, first.length);
         metrics.font=getComputedStyle(title).fontSize;metrics.first=first;metrics.lines=txt.getClientRects().length;
       }
       if(range) {
         const txt=document.createRange(); txt.selectNodeContents(range.lastChild);
         const rc=txt.getClientRects()[0],svg=range.querySelector('svg').getBoundingClientRect();
         metrics.flex=getComputedStyle(range).flexWrap;
         metrics.sameLine=svg.bottom>=rc.top && svg.top<=rc.bottom;
       }
       return {...metrics,h:e.getBoundingClientRect().height,w:e.getBoundingClientRect().width,clips:clips.map(el=>[el.className,el.clientWidth,el.scrollWidth])};
     });
     assert.deepEqual(item.clips,[]);
     assert.equal(item.sameLine,true);
     if(name==='info')assert.equal(item.lines,1);
     console.log(driver.name(),name,item);
     data.push({engine:driver.name(),name,...item});
   };
   const main='[data-attack="psy"]';
   await snap('weapon',main);

   await page.locator(main+' .game-row-info').first().tap();
   await snap('info','dialog[open]');
   await page.locator('dialog[open] .sheet-close').last().tap();
   await page.close();
   }finally{await browser.close()}
  }
  await writeFile(out+'/narrow.json',JSON.stringify(data,null,2));
}

async function roll() {
  const out='test-results/mobile/gameplay-extra/roll-title';
  await mkdir(out,{recursive:true});
  const proof=[];
  const metrics=async(page,name,hasInfo)=>{
    const roll=page.locator("dialog.roll[open]");
    await expect(roll.locator(".sheet-title h2")).toHaveText("Психический кинжал");
    await expect(roll.locator(".sheet-title .sheet-subtitle")).toHaveText(hasInfo?"На попадание":"Урон");
    await expect(roll.locator(".sheet-title .roll-info")).toHaveCount(hasInfo?1:0);
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    const sizes=await roll.evaluate(el=>{
      const rect=s=>el.querySelector(s)?.getBoundingClientRect().toJSON();
      return {entry:document.querySelector("script[type=module][src]").src,font:getComputedStyle(document.documentElement).fontSize,stacked:el.hasAttribute('data-stacked'),caption:rect(".sheet-caption"),title:rect(".sheet-title h2"),close:rect(".sheet-title .sheet-close"),info:rect(".sheet-title .roll-info")};
    });
    const collision=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+.1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.1;
    const record={name,...sizes};
    proof.push(record);
    await capture(page,{animations:'disabled',path:out+'/'+name+'.png'});
    await writeFile(out+'/checks.json',JSON.stringify(proof,null,2));
    await expectNoOverflow(page,name);
    expect(sizes.entry).toBe(new URL((await browserBuild(page)).modules[0],baseURL).href);
    expect(sizes.font).toBe('16px');
    if(hasInfo)expect(collision(sizes.close,sizes.info)).toBe(false);
    for(const box of [sizes.close,sizes.info].filter(Boolean)){
      expect(collision(box,sizes.title)).toBe(false);
      expect(Math.min(box.width,box.height)).toBeGreaterThanOrEqual(43.99);
    }
    console.log(name,sizes.font,sizes.stacked,'OK');
  };
  for(const driver of [chromium,webkit]){
    const browser=await driver.launch({executablePath:driver===chromium?process.env.CHROMIUM_PATH:undefined});
    try{for(const {width,height} of [smallest,referencePhone,largest]){
      const name=[driver.name(),width+'x'+height,100].join('-');
      const page=await browser.newPage({baseURL,viewport:{width,height},screen:{width,height},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
      page.setDefaultTimeout(8000);
      await seedCharacter(page,leo);
      await page.locator('.bottomnav').getByRole("button",{name:"Бой",exact:true}).tap();
      await page.evaluate(()=>{
        const old=crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues=a=>a instanceof Uint32Array && a.length===1?a.fill(Math.floor(.51*2**32)):old(a);
      });
      await page.locator('[data-attack="psy"] .game-row-main').tap();
      await expect(page.locator('.roll .total')).toHaveText('17');
      await metrics(page,name+'-hit',true);
      await page.locator('.roll .roll-info').tap();
      await expect(page.locator('dialog[open]')).toHaveCount(2);
      await page.locator('dialog[open] .sheet-close').last().tap();
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await expect(page.locator('.roll .total')).toHaveText('17');
      await page.locator('.roll .hit').tap();
      await expect(page.locator('.roll .total')).toHaveText('19');
      await metrics(page,name+'-damage',false);
      await page.locator('.roll .sheet-close').tap();
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await page.close();
    }
    if(driver===chromium){

      await pathChecks(async(name,ids,actor,procedure)=>{
        if(name!=='path-arcane-archer') return;
        const page=await browser.newPage({baseURL,viewport:referencePhone,screen:referencePhone,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
        page.setDefaultTimeout(8000);
        await seedCharacter(page,actor);
        const loc=selector=>page.locator(selector);
        const btn=name=>page.getByRole('button',{name,exact:typeof name==='string'});
        const tap=target=>(typeof target==='string'?loc(target):target).tap();
        await tap(loc('.bottomnav').getByRole('button',{name:'Бой',exact:true}));
        const done=new Error('measured');
        const snap=async tag=>{
          if(tag!=='choices')return;
          const chip=btn('Фокусы ×');
          await expect(chip).toBeVisible();
          const geometry=await chip.boundingBox();
          await capture(page,{animations:'disabled',path:out+'/archer.png'});
          expect(Math.min(geometry.width,geometry.height)).toBeGreaterThanOrEqual(43.99);
          await tap(chip);await expect(chip).toHaveCount(0);
          await tap(btn('Выбрать · Фокусы')); await expect(chip).toBeVisible();
          const entry=await page.locator('script[type=module][src]').first().getAttribute('src');
          await writeFile(out+'/archer.json',JSON.stringify({entry,geometry,removed:true,reselected:true}));
          console.log(name,geometry,entry);
          throw done;
        };
        try{await procedure({page,tap,btn,loc,snap});}
        catch(e){if(e!==done)throw e}
        finally{await page.close();}
      });
    }
    }finally{await browser.close()}
  }
}

async function gestures() {
  // Queue a real viewport movement on either side of pointerdown in a single
  // frame. Synthetic pointer events give a deterministic ordering. Each gesture
  // is followed by an independent, trusted browser touch in the live sheet.

  const folder="test-results/mobile/gameplay-extra/gesture-order";
  await mkdir(folder,{recursive:true});
  const runs=[];
  for(const [name,engine] of [["chromium",chromium],["webkit",webkit]]){
    const browser=await engine.launch({executablePath:engine===chromium?process.env.CHROMIUM_PATH:undefined});
    try{
      for(const before of [true,false])for(const hold of [false,true]){
        const {width,height}=smallest;
        const page=await browser.newPage({viewport:{width,height},screen:{width,height},isMobile:true,hasTouch:true,
          locale:"ru-RU",reducedMotion:"reduce",baseURL,serviceWorkers:"block"});
        const id=[name,width+'x'+height,before?"before":"during",hold?"hold":"tap"].join("-");
        const errors=watchErrors(page);
        const row=page.locator('[data-attack="psy"] .game-row-main');
        const dialog=page.locator("dialog[open]");
        try {
          await seedCharacter(page,leo);
          await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
          await expect(row).toBeVisible();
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
            await capture(page,{path:folder+"/"+path,animations:"disabled"});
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
  const passed=runs.length===8&&runs.every(r=>r.passed);
  await writeFile(folder+"/summary.json",JSON.stringify({passed,runs},null,2)+"\n");
  assert.ok(passed,"Событие прокрутки изменило действие");
}

async function repeat() {
  const out='test-results/mobile/gameplay-extra/repeat';
  await mkdir(out,{recursive:true});
  const data=[];
  for(const driver of [chromium,webkit]){
   const browser=await driver.launch({executablePath:driver===chromium?process.env.CHROMIUM_PATH:undefined});
   try{
   for(const [oath,id] of [["glory","glory-living-legend"],["watchers","watchers-mortal-bulwark"]]){
     const name=driver.name()+'-'+smallest.width+'x'+smallest.height+'-'+oath;
     const page=await browser.newPage({baseURL,viewport:smallest,screen:smallest,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
     page.setDefaultTimeout(9000);
     await seedCharacter(page,ada(oath,20,{used:{[id]:1},slotsUsed:[0,0,0,0,1,0,0,0,0]}));
     const combat=page.locator('.bottomnav').getByRole('button',{name:'Бой',exact:true});
     await combat.tap();

     const trigger=page.locator('[data-act="'+id+'"] .game-row-main').first();
     const dialog=page.getByRole("dialog").last();
     const slot=dialog.locator('button[data-mechanic=slot-choice]').filter({has:page.locator('[data-source="ordinary"][data-level="5"]')});
     const apply=dialog.getByRole('button',{name:'Применить',exact:true});
     const snap=async label=>{
       await capture(page,{animations:'disabled',path:out+'/'+name+'-'+label+'.png'});
       await expectNoOverflow(page,name+'-'+label);
       const s=await current(page);
       const entry=await page.locator('script[type=module][src]').first().getAttribute('src');
       expect(entry).toBe((await browserBuild(page)).modules[0]);
       data.push({name,label,entry,used:s.used[id],slotsUsed:s.slotsUsed,turn:s.turn,active:s.vitals?.features?.find(f=>f.id===id)});
       await writeFile(out+'/checks.json',JSON.stringify(data,null,2));
       return s;
     };
     try{
       for(const step of ['draft','confirm']){
         await trigger.tap();
         await expect(apply).toBeDisabled();
         await expect(slot).toHaveAttribute('aria-pressed','false');
         await slot.tap();
         await expect(slot).toHaveAttribute('aria-pressed','true');
         await expect(slot.locator('.slot-price')).toHaveAttribute('data-mode','preview');
         await expect(apply).toBeEnabled();
         const s=await snap(step);
         expect(s.slotsUsed[4]).toBe(1);expect(s.used[id]).toBe(1);
         if(step==='draft'){
            await dialog.locator('.sheet-close').tap();await expect(dialog).toHaveCount(0);
            const c=await snap('closed');expect(c.slotsUsed[4]).toBe(1);expect(c.turn).toEqual(s.turn);
         }else{
            await apply.tap();await expect(dialog).toHaveCount(0);await page.reload();await combat.tap();
            const r=await snap('paid');
            expect(r.used[id]).toBe(1);expect(r.slotsUsed).toEqual([0,0,0,0,2,0,0,0,0]);
            expect(r.vitals.features.find(f=>f.id===id).remaining).toBe(60);
         }
       }
       console.log(name,'OK');
     }catch(e){await capture(page,{animations:'disabled',path:out+'/'+name+'-failure.png'});throw e}
     finally{await page.close()}
   }
   }finally{await browser.close()}
  }
}

const groups={narrow,roll,gestures,repeat};
const requested=process.argv.slice(2);
for(const name of requested.length?requested:Object.keys(groups)) {
  assert(Object.hasOwn(groups,name),"Unknown group "+name);
  console.log("gameplay-extra",name);
  await groups[name]();
}
