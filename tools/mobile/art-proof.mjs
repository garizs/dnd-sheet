// GEARART-05 intentionally requests a missing file and then a rejected motif.
// Neither request counts as an accepted illustration. Verify the real package
// separately, including the two correct assets after those negative controls.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { engines } from "./profile-proof.mjs";
import { smallest, largest } from "./viewports.mjs";

const hash=data=>createHash("sha256").update(data).digest("hex");
const sorted=xs=>[...xs].sort();
const keys=obj=>sorted(Object.keys(obj));

export function checkGear({controls,approved,custom},catalog,grid,items,forms) {
  assert.equal(custom.matched,false);
  const ids=["item:abacus","item:portable-hole"];
  assert.deepEqual(keys(controls),ids);
  assert.deepEqual(keys(approved),ids);
  for(const id of ids){
    const invalid=controls[id],verified=approved[id];
    assert.equal(invalid.accepted,false,id);
    assert.equal(invalid.expected,verified.expected,id);
    for(const mode of ["list","card"]) {
      const bad=invalid[mode];
      if(id===ids[0]) {
        assert.equal(bad.status,404);
        assert.equal(bad.visible,false);
      } else {
        assert.equal(invalid.candidate,"Black_Hole_Icon.webp");
        assert.equal(verified.file,"Black_Hole_Condition_Icon.webp");
        assert.ok(bad.status===200&&bad.visible&&bad.nonblank&&!bad.pixels);
        assert.notEqual(bad.sha256,verified.expected);
      }
    }
    for(const mode of ["list","card","reopened"]){
      const image=verified[mode];
      assert.ok(image.status===200&&image.visible&&image.nonblank&&image.pixels,id+" "+mode);
      assert.equal(image.sha256,verified.expected,id+" "+mode);
    }
    assert.equal(verified.file,catalog.rows[id.slice(5)].file);
    assert.equal(verified.expected,items.assets[items.items[id].path].offline.sha256);
  }
  assert.equal(catalog.status,"passed");
  assert.equal(keys(catalog.rows).length,578);
  assert.equal(catalog.excluded.length,21);
  assert.equal(catalog.gaps.length,0);
  assert.equal(keys(catalog.shared).length,57);
  for(const [file,r] of Object.entries(catalog.shared)){
    assert.ok(r.ids.length>1&&!r.needsReview&&r.reason?.trim().length>5,file);
    for(const id of r.ids)assert.equal(catalog.rows[id].file,file,id);
  }
  for(const [id,row] of Object.entries(catalog.rows)){
    assert.ok(row.file&&row.id===id&&row.renderedWidth>=40&&row.renderedHeight>=40,id);
    assert.ok(row.sha256?.length===64&&row.hash42?.length===64,id);
  }
  assert.deepEqual([grid.status,grid.issueCount,grid.count,grid.runs.length],["passed",0,4*578,4]);
  for(const engine of engines)for(const screen of [smallest,largest]){
    const gridRun=grid.runs.find(r=>r.engine===engine&&r.width===screen.width);
    assert.equal(gridRun.height,screen.height);
    assert.ok(gridRun.count===578&&!gridRun.issues.length&&!gridRun.errors.length);
  }
  assert.equal(items.mode,"offline");
  assert.equal(items.status,"passed");
  assert.equal(items.audit.status,"passed");
  assert.deepEqual([items.coverage.verified,items.coverage.unmapped,items.coverage.maxOverflow],[60,0,0]);
  assert.deepEqual(items.pwa.install.missing,[]);
  assert.ok(forms.serviceWorker&&!forms.partial&&forms.status==="passed"&&!forms.failed.length);
  assert.deepEqual([forms.passed,forms.expected,forms.cases.length],[21,21,21]);
  const refused=forms.failureControl;
  assert.ok(refused.blockedFile&&refused.frames.list.art.error&&!refused.frames.list.art.visible);
}

