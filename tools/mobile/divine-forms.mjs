// MOBILE_BUILD=test-results/mobile/build-N MOBILE_URL=http://127.0.0.1:PORT node tools/mobile/divine-forms.mjs
// A focused run accepts form IDs (without "beast:") and writes a separate partial report.
import { waitForOfflineArt } from "./offline-ready.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import { expectNoGarbage, expectNoOverflow, seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { packedName } from "@garizs/dnd-ui/drawings";
import { phoneFrame } from "./frame.mjs";
import { phone } from "./viewports.mjs";
import { prepareImage, resolveAsset } from "./art-source.mjs";

// Frozen cohort from the original audit, independent of the current mappings.
const cohort = [
  "camel", "elephant", "flying-snake", "giant-centipede", "giant-fire-beetle", "giant-goat",
  "giant-lizard", "giant-sea-horse", "giant-vulture", "goat", "killer-whale", "lion",
  "lizard", "mammoth", "mule", "plesiosaurus", "rhinoceros", "sea-horse", "stirge",
  "triceratops", "vulture",
];
const args = process.argv.slice(2);
const ids = args.length ? [...new Set(args)] : cohort;
for (const id of ids) assert(cohort.includes(id), "Unknown form " + id);
const json = path => JSON.parse(readFileSync(path, "utf8"));
const source = name => new URL("../../src/data/" + name + ".json", import.meta.url);
const before = new URL("../../../fill-art/before.json", import.meta.url);
if (existsSync(before)) assert.deepEqual(Object.keys(json(before).missing).slice(37,58), cohort.map(id=>"beast:"+id));
const registry = existsSync(source("mobile-art")) ? json(source("mobile-art")) : {};
const beasts = json(source("beasts"));
const index = json(new URL("../../node_modules/@garizs/dnd-ui/dist/registry/art-index.json", import.meta.url));
const lock = json(new URL("../../node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json", import.meta.url));
const sha = buf => createHash("sha256").update(buf).digest("hex");
const baseURL = process.env.MOBILE_URL;
assert(baseURL && process.env.MOBILE_BUILD, "Set MOBILE_URL and MOBILE_BUILD to the same production build");
const build = resolve(process.env.MOBILE_BUILD);
const root = resolve("test-results/mobile");
const group = args.length ? "divine-forms-focus" : "divine-forms";
const out = resolve(root,group);
await mkdir(out,{recursive:true});
const html = readFileSync(resolve(build,"index.html"),"utf8");
const entry = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
assert(entry?.includes("assets/index-"), "Expected a packaged entry point");
const options = {baseURL,viewport:phone(430),isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"};
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const report = {
  baseURL, entry, entryHash:sha(readFileSync(resolve(build,entry))), viewport:options.viewport,
  browser:"Chromium "+browser.version(), level:18, expected:cohort.length, partial:!!args.length,
  status:"running", errors:[], cases:[], started:new Date().toISOString(),
};
const save = () => writeFile(resolve(out,"summary.json"),JSON.stringify(report,null,2)+"\n");
const checkEntry = async page => {
  assert.equal(await page.locator('script[type="module"][src]').first().getAttribute("src"),entry);
};
const state = p => p.evaluate(()=>{
  const {state}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
  const c=state.chars[state.currentId];
  return {id:c.id,form:c.vitals?.form??null,hp:c.hp.current,spent:c.used["wild-shape"]??0,
    bonus:c.turn?.bonus??null,seen:c.profiles?.divine?.wildSeen??[]};
});

async function inspect(scope) {
  return scope.evaluate(async owner=>{
    const arts=Array.from(owner.querySelectorAll('[data-art^="beast:"]'));
    const art=arts[0];
    const result={count:arts.length,key:art?.dataset.art??null,error:art?.dataset.artError??null,visible:false};
    const img=art?.querySelector("img");
    if (!img) return result;
    await img.decode();
    const box=img.getBoundingClientRect();
    const frame=img.closest(".game-art");
    if(frame!==art) return {...result,error:"image outside its .game-art"};
    const rect=frame.getBoundingClientRect();
    const edges=({left,top,right,bottom})=>({left,top,right,bottom});
    const inset={left:box.left-rect.left,top:box.top-rect.top,
      right:rect.right-box.right,bottom:rect.bottom-box.bottom};
    // Width alone cannot detect an intrinsically tall image overflowing its grid.
    const contained=Object.values(inset).every(distance=>distance>=-1/64);
    const clip=img.closest(".sheet-body")?.getBoundingClientRect();
    const inside=box.top>=0 && box.left>=0 && box.right<=innerWidth+1 && box.bottom<=innerHeight+1
      && (!clip || (box.top>=clip.top-1 && box.bottom<=clip.bottom+1));
    const foreground=[.15,.5,.85].every(dx=>[.15,.5,.85].every(dy=>{
      const hit=document.elementFromPoint(box.left+box.width*dx,box.top+box.height*dy);
      return hit && (hit.contains(img) || art.parentElement.contains(hit));
    }));
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=42;
    const ctx=canvas.getContext("2d");
    ctx.drawImage(img,0,0,42,42);
    const raw=ctx.getImageData(0,0,42,42).data;
    let pixels=0;
    for(let i=3;i<raw.length;i+=4)if(raw[i]>32)pixels++;
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",raw));
    return {...result,src:img.currentSrc,width:Math.round(box.width),height:Math.round(box.height),
      bounds:{frame:edges(rect),image:edges(box),inset,contained},
      natural:[img.naturalWidth,img.naturalHeight],pixels,hash42:digest.toHex(),
      visible:inside && foreground && img.checkVisibility({visibilityProperty:true,opacityProperty:true})};
  });
}

async function capture(page, run, stage, scope, size) {
  await scope.scrollIntoViewIfNeeded();
  await page.evaluate(()=>document.fonts.ready);
  const id=run.id;
  const dir=resolve(out,run.folder);
  await mkdir(dir,{recursive:true});
  const file=group+"/"+run.folder+"/"+stage+".png";
  const art=await inspect(scope);
  const bytes=await phoneFrame(page,{path:resolve(root,file)});
  const measure=json(resolve(root,"geometry/samples",file+".json"));
  assert.equal(measure.sha256,sha(bytes));
  assert.equal(measure.bundle,entry);
  const shot={file,sha256:measure.sha256,issues:measure.issues,art};
  run.frames[stage]=shot;
  if(measure.issues.length)run.errors.push(stage+": geometry");
  await expectNoOverflow(page,id+"/"+stage);
  await expectNoGarbage(page,id+"/"+stage);
  if(art.bounds && !art.bounds.contained) {
    run.errors.push(stage+": image extends outside .game-art "+JSON.stringify(art.bounds.inset));
  }
  if (run.blockedFile) {
    if (art.key!==run.key || art.error!=="failed" || art.src) run.errors.push(stage+": missing explicit image failure");
  } else if (art.count!==1 || art.key!==run.key || art.src!==run.url || !art.visible || !art.bounds || art.error ||
    art.width!==size || art.height!==size || !art.natural?.every(n=>n>0) || !(art.pixels>8)) {
    run.errors.push(stage+": missing, hidden or incorrect "+run.key);
  } else {
    run.hash42??=art.hash42;
    if(run.hash42!==art.hash42)run.errors.push(stage+": pixel mismatch");
  }
}

async function scenario(page, run, offline) {
  const {id,name}=run;
  const b=beasts.find(item=>item.id===id);
  const ctx=page.context();
  await seedCharacter(page,{created:true,id:"moon-"+id,name:"Веда",raceId:"human",
    classes:[{classId:"druid",level:18,subclassId:"moon",hpRolls:[]}],
    hp:{current:23,temp:0,maxOverride:null},base:{str:9,dex:15,con:11,int:11,wis:17,cha:9}});
  await checkEntry(page);
  const combat=async()=>page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
  const modal=page.locator("dialog[open]").last();
  const accept=modal.getByRole("button",{name:"Принять облик · ▲ · 1",exact:true});
  await combat();
  run.initial=await state(page);
  assert.equal(run.initial.id,"moon-"+id);
  await page.locator('[data-act="moon-combat-wild-shape"] .game-row-main').first().tap();
  await page.getByLabel("Поиск облика").fill(name);
  const row=page.locator('[data-shape="'+id+'"] [data-kind="choice"]');
  await expect(row).toHaveCount(1);
  await expect(row.locator(".game-row-title")).toHaveText(name);
  await capture(page,run,"list",row,42);
  await row.locator(".game-row-main").tap();
  await expect(modal).toContainText(name);
  await expect(accept).toBeDisabled();
  await expect(modal).toHaveAttribute("data-mode","blocked");
  await capture(page,run,"refusal",modal.locator(".divine-center"),88);
  await modal.locator(".sheet-close").tap();
  await expect(row).toBeVisible();
  assert.deepEqual(await state(page),run.initial);
  run.refusedWithoutSpend=true;
  await row.locator(".game-row-main").tap();
  await modal.getByText("Видели зверя · согласовано с мастером").tap();
  await expect(accept).toBeEnabled();
  await expect(modal).toHaveAttribute("data-mode","apply");
  await capture(page,run,"card",modal.locator(".divine-center"),88);
  assert.deepEqual(await state(page),run.initial);
  await accept.tap();
  const active=page.locator(".vital-beast");
  await expect(active.locator("strong")).toHaveText(name);
  await expect(page.locator(".vital-hp")).toContainText(b.hp+"/"+b.hp);
  await capture(page,run,"applied",active,42);
  run.applied=await state(page);
  const now=run.applied;
  assert.equal(now.form.id,id);
  assert.equal(now.form.name,name);
  assert.equal(now.form.current,b.hp);
  assert.equal(now.form.ac,b.ac);
  assert.equal(now.hp,23);
  assert.equal(now.spent,1);
  assert(now.bonus.includes(name));
  assert.deepEqual(now.seen,[id]);
  if(!offline)return;
  await ctx.setOffline(true);
  try {
    const response=await page.reload();
    assert(response?.ok()&&response.fromServiceWorker());
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await checkEntry(page);
    await combat();
    await expect(active.locator("strong")).toHaveText(name);
    await capture(page,run,"offline",active,42);
    assert.deepEqual(await state(page),run.applied);
    run.offlineReload=true;
    if (run.url) {
      const source=page.waitForResponse(r=>r.url()===run.url && r.request().resourceType()==="fetch");
      const [res,hash]=await Promise.all([source,page.evaluate(async url=>{
        const resp=await fetch(url,{cache:"no-store"});
        if(!resp.ok)throw Error("HTTP "+resp.status);
        return new Uint8Array(await crypto.subtle.digest("SHA-256",await resp.arrayBuffer())).toHex();
      },run.url)]);
      run.offlineAsset={fromServiceWorker:res.fromServiceWorker(),sha256:hash};
      assert(run.offlineAsset.fromServiceWorker);
      assert.equal(hash,run.sha256);
    }
  } finally {
    await ctx.setOffline(false);
  }
}

async function exercise(page,id,{control=false,blockedFile=false}={}) {
  const b=beasts.find(item=>item.id===id);
  assert(b,id);
  const key="beast:"+id, file=index[key]??null;
  const run={id,key,name:b.name,folder:blockedFile?"blocked-file":id,file,blockedFile,frames:{},errors:[]};
  try {
    if(!control && !blockedFile && (!file || registry[key]?.file!==file))run.errors.push("Missing or inconsistent approved binding");
    if(file && lock[file]){
      const packed=packedName(file,lock[file]);
      run.sourceSha256=lock[file];
      run.url=new URL("assets/"+packed,baseURL).href;
      try {
        run.sha256=sha(await prepareImage(await resolveAsset(file,lock[file])));
        assert.equal(sha(readFileSync(resolve(build,"assets",packed))),run.sha256,key);
      } catch(error) { run.errors.push("Invalid packed image: "+error.message); }
    }else run.errors.push("No locked image");
    if(blockedFile) {
      let failed=0;
      await page.route(run.url,route=>{failed++;return route.abort("failed");});
      await scenario(page,run,false);
      assert(failed>0);
      run.requestsBlocked=failed;
    } else await scenario(page,run,true);
  } catch(error) {
    run.errors.push(String(error.stack??error).slice(0,1800));
  }
  run.ok=run.errors.length===0;
  console.log(id,blockedFile?"(missing file)":"",run.ok?"PASS":"FAIL",Object.keys(run.frames).join(","),run.errors.at(-1)?.slice(0,240)??"");
  return run;
}

try {
  const context=await browser.newContext(options);
  const page=await context.newPage();
  page.setDefaultTimeout(9000);
  const errors=watchErrors(page);
  await page.goto("/");
  await checkEntry(page);
  await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready.then(()=>true),
    new Promise((_,reject)=>setTimeout(()=>reject(Error("Service worker installation timed out")),120000))]));
  assert((await page.reload())?.fromServiceWorker());
  await waitForOfflineArt(page);
  report.serviceWorker=true;
  report.control=await exercise(page,"cat",{control:true});
  for(const id of ids){
    report.cases.push(await exercise(page,id));
    await save();
  }
  report.errors.push(...errors);
  await context.close();
  {
    // Only this additional context deliberately loses one image. The tested app
    // remains unmodified and cannot substitute a different animal as a fallback.
    const isolated=await browser.newContext({...options,serviceWorkers:"block"});
    const bad=await isolated.newPage();
    bad.setDefaultTimeout(9000);
    bad.on("pageerror",e=>report.errors.push(e.message));
    report.failureControl=await exercise(bad,index["beast:camel"]?"camel":"cat",{blockedFile:true});
    await isolated.close();
  }
} catch(error) {
  report.errors.push(String(error.stack??error).slice(0,2000));
} finally {
  await browser.close();
  report.finished=new Date().toISOString();
  report.passed=report.cases.filter(r=>r.ok).length;
  report.failed=report.cases.filter(r=>!r.ok).map(r=>r.key);
  const checks=[report.control,report.failureControl,...report.cases].filter(Boolean);
  report.frames=checks.reduce((s,r)=>s+Object.keys(r.frames).length,0);
  const observed=report.cases.flatMap(r=>Object.values(r.frames).filter(frame=>frame.art.bounds));
  report.imageBounds={expected:ids.length*5,measured:observed.length,
    outside:observed.filter(frame=>!frame.art.bounds.contained).map(frame=>frame.file)};
  report.status=report.control?.ok && report.failureControl?.ok && !report.errors.length &&
    report.passed===ids.length ? (args.length?"partial":"passed") : "failed";
  await save();
  console.log(report.status,report.passed+"/"+report.expected,report.frames+" frames",report.errors.slice(0,2));
  if(report.status==="failed")process.exitCode=1;
}
