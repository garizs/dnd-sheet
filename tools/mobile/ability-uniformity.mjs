// Compare live elements from two different routes, then open the real rule.
// Action icons in a mixed group and navigation arrows are not payments.
import assert from "node:assert/strict";
import { chromium, webkit, expect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { routes } from "./classRouteFixtures.mjs";
import { phones } from "./viewports.mjs";

const out=process.env.ABILITY_OUT??"test-results/mobile/ability-uniformity";
const baseURL=process.env.MOBILE_URL??"http://localhost:4173";
const probe=process.argv.includes("--probe");
const inspectAll=process.argv.includes("--cards");
const match=process.argv.filter(s=>s.startsWith("--only=")).flatMap(s=>s.slice(7).split(","));
const digest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const catalog=async name=>JSON.parse(await readFile("src/data/gen/"+name+".json","utf8"));
const subclasses=await catalog("subclasses"),classes=await catalog("classes");
const examples=new Map(routes.map(([h])=>[h.classes[0].classId,h]));
assert.deepEqual([...examples.keys()].sort(),classes.map(c=>c.id).sort());
assert.equal(new Set(subclasses.map(s=>s.id)).size,108);
const report={scope:"Личные герои 20 уровня. Сопоставление доступных из двух разделов умений и их правил без расхода.",probe,
  complete:!probe&&!match.length&&inspectAll,profiles:phones,entry:null,observations:[],issues:[]};
await mkdir(out,{recursive:true});
const save=async()=>writeFile(out+"/summary.json",JSON.stringify(report,null,2)+"\n");

function capture(what) {
  const normalize=s=>s?.replace(/\s+/g," ").trim()??"";
  const state=JSON.parse(localStorage.getItem("dnd-sheet-v1")).state;
  const {used,slotsUsed,pactUsed,turn,hp,classes}=state.chars[state.currentId];
  function inspect(node) {
    const dialog=node.tagName==="DIALOG";
    const content=dialog ? node.querySelector(".sheet-body > [data-mechanic=summary]") :
      node.querySelector(".game-row-main");
    const price=dialog ? content?.querySelector(":scope > [data-price]") : content?.querySelector(".game-row-price");
    const charges=[...price?.querySelectorAll("[data-price]")??[]];
    if(price?.hasAttribute("data-price"))charges.unshift(price);
    const values=charges.filter(e=>!["all","next","bonus","action","reaction"].includes(e.dataset.price))
      .map(el=>[el.dataset.price,normalize(el.textContent),...[...el.querySelectorAll("[data-resource]")].map(e=>[
        e.dataset.resource,e.dataset.owner??e.dataset.source??"",e.dataset.level??"",e.getAttribute("aria-label")??"",
        e.querySelector("[data-art]")?.dataset.art??"",
      ])]);
    const art=node.querySelector((dialog?".sheet-title":".game-row-main")+" > .game-art");
    const effect=dialog ? content?.querySelector(":scope > .mechanic-effects") :
      content?.querySelector(".game-row-detail .mechanic-line > .mechanic-effects");
    const effects=[...effect?.querySelectorAll("[data-effect]")??[]].map(e=>[
      e.dataset.effect,e.dataset.formula,e.dataset.damageType??"",e.dataset.times??"",!!e.dataset.conditional,
    ]);
    const title=normalize(node.querySelector(dialog?".sheet-title h2":".game-row-title")?.textContent);
    const block=dialog?node.dataset.mode==="blocked":node.querySelector(".game-row")?.dataset.muted==="true";
    const reason=normalize(content?.querySelector('[data-fact="reason"]')?.textContent);
    return {key:node.dataset.variant,kind:node.dataset.abilityView??node.dataset.kind,
      title,art:art?.dataset.art??null,file:art?.querySelector("img")?.src.split("/").pop(),values,effects,block,reason};
  }
  const list=what==="card"?[...document.querySelectorAll("dialog[open]")].slice(-1):
    [...document.querySelectorAll("[data-ability-view]")].filter(n=>!n.dataset.variant.startsWith("base:"));
  function tileCaption(button){
    const title=button.querySelector("b");
    const value=title?.textContent;
    if(!value)return {issue:"Нет названия"};
    const nodes=document.createTreeWalker(title,NodeFilter.SHOW_TEXT);
    const range=new Range(),broken=[];
    let node;
    while(node=nodes.nextNode()){
      for(const m of node.data.matchAll(/\p{L}{3,}/gu)){
        range.setStart(node,m.index);range.setEnd(node,m.index+m[0].length);
        const lines=new Set([...range.getClientRects()].map(r=>Math.round(r.y)));
        if(lines.size>1)broken.push(m[0]);
      }
    }
    const bounds=title.getBoundingClientRect(),box=button.getBoundingClientRect();
    if(broken.length||title.scrollWidth>title.clientWidth+1||bounds.right>box.right+1||bounds.left<box.left-1)
      return {issue:value,broken,actual:title.scrollWidth,available:title.clientWidth};
    return {value};
  }
  const tracker=[...document.querySelectorAll("[data-mechanic=passive]")].map(n=>({id:n.dataset.ability,
    caption:what==="features"?tileCaption(n):null,
    key:n.querySelector(".game-art")?.dataset.art??null,actual:!!n.querySelector(".game-art > img")}));
  return {rows:list.map(inspect),passive:tracker,inventory:{used,slotsUsed,pactUsed,turn,hp,classes,log:state.history.length},
    width:innerWidth,height:innerHeight,scale:visualViewport.scale,overflow:document.documentElement.scrollWidth-innerWidth,
    entry:document.querySelector("script[type=module][src]")?.getAttribute("src")};
}
function compare(source,target,context) {
  for(const field of ["art","file","effects","values","block"]) {
    if(JSON.stringify(source[field])!==JSON.stringify(target[field]))report.issues.push({
      ...context,field,source:source[field],actual:target[field],from:source.kind,to:target.kind,
    });
  }
}
async function check(page,sub,viewport,index,engine,version) {
  const c=examples.get(sub.class);
  const hero={...c,id:"comparison-"+sub.id,created:true,classes:[{...c.classes[0],level:20,subclassId:sub.id}],
    used:{},slotsUsed:Array(9).fill(0),pactUsed:0,concentration:null};
  const meta={classId:sub.class,subclass:sub.id,engine,width:viewport.width};
  const tab=async name=>{
    const b=page.locator(".bottomnav").getByRole("button",{name,exact:true});
    await b.tap();
    await expect(b).toHaveAttribute("aria-current","page");
    await page.evaluate(()=>document.fonts.ready);
  };
  await seedCharacter(page,hero);
  await tab("Бой");
  const combat=await page.evaluate(capture,"combat");
  report.entry??=combat.entry;
  await tab("Умения");
  const book=await page.evaluate(capture,"features");
  for(const notice of [combat,book]){
    assert.equal(notice.entry,report.entry);
    assert.equal(notice.inventory.classes[0].subclassId,sub.id);
    assert.deepEqual([notice.width,notice.height,notice.scale],[viewport.width,viewport.height,1]);
    assert.ok(notice.overflow<=1,JSON.stringify({...meta,overflow:notice.overflow}));
  }
  assert.deepEqual(book.inventory,combat.inventory);
  const rows=new Map(book.rows.filter(r=>r.kind==="features").map(r=>[r.key,r]));
  assert.ok(book.rows.length+book.passive.length>0,sub.id);
  for(const row of book.rows)if(!row.file||!row.art)report.issues.push({...meta,key:row.key,field:"rowArt"});
  for(const row of book.passive)if(!row.actual)report.issues.push({...meta,key:row.id,field:"passiveArt"});
  for(const row of book.passive)if(row.caption?.issue)report.issues.push({...meta,key:row.id,field:"titleWrap",...row.caption});
  const matches=[],contextual=[];
  for(const item of combat.rows) {
    const same=rows.get(item.key);
    if(!same){
      contextual.push(item.key);
      report.issues.push({...meta,key:item.key,field:"missingFromBook"});
      continue;
    }
    compare(same,item,{...meta,key:item.key});
    if(item.kind==="combat"&&same.title!==item.title)report.issues.push({...meta,key:item.key,field:"title",source:same.title,actual:item.title});
    matches.push(item.key);
  }
  const cards=[];
  // Every available rule is opened in both engines. Rotate the size used
  // for the deep read. The two lists themselves are compared at every size.
  if(probe||viewport.width===phones[index%phones.length].width) {
    const active=[...rows.values()];
    const targets=inspectAll?active:active.slice(0,1);
    for(const row of targets) {
      const trigger=page.locator('[data-ability-view="features"][data-variant='+JSON.stringify(row.key)+'] .game-row-main');
      await expect(trigger).toHaveCount(1);
      await trigger.tap();
      const dialog=page.locator("dialog[open]").last();
      await expect(dialog).toBeVisible();
      const image=dialog.locator(".sheet-title > .game-art img");
      if(await image.count())await image.evaluate(el=>el.decode());
      const rule=await page.evaluate(capture,"card");
      assert.deepEqual(rule.inventory,book.inventory);
      const card=rule.rows[0];
      compare(row,card,{...meta,key:row.key});
      if(row.block&&!card.reason)report.issues.push({...meta,key:row.key,field:"missingReason",reason:row.reason});
      cards.push(row.key);
      await dialog.locator("button.sheet-close").tap();
      await page.waitForFunction(()=>!document.querySelector("dialog[open]")&&!history.state?.__sheetLayer);
    }
  }
  const end=await page.evaluate(capture,"features");
  assert.deepEqual(end.inventory,combat.inventory);
  report.observations.push({...meta,version,height:viewport.height,scale:100,level:20,passive:book.passive.length,
    labels:book.passive.map(r=>r.caption?.value),
    list:book.rows.length,combat:combat.rows.length,blocked:book.rows.filter(row=>row.block).length,
    charges:book.rows.filter(row=>row.values.length).length,withEffects:book.rows.filter(row=>row.effects.length).length,
    matches,contextual,cards,unchanged:true,digest:digest([combat.rows,book.rows])});
}
for(const type of probe?[chromium]:[chromium,webkit]){
  const browser=await type.launch();
  try {
    for(const viewport of probe?[phones[0]]:phones) {
      const page=await browser.newPage({baseURL,isMobile:true,hasTouch:true,locale:"ru-RU",screen:viewport,viewport,
        serviceWorkers:"block",reducedMotion:"reduce"});
      const errors=watchErrors(page);
      page.setDefaultTimeout(5000);
      try {
        for(const [index,sub] of subclasses.entries()){
          if(match.length&&!match.includes(sub.id)&&!match.includes(sub.class))continue;
          try{await check(page,sub,viewport,index,type.name(),browser.version());}
          catch(error){report.issues.push({engine:type.name(),...viewport,subclass:sub.id,error:String(error).slice(0,550)});console.error(sub.id,String(error).slice(0,180));}
          if(errors.length)report.issues.push({engine:type.name(),...viewport,subclass:sub.id,errors:errors.splice(0)});
          if(index%18===17){await save();console.log(type.name(),viewport.width,index+1,report.issues.length);}
        }
      }finally{await page.close();}
      await save();
    }
  }finally{await browser.close();}
}
const results=report.observations;
const sum=fn=>results.reduce((s,row)=>s+fn(row),0);
report.totals={observations:results.length,classes:new Set(results.map(x=>x.classId)).size,
  subclasses:new Set(results.map(x=>x.subclass)).size,offers:sum(x=>x.list),paired:sum(x=>x.matches.length),
  passive:sum(x=>x.passive),cards:sum(x=>x.cards.length),blocked:sum(x=>x.blocked),charges:sum(x=>x.charges),
  withEffects:sum(x=>x.withEffects)};
if(report.complete) {
  assert.equal(results.length,phones.length*2*subclasses.length);
  assert.equal(report.totals.cards*phones.length,report.totals.offers);
  assert.equal(report.totals.classes,13);assert.equal(report.totals.subclasses,108);
}
report.passed=!report.issues.length;
await save();
console.log(report.totals);
if(!report.passed){console.error(report.issues.slice(0,4));process.exitCode=1;}
