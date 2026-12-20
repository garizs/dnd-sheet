// Join the recorded sessions by engine and exact CSS size. An old recording,
// a narrower keyboard viewport or a repeated run cannot fill in another phone.
import assert from "node:assert/strict";
import { phones, smallest, largest } from "./viewports.mjs";

export const engines=["chromium","webkit"];
export const matrix=engines.flatMap(engine=>phones.map(viewport=>({
  engine, viewport, key:[engine,viewport.width,100].join("-"),
})));
const sorted=xs=>xs.slice().sort();
const tabs=Array.from({length:7},(_,i)=>"tab-"+(i+1));
const recovery={cleric:"cleric-harness-divine-power",glory:"glory-living-legend",watchers:"watchers-mortal-bulwark"};
const unique=(rows,id)=> {
  const subset=rows.filter(r=>r.id===id);
  assert.equal(subset.length,1,id);
  return subset[0];
};
function visible(target,context) {
  assert.ok(target?.within && target.touch && target.center,context);
}

export function assessProfiles({check,requireFiles,build,audit}) {
  requireFiles(["tools/mobile/viewports.mjs","docs/implementation/mobile-scope.json",
    ...["targets","phone","navigation","touch-keys","keyboard","keyboard-frame","frame","geometry",
      "gesture-order","long-content","scroll-levels","profile-proof"].map(f=>"tools/mobile/"+f+".mjs")]);
  const targets=check("targets/metrics.json");
  assert.deepEqual(check("targets/issues.json"),[]);
  const heroes=["leo","mira","thea","bard","warlock"];
  assert.equal(targets.length,heroes.length*phones.length);
  for(const viewport of phones)for(const hero of heroes){
    const record=unique(targets,[hero,viewport.width,100].join("-"));
    assert.deepEqual(record.viewport,viewport);
    assert.equal(record.scale,100);
    assert.ok(record.steps.length && !record.errors.length &&
      record.steps.every(s=>!s.failures.length&&s.extent<=viewport.width+1),record.id);
  }
  const ordered=check("gesture-order/summary.json");
  const long=check("long-content/summary.json");
  const scrolls=check("scroll-levels/summary.json");
  assert.ok(ordered.passed&&ordered.runs.length===matrix.length*4);
  assert.ok(long.passed&&long.runs.length===matrix.length*3);
  assert.ok(scrolls.passed&&scrolls.runs.length===matrix.length);
  const navigation=check("navigation/ledger.json");
  assert.equal(navigation.length,matrix.length);
  let measures=0;
  for(const {engine,viewport,key} of matrix) {
    const {width,height}=viewport;
    const actual=check("phone/"+key+"/steps.json");
    assert.deepEqual([actual.key,actual.width,actual.height,actual.scale],[key,width,height,100]);
    assert.ok(actual.engine.startsWith(engine+" ") && !actual.errors.length && actual.retained,key);
    assert.equal(actual.steps.length,24);
    assert.equal(actual.shots.length,18);
    assert.deepEqual(actual.steps.filter(s=>/^tab-\d$/.test(s.tag)).map(t=>t.tag),tabs);
    assert.deepEqual(actual.input.insets,{top:60,bottom:48,keys:302});
    for(const step of actual.steps){
      const {width:w,height:h}=step.tag==="resized"?(width===largest.width?smallest:largest):viewport;
      assert.deepEqual([step.width,step.height,step.scale],[w,step.tag==="keyboard"?h-410:h,"16px"],key+" "+step.tag);
      assert.ok(!step.small.length&&step.extent<=w+1,key+" "+step.tag);
      measures++;
    }
    requireFiles(actual.shots);
    const nav=check("navigation/"+key+".json");
    assert.deepEqual(nav.viewport,viewport);
    assert.ok(!nav.errors.length&&nav.engine.startsWith(engine+" "));
    assert.deepEqual(nav.steps.map(r=>r.depth),[1,2,0,1,0,1,2,1,0],key);
    assert.ok(nav.steps.every(s=>s.text==="16px"&&s.ki===2),key);
    assert.ok(navigation.some(n=>n.status==="подтверждено"&&n.evidence.includes("navigation/"+key+".webm")),key);
    for(const order of ["before","during"])for(const gesture of ["tap","hold"]){
      const id=[engine,width,order,gesture].join("-");
      const sample=unique(ordered.runs,id);
      assert.ok(sample.passed&&!sample.errors.length,id);
      assert.deepEqual([sample.width,sample.height],[width,height]);
      assert.equal(sample.first.dialogs,Number(order==="before"));
      assert.equal(sample.first.throws,Number(order==="before"&&gesture==="tap"));
      assert.equal(sample.next.throws,sample.first.throws+1);
      assert.equal(sample.files.length,2);
      requireFiles(sample.files);
    }
    for(const [hero,resource] of Object.entries(recovery)){
      const id=[engine,width,height,hero].join("-");
      const current=unique(long.runs,id);
      assert.ok(current.passed&&!current.errors.length,id);
      assert.equal(current.bundle,build.entry);
      assert.deepEqual(current.lines,[current.word]);
      assert.deepEqual([current.width,current.height,current.scale],[width,height,16]);
      assert.ok(current.size>=15&&current.available&&current.lore.full&&current.lore.name.lines>1,id);
      assert.ok(current.lore.values.every(v=>v.visible&&!v.clipped)&&current.lore.values.some(v=>v.lines>1),id);
      assert.equal(current.paid.used[resource],1);
      assert.equal(current.paid.slotsUsed[hero==="cleric"?1:4],1);
      if(hero==="cleric")assert.deepEqual([current.paid.pactUsed,current.paid.used["channel-divinity"]],[1,1]);
      requireFiles([current.file,current.loreFile].map(f=>"long-content/"+f));
    }
    const run=unique(scrolls.runs,engine+"-"+width);
    assert.deepEqual(run.viewport,viewport);
    assert.equal(run.entry,build.entry);
    assert.equal(run.scale,100);
    assert.deepEqual(run.errors,[]);
    assert.equal(new Set(run.items.map(i=>i.id)).size,10);
    assert.equal(run.items.filter(i=>i.card&&i.list).length,9);
    for(const item of run.items){
      assert.deepEqual(item.card,item.list);
      if(item.list)assert.ok(item.list.inside&&item.list.lines===1);
    }
    assert.deepEqual(run.matches.map(m=>m.query),["2","2-й","(2-й уровень)"]);
    assert.ok(run.matches.every(m=>m.result.level==="2-й"&&m.result.lines===1&&m.result.inside));
    requireFiles(run.files);
  }
  const keyboard=check("journey/keyboard.json");
  assert.ok(keyboard.status==="passed" && keyboard.runs.length===4);
  for(const engine of engines)for(const mode of ["resize","overlay"]){
    const r=unique(keyboard.runs,engine+"-"+mode);
    assert.ok(r.status==="passed"&&!r.issues.length&&!r.errors.length&&r.name.length>60,r.id);
    const frame=step=>r.frames.find(f=>f.step===step);
    for(const f of r.frames) {
      assert.deepEqual(f.outer,smallest);
      assert.deepEqual([f.bundle,f.stylesheet,f.text],[build.entry,build.css,"16px"]);
    }
    const price=frame("price-open"),error=frame("error"),fixed=frame("corrected");
    assert.deepEqual(price.visual,[360,390,mode==="resize"?0:60,1]);
    assert.deepEqual(error.visual,[360,390,mode==="resize"?0:112,1]);
    assert.deepEqual(error.layout,[360,mode==="resize"?390:800]);
    visible(price.price,r.id+" price");
    for(const node of [error.input,error.label,error.error,error.save,fixed.save,frame("four").save])visible(node,r.id);
    assert.equal(error.focus,"extra-2");
    assert.deepEqual([error.value,fixed.value],["21к6","20к6"]);
    assert.equal(r.saved.length,4);
    assert.deepEqual(r.saved.map(s=>({...s,dice:s.dice.replace("d","к")})),r.reopened);
    requireFiles(r.frames.map(f=>f.file));
  }
  const keys=check("journey/keys.json");
  assert.equal(keys.status,"passed");
  const expected=matrix.map(m=>"notes-"+m.key).concat(engines.flatMap(e=>["book","weapon"].map(k=>k+"-"+e+"-360-100")));
  assert.deepEqual(sorted(keys.runs.map(r=>r.id)),sorted(expected));
  for(const r of keys.runs) {
    assert.equal(r.status,"passed",r.id);
    assert.equal(r.font,100);
    assert.ok(phones.some(({width,height})=>r.size[0]===width&&r.size[1]===height),r.id);
    assert.ok(!r.errors.length&&r.keys.length&&r.keys.every(k=>k.trusted&&k.pointer==="touch"&&k.inside),r.id);
    assert.ok(r.frames.every(f=>f.rootFont==="16px"&&f.script===build.entry&&f.stylesheet===build.css),r.id);
    requireFiles(r.frames.map(f=>f.file));
  }
  audit.keyboard={devices:"Стенд мобильного браузера",scenarios:keys.runs.length,
    interactions:keys.runs.reduce((sum,r)=>sum+r.keys.length,0),frames:keys.runs.flatMap(r=>r.frames).length,
    viewport:keyboard.runs.length};
  audit.phones={matrix:matrix.length,profiles:phones,scale:100,tabs:matrix.length*tabs.length,measures,
    navigation:navigation.length,targets:targets.flatMap(r=>r.steps).reduce((n,s)=>n+s.n,0)};
  audit.readability.gestures=ordered.runs.length;
  audit.readability.wrapping={scenarios:long.runs.length,scrolls:scrolls.runs.length*10,review:"long-content/summary.json"};
}
