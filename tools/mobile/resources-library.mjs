// Read-only verification of mobile captures after resources-ledger.mjs.
// An optional first argument pins the entry file, e.g. index-DljJ7-f0.js.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { phones, phone } from "./viewports.mjs";

const root = resolve("test-results/mobile");
const folder = resolve(root, "resources");
const bytes = path => readFileSync(resolve(root, path));
const read = path => JSON.parse(bytes(path));
const ledger = read("resources/ledger.json");
const scenarios = readdirSync(folder).filter(file => file.endsWith(".json") &&
  file !== "ledger.json" && !file.endsWith("-speech.json")).sort();
const builds = new Set();
const samples = new Set();
const examples = {};
const states = {};
const viewports = {};
const issues = [];
const runs = [];
const controls = {controls:0,primary:0,disabled:0,labels:0};
const min = {width:null,height:null,primary:null};
for (const file of scenarios) {
  const path = "resources/" + file;
  const run = read(path);
  assert(!run.error && run.result && run.shots.length && file === run.name+".json", path);
  assert.equal(run.zoom,100,path);
  assert.equal(run.height,phone(run.width).height,path);
  const ids = ledger.filter(row=>row.evidence.includes(path)).map(row=>row.id);
  const frames = [];
  for (const shot of run.shots) {
    const image = "resources/"+shot;
    assert(!samples.has(image), image);
    samples.add(image);
    const sample = read("geometry/samples/"+image+".json");
    assert.equal(sample.file, image);
    assert.equal(sample.sha256, createHash("sha256").update(bytes(image)).digest("hex"), image);
    assert.equal(sample.width, run.width, image);
    assert.equal(sample.height, run.height, image);
    assert.equal(sample.font, 16, image);
    assert(sample.bundle, image);
    builds.add(basename(sample.bundle));
    const viewport = sample.width+"×"+sample.height+" @ "+run.zoom+"%";
    viewports[viewport] = (viewports[viewport]??0)+1;
    for (const key of Object.keys(controls)) controls[key] += sample[key];
    for (const key of Object.keys(min)) if (sample.min[key] != null)
      min[key] = Math.min(min[key]??Infinity, sample.min[key]);
    for (const mark of sample.marks) {
      examples[mark] ??= image;
      states[mark] = (states[mark]??0)+1;
    }
    for (const problem of sample.issues) issues.push({image,...problem});
    frames.push(image);
  }
  runs.push({path,ids,frames});
}
assert.equal(scenarios.length,92+phones.length);
for(const {width,height} of phones) {
  assert(scenarios.includes("RES-08-"+width+".json"),"RES-08-"+width);
  assert(viewports[width+"×"+height+" @ 100%"]>0,width+"×"+height);
}
assert.equal(builds.size,1);
const [bundle] = builds;
if (process.argv[2]) assert.equal(bundle,process.argv[2]);
for (const key of ["source/ordinary","source/pact","source/created","price/stock","price/resource","price/slot",
  "row/resource","card/resource/read","card/resource/choose","card/resource/result","card/resource/edit",
  "fact/save","fact/die","fact/duration","effect/damage","effects/result","apply"]) assert(states[key],key);
const totals = {runs:runs.length,frames:samples.size,states:Object.keys(states).length,...controls,min,issues:issues.length};
const summary = {bundle,totals,viewports,states,examples,runs,issues};
mkdirSync(resolve(folder,"library"),{recursive:true});
writeFileSync(resolve(folder,"library/summary.json"),JSON.stringify(summary,null,2)+"\n");
console.log(bundle,totals,viewports);
assert.deepEqual(issues,[]);
