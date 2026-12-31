// Join independent mobile runs with the original requirements. This script never
// infers a pass from a badge, a registry entry, a screenshot or a rules table.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, relative, isAbsolute, sep } from "node:path";
import assert from "node:assert/strict";
import { corroborate, recordFiles } from "./integration.mjs";
import { phones } from "./viewports.mjs";

const original = "docs/implementation/acceptance.json";
const out = "test-results/mobile";
const record = process.argv.includes("--record");
const strict = process.argv.includes("--final");
const integrate = strict || process.argv.includes("--review");
assert.ok(!record || strict, "Для записи нужны независимая сверка и --final.");
const read = file=>JSON.parse(readFileSync(file,"utf8").trim());
const save = (file,obj)=>writeFileSync(file,JSON.stringify(obj,null,2)+"\n");
const sh=(command,args)=>execFileSync(command,args,{encoding:"utf8",maxBuffer:8*1024*1024}).trim();
const git=(...args)=>sh("git",args);
const expected=JSON.parse(sh(process.execPath,["docs/mobile/verify.mjs","--matrix"]));
const journal=read(original);
const source=({id,source,requirement})=>({id,source,requirement});
assert.deepEqual(journal.rows.map(source),expected.rows.map(source),"Несовпадение критериев. Сверьте отличия вручную.");
assert.equal(new Set(journal.rows.map(r=>r.id)).size,506);
assert.deepEqual(journal.summary,expected.summary);
assert.deepEqual(journal.unresolved,expected.unresolved);
assert.deepEqual(journal.originalPendingArt,expected.originalPendingArt);
assert.deepEqual(journal.groupsWithoutImage,expected.groupsWithoutImage);
assert.equal(expected.unresolved.length,0);
const amendment=read("docs/implementation/mobile-scope.json");
assert.equal(amendment.retained,expected.rows.length);
assert.equal(new Set(amendment.alterations.map(row=>row.id)).size,10);
for(const item of amendment.alterations) {
  const current=expected.rows.find(row=>row.id===item.id);
  assert.equal(item.source,current.source);
  assert.deepEqual(item.current,current.requirement);
}
for(const row of journal.rows)delete row.threshold;
const idMap=new Map(journal.rows.map(row=>[row.id,row]));
const catalog=createHash("sha256");
for(const name of readdirSync("src/data/gen").filter(n=>n.endsWith(".json")).sort()){
  const data=read("src/data/gen/"+name);
  catalog.update(name+"\n"+JSON.stringify(data)+"\n");
}
const head=git("rev-parse","HEAD");
const dirty=git("status","--porcelain","--","src","data","public","tools","package.json","package-lock.json","vite.config.ts","e2e","playwright.config.ts","library.html");
const metadata={
  sha:head,dirty:!!dirty,catalogSha256:catalog.digest("hex"),
  phones, textScale:100, amendment:amendment.decision,
  artSha256:createHash("sha256").update(JSON.stringify(read("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json"))).digest("hex"),
  core:read("package.json").dependencies["@garizs/dnd-core"].split("/").pop(),
  scope:"Личный лист персонажа на телефоне, включая PWA. Совместная игра и поставка для стола исключены.",
  revisions:"SHA относится к сводной версии реализации и методики. Версия приложения и имена модулей указаны в audit.runtime, контрольные суммы в featureart/rc-sha256.json. Чистая установка и два запуска для обновления PWA собраны отдельно из того же кода.",
  limitations:"Мобильные браузеры Playwright с сенсорным вводом. Проверки клавиатуры используют изменение высоты, сдвиг видимой области и отдельную экранную клавиатуру стенда. Диктор проверен через Guidepup с локальным синтезом речи. На физических устройствах и в нативных дикторах тестов не было.",
  evidenceRoot:"test-results/mobile/",
  sourceRoot:"docs/mobile/",
  runner:"node tools/mobile/acceptance.mjs"
};
const states=["ошибка","заблокировано","открыто","подтверждено","неприменимо"];
const types=["ui","action","rules"];
const issues=[];
const assets=new Map();
const applicable = obj=>obj.status!=="неприменимо";
function verifyFile(name){
  assert.equal(typeof name,"string");
  assert.ok(!name.includes("\\")&&!name.includes("\0")&&!isAbsolute(name) && !name.split("/").includes(".."),name);
  const code=["library.html","index.html","vite.config.ts","package.json","playwright.config.ts"].includes(name) || /^(?:src|e2e|tools|docs)\//.test(name);
  const file=resolve(code?".":out,name),tail=relative(resolve("."),file);
  assert.ok(tail && !tail.startsWith(".."+sep) && !isAbsolute(tail),name);
  if(assets.has(name))return;
  assert.ok(existsSync(file) && statSync(file).isFile() && statSync(file).size>0,"нет файла "+name);
  if(!code && name.endsWith(".json")){
    const report=read(file);
    assert.ok(!report?.error && !report?.errors?.length && !report?.failures?.length &&
      report?.passed!==false && report?.ok!==false && !["failed","error","running","ошибка"].includes(report?.status),
      "Незавершённая или ошибочная проверка "+name);
  }
  assets.set(name,{bytes:statSync(file).size,code,
    ...(strict?{sha256:createHash("sha256").update(readFileSync(file)).digest("hex")}:{})});
}
const updates=new Map();
function accept(group,entry) {
  const {id,...body}=entry;
  assert.ok(idMap.has(id),"Незнакомый ID "+id+" из "+group);
  assert.ok(states.includes(entry.status),id+" неверный статус");
  assert.ok(Array.isArray(body.checks)&&body.checks.every(c=>types.includes(c)),id+" checks");
  assert.ok(typeof body.result==="string"&&body.result.trim().length>3,id+" результат");
  if(applicable(body)){
    if(body.status==="подтверждено"){
      assert.ok(body.hero && body.viewport && body.engine && body.script && body.steps?.length,id+" отсутствует описание");
      assert.ok(body.evidence?.length && body.checks.length,id+" нет результатов");
      if(body.checks.includes("ui")) assert.ok(body.evidence.some(p=>/\.(?:png|webp|webm|jpg|mp4)$/.test(p)),id+" нет экрана");
    }
    for(const resource of [...body.evidence??[],body.script,...body.scripts??[],
      ...body.relatedScripts??[],body.additionalScript].filter(Boolean)) {
      try{ verifyFile(resource); }catch(e){issues.push(id+" · "+e.message);}
    }
  } else assert.ok(body.result.trim().length>=14 && !body.checks.length,id+" причина неприменимости");
  if(!updates.has(id))updates.set(id,new Map());
  const batch=updates.get(id);
  if(!batch.has(group))batch.set(group,[]);
  // A single reference to a scoped integration snapshot, not a fabricated runtime hash.
  batch.get(group).push({group,...body,revision:head,version:metadata.catalogSha256});
}
mkdirSync(out,{recursive:true});
for(const dir of readdirSync(out,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,"en"))){
  if(!dir.isDirectory())continue;
  const file=out+"/"+dir.name+"/ledger.json";
  if(!existsSync(file))continue;
  const entries=read(file);
  assert.ok(Array.isArray(entries)&&entries.length,file);
  for(const entry of entries) {
    try {accept(dir.name,entry);}catch(e){issues.push(dir.name+" · "+entry.id+" · "+e.message);}
  }
}
for(const [id,reason] of [
  ["screen-02","Нужны подключённый лист, бросок с запросом и повторный вход через карту. Эти действия принадлежат исключённой совместной игре."],
  ["screen-04","Проверяется переход от мастера на карту при начале боя. У личного героя этого перехода нет. Сохранение личных заметок проверено отдельно в sheet-16."],
]) accept("scope",{id,status:"неприменимо",scope:metadata.scope,result:reason,checks:[],evidence:[]});

