// After classRoutes, gearart-*, phone-denial and review-sheet. Run from the
// project root against the same production MOBILE_BUILD, MOBILE_URL, MOBILE_SHA.
import { readFileSync as read, writeFileSync as write, readdirSync as names } from 'node:fs';
import { createHash } from 'node:crypto';
import { relative, resolve, sep } from 'node:path';
import { strict as assert } from 'node:assert';
import { phones, referencePhone } from './viewports.mjs';

const d="test-results/mobile/", json=p=>JSON.parse(read(d+p+'.json','utf8'));
const version=process.env.MOBILE_SHA;
assert.match(version??"",/^[0-9a-f]{40}$/,"Set the full MOBILE_SHA");
assert(process.env.MOBILE_BUILD&&process.env.MOBILE_URL,"Set MOBILE_BUILD and MOBILE_URL");
const folder=resolve(process.env.MOBILE_BUILD);
if(process.env.GEAR_BUILD)assert.equal(resolve(process.env.GEAR_BUILD),folder);
const build=relative(resolve(d),folder).split(sep).join("/");
const html=read(resolve(folder,"index.html"),"utf8");
const js=html.match(/assets\/index-[\w-]+\.js/)?.[0],css=html.match(/assets\/index-[\w-]+\.css/)?.[0];
assert(js&&css);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const baseURL=new URL("/",process.env.MOBILE_URL).href,assets={};
for(const name of ['index.html',js,css]){
 const data=read(resolve(folder,name)),req=await fetch(new URL(name,baseURL));
 assert.equal(req.status,200);
 const digest=hash(data);
 assert.equal(hash(new Uint8Array(await req.arrayBuffer())),digest,name);
 if(name==='index.html')for(const url of [js,css])assert.ok(data.toString('utf8').includes('./'+url),url);
 assets[name]=digest;
}
const batches={},sha256={},reports={},images=new Set();
for (const [group,expected] of Object.entries({gearart:[64,290],classRoutes:[13,65],denial:[14,28],'sheet-extra':[5,17]})){
 const files=names(d+group),cases=files.filter(f=>f.endsWith('.json')&&!['index.json','ledger.json','decisions.json','build.json'].includes(f));
 assert.equal(cases.length,expected[0],group);
 const summary=batches[group]={reports:cases.length,frames:0,controls:0,minWidth:Infinity,minHeight:Infinity,minPrimary:Infinity,issues:0};
 for(const file of cases){
   const path=group+'/'+file;
   const r=json(path.slice(0,-5));
   if(group==='denial')assert.equal(r.build,js.slice(7),path);else assert.equal(r.build,js,path);
   if(group==='gearart'||group==='sheet-extra')assert.equal(r.sha,version,path);
   assert.equal((r.errors||[]).length,0,path);
   if(group!=='denial')assert.equal(r.status,'checked',path);
   reports[path]=hash(read(d+path));
   for(const s of r.screens){
     const p=typeof s==='string'?s:s.file;
     const q=p.includes('/')?p:group+'/'+p;
     assert.equal(q.split('/')[0],group);
     assert.ok(!images.has(q),q);images.add(q);
     const bytes=read(d+q),measure=json('geometry/samples/'+q);
     assert(phones.some(p=>p.width===measure.width && p.height===measure.height),q);
     assert.equal(measure.font,16,q);
     assert.equal(measure.file,q,q);
     assert.equal(measure.bundle,'./'+js,q);
     assert.equal(measure.sha256,hash(bytes),q);
     assert.equal(measure.issues.length,0,q);
     assert.equal(bytes.readUInt32BE(16),measure.width,q);
     assert.equal(bytes.readUInt32BE(20),measure.height,q);
     if(typeof s!=="string"){
       assert.equal(s.width,measure.width,q);
       assert.equal(s.height,measure.height,q);
       assert.equal(s.scale,100,q);
     }
     sha256[q]=measure.sha256;
     summary.controls+=measure.controls;summary.frames++;
     summary.minWidth=Math.min(summary.minWidth,measure.min.width??Infinity);
     summary.minHeight=Math.min(summary.minHeight,measure.min.height??Infinity);
     summary.minPrimary=Math.min(summary.minPrimary,measure.min.primary??Infinity);
     summary.issues+=measure.issues.length;
   }
 }
 assert.equal(summary.frames,expected[1],group);
 assert.equal(summary.frames,files.filter(p=>p.endsWith('.png')).length,group);
 assert.equal(summary.frames,names(d+'geometry/samples/'+group).filter(p=>p.endsWith('.png.json')).length,group);
 assert.ok(summary.minHeight>=44&&summary.minWidth>=44&&summary.minPrimary>=46);
}
const index=json('classRoutes/index');
assert.equal(index.length,13);
for(const r of index){
  assert.deepEqual(r,json('classRoutes/'+r.classId));
  assert.equal(r.scale,100);
  assert.equal(r.viewport,referencePhone.width+"×"+referencePhone.height);
}
const tabs=index.reduce((n,r)=>n+r.tabs.length,0);
assert.equal(tabs,87);
const controls=Object.values(batches).reduce((n,r)=>n+r.controls,0);
const proof={};
const inputs=["gearart/ledger.json","classRoutes/index.json","denial/ledger.json","sheet-extra/ledger.json","sheet-extra/decisions.json","spellart/growth-12.tsv"];
for(const file of inputs)proof[file]=hash(read(d+file));
const states=read(d+"spellart/growth-12.tsv","utf8").trim().split(/\r?\n/).slice(1)
  .map(line=>line.split("\t").slice(0,3));
