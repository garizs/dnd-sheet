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

export function assessCaptions({check,requireFiles,assets,build,audit,json}) {
  const wraps=check("gameplay-extra/wrap-check.json");
  assert.ok(wraps.passed&&!wraps.issues.length);
  assert.equal(wraps.build.revision,build.revision);
  assert.deepEqual(wraps.build.modules,[build.entry]);
  assert.deepEqual(wraps.build.styles,[build.css]);
  const classes=json("src/data/gen/classes.json").map(t=>t.id);
  const labels=classes.flatMap(id=>[id+"/combat",id+"/features"]).concat("curse/combat","allies/combat");
  assert.equal(wraps.cases.length,matrix.length*labels.length);
  for(const {engine,viewport} of matrix){
    const prefix=engine+"-"+viewport.width+"/";
    const rows=wraps.cases.filter(x=>x.name.startsWith(prefix));
    assert.deepEqual(order(rows.map(x=>x.name.slice(prefix.length))),order(labels));
    for(const r of rows){
      assert.equal(r.scale,100);
      assert.equal(r.width,viewport.width);
      assert.equal(r.height,viewport.height);
      assert.ok(r.tested && r.buttons,r.name);
    }
    for(const [id,command] of [["curse","save"],["allies","ready"],["fighter","spent"],["monk","spent"]]){
      const key=prefix+id+"/combat";
      const measured=rows.find(r=>r.name===key).dimensions[command];
      assert.ok(measured?.length===2&&measured.every(n=>n>=44),key);
    }
  }
  for(const folder of ["system-symbols","gameplay-extra"]){
    const report=check(folder+"/geometry.json");
    assert.equal(report.revision,build.revision);
    assert.equal(report.bundle,build.entry);
    assert.equal(report.scale,100);
    assert.equal(report.issues.length,0);
    assert.ok(report.min.width>=44&&report.min.height>=44);
    assert.equal(Object.keys(report.snapshots).length,report.frames);
    requireFiles(Object.keys(report.snapshots));
    for(const [path,sha] of Object.entries(report.snapshots))assert.equal(assets.get(path).sha256,sha,path);
  }
  const symbols=check("system-symbols/coverage.json");
  assert.equal(symbols.revision,build.revision);
  assert.equal(symbols.bundle,build.entry);
  assert.deepEqual(order(symbols.coverage.map(r=>r.engine)),engines);
  const fallback=check("system-symbols/fallback.json");
  assert.equal(fallback.revision,build.revision);
  assert.ok(fallback.passed);
  assert.equal(fallback.records.length,matrix.length);
  assert.deepEqual(order(fallback.separate),["system:unlimited","system:user-circle"]);
  const avatar=fallback.isolated["system:user-circle"],limit=fallback.isolated["system:unlimited"];
  assert.match(avatar.markup,/user-circle/);
  assert.ok(avatar.emptyClassesRejected && !avatar.withClass.includes("user-circle")&&!avatar.withPortrait.includes("user-circle"));
  assert.ok(!limit.visibleInSheet&&limit.text.includes("∞")&&limit.sheetText==="Без ограничений");
  for(const r of symbols.coverage){
    assert.equal(new Set(r.records.map(n=>n.key)).size,67);
    assert.deepEqual(order(r.records.filter(s=>!s.dom).map(s=>s.key)),order([...fallback.visible,...fallback.separate]));
  }
  for(const {engine,viewport} of matrix){
    const row=fallback.records.find(r=>r.engine===engine&&r.width===viewport.width);
    assert.ok(row&&!row.errors.length&&row.scale===100&&row.height===viewport.height&&row.font==="16px");
    assert.ok(row.modules.includes(build.entry)&&row.styles.includes(build.css));
    assert.deepEqual(order(Object.keys(row.text)),order(fallback.visible));
    assert.ok(row.rage.length===2&&row.rage.every(n=>n.text===limit.sheetText));
    for(const samples of [row.rage,...Object.values(row.text)]) {
      assert.ok(samples.length&&samples.every(n=>n.inside&&n.box[2]>0&&n.box[3]>0&&n.text.includes(n.fragment)));
    }
  }
  audit.components.symbolText={inline:fallback.visible,standalone:fallback.separate,
    samples:sum(fallback.records,r=>Object.values(r.text).flat().length),unlimited:sum(fallback.records,r=>r.rage.length)};
  requireFiles(["tools/mobile/gameplay-wrap.mjs","tools/mobile/system-symbols-fallback.mjs","src/ui/library/FeatureTile.test.tsx",
    "src/ui/library/TitleText.tsx","src/ui/library/FeatureTile.css"]);
  audit.components.captions={states:wraps.cases.length,buttons:sum(wraps.cases,r=>r.buttons),
    words:sum(wraps.cases,r=>r.tested),commands:sum(wraps.cases,r=>r.commands),tiles:sum(wraps.cases,r=>r.tiles)};
}

