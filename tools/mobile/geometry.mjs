// Cross-check screenshot metadata from all mobile suites. An orphaned
// measurement is ignored only if its screenshot is no longer in the run.
import {createHash} from "node:crypto";
import {globSync,existsSync,readFileSync,writeFileSync} from "node:fs";
import {relative,resolve} from "node:path";
import assert from "node:assert/strict";

const root=resolve("test-results/mobile"),source=resolve(root,"geometry/samples");
const check=process.argv.includes("--check");
const diagnostic=process.argv.includes("--diagnostic");
const frames=[],stale=[],problems=[],batches={},features=new Map();
for(const item of globSync("**/*.png.json",{cwd:source}).sort()){
  const row=JSON.parse(readFileSync(resolve(source,item),"utf8"));
  if(!diagnostic && /^(gearart-development|gearart-shapes|gearart-probe)\//.test(row.file))continue;
  const path=resolve(root,row.file);
  assert.equal(relative(root,path).replaceAll("\\","/")+".json",item.replaceAll("\\","/"));
  if(!existsSync(path))continue;
  if(createHash("sha256").update(readFileSync(path)).digest("hex")!==row.sha256){
    stale.push(row.file);
    continue;
  }
  const batch=row.file.split("/")[0];
  const b=batches[batch]??={frames:0,controls:0,disabled:0,primary:0,labels:0,images:0,issues:0};
  b.frames++;b.issues+=row.issues.length;
  for(const key of ["controls","disabled","primary","labels"])b[key]+=row[key];
  b.images+=row.images??0;
  for(const key of row.marks){
    if(!features.has(key))features.set(key,[]);
    features.get(key).push(frames.length);
  }
  frames.push(row);
  for(const issue of row.issues)problems.push({file:row.file,...issue});
}
const min=key=>Math.min(...frames.map(f=>f.min[key]).filter(x=>x!=null));
const count=key=>frames.reduce((n,f)=>n+f[key],0);
const totals={frames:frames.length,controls:count("controls"),disabled:count("disabled"),primary:count("primary"),
  labels:count("labels"),images:frames.reduce((sum,r)=>sum+(r.images??0),0),
  minWidth:min("width"),minHeight:min("height"),minPrimary:min("primary"),
  states:features.size,issues:problems.length,stale:stale.length};
console.log(totals);
for(const pair of Object.entries(batches))if(pair[1].issues)console.log(pair[0],pair[1].issues);
const files=[...new Set(problems.map(p=>[p.type,p.tag,p.cls,p.parent,p.w,p.h].filter(Boolean).join(" ")))];
for(const key of files.slice(0,40))console.log(key);
const summary={passed:!!frames.length&&!problems.length&&!stale.length,
  scope:"Телефон. Верхняя карточка или весь лист. Зона касания по размерам элемента или охватывающей подписи в CSS-пикселях. Учитываются кнопки в неактивном состоянии. У родительского диалога под модальным слоем управление отключено.",
  totals,batches,components:Object.fromEntries([...features.entries()].sort(([a],[b])=>a.localeCompare(b))),problems,stale,frames};
writeFileSync(resolve(root,"geometry/summary.json"),JSON.stringify(summary)+"\n");
if(check)assert.ok(summary.passed,"Проверьте geometry/summary.json");