const classList=read("src/data/gen/classes.json");
const subclasses=read("src/data/gen/subclasses.json");
const marks=out+"/spellart/subclasses.json";
const badges=existsSync(marks)?read(marks):null;
if(badges) {
  assert.equal(badges.count,subclasses.length);
  assert.equal(badges.passed,subclasses.length);
  assert.equal(new Set(badges.records.map(r=>r.sid)).size,subclasses.length);
}
const groups={};
const subset=[];
for(const cls of subclasses){
  const owners=journal.rows.filter(r=>r.source.startsWith("classes/"+cls.class+".md#") && r.requirement.some(t=>t.includes("\x60"+cls.id+"\x60")));
  assert.ok(owners.length,cls.id+" нет критерия");
  const sample=badges?.records.find(b=>b.sid===cls.id&&b.classId===cls.class);
  if(badges) {
    assert.ok(sample?.status==="подтверждено" && sample.proof.length && sample.name===cls.name,"Сверить "+cls.id);
    for(const name of sample.proof)verifyFile(name);
    assert.equal(sample.level,cls.levels[0].level,cls.id+" порог получения");
  }
  for(const owner of owners) {
    if(sample)owner.threshold={
      classId:cls.class,subclassId:cls.id,name:cls.name,before:sample.before,level:sample.level,feature:sample.title,
      art:sample.file,evidence:sample.proof,script:badges.script,engine:badges.engine,
      scope:"Уровень, эмблема и сохранение. Игровое решение подтверждается независимо в observations."
    };
  }
  subset.push({classId:cls.class,subclassId:cls.id,name:cls.name,ids:owners.map(o=>o.id)});
}
const all=[], totals=Object.fromEntries(states.map(s=>[s,0]));
const count=(rows,t)=>rows.filter(r=>r.status==="подтверждено" && r.observations.some(o=>o.status==="подтверждено"&&o.checks.includes(t))).length;
for(const row of journal.rows){
  delete row.review;
  const fresh=updates.get(row.id);
  // A profile change invalidates all prior observations. Only the current
  // run can close an ID, even if a historical journal passed that ID.
  row.observations=fresh?[...fresh.values()].flat():[];
  const current=row.observations;
  if(!current.length) { row.status="открыто"; }
  else {
    const statuses=new Set(current.map(o=>o.status));
    if(statuses.has("неприменимо") && statuses.size!==1)issues.push(row.id+" противоречивое исключение");
    row.status=states.find(s=>statuses.has(s));
  }
  const prefix=row.id.replace(/-\d+$/,"");
  (groups[prefix]??=[]).push(row);
  all.push(row);
}
if(integrate)metadata.audit=corroborate({all,idMap,verifyFile,assets,metadata,strict});
for(const row of all)totals[row.status]++;
const classRows=subset.map(sub=>({...sub,status:states.find(s=>sub.ids.some(id=>idMap.get(id).status===s))}));
const summary={totals,checks:Object.fromEntries(types.map(t=>[t,count(all,t)])),
  classCount:classList.length,subclassCount:classRows.length,badges:badges?.passed??0,
  subclassActions:classRows.filter(s=>s.status==="подтверждено").length,
  groups:Object.fromEntries(Object.entries(groups).map(([prefix,list])=>[prefix,
    {total:list.length,...Object.fromEntries(states.map(s=>[s,list.filter(r=>r.status===s).length]))}])),
  issues,attachments:assets.size,bytes:[...assets.values()].reduce((n,a)=>n+a.bytes,0)};
