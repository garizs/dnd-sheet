// Run after a personal PWA build. MOBILE_BUILD selects the build directory.
// This is a consumer audit of the app itself. No gallery and no synthetic Art mounts.
import { phones, referencePhone } from "./viewports.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, globSync, readFileSync } from "node:fs";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync, Visitor } from "rolldown/utils";

const source = path => readFileSync(path,"utf8");
const read = path => JSON.parse(source(path));
const slash = s => s.replaceAll("\\","/");
const at = (f,n) => f + ":" + n;
const digest = b => createHash("sha256").update(b).digest("hex");
const entry = "src/main.tsx";
const combat = "src/ui/tabs/CombatTab.tsx";
const personalOnly = f => !f.startsWith("src/table/") && !/^src\/ui\/tabs\/(CombatLayout|BattleHud)\./.test(f);
export function moduleGraph() {
  const graph = new Map();
  const todo = [entry];
  while (todo.length) {
    const file = todo.pop();
    if (graph.has(file)) continue;
    const css = file.endsWith(".css");
    const code = source(file);
    const imports = new Set(), data = new Set(), dynamic = new Set();
    function add(spec) {
      if (!spec?.startsWith(".")) return;
      const base = posix.join(posix.dirname(file), spec);
      if (!personalOnly(base + (posix.extname(base)?"":".tsx"))) return;
      if (base.endsWith(".json")) { data.add(base); return; }
      const target = ["",".ts",".tsx","/index.ts","/index.tsx"].map(s=>base+s)
        .find(s=>/\.(ts|tsx|css)$/.test(s) && existsSync(s));
      assert(target,"Unresolved relative dependency " + file + " → " + spec);
      if (personalOnly(target)) imports.add(target);
    }
    if (css) {
      for (const [,spec] of code.matchAll(/@import\s+["']([^"']+)["']/g)) add(spec);
      graph.set(file,{file,code,imports,data,dynamic});
    } else {
      const result = parseSync(file,code);
      assert.equal(result.errors.length,0,file + " " + JSON.stringify(result.errors));
      const program = result.program;
      for (const node of program.body) {
        if (node.type==="ImportDeclaration" && node.importKind !== "type" &&
            (!node.specifiers.length || node.specifiers.some(t=>t.importKind !== "type"))) add(node.source.value);
        if (node.type.startsWith("Export") && node.source && node.exportKind !== "type") add(node.source.value);
      }
      new Visitor({
        CallExpression(node) {
          if (code.slice(node.callee.start,node.callee.end)!=="import.meta.glob") return;
          const pattern = node.arguments[0].value;
          assert.equal(typeof pattern,"string",file);
          const files = globSync(pattern,{cwd:dirname(file)}).map(slash).sort();
          assert(files.length,file + " " + pattern);
          for(const path of files) { add("./"+path); dynamic.add(posix.join(posix.dirname(file),path)); }
        },
        ImportExpression(node) { add(node.source.value); }
      }).visit(program);
      graph.set(file,{file,code,imports,data,dynamic,program});
    }
    for (const child of imports) if(!graph.has(child)) todo.push(child);
  }
  return graph;
}

export function reachableSources() {
  return [...moduleGraph().keys()].sort();
}

