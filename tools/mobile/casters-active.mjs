// RC19 regression. The main pass uses a real touch sequence. A second, separate
// check inspects the :active style via CDP because mobile Chromium can defer it until release.
import {chromium,expect} from "@playwright/test";
import {mkdir, writeFile, readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import {strict as assert} from "node:assert";
import {phoneFrame} from "./frame.mjs";
import {referencePhone} from "./viewports.mjs";
import {seedCharacter, watchErrors, expectNoOverflow} from "../../e2e/helpers.ts";
import {mira,thea} from "./profiles.mjs";

const baseURL=process.env.MOBILE_URL??"http://localhost:5174",sha=process.env.MOBILE_SHA;
const fileBase="slots-active-430",dir=resolve(process.env.CASTER_TEST_RESULTS??"test-results/mobile/casters");
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined}), ctx=await browser.newContext({baseURL,isMobile:true,hasTouch:true,locale:"ru-RU",viewport:referencePhone,deviceScaleFactor:1,reducedMotion:"reduce"});
const page=await ctx.newPage();
const cdp=await ctx.newCDPSession(page);
const profile={...mira,id:"careful",name:"Нара",base:thea.base,classes:[{classId:"sorcerer",subclassId:"draconic",level:5,hpRolls:[]}],
  hp:{current:31,temp:0,maxOverride:null},spells:["fire-bolt","light","mage-hand","ray-of-frost","minor-illusion","shield","magic-missile","web","scorching-ray","fireball","fly"].map(id=>({id,classId:"sorcerer",prepared:true})),
  used:{"sorcery-points":1}, asi:{"sorcerer:4":{kind:"feat",featId:"metamagic-adept"}},
  choices:{"dragon-ancestor":["dragon-ancestor-red---fire-damage"],"metamagic-1":["careful","heightened"].map(s=>"metamagic-"+s+"-spell")}};
