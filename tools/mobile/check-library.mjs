// Inspect the shipped HTML with the network off. The gallery is not a second
// implementation. Drill into the same elements and check their structured values.
import { phones } from "./viewports.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

import { prepareImage, resolveAsset } from "./art-source.mjs";

const manifest=JSON.parse(await readFile("src/data/mobile-art.json","utf8"));
const lock=JSON.parse(await readFile("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json","utf8"));
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const expectedArt=new Map();
for (const entry of Object.values(manifest)) if (!expectedArt.has(entry.file)) {
  const source = await resolveAsset(entry.file, lock[entry.file]);
  expectedArt.set(entry.file,hash(await prepareImage(source)));
}
const root = resolve("test-results/mobile/library");
const file=resolve(root,"index.html");
const data=async kind=>JSON.parse(await readFile("src/data/gen/"+kind+".json","utf8"));
const features=new Map((await data("features")).map(f=>[f.id,f]));
const owners=[...await data("classes"),...await data("subclasses")];
const grants=new Map(owners.flatMap(c=>c.levels.flatMap(l=>l.features.map(id=>[id,[c.id,l.level]]))));
const source=pathToFileURL(file).href;
const summary={
  sha256:createHash("sha256").update(await readFile(file)).digest("hex"),
  profiles:[], errors:[],screenshots:[],classes:[],examples:[],
};
const engines=phones.flatMap(({width,height})=>[chromium,webkit].map(engine=>[engine,width,height,100]));
const save=async()=>writeFile(resolve(root,"summary.json"),JSON.stringify(summary,null,2)+"\n");
const filters=process.argv.slice(2);
const profileNames=engines.map(([engine,width,,scale])=>[engine.name(),width,scale].join("-"));
// A repeat runs the complete affected profile, including every tap, offline.
// Retain a short history and reject results from a different build or matrix.
if(filters.includes("--repeat-failed")){
  assert.equal(filters.length,1);
  const previous=JSON.parse(await readFile(resolve(root,"summary.json"),"utf8"));
  assert.equal(previous.sha256,summary.sha256);
  assert.deepEqual(previous.profiles.map(p=>p.name),profileNames);
  const failed=new Set(previous.errors.map(e=>e.profile));
  assert.ok(failed.size && previous.classes.length && previous.examples.length);
  filters.splice(0,1,...failed);
  summary.attempts=[...(previous.attempts??[]),previous.errors.map(({profile,current,message})=>
    ({profile,current,reason:message.split("\n")[0]}))];
  summary.classes=previous.classes;
  summary.examples=previous.examples;
  summary.profiles=previous.profiles.filter(p=>!failed.has(p.name));
  summary.screenshots=previous.screenshots.filter(f=>!failed.has(f.split("/")[0]));
}
assert.ok(filters.every(n=>profileNames.includes(n)));
for(const [engine,width,height,scale] of engines) {
  const profile=[engine.name(),width,scale].join("-");
  if(filters.length&&!filters.includes(profile))continue;
  const browser=await engine.launch();
  const viewport={width,height};
  const record={name:profile,engine:browser.version(),viewport,scale,visits:[],chapters:[]};
  summary.profiles.push(record);
  const page=await browser.newPage({viewport,screen:viewport,isMobile:true,hasTouch:true,locale:"ru-RU",
    reducedMotion:"reduce",deviceScaleFactor:1,offline:true});
  // Allow a slow phone time to settle after scrolling a long choice list.
  page.setDefaultTimeout(25000);
  const folder=resolve(root,profile);
  await mkdir(folder,{recursive:true});
  let current="start";
  function fail(message) {
    const item={profile,current,message:String(message).slice(0,520)};
    summary.errors.push(item);console.error(item);
  }
  page.on("pageerror",e=>fail(e.message));
  page.on("request",r=>{if(/^https?:/.test(r.url()))fail(r.url());});
  await page.addInitScript(()=>{
    window.touched=[];
    for(const key of ["getItem","setItem","removeItem","clear"])Storage.prototype[key]=function(k){window.touched.push([key,k]);return null;};
  });
  const stage=page.locator("[data-example]");
  const dialog=page.locator("dialog[open]").last();
  async function snapshot(step="") {
    const name=current+(step?"-"+step:"");
    const info=await page.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));
      const scope=[...document.querySelectorAll("dialog[open]")].at(-1)??document.querySelector("main");
      await Promise.all([...scope.querySelectorAll("img")].map(i=>i.decode().catch(()=>{})));
      const issues=[];
      if(document.documentElement.scrollWidth>innerWidth+1)issues.push("Ширина "+document.documentElement.scrollWidth);
      for(const node of scope.querySelectorAll("[data-art]")){
        const img=node.querySelector("img");
        if(!img?.naturalWidth)issues.push(node.dataset.art);
        else if(node.getClientRects().length){
          const b=node.getBoundingClientRect(),r=img.getBoundingClientRect();
          if(Math.max(b.left-r.left,b.top-r.top,r.right-b.right,r.bottom-b.bottom)>.5)
            issues.push("Границы рисунка "+node.dataset.art);
        }
      }
      for(const node of scope.querySelectorAll("[aria-describedby],[aria-labelledby]")){
        for(const k of ["aria-describedby","aria-labelledby"])for(const id of (node.getAttribute(k)||"").split(" ")){
          if(id&&!document.getElementById(id))issues.push("Нет подписи "+id);
        }
      }
      let n=0;
      for(const node of scope.querySelectorAll("button,input,select,summary,[role=button]")) {
        if(!node.getClientRects().length)continue;
        // Same activatable label rule as the actual inventory and frame.mjs.
        const label=Array.from(node.labels??[]).find(l=>l.contains(node)&&l.getClientRects().length);
        const hit=label&&label.offsetWidth>=node.offsetWidth&&label.offsetHeight>=node.offsetHeight?label:node;
        const {left,right,width:w,height:h}=hit.getBoundingClientRect();
        if(w<43.9||h<43.9||left< -1||right>innerWidth+1)issues.push([node.className,node.textContent.slice(0,22),Math.round(w),Math.round(h),Math.round(left)]);
        n++;
      }
      for(const node of scope.querySelectorAll(".sheet-body,.sheet-footer,.game-row,.mechanic-summary,.mechanic-part,.demo-stage,.demo-pager")){
        if(node.scrollWidth>node.clientWidth+2&&node.clientWidth>0)issues.push([node.className,node.scrollWidth,node.clientWidth]);
      }
      if(/\b(?:undefined|NaN|null)\b|\[object Object\]/.test(scope.innerText))issues.push("Артефакт данных");
      return {n,issues,art:scope.querySelectorAll("[data-art]").length,
        markers:[...new Set([...scope.querySelectorAll("[data-mechanic]")].map(el=>el.dataset.mechanic))],
        parts:[...scope.querySelectorAll("[data-effect]")].map(el=>[el.dataset.effect,el.dataset.formula,el.dataset.damageType||"",el.dataset.total||""])};
    });
    if(!info.n)fail("Нет кнопок "+name);
    if(info.issues.length)fail(name+" "+JSON.stringify(info.issues));
    record.visits.push({name,...info});
    if(width===430&&engine===chromium || width===360&&engine===webkit || info.issues.length){
      const path=profile+"/"+name+".png";
      await page.screenshot({path:resolve(root,path),fullPage:!(await dialog.count()),animations:"disabled"});
      summary.screenshots.push(path);
    }
    return info;
  }
  async function close(){
    await dialog.locator(".sheet-close").tap();
    await expect(dialog).toHaveCount(0);
    await page.waitForFunction(()=>!history.state?.__sheetLayer);
  }
  async function equipment(){
    const gear=id=>stage.locator('[data-gear-uid="'+id+'"]');
    const checkbox=id=>gear(id).locator(".gear-equipped input");
    const bond=id=>gear(id).locator(".gear-bond-button");
    const stock=stage.locator(".demo-stock .res-balance");
    const cloak="cloak-of-protection",rod="rod-of-absorption",stone="stone-of-good-luck-luckstone",
      ioun="ioun-stone-of-protection",modern="spell-scroll-2nd",legacy="spell-scroll-1st";
    async function ordinal(target,id){
      if(id!==legacy&&id!==modern)return;
      const token=target.locator(".level-ordinal");
      await expect(token).toHaveText(id===modern?"2-й":"1-й");
      assert.equal(await token.evaluate(n=>n.getClientRects().length),1);
    }
    async function card(id,step,action){
      await ordinal(gear(id).locator(".game-row-title"),id);
      await gear(id).locator(".game-row-main").tap();
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('[data-art="item:'+id+'"]').first()).toBeVisible();
      await ordinal(dialog.locator(".sheet-title h2"),id);
      const button=dialog.locator(".sheet-footer button.primary");
      if(id===ioun&&action)await expect(button).toContainText(action);
      else if(action)await expect(button).toHaveText(action);
      else await expect(button).toHaveCount(0);
      await snapshot(step);
    }
    async function back(pay=false){
      if(!pay)await close();
      else{
        await dialog.locator(".sheet-footer button.primary").tap();
        await expect(dialog).toHaveCount(0);
        await page.waitForFunction(()=>!history.state?.__sheetLayer);
      }
      // Complete one intentional gesture before selecting another item.
      await page.waitForTimeout(310);
    }
    await expect(stock).toHaveText("2/3");
    await expect(checkbox(cloak)).toBeChecked();
    await card(cloak,"cloak","Снять");await back(true);
    await expect(checkbox(cloak)).not.toBeChecked();
    await expect(bond(cloak)).toHaveAttribute("aria-pressed","true");
    await expect(stock).toHaveText("2/3");
    await snapshot("kept");
    await card(rod,"hold","Взять в руку");
    await expect(dialog).toContainText("Нужно взять в руку и настроить.");
    await back(true);
    await expect(checkbox(rod)).toBeChecked();
    await expect(bond(rod)).toHaveAttribute("aria-pressed","false");
    await bond(rod).tap();
    await expect(dialog).toContainText("Подтвердить настройку");
    await snapshot("bond");await back(true);
    await expect(stock).toHaveText("3/3");
    await expect(bond(rod)).toHaveAttribute("aria-pressed","true");
    await gear(rod).locator(".gear-equipped").tap();
    await expect(checkbox(rod)).not.toBeChecked();
    await expect(stock).toHaveText("3/3");
    await snapshot("full");
    await bond(ioun).tap();await expect(dialog).toContainText("Занято 3/3");
    await expect(dialog.locator(".sheet-footer button.primary")).toHaveCount(0);
    await snapshot("denied");await back();
    await card(stone,"carry","Носить при себе");await back(true);
    await expect(checkbox(stone)).toBeChecked();
    await card(ioun,"waiting");
    await expect(dialog).toContainText("Сначала настройтесь на камень");await back();
    await expect(checkbox(ioun)).toHaveCount(0);
    await expect(bond(ioun)).toHaveAttribute("aria-pressed","false");
    await expect(checkbox(modern)).toHaveCount(0);
    await card(modern,"manual");await back();
    await expect(checkbox(legacy)).toBeChecked();
    await card(legacy,"legacy","Убрать");await back(true);
    await expect(gear(legacy)).toHaveCount(1);
    await expect(checkbox(legacy)).toHaveCount(0);
    await snapshot("stowed");
    await card(legacy,"stowed-card");await back();
    await bond(rod).tap();await expect(dialog).toContainText("Подтвердить прекращение");
    await snapshot("release");await back(true);
    await expect(stock).toHaveText("2/3");
    await expect(bond(rod)).toHaveAttribute("aria-pressed","false");
    await snapshot("released");
    await bond(ioun).tap();await expect(dialog).toContainText("Подтвердить настройку");
    await back(true);
    await expect(stock).toHaveText("3/3");
    await expect(checkbox(ioun)).not.toBeChecked();
    await card(ioun,"orbit","Выпустить на орбиту");
    await expect(dialog.locator(".sheet-footer [data-price=action]")).toContainText("Действие · Вручную");
    await expect(dialog.locator(".sheet-footer .gear-manual-command")).toBeInViewport({ratio:.99});
    await back(true);
    await expect(checkbox(ioun)).toBeChecked();
    await expect(bond(ioun)).toHaveAttribute("aria-pressed","true");
    await snapshot("active");
    await card(ioun,"stop","Убрать");
    await expect(dialog.locator(".sheet-footer [data-price=action]")).toContainText("Действие · Вручную");
    await expect(dialog.locator(".sheet-footer .gear-manual-command")).toBeInViewport({ratio:.99});
    await back(true);
    await expect(checkbox(ioun)).not.toBeChecked();
    await expect(stock).toHaveText("3/3");
    await snapshot("inactive");
  }
  async function illustrations(){
    const groups=stage.getByRole("combobox",{name:"Группа рисунков"});
    const search=stage.getByRole("searchbox");
    const rows=stage.locator(".demo-art .game-row-main");
    const results=record.illustrations=[];
    const provenance=async(node,key,size)=>{
      const img=node.locator('[data-art="'+key+'"] img');
      await expect(img).toBeVisible();
      const data=await img.evaluate(async n=>{
        await n.decode();
        return {src:n.currentSrc,w:n.offsetWidth,h:n.offsetHeight};
      });
      assert.deepEqual([data.w,data.h],[size,size]);
      assert.match(data.src,/^data:image\/(png|webp);base64,/);
      const digest=hash(Buffer.from(data.src.split(",")[1],"base64"));
      assert.equal(digest,expectedArt.get(manifest[key].file),key);
      return digest;
    };
    for(const [group,count] of [["gear",14],["travel",21],["magic",25],["form",21]]){
      await groups.selectOption(group);
      await expect(rows).toHaveCount(count);
      if(group!=="gear")await snapshot(group);
      for(let i=0;i<count;i++){
        const row=rows.nth(i);
        const key=await row.locator("[data-art]").getAttribute("data-art");
        assert.ok(manifest[key],key);
        const name=await row.locator(".game-row-title").textContent();
        const rowSize=group==="form" && width>360 ? 42 : 40;
        const sha256=await provenance(row,key,rowSize);
        await row.tap();
        await expect(dialog).toHaveAccessibleName(name);
        const cardSize=width<=360?64:72;
        assert.equal(await provenance(dialog,key,cardSize),sha256);
        const text=dialog.locator(".demo-caption");
        await expect(text).toContainText(manifest[key].reason);
        await snapshot(key.replace(":","-"));
        await text.locator("summary").tap();
        await expect(text.locator("p").last()).toBeVisible();
        await expect(text.locator("p").last()).toHaveText(manifest[key].file);
        assert.equal(await text.evaluate(n=>n.scrollWidth<=n.clientWidth+1),true,key);
        if(key==="item:cart"||key==="item:case-crossbow-bolt"||key==="beast:camel")await snapshot("source-"+group);
        if(key==="item:cart")await expect(text).toContainText(manifest[key].attribution);
        if(key==="item:case-crossbow-bolt")await expect(text.locator("ul")).toContainText(/дипломата/i);
        results.push({key,name,sha256,group,source:manifest[key].kind,cardSize,rowSize});
        await close();
      }
    }
    assert.deepEqual(results.map(o=>o.key).sort(),Object.keys(manifest).sort());
    await search.fill("ВЕРБЛЮД");
    await expect(rows).toHaveCount(2);
    await expect(rows.locator("[data-art]")).toHaveCount(2);
    assert.deepEqual((await rows.locator("[data-art]").evaluateAll(els=>els.map(n=>n.dataset.art))).sort(),["beast:camel","item:camel"]);
    await snapshot("two");
    await search.fill("кОвеР");
    await expect(rows).toHaveCount(4);
    await snapshot("carpets");
    await search.fill("вымышленная вещь");
    await expect(rows).toHaveCount(0);
    await expect(stage.getByRole("status")).toHaveText("Такого названия нет");
    await snapshot("empty");
    await search.clear();
    await expect(rows).toHaveCount(21);
  }
  async function compareSources(){
    const kinds=["item","weapon","spell","ability"];
    const expected=[["1к6 + 3","piercing"],["1к8","thunder"]];
    const reference={};
    record.comparison=[];
    async function parts(parent,mode) {
      const list=await parent.locator('[data-mechanic=effects][data-mode='+mode+'] [data-effect]').evaluateAll(nodes=>nodes.map(n=>{
        const style=getComputedStyle(n);
        const type=n.querySelector(".item-dice-type");
        return {formula:n.dataset.formula,kind:n.dataset.damageType,total:n.dataset.total,
          label:(type?.getAttribute("aria-label")||type?.querySelector("[aria-label]")?.getAttribute("aria-label")||"").toLowerCase(),
          art:[...n.querySelectorAll("[data-art]")].map(i=>i.dataset.art).sort(),
          visible:n.textContent.replaceAll(/\s+/g," "),color:style.color,size:style.fontSize,weight:style.fontWeight};
      }));
      assert.deepEqual(list.map(p=>[p.formula,p.kind]),expected);
      assert.deepEqual(list.map(p=>p.label),["колющий","звук"]);
      for(const p of list){
        assert.ok(p.art.includes("damage:"+p.kind));
        assert.ok(p.art.some(a=>a.startsWith("die:")));
      }
      if(["result","history"].includes(mode))assert.deepEqual(list.map(p=>p.total),["7","5"]);
      reference[mode]??=list;
      assert.deepEqual(list,reference[mode],mode+" · изменилось отображение урона между источниками");
      return list;
    }
    for(const kind of kinds){
      const control=stage.locator('[data-mechanic=row][data-kind='+kind+']');
      const row=await parts(control,"row");
      const price=await control.locator("[data-price]").allTextContents();
      const source=await control.locator("[data-fact=source]").innerText();
      await control.locator(".game-row-main").tap();
      await expect(dialog).toHaveAttribute("data-kind",kind);
      await snapshot(kind+"-card");
      assert.deepEqual(await dialog.locator("[data-price]").allTextContents(),price);
      const card=await parts(dialog,"card");
      await dialog.locator(".sheet-footer button.primary").tap();
      await expect(dialog.locator("[data-mechanic=outcome]")).toHaveAttribute("data-total","12");
      await snapshot(kind+"-result");
      const result=await parts(dialog,"result");
      // The two different dialogs put their primary action at the same
      // physical position. Give the 270 ms duplicate-tap guard time to end.
      await page.waitForTimeout(310);
      await dialog.locator(".sheet-footer button").tap();
      await expect(dialog).toHaveCount(0);
      await page.waitForFunction(()=>!history.state?.__sheetLayer);
      const entry=stage.locator("[data-mechanic=history]");
      await expect(entry).toHaveAttribute("data-total","12");
      await expect(entry.locator("[data-fact=source]")).toHaveText(source);
      await snapshot(kind+"-history");
      const history=await parts(entry,"history");
      record.comparison.push({kind,source,price,row,card,result,history});
      // On 390 and 393 the next row is directly under the return button.
      // This is a deliberate next choice, not the second tap of a double tap.
      await page.waitForTimeout(310);
    }
  }
  async function chapters() {
    const rows=stage.locator("button.game-row-main");
    const n=await rows.count();
    for(let k=0;k<n;k++){
      const button=rows.nth(k);
      const owner=(await button.locator("[data-art]").getAttribute("data-art")).split(":")[1];
      const entry=owners.find(o=>o.id===owner);
      await button.tap();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(entry.name);
      const levels=dialog.locator(".demo-chapter select");
      const chapters=await levels.locator("option").allTextContents();
      assert.ok(chapters.length>0);
      for(const [index,level] of chapters.entries()) {
        if(index)await levels.selectOption({value:String(index)});
        await expect(levels).toHaveValue(String(index));
        const cards=dialog.locator("[data-award]");
        const items=await cards.evaluateAll(async xs=>Promise.all(xs.map(async row=>{
          const art=row.querySelector("[data-art]");
          await art.querySelector("img").decode();
          const control=row.querySelector("button");
          return {id:row.dataset.award,title:row.querySelector(".game-row-title").textContent,
            section:row.closest("section").querySelector("h3").textContent,art:art.dataset.art,
            size:Math.min(control.offsetWidth,control.offsetHeight)};
        })));
        assert.ok(items.length>0);
        if(index===0)await snapshot(owner+"-level"+level);
        const chapter={owner,level:Number(level),ids:[],opened:[]};
        record.chapters.push(chapter);
        for(const [i,item] of items.entries()){
          const f=features.get(item.id);
          assert.ok(f && item.title===f.name && item.art==="feature:"+item.id && item.size>=44,item.id);
          assert.deepEqual(grants.get(item.id)??[f.subclass??f.class,f.level],[owner,Number(level)],item.id);
          assert.equal(item.section,grants.has(item.id)?"По таблице уровня":f.optional?"Дополнительные правила":"Варианты и справка");
          chapter.ids.push(item.id);
          const target=cards.nth(i);
          const button=target.locator("button");
          // WebKit can keep the previous scroll offset while a longer set of
          // awards is replaced. Wait for the actual control inside the sheet.
          await button.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
          await expect(button).toBeInViewport({ratio:.75});
          await button.tap();
          await expect(button).toHaveAttribute("aria-expanded","true");
          const detail=target.locator(".rules");
          await expect(detail).toBeVisible();
          const issue=await detail.evaluate(el=>{
            const body=el.closest(".sheet-body");
            const open=body?.querySelectorAll("[data-award] button[aria-expanded=true]");
            return !el.innerText.trim() || open?.length!==1 ||
              el.scrollWidth>el.clientWidth+2 || (body && body.scrollWidth>body.clientWidth+2);
          });
          if(issue) fail("Ширина или пустой текст "+item.id);
          if(!i && !index && !k)await snapshot("opened-feature");
          chapter.opened.push(item.id);
        }
      }
      await close();
    }
  }
  try{
    await page.goto(source+"#blade");
    await stage.waitFor();
    const options=await page.locator('select[aria-label="Состояние"] option').evaluateAll(nodes=>nodes.map(o=>({
      id:o.value,title:o.textContent,section:o.parentElement.label})));
    if(summary.examples.length===0)summary.examples=options;
    assert.deepEqual(options,summary.examples);
    assert.equal(new Set(options.map(o=>o.id)).size,options.length);
    const identities=[];
    for(const {id,section} of options) {
      current=id;
      await page.locator('select[aria-label="Состояние"]').selectOption(id);
      await expect(stage).toHaveAttribute("data-example",id);
      await page.evaluate(()=>window.scrollTo(0,0));
      if(!await stage.locator(":scope > *").count())fail("Пустой пример");
      const initial=await snapshot();
      if(id==="comparison")await compareSources();
      if(id==="equipment")await equipment();
      if(id==="illustrations")await illustrations();
      if(id==="offhand"){
        const rows=stage.locator(".game-row-main"),part=dialog.locator("[data-effect]").first();
        const mark=dialog.getByRole("checkbox",{name:"Закрепить во второй руке",exact:true});
        const hand=dialog.locator("[data-fact=grip]");
        await expect(rows).toHaveCount(2);
        await rows.first().tap();
        await expect(hand).toHaveText("В руке");await expect(part).toHaveAttribute("data-formula","1к4 + 3");
        await snapshot("ready");await close();
        await rows.last().tap();await expect(hand).toHaveText("Вторая рука в этой атаке");
        await expect(mark).not.toBeChecked();await expect(part).toHaveAttribute("data-formula","1к4");
        await snapshot("automatic");await mark.tap();await expect(hand).toHaveText("Во второй руке");
        await expect(mark).toBeChecked();await snapshot("fixed");await close();
        await rows.first().tap();await expect(hand).toHaveText("Во второй руке");
        await expect(part).toHaveAttribute("data-formula","1к4");await snapshot("saved");
        await mark.tap();await expect(hand).toHaveText("В руке");
        await expect(part).toHaveAttribute("data-formula","1к4 + 3");await snapshot("cleared");await close();
      }
      if(id==="slots"){
        const cell=name=>stage.getByRole("button",{name,exact:true});
        const ordinary=cell("II · ячейка 3"),pact=cell("Договор II · ячейка 2");
        const checked=stage.locator('.slot-recovery[aria-pressed=true]');
        await expect(stage.locator(".slot-recovery:disabled")).toHaveCount(3);
        await expect(stage.locator(".slot-recovery .slot-square[data-empty]")).toHaveCount(2);
        await ordinary.tap();await expect(checked).toHaveCount(1);await expect(ordinary.locator("svg")).toBeVisible();
        await snapshot("ordinary");await pact.tap();await expect(checked).toHaveCount(1);
        await expect(ordinary).toHaveAttribute("aria-pressed","false");await expect(pact.locator("svg")).toBeVisible();
        await expect(pact.locator(".slot-square")).toHaveAttribute("data-pact","true");
        await snapshot("pact");await pact.tap();await expect(checked).toHaveCount(0);
        await snapshot("cancel");
      }
      if(id==="types")assert.equal(new Set(initial.parts.map(e=>e[2])).size,13);
      if(section==="Классы"){
        identities.push(...await stage.locator("[data-art]").evaluateAll(xs=>xs.map(x=>x.dataset.art)));
        await chapters();
      }
      const open=stage.locator("[data-open-card]");
      const count=await open.count();
      for(let i=0;i<count;i++) {
        await open.nth(i).tap();await expect(dialog).toBeVisible();
        await snapshot("open"+(i||""));
        if(id==="nested") {
          await dialog.locator(".game-row-info").tap();
          await expect(page.locator("dialog[open]")).toHaveCount(2);
          await snapshot("info");
          await dialog.locator(".sheet-close").tap();
          await expect(page.locator("dialog[open]")).toHaveCount(1);
          await expect(dialog.locator(".game-row-main")).toHaveAttribute("aria-pressed","true");
          // Two close buttons can share the same position. Wait for the
          // production guard against duplicate taps after dismissal.
          await page.waitForTimeout(310);
        }
        if(id==="edit") {
          const input=dialog.locator("input");
          await input.fill("28");await dialog.locator(".sheet-footer button.primary").tap();
          await expect(dialog.locator("[role=alert]")).toBeVisible();await snapshot("invalid");
          await input.fill("19");await dialog.locator(".sheet-footer button.primary").tap();
          await expect(stage.locator("[data-total='19']")).toBeVisible();
          await snapshot("paid"); continue;
        }
        if(id==="choose"){
          await dialog.locator("button[aria-pressed]").last().tap();
          await expect(dialog.locator("[data-times='4']")).toBeVisible();await snapshot("second");
        }
        if(id==="stale")await expect(dialog.locator(".sheet-footer button.primary")).toBeDisabled();
        if(id==="blocked"||id==="read")await expect(dialog.locator(".sheet-footer button.primary")).toHaveCount(0);
        if(id==="apply"||id==="hit"||id==="critical"){
          await dialog.locator(".sheet-footer button.primary").tap();
          const total=id==="apply"?32:id==="hit"?19:35;
          await expect(dialog.locator('[data-mechanic=outcome]')).toHaveAttribute("data-total",String(total));
          const {parts}=await snapshot("outcome");
          if(id==="hit")assert.deepEqual(parts.map(e=>e.slice(1)),[["1к6 + 3","piercing","7"],["3к6","psychic","12"]]);
        }
        if(id==="fumble")await expect(dialog.locator(".sheet-footer button.primary")).toHaveCount(0);
        await close();
      }
      if(id==="payment") {
        const names=["pact","created","ordinary"];
        for(const source of names){
          await stage.locator("button.game-row-main").tap();await expect(dialog).toBeVisible();
          const choices=dialog.locator("button[data-mechanic=slot-choice]");
          await expect(choices).toHaveCount(3);
          for(const exhausted of names.slice(0,names.indexOf(source))) {
            const button=choices.filter({has:page.locator(".slot-price[data-source="+exhausted+"]")});
            await expect(button).toBeDisabled();await expect(button).toContainText("0/");
          }
          const chosen=choices.filter({has:page.locator(".slot-price[data-source="+source+"]")});
          await chosen.tap();await expect(chosen).toHaveAttribute("aria-pressed","true");
          await expect(dialog.locator("[data-mode=preview]")).toHaveAttribute("data-source",source);
          await snapshot(source);
          await dialog.locator(".sheet-footer button.primary").tap();
          await expect(dialog).toHaveCount(0);
          await expect(stage.locator("[data-mechanic=history]")).toContainText(source==="pact"?"Договор":source==="created"?"Созданная":"Бард · II");
          await snapshot(source+"-paid");
        }
      }
      if(["added","select","technique","pending","ongoing","inspiration","isolated","auras","search","feature","cast","learn","rolling"].includes(id)){
        const selector=id==="feature"?"[data-mechanic=apply]":id==="technique"?".rider":id==="isolated"?".gear-equipped":["ongoing","cast","learn"].includes(id)?".game-row-control button":
          id==="rolling"?".demo-stack button:not(:disabled)":id==="auras"||id==="search"?":scope > button:not([data-mechanic])":"button.game-row-main";
        await stage.locator(selector).first().tap();await snapshot("changed");
        if(id==="isolated"){
          await expect(stage.locator(".gear-equipped input")).toBeChecked();
          await expect(dialog).toHaveCount(0);
          await stage.getByRole("button",{name:"Прервать концентрацию"}).tap();
          await expect(stage.locator("[data-kind=effect]")).toHaveCount(0);
          await expect(stage.locator(".gear-equipped input")).toBeChecked();
          await snapshot("ended");
        }
        if(id==="feature"||id==="cast"){
          await stage.locator("[data-open-card]").tap();await snapshot("apply");
          await dialog.locator(".sheet-footer button.primary").tap();
          if(id==="cast")await close();
          await expect(stage.locator("[data-open-card]")).toHaveCount(0);await snapshot("paid");
        }
      }
    }
    if(!summary.classes.length)summary.classes=identities;
    assert.deepEqual(summary.classes,identities);
    assert.equal(identities.length,121);
    assert.equal(new Set(identities).size,121);
    const listed=record.chapters.flatMap(c=>c.ids);
    assert.equal(listed.length,features.size);
    assert.deepEqual(new Set(listed),new Set(features.keys()));
    assert.deepEqual(record.chapters.flatMap(c=>c.opened),listed);
    assert.deepEqual(await page.evaluate(()=>window.touched),[]);
  }catch(e){fail(e.stack);await page.screenshot({path:resolve(folder,"error.png")}).catch(()=>{});}
  finally{await browser.close();await save();}
  console.log(profile,record.visits.length,"states",record.chapters.flatMap(c=>c.opened).length,"features",summary.errors.length,"issues");
}
summary.profiles.sort((a,b)=>profileNames.indexOf(a.name)-profileNames.indexOf(b.name));
summary.passed=!summary.errors.length&&summary.profiles.length===engines.length;
if(summary.passed)assert.deepEqual(summary.profiles.map(p=>p.name),profileNames);
await save();
if(summary.errors.length)process.exitCode=1;
