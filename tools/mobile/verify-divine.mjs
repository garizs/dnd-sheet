// After fields-check, divine, divine-druid, divine-cleric, divine-levels,
// divine-forms and fields-phone, keep MOBILE_URL, MOBILE_BUILD and MOBILE_SHA
// unchanged and run: node tools/mobile/verify-divine.mjs (from the project root).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import { phones, smallest } from "./viewports.mjs";

const root = resolve("test-results/mobile");
const read = name => readFileSync(join(root,name));
const json = name => JSON.parse(read(name).toString("utf8"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const files = (dir,suffix) => readdirSync(join(root,dir), {recursive:true})
  .map(s => dir+"/"+s.split(sep).join("/")).filter(s => s.endsWith(suffix));
const size = ({width,height}) => width+"×"+height;
const setSummary = (dir,result) => writeFileSync(join(root,dir,"build.json"),JSON.stringify(result,null,2)+"\n");
const { MOBILE_URL:baseURL, MOBILE_BUILD:buildDir, MOBILE_SHA:commit } = process.env;
assert(baseURL && buildDir && commit, "Set MOBILE_URL, MOBILE_BUILD and MOBILE_SHA for this run.");
assert.match(commit,/^[\da-f]{40}$/);
const revision = execFileSync("git",["rev-parse","--verify",commit+"^{commit}"],{encoding:"utf8"}).trim();
assert.equal(revision,commit);

async function checkBuild() {
  const local = name => readFileSync(resolve(buildDir,name));
  const html = local("index.html").toString("utf8");
  const entry = html.match(/src="\.\/assets\/(index-[\w-]+\.js)"/)?.[1];
  const css = html.match(/href="\.\/assets\/(index-[\w-]+\.css)"/)?.[1];
  assert(entry && css,"Missing production script or stylesheet");
  assert(local("assets/"+entry).includes(commit.slice(0,7)),"Commit does not match compiled script");
  const sha256 = {};
  for (const name of ["index.html","assets/"+entry,"assets/"+css]) {
    const response = await fetch(new URL(name,baseURL));
    assert.equal(response.status,200,name);
    sha256[name] = hash(local(name));
    assert.equal(hash(Buffer.from(await response.arrayBuffer())),sha256[name],name);
  }
  return {commit,build:basename(resolve(buildDir)),baseURL,entry,css,sha256};
}

const build = await checkBuild();
const bundle = "./assets/"+build.entry;

// Read each PNG once. An orphan frame, stale hash or run against another
// bundle must fail even if the scenario itself reported success.
function geometry(dir, expected, requireAll = true) {
  const prefix = "geometry/samples/";
  const paths = files(dir,".png");
  assert.deepEqual(new Set(paths),new Set(expected.keys()),dir+" · screenshots");
  assert.deepEqual(new Set(files(prefix+dir,".png.json")),new Set(paths.map(f=>prefix+f+".json")),dir+" · geometry");
  const coverage = Object.fromEntries(phones.map(v=>[size(v),0]));
  const report = {samples:paths.length,images:0,controls:0,disabled:0,primary:0,labels:0,wrappedWords:0,
    count:0,issues:{},min:{width:null,height:null,primary:null},viewports:coverage};
  for (const file of paths) {
    const frame = json(prefix+file+".json");
    const reference = expected.get(file);
    assert.equal(frame.file,file);
    assert.equal(frame.bundle,bundle,file);
    assert.deepEqual(frame.issues,[],file);
    assert.equal(frame.font,16,file);
    assert(Object.hasOwn(coverage,size(frame)),file);
    coverage[size(frame)]++;
    if (reference.viewport) assert.equal(size(frame),size(reference.viewport),file);
    if (reference.sha256) assert.equal(frame.sha256,reference.sha256,file);
    const bytes = read(file);
    assert.equal(bytes.readUInt32BE(16),frame.width,file);
    assert.equal(bytes.readUInt32BE(20),frame.height,file);
    assert.equal(hash(bytes),frame.sha256,file);
    for (const key of ["images","controls","disabled","primary","labels"]) report[key] += frame[key];
    for (const key of Object.keys(report.min)) {
      if (frame.min[key] != null) report.min[key] = Math.min(report.min[key] ?? Infinity,frame.min[key]);
    }
    report.wrappedWords += frame.wrappedWords.length;
  }
  if (requireAll) assert(Object.values(coverage).every(n=>n>0),dir+" · missing viewport");
  return report;
}

function checkVideo(file, since, until) {
  const fp = join(root,file);
  const options = ["-v","error","-select_streams","v:0","-count_frames",
    "-show_entries","stream=codec_name,width,height,nb_read_frames","-of","json",fp];
  const data = JSON.parse(execFileSync("ffprobe",options,{encoding:"utf8"}));
  const {codec_name,width,height,nb_read_frames} = data.streams[0];
  const obs = json(file.slice(0,file.lastIndexOf("/"))+"/observations.json");
  assert.equal(size({width,height}),size(obs),file);
  assert(phones.some(v=>size(v)===size(obs)) && +nb_read_frames>0,file);
  const recorded = statSync(fp).mtimeMs;
  assert(recorded >= since && recorded <= until,file);
  return {codec_name,width,height,frames:+nb_read_frames,sha256:hash(read(file))};
}

async function checkDivine() {
  // Both existing ledgers are data builders. Always recreate them from the
  // observations, never use a ledger copied from a previous run.
  await import("./divine-classes-ledger.mjs");
  await import("./divine-ledger.mjs");
  const ledger = json("divine/ledger.json");
  assert.equal(ledger.length,72);
  assert.equal(new Set(ledger.map(row=>row.id)).size,ledger.length);
  for (const row of ledger) assert.equal(row.status,"подтверждено",row.id);
  const evidence = [...new Set(ledger.flatMap(row=>row.evidence))];
  const byExt = suffix => evidence.filter(file=>file.endsWith(suffix));
  const logs = byExt("observations.json");
  assert.equal(logs.length,163);
  assert.deepEqual(new Set(logs),new Set(files("divine","/observations.json")));
  const browsers = new Set(), screens = new Set(), expected = new Map();
  for (const file of logs) {
    const log = json(file);
    assert.equal(file,"divine/"+log.id+"/observations.json");
    assert.equal(log.baseURL,baseURL,file);
    assert(log.entry.includes("/assets/"+build.entry),file);
    assert.equal(log.status,"passed",file);
    assert.deepEqual(log.errors,[],file);
    assert(log.observations.some(step=>step.name==="reopened"),file);
    browsers.add(log.browser);
    for (const step of log.observations) {
      const name = "divine/"+log.id+"/"+step.name+".png";
      assert(!expected.has(name),name);
      expected.set(name,{viewport:step.viewport});
      screens.add(step.viewport.width+"x"+step.viewport.height);
    }
  }
  assert.deepEqual(new Set(expected.keys()),new Set(byExt(".png")));
  const report = geometry("divine",expected);
  const small = ledger.find(row=>row.id==="cleric-16").evidence.filter(s=>s.endsWith("-"+smallest.width+".png"));
  assert.equal(small.length,2);
  report.checks = {sha256:expected.size,dimensions:expected.size,cleric16At360:small.map(file=>{
    const frame = json("geometry/samples/"+file+".json");
    assert.equal(size(frame),size(smallest));
    return {file,min:frame.min};
  })};
  const times = evidence.map(file=>statSync(join(root,file)).mtimeMs);
  const first = Math.min(...times), last = Math.max(...times);
  const videos = byExt(".webm");
  assert.equal(videos.length,3);
  assert.equal(evidence.length,expected.size+logs.length+videos.length);
  const media = Object.fromEntries(videos.map(file=>[file,checkVideo(file,first,last)]));
  return {...build,scope:"personal-mobile",browser:[...browsers],viewports:[...screens],
    cases:ledger.length,observations:logs.length,png:expected.size,webm:videos.length,
    browserErrors:0,failed:0,first:new Date(first).toISOString(),last:new Date(last).toISOString(),
    geometry:report,media};
}

function checkForms() {
  const run = json("divine-forms/summary.json");
  const registry = JSON.parse(readFileSync("src/data/mobile-art.json","utf8"));
  assert.equal(run.entry,bundle);
  assert.equal(run.entryHash,build.sha256["assets/"+build.entry]);
  assert.equal(run.baseURL,baseURL);
  assert.equal(run.status,"passed");
  assert.equal(run.passed,21);
  assert.equal(run.expected,21);
  assert.equal(run.cases.length,21);
  assert.equal(new Set(run.cases.map(r=>r.id)).size,21);
  assert.deepEqual(run.errors,[]);
  assert.deepEqual(run.imageBounds,{expected:105,measured:105,outside:[]});
  assert.equal(run.control.id,"cat");
  assert(run.failureControl.blockedFile && run.failureControl.requestsBlocked>0);
  const expected = new Map(), assets = {}, pixels = new Set();
  for (const item of [...run.cases,run.control,run.failureControl]) {
    assert(item.ok && item.refusedWithoutSpend,item.key);
    assert.equal(item.key,"beast:"+item.id);
    assert.equal(item.applied.form.id,item.id);
    const stages = ["list","refusal","card","applied"];
    if (!item.blockedFile) stages.push("offline");
    assert.deepEqual(Object.keys(item.frames),stages,item.key);
    if (!item.blockedFile) {
      assert(item.offlineReload && item.offlineAsset.fromServiceWorker,item.key);
      assert.equal(item.offlineAsset.sha256,item.sha256,item.key);
    }
    if (run.cases.includes(item)) {
      const mapping = registry[item.key];
      assert.equal(mapping.file,item.file,item.key);
      assets[mapping.kind] = (assets[mapping.kind]??0)+1;
      pixels.add(item.hash42);
    }
    for (const {file,art,sha256,issues} of Object.values(item.frames)) {
      assert(!expected.has(file),file);
      assert.deepEqual(issues,[],file);
      expected.set(file,{sha256,viewport:run.viewport});
      assert.equal(art.key,item.key,file);
      if (item.blockedFile) {
        assert.equal(art.error,"failed",file);
        assert(!art.visible && !art.src,file);
      } else {
        assert(art.visible && art.bounds.contained,file);
        assert.equal(art.src,item.url,file);
        assert.equal(art.hash42,item.hash42,file);
      }
    }
  }
  assert.equal(expected.size,114);
  assert.equal(run.frames,expected.size);
  return {...build,entry:run.entry,entryHash:run.entryHash,browser:run.browser,viewport:run.viewport,
    expected:run.expected,passed:run.passed,offline:run.cases.length,failed:0,assets,distinctPixelHashes:pixels.size,
    positiveControl:run.control.id,missingFileControl:run.failureControl.id,
    geometry:geometry("divine-forms",expected,false),matchingSHA256:expected.size};
}

function checkFields() {
  const inventory = json("fields/inventory.json"), rows = json("fields/summary.json");
  assert.deepEqual(inventory.issues,[]);
  assert.equal(inventory.native,0);
  assert.equal(inventory.total,inventory.sites.length);
  const browsers = {chromium:0,webkit:0};
  const scenarios = ["cleric","druid","combat","notes","slots","background","files","radio"];
  const cases = new Set();
  for (const phone of phones) for (const browser of Object.keys(browsers)) {
    for (const id of scenarios) cases.add([browser,phone.width,id].join("-"));
  }
  assert.equal(rows.length,cases.size);
  const expected = new Map(), guardChecks = [];
  for (const row of rows) {
    assert(cases.delete(row.id),row.id);
    assert.deepEqual(json("fields/"+row.id+"/result.json"),row);
    assert.equal(row.baseURL,baseURL,row.id);
    assert(row.passed,row.id);
    assert.deepEqual(row.errors,[],row.id);
    const [browser,width,name] = row.id.split("-");
    assert.equal(row.width,Number(width),row.id);
    browsers[browser]++;
    if (name==="files") {
      assert(row.guard?.blocked,row.id);
      assert.equal(row.guard.exposed,"Меню",row.id);
      guardChecks.push(row.id);
    }
    assert(row.frames.length,row.id);
    for (const frame of row.frames) {
      assert.equal(frame.bundle,bundle,frame.file);
      assert.deepEqual(frame.issues,[],frame.file);
      assert(!expected.has(frame.file),frame.file);
      expected.set(frame.file,{sha256:frame.sha256,viewport:row});
    }
  }
  assert.equal(cases.size,0);
  assert.equal(expected.size,224);
  return {...build,files:inventory.files,sites:inventory.total,kinds:inventory.kinds,exceptions:inventory.exceptions,
    browsers,scenarios:rows.length,guardChecks,failed:0,geometry:geometry("fields",expected),matchingSHA256:expected.size};
}

// Optional group names allow independent diagnostics while other tests are running.
const groups = new Map([["divine",checkDivine],["divine-forms",checkForms],["fields",checkFields]]);
const selected = process.argv.length > 2 ? process.argv.slice(2) : [...groups.keys()];
for (const dir of selected) {
  assert(groups.has(dir),"Unknown suite "+dir);
  const result = await groups.get(dir)();
  setSummary(dir,result);
  console.log(dir,JSON.stringify(result));
}
