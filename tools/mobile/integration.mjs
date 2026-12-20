// Run after the individual ledgers and their independent reviews. A record of
// a screen is evidence of that screen only. Never use inventory counts to infer
// a gameplay result or discard a limitation of a more specific assessment.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync, readdirSync, writeFileSync} from "node:fs";

const digest=data=>createHash("sha256").update(data).digest("hex");
const base="test-results/mobile/";
const json=path=>JSON.parse(readFileSync(path,"utf8").trim());
const prefix="docs/mobile/";
const distinct=items=>[...new Set(items)];
export function corroborate({all,idMap,verifyFile,assets,metadata,strict}) {
  const check=(file)=>{verifyFile(file);return json(base+file)};
  const members=(folder,re)=>readdirSync(base+folder,{withFileTypes:true})
    .filter(f=>f.isFile()&&re.test(f.name)).map(f=>folder+"/"+f.name).sort();
  const requireFiles=names=>{for(const name of distinct(names))verifyFile(name);};
  const verifySources=files=>{requireFiles(files);return files};
  const reviews=new Map();
  function add(id,assessment,detail,evidence,file) {
    const row=idMap.get(id);
    assert.ok(row && !reviews.has(id),id+" дублируется в сверке");
    assert.ok(assessment && detail.trim().length>10,"Нет заключения "+id);
    if(row.status!=="неприменимо")assert.ok(evidence.length,id+" нет подтверждений");
    assert.equal(row.status==="неприменимо",assessment==="неприменимо",id);
    if(assessment==="частично" && row.status==="подтверждено")row.status="заблокировано";
    if(assessment==="заблокировано")assert.equal(row.status,"заблокировано",id);
    reviews.set(id,{assessment,detail,source:file,evidence:verifySources(distinct(evidence))});
  }
  // Every entry is keyed by the requirement from docs/mobile, including the
  // explicitly excluded rows. Reviews from different domains cannot overlap.
  const flows=check("review/flows.json");
  const figures=check("review/fig.json");
  const sheet=check("review/sheet.json").rows;
  const classes=check("review/classes.json");
  const baseFile="review/observations.json";
  if(strict) {
    const bytes=readFileSync(base+baseFile);
    assert.equal(classes.digest,digest(bytes),"Сверка классов устарела");
    const previous=JSON.parse(bytes);
    assert.equal(previous.integration.sha,metadata.sha,"Смена версии реализации");
    assert.deepEqual(previous.rows.map(r=>r.observations),all.map(r=>r.observations),"Повторите независимую сверку");
    verifyFile(baseFile);
  }
  for(const row of flows)add(row.id,row.status,row.reason,row.evidence,"review/flows.json");
  for(const row of figures)add(row.id,row.assessment,row.detail,row.evidence,"review/fig.json");
  for(const row of sheet)add(row.id,row.assessment,row.detail,row.evidence,"review/sheet.json");
  assert.equal(classes.issues.length,0);
  for(const record of Object.values(classes.reports))for(const r of record.checks) {
    assert.ok(r.verdict.startsWith("сопоставлено") && !r.anomalies.length,r.id);
    assert.equal(idMap.get(r.id).source,r.source,r.id);
    assert.deepEqual(idMap.get(r.id).requirement.filter(Boolean),r.requirement,r.id);
    if(strict) {
      assert.ok(!r.changedSinceSummary,r.id+" сводка изменилась");
      for(const entry of r.proof)assert.equal(digest(readFileSync(base+entry.file)),entry.sha256,entry.file);
    }
    add(r.id,r.verdict,r.note,r.references,"review/classes.json");
  }
  assert.deepEqual([flows.length,figures.length,sheet.length,classes.scenarios,reviews.size],[190,4,41,271,506]);
  for(const r of all){
    r.review=reviews.get(r.id);
    assert.ok(r.review,r.id);
    const source=prefix+r.source.split("#")[0];
    verifyFile(source);
    const rowNumber=Number(r.source.split("#L")[1]);
    assert.ok(readFileSync(source,"utf8").split("\n")[rowNumber-1].includes(r.id),r.source);
  }
  const audit={reviewed:reviews.size,reviews:{flows:flows.length,figures:figures.length,sheet:sheet.length,classes:classes.byVerdict}};
  for(const dir of readdirSync(base,{withFileTypes:true}).filter(d=>d.isDirectory())) {
    for(const p of members(dir.name,/^ledger\.json$/))verifyFile(p);
  }
  const route=check("classRoutes/index.json");
  assert.equal(route.length,13);
  const reviewedFrames=check("review/class-frames.json").frames;
  assert.deepEqual(reviewedFrames.map(c=>c.id).sort(),route.map(c=>c.classId).sort());
  for(const c of reviewedFrames) {
    assert.ok(c.files.length && c.note.trim().length>10,c.id);
    verifyFile(c.spec);
    for(const f of c.files) {
      verifyFile(f.path);
      if(strict)assert.equal(assets.get(f.path).sha256,f.sha256,f.path);
    }
  }
  for(const hero of route) {
    assert.equal(hero.status,"checked",hero.classId);
    assert.equal(hero.errors.length,0);
    assert.ok(hero.states.afterLongReload && hero.states.afterShortReload);
    requireFiles(["classRoutes/"+hero.classId+".json",...hero.screens.map(f=>"classRoutes/"+f)]);
  }
  const rules=check("spellart/summary.json"),sources=check("spellart/sources.json");
  const choices=check("sheet-extra/decisions.json");
  assert.deepEqual([rules.progressionRows,rules.levelStates,rules.acceptedAdvances],[260,2160,2052]);
  assert.equal(choices.mismatches.length,0);
  const spell=check("casters/catalog/summary.json"),steps=check("casters/catalog/steps.json");
  assert.equal(spell.unique,new Set(steps.map(s=>s.id)).size);
  assert.equal(spell.unique,json("src/data/gen/spells.json").length);
  const grants=check("spellart/tce.json");
  assert.equal(grants.states,59*20);
  const prof=check("spellart/subclasses.json");
  assert.equal(prof.openedCards,108);
  audit.classes={count:route.length,tabs:route.reduce((n,r)=>n+r.tabs.length,0),
    subclasses:prof.passed,rows:prof.rows,passive:prof.passiveTiles,cards:prof.openedCards,
    levels:rules.levelStates,advances:rules.acceptedAdvances,choices:choices.withChoices,
    charges:rules.paymentChecks,variants:grants.states,
    features:Object.fromEntries(["mandatory","optional","otherChoices","descriptionOnly","all"].map(k=>[k,Array.isArray(sources[k])?sources[k].length:sources[k]]))};
  audit.spells={count:spell.unique,formulas:spell.checkedFormulas,owners:spell.sources,confirmations:spell.confirmed};
  const components=check("components/consumers.json");
  assert.ok(components.passed && !components.problems.length);
  assert.equal(components.profiles.length,13);assert.equal(components.tabs.length,7);
  const consistency=check("consistency/report.json");
  assert.equal(consistency.records.length,16);
  for(const rec of consistency.records) {
    assert.equal(rec.status,"подтверждено");
    assert.ok(!rec.errors.length&&!rec.differences.length);
    requireFiles([rec.observations,...rec.frames]);
  }
  const manual=check("review/library-manual.json").findings;
  for(const f of manual){
    assert.equal(f.state,"проверено исправление");
    requireFiles(f.evidence.map(n=>"review/"+n));
  }
  const gameplay=check("gameplay/mechanics.json");
  assert.ok(gameplay.minSize>=44 && gameplay.types.length===13);
  requireFiles(gameplay.samples);
  const equipment=check("equipment/library.json");
  assert.ok(equipment.complete && !equipment.missing.length);
  for(const use of equipment.scenarios)requireFiles([use.log,...use.shots.map(s=>s.path)]);
  for(const spec of members("gearart",/^(library-|harness-|frame-).*\.json$/)){
    const r=check(spec);
    assert.equal(r.status,"checked",spec);
    requireFiles(r.screens.map(s=>"gearart/"+s.file));
  }
  for (const r of check("martial/runs.json"))requireFiles([r.script,...r.evidence]);
  const mobile=check("targets/metrics.json");
  assert.ok(mobile.length===15 && !check("targets/issues.json").length);
  for(const m of mobile)assert.ok(m.steps.length && !m.errors.length && m.steps.every(s=>!s.failures.length));
  const keyboard=check("journey/keyboard.json");
  assert.ok(keyboard.status==="passed" && keyboard.runs.length===4);
  for(const r of keyboard.runs){
    assert.equal(r.status,"passed");
    requireFiles(r.frames.map(f=>f.file));
  }
  const pictures=check("featureart/checks.json");
  const offline=check("featureart/offline/availability.json");
  const catalog=check("featureart/catalog/observations.json");
  const missing=Object.keys(pictures.failedMatches);
  assert.equal(offline.serviceWorkerResponses,pictures.delivery.verifiedCachePaths);
  assert.equal(Object.keys(offline.rows).length,spell.unique);
  assert.equal(catalog.gaps.length,missing.filter(k=>k.startsWith("item:")).length);
  assert.ok(!pictures.blank.length&&!pictures.lowContrast.length);
  audit.art={catalog:catalog.rows,excluded:catalog.excluded.length,reference:pictures.references.length,
    drawings:pictures.delivery.verifiedCachePaths,originalFiles:pictures.delivery.sources,
    manifest:"featureart/checks.json",review:"featureart/review.md",missing};
  const inventory=check("featureart/archive.json");
  requireFiles(inventory.featureart);
  requireFiles(inventory.equipment);
  requireFiles(inventory.geometry);
  requireFiles(catalog.observations.map(o=>"featureart/catalog/"+o.file));
  const comparison=check("pairs/index.json");
  assert.equal(Object.keys(comparison).length,41);
  requireFiles(members("before",/\.png$/));
  assert.equal(members("before",/\.png$/).length,28);
  for(const pair of Object.values(comparison))requireFiles([pair.file,pair.reference]);
  for(const file of members("pairs",/\.webm$/)) {
    const steps=check(file.replace(/\.webm$/,".json"));
    assert.equal(steps.errors.length,0);
    requireFiles([file,...steps.frames.map(f=>"pairs/"+f.name+".png")]);
  }
  const tests=check("suites/vitest.json"),e2e=check("suites/playwright.json");
  assert.equal(tests.total,tests.passed);
  assert.equal(e2e.stats.expected,e2e.tests.length);
  assert.ok(!e2e.stats.flaky&&!e2e.stats.skipped&&!e2e.stats.unexpected);
  audit.tests={unit:tests.total,files:tests.files.length,phone:e2e.tests.length,sha:tests.sha};
  requireFiles(["equipment/money-personal.json","equipment/geometry.json","casters/slots-targets.json",
    "src/ui/library/model.ts","src/ui/library/Mechanics.tsx","src/ui/library/EffectsPreview.tsx",
    "src/ui/library/Outcomes.tsx","src/ui/Cost.tsx","src/ui/Sheet.tsx",
    "src/data/art-index.json","src/data/bg3-lock.json","src/library/DamageComparison.tsx",
    "src/library/Equipment.tsx","src/ui/library/ItemControls.tsx","src/ui/library/ItemControls.css","src/rules/itemEquipment.ts",
    "src/ui/library/DamagePreview.tsx","src/ui/library/DamagePreview.css",
    "src/library/main.tsx","src/library/Scenes.tsx","src/library/cases.ts","src/library/Cards.tsx",
    "gameplay/type/checks.json","spellart/rules.json","spellart/catalog.json","spellart/growth-12.tsv","pwa/events.json",
    "docs/implementation/comparison.md","docs/mobile/README.md","docs/mobile/cloud.md","docs/mobile/contract.md",
    "docs/mobile/core.md","docs/mobile/icons.md","docs/mobile/reference/README.md","docs/mobile/reference/icons.json"]);
  for (const frame of members("casters",/^slots-targets-\d+.*\.png$/))verifyFile(frame);
  for(const file of ["ally","donor","owners","pact"]) {
    const audit=check("review/"+file+".json");
    requireFiles(audit.shots.map(n=>"review/"+n));
  }
  audit.components={files:components.scanned,consumers:components.consumers.length,placements:components.placements,
    cases:consistency.records.length,snapshots:consistency.records.flatMap(r=>r.frames).length,
    comparisons:consistency.records.reduce((n,r)=>n+r.checks,0),corrections:manual.length};
  if(strict){
    const build=check("featureart/rc-sha256.json");
    assert.ok(build.matched===build.files && build.drawings===audit.art.drawings);
    assert.equal(build.entry,pictures.entry);
    assert.equal(build.batch,tests.sha.slice(0,build.batch.length));
    assert.equal(build.batch,inventory.batch);
    assert.ok(readFileSync(base+"art/cold.log","utf8").includes(tests.sha));
    const pwa=check("pwa/events.json");
    assert.equal(new Set(pwa.bundles).size,2);
    assert.ok(!pwa.failure && pwa.states.length);
    const main=build.entry.slice(2),css=build.css.slice(2);
    const checks=check("journey/build.json");
    const classBuild=check("gearart-build.json");
    assert.equal(classBuild.version,tests.sha);
    for(const name of [main,css]){
      assert.ok(build.hashes[name]?.length===64,name);
      assert.equal(build.hashes[name],classBuild.assets[name],name);
      assert.equal(build.hashes[name],checks.sha256[checks.build+"/"+name],name);
      assert.equal(build.hashes[name],check("divine/build.json").sha256[name],name);
    }
    for(const file of components.consumers) {
      verifyFile(file.path);
      assert.equal(assets.get(file.path).sha256,file.sha256,file.path);
    }
    const validation=check("equipment/formulas.json");
    const commands=check("equipment/commands.json");
    const interactions=check("equipment/commands/result.json");
    assert.equal(commands.batch,build.batch);
    assert.equal(interactions.batch,build.batch);
    assert.equal(commands.status,"passed");
    assert.equal(interactions.status,"passed");
    assert.deepEqual(commands.checks,interactions.commands);
    assert.deepEqual(commands.shots,interactions.shots.map(s=>"equipment/commands/"+s.file));
    assert.ok(commands.checks.length>=46 && commands.shots.length>=31);
    assert.ok(commands.checks.some(c=>c.uid==="portable-hole" && !c.command && !c.link));
    assert.ok(commands.checks.some(c=>c.uid==="spell-scroll-1st" && c.checked && c.command==="Убрать"));
    requireFiles(commands.evidence);
    audit.equipment={checks:commands.checks.length,shots:commands.shots.length,formulas:validation.results.length};
    const baseline=check("review/diagnosis.json");
    assert.notEqual(baseline.sha,tests.sha);
    assert.ok(baseline.contrast.issues.length && baseline.gestures.runs.some(r=>!r.passed));
    requireFiles(["review/hand-before.png",...["psy","error","empty","recovery"].map(s=>"review/contrast-"+s+"-before.png"),
      "gameplay/offhand/roll-info.png","src/ui/press.ts","src/ui/Cost.css","src/ui/RestChoices.tsx","src/ui/tabs/ItemInfo.tsx",
      "tools/mobile/contrast.mjs","tools/mobile/gesture-order.mjs"]);
    const contrast=check("contrast/summary.json");
    assert.ok(contrast.passed&&!contrast.issues.length&&!contrast.errors.length);
    assert.equal(new Set(contrast.screens.map(r=>r.id)).size,100);
    for(const engine of ["chromium","webkit"]){
      const frames=contrast.screens.filter(s=>s.id.startsWith(engine+"-"));
      assert.equal(frames.length,50);
      assert.equal(new Set(frames.map(s=>s.tint).filter(Boolean)).size,9);
      for(const theme of ["light","dark"]){
        const lines=frames.filter(s=>s.theme===theme).flatMap(s=>s.lines);
        for(const tag of ["pact","recovery","item-rarity","gear-bond-button","H2"])
          assert.ok(lines.some(l=>l.tag===tag),engine+" "+theme+" "+tag);
        assert.ok(lines.some(l=>l.blocked && l.text.includes("Договор")));
      }
    }
    for(const s of contrast.screens){
      assert.equal(s.bundle,build.entry);
      verifyFile(s.file);
      assert.equal(assets.get(s.file).sha256,s.sha256);
      assert.ok(s.lines.length&&s.lines.every(l=>[3,4.5].includes(l.target)&&l.ratio>=l.target),s.id);
    }
    const ordered=check("gesture-order/summary.json");
    assert.ok(ordered.passed&&ordered.runs.length===8);
    for(const engine of ["chromium","webkit"])for(const order of ["before","during"])for(const gesture of ["tap","hold"]){
      const id=engine+"-"+order+"-"+gesture;
      const sample=ordered.runs.find(r=>r.id===id);
      assert.ok(sample?.passed&&!sample.errors.length,id);
      assert.equal(sample.first.dialogs,Number(order==="before"));
      assert.equal(sample.first.throws,Number(order==="before"&&gesture==="tap"));
      assert.equal(sample.next.throws,sample.first.throws+1);
      assert.equal(sample.files.length,2);
      requireFiles(sample.files);
    }
    const wrapping=check("review/wrapping.json");
    const large=check("large-text/summary.json");
    assert.notEqual(wrapping.sha,tests.sha);
    assert.equal(wrapping.previous.runs.length,18);
    assert.equal(wrapping.previous.runs.filter(r=>!r.passed).length,12);
    assert.ok(large.passed&&large.runs.length===18);
    requireFiles(["tools/mobile/large-text.mjs","src/ui/Sheet.css"]);
    for(const engine of ["chromium","webkit"])for(const size of ["320-640","320-740","390-844"])
      for(const hero of ["cleric","glory","watchers"]){
        const id=[engine,size,hero].join("-");
        const old=wrapping.previous.runs.find(r=>r.id===id);
        const current=large.runs.find(r=>r.id===id);
        assert.ok(old&&current?.passed&&!old.errors.length&&!current.errors.length,id);
        assert.equal(old.file,id+".png");
        assert.equal(current.file,old.file);
        assert.equal(current.bundle,build.entry);
        assert.equal(old.word,current.word);
        assert.equal(old.lines.join(""),old.word);
        assert.equal(old.lines.at(-1).length===1,size.startsWith("320-"));
        assert.deepEqual(current.lines,[current.word]);
        assert.equal(current.scale,32);
        assert.ok(current.size>=30&&current.size===old.size);
        assert.deepEqual(current.paid,old.paid);
        const original="review/wrapping/"+old.file;
        requireFiles([original,"large-text/"+current.file]);
        assert.equal(assets.get(original).sha256,old.sha256);
      }
    audit.readability={frames:contrast.screens.length,points:contrast.checked,
      wrapping:{scenarios:large.runs.length,previous:wrapping.sha,review:"review/wrapping.json"},
      lines:contrast.screens.flatMap(s=>s.lines).length,gestures:ordered.runs.length,
      previous:baseline.sha,review:"review/diagnosis.json"};
    assert.equal(validation.batch,build.batch);
    assert.ok(validation.passed && validation.results.length===5);
    for(const row of validation.results){
      assert.equal(row.src,build.entry);
      assert.ok(row.linked && row.focus && row.label[0]>=row.clip[0] && row.error[1]<row.save[0],row.name);
    }
    audit.runtime={sha:tests.sha,entry:build.entry,css:build.css,pwa:pwa.bundles,
      source:"featureart/rc-sha256.json",verifiedFiles:build.files};
    const library=check("library/summary.json");
    const html="library/index.html";
    assert.ok(library.passed && !library.errors.length);
    assert.equal(library.profiles.length,6);
    assert.equal(library.sha256,digest(readFileSync(base+html)));
    const owners=[...route.map(c=>c.classId),...prof.records.map(r=>r.sid)];
    assert.deepEqual(library.classes.slice().sort(),owners.map(id=>"badge:"+id).sort());
    const descriptions=sources.all.map(item=>item.id).sort();
    const visits=library.profiles[0].visits.map(s=>s.name);
    for(const state of ["offhand-ready","offhand-automatic","offhand-fixed","offhand-saved","offhand-cleared",
      "slots-ordinary","slots-pact","slots-cancel","payment-pact","payment-created","payment-ordinary"])
      assert.ok(visits.includes(state),state);
    for(const check of ["kept","hold","bond","denied","waiting","orbit","active","inactive","manual","legacy","stowed-card"])
      assert.ok(visits.includes("equipment-"+check),check);
    for(const run of library.profiles) {
      assert.deepEqual(run.visits.map(s=>s.name),visits);
      assert.ok(run.visits.every(s=>!s.issues.length));
      assert.deepEqual(run.chapters.flatMap(c=>c.ids).sort(),descriptions);
      assert.deepEqual(run.chapters.flatMap(c=>c.opened).sort(),descriptions);
      for(const chapter of run.chapters)assert.deepEqual(chapter.opened,chapter.ids);
      assert.deepEqual(run.comparison.map(x=>x.kind),["item","weapon","spell","ability"]);
      for(const kind of run.comparison)for(const state of ["row","card","result","history"]){
        assert.deepEqual(kind[state],run.comparison[0][state]);
        assert.deepEqual(kind[state].map(p=>p.kind),["piercing","thunder"]);
        assert.deepEqual(kind[state].map(p=>p.formula),["1к6 + 3","1к8"]);
        if(state==="result"||state==="history")assert.deepEqual(kind[state].map(p=>p.total),["7","5"]);
      }
    }
    requireFiles([html,...library.screenshots.map(f=>"library/"+f)]);
    const dev=check("library/dev.json");
    assert.deepEqual(dev.runs.map(r=>r.name),["chromium","webkit"]);
    requireFiles(["tools/mobile/check-library-dev.mjs","library.html"]);
    for(const r of dev.runs){
      assert.ok(r.before && r.before===r.after && !r.access.length && !r.errors.length && !r.modules.length);
      assert.equal(new Set(r.drawings).size,2);
      requireFiles(r.files);
    }
    audit.library={examples:library.examples.length,sections:distinct(library.examples.map(e=>e.section)).length,
      states:visits.length,profiles:library.profiles.length,classes:route.length,subclasses:prof.passed,badges:library.classes.length,
      opened:library.profiles.reduce((sum,r)=>sum+r.chapters.flatMap(c=>c.opened).length,0),dev:"library/dev.json",
      chapters:library.profiles[0].chapters.length,features:sources.all.length,sha256:library.sha256,
      crossCheck:{example:"comparison",kinds:library.profiles[0].comparison.map(c=>c.kind),
        states:["row","card","result","history"],profiles:library.profiles.length}};
    const geometry=check("geometry/summary.json");
    assert.ok(geometry.passed && geometry.frames.length>0 && !geometry.stale.length);
    for(const row of geometry.frames) {
      verifyFile(row.file);
      assert.equal(assets.get(row.file).sha256,row.sha256,row.file);
      assert.ok(!row.issues.length,row.file);
      if(row.file.startsWith("pwa/"))assert.ok(pwa.bundles.some(file=>row.bundle?.endsWith("/"+file)),row.file);
      else assert.equal(row.bundle,build.entry,row.file);
    }
    audit.geometry=geometry.totals;
    const keys=check("journey/keys.json");
    assert.equal(keys.status,"passed");
    assert.equal(keys.runs.length,16);
    for(const r of keys.runs){
      assert.equal(r.status,"passed",r.id);
      assert.ok(!r.errors.length && r.keys.length && r.keys.every(k=>k.trusted && k.pointer==="touch" && k.inside),r.id);
      requireFiles(r.frames.map(f=>f.file));
    }
    audit.keyboard={devices:"Стенд мобильного браузера",scenarios:keys.runs.length,
      interactions:keys.runs.reduce((sum,r)=>sum+r.keys.length,0),frames:keys.runs.flatMap(r=>r.frames).length,
      viewport:keyboard.runs.length};
    requireFiles(["tools/mobile/touch-keys.mjs","tools/mobile/keyboard.mjs","tools/mobile/frame.mjs","tools/mobile/geometry.mjs"]);
    requireFiles(["resources/library/summary.json"]);
    assert.equal(e2e.sha,tests.sha);
  }
  return audit;
}

export function recordFiles(assets) {
  const files=[...assets].sort(([a],[b])=>a.localeCompare(b,"en")).map(([name,details])=>({name,...details}));
  writeFileSync(base+"files.json",JSON.stringify(files,null,2)+"\n");
}