const paths=new Map();
for(const [classId,subclass,level] of states){
  const key=classId+"/"+subclass;
  const seen=paths.get(key)??[];
  seen.push(Number(level));
  paths.set(key,seen);
}
assert.equal(paths.size,108);
for(const [key,levels] of paths)assert.deepEqual(levels,Array.from({length:20},(_,i)=>i+1),key);
const decisions=json("sheet-extra/decisions");
assert.equal(decisions.states,2160);assert.equal(decisions.states,states.length);assert.equal(decisions.advances,2052);assert.deepEqual(decisions.mismatches,[]);
const scenarios=[...json("gearart/ledger"),...json("denial/ledger"),...json("sheet-extra/ledger")];
const statuses={};
for(const row of scenarios){
  statuses[row.status]=(statuses[row.status]??0)+1;
  assert(['подтверждено','неприменимо'].includes(row.status),row.id);
  if(row.status==="подтверждено"){
    assert.equal(row.scale,100,row.id);
    for(const path of row.evidence)assert(read(/^(src|tools)\//.test(path)?path:d+path).length>0,path);
  }
}
assert.deepEqual(statuses,{"подтверждено":40,"неприменимо":10});
for(const p of phones){
 for(const engine of ["chromium","webkit"]){
   const denied=json("denial/"+engine+"-"+p.width+"-100");
   assert.equal(denied.scale,100);assert.equal(denied.width,p.width);assert.equal(denied.height,p.height);assert.equal(denied.screens.length,2);
   assert(denied.keyboard.visible&&denied.touch.visible&&denied.name.visible);
   assert(denied.preview.disabled);assert.equal(denied.preview.payments,3);assert.match(denied.preview.button,/^Наложить/);
   assert.equal(denied.info.text,"Нет подходящей ячейки.");assert(denied.info.visible);assert.equal(denied.info.overflow,false);assert.deepEqual(denied.before,denied.after);
 }
 const header=json("gearart/header-"+p.width);
 assert.equal(header.screens.length,3);
 assert.equal(header.screens[0].width,p.width);
 assert.equal(header.screens.at(-1).width,p.width===phones[0].width?phones.at(-1).width:phones[0].width);
}
const data={proof,statuses,matrix:{states:decisions.states,advances:decisions.advances,withChoices:decisions.withChoices,mismatches:decisions.mismatches},profiles:phones,scale:100,build,version,baseURL,verified:new Date().toISOString(),method:'SHA-256 локальных файлов и ответов сервера. CSS проверен по ссылке в index.html. Для каждого кадра отдельно сверены JS, геометрия, размеры и SHA-256 снимка.',assets,batches,totals:{reports:Object.keys(reports).length,frames:images.size,classes:index.length,tabs,controls},reports,sha256};
write(d+'gearart-build.json',JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({assets,batches,statuses,matrix:data.matrix,totals:data.totals}));