function inspectSources() {
  const graph=moduleGraph();
  const renderers=[], images=[], graphics=[], bypasses=[], direct=[], passed=[], resolution=[];
  const add=(list,file,code,node,extra={})=>list.push({at:at(file,code.slice(0,node.start).split("\n").length),...extra});
  for(const {file,code,program,data} of graph.values()) {
    const raw=/\burl\(\s*["']?(?!data:font)[^'")]*\.(?:png|jpg|jpeg|gif|webp|svg|avif)\b|bg3-p\d+-[a-z0-9]*|\/w\/images\//ig;
    for(const m of code.matchAll(raw)) {
      if (file==="src/data/art-url.ts" && /^bg3-p\d+-$/.test(m[0])) continue;
      add(bypasses,file,code,{start:m.index},{source:m[0]});
    }
    if(!program) continue;
    const artImport = file.endsWith("/Art.tsx"), resolver=file==="src/ui/library/assets.ts";
    for(const json of data) {
      if(!/(?:bg3-lock|art-(?:bases|index))\.json$/.test(json))continue;
      const intended=json.endsWith("/bg3-lock.json") ? resolver : file==="src/data/art.ts";
      if(!intended)bypasses.push({at:file,source:json});
      resolution.push({at:file,reads:json});
    }
    const cut=file===combat ? code.indexOf("function TableCombat(") : -1;
    const text=n=>n?code.slice(n.start,n.end):"";
    const personal=n=>cut<0 || n.start<cut;
    new Visitor({
      JSXOpeningElement(n) {
        if(!personal(n))return;
        const tag=text(n.name);
        const attr=Object.fromEntries(n.attributes.filter(a=>a.type==="JSXAttribute")
          .map(a=>[text(a.name),text(a.value)]));
        const info={tag,...attr.art&&{keyExpression:attr.art},...attr.size&&{size:attr.size}};
        if("data-art" in attr) add(renderers,file,code,n,info);
        if(tag==="img" || tag==="picture" || tag==="image" || tag==="canvas") {
          const portrait = file.endsWith("/Avatar.tsx") && attr.src==="{c.portrait}";
          add(images,file,code,n,{tag,source:attr.src,portrait});
          if(!portrait&&!artImport) add(bypasses,file,code,n,{tag,source:attr.src});
        }
        if(tag==="svg") add(graphics,file,code,n,{tag,viewBox:attr.viewBox});
        if(tag==="Art") add(direct,file,code,n,info);
        else if(attr.art) add(passed,file,code,n,info);
      },
      CallExpression(n) {
        if(!personal(n))return;
        const name=text(n.callee);
        if(["resolveGameArt","imageSource","packedImage","packedName"].includes(name)) {
          add(resolution,file,code,n,{name});
          const allowed=name==="resolveGameArt" ? artImport || resolver : name==="imageSource" ? artImport : resolver;
          if(!allowed)add(bypasses,file,code,n,{name});
        }
        if(["createElement","document.createElement","React.createElement"].includes(name)
          && ["image","picture","img"].includes(n.arguments[0]?.value))add(bypasses,file,code,n,{name});
      },
      NewExpression(n) {
        if(personal(n) && text(n.callee)==="Image" && !file.endsWith("/Avatar.tsx"))
          add(bypasses,file,code,n,{name:"Image"});
      }
    }).visit(program);
  }
  const sources=[...graph.keys()].sort();
  return {
    entry, sources, dynamic:[...graph.values()].flatMap(x=>[...x.dynamic]).sort(),
    imports:Object.fromEntries(sources.map(f=>[f,[...graph.get(f).imports].sort()])),
    sourceDigest:digest(sources.map(f=>[f,graph.get(f).code].join("\0")).join("\0")),
    renderers,images,graphics,resolution,direct,passed,bypasses,
  };
}

async function inspectBuild(build) {
  const index=read("src/data/art-index.json"), lock=read("src/data/bg3-lock.json");
  const {packedName}=await import("../../src/data/art-url.ts");
  const names=Object.keys(lock).sort();
  assert.deepEqual([...new Set(Object.values(index).filter(Boolean))].sort(),names);
  const byName=new Map(names.map(file=>[file,packedName(file,lock[file])]));
  const files=new Set(byName.values());
  const inBuild=await readdir(resolve(build,"assets"));
  assert.deepEqual(inBuild.filter(s=>s.startsWith("bg3-")).sort(),[...files].sort());
  const html=source(resolve(build,"index.html"));
  const script=html.match(/assets\/index-[\w-]+\.js/)?.[0], css=html.match(/assets\/index-[\w-]+\.css/)?.[0];
  assert(script&&css,html.slice(0,400));
  const hashes=Object.fromEntries([...files].map(name=>[name,digest(readFileSync(resolve(build,"assets",name)))]));
  return {index,byName,files,hashes,script,css};
}

