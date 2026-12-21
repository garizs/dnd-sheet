// Run after equipment-ledger with the same build, batch and mobile directory.
// Geometry comes from phoneFrame in the original browser run, keyed by the
// captured PNG. Report paths stay relative to that run's MOBILE_FRAME_ROOT.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { phones, referencePhone, smallest } from "./viewports.mjs";

const env=process.env;
const root=resolve(env.MOBILE_FRAME_ROOT || "test-results/mobile");
const dest=resolve(env.EQUIPMENT_OUTPUT || "test-results/mobile/equipment");
const portable=name=>name.split(sep).join("/");
const folder=portable(relative(root,dest));
assert.ok(folder&&!isAbsolute(folder)&&!folder.startsWith(".."),"EQUIPMENT_OUTPUT должен лежать в MOBILE_FRAME_ROOT");
const files=(dir,suffix)=>readdirSync(resolve(root,dir),{recursive:true})
  .filter(name=>name.endsWith(suffix)).map(name=>dir+"/"+portable(name)).sort();
const json=path=>JSON.parse(readFileSync(path,"utf8"));
const read=file=>json(resolve(dest,file));
const hash=path=>createHash("sha256").update(readFileSync(path)).digest("hex");
const engine=({chromium:"Chromium",webkit:"WebKit"})[env.EQUIPMENT_ENGINE||"chromium"];
const batch=env.EQUIPMENT_BATCH;
assert.ok(engine&&batch&&env.MOBILE_BUILD&&env.MOBILE_SHA,"Нужны движок, EQUIPMENT_BATCH, MOBILE_BUILD и MOBILE_SHA");
const index=readFileSync(resolve(env.MOBILE_BUILD,"index.html"),"utf8");
const entry=index.match(/src="(\.\/assets\/index-[^"]+\.js)"/)?.[1];
const css=index.match(/href="(\.\/assets\/index-[^"]+\.css)"/)?.[1];
assert.ok(entry&&css,"Не найдены JS или CSS сборки");
const build={sha:env.MOBILE_SHA,js:hash(resolve(env.MOBILE_BUILD,entry)),css:hash(resolve(env.MOBILE_BUILD,css))};
const logs=read("results.json");
assert.equal(logs.length,61);
const expected=new Map(),marks=new Set(),samples=new Set();
const measurements=[],stale=[],missing=[],extra=[],issues=[];
const viewports=phones.map(size=>({...size,frames:0}));
const totals={frames:0,controls:0,disabled:0,primary:0,labels:0,images:0,
  minWidth:Infinity,minHeight:Infinity,minPrimary:Infinity,states:0,issues:0,stale:0};
const sameRun=(record,path)=>{
  if(record.batch!==batch||record.engine!==engine)stale.push({path,batch:record.batch,engine:record.engine});
};

for(const {path,ids,status} of logs){
  const log=read(path);
  sameRun(log,path);
  assert.deepEqual(log.ids,ids,path);
  assert.equal(log.status,status,path);
  if(status!=="passed"||log.errors?.length||!log.shots.length)issues.push({path,status,errors:log.errors});
  for(const shot of log.shots){
    const file=folder+"/"+path.replace(/result\.json$/,shot.file);
    assert.ok(!expected.has(file),"Повтор кадра "+file);
    const {width,height,font,visual}=shot.size;
    const size=viewports.find(s=>s.width===width&&s.height===height);
    if(!size||font!=="16px"||visual?.scale!==1)issues.push({file,size:shot.size});
    if(size)size.frames++;
    if(shot.library?.entry!==entry)stale.push({file,bundle:shot.library?.entry});
    expected.set(file,shot.size);
  }
}