export function assessEquipment({check,requireFiles,assets,build,audit}) {
  const paired=check("equipment-compare/summary.json");
  const ledger=check("equipment-compare/ledger.json");
  assert.equal(paired.sha,build.revision);
  assert.deepEqual([paired.entry,paired.css],[build.entry,build.css]);
  assert.deepEqual(paired.profiles.map(({width,height})=>({width,height})),phones);
  assert.equal(paired.logs,61);
  assert.equal(paired.runs.length,paired.logs);
  assert.equal(paired.ids,58);
  assert.equal(ledger.length,paired.ids+2);
  assert.ok(ledger.every(r=>r.status==="подтверждено"&&r.evidence.length));
  assert.equal(ledger.filter(r=>r.id==="UI-05"&&r.script==="tools/mobile/touch-keys.mjs").length,2);
  assert.deepEqual(paired.keyboards.map(r=>r.engine),engines);
  requireFiles(["tools/mobile/equipment-compare.mjs","journey/keys.json","equipment/geometry.json","equipment/results.json"]);
  for(const run of paired.keyboards){
    assert.ok(run.presses>0&&run.files.length);
    requireFiles(run.files);
  }
  for(const [path,hash] of Object.entries(paired.files)){
    requireFiles([path]);
    assert.equal(assets.get(path).sha256,hash,path);
  }
  const pictures=new Set();
  for(const {chromium,webkit,frames,ids} of paired.runs){
    const a=check(chromium),b=check(webkit);
    assert.equal(webkit,"equipment-webkit/"+chromium);
    assert.equal(b.engine,"WebKit");
    for(const r of [a,b]){
      assert.equal(r.status,"passed");
      assert.equal(r.batch,build.batch);
      assert.equal(r.shots.length,frames);
      assert.deepEqual(r.ids,ids);
    }
    assert.deepEqual(a.shots.map(t=>t.file),b.shots.map(t=>t.file));
    for(const s of a.shots)pictures.add(chromium.slice(0,chromium.lastIndexOf("/")+1)+s.file);
  }
  for(const r of [paired.chromium,paired.webkit]){
    assert.equal(r.frames,paired.frames.length);
    assert.ok(!r.issues&&!r.stale&&r.minWidth>=44&&r.minHeight>=44&&r.minPrimary>=46);
  }
  assert.equal(pictures.size,paired.frames.length);
  for(const f of paired.frames){
    size(f);
    assert.ok(pictures.delete(f.path),f.path);
    assert.equal(f.webkit,"equipment-webkit/"+f.path);
    requireFiles([f.path,f.webkit]);
    assert.equal(assets.get(f.path).sha256,f.chromiumSha,f.path);
    assert.equal(assets.get(f.webkit).sha256,f.sha256,f.webkit);
    const measurement="geometry/samples/"+f.path+".json";
    assert.equal(f.measurement,"equipment-webkit/"+measurement);
    for(const [file,hash] of [[measurement,f.chromiumSha],[f.measurement,f.sha256]]){
      const sample=check(file);
      assert.deepEqual([sample.bundle,sample.width,sample.height,sample.font,sample.file,sample.sha256],
        [build.entry,f.width,f.height,16,f.path,hash]);
      assert.ok(!sample.issues.length&&!sample.wrappedWords?.length,file);
    }
  }
  assert.equal(pictures.size,0);
  Object.assign(audit.equipment,{pairs:paired.frames.length,runs:paired.logs,ids:paired.ids,
    webkit:paired.webkit,chromium:paired.chromium,keyboard:paired.keyboards.length});
}