// Resolve only the two documented aliases independently of the React component.
function resolveKey(key,index) {
  if (Object.hasOwn(index,key)) return key;
  if (/^feature:[\w:-]+#0$/.test(key)) return key.slice(0,-2);
  if (key.startsWith("resource:signature-spell:")) return "spell:"+key.slice("resource:signature-spell:".length);
  return key;
}

async function sampleDOM(page) {
  return page.evaluate(async()=>{
    await document.fonts.ready;
    const imgs=[...document.images];
    await Promise.all(imgs.map(i=>i.decode().catch(()=>{})));
    const visible=el=>el.getClientRects().length>0 && el.getBoundingClientRect().width>0;
    const raw=imgs.filter(img=>!img.closest(".game-art")).map(img=>img.className);
    const images=[...document.querySelectorAll(".game-art")].map(el=>{
      const box=el.getBoundingClientRect(),img=el.querySelector("img");
      const owner=el.closest("[data-mechanic], .sheet-title, .player-bar, .res-marker, .lore-profile");
      const consumer=owner?.dataset.mechanic || owner?.classList[0] || el.parentElement?.tagName;
      const states=[];
      if(el.closest("[data-muted]"))states.push("muted");
      if(el.closest('[aria-pressed="true"],[aria-selected="true"]'))states.push("selected");
      if(el.closest('.res-spent, [data-spent="true"]'))states.push("spent");
      if(el.closest('[data-status="blocked"],[aria-disabled="true"],:disabled'))states.push("blocked");
      return {
        key:el.dataset.art,consumer,states,shown:visible(el),width:+box.width.toFixed(2),height:+box.height.toFixed(2),
        path:img?.currentSrc && new URL(img.currentSrc).pathname,
        error:el.dataset.artError || (!img?.complete || !img.naturalWidth ? "decode" :
          new URL(img.currentSrc).origin!==location.origin ? "origin" :
          getComputedStyle(img).objectFit!=="contain" ? "fit" : undefined),
      };
    });
    const counters={
      die:'[data-mechanic="rolled-die"][data-sides]',geometry:'[data-mechanic="geometry"][data-shape]',
      ki:".res-marker svg",bands:".res-bands",pool:".res-continuous",slot:".slot-square",
      economy:"[data-economy]",proficiency:".main-dot[data-prof]",portrait:"img.avatar",
    };
    return {images,raw,
      counters:Object.fromEntries(Object.entries(counters).map(([key,selector])=>
        [key,[...document.querySelectorAll(selector)].filter(visible).length])),
      system:[...document.querySelectorAll("[data-system-symbol]")].filter(visible).map(e=>e.dataset.systemSymbol),
      scroll:document.documentElement.scrollWidth,viewport:innerWidth,font:getComputedStyle(document.documentElement).fontSize};
  });
}

async function exercise(browserType,build,root,dir,report,network) {
  const { expect }=await import("@playwright/test");
  const { seedCharacter,watchErrors,waitRoll }=await import("../../e2e/helpers.ts");
  const { menu,close,list,upload,download,button,current }=await import("./gearart-run.mjs");
  const { routes }=await import("./classRouteFixtures.mjs");
  const classes=read("src/data/gen/classes.json");
  const tabs={"Лист":".main-stat","Бой":"[data-attack]","Магия":'button:has-text("Добавить заклинания")',
    "Вещи":".inventory","Умения":"[data-ability]","Лор":".lore-profile","Заметки":".hero-journal"};
  const chromium=browserType.name()==="chromium";
  const browser=await browserType.launch(chromium?{executablePath:process.env.CHROMIUM_PATH||undefined}:{});
  const viewport=referencePhone;
  const context=await browser.newContext({baseURL:root,viewport,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  const engine=browserType.name(), errors=watchErrors(page);
  const screens=[],observed=new Map(),system=new Map(),packed=new Map(),requests=new Set(),responses=new Map();
  const metrics={engine,version:browser.version(),viewports:phones,scale:100,errors,screens:0,classes:0,tabs:0,tags:0,examples:[],states:{},categories:{},counters:{}};
  report.engines.push(metrics);
  const begin=network.length;
  let phase="install";
  const beginFile=target=>new URL(target).pathname.slice("/assets/".length);
  page.on("request",req=>{
    if(new URL(req.url()).origin!==root && /^https?:/.test(req.url()))errors.push("External request");
    if(req.resourceType()!=="image")return;
    const key=beginFile(req.url());
    if(build.files.has(key)) requests.add(key);
    else if(!/\/icon(?:-\d+)?\.(?:png|svg)$/.test(req.url()))errors.push("Unknown image "+key);
  });
  page.on("response",res=>{
    if(res.request().resourceType()!=="image")return;
    const key=beginFile(res.url());
    if(!build.files.has(key))return;
    const mark=(phase==="offline"?"offline":"online")+(res.fromServiceWorker()?"Worker":"Browser");
    const count=responses.get(key)??{};
    count[mark]=(count[mark]??0)+1;
    responses.set(key,count);
    if(!res.ok() || !/^image\/(png|webp)/.test(res.headers()["content-type"]??""))
      errors.push("Invalid image response "+key+" "+res.status());
  });
  async function snapshot(cls,label,proof=false) {
    const result=await sampleDOM(page);
    const step=cls+"/"+label;
    const viewport=page.viewportSize();
    const row={step,phase,viewport,scale:100,system:result.system,counters:result.counters,images:result.images};
    for(const [key,count] of Object.entries(row.counters))metrics.counters[key]=(metrics.counters[key]||0)+count;
    screens.push(row);metrics.screens++;
    assert.equal(result.font,"16px");
    assert.equal(result.viewport,viewport.width);
    if(result.scroll>viewport.width+1)errors.push("Overflow "+step);
    if(result.raw.length)errors.push("Unregistered image "+step+" "+result.raw);
    for(const id of result.system) system.set(id,1+(system.get(id)||0));
    for(const sample of row.images) {
      const {key,error,path,width,height,shown,states,consumer}=sample;
      const resolved=resolveKey(key,build.index);
      const file=build.index[resolved],expected=build.byName.get(file);
      if(!expected || error || path!=="/assets/"+expected) {
        errors.push([step,key,error||"wrong path",path,expected].join(" "));
        continue;
      }
      metrics.tags++;
      const tracked=observed.get(key)||{resolved,file,path,seen:0,shown:0,consumers:new Set(),sizes:new Set(),states:new Set(),example:step};
      const family=resolved.split(":")[0];
      tracked.seen++;
      if(shown) {
        tracked.shown++;
        tracked.sizes.add(width+"×"+height);
        if(width<=0||height<=0||Math.abs(width-height)>1)errors.push("Invalid box "+key+" "+width+"×"+height+" "+step);
      }
      tracked.consumers.add(consumer);
      for (const flag of states.length?states:["normal"]) {
        tracked.states.add(flag);metrics.states[flag]=(metrics.states[flag]??0)+1;
      }
      observed.set(key,tracked);
      if(!packed.has(expected))packed.set(expected,new Set());
      packed.get(expected).add(key);
      metrics.categories[family]=(metrics.categories[family]??0)+1;
    }
    if(proof) {
      const file=engine+"-"+cls+"-"+screens.length+".png";
      const png=await page.screenshot({path:resolve(dir,file),animations:"disabled"});
      metrics.examples.push({step,file,viewport,scale:100,sha256:digest(png)});
    }
  }
  try {
    await page.goto("/");
    assert.equal(await page.locator('script[type="module"][src]').first().getAttribute("src"),"./"+build.script);
    assert.equal(await page.locator('link[rel=stylesheet]').first().getAttribute("href"),"./"+build.css);
    const cached=await page.evaluate(async()=>{
      await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error("SW install timeout")),120000))]);
      const names=[];
      for (const bucket of await caches.keys())for(const req of await (await caches.open(bucket)).keys()){
        const name=new URL(req.url).pathname.split("/").pop();
        if(name.startsWith("bg3-"))names.push(name);
      }
      return names;
    });
    assert.deepEqual(cached.sort(),[...build.files].sort(),"PWA did not cache the exact inventory");
    const charged=new Set(network.slice(begin).filter(x=>build.files.has(x)));
    metrics.installed=cached.length;metrics.serverImages=charged.size;
    assert.equal(charged.size,build.files.size);
    await page.reload();
    assert(await page.evaluate(()=>!!navigator.serviceWorker.controller));
    phase="offline";
    const disconnected=network.length;
    await context.setOffline(true);
    await page.reload();
    assert(await page.evaluate(()=>!!navigator.serviceWorker.controller));
    for(const [fixture,key,,spent] of routes) {
      await page.setViewportSize(phones[metrics.classes%phones.length]);
      const cls=fixture.classes[0].classId;
      const seed={...fixture,id:"asset-"+cls};
      if(key==="pact-magic")seed.pactUsed=spent;
      else if(key.startsWith("slot-"))seed.slotsUsed=[key==="slot-I"?spent:0,key==="slot-II"?spent:0,0,0,0,0,0,0,0];
      else seed.used={...fixture.used,[key]:spent};
      await seedCharacter(page,seed);
      const nav=page.locator(".bottomnav");
      const labels=Object.keys(tabs).filter(n=>n!=="Магия"||classes.find(c=>c.id===cls).casting);
      await expect(nav.getByRole("button")).toHaveText(labels);
      await expect(page.locator(".player-bar .title")).toContainText(seed.name);
      for(const label of labels) {
        const button=nav.getByRole("button",{name:label,exact:true});
        await button.tap();
        await expect(button).toHaveAttribute("aria-current","page");
        await expect(page.locator(".content").locator(tabs[label]).first()).toBeVisible();
        await snapshot(cls,label,(cls==="bard" && label==="Бой")||(cls==="paladin" && label==="Вещи"));
        metrics.tabs++;
        if(label==="Вещи") {
          const item=page.locator(".inventory [data-gear-uid] .game-row-main").first();
          const art=await item.locator(":scope > .game-art").getAttribute("data-art");
          await item.tap();
          const dialog=page.locator("dialog[open]").last();
          await expect(dialog.locator(".sheet-title > .game-art")).toHaveAttribute("data-art",art);
          await snapshot(cls,"Карточка вещи",cls==="druid");
          await dialog.locator(".sheet-close").tap();
          await expect(dialog).toHaveCount(0);
        }
      }
      if(cls==="barbarian") {
        await page.getByRole("button",{name:"Меню",exact:true}).tap();
        await page.getByRole("button",{name:/Редактировать.*раса/}).tap();
        const field=page.locator('#edit-background select[aria-label="Предыстория"]');
        await expect(field).toHaveValue("acolyte");
        await snapshot(cls,"Предыстория до выбора");
        await field.selectOption("entertainer");
        await expect(page.locator('#edit-background .game-art')).toHaveAttribute("data-art","background:entertainer");
        await field.scrollIntoViewIfNeeded();
        await snapshot(cls,"Редактор предыстории",true);
        await page.getByRole("button",{name:"Отмена",exact:true}).first().tap();
        await expect(nav).toBeVisible();
      }
      if(cls==="fighter") {
        await button(nav,"Бой").tap();
        await button(page,"Состояния").tap();
        const condition=button(page,"Схваченный");
        await expect(condition).toHaveAttribute("aria-pressed","false");
        await condition.tap();
        await expect(condition).toHaveAttribute("aria-pressed","true");
        await condition.scrollIntoViewIfNeeded();
        await snapshot(cls,"Отмеченное состояние",true);
        await condition.tap();
        await expect(condition).toHaveAttribute("aria-pressed","false");
        await close(page);
      }
      if(cls==="rogue") {
        await button(nav,"Лист").tap();
        await page.locator('button[data-score="ability"]').first().tap();
        const roll=await waitRoll(page);
        const die=roll.locator('[data-mechanic="rolled-die"][data-sides="20"]');
        await expect(die).toHaveAttribute("data-face",/^(?:[1-9]|1\d|20)$/);
        await snapshot(cls,"Результат проверки",true);
        await button(roll,"Готово").tap();
      }
      if(cls==="wizard") {
        await button(nav,"Магия").tap();
        await page.locator('[data-kind="spell"] > .game-row-main:has([data-art="spell:fireball"])').first().tap();
        const area=page.locator('dialog[open] [data-mechanic="geometry"][data-shape="sphere"]');
        await expect(area).toBeVisible();
        await area.scrollIntoViewIfNeeded();
        await snapshot(cls,"Область огненного шара",true);
        await close(page);
      }
      if(cls==="monk") {
        const before=await current(page);
        const artKeys=screen=>screen.images.map(i=>i.key).sort();
        const original=artKeys(screens.find(x=>x.step===cls+"/Вещи"));
        await menu(page);
        await expect(page.locator(".offline-state")).toContainText("Лист готов к игре без сети");
        await snapshot(cls,"Сохранение героя",true);
        const own=await download(button(page,/Сохранить героя/));
        assert.deepEqual(own.inventory.map(i=>i.baseId),before.inventory.map(i=>i.baseId));
        await close(page);
        await list(page);
        const load=button(page,/Загрузить героя/);
        await upload(load,"{");
        await expect(page.getByText(/Импорт не выполнен/).first()).toBeVisible();
        await snapshot(cls,"Неверный файл");
        await upload(load,own);
        const confirm=button(page,"Добавить копию");
        await expect(confirm).toBeVisible();
        await snapshot(cls,"Импорт копии",true);
        await confirm.tap();
        await page.reload();
        const after=await current(page);
        assert.notEqual(after.id,before.id);
        assert.equal(after.name,before.name);
        assert.deepEqual(after.inventory.map(i=>i.baseId),before.inventory.map(i=>i.baseId));
        assert.equal(after.used.ki,before.used.ki);
        await button(nav,"Вещи").tap();
        await expect(page.locator(".inventory").first()).toBeVisible();
        await snapshot(cls,"Вещи после импорта");
        assert.deepEqual(artKeys(screens.at(-1)),original);
        metrics.reopenedCopy={itemCount:after.inventory.length,sameArt:original.length};
      }
      if(cls==="druid") {
        await nav.getByRole("button",{name:"Бой",exact:true}).tap();
        await page.locator('[data-act="moon-combat-wild-shape"] .game-row-main').first().tap();
        await expect(page.getByLabel("Поиск облика")).toBeVisible();
        await snapshot(cls,"Выбор облика");
        await page.getByLabel("Поиск облика").fill("лютый");
        await page.locator('[data-shape="dire-wolf"] .game-row-main').first().tap();
        await page.getByText("Видели зверя · согласовано с мастером").tap();
        await expect(page.getByRole("button",{name:/Стать волком/})).toBeEnabled();
        await snapshot(cls,"Описание волка",true);
        await page.getByRole("button",{name:/Стать волком/}).tap();
        await expect(page.locator('[data-art^="beastact:"]').first()).toBeVisible();
        await snapshot(cls,"Атаки волка",true);
      }
      metrics.classes++;
      console.log(engine,cls,metrics.tabs,"tabs,",observed.size,"distinct Art keys");
    }
    assert.equal(metrics.classes,classes.length);
    assert.equal(metrics.tabs,87);
    for(const p of phones)assert(screens.some(row=>row.viewport.width===p.width && row.viewport.height===p.height));
    metrics.offlineServerImages=network.slice(disconnected).filter(n=>build.files.has(n)).length;
    assert.equal(metrics.offlineServerImages,0);
    // Independently hash each used cache entry. This also works on WebKit,
    // where a cached image may not produce a Playwright response event.
    const actual=await page.evaluate(async files=>{
      const hashes={};
      for(const name of files) {
        const r=await caches.match("/assets/"+name);
        if(!r?.ok)throw Error("Missing cached image "+name);
        const bytes=await crypto.subtle.digest("SHA-256",await r.arrayBuffer());
        hashes[name]=[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,"0")).join("");
      }
      return hashes;
    },[...packed.keys()]);
    for(const [file,hash] of Object.entries(actual))assert.equal(hash,build.hashes[file],file);
    metrics.verifiedOfflineHashes=Object.keys(actual).length;
    metrics.keys=observed.size;metrics.distinctFiles=packed.size;metrics.requests=requests.size;
    metrics.responses=responses.size;
    metrics.sharedFiles=[...packed.values()].filter(v=>v.size>1).length;
    metrics.systemSigns=system.size;
    metrics.systemKeys=[...system.keys()].sort();
    for(const state of ["selected","muted","normal","spent","blocked"])assert(metrics.states[state],state);
    assert(metrics.counters.die && metrics.counters.geometry && metrics.systemSigns);
    assert.deepEqual(Object.keys(metrics.categories).sort(),[...new Set(Object.keys(build.index).map(k=>k.split(":")[0]))].sort());
    metrics.shown=[...observed.values()].filter(v=>v.shown>0).length;
    const records=Object.fromEntries([...observed].sort().map(([key,o])=>[key,{...o,states:[...o.states].sort(),sizes:[...o.sizes].sort(),consumers:[...o.consumers].sort()}]));
    const receipts=Object.fromEntries([...packed].sort().map(([f,keys])=>[f,{keys:[...keys].sort(),sha256:actual[f],events:responses.get(f)??{}}]));
    metrics.evidence=engine+".json";
    await writeFile(resolve(dir,metrics.evidence),JSON.stringify({records,receipts,system:Object.fromEntries(system),screens},null,2)+"\n");
    assert(metrics.sharedFiles && metrics.keys>=classes.length && metrics.shown===metrics.keys);
    for(const f of packed.keys())assert(requests.has(f) && responses.has(f),"Missing network evidence "+f);
    if(errors.length)throw Error(errors.slice(0,8).join("\n"));
    return records;
  } finally {
    await context.close();
    await browser.close();
  }
}

