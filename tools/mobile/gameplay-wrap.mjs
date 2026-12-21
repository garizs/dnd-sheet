// Run from the repository root with MOBILE_URL, MOBILE_BUILD and MOBILE_SHA.
// Real portrait combat and feature screens. No mock DOM or style overrides.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, webkit, expect } from "@playwright/test";
import { seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { routes } from "./classRouteFixtures.mjs";
import { browserBuild, verifyGameplay } from "./gameplay-build.mjs";
import { rada } from "./gameplay-fighter.mjs";
import { ada } from "./gearart-ada.mjs";
import { phones } from "./viewports.mjs";

const baseURL=process.env.MOBILE_URL??"http://127.0.0.1:5174";
const out=resolve("test-results/mobile/gameplay-extra");
const drivers=[chromium,webkit];
const controls={curse:"Спасбросок сделан", allies:"Готово"};
const fixtures=routes.map(([actor])=>{
  const id=actor.classes[0].classId;
  const seed={...actor,id:"wrap-"+id};
  if(id==="paladin")Object.assign(seed,ada("glory",5,{profiles:{paladin:{inspiring:{roll:"a",total:11,first:3,second:3}}}}));
  if(id==="fighter") {
    seed.inventory=[];
    seed.turn={action:"Атака",bonus:"Второе дыхание",reaction:"Провоцированная атака"};
  }
  if(id==="monk")seed.turn={action:"Атака",attacks:1,bonus:"Терпеливая оборона",reaction:"Провоцированная атака"};
  return {id,seed,tabs:["combat","features"]};
});
// Additional saved states from two fighter actions. Their commands have
// different minimum word widths even though they share the row component.
fixtures.push(
  {id:"curse",tabs:["combat"],seed:rada("eldritch-knight",10,{profiles:{warrior:{curse:"Лич",curseRenew:true}}})},
  {id:"allies",tabs:["combat"],seed:rada("purple-dragon-knight",18,{profiles:{warrior:{allies:"Ивар, Орк"}}})},
);
assert.equal(new Set(routes.map(([actor])=>actor.classes[0].classId)).size,13);
const identities=new Set();
const report={baseURL,engines:{},cases:[],issues:[]};

// Each text range is measured after font loading. A deliberate soft hyphen
// divides two text nodes. A break inside either node is still a failure.
async function measure() {
  await document.fonts.ready;
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  const $=selector=>[...document.querySelectorAll(selector)].filter(el=>el.getClientRects().length);
  const issues=[],words={},cssBreaks=[];
  const size=r=>[Math.round(r.width),Math.round(r.height)];
  const rects=(node,start,end)=>{
    const r=document.createRange();
    r.setStart(node,start);r.setEnd(node,end);
    return [...r.getClientRects()].filter(b=>b.width>.5&&b.height>.5);
  };
  const tiles=$(".aa-tile > b"), commands=$(".game-row-control > button"), marks=$(".play-mark");
  const buttons=$("button,summary").filter(e=>!e.matches("button.game-row-main:has(.game-row-title)"));
  const targets=[...new Set([...buttons,...$(".game-row-title,.game-row-detail,.mechanic-status")])];
  let tested=0,auto=0;
  for(const el of targets) {
    const box=el.getBoundingClientRect();
    if(!box.width||!box.height)continue;
    const control=el.matches("button,summary");
    const label=el.innerText.replace(/\s+/g," ").trim();
    const kind=el.className||el.tagName;
    const push=(reason,data={})=>issues.push({kind,label,reason,box:size(box),...data});
    if(control&&el.scrollWidth>el.clientWidth+2)push("overflow");
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())) {
      const parent=node.parentElement;
      if(parent.closest(".mechanic-voice,.main-visually-hidden,svg,[data-system-symbol]"))continue;
      for(const match of node.data.matchAll(/[А-Яа-яЁёA-Za-z]{3,}/g)) {
        const word=match[0], start=match.index, rs=rects(node,start,start+word.length);
        if(!rs.length)continue;
        tested++;
        if(commands.includes(el)||marks.includes(el))words[word]=size(box);
        if(Math.abs(rs[0].top-rs.at(-1).top)<4)continue;
        const hyphens=getComputedStyle(parent).hyphens;
        // Automatic dictionary breaks in explanatory text are allowed. The
        // tested commands, spent reaction and compact names must fit as words.
        const strict=commands.includes(el)||marks.includes(el)||parent.closest(".aa-tile > b");
        if(!strict && hyphens==="auto"){auto++;continue;}
        const fragments={};
        for(let i=0;i<word.length;i++){
          const line=Math.round(rects(node,start+i,start+i+1)[0]?.top);
          fragments[line]=(fragments[line]??"")+word[i];
        }
        push("split",{word,fragments:Object.values(fragments),hyphens});
      }
    }
  }
  for(const hint of $(".aa-tile > b .compact-break")) {
    const left=hint.firstChild, right=hint.nextSibling;
    if(!left?.data||!right?.data)continue;
    const a=rects(left,0,left.length).at(-1), b=rects(right,0,right.length)[0];
    if(!a||!b||Math.abs(a.top-b.top)<4)continue;
    cssBreaks.push(hint.parentElement.textContent);
    if(Math.min(left.length,right.length)<4 || !getComputedStyle(hint,"::after").content.includes("\u00ad"))
      issues.push({reason:"invalid-hyphen",word:hint.parentElement.textContent});
  }
  if(document.documentElement.scrollWidth>innerWidth+1)issues.push({reason:"horizontal-scroll"});
  return {
    width:innerWidth,height:innerHeight,scale:100*(visualViewport?.scale??1),
    buttons:buttons.length,tested,commands:commands.length,tiles:tiles.length,auto,cssBreaks,
    dimensions:{ready:words["Готово"],save:words["Спасбросок"],spent:words["Провоцированная"]},
    spent:marks.map(el=>Math.round(el.getBoundingClientRect().top)),
    signs:[...new Set($("[data-system-symbol]").map(el=>el.dataset.systemSymbol))],issues,
  };
}

