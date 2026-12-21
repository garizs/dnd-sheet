// Compare the two independently generated phone runs. Keep WebKit paths
// relative to a separate root so it cannot overwrite Chromium's evidence.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { phones, smallest } from "./viewports.mjs";

const base="test-results/mobile/", second="equipment-webkit/", pair="equipment-compare/";
const read=path=>JSON.parse(readFileSync(base+path,"utf8"));
const sha=path=>createHash("sha256").update(readFileSync(base+path)).digest("hex");
const web=file=>file.startsWith("equipment/")?second+file:file;
const build=read("featureart/rc-sha256.json");
const chromium=read("equipment/geometry.json"),webkit=read(web("equipment/geometry.json"));
const first=read("equipment/results.json"),next=read(web("equipment/results.json"));
const verified=read("equipment/ledger.json");
const supplementary=read(web("equipment/ledger.json")).filter(t=>t.status==="подтверждено");
const comparison={sha:build.revision,entry:build.entry,css:build.css,logs:next.length,ids:supplementary.length,
  chromium:chromium.totals,webkit:webkit.totals,profiles:webkit.viewports,frames:[],keyboards:[],runs:[],files:{}};
assert.deepEqual(next,first);
assert.equal(next.length,61);
assert.equal(webkit.engine,"WebKit");
assert.deepEqual(webkit.viewports,chromium.viewports);
assert.deepEqual(webkit.viewports.map(({width,height})=>({width,height})),phones);
assert.deepEqual(webkit.measurements,chromium.measurements);
for(const run of [chromium,webkit]){
  assert.equal(run.build.sha,build.revision);
  assert.equal(run.build.js,build.hashes[build.entry.slice(2)]);
  assert.equal(run.build.css,build.hashes[build.css.slice(2)]);
  assert.equal(run.entry,build.entry);
  assert.equal(run.css,build.css);
  assert.equal(run.measurements.length,run.totals.frames);
  assert.ok(!run.totals.issues&&!run.totals.stale&&run.totals.minWidth>=44&&run.totals.minHeight>=44&&run.totals.minPrimary>=46);
}
for(const {path,ids,status} of next){
  const file="equipment/"+path;
  const records=[read(file),read(web(file))];
  assert.equal(status,"passed");
  assert.equal(records[1].engine,"WebKit");
  assert.ok(!records[0].engine||records[0].engine==="Chromium");
  for (const r of records) {
    assert.equal(r.status,"passed",file);
    assert.deepEqual(r.ids,ids);
    assert.equal(r.batch,build.batch);
    assert.ok(!r.errors?.length&&r.shots.length,file);
  }
  assert.deepEqual(records[1].shots.map(s=>s.file),records[0].shots.map(s=>s.file),file);
  comparison.runs.push({ids,chromium:file,webkit:web(file),frames:records[0].shots.length});
}
for(const path of webkit.measurements){
  const a=read(path),b=read(second+path);
  assert.deepEqual([a.file,a.width,a.height],[b.file,b.width,b.height]);
  for(const row of [a,b]){
    assert.equal(row.bundle,build.entry);
    assert.equal(row.font,16);
    assert.ok(!row.issues.length && !row.wrappedWords?.length,row.file);
  }
  assert.equal(sha(a.file),a.sha256,a.file);
  assert.equal(sha(second+b.file),b.sha256,b.file);
  comparison.frames.push({path:b.file,measurement:second+path,webkit:second+b.file,sha256:b.sha256,
    chromiumSha:a.sha256,width:b.width,height:b.height});
}
assert.equal(comparison.frames.length,comparison.runs.reduce((n,r)=>n+r.frames,0));
assert.equal(new Set(comparison.frames.map(f=>f.path)).size,comparison.frames.length);
assert.ok(comparison.frames.some(f=>f.sha256!==f.chromiumSha));
for(const name of ["results","geometry","ledger","artificer-ledger","ranger-ledger","library","formulas","commands","money-personal"]) {
  const file=web("equipment/"+name+".json");
  comparison.files[file]=sha(file);
}
assert.deepEqual(supplementary.map(t=>t.id),verified.filter(t=>t.status==="подтверждено").map(t=>t.id));
const extra=supplementary.map(row=>{
  const first=verified.find(t=>t.id===row.id);
  assert.equal(row.engine,"WebKit",row.id);
  for(const key of ["hero","steps","checks","result"])assert.deepEqual(row[key],first[key],row.id);
  return {...row,evidence:row.evidence.map(web)};
});
// Link the actual trusted key presses, the item price while editing its note,
// and the subsequent validation in the editable damage formula separately.
const keys=read("journey/keys.json");
for(const engine of ["chromium","webkit"]) {
  const run=keys.runs.find(r=>r.id==="weapon-"+engine+"-"+smallest.width+"-100");
  assert.equal(run.status,"passed");
  assert.deepEqual(run.size,[smallest.width,smallest.height]);
  assert.ok(run.font===100&&run.keys.length&&run.keys.every(k=>k.trusted&&k.pointer==="touch"&&k.inside));
  const byId=Object.fromEntries(run.frames.map(f=>[f.step,f]));
  const error=byId.error,correct=byId.correct;
  assert.ok(byId["price-open"].price.within&&byId["price-open"].price.touch);
  assert.equal(error.value,"21к6");
  assert.equal(correct.value,"20к6");
  assert.equal(error.focus,correct.focus);
  assert.ok([error.label,error.error,error.save,correct.save,byId.four.save].every(n=>n?.within&&n.touch));
  assert.ok(run.saved.name.length>40 && run.saved.extraDamage.some(p=>p.dice==="20d6"&&p.type==="thunder"),run.id);
  for(const f of run.frames)assert.ok(f.script===build.entry&&f.stylesheet===build.css&&f.extent===smallest.width);
  comparison.keyboards.push({engine,run:run.id,presses:run.keys.length,files:run.frames.map(f=>f.file)});
  extra.push({id:"UI-05",hero:run.hero,engine:engine+" "+run.version,viewport:run.size.join("×")+", 100%",
    status:"подтверждено",checks:["ui","action","rules"],script:"tools/mobile/touch-keys.mjs",
    steps:["Открыть именной кинжал. Поднять клавиатуру стенда в заметке и прочитать цену.",
      "В редакторе третьей формулы ввести 21к6, увидеть отказ и исправить на 20к6. Сохранить и открыть лист заново."],
    result:"Цена кинжала 2 зм видна при фокусе в заметке. У поля формулы видны подпись, ошибка и кнопка сохранения. После исправления и перезапуска у того же кинжала урон звуком 20к6.",
    evidence:["journey/keys.json",...run.frames.map(f=>f.file)]});
}
mkdirSync(base+pair,{recursive:true});
for(const [file,data] of [["summary",comparison],["ledger",extra]]){
  const path=base+pair+file+".json";
  const text=JSON.stringify(data,null,2)+"\n";
  if(process.argv.includes("--check"))assert.equal(readFileSync(path,"utf8"),text,path);
  else writeFileSync(path,text);
}
console.log("Chromium + WebKit",next.length,"matching runs,",comparison.frames.length,"pairs,",supplementary.length,"applicable cases");