export function assessArtwork({check,requireFiles,assets,json,build,audit,pictures,library}) {
  const catalog=check("featureart/catalog/observations.json"),grid=check("review/grid/checks.json");
  const items=check("filled-items/summary.json"),forms=check("divine-forms/summary.json");
  const experiment=check("equipment/GEARART-05/result.json");
  assert.equal(experiment.status,"passed");
  checkGear(experiment.art,catalog,grid,items,forms);
  const index=check("asset-catalog/checks.json");
  for(const entry of [pictures.entry,index.entry,grid.entry,items.bundle,forms.entry,catalog.entry])assert.equal(entry,build.entry);
  assert.equal(index.status,"passed");
  assert.deepEqual(index.unregistered,[]);
  const {counts,files}=index;
  assert.deepEqual([counts.game,counts.system,counts.total],[3376,108,3484]);
  assert.equal(keys(index.assets).length,counts.total);
  assert.equal(counts.packed,counts.packedVerified);
  assert.equal(counts.packed,audit.art.drawings);
  assert.equal(counts.sources,keys(files).length);
  assert.equal(new Set(Object.values(files).map(r=>r.packedHash)).size,counts.packed);
  assert.equal(index.sourceDigest,hash(JSON.stringify(index.sources)));
  function verify(name,expected){
    requireFiles([name]);
    assert.equal(assets.get(name).sha256,expected,name);
  }
  for(const [p,sha] of Object.entries(index.sources))verify(p,sha);
  const noFile=[];
  for(const [key,meta] of Object.entries(index.assets)){
    assert.equal(meta.key,key);
    if(meta.state==="used")assert.ok(meta.locations.length,key);
    if(meta.kind==="system")continue;
    if(!meta.file){noFile.push(key);continue;}
    const file=files[meta.file];
    assert.equal(meta.path,file.path);
    assert.ok(file.keys.includes(key),key);
    assert.equal(file.packedHash,build.hashes[meta.path],key);
  }
  assert.deepEqual(sorted(noFile),["item:carpet-of-flying","item:figurine-of-wondrous-power"]);
  assert.ok(noFile.every(k=>index.assets[k].state!=="used"));
  const additions=json("src/data/mobile-art.json");
  assert.deepEqual(keys(additions),keys(pictures.filledMatches));
  const complete=sorted([...keys(items.items),...forms.cases.map(r=>r.key)]);
  assert.deepEqual(keys(additions),complete);
  assert.equal(complete.length,81);
  const unique=new Set();
  for(const key of complete){
    const item=additions[key],meta=index.assets[key];
    const file=files[item.file];
    unique.add(item.file);
    assert.equal(meta.file,item.file,key);
    assert.equal(pictures.filledMatches[key].file,item.file,key);
    assert.equal(pictures.filledMatches[key].status,item.kind,key);
    assert.ok(item.reason.trim().length>5,key);
    if(item.kind!=="analogue")verify("src/assets/mobile-art/"+item.file,file.hash);
    if(key.startsWith("item:")){
      const sample=items.items[key];
      assert.equal(sample.status,"verified");
      assert.equal(sample.file,item.file);
      assert.equal(sample.path,"/"+file.path);
      assert.ok(sample.initial&&sample.reloaded,key);
      assert.equal(items.assets[sample.path].offline.sha256,file.packedHash);
      assert.deepEqual(sample.images.slice(0,3).map(s=>s.step),["catalog","list","card"]);
      for(const image of sample.images){
        assert.ok(image.visible&&!image.error&&!image.overflow&&image.work.painted>0,image.file);
        assert.equal(new URL(image.url).pathname,sample.path);
      }
      if(sample.command)assert.ok(sample.images.some(i=>i.step==="active")&&sample.images.some(i=>i.step==="toggled"));
    } else {
      const form=forms.cases.find(r=>r.key===key);
      assert.ok(form.ok&&form.refusedWithoutSpend&&form.offlineReload&&!form.errors.length,key);
      assert.equal(form.file,item.file);
      assert.equal(form.sourceSha256,file.hash);
      assert.equal(form.applied.form.id,form.id);
      assert.equal(form.applied.spent,1);
      assert.ok(form.offlineAsset.fromServiceWorker);
      assert.equal(form.offlineAsset.sha256,file.packedHash);
      for(const mode of ["list","refusal","card","applied","offline"]){
        const frame=form.frames[mode],art=frame.art;
        assert.ok(!frame.issues.length&&art.visible&&art.key===key&&art.pixels>0&&art.width>=40,key+" "+mode);
        assert.equal(new URL(art.src).pathname,"/"+file.path);
      }
    }
  }
  assert.equal(unique.size,77);
  assert.deepEqual(counts.filledKinds,{generated:52,analogue:28,external:1});
  assert.deepEqual(counts.filledKinds,pictures.delivery.kinds);
  for(const frame of items.screens)verify(frame.file,frame.sha256);
  for(const run of [forms.control,forms.failureControl,...forms.cases]){
    for(const frame of Object.values(run.frames))verify(frame.file,frame.sha256);
  }
  for(const run of grid.runs)for(const frame of run.frames)verify(frame.file,frame.sha256);
  for(const profile of library.profiles){
    assert.deepEqual(sorted(profile.illustrations.map(i=>i.key)),complete);
    for(const art of profile.illustrations){
      const file=files[additions[art.key].file];
      assert.equal(art.sha256,file.packedHash,art.key);
      assert.equal(art.source,additions[art.key].kind,art.key);
      assert.equal(art.rowSize,art.group==="form"&&profile.viewport.width>360?42:40);
      assert.equal(art.cardSize,profile.viewport.width>360?72:64);
    }
  }
  requireFiles(["src/data/mobile-art.json","src/ui/library/assets.ts","src/ui/library/symbolRegistry.ts",
    ...["art-proof","asset-audit","asset-catalog","check-asset-catalog","featureart-grid","filled-items","divine-forms"].map(k=>"tools/mobile/"+k+".mjs")]);
  const runtime=check("asset-audit/summary.json");
  assert.equal(runtime.status,"passed");
  assert.equal(runtime.indexKeys,counts.game);
  Object.assign(audit.art,{index:"asset-catalog/checks.json",counts,uniqueAdditions:unique.size,gear:items.coverage.verified,
    forms:forms.passed,grid:grid.count,sharedGroups:keys(catalog.shared).length,offlineFrames:items.screens.length+forms.frames,
    unassignedGroups:noFile,overlap:runtime.matchedKeys});
}