// The application under test has already produced the observations above.
// Resolve every observed alias independently before comparing with the static
// inventory, so grouping an owner with its #0 action cannot inflate coverage.
async function compareWithCatalogue(observations,engines,build,stat) {
  const {assetCatalog}=await import("./asset-catalog.mjs");
  const all=await assetCatalog();
  const map=new Map(all.map(x=>[x.key,x]));
  assert.equal(map.size,all.length);
  const ids=new Set(),symbols=new Set(),aliases=new Map();
  const used=new Map();
  for(const observed of observations) for(const [key,record] of Object.entries(observed)) {
    const ref=map.get(record.resolved);
    assert(ref?.file && ref.kind!=="system","Missing asset metadata "+key);
    assert.equal(ref.file,record.file,key);
    assert.equal("/"+ref.path,record.path,key);
    assert(["used","indirect"].includes(ref.state),key+" is displayed but classified "+ref.state);
    assert(ref.locations.some(o=>stat.sources.includes(o.path)),"Unreachable asset "+key);
    if(key!==record.resolved)aliases.set(key,record.resolved);
    ids.add(record.resolved);
    if(!used.has(ref.path))used.set(ref.path,new Set());
    used.get(ref.path).add(record.resolved);
  }
  for(const engine of engines)for(const key of engine.systemKeys) {
    const ref=map.get(key);
    assert(ref?.kind==="system",key+" lacks runtime symbol metadata");
    symbols.add(key);
  }
  const nameGroups=Object.groupBy([...build.byName.keys()],f=>build.byName.get(f));
  const shared=Object.fromEntries([...used].filter(([,keys])=>keys.size>1).map(([path,keys])=>[path,[...keys].sort()]));
  return {
    indexedGameIds:all.filter(x=>x.kind!=="system").length,
    indexedSystemIds:all.filter(x=>x.kind==="system").length,
    observedGameIds:ids.size,observedSystemIds:symbols.size,
    aliases:Object.fromEntries([...aliases].sort()),shared,
    identicalSources:Object.fromEntries(Object.entries(nameGroups).filter(([,names])=>names.length>1)),
  };
}

