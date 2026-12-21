// Check the actual consumers, geometry and state changes in the running app.
// The service fixtures are a separate source of evidence.
import assert from "node:assert/strict";
import { matrix,engines } from "./profile-proof.mjs";
import { phones,smallest,largest } from "./viewports.mjs";

const sum=(rows,selector)=>rows.reduce((n,r)=>n+selector(r),0);
const order=rows=>rows.slice().sort();
const edge=engines.flatMap(e=>[smallest,largest].map(p=>e+"-"+p.width));
function size({width,height}){
  assert.ok(phones.some(p=>p.width===width&&p.height===height),width+"×"+height);
}

export function assessComponents({components:c,consistency,check,requireFiles,assets,build,audit,json}) {
  function exists(frame,folder=""){
    const path=folder+frame.file;
    requireFiles([path]);
    assert.equal(assets.get(path).sha256,frame.sha256,path);
    assert.ok(!frame.issues?.length,path);
  }
  const files=new Set(c.files);
  assert.ok(c.catalog.length>=90&&c.hosts.length>=29);
  assert.equal(c.catalog.length,new Set(c.catalog.map(t=>t.name)).size);
  assert.equal(c.calls,sum(c.catalog,t=>t.uses.length));
  assert.equal(c.placements,sum(c.consumers,t=>t.uses.length));
  for(const file of c.hosts)exists({...file,file:file.path});
  for(const t of c.catalog){
    assert.ok(t.uses.length&&t.uses.every(u=>files.has(u.path)),t.name);
    assert.equal(assets.get(t.path).sha256,t.sha256,t.name);
  }
  for(const [key,hits] of Object.entries(c.natives)){
    assert.ok(hits.length>0&&new Set(hits.map(h=>h.path)).size===1,key);
    assert.ok(c.hosts.some(h=>h.path===hits[0].path),key);
  }
  assert.ok(c.owners.length>=108);
  for(const file of new Set(c.owners.map(t=>t.path)))requireFiles([file]);
  for(const group of [...c.profiles,...c.tabs])assert.ok(group.consumers.length,group.id);
  const data=check("ability-uniformity/summary.json"),catalog=json("src/data/gen/subclasses.json");
  assert.ok(data.complete&&data.passed&&!data.probe&&!data.issues.length);
  assert.equal(data.entry,build.entry);
  assert.deepEqual(data.profiles,phones);
  const rows=data.observations,total=data.totals;
  assert.deepEqual([total.observations,total.classes,total.subclasses],[matrix.length*108,13,108]);
  assert.equal(rows.length,total.observations);
  assert.equal(total.cards*phones.length,total.offers);
  assert.equal(total.cards,sum(rows,r=>r.cards.length));
  assert.equal(total.paired,sum(rows,r=>r.matches.length));
  assert.equal(sum(rows,r=>r.labels.length),total.passive);
  assert.ok(rows.every(r=>r.labels.every(label=>typeof label==="string"&&label.length)));
  assert.ok(total.charges&&total.blocked&&total.withEffects&&total.passive);
  for(const {engine,viewport} of matrix) {
    const records=rows.filter(r=>r.width===viewport.width&&r.engine===engine);
    assert.deepEqual(order(records.map(r=>r.subclass)),order(catalog.map(c=>c.id)));
    for(const r of records) {
      assert.equal(r.height,viewport.height);
      assert.ok(r.level===20&&r.unchanged&&r.scale===100&&!r.contextual.length,r.subclass);
      assert.equal(r.combat,r.matches.length);
      assert.equal(r.classId,catalog.find(c=>c.id===r.subclass).class);
      assert.match(r.digest,/^[0-9a-f]{64}$/);
    }
  }
  for(const {id} of catalog){
    const records=rows.filter(r=>r.subclass===id);
    for(const engine of engines){
      const opened=records.filter(r=>r.engine===engine).flatMap(r=>r.cards);
      assert.equal(opened.length,records[0].list,id);
      assert.equal(new Set(opened).size,opened.length,id);
    }
  }
  const effects=check("consistency-effects/report.json");
  assert.equal(effects.records.length,6*phones.length);
  for(const [report,n] of [[effects,6],[consistency,8]]){
    assert.equal(report.entry,build.entry);
    assert.deepEqual(report.phones,phones);
    for(const phone of phones){
      const cases=report.records.filter(r=>(r.viewport??r).width===phone.width);
      assert.equal(new Set(cases.map(r=>r.id)).size,n);
      for(const r of cases){
        const source=check(r.observations);
        size(r.viewport??r);
        assert.equal(r.entry,build.entry);
        assert.equal(source.status,"подтверждено",r.id);
        assert.equal(r.status,source.status);
        assert.ok(!r.errors.length&&r.frames.length,r.id);
        if(report===effects){
          assert.deepEqual(source,r);
          requireFiles(r.frames.map(f=>f.file));
        }
      }
    }
  }
  const buttons=check("buttons/events.json");
  assert.deepEqual(order(buttons.runs.map(r=>r.name)),order(edge));
  for(const r of buttons.runs) {
    size(r);
    assert.equal(r.entry,build.entry);
    assert.ok(r.font===100&&!r.errors.length&&r.checks.length>=7&&r.frames.length>=7,r.name);
    for(const f of r.frames)exists(f);
  }
  const inputs=check("fields/inventory.json"),forms=check("fields/summary.json");
  assert.ok(!inputs.issues.length&&!inputs.native&&inputs.exports.length>=12&&inputs.total===inputs.sites.length);
  for(const r of forms){
    size(r);
    assert.ok(r.passed&&!r.errors.length&&r.frames.length,r.id);
    assert.deepEqual(check("fields/"+r.id+"/result.json"),r);
    for(const f of r.frames){assert.equal(f.bundle,build.entry);exists(f);}
  }
  for(const {engine,viewport} of matrix)assert.ok(forms.some(r=>r.id.startsWith(engine+"-"+viewport.width+"-")));
  const gestures=check("interaction-primitives/inventory.json");
  assert.ok(!gestures.counts.rawHold&&gestures.counts.help&&gestures.counts.navigation&&gestures.counts.disclosure);
  const interactive=check("interaction-primitives/phone.json"),queue=check("interaction-primitives/queue.json");
  assert.equal(interactive.cases.length,12);
  assert.equal(queue.cases.length,2);
  for(const engine of engines) {
    const runs=[...interactive.cases,...queue.cases].filter(r=>r.name===engine);
    assert.deepEqual(order(runs.map(r=>r.id)),["editor","help","navigation","nested","notice","queue","spell"]);
    for(const r of runs){
      size(r);
      assert.ok(r.result==="passed"&&!r.errors.length&&r.frames.length&&r.zoom===100,r.id);
      if(r.id!=="queue")assert.deepEqual(r.assets,[build.entry,build.css]);
      requireFiles(["interaction-primitives/"+r.name+"-"+r.id+"/observations.json"]);
      for(const f of r.frames)exists(f,"interaction-primitives/");
    }
  }
  const symbols=check("system-symbols/summary.json"),icons=check("system-symbols/phones.json");
  assert.equal(symbols.assets.length,108);
  assert.deepEqual(order(icons.records.map(r=>r.engine+"-"+r.width)),order(edge));
  for(const r of icons.records){
    size(r);
    assert.ok(r.production&&r.offline&&r.frames.length>=10&&r.keys.length,r.name);
    assert.ok(r.script.endsWith(build.entry.slice(1)));
    for(const f of r.frames)exists(f);
  }
  const dice=check("dice/observations.json");
  assert.deepEqual(order(dice.runs.map(r=>r.name)),order(matrix.map(p=>p.engine+"-"+p.viewport.width)));
  for(const r of dice.runs){
    size(r);
    assert.ok(r.status==="passed"&&r.font===100&&!r.errors.length&&r.frames.length&&r.actions.length,r.name);
    assert.ok(r.entry.endsWith(build.entry.slice(1)),r.name);
    requireFiles(r.frames.map(f=>"dice/"+f));
  }
  requireFiles(["resources/library/summary.json","src/ui/library/AbilityRow.test.tsx","src/ui/abilityOffer.ts",
    ...["component-graph","component-proof","ability-uniformity","verify-components","consistency","consistency-effects",
      "buttons","buttons-phone","fields-check","fields-phone","interaction-primitives","interaction-primitives-phone",
      "system-symbols","system-symbols-phone","casters-dice"].map(id=>"tools/mobile/"+id+".mjs")]);
  Object.assign(audit.components,{
    passiveLabels:new Set(rows.flatMap(r=>r.labels)).size,
    modules:c.hosts.length,api:c.catalog.length,owners:c.owners.length,abilities:total,
    effects:effects.records.length,effectFrames:sum(effects.records,r=>r.frames.length),
    buttons:sum(buttons.runs,r=>sum(r.frames,f=>f.count)),fields:inputs.total,fieldFrames:sum(forms,r=>r.frames.length),
    interactions:interactive.cases.length,queue:queue.cases.length,dieRuns:dice.runs.length,
    icons:symbols.assets.length,iconFrames:sum(icons.records,r=>r.frames.length),
  });
}