export function assessFirstTurn({check,requireFiles,assets,build,audit,json}) {
  const expected=order(json("src/data/gen/classes.json").map(c=>c.id));
  const result={frames:0,prices:0,spellRows:0,controls:0,margins:0};
  const list=new Map();
  for(const engine of engines){
    const root="first-turn/"+engine+"/";
    const summary=check(root+"summary.json"),rows=check(root+"inspect.json");
    assert.equal(summary.engine,engine);
    assert.equal(summary.build.revision,build.revision);
    assert.deepEqual(summary.build.modules,[build.entry]);
    assert.deepEqual(summary.build.styles,[build.css]);
    assert.deepEqual(summary.classIds,expected);
    assert.equal(summary.frames,29*phones.length);
    assert.equal(summary.frames,rows.length);
    assert.equal(new Set(rows.map(r=>r.file)).size,rows.length);
    assert.equal(summary.prices,sum(rows,r=>r.prices.length));
    assert.equal(summary.controls,sum(rows,r=>r.controls));
    assert.equal(summary.spellRows,sum(rows,r=>r.prices.filter(p=>p.spell).length));
    assert.ok(!summary.problems.length&&!summary.wrappedPrices.length);
    assert.ok(summary.margins.length>=17&&summary.margins.every(m=>m.optional||m.margin>=0&&m.textMargin>=0));
    for(const p of phones){
      const group=rows.filter(r=>r.bounds[0]===p.width);
      assert.equal(group.length,29);
      assert.deepEqual(order([...new Set(group.filter(r=>r.screen==="battle").map(r=>r.classId))]),expected);
      for(const r of group){
        assert.deepEqual(r.bounds,[p.width,p.height,p.width,"16px"]);
        assert.equal(r.file,[p.width,r.hero,r.screen].join("-"));
        assert.ok(!r.errors.length&&!r.images.length&&!r.issues.length,r.file);
        for(const price of r.prices)assert.ok(price.gap<=16&&!price.overlap&&price.height<=30&&
          (!price.spell||price.info&&price.arrow),r.file+" "+price.title);
        const path=root+r.file+".png";
        requireFiles([path]);
        assert.equal(assets.get(path).sha256,r.sha256,path);
        const key=r.file;
        const state=r.prices.map(({spell,arrow,info})=>[spell,arrow,info]);
        if(list.has(key))assert.deepEqual(list.get(key),state,key);
        else list.set(key,state);
      }
    }
    for(const key of ["frames","prices","spellRows","controls"])result[key]+=summary[key];
    result.margins+=summary.margins.filter(m=>!m.optional).length;
  }
  requireFiles(["tools/mobile/first-turn.mjs","src/ui/reactions.ts","src/ui/tabs/PersonalReactions.test.tsx"]);
  audit.components.firstTurn=result;
}

export function assessCastSources({check,requireFiles,assets,build,audit}) {
  const {reports}=check("cast-sources/summary.json");
  const expected={
    "psionic":["selection","result","receipt"],"created":["result","receipt"],
    "signature":["result","receipt"],"map":["selection","result","receipt"],
    "reserved":["row","blocked"],"split":["row","preview"],
  };
  const count=Object.keys(expected).length;
  assert.equal(reports.length,matrix.length*count);
  const point="sorcery-points",feat="metamagic-adept-points";
  for(const {engine,viewport} of matrix){
    const rows=reports.filter(x=>x.engine===engine&&x.width===viewport.width);
    assert.deepEqual(order(rows.map(x=>x.name)),order(Object.keys(expected)));
    for(const {name,build:b,scale,height,frames,result,before,after} of rows){
      assert.equal(scale,100);assert.equal(height,viewport.height);
      assert.equal(b.revision,build.revision);
      assert.deepEqual(b.modules,[build.entry]);assert.deepEqual(b.styles,[build.css]);
      assert.deepEqual(frames.map(f=>f.file),expected[name].map(step=>
        "cast-sources/"+[engine,viewport.width,name,step].join("-")+".png"));
      for(const {file,sha256} of frames){
        requireFiles([file]);assert.equal(assets.get(file).sha256,sha256,file);
      }
      assert.equal(result,name==="psionic"?"pact-to-psionic":name);
      assert.deepEqual(after.slots,before.slots);
      assert.equal(after.pact,before.pact);
      if(name==="reserved"){assert.deepEqual(after,before);continue;}
      if(name==="split"){
        assert.equal(after.spent[point]-before.spent[point],2);
        assert.equal(after.spent[feat],2);assert.equal(after.concentration,"darkness");
        assert.equal(after.records.length,1);
        assert.equal(after.records[0].label.match(/Глаза тьмы/g)?.length,1);
        assert.deepEqual(after.records[0].changes.map(c=>[c.id,c.from,c.to]),[[point,2,0],[feat,2,0]]);
        assert.ok(after.turn.bonus&&after.turn.action===before.turn.action);
        continue;
      }
      assert.equal(after.rolls.length,before.rolls.length+1);
      const caption=after.rolls[0].subtitle;
      if(name==="psionic"){
        assert.match(caption,/I · Псионическое чародейство/);assert.doesNotMatch(caption,/Договор/);
        assert.equal(after.spent[point],1);
      }else if(name==="created"){
        assert.match(caption,/II · Создана/);
        assert.equal(before.created[1],1);assert.equal(after.created?.[1]??0,0);
      }else if(name==="map"){
        assert.match(caption,/I · Звёздная карта/);assert.equal(after.spent["stars-star-map-guiding-bolt"],1);
      }else{
        assert.match(caption,/III · Фирменное/);assert.equal(after.spent["signature-spell:fireball"],1);
      }
    }
  }
  requireFiles(["tools/mobile/cast-sources.mjs","src/rules/spellPlan.ts","src/rules/spellAction.ts",
    "src/rules/resourcesSlot.ts","src/ui/tabs/spellRoll.ts","src/ui/tabs/SpellView.tsx"]);
  audit.components.castSources={scenarios:count,checks:reports.length,frames:sum(reports,r=>r.frames.length)};
}