const log={baseURL,sha,profile:referencePhone,font:100,engine:browser.version(),hero:profile.name,errors:watchErrors(page),observations:[]};
const role=name=>page.getByRole("button",{name,exact:true});
const ctl=role("Добавить цель"),field=page.getByPlaceholder("Имя или метка");
const pressState=(el)=>{
  const box=el.getBoundingClientRect(), x=box.left+box.width/2,y=box.top+box.height/2;
  const css=getComputedStyle(el), hits=[[0,0],[21,0],[0,21],[-21,0],[0,-21]].filter(([dx,dy])=>el.contains(document.elementFromPoint(x+dx,y+dy))).length;
  return {width:box.width,height:box.height,x,y,hits,active:el.matches(':active'),disabled:el.disabled,shadow:css.boxShadow,transform:css.transform,events:[...window.touchLog]};
};
const frame=async (tag)=>{
  const state=await ctl.evaluate(pressState);
  const file=fileBase+"-"+tag+".png",path=resolve(dir,file);
  await phoneFrame(page,{path});
  const check=JSON.parse(await readFile(resolve("test-results/mobile/geometry/samples/casters",file+".json"),"utf8"));
  const sha256=createHash("sha256").update(await readFile(path)).digest("hex");
  assert.equal(check.sha256,sha256);assert.equal(check.font,16);
  assert.deepEqual(check.issues,[]);assert.equal(check.width,430);assert.equal(check.height,932);
  assert.equal(new URL(check.bundle,baseURL).href,log.entry);
  const after=await ctl.evaluate(pressState);
  if(tag!=="released")assert.equal(after.active,state.active);
  assert.equal(after.width,state.width);assert.equal(after.height,state.height);
  log.observations.push({tag,file,sha256,...state});
  assert.ok(state.width>=44 && state.height>=44 && state.hits===5);
  await expectNoOverflow(page,tag);
  return state;
};
try{
  await seedCharacter(page,profile);
  log.entry=await page.evaluate(()=>document.querySelector("script[type=module][src]").src);
  await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
  await page.locator('[data-kind="spell"] > .game-row-main:has([data-art="spell:fireball"])').first().tap();
  await page.locator('button:has([data-art="feature:metamagic-careful-spell"])').first().tap();
  await field.fill("Лев");await expect(ctl).toBeEnabled();
  await ctl.evaluate(b=>{
    window.touchLog=[];
    b.scrollIntoView({block:"center",behavior:"instant"});
    const phases=["pointerdown","touchstart","touchend","pointerup","mousedown","mouseup","click"];
    for(const type of phases)b.addEventListener(type,e=>{
      const rect=b.getBoundingClientRect(),css=getComputedStyle(b);
      window.touchLog.push({type,isTrusted:e.isTrusted,pointer:e.pointerType,time:e.timeStamp,active:b.matches(":active"),
        enabled:!b.disabled,width:rect.width,height:rect.height,shadow:css.boxShadow,transform:css.transform});
    },{passive:true,capture:true});
  });
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled([...document.images].map(i=>i.decode()))});
  const before=await frame("before");
  assert.equal(before.active,false);assert.equal(before.disabled,false);
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:before.x,y:before.y}]});
  try{
    await page.waitForTimeout(140);
    const held=await frame("held");
    assert.equal(held.disabled,false);
    assert.equal(held.transform,"none");assert.equal(held.height,before.height);assert.equal(held.width,before.width);
    if(held.active)assert.notEqual(held.shadow,before.shadow);
    assert.ok(held.events.some(e=>e.type==="touchstart"&&e.isTrusted));
    assert.equal(held.events.some(e=>e.type==="touchend"||e.type==="click"),false);
  }finally{await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]})}
  await expect(ctl).toBeDisabled();await expect(field).toHaveValue("");
  await expect(page.getByRole("button",{name:/^Лев /})).toHaveCount(1);
  log.touchEvents=await ctl.evaluate(()=>window.touchLog);
  assert.ok(log.touchEvents.every(e=>e.width>=44&&e.height>=44&&e.transform==="none"));
  await ctl.evaluate(b=>b.scrollIntoView({block:"center",behavior:"instant"}));
  const release=await frame("released");
  assert.equal(release.disabled,true);
  assert.equal(release.events.filter(e=>e.type==="click"&&e.isTrusted).length,1);
  const start=release.events.find(e=>e.type==="touchstart"),finish=release.events.find(e=>e.type==="touchend");
  log.heldMs=finish.time-start.time;assert.ok(log.heldMs>=100);
  await page.waitForFunction(b=>!b.matches(":active"),await ctl.elementHandle());
  await field.fill("Мира");await expect(ctl).toBeEnabled();
  await ctl.evaluate(b=>b.scrollIntoView({block:"center",behavior:"instant"}));
  const ready=await frame("enabled");assert.equal(ready.disabled,false);
  // Supplemental forced state, after the actual touch and release. Do not inject
  // styles, modify classes or produce a second click.
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  await cdp.send("DOM.getDocument");
  const {result:{objectId}}=await cdp.send("Runtime.evaluate",{
    expression:'[...document.querySelectorAll("dialog[open] button")].find(b=>b.innerText.trim()==="Добавить цель")'
  });
  const {nodeId}=await cdp.send("DOM.requestNode",{objectId});
  log.supplement={method:"CSS.forcePseudoState",forcedPseudoClasses:["active"],tag:"css",userTouch:false};
  await cdp.send("CSS.forcePseudoState",{nodeId,forcedPseudoClasses:["active"]});
  try{
    const css=await frame("css");
    assert.equal(css.transform,"none");
    assert.equal(css.width,ready.width);assert.equal(css.height,ready.height);
    assert.notEqual(css.shadow,ready.shadow);assert.ok(css.shadow.includes("inset"));
    assert.equal(css.events.filter(e=>e.type==="click").length,1);
  } finally {
    await cdp.send("CSS.forcePseudoState",{nodeId,forcedPseudoClasses:[]});
    await cdp.send("Runtime.releaseObject",{objectId});
  }
  assert.deepEqual(log.errors,[]);
  log.status="passed";
}catch(e){log.status="failed";log.message=e.stack??String(e);console.error(log.message);process.exitCode=1}
finally{
  await ctx.close();await browser.close();
  await writeFile(resolve(dir,fileBase+".json"),JSON.stringify(log,null,2)+"\n");
  console.log(log.status,log.heldMs,log.observations.map(o=>[o.tag,o.width,o.height,o.active,o.disabled,o.shadow]));
}
