// Run from the repository root against MOBILE_URL, MOBILE_BUILD and MOBILE_SHA.
// Exercise text nodes separately from data-system-symbol. Use in-memory SSR for
// the no-class fallback and cost formatter, which cannot be opened in this UI.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { chromium, webkit, expect } from "@playwright/test";
import { watchErrors, seedCharacter } from "../../e2e/helpers.ts";
import { symbolText } from "../../src/ui/library/symbolRegistry.ts";
import { rune } from "./gameplay-barbarian.mjs";
import { browserBuild, buildVersion, verifyGameplay } from "./gameplay-build.mjs";
import { phones } from "./viewports.mjs";

const baseURL=process.env.MOBILE_URL;
assert(baseURL && process.env.MOBILE_BUILD && process.env.MOBILE_SHA,"Specify MOBILE_URL, MOBILE_BUILD, MOBILE_SHA");
const out="test-results/mobile/system-symbols";
const visible=["system:menu-text","system:advantage","system:disadvantage","system:swap","system:fixed"];
const separate=["system:user-circle","system:unlimited"];
const report={baseURL,...buildVersion,visible,separate,records:[],passed:false};

// SSR loads the actual functions with no listener, browser profile or data writes.
async function isolate() {
  const server=await createServer({
    configFile:false,logLevel:"error",server:{middlewareMode:true,hmr:false,watch:null},
    optimizeDeps:{noDiscovery:true},
    define:{__APP_BUILD__:JSON.stringify(buildVersion.version),__APP_BUILT_AT__:'""','import.meta.env.VITE_STANDALONE_SHEET':'"true"'},
  });
  try {
    const load=path=>server.ssrLoadModule("/src/"+path);
    const {Avatar}=await load("ui/Avatar.tsx");
    const {blankCharacter}=await load("rules/character.ts");
    const {normalizeCharacter}=await load("state/saves.ts");
    const {derive}=await load("rules/derive.ts");
    const {actCards}=await load("rules/acts.ts");
    const {ACTS}=await load("data/acts/index.ts");
    const {costText}=await load("ui/Acts.tsx");

    const fresh=blankCharacter();
    assert.equal(fresh.classes[0].classId,"fighter");
    let rejection;
    assert.throws(()=>normalizeCharacter({...fresh,classes:[]}),error=>{
      rejection=error.message;
      return rejection.includes("classes");
    });
    const render=c=>renderToStaticMarkup(createElement(Avatar,{c}));
    const props={name:"Герой",raceId:"human",classes:[]};
    const markup=render(props),withClass=render(fresh),withPortrait=render({...props,portrait:"/portrait.jpg"});
    assert.match(markup,/^<svg .*data-system-symbol="system:user-circle"/);
    for(const attr of ['width="44"','height="44"','aria-hidden="true"','focusable="false"'])assert(markup.includes(attr));
    assert.match(withClass,/data-art="badge:fighter"/);
    assert.match(withPortrait,/<img .*alt="Герой"/);
    assert(![withClass,withPortrait].some(s=>s.includes("system:user-circle")));

    const actor=normalizeCharacter({...fresh,...rune("berserker",20,{backgroundId:"soldier"})});
    const card=actCards(actor,derive(actor),ACTS).find(k=>k.key==="rage");
    assert.equal(card.cost.unlimited,true);
    const text=costText(card);
    assert.equal(text,"Ярость · "+symbolText("system:unlimited"));
    return {
      "system:user-circle":{mode:"isolated-component",component:"src/ui/Avatar.tsx",props,markup,withClass,withPortrait,
        initialClass:fresh.classes[0].classId,emptyClassesRejected:rejection,validation:"src/state/saves.ts#normalizeCharacter"},
      "system:unlimited":{mode:"isolated-formatter",component:"src/ui/Acts.tsx#costText",card:card.id,cost:card.cost,text,
        sheetText:"Без ограничений",sheetComponent:"src/ui/Cost.tsx",visibleInSheet:false},
    };
  } finally { await server.close(); }
}

// Check the glyph itself in a real text node, not an aria label, icon child or
// option of a closed native picker. The range must have a visible bounding box.
async function inspect(locator,fragment) {
  await expect(locator).toBeVisible();
  await locator.scrollIntoViewIfNeeded();
  const row=await locator.evaluate(async(el,fragment)=>{
    await document.fonts.ready;
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())) {
      if(node.parentElement.closest("[data-system-symbol],svg,[aria-hidden=true]"))continue;
      const i=node.data.indexOf(fragment);
      if(i<0)continue;
      const range=document.createRange();
      range.setStart(node,i);range.setEnd(node,i+fragment.length);
      const rect=range.getBoundingClientRect();
      return {tag:el.tagName,label:el.innerText.trim(),text:node.data.trim(),fragment,
        box:[rect.left,rect.top,rect.width,rect.height].map(n=>Number(n.toFixed(2))),
        inside:rect.left>=-1&&rect.right<=innerWidth+1&&rect.bottom>0&&rect.top<innerHeight};
    }
  },fragment);
  assert(row && row.inside && row.box[2]>0 && row.box[3]>0,JSON.stringify(row));
  return row;
}