journal.integration={...metadata,summary};
const preview={...metadata,summary,classes:classRows};
save(out+"/audit.json",preview);
save(out+"/observations.json",journal);
if(!integrate && !issues.length){
  mkdirSync(out+"/review",{recursive:true});
  save(out+"/review/observations.json",journal);
}
if(strict && !issues.length)recordFiles(assets);
console.log(JSON.stringify({totals,checks:summary.checks,classes:summary.classCount,subclasses:summary.subclassActions,
  threshold:summary.badges,files:assets.size,mb:Math.round(summary.bytes/1024**2),issues:issues.length}));
for(const [prefix,list] of Object.entries(groups)){
  const open=list.filter(r=>r.status==="открыто");
  if(open.length) console.log(prefix,open.length,"из",list.length,open.map(r=>r.id.split("-").pop()).join(","));
}
for(const state of ["ошибка","заблокировано","неприменимо"])console.log(state,all.filter(r=>r.status===state).map(r=>r.id).join(" "));
if(issues.length){console.error(issues.slice(0,16).join("\n"));process.exitCode=1;}
if(record) {
  assert.ok(!dirty,"Сначала зафиксируйте проверенную реализацию.");
  assert.ok(!issues.length && totals["подтверждено"]===489 && totals["неприменимо"]===17,"Проверьте audit.json");
  assert.equal(summary.badges,108);
  assert.equal(summary.classCount,13);
  save(original,journal);
  console.log(original,head);
}