export function assessComponents({components:c,consistency,check,requireFiles,assets,build,audit,json}) {
  assessCastSources({check,requireFiles,assets,build,audit});
  assessFirstTurn({check,requireFiles,assets,build,audit,json});
  assessCaptions({check,requireFiles,assets,build,audit,json});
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
  // Check the actual owner-bearing paths. Unifying two callers should not
  // require a duplicate price just to keep yesterday's total.
  const owners=new Set(c.owners.map(t=>t.path));
  for(const [tag,minimum] of [["ResourcePrice",1],["Balance",16],["stock",20],["resource",70]])
    assert.ok(c.owners.filter(t=>t.tag===tag).length>=minimum,tag+" без владельца");
  for(const section of c.profiles)
    assert.ok(section.files.some(name=>owners.has(name)),section.id+" без проверки источника");
  for(const file of ["abilityModel.ts","library/Mechanics.tsx","tabs/SpellCard.tsx","profiles/artificer.gear.tsx",
    "AfterRollAbilities.tsx","tabs/useWeaponAttack.tsx","tabs/BattleSpells.tsx","RestChoices.tsx"])
    assert.ok(owners.has("src/ui/"+file),file+" без привязки");
  requireFiles([...owners,"src/ui/library/model.ts","src/ui/library/Mechanics.test.tsx","src/ui/Cost.test.tsx"]);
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
  const press=check("casters/slots-active-430.json");
  assert.equal(press.sha,build.revision);
  assert.ok(press.status==="passed"&&!press.errors.length&&press.entry.endsWith(build.entry.slice(1)));
  assert.equal(press.font,100);
  assert.deepEqual(press.profile,phones.find(p=>p.width===430));
  assert.deepEqual(press.observations.map(f=>f.tag),["before","held","released","enabled","css"]);
  assert.deepEqual(press.observations.map(f=>f.disabled),[false,false,true,false,false]);
  assert.equal(press.supplement.userTouch,false);
  for(const f of press.observations) {
    exists(f,"casters/");
    assert.ok(f.hits===5&&f.width>=44&&f.height>=44&&f.transform==="none",f.tag);
  }
  const clicks=press.touchEvents.filter(e=>e.type==="click");
  assert.equal(clicks.length,1);
  assert.ok(clicks[0].isTrusted&&clicks[0].pointer==="touch");
  const held=press.touchEvents.filter(e=>e.active);
  assert.ok(held.length&&held.every(e=>e.isTrusted&&e.height>=44&&e.width>=44&&e.transform==="none"));
  requireFiles(["tools/mobile/casters-active.mjs"]);
  audit.components.pressed={width:clicks[0].width,height:clicks[0].height,events:held.map(e=>e.type)};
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
