// Personal phone PWA. Install once with a clean profile, close the page and
// perform every inventory operation offline. MOBILE_BUILD and MOBILE_URL must
// identify the same local production build. --probe keeps the old holes visible
// and writes a separate diagnostic record that cannot count as acceptance.
import { waitForOfflineArt } from "./offline-ready.mjs";
import { chromium, expect } from "@playwright/test";
import { launchBrowser } from "./launch-browser.mjs";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative } from "node:path";
import assert from "node:assert/strict";
import { seedCharacter } from "../../e2e/helpers.ts";
import { packedName } from "@garizs/dnd-ui/drawings";
import { equipmentAction } from "../../src/rules/itemEquipment.ts";
import { resolveAsset, prepareImage } from "./art-source.mjs";
import { phoneFrame } from "./frame.mjs";
import { referencePhone } from "./viewports.mjs";
import { leo } from "./profiles.mjs";

const probe=process.argv.includes("--probe");
const BUILD=process.env.MOBILE_BUILD, baseURL=process.env.MOBILE_URL;
assert.ok(BUILD&&baseURL,"Укажите MOBILE_BUILD и MOBILE_URL локальной PWA");
assert.ok(["localhost","127.0.0.1"].includes(new URL(baseURL).hostname));
const build=resolve(BUILD);
const ro=resolve("test-results/mobile"), out=resolve(ro,"filled-items",probe?"probe":"");
const rel=path=>relative(ro,path).replaceAll("\\","/");
const load=async path=>JSON.parse(await readFile(path,"utf8"));
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const textHash=data=>hash(JSON.stringify(data,(_,v)=>
  v && typeof v==="object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v));
const registry=probe?(await load("../fill-art/before.json")).missing:await load("src/data/mobile-art.json");
const index=await load("node_modules/@garizs/dnd-ui/dist/registry/art-index.json"),lock=await load("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json");
const equipment=await load("src/data/gen/equipment.json"),magicItems=await load("src/data/gen/magicItems.json");
const targets=Object.keys(registry).filter(key=>key.startsWith("item:")).sort();
assert.equal(targets.length,60,"Контроль полноты ранее отсутствовавших предметов");
const controls=["item:cloak-of-protection"];
const info=key=>{
  const id=key.slice(5), base=equipment.find(v=>v.id===id), magic=magicItems.find(v=>v.id===id);
  assert.notEqual(!!base,!!magic,"Неоднозначный ID "+id);
  const expected=equipmentAction({base,magic}), inverse=equipmentAction({base,magic,equipped:true});
  return {key,id,name:(base??magic).name,base,magic,expected,inverse};
};
const all=[...targets,...controls].map(info).sort((a,b)=>Number(!!a.magic)-Number(!!b.magic));
const viewport=referencePhone;
const report={
  mode:probe?"probe":"offline",status:"started",baseURL,build:rel(build),started:new Date().toISOString(),
  viewport,script:"tools/mobile/filled-items.mjs",
  scope:"Личный лист. Установка новой PWA, закрытие страницы и все операции в автономном режиме. Настройка проверяется отдельно на плаще защиты, который не входит в 60. Ручной бросок задаётся пользователем.",
  source:probe?"../fill-art/before.json":"src/data/mobile-art.json",
  coverage:{requested:targets.length,ordinary:all.filter(r=>targets.includes(r.key)&&r.base).length,
    magic:all.filter(r=>targets.includes(r.key)&&r.magic).length},
  pwa:{navigations:[]},assets:{},items:{},controls:{},screens:[],errors:[],
};
await mkdir(out,{recursive:true});
const save=()=>writeFile(resolve(out,"summary.json"),JSON.stringify(report,null,2)+"\n");
const imgMap=new Map(),entries=new Map();
for(const r of all) {
  const {key,id,name,base,magic,expected}=r;
  const target=targets.includes(key),file=index[key]??null;
  const record={key,id,name,type:base?"ordinary":"magic",attune:!!magic?.attune,command:expected.command,
    file,images:[],steps:[],status:"pending"};
  if(target&&!probe) {
    assert.equal(registry[key].file,file,key+" не совпадает с реестром");
    record.source=registry[key].source;
    record.kind=registry[key].kind;
    assert.ok(record.source&&record.kind&&file,key);
  }
  (target?report.items:report.controls)[key]=record;
  entries.set(key,record);
  if(!file) {
    assert.ok(probe&&target,"Нет рисунка "+key);
    continue;
  }
  assert.ok(lock[file],"Нет хеша "+file);
  const path="/assets/"+packedName(file,lock[file]);
  record.path=path;
  if(!imgMap.has(path)){
    const ready=await prepareImage(await resolveAsset(file,lock[file]));
    const bytes=await readFile(resolve(build,path.slice(1)));
    assert.ok(bytes.equals(ready),"Не совпадает упакованный файл "+path);
    const v=report.assets[path]={file,sourceSha256:lock[file],packedSha256:hash(bytes),bytes:bytes.length,keys:[]};
    imgMap.set(path,v);
  }
  imgMap.get(path).keys.push(key);
}
const commandItems=all.filter(r=>targets.includes(r.key)&&r.expected.command);
assert.deepEqual(commandItems.map(r=>r.expected.kind).sort(),["hold","wear"]);
assert.ok(all.filter(r=>targets.includes(r.key)).every(r=>!r.magic?.attune),"Изменился перечень настраиваемых предметов");
const html=await readFile(resolve(build,"index.html"),"utf8");
report.bundle=html.match(/<script[^>]+src="([^"]+)"/)?.[1];
report.stylesheet=html.match(/<link[^>]*rel="stylesheet"[^>]+href="([^"]+)"/)?.[1];
assert.ok(report.bundle&&report.stylesheet);
const browser=await launchBrowser(chromium);
report.engine="Chromium "+browser.version();
const context=await browser.newContext({baseURL,viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:"ru-RU",reducedMotion:"reduce"});
let page,phase,activeKey;
const received=new Set();
const newPage=async()=>{
  const p=await context.newPage();
  p.setDefaultTimeout(6500);
  p.setDefaultNavigationTimeout(45000);
  p.on("pageerror",e=>report.errors.push(e.message));
  p.on("response",response=>{
    const path=new URL(response.url()).pathname;
    if(response.request().isNavigationRequest())
      report.pwa.navigations.push({path,status:response.status(),fromServiceWorker:response.fromServiceWorker()});
    if(response.fromServiceWorker()&&response.ok()&&imgMap.has(path))received.add(path);
  });
  return p;
};
const nav=name=>page.locator(".bottomnav").getByRole("button",{name,exact:true}).tap();
const dialog=()=>page.locator("dialog[open]").last();
const button=(name,scope=dialog())=>scope.getByRole("button",{name,exact:typeof name==="string"});
const tap=async(name,scope)=>await button(name,scope).tap();
const settle=async()=>await page.evaluate(async()=>{
  await document.fonts.ready;
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
});
const center=async node=>{
  await node.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await settle();
};
const close=async()=>{
  const handle=await dialog().elementHandle();
  await dialog().locator(".sheet-close").tap();
  await handle.waitForElementState("hidden");
};
const state=()=>page.evaluate(()=>{
  const {chars,currentId,history}=JSON.parse(localStorage.getItem("dnd-sheet-v1")).state;
  const {inventory,name,classes,hp,skills,spells,slotsUsed,money,notes}=chars[currentId];
  // Optional bases are omitted on first save and materialise as null when
  // parsed from the local store. Canonicalise only that representation.
  return {currentId,name,classes,hp,skills,spells,slotsUsed,money,notes,
    inventory:inventory.map(item=>({baseId:null,...item})),history};
});
const row=entry=>page.locator('[data-gear-uid="'+entry.uid+'"]');
const press=entry=>row(entry).locator(".game-row-main").tap();
const itemState=async entry=>(await state()).inventory.find(item=>item.uid===entry.uid);
const recordFile=async (stem,note)=>{
  const name=resolve(out,stem+".png"), file=rel(name);
  await settle();
  const meta=await page.evaluate(()=>{
    const d=document,top=[...d.querySelectorAll("dialog[open]")].at(-1),scope=top?.querySelector(".sheet-body")??d.documentElement;
    return {bundle:d.querySelector("script[type=module][src]")?.getAttribute("src"),
      stylesheet:d.querySelector("link[rel=stylesheet]")?.getAttribute("href"),
      online:navigator.onLine,overflow:scope.scrollWidth-scope.clientWidth,
      visibleIds:top?undefined:[...d.querySelectorAll(".gear-entry .game-row-main > .game-art")].filter(e=>{
        const b=e.getBoundingClientRect();
        return b.top>d.querySelector(".player-bar").getBoundingClientRect().bottom&&b.bottom<d.querySelector(".bottomnav").getBoundingClientRect().top;
      }).map(e=>e.dataset.art)};
  });
  assert.equal(meta.bundle,report.bundle);assert.equal(meta.stylesheet,report.stylesheet);
  assert.equal(meta.online,false);assert.ok(meta.overflow<=1,stem+" выходит за экран");
  const bytes=probe?await page.screenshot({path:name}):await phoneFrame(page,{path:name});
  const sha256=hash(bytes);
  const proof={file,sha256,note,...meta};
  report.screens.push(proof);
  if(!probe){
    const sample=await load(resolve(ro,"geometry/samples",file+".json"));
    assert.equal(sample.file,file);assert.equal(sample.sha256,sha256);assert.equal(sample.bundle,report.bundle);
    assert.deepEqual(sample.issues,[],file);
    proof.controls=sample.controls;
  }
  return file;
};
async function art(entry,node,step,note) {
  const {key,id,path}=entry;
  const el=node.locator('[data-art="'+key+'"]').first();
  await expect(el).toHaveAttribute("data-art",key);
  const data=await el.evaluate(async(x,missing)=>{
    const b=x.getBoundingClientRect(),img=x.querySelector("img"),d=document;
    const top=[...d.querySelectorAll("dialog[open]")].at(-1);
    const clippedBy=top?.getBoundingClientRect();
    const upper=clippedBy?.top??d.querySelector(".player-bar").getBoundingClientRect().bottom;
    const lower=clippedBy?.bottom??d.querySelector(".bottomnav").getBoundingClientRect().top;
    const container=x.closest(".game-row-main,.sheet-title,.game-row")??x.parentElement;
    const hit=d.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
    const proof={box:[b.x,b.y,b.width,b.height].map(Math.round),visible:b.left>=0&&b.right<=innerWidth+1&&b.top>=upper-1&&b.bottom<=lower+1&&container.contains(hit),
      error:x.dataset.artError??null};
    if(missing)return {...proof,empty:!img};
    if(!img)throw Error("Нет img · "+x.dataset.art);
    await img.decode();
    const r=img.getBoundingClientRect(),size=Math.round(r.width);
    async function pixels(n){
      const canvas=d.createElement("canvas");canvas.width=canvas.height=n;
      const g=canvas.getContext("2d");
      const k=Math.min(n/img.naturalWidth,n/img.naturalHeight),w=img.naturalWidth*k,h=img.naturalHeight*k;
      g.drawImage(img,(n-w)/2,(n-h)/2,w,h);
      const px=g.getImageData(0,0,n,n).data;
      const hash=await crypto.subtle.digest("SHA-256",px);
      let painted=0,low=255,high=0;
      for(let i=0;i<px.length;i+=4)if(px[i+3]>24){
        painted++; const l=(px[i]+px[i+1]+px[i+2])/3; low=Math.min(l,low);high=Math.max(l,high);
      }
      return {size:n,painted,range:Math.round(high-low),sha256:[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,"0")).join("")};
    }
    const overflow=Math.max(0,b.left-r.left,b.top-r.top,r.right-b.right,r.bottom-b.bottom);
    return {...proof,url:img.currentSrc,natural:[img.naturalWidth,img.naturalHeight],
      imageBox:[r.x,r.y,r.width,r.height].map(Math.round),overflow,
      fit:getComputedStyle(img).objectFit,work:await pixels(size),sha40:(await pixels(40)).sha256};
  },!path);
  assert.ok(data.visible,key+" · "+step+" не виден "+data.box);
  if(path){
    assert.equal(data.error,null,key);
    assert.equal(data.url,new URL(path,baseURL).href,key+" неверная ссылка");
    assert.ok(data.natural.every(n=>n>0)&&data.work.painted>16&&data.work.range>5,key+" пустые пиксели");
    assert.ok(data.overflow<=0.5,key+" · "+step+" рисунок выходит за рамку на "+data.overflow+" px");
    assert.equal(data.fit,"contain",key+" · рисунок должен сохранять пропорции");
    const asset=imgMap.get(path);
    asset.sha40??=data.sha40;
    assert.equal(data.sha40,asset.sha40,key+" расхождение рисунка");
  }else assert.ok(data.empty&&data.error==="unmapped",key+" ожидается незаполненное место");
  const file=await recordFile(id+"-"+step,note);
  entry.images.push({step,file,...data});
  return data;
}
const offlineStart=async()=>{
  page=await newPage();
  const response=await page.goto("/");
  assert.ok(response?.fromServiceWorker()&&response.ok(),"Пуск без сети не обслужен service worker");
  const profile=await page.evaluate(()=>({online:navigator.onLine,controller:navigator.serviceWorker.controller?.scriptURL}));
  assert.ok(profile.controller&&!profile.online);
  await nav("Вещи");await page.locator(".inventory").waitFor();
  return {...profile,status:response.status(),fromServiceWorker:response.fromServiceWorker()};
};
async function install(){
  phase="Чистая установка";
  page=await newPage();
  await seedCharacter(page,{...leo,inventory:[],used:{}});
  assert.deepEqual(report.pwa.navigations,[{path:"/",status:200,fromServiceWorker:false}],"Требуется чистый профиль");
  await page.locator(".bottomnav").waitFor();
  await waitForOfflineArt(page);
  const data=await page.evaluate(async paths=>{
    const worker=await Promise.race([navigator.serviceWorker.ready,new Promise((_,fail)=>setTimeout(()=>fail(Error("PWA timeout")),150000))]);
    const urls=[];
    for(const name of await caches.keys()){
      const cache=await caches.open(name);
      for(const r of await cache.keys())urls.push(new URL(r.url).pathname);
    }
    return {worker:worker.active?.scriptURL,state:worker.active?.state,cached:urls.length,missing:paths.filter(path=>!urls.includes(path))};
  },[...imgMap.keys()]);
  report.pwa.install=data;
  report.pwa.install.state=await page.evaluate(async()=>{
    const worker=(await navigator.serviceWorker.ready).active;
    if(worker.state!=="activated")await new Promise((res,rej)=>{
      worker.addEventListener("statechange",()=>{if(worker.state==="activated")res();});
      setTimeout(()=>rej(new Error("Сбой активации PWA")),12000);
    });
    return worker.state;
  });
  assert.deepEqual(data.missing,[]);
  assert.ok((await page.reload())?.fromServiceWorker());
  await page.close();
  await context.setOffline(true);
  report.pwa.coldStart=await offlineStart();
  const actual=await page.evaluate(async paths=>{
    const res={};
    for(const path of paths){
      const response=await fetch(path);
      const bytes=await response.arrayBuffer();
      const hash=await crypto.subtle.digest("SHA-256",bytes);
      res[path]={ok:response.ok,type:response.headers.get("content-type"),bytes:bytes.byteLength,
        sha256:[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,"0")).join("")};
    }
    return res;
  },[...imgMap.keys()]);
  for(const [path,asset] of imgMap){
    const item=asset.offline=actual[path];
    assert.ok(item.ok&&item.type.startsWith("image/"),path);
    assert.equal(item.sha256,asset.packedSha256,path+" не совпал хеш кэшированных данных");
    assert.equal(item.bytes,asset.bytes);
    assert.ok(received.has(path),path+" не получен из service worker");
  }
  report.pwa.servedAssets=received.size;
  const before=await state();
  assert.deepEqual(before.inventory,[]);
  return before;
}

