// Run after check-asset-catalog.mjs and asset-audit.mjs for the same personal PWA.
// Use MOBILE_BUILD, MOBILE_URL and MOBILE_SHA. No previous build.json is read.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { chromium, webkit, expect } from "@playwright/test";
import { seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { routes } from "./classRouteFixtures.mjs";
import { phones, referencePhone } from "./viewports.mjs";

const root=resolve("test-results/mobile");
const output=resolve(process.env.ASSET_AUDIT_OUT||resolve(root,"asset-audit"));
const folder=resolve(process.env.MOBILE_BUILD||"dist");
const pathFromRoot=path=>relative(root,path).split(sep).join("/");
const file=name=>resolve(output,name);
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const serialize=value=>JSON.stringify(value,null,2)+"\n";
const version=process.env.MOBILE_SHA||execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
assert.match(version,/^[0-9a-f]{40}$/, "MOBILE_SHA must be the full build revision");
assert(process.env.MOBILE_URL,"Set MOBILE_URL to the local preview of MOBILE_BUILD");
const baseURL=new URL("/",process.env.MOBILE_URL).href;
const script="tools/mobile/asset-groups.mjs";
const build={version,build:pathFromRoot(folder),baseURL,assets:{},files:{},engines:{}};
const observed=new Map();
const evidence=path=>{
  const bytes=readFileSync(path);
  build.files[pathFromRoot(path)]=sha(bytes);
  return bytes;
};
const load=path=>JSON.parse(evidence(path));
const sources=load(file("sources.json"));
const audit=load(file("summary.json"));
const index=load(resolve(root,"asset-catalog/checks.json"));
const catalogue=index.assets;
assert.equal(audit.status,"passed");
assert.equal(index.status,"passed");
assert.equal(index.batch,version.slice(0,7));
assert.equal(index.entry,"./"+audit.script);
assert.equal(audit.static.sourceDigest,sources.sourceDigest);
assert.deepEqual(audit.static.bypasses,[]);
assert.deepEqual(audit.engines.map(run=>run.engine).sort(),["chromium","webkit"]);

// The live origin, archived build and both pieces of prior evidence must agree.
for(const name of ["index.html",audit.script,audit.css]){
  const bytes=readFileSync(resolve(folder,name));
  const response=await fetch(new URL(name,baseURL));
  assert.equal(response.status,200,name);
  const digest=sha(bytes);
  assert.equal(sha(new Uint8Array(await response.arrayBuffer())),digest,name);
  if(name==="index.html") for(const asset of [audit.script,audit.css])
    assert(bytes.toString("utf8").includes("./"+asset),asset);
  build.assets[name]=digest;
}

for(const run of audit.engines) {
  const data=load(file(run.evidence));
  observed.set(run.engine,data.records);
  assert.deepEqual(run.errors,[]);
  assert.equal(run.offlineServerImages,0);
  assert.equal(run.screens,data.screens.length);
  assert.equal(run.keys,Object.keys(data.records).length);
  assert.equal(run.verifiedOfflineHashes,Object.keys(data.receipts).length);
  const viewports={};
  for(const {viewport,scale,phase} of data.screens) {
    assert.equal(phase,"offline");
    assert.equal(scale,100);
    assert(phones.some(p=>p.width===viewport.width&&p.height===viewport.height));
    viewports[viewport.width]=(viewports[viewport.width]||0)+1;
  }
  assert.equal(Object.keys(viewports).length,phones.length);
  for(const record of Object.values(data.records)) {
    const ref=catalogue[record.resolved];
    assert(ref,record.resolved);
    assert.equal(record.path,"/"+ref.path);
    assert.equal(record.file,ref.file);
    assert(record.shown>0);
  }
  for(const id of Object.keys(data.system))assert.equal(catalogue[id].kind,"system");
  for(const [name,receipt] of Object.entries(data.receipts))
    assert.equal(sha(readFileSync(resolve(folder,"assets",name))),receipt.sha256,name);
  for(const shot of run.examples) {
    const bytes=evidence(file(shot.file));
    assert.equal(sha(bytes),shot.sha256,shot.file);
    assert.equal(bytes.readUInt32BE(16),shot.viewport.width);
    assert.equal(bytes.readUInt32BE(20),shot.viewport.height);
    assert.equal(shot.scale,100);
  }
  build.engines[run.engine]={
    version:run.version,viewports,scale:100,classes:run.classes,tabs:run.tabs,
    families:Object.keys(run.categories).length,tags:run.tags,gameKeys:run.keys,
    systemKeys:run.systemSigns,hashes:run.verifiedOfflineHashes,
    examples:run.examples.length,offlineRequestsToServer:run.offlineServerImages,
  };
}

// One real druid reaches all twelve families via editing, spells, combat and wild shape.
const [druid,key,,spent]=routes.find(([f])=>f.classes[0].classId==="druid");
const checkpoint={build:build.build,version:build.version,script:audit.script,css:audit.css,engines:{}};
const families=[...new Set(Object.keys(catalogue).filter(k=>!k.startsWith("system:")).map(k=>k.split(":")[0]))].sort();
assert.equal(families.length,12);
for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH||undefined}:{});
  try {
    const context=await browser.newContext({baseURL,viewport:referencePhone,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"});
    const page=await context.newPage();
    const errors=watchErrors(page), out=checkpoint.engines[engine.name()]={version:browser.version(),checks:[],errors};
    page.setDefaultTimeout(8500);
    await page.goto("/");
    await page.evaluate(()=>Promise.race([
      navigator.serviceWorker.ready.then(()=>true),
      new Promise((_,reject)=>setTimeout(()=>reject(Error("Service worker did not become ready")),120000)),
    ]));
    await page.reload();
    assert(await page.evaluate(()=>!!navigator.serviceWorker.controller));
    await context.setOffline(true);
    const records=observed.get(engine.name());
    for (const viewport of phones) {
      const seed={...druid,id:"matrix-druid",backgroundId:"acolyte",used:{[key]:spent}};
      await page.setViewportSize(viewport);
      await seedCharacter(page,seed);
      const row={viewport,scale:100,groups:{}};
      const button=(root,name)=>root.getByRole("button",{name,exact:typeof name==="string"});
      const nav=page.locator(".bottomnav"),tab=label=>button(nav,label).tap();
      await expect(nav).toBeVisible();
      await expect(page.locator('script[type="module"][src]').first()).toHaveAttribute("src","./"+audit.script);
      await expect(page.locator('link[rel="stylesheet"]').first()).toHaveAttribute("href","./"+audit.css);
      const profile=await page.evaluate(()=>({online:navigator.onLine,worker:!!navigator.serviceWorker.controller,width:innerWidth,height:innerHeight,font:getComputedStyle(document.documentElement).fontSize}));
      assert.deepEqual(profile,{online:false,worker:true,...viewport,font:"16px"});
      const check=async (screen,...keys)=>{
        for(const key of keys){
          const target=page.locator('[data-art="'+key+'"]:visible').first();
          await expect(target).toBeVisible();
          await target.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
          await expect(target).toBeInViewport({ratio:.98});
          const data=await target.evaluate(async el=>{
            const img=el.querySelector("img");
            await img.decode();
            const {x,y,width,height}=img.getBoundingClientRect();
            const url=new URL(img.currentSrc);
            const cached=await caches.match(img.currentSrc);
            if(!cached?.ok||url.origin!==location.origin||!img.naturalWidth||!img.naturalHeight||el.closest("[inert]")||
              el.dataset.artError||getComputedStyle(img).objectFit!=="contain"||document.documentElement.scrollWidth>innerWidth+1)
              throw Error("Image unavailable or clipped "+el.dataset.art);
            const digest=await crypto.subtle.digest("SHA-256",await cached.arrayBuffer());
            return {x,y,width,height,path:url.pathname,sha256:[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,"0")).join("")};
          });
          assert(data.width>0&&data.height>0);
          assert(data.x>=-1&&data.y>=-1&&data.x+data.width<=viewport.width+1&&data.y+data.height<=viewport.height+1);
          const resolved=records[key].resolved;
          assert.equal(data.path,"/"+catalogue[resolved].path);
          assert.equal(data.sha256,sha(readFileSync(resolve(folder,catalogue[resolved].path))));
          row.groups[key.split(":")[0]]={key,resolved,screen,...data};
        }
      };
      await button(page,"Меню").tap();
      await button(page,/Редактировать.*раса/).tap();
      await check("Редактор","race:human","background:acolyte");
      await button(page,"Отмена").first().tap();
      await tab("Магия");
      await check("Магия","condition:concentration");
      await tab("Бой");
      await check("Бой","badge:moon","die:D20","resource:wild-shape","feature:moon-combat-wild-shape#0","spell:produce-flame","damage:fire","item:quarterstaff");
      await page.locator('[data-act="moon-combat-wild-shape"] .game-row-main').first().tap();
      await page.getByLabel("Поиск облика").fill("лютый");
      await page.locator('[data-shape="dire-wolf"] .game-row-main').first().tap();
      await page.getByText("Видели зверя · согласовано с мастером").tap();
      await button(page,/Стать волком/).tap();
      await check("Облик лютого волка","beast:dire-wolf","beastact:bite");
      assert.deepEqual(Object.keys(row.groups).sort(),families);
      assert.deepEqual(errors,[]);
      out.checks.push(row);
      console.log(engine.name(),viewport.width,viewport.height,"offline",Object.keys(row.groups).length);
    }
    assert.equal(out.checks.length,phones.length);
    await context.close();
  } finally { await browser.close(); }
}
checkpoint.status="passed";
checkpoint.controls=Object.values(checkpoint.engines).reduce((n,e)=>n+e.checks.reduce((m,c)=>m+Object.keys(c.groups).length,0),0);

const engines=Object.keys(checkpoint.engines);
assert.equal(checkpoint.controls,phones.length*families.length*engines.length);
for(const engine of engines) {
  const run=checkpoint.engines[engine];
  assert.deepEqual(run.errors,[]);
  assert.deepEqual(run.checks.map(row=>row.viewport),phones);
  for(const row of run.checks) {
    assert.equal(row.scale,100);
    assert.deepEqual(Object.keys(row.groups).sort(),families);
    for(const [family,image] of Object.entries(row.groups)){
      assert.equal(image.key.split(":")[0],family);
      assert.equal(image.path,"/"+catalogue[image.resolved].path);
    }
  }
}
for(const [path,expected] of Object.entries(build.files))
  assert.equal(sha(readFileSync(resolve(root,path))),expected,path);
writeFileSync(file("groups.json"),serialize(checkpoint));
evidence(file("groups.json"));
build.files[script]=sha(readFileSync(import.meta.filename));
build.offlineMatrix={profiles:phones,scale:100,engines,families,checks:checkpoint.controls};
build.script=script;
writeFileSync(file("build.json"),serialize(build));
console.log("Offline matrix:",checkpoint.controls,"checks,",Object.keys(build.files).length,"files");
