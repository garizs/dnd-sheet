// Build two versions of one mobile reader. In a standalone copy the included
// frames are byte-for-byte PNGs. In an extracted evidence bundle links point
// at the original runs. Both use the same reviewed requirement IDs.
import { readFileSync as bytes, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { phones } from "./viewports.mjs";
import { fonts as fontNames, notices } from "./notices.mjs";

const root = "test-results/mobile/", out = root+"report/";
const draft = process.argv.includes("--draft");
const read = file => bytes(file, "utf8").trim();
const json = file => JSON.parse(read(root+file+".json"));
const local = file => /^(?:src|tools|e2e|docs)\//.test(file)?file:root+file;
const hash = file => createHash("sha256").update(bytes(file)).digest("hex");
const journal = json("observations"), {summary, audit, ...meta} = journal.integration;
const {art:{catalog, missing, ...art},...auditInfo} = audit;
const geometry = json("geometry/summary");
const library = json("library/summary");
const keys = json("journey/keys");
const files = new Map((draft?[]:json("files")).map(f=>[f.name,f]));
const media = new Set();
const use = path => { assert.ok(existsSync(local(path)),path); media.add(path); return path; };
const pairs = json("pairs/index");
const comparison = Array.from(read("docs/implementation/comparison.md").matchAll(/^\| ([a-zA-Z]+) \| ([^|]+) \| ([^|]+) \|\r?$/gm),
  ([,id,task,detail]) => {
    const {file,reference,hero,key,tab}=pairs[id];
    const name=hero.split(" · ")[0];
    return {id,task,detail,hero:name,key,tab,file:use(file),reference:use(reference),
      before:use("before/"+(name==="Лев"?"leo":"mira")+"-"+tab+".png")};
  });
assert.equal(new Set(comparison.map(p=>p.id)).size,41);
const extra=["bard","warlock"].map(id=>{
  const {hero,frames}=json("pairs/seven-"+id);
  return {id,hero:hero.split(" · ")[0],frames:frames.map(f=>({tab:f.tab,
    key:f.name.slice(id.length+1),file:use("pairs/"+f.name+".png")}))};
});
const opening=json("first-turn/chromium/inspect");
const classes=json("classRoutes/index").map(c=>({
  id:c.classId,name:c.className,hero:c.hero,level:c.level,subclass:c.subclass,states:c.states,resource:c.resource,
  hp:c.hpMax,die:c.die,tabs:c.tabs.map(t=>t.name),screens:c.screens.map(s=>use("classRoutes/"+s)),
  opening:[["chromium",360],["webkit",430],["chromium",440]].map(([engine,width])=>{
    const row=opening.find(r=>r.classId===c.classId&&r.screen==="battle"&&r.bounds[0]===width);
    assert.ok(row,c.classId);
    return [(engine==="webkit"?"WebKit":"Chromium")+" · "+width+"×"+row.bounds[1],use("first-turn/"+engine+"/"+row.file+".png")];
  })
}));
const subs=json("spellart/subclasses").records.map(r=>{
  const ids=journal.rows.filter(e=>e.threshold?.subclassId===r.sid).map(e=>e.id);
  assert.ok(ids.length,r.sid);
  return {id:r.sid,owner:r.classId,before:r.before,level:r.level,hero:r.hero,name:r.name,title:r.title,
    ids,proof:r.proof,screen:use(r.proof.find(f=>f.endsWith("/right.png")))};
});
const runs=json("consistency/report").records;
for(const run of runs)run.frames.forEach(use);
const example = suffix => use("library/chromium-430-100/comparison"+suffix+".png");
const equalDamage = {row:example(""),cases:["item","weapon","spell","ability"].map(kind=>({
  kind,frames:["card","result","history"].map(step=>example("-"+kind+"-"+step))
}))};
const gearCommands=[
  ["Жезл до настройки","commands/rod"],
  ["Жезл после настройки","commands/rod-linked"],
  ["Камень Йоун · до применения","commands/orbit"],
  ["Камень Йоун · на орбите","commands/orbiting"],
  ["Заметка при открытой клавиатуре","commands/orbit-note"],
  ["Свиток со старой отметкой","commands/old"],
  ["Свиток без отметки","commands/scroll"],
  ["Переносная дыра · ручное действие","GEARART-05/portable-hole"]
].map(([label,file])=>[label,use("equipment/"+file+".png")]);
const changes=[
  ["Название кинжала","psy","weapon"],
  ["Сообщение об ошибке","error","weapon"],
  ["Недоступные источники оплаты","empty","pact"],
  ["Галочка восстановления","recovery","fire"]
].map(([title,key,route])=>({title,before:use("review/contrast-"+key+"-before.png"),
  after:use("contrast/chromium-"+route+"-Система-light-"+key+".png")}));
changes.push({title:"Атака второй рукой",before:use("review/hand-before.png"),
  after:use("gameplay/offhand/roll-info.png")});
changes.push({title:"Мрачная жатва после промаха",before:use("review/harvest-before.png"),previous:"архив",
  after:use("casters/harvest-miss/reopen.png")});
changes.push({title:"Вложенная справка с диктором",before:use("review/reader-before.png"),previous:"a145ca3",
  after:use("control/reader/inner.png")});
const slots=[
  ["До выбора","slots"],
  ["Обычная ячейка","slots-ordinary"],
  ["Ячейка Договора","slots-pact"],
  ["Выбор отменён","slots-cancel"]
].map(([label,id])=>[label,use("library/chromium-430-100/"+id+".png")]);
const speech=["attack",...phones.map(p=>"ki-"+p.width),"slots"].map(key=>{
  const sound=json("speech/"+key);
  return {...sound,track:use("speech/"+sound.audio)};
});
const keyboard=["book-chromium-360-100-ru","book-chromium-360-100-en","weapon-chromium-360-100-error",
  "weapon-chromium-360-100-price-open","weapon-chromium-360-100-correct","weapon-chromium-360-100-saved"]
  .map(key=>use("journey/keys/"+key+".png"));
const forms=json("divine-forms/summary").cases,gear=json("filled-items/summary").items;
const additions=Object.entries(JSON.parse(read("src/data/mobile-art.json"))).map(([key,value])=>{
  const row=gear[key]??forms.find(r=>r.key===key);
  assert.equal(row.file,value.file);
  const paths=gear[key]?row.images.map(i=>i.file):Object.values(row.frames).map(f=>f.file);
  return {key,name:row.name,file:value.file,source:value.kind,reason:value.reason,paths};
}).sort((a,b)=>a.name.localeCompare(b.name,"ru"));
assert.equal(additions.length,81);
assert.equal(missing.length,0);
const artworkChecks=[["Абак в списке","filled-items/abacus-list.png"],["Переносная дыра","filled-items/portable-hole-card.png"],
  ["Веер ветра в действии","filled-items/wind-fan-roll.png"],["Верблюд в списке","divine-forms/camel/list.png"],
  ["Облик в бою","divine-forms/camel/applied.png"],["После перезапуска без сети","divine-forms/camel/offline.png"]]
  .map(([name,path])=>[name,use(path)]);
const states=Object.entries(geometry.components).map(([key,ids])=>{
  // A DOM mark can occur below the fold. Keep the frame and its path together.
  const rank=f => (media.has(f.file)?8:0) + (f.width===430?4:0) + (f.height>=800?2:0) + (f.font<=16?1:0);
  const frames=ids.map(i=>geometry.frames[i]).sort((a,b)=>rank(b)-rank(a));
  const f=frames[0];
  return {key,count:ids.length,file:use(f.file),width:f.width,height:f.height,font:f.font};
});
const rows=journal.rows.map(({id,source,requirement,status,review,observations})=>{
  const paths=[...new Set([...review.evidence,...observations.flatMap(o=>o.evidence||[])])];
  return {id,source,req:requirement.filter(Boolean),status,review:review.detail,assessment:review.assessment,
    observations:observations.map(({hero,steps,engine,viewport,result,scope})=>({hero,steps,engine,viewport,result,scope})),paths};
});
const findings=json("review/library-manual").findings.map(f=>({
  id:f.id,case:f.case,issue:f.issue,result:f.result,proof:f.evidence.map(n=>"review/"+n)
}));
const data={meta,summary,stats:{...auditInfo,art},comparison,extra,classes,subs,runs,speech,keyboard,additions,artworkChecks,
  equalDamage,gearCommands,changes,slots,states,rows,findings,examples:library.examples,
  totals:geometry.totals,artCount:Object.keys(catalog).length,
  visits:library.profiles[0].visits.length,profiles:library.profiles.length,
  keyboardRuns:keys.runs.length,keyPresses:keys.runs.reduce((n,k)=>n+k.keys.length,0)};
if(!draft) {
  assert.deepEqual(journal,JSON.parse(read("docs/implementation/acceptance.json")));
  assert.ok(!meta.dirty && geometry.passed && library.passed && keys.status==="passed");
  assert.equal(rows.length,audit.reviewed);
  assert.equal(hash(root+"library/index.html"),audit.library.sha256);
  for(const name of media)assert.equal(files.get(name)?.sha256,hash(local(name)),name);
  for(const p of rows.flatMap(r=>r.paths).concat(additions.flatMap(o=>o.paths),findings.flatMap(f=>f.proof),
    comparison.map(c=>"pairs/"+c.key+".webm"),extra.map(e=>"pairs/seven-"+e.id+".webm")))assert.ok(files.has(p),p);
}
const fonts=["inter","lora"].flatMap(font=>["cyrillic","latin"].map(set=>{
  const src=bytes("node_modules/@fontsource-variable/"+font+"/files/"+font+"-"+set+"-wght-normal.woff2").toString("base64");
  const range=set==="cyrillic"?"U+0400-052F,U+2116":"U+0000-00FF,U+2000-206F,U+20AC,U+2190-21FF,U+2212";
  return "@font-face{font-family:"+font+";font-weight:400 700;src:url(data:font/woff2;base64,"+src+") format('woff2');unicode-range:"+range+";font-display:swap}";
})).join("\n");
const template=read("tools/mobile/evidence.html").replace("/*FONTS*/",()=>fonts)
  .replace("</body>",()=>notices(fontNames)+"</body>");
mkdirSync(out,{recursive:true});
for(const packed of [false,true]) {
  const sources={};
  if(!packed)for(const name of media){
    const mime=name.endsWith(".wav")?"audio/wav":"image/png";
    sources[name]="data:"+mime+";base64,"+bytes(local(name)).toString("base64");
  }
  const report=template.replace("/*DATA*/",()=>JSON.stringify({...data,packed,draft}).replaceAll("<","\\u003c"))
    .replace("/*MEDIA*/",()=>JSON.stringify(sources));
  const file=out+(packed?"archive":"index")+".html";
  writeFileSync(file,report);
  console.log(file,Buffer.byteLength(report),"bytes",media.size,"media");
}
