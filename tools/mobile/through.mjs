// A quick second tap may fall on an unrelated ability underneath a modal.
import { setTimeout as pause } from "node:timers/promises";
import { phoneFrame } from "./frame.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { ranger } from "./equipment-cases.mjs";
import { seedCharacter } from "../../e2e/helpers.ts";

const iva=ranger();
iva.hp.current=38;
iva.inventory=iva.inventory.filter(i=>i.uid!=="dagger");
iva.inventory.find(i=>i.uid==="arrow").qty=20;
iva.spells[3].id="pass-without-trace";
iva.choices["favored-enemy-1-type"]=["Драконы"];
iva.choices["natural-explorer-1-terrain-type"]=["Лес"];
const viewport={width:430,height:932};
const out=resolve("test-results/mobile/through"), rows=[];
await mkdir(out,{recursive:true});
for(const launcher of [chromium,webkit]) {
  const name=launcher.name();
  const driver=await launcher.launch(name==="chromium"?{executablePath:process.env.CHROMIUM_PATH||undefined}:{});
  const context=await driver.newContext({baseURL:process.env.MOBILE_URL||"http://localhost:5174",
    viewport,screen:viewport,deviceScaleFactor:1,locale:"ru-RU",isMobile:true,hasTouch:true,reducedMotion:"reduce"});
  const page=await context.newPage();
  page.setDefaultTimeout(7600);
  page.on("pageerror",e=>trace.errors.push(e.message));
  const trace={engine:name+" "+driver.version(),viewport,steps:[],errors:[]};
  const evidence=["through/"+name+".json"];
  const btn=n=>page.getByRole("button",{name:n,exact:typeof n==="string"});
  const dialog=page.locator("dialog[open]");
  const snap=async tag=>{
    const state=await page.evaluate(()=>{
      const s=JSON.parse(localStorage.getItem("dnd-sheet-v1")).state,c=s.chars[s.currentId];
      return {slots:c.slotsUsed,turn:c.turn,history:s.history,used:c.used,concentration:c.concentration,
        target:c.vitals?.effects.find(e=>e.id==="hunters-mark")?.targetName,events:window.touches};
    });
    trace.steps.push({tag,...state});
    const file=name+"-"+tag+".png";
    await phoneFrame(page,{path:resolve(out,file)});evidence.push("through/"+file);
    return state;
  };
  try{
    await page.addInitScript(()=>{
      window.touches=[];
      for(const type of ["pointerdown","click"])window.addEventListener(type,e=>{
        window.touches.push({type,x:Math.round(e.clientX),y:Math.round(e.clientY),at:e.timeStamp,
          label:e.target.closest("button")?.innerText.slice(0,70),pointer:e.pointerType});
      },true);
    });
    await seedCharacter(page,iva);
    await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
    await page.getByText("Метка охотника",{exact:true}).first().tap();
    await dialog.getByPlaceholder("Имя или метка").fill("Огр");
    const confirm=dialog.getByRole("button",{name:/Наложить «/});
    await confirm.scrollIntoViewIfNeeded();
    const before=await snap("before");
    const b=await confirm.boundingBox();
    const x=Math.floor(b.x+b.width/2),y=Math.floor(b.y+b.height/2);
    // Queue the second contact without waiting for the sheet to finish rendering.
    await Promise.all([
      page.touchscreen.tap(x,y),
      pause(85).then(()=>page.touchscreen.tap(x+3,y+1)),
    ]);
    await expect(dialog).toHaveCount(0);
    const after=await snap("after");
    assert.equal(after.slots[0],before.slots[0]+1);
    assert.equal(after.turn.bonus,"Метка охотника");
    assert.ok(!after.turn.action);
    assert.equal(after.concentration,"hunters-mark");
    assert.equal(after.target,"Огр");
    assert.deepEqual(after.history,before.history);
    const taps=after.events.slice(before.events.length).filter(e=>e.type==="pointerdown");
    assert.equal(taps.length,2);assert.ok(taps.every(e=>e.pointer==="touch"));
    trace.interval=taps[1].at-taps[0].at;
    assert.ok(trace.interval>0&&trace.interval<270,"Нужно два быстрых касания");
    await btn("Отдых").tap();
    await expect(dialog).toHaveCount(1);
    const other=await snap("rest");
    assert.deepEqual(other.slots,after.slots);
    await dialog.locator(".sheet-close").tap();
    await page.reload();
    await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
    const end=await snap("reopened");
    assert.deepEqual(end.slots,after.slots);
    assert.equal(end.target,"Огр");
    assert.deepEqual(end.turn,after.turn);
    assert.equal(trace.errors.length,0);
    console.log(trace.engine,trace.interval.toFixed(1),taps.map(x=>x.label),"OK");
  } catch(e){
    trace.errors.push(e.message.slice(0,370));
    console.error(name,e.message.slice(0,350),e.stack.split("\n").find(l=>l.includes("through.mjs")));
    process.exitCode=1;
  } finally{
    await driver.close();
    await writeFile(resolve(out,name+".json"),JSON.stringify(trace,null,2)+"\n");
    rows.push({id:"ranger-01",status:trace.errors.length?"ошибка":"подтверждено",hero:"Ива, охотник 5",viewport:"430×932",
      engine:trace.engine,script:"tools/mobile/through.mjs",evidence,checks:["ui","action","rules"],
      steps:["Наложить «Метку охотника» на огра двумя быстрыми касаниями в одной точке. Открыть и закрыть отдых, обновить лист."],
      result:trace.errors.length?trace.errors.join(" "):"Два касания с интервалом "+Math.round(trace.interval)+" мс. Потрачены только одна I и бонус. Действие свободно, цель сохранена. Повторный вход не изменил расход."});
  }
}
await writeFile(resolve(out,"ledger.json"),JSON.stringify(rows,null,2)+"\n");