async function main() {
  const {preview}=await import("vite");
  const {chromium,webkit}=await import("@playwright/test");
  const out=resolve(process.env.ASSET_AUDIT_OUT||"test-results/mobile/asset-audit");
  await mkdir(out,{recursive:true});
  const folder=resolve(process.env.MOBILE_BUILD||"dist");
  const build=await inspectBuild(folder);
  const stat=inspectSources();
  await writeFile(resolve(out,"sources.json"),JSON.stringify(stat,null,2)+"\n");
  const report={status:"running",script:build.script,css:build.css,
    indexKeys:Object.keys(build.index).length,sourceFiles:build.byName.size,packedFiles:build.files.size,
    static:{sources:stat.sources.length,renderers:stat.renderers,direct:stat.direct.length,
      props:stat.passed.length,bypasses:stat.bypasses,dynamic:stat.dynamic.length,sourceDigest:stat.sourceDigest,
      tsx:stat.sources.filter(f=>f.endsWith(".tsx"))},
    engines:[]};
  const save=()=>writeFile(resolve(out,"summary.json"),JSON.stringify(report,null,2)+"\n");
  const server=await preview({configFile:false,publicDir:false,build:{outDir:folder},
    preview:{host:"127.0.0.1",port:0,open:false}});
  const root="http://127.0.0.1:"+server.httpServer.address().port;
  const network=[];
  server.httpServer.on("request",r=>network.push(new URL(r.url,root).pathname.split("/").pop()));
  try {
    assert.equal(stat.renderers.length,1);
    assert.deepEqual(stat.bypasses,[]);
    const records=[];
    for(const engine of [chromium,webkit]) {
      records.push(await exercise(engine,build,root,out,report,network));
      await save();
    }
    const overlap=Object.keys(records[0]).filter(key=>records[1][key]);
    assert.deepEqual(Object.keys(records[0]),Object.keys(records[1]),"Mobile browsers displayed different art keys");
    for (const key of overlap) assert.equal(records[0][key].path,records[1][key].path);
    report.matchedKeys=overlap.length;
    report.catalogue=await compareWithCatalogue(records,report.engines,build,stat);
    assert.equal(report.indexKeys,report.catalogue.indexedGameIds);
    report.status="passed";
  } catch(error) {
    report.status="failed";
    report.failure=error.message.slice(0,900);
    throw error;
  } finally {
    await save();
    await server.close();
  }
}
// Do not use top-level await here. The independent index also imports reachableSources().
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().catch(error=>{console.error(error);process.exitCode=1;});