async function check(page,viewport,engine) {
  const errors=watchErrors(page);
  const button=name=>page.getByRole("button",{name,exact:true});
  const name=engine+"-"+viewport.width+"x"+viewport.height;
  const record={name,engine,...viewport,baseURL,text:{},errors};
  report.records.push(record);
  page.setDefaultTimeout(12000);
  await page.goto("/");
  await expect(button("+ Новый персонаж")).toBeVisible();
  Object.assign(record,await browserBuild(page));
  verifyGameplay(record);
  const read=async(key,locator,expected)=>{
    const glyph=symbolText(key);
    const row=await inspect(locator,glyph);
    assert(row.label.includes(expected),row.label);
    (record.text[key]??=[]).push(row);
  };
  await read("system:menu-text",page.locator(".faint").filter({hasText:"Чтобы взять героя"}),"меню ⋮ и выберите");
  await seedCharacter(page,rune("berserker",20,{backgroundId:"soldier"}));
  await expect(button("Меню")).toBeVisible();
  assert.deepEqual(await browserBuild(page),{...buildVersion,modules:record.modules,styles:record.styles});
  const roll=page.locator(".mode-btn");
  await expect(roll).toHaveText("к20 обычно");
  for(const [id,choice,label] of [
    ["system:advantage","С преимуществом","▲ Преимущество"],
    ["system:disadvantage","С помехой","▼ Помеха"],
  ]) {
    await roll.tap();
    await button(choice).tap();
    await expect(roll).toHaveText(label);
    await expect(roll).toHaveAccessibleName(label);
    await read(id,roll,label);
  }
  await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
  record.rage=[];
  for(const selector of [".res-bar",".res-price"]) {
    const field=page.locator(selector+'[data-resource="rage"]').first();
    const label=await inspect(field,"Без ограничений");
    assert(!label.label.includes(symbolText("system:unlimited")));
    await expect(field).toHaveAccessibleName(/Без ограничений/);
    record.rage.push({selector,...label,accessibleName:await field.getAttribute("aria-label")});
  }
  await button("Меню").tap();
  await page.getByRole("button",{name:/Редактировать/}).first().tap();
  await button("Стандарт").tap();
  await read("system:swap",page.locator("#edit-abilities .faint,#edit-abilities .info-box")
    .filter({hasText:"Если значение уже занято"}),"занято (⇄)");
  record.nativeOptions=await page.locator("#edit-abilities option").filter({hasText:"⇄"}).allTextContents();
  assert(record.nativeOptions.length);
  await read("system:fixed",page.locator("#edit-skills button:disabled").filter({hasText:"Атлетика"}),"Атлетика ✓");
  await read("system:fixed",page.locator("#edit-languages button:disabled").filter({hasText:"Общий"}),"Общий ✓");
  await read("system:fixed",page.locator("#edit-skills .faint").filter({hasText:"от расы или предыстории"}),"✓ — от расы");
  const screen=await page.evaluate(()=>({width:innerWidth,height:innerHeight,
    scale:100*visualViewport.scale,font:getComputedStyle(document.documentElement).fontSize}));
  assert.deepEqual(screen,{...viewport,scale:100,font:"16px"});
  Object.assign(record,screen);
  assert.deepEqual(Object.keys(record.text),visible);
  assert.deepEqual(errors,[]);
  console.log(name,"OK");
}

await mkdir(out,{recursive:true});
try {
  report.isolated=await isolate();
  const prior=JSON.parse(await readFile(out+"/coverage.json","utf8"));
  assert.equal(prior.revision,report.revision);
  for(const driver of [chromium,webkit]) {
    const engine=driver.name();
    const existing=prior.coverage.find(c=>c.engine===engine);
    assert.deepEqual(existing.missing.map(item=>item.key).sort(),[...visible,...separate].sort());
    const browser=await driver.launch({executablePath:driver===chromium?process.env.CHROMIUM_PATH:undefined});
    try {
      for(const viewport of phones) {
        const page=await browser.newPage({baseURL,viewport,screen:viewport,isMobile:true,hasTouch:true,
          serviceWorkers:"block",locale:"ru-RU",reducedMotion:"reduce"});
        try { await check(page,viewport,engine); } finally { await page.close(); }
        assert(report.records.at(-1).modules.includes(prior.bundle));
      }
    } finally { await browser.close(); }
  }
  assert.equal(report.records.length,phones.length*2);
  report.passed=true;
} catch(error) {
  report.error=String(error);
  throw error;
} finally {
  await writeFile(out+"/fallback.json",JSON.stringify(report,null,2)+"\n");
}