const prefix="geometry/samples/";
for(const path of files(prefix+folder,".png.json")){
  const file=path.slice(prefix.length,-5);
  if(!expected.has(file)){extra.push(path);continue;}
  samples.add(file);
  const actual=resolve(root,file);
  if(!existsSync(actual)){missing.push(file);continue;}
  const sample=json(resolve(root,path)),size=expected.get(file);
  if(sample.file!==file||sample.bundle!==entry||hash(actual)!==sample.sha256)
    stale.push({path,file:sample.file,bundle:sample.bundle,sha:sample.sha256});
  if(sample.width!==size.width||sample.height!==size.height||sample.font!==16)
    issues.push({file,width:sample.width,height:sample.height,font:sample.font});
  if(sample.issues.length||sample.wrappedWords?.length)
    issues.push({file,issues:sample.issues,wrappedWords:sample.wrappedWords});
  measurements.push(path);
  totals.frames++;
  for(const mark of sample.marks)marks.add(mark);
  for(const key of ["controls","disabled","primary","labels","images"]){
    assert.ok(Number.isInteger(sample[key])&&sample[key]>=0,file+" · "+key);
    totals[key]+=sample[key];
  }
  for(const [key,field] of [["minWidth","width"],["minHeight","height"],["minPrimary","primary"]]){
    const value=sample.min[field];
    if(value!==null)totals[key]=Math.min(totals[key],value);
  }
}
for(const file of expected.keys())if(!samples.has(file))missing.push(prefix+file+".json");
for(const file of files(folder,".png"))if(!expected.has(file))extra.push(file);
totals.states=marks.size;
totals.issues=issues.reduce((count,row)=>count+((row.issues?.length||0)+(row.wrappedWords?.length||0)||1),0);
const ledger=read("ledger.json"),library=read("library.json"),commands=read("commands.json");
const formulas=read("formulas.json"),money=read("money-personal.json");
for(const [name,record] of Object.entries({library,commands,formulas,money}))sameRun(record,name);
assert.equal(ledger.filter(row=>row.status==="подтверждено").length,58);
assert.deepEqual(ledger.filter(row=>row.status==="неприменимо").map(row=>row.id),["gear-10","gear-14","gear-18"]);
assert.ok(library.complete&&library.ids.length===58&&library.scenarios.length===54);
assert.deepEqual(library.entries,[entry]);
assert.deepEqual(library.viewports,phones);
assert.equal(library.textScale,1);
assert.ok(commands.status==="passed"&&commands.keyboard?.price&&commands.keyboard?.button);
assert.equal(money.status,"passed");
assert.ok(formulas.passed&&formulas.results.length===5);
for(const field of formulas.results)for(const state of [field.first,field]){
  assert.equal(state.src,entry);
  assert.deepEqual(state.size,[smallest.width,smallest.height,16]);
  assert.deepEqual(state.visual,[60,390,1]);
  assert.ok(state.focus&&state.linked);
}
const payment=ledger.find(row=>row.id==="artificer-10");
assert.ok(payment.viewport.includes("360×800")&&payment.evidence.filter(file=>file.includes("/payment-")).length===5);
assert.deepEqual(read("gear-13/result.json").refill,{focus:"bow",cancelled:0,added:20,afterMiss:19});
const {opening}=read("artificer-01/result.json");
assert.deepEqual(opening.map(frame=>frame.size).sort((a,b)=>a.width-b.width),phones);
const hero=opening.find(frame=>frame.size.width===referencePhone.width);
for(const name of ["sword","order","flash","shield"]){
  const [top,bottom]=hero.bounds[name];
  assert.ok(top>=0&&top<bottom&&bottom<=hero.nav,name);
}
totals.stale=stale.length;
console.log({engine,batch,entry,css,build,viewports,totals,tests:logs.length,
  stale:stale.slice(0,3),missing:missing.slice(0,3),extra:extra.slice(0,3),issues:issues.slice(0,4)});
assert.equal(missing.length+stale.length+extra.length+issues.length,0);
assert.equal(totals.frames,expected.size);
assert.ok(viewports.every(size=>size.frames>=5));
assert.ok([totals.minWidth,totals.minHeight,totals.minPrimary].every(Number.isFinite));
assert.ok(totals.minWidth>=44&&totals.minHeight>=44&&totals.minPrimary>=46);
const report={engine,batch,entry,css,build,totals,viewports,stale,missing,extra,issues,measurements};
writeFileSync(resolve(dest,"geometry.json"),JSON.stringify(report,null,2));