async function addAll(){
  phase="Поиск в каталоге";
  await tap("+ Добавить",page);
  const search=dialog().getByLabel("Поиск в каталоге");
  let magicTab=false, added=0;
  for(const r of all){
    activeKey=r.key;
    const entry=entries.get(r.key);
    if(r.magic&&!magicTab){await tap("Магические");magicTab=true;}
    await search.fill(r.name);
    const choice=dialog().locator(".catalog-item").filter({has:page.locator('[data-art="'+r.key+'"]')});
    await expect(choice).toHaveCount(1);
    await expect(choice.locator(".game-row-title")).toContainText(r.name);
    await center(choice);
    const pic=await art(entry,choice,"catalog","Каталог · "+r.name);
    assert.ok(pic.box[2]>=36);
    await choice.locator(".preset-add").tap();
    const st=await state();
    assert.equal(st.inventory.length,++added);
    const item=st.inventory.at(-1);
    assert.equal(item.magicId??item.baseId,r.id);
    assert.ok(item.uid&&!item.equipped&&!item.attuned);
    entry.uid=item.uid;entry.initial=item;
    if(added%10===0){console.log("catalog",added);await save();}
  }
  await close();
  assert.equal(new Set([...entries.values()].map(i=>i.uid)).size,all.length);
  report.order=await page.locator(".gear-entry .game-row-main > .game-art").evaluateAll(nodes=>nodes.map(n=>n.dataset.art));
  assert.deepEqual(report.order.slice().sort(),[...entries.keys()].sort());
}
async function allCards(){
  phase="Рюкзак и чтение карточек";
  const before=await state();
  let checked=0;
  for(const r of all){
    activeKey=r.key;
    const entry=entries.get(r.key),tr=row(entry);
    await expect(tr.locator(".game-row-title").first()).toContainText(r.name);
    await expect(tr.locator(".gear-bond-button")).toHaveCount(r.magic?.attune?1:0);
    const toggle=tr.locator('input[type="checkbox"]');
    await expect(toggle).toHaveCount(r.expected.checkbox?1:0);
    if(r.expected.checkbox)await expect(toggle).toHaveAttribute("title",r.expected.command);
    await center(tr);
    const pic=await art(entry,tr,"list","Вещи · "+r.name);
    assert.equal(pic.box[2],40);
    await press(entry);
    await expect(dialog().locator("h2").first()).toHaveText(r.name);
    await settle();
    const head=await art(entry,dialog().locator(".sheet-title").first(),"card","Карточка · "+r.name);
    assert.equal(head.box[2],72);
    await expect(dialog().locator(".gear-bond")).toHaveCount(r.magic?.attune?1:0);
    const buttons=dialog().locator(".sheet-footer button");
    await expect(buttons).toHaveCount(r.expected.command?1:0);
    if(r.expected.command)await expect(buttons).toHaveText(r.expected.command);
    await expect(dialog().locator(".gear-use")).toHaveCount(0);
    if(r.magic&&!r.magic.attune){
      const rule=dialog().locator("details").filter({hasText:"Вручную · правило предмета"});
      await expect(rule).toHaveCount(1);
      assert.equal(await rule.evaluate(el=>el.open),true);
      const rendered=await rule.innerText();
      entry.rule={heading:await rule.locator("summary").innerText(),sha256:hash(rendered),
        sourceHash:textHash(r.magic.desc),length:rendered.length,tail:rendered.slice(-145)};
      assert.ok(rendered.length>35);
    }
    if(r.expected.command&&targets.includes(r.key)){
      const commands=r.expected.kind==="hold"?["Взять в руку","Убрать"]:["Надеть","Снять"];
      assert.deepEqual([r.expected.command,r.inverse.command],commands,"Неверная пара команд "+r.key);
      phase=r.expected.command;
      await tap(r.expected.command);
      const worn=await itemState(entry);
      assert.deepEqual(worn,{...entry.initial,equipped:true});
      await expect(dialog().locator(".sheet-footer button")).toHaveText(r.inverse.command);
      await art(entry,dialog().locator(".sheet-title").first(),"active",r.expected.command+" · "+r.name);
      entry.steps.push({action:r.expected.command,item:worn});
      await tap(r.inverse.command);
      assert.deepEqual(await itemState(entry),entry.initial);
      entry.steps.push({action:r.inverse.command,item:entry.initial});
    }
    await close();
    if(r.expected.command&&targets.includes(r.key)){
      await center(tr);await toggle.tap();
      await expect(toggle).toBeChecked();
      const held=await itemState(entry);
      assert.deepEqual(held,{...entry.initial,equipped:true});
      await center(tr);
      await art(entry,tr,"toggled","Сменить положение из списка и убедиться в том же ID");
      await toggle.tap();
      await expect(toggle).not.toBeChecked();
      assert.deepEqual(await itemState(entry),entry.initial);
      entry.steps.push({action:"Смена положения из списка в обе стороны",returned:true});
    }
    entry.status=entry.file?"verified":"unmapped";
    phase="Рюкзак и чтение карточек";
    checked++;
    if(checked%10===0){console.log("cards",checked);await save();}
  }
  assert.deepEqual(await state(),before,"Просмотр или смена экипировки затронули посторонние данные");
  const byPath=new Map();
  for(const r of Object.values(report.items))if(r.path) {
    if(!byPath.has(r.path))byPath.set(r.path,[]);
    byPath.get(r.path).push(r);
  }
  report.shared=[];
  for(const [path,group] of byPath)if(group.length>1){
    assert.equal(new Set(group.map(i=>i.name)).size,group.length);
    const manual=group.filter(i=>i.rule);
    assert.equal(new Set(manual.map(i=>i.rule.sha256)).size,manual.length);
    report.shared.push({path,items:group.map(i=>({key:i.key,name:i.name,rule:i.rule?.sha256}))});
  }
}
async function checkBond(){
  phase="Настройка и прекращение связи";
  const entry=entries.get(controls[0]);
  activeKey=entry.key;
  const tr=row(entry),toggle=tr.locator('input[type="checkbox"]');
  await center(tr);
  await toggle.tap();
  await expect(toggle).toBeChecked();
  for(const linking of [true,false]){
    const sign=linking?"attune":"release";
    await center(tr);await tr.locator(".gear-bond-button").tap();
    await expect(dialog().locator("h2").first()).toHaveText(linking?"Настроить предмет":"Прекратить связь");
    const option=dialog().locator(".game-row").filter({hasText:entry.name}).first();
    await center(option);
    await art(entry,option,sign+"-choice","Контрольная вещь · "+(linking?"начало настройки":"прекращение связи"));
    await tap("Короткий отдых");
    const rest=dialog().locator(".bond-choice").filter({hasText:entry.name}).first();
    await center(rest.locator('[data-art="'+entry.key+'"]'));
    await art(entry,rest,sign+"-rest","Выбран тот же плащ в коротком отдыхе");
    await tap("Завершить короткий отдых");
    await tap("Готово");
    const item=await itemState(entry);
    assert.ok(item.equipped);assert.equal(item.attuned,linking);
    await expect(tr.locator(".gear-bond-button")).toHaveAttribute("aria-pressed",String(linking));
    await center(tr);await art(entry,tr,sign+"-end","Сохранённая связь · "+(linking?"есть":"нет"));
    entry.steps.push({action:sign,item});
    await page.reload();await nav("Вещи");
    assert.deepEqual(await itemState(entry),item);
  }
  await center(tr);await toggle.tap();
  assert.deepEqual(await itemState(entry),entry.initial);
}
async function manualEffect(){
  phase="Личный эффект без расхода предмета";
  const test=commandItems.find(r=>r.expected.kind==="hold");
  const entry=entries.get(test.key);
  activeKey=entry.key;
  const tr=row(entry);
  await center(tr);await press(entry);
  const note="Личная заметка для проверки автономного сохранения";
  await dialog().getByLabel("Личная заметка").fill(note);
  await tap("Изменить предмет");
  await dialog().locator('[name="effectDice"]').fill("1к6");
  await tap("Сохранить");
  const edited=await itemState(entry);
  assert.equal(edited.uid,entry.uid);
  assert.equal(edited.notes,note);
  assert.match(edited.stats.effectDice,/^1[кd]6$/);
  const before=await state();
  const effect=button(/Бросить эффект/);
  await center(effect);
  await art(entry,effect,"manual","Добавлен собственный ручной бросок 1к6, без изменения основания");
  await effect.tap();
  await expect(dialog().locator("h2").first()).toContainText(entry.name);
  await page.waitForTimeout(900);
  const after=await state();
  assert.equal(after.history.length,before.history.length+1);
  assert.deepEqual(after.history[0].faces.map(f=>f.d),[6]);
  assert.deepEqual({...after,history:[]},{...before,history:[]});
  entry.steps.push({action:"Пользовательский эффект",total:after.history[0].total,edited});
  await art(entry,dialog().locator(".sheet-title").first(),"roll","Результат 1к6 · тот же предмет и заметка");
  await tap("Готово");
  await close();
  return after;
}
try {
  const initial=await install();
  await addAll();
  const added=await state();
  report.inventory={added:textHash(added.inventory),count:added.inventory.length};
  await allCards();
  await checkBond();
  const before=await state();
  assert.deepEqual(before.inventory,added.inventory);
  const manual=await manualEffect();
  phase="Повторный пуск без сети";
  await page.close();
  report.pwa.restart=await offlineStart();
  const saved=await state();
  assert.deepEqual(saved.inventory,manual.inventory);
  for(const field of ["currentId","name","classes","hp","skills","slotsUsed","money","notes","spells"])
    assert.deepEqual(saved[field],initial[field],field);
  report.inventory.beforeRestart=textHash(manual.inventory);
  report.inventory.afterRestart=textHash(saved.inventory);
  assert.equal(saved.inventory.length,all.length);
  const ids=await page.locator("[data-gear-uid]").evaluateAll(nodes=>nodes.map(el=>el.dataset.gearUid));
  assert.deepEqual(ids.sort(),saved.inventory.map(i=>i.uid).sort());
  for(const entry of entries.values()){
    const item=saved.inventory.find(i=>i.uid===entry.uid);
    if(!entry.steps.some(s=>s.edited))assert.deepEqual(item,entry.initial);
    entry.reloaded={uid:item.uid,qty:item.qty,equipped:item.equipped,attuned:item.attuned};
  }
  const loaded=await page.locator(".gear-entry .game-row-main > .game-art").evaluateAll(async nodes=>
    Promise.all(nodes.map(async el=>{
      const img=el.querySelector("img");
      if(img)await img.decode();
      return {uid:el.closest("[data-gear-uid]").dataset.gearUid,key:el.dataset.art,
        url:img?.currentSrc,width:img?.naturalWidth,error:el.dataset.artError};
    })));
  assert.equal(loaded.length,all.length);
  for(const image of loaded){
    const entry=entries.get(image.key);
    assert.equal(entry.uid,image.uid);
    if(entry.path){
      assert.equal(image.url,new URL(entry.path,baseURL).href);
      assert.ok(image.width>0&&!image.error,image.key);
    }else assert.ok(probe&&image.error==="unmapped");
    entry.reloaded.image=image;
  }
  report.pwa.redecoded=loaded.filter(i=>i.width>0).length;
  const touched=entries.get(commandItems.find(r=>r.expected.kind==="hold").key);
  await center(row(touched));await press(touched);
  await art(touched,dialog().locator(".sheet-title").first(),"restart","Повторная загрузка сохранённого предмета");
  await expect(dialog().getByLabel("Личная заметка")).toHaveValue((await itemState(touched)).notes);
  assert.deepEqual(report.errors,[]);
  const rows=Object.values(report.items);
  report.coverage.verified=rows.filter(v=>v.status==="verified").length;
  report.coverage.unmapped=rows.filter(v=>v.status==="unmapped").length;
  report.coverage.targetsWithCommand=commandItems.map(i=>i.key);
  report.coverage.controlAttunement=controls[0];
  report.coverage.images=report.screens.length;
  const checkedFrames=[...entries.values()].flatMap(i=>i.images.filter(image=>image.url));
  report.coverage.measuredImages=checkedFrames.length;
  report.coverage.maxOverflow=Math.max(0,...checkedFrames.map(i=>i.overflow));
  report.coverage.distinctURLs=new Set(rows.map(r=>r.path).filter(Boolean)).size;
  if(!probe)assert.equal(report.coverage.verified,targets.length);
  assert.deepEqual(report.pwa.navigations.slice(1).map(v=>v.fromServiceWorker),[true,true,true,true,true]);
  report.coverage.sizes=Object.fromEntries(["catalog","list","card"].map(step=>[
    step,[...new Set(rows.map(r=>r.images.find(i=>i.step===step).box[2]))]
  ]));
  // A compact set of untouched list frames for visual review, with each
  // illustration at the same 40 px size and on the same surface as in play.
  const remaining=new Set(targets),frames=report.screens.filter(s=>s.visibleIds?.length);
  report.reviewFrames=[];
  while(remaining.size){
    const count=frame=>frame.visibleIds.filter(k=>remaining.has(k)).length;
    const best=frames.sort((a,b)=>count(b)-count(a))[0];
    assert.ok(best&&count(best),"Не все 60 иллюстраций видны в списке");
    const keys=best.visibleIds.filter(k=>remaining.has(k));
    for(const key of keys)remaining.delete(key);
    report.reviewFrames.push({file:best.file,sha256:best.sha256,keys});
  }
  report.coverage.distinctPixelHashes=new Set(rows.filter(r=>r.path).map(r=>imgMap.get(r.path).sha40)).size;
  report.visualScope="Измерения подтверждают доставку, область видимости и совпадение пикселей между экранами. Узнаваемость оценивается отдельно по reviewFrames.";
  report.status=probe?"diagnostic":"passed";
}catch(e){
  report.status="failed";
  report.failure={phase,activeKey,message:String(e.message).slice(0,700)};
  console.error(report.failure,e.stack.slice(-460));
  if(page&&!page.isClosed())await page.screenshot({path:resolve(out,"failure.png")}).catch(()=>{});
  process.exitCode=1;
}finally{
  await context.close();
  await browser.close();
  report.finished=new Date().toISOString();
  await save();
  console.log(report.status,report.coverage);
}
