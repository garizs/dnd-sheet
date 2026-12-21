// From the repository root after the phone runs: node tools/mobile/gameplay-evidence.mjs
// --check compares every byte with the existing four files, without writing.
// The recorded phone build is the reference. A later checkout can audit a
// previous run. Optional MOBILE_SHA, MOBILE_URL and MOBILE_BUILD pin it further.
import { readFileSync, writeFileSync, globSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { phone, phones } from "./viewports.mjs";

const base="test-results/mobile/";
const json=file=>JSON.parse(readFileSync(base+file,"utf8"));
const check=process.argv.includes("--check");
assert.deepEqual(process.argv.slice(2),check?["--check"]:[]);
const inputs=json("system-symbols/phones.json");
const {revision,version,modules,styles,baseURL}=inputs.records[0];
const bundle=modules.find(src=>/^\.\/assets\/index-[\w-]+\.js$/.test(src));
const style=styles.find(src=>/^\.\/assets\/index-[\w-]+\.css$/.test(src));
assert(bundle && style);
assert.match(revision,/^[0-9a-f]{40}$/);
assert(revision.startsWith(version));
if(process.env.MOBILE_SHA)assert.equal(revision,process.env.MOBILE_SHA);
if(process.env.MOBILE_URL)assert.equal(baseURL,process.env.MOBILE_URL);
if(process.env.MOBILE_BUILD){
  const html=readFileSync(process.env.MOBILE_BUILD+"/index.html","utf8");
  for(const file of [bundle,style])assert(html.includes('"'+file+'"'),file);
}

const reports=new Map();
function verifyGameplay(run) {
  assert.equal(run.revision,revision,run.name);
  assert.equal(run.version,version,run.name);
  assert.equal(run.baseURL,baseURL,run.name);
  assert(run.modules.includes(bundle),run.name);
  assert(run.styles.includes(style),run.name);
  assert.equal(run.height,phone(run.width).height,run.name);
}
function summarize(frames) {
  const sum=k=>frames.reduce((n,f)=>n+f[k],0);
  return {
    frames:frames.length, controls:sum("controls"), disabled:sum("disabled"),
    primary:sum("primary"), labels:sum("labels"), images:sum("images"),
    min:Object.fromEntries(["width","height","primary"].map(k=>[k,Math.min(...frames.map(f=>f.min[k]??Infinity))])),
  };
}

const targets=["system-symbols","gameplay","gameplay-extra"];
const normalize=paths=>paths.map(p=>p.replaceAll("\\","/")).sort()
for(const folder of targets) {
 const samples=normalize(globSync("geometry/samples/"+folder+"/**/*.png.json",{cwd:base}))
 const files=normalize(globSync(folder+"/**/*.png",{cwd:base}))
 const frames=samples.map(json)
 assert(frames.length>0)
 assert.deepEqual(normalize(frames.map(f=>f.file)),files)
 const byFile=Object.fromEntries(frames.map(f=>[f.file,f]))
 const issues=[], dimensions={}
 for(const f of frames) {
  assert.equal(f.height,phone(f.width).height,f.file+" viewport")
  assert.equal(f.bundle,bundle,f.file+" script")
  assert.equal(f.font,16,f.file+" font")
  const png=readFileSync(base+f.file)
  assert.equal(f.sha256,createHash("sha256").update(png).digest("hex"),f.file+" sha256")
  assert.equal(png.readUInt32BE(16),f.width,f.file+" png width")
  assert.equal(png.readUInt32BE(20),f.height,f.file+" png height")
  let size=f.width+"×"+f.height
  dimensions[size]=(dimensions[size]??0)+1
  for (const issue of f.issues) issues.push({file:f.file,...issue})
 }
 const record={folder,revision,bundle,scale:100,dimensions,issues,...summarize(frames)}
 if(folder==="system-symbols") {
  const r=inputs
  assert.equal(r.records.length,4)
  assert.deepEqual(r.errors,[])
  assert.equal(files.length,40)
  for(const run of r.records) {
   verifyGameplay(run)
   assert.equal(run.offline,true)
   assert.deepEqual(run.installation,["system:cloud-download","system:cloud-check"])
   for(const f of run.frames) {
    assert.equal(f.sha256,byFile[f.file].sha256,f.file)
    assert.equal(f.scale,100,f.file)
   }
  }
  record.keys=[...new Set(r.records.flatMap(r=>r.keys))].sort()
  record.marks=r.records.flatMap(r=>r.frames).reduce((n,f)=>n+f.marks.length,0)
  record.engines=r.records.map(({name,keys,frames})=>({name,keys:keys.length,frames:frames.length}))
 } else if(folder==="gameplay") {
  const ledger=json(folder+"/ledger.json"),summary=json(folder+"/mechanics.json"),type=json(folder+"/type/checks.json")
  assert.equal(summary.revision,revision)
  assert.deepEqual(summary.modules,modules)
  assert.deepEqual(summary.baseURLs,[baseURL])
  const cases=[...new Set(ledger.flatMap(e=>e.cases??[]))]
  assert.equal(cases.length,146)
  const records=cases.map(c=>json(folder+"/"+c+"/observations.json"))
  for(const run of records) {
   verifyGameplay(run)
   assert.equal(run.status,"passed")
   assert.deepEqual(run.errors,[])
   assert.equal(run.video,"phone.webm")
   assert(statSync(base+folder+"/"+run.name+"/"+run.video).size>0)
   for(const o of run.observations) {
    const m=o.mechanics, f=byFile[folder+"/"+run.name+"/"+o.file]
    assert.deepEqual(m.viewport,[f.width,f.height])
    assert.equal(m.scale,1)
   }
  }
  assert.equal(type.length,phones.length*2)
  assert.equal(new Set(type.map(r=>r.engine+"-"+r.width)).size,type.length)
  for(const run of type) {
   verifyGameplay(run)
   assert.equal(run.scale,100)
   for(const b of run.buttons)assert(b.lines===1&&b.w>=43.99&&b.h>=43.99)
  }
  assert.deepEqual([...summary.samples,...type.map(x=>folder+"/type/"+x.name+".png")].sort(),files)
  record.scenarios=records.length
  record.gameplay=summarize(frames.filter(f=>!f.file.startsWith(folder+"/type/")))
  record.type=summarize(frames.filter(f=>f.file.startsWith(folder+"/type/")))
  record.videos=records.map(r=>r.video).length
  record.ledger={all:ledger.length,confirmed:ledger.filter(x=>x.status==="подтверждено").length,inapplicable:ledger.filter(x=>x.status==="неприменимо").map(x=>x.id)}
 } else if(folder==="gameplay-extra") {
   const g=json(folder+"/gesture-order/summary.json")
   assert(g.passed&&g.runs.length===8)
   assert.equal(files.length,49)
   assert(g.runs.every(r=>r.passed && !r.errors.length))
   record.gestures=g.runs.length
   record.checks=Object.fromEntries([...new Set(files.map(f=>f.split("/")[1]))].map(group=>[group,summarize(frames.filter(f=>f.file.split("/")[1]===group))]))
 }
 console.log(folder,record.frames,"frames,",record.controls,"controls,",issues.length,"issues")
 if(issues.length)console.log(issues.slice(0,6))
 reports.set(folder+"/geometry.json",{...record,snapshots:Object.fromEntries(frames.map(f=>[f.file,f.sha256]))})
 assert.equal(issues.length,0)
}

const wrap=json("gameplay-extra/wrap-check.json");
assert(wrap.passed && !wrap.issues.length);
assert.equal(wrap.baseURL,baseURL);
assert.deepEqual(wrap.build,{revision,version,modules,styles});
assert.equal(wrap.cases.length,392);
assert.equal(new Set(wrap.cases.map(c=>c.name)).size,392);
for(const c of wrap.cases){
  assert.equal(c.scale,100);
  assert.equal(c.height,phone(c.width).height);
}
const sys=json("system-symbols/summary.json");
assert.deepEqual(sys.issues,[]);
const audit=json("asset-audit/summary.json");
assert.equal("./"+audit.script,bundle);
assert.equal("./"+audit.css,style);
const coverage=[];
for(const engine of ["chromium","webkit"]) {
  const selected=inputs.records.filter(x=>x.engine===engine);
  const sensors=json("asset-audit/"+engine+".json");
  for(const {width} of phones) {
    const prefix=engine+"-"+width+"/";
    assert.equal(wrap.cases.filter(c=>c.width===width&&c.name.startsWith(prefix)).length,28);
  }
  const keys=sys.assets.filter(a=>["icon","text"].includes(a.category));
  const records=keys.map(item=>{
    const direct=selected.find(x=>x.keys.includes(item.key));
    const audit=sensors.screens.find(x=>x.system.includes(item.key));
    const screen=wrap.engines[engine].symbols[item.key];
    const dom=!!(direct||audit||screen);
    const row={key:item.key,category:item.category,dom,frame:direct?.name,step:audit?.step,screen};
    if(!dom)row.reason=item.key==="system:user-circle"?"Резерв до выбора класса, проверяется в тесте Avatar":
      item.uses.every(u=>u.kind==="symbolText")?"Текст без отдельного узла DOM":"Нет наблюдения";
    return row;
  });
  coverage.push({
    engine,icons:records.filter(a=>a.category==="icon"&&a.dom).length,
    glyphs:records.filter(a=>a.category==="text"&&a.dom).length,
    missing:records.filter(a=>!a.dom),records,
  });
}
reports.set("system-symbols/coverage.json",{
  revision,bundle,sources:["system-symbols/phones.json","asset-audit/{chromium,webkit}.json","gameplay-extra/wrap-check.json"],coverage,
});

// Build everything before committing any outputs. Missing input never leaves
// partially updated reports from different builds.
for(const [path,data] of reports) {
  const text=JSON.stringify(data,null,2)+"\n";
  if(check)assert(Buffer.from(text).equals(readFileSync(base+path)),"Different report: "+path);
  else writeFileSync(base+path,text);
  console.log(path,check?"identical":"written");
}