async function inspect(page,engine,viewport) {
  const errors=watchErrors(page);
  const stats=report.engines[engine];
  for(const {id,seed,tabs} of fixtures) {
    await seedCharacter(page,seed);
    const build=await browserBuild(page);
    verifyGameplay({name:id,baseURL,...viewport,...build});
    report.build??=build;
    assert.deepEqual(build,report.build);
    for(const tab of tabs) {
      const name=engine+"-"+viewport.width+"/"+id+"/"+tab;
      assert(!identities.has(name));identities.add(name);
      const target=page.locator(".bottomnav").getByRole("button",{name:tab==="combat"?"Бой":"Умения",exact:true});
      await target.tap();
      await expect(target).toHaveAttribute("aria-current","page");
      if(tab==="combat" && id==="paladin"){
        await page.getByRole("button",{name:"Добавить цель",exact:true}).first().tap();
        await expect(page.locator('[data-system-symbol="system:remove"]').first()).toBeVisible();
      }
      if(controls[id]){
        const command=page.locator(".game-row-control").getByRole("button",{name:controls[id],exact:true});
        await expect(command).toBeVisible();
        await command.scrollIntoViewIfNeeded();
      }
      const {width,height,scale,signs,spent,issues,...m}=await page.evaluate(measure);
      assert.deepEqual({width,height,scale},{...viewport,scale:100},name);
      if(tab==="combat" && (id==="fighter"||id==="monk")){
        if(!m.dimensions.spent || spent.length!==3 || new Set(spent).size!==1)issues.push({reason:"spent-row",spent});
        stats.spent++;
      }
      if(id==="curse")assert(m.dimensions.save,name);
      if(id==="allies")assert(m.dimensions.ready,name);
      if(tab==="features" && ["fighter","bard","rogue","sorcerer","artificer"].includes(id))assert(m.tiles>0,name);
      assert.deepEqual(errors,[],name);
      if(issues.length) {
        console.error(name,issues);
        report.issues.push({name,issues});
      }
      for(const sign of signs)stats.symbols[sign]??=name;
      stats.states++;
      for(const field of ["buttons","tested","commands","tiles","auto"])stats[field]+=m[field];
      stats.manual+=m.cssBreaks.length;
      report.cases.push({name,width,height,scale,...m});
    }
  }
}

await mkdir(out,{recursive:true});
try {
  for(const driver of drivers) {
    const engine=driver.name();
    const browser=await driver.launch({executablePath:driver===chromium?process.env.CHROMIUM_PATH:undefined});
    report.engines[engine]={browser:browser.version(),states:0,buttons:0,tested:0,commands:0,tiles:0,auto:0,manual:0,spent:0,symbols:{}};
    try {
      for(const viewport of phones){
        const page=await browser.newPage({baseURL,viewport,screen:viewport,isMobile:true,hasTouch:true,
          locale:"ru-RU",reducedMotion:"reduce",serviceWorkers:"block"});
        try { await inspect(page,engine,viewport); } finally { await page.close(); }
        console.log(engine,viewport.width,report.cases.length,"issues",report.issues.length);
      }
    } finally { await browser.close(); }
  }
  assert.equal(report.cases.length,392);
  assert.equal(report.issues.length,0);
  report.passed=true;
} finally {
  report.passed??=false;
  await writeFile(resolve(out,"wrap-check.json"),JSON.stringify(report)+"\n");
}
