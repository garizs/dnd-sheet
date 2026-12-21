// Run after review-classes and review-class-frames. This command checks the
// evidence and its provenance. It cannot approve behavior or replace a review.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { phones } from "./viewports.mjs";

const root = resolve(process.env.MOBILE_FRAME_ROOT || "test-results/mobile");
const bytes = path => readFileSync(resolve(root,path));
const data = path => JSON.parse(bytes(path).toString("utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const review = data("review/classes.json");
const frames = data("review/class-frames.json");
const badges = data("spellart/subclasses.json");
const digest = sha(bytes("observations.json"));
const merged = digest !== review.digest;
const source = merged ? "review/observations.json" : "observations.json";
const { integration, rows } = data(source);
const current = data("observations.json");
assert.equal(sha(bytes(source)),review.digest);
assert.equal(current.integration.sha,integration.sha);
assert.deepEqual(integration.phones,phones);
assert.equal(integration.textScale,100);
assert.equal(badges.entry,review.entry);
assert.equal(badges.manifest.sha256,integration.artSha256);
assert.deepEqual(badges.manifest,review.manifest);
assert.deepEqual(review.issues,[]);
assert.equal(Object.keys(review.reports).length,13);
const checks = new Map();
for (const [id,record] of Object.entries(review.reports)) {
  const doc = readFileSync("docs/mobile/classes/"+id+".md","utf8").replaceAll("\r","");
  assert.equal(record.docHash,sha(doc),id);
  assert.equal(record.count,record.checks.length,id);
  for (const c of record.checks) {
    assert(c.id.startsWith(id+"-") && !checks.has(c.id),c.id);
    assert(doc.split("\n")[Number(c.source.split("#L")[1])-1].includes(c.id),c.id);
    checks.set(c.id,c);
  }
}
const filtered = rows.filter(r=>r.source.startsWith("classes/"));
assert.equal(filtered.length,271);
assert.equal(checks.size,271);
assert.deepEqual(new Set(filtered.map(r=>r.id)),new Set(checks.keys()));
const evidence = new Map(filtered.map(({id})=>[id,[]]));
for (const dir of readdirSync(root,{withFileTypes:true})) {
  const name = dir.name+"/ledger.json";
  if (!dir.isDirectory() || !existsSync(resolve(root,name))) continue;
  for (const {id,...body} of data(name)) evidence.get(id)?.push({group:dir.name,...body});
}
const samples = new Set(), groups = {}, verdicts = {};
const noAction = [], paths = new Map(badges.records.map(b=>[b.sid,b])), used = new Set();
let observations = 0;
for (const r of filtered) {
  const id = r.id, c = checks.get(id);
  assert.equal(c.source,r.source,id);
  assert.deepEqual(c.requirement,r.requirement.filter(Boolean),id);
  assert.deepEqual(c.groups,r.observations.map(o=>o.group),id);
  assert.deepEqual(c.observed,r.observations.map(o=>o.result),id);
  assert.equal(c.claim,r.status,id);
  assert.equal(c.claim,"подтверждено",id);
  assert(!c.changedSinceSummary && !c.anomalies.length && c.note.length,id);
  assert(["сопоставлено","сопоставлено с оговоркой"].includes(c.verdict),id);
  verdicts[c.verdict] = (verdicts[c.verdict] ?? 0)+1;
  for (const p of c.proof) assert.equal(sha(bytes(p.file)),p.sha256,p.file);
  const sourceRows = evidence.get(id);
  assert(r.observations.length && sourceRows.length === r.observations.length,id);
  if (!r.observations.some(o=>o.checks.includes("action"))) noAction.push(id);
  for (const {revision,version,...o} of r.observations) {
    assert.equal(revision,integration.sha,id);
    assert.equal(version,integration.catalogSha256,id);
    const i = sourceRows.findIndex(s=>isDeepStrictEqual(s,o));
    assert(i>=0,id+" · "+o.group+" · "+o.engine);
    sourceRows.splice(i,1);
    assert.equal(o.status,r.status,id);
    assert(o.steps.length && o.checks.includes("ui") && o.checks.includes("rules"),id);
    assert(o.evidence.some(f=>f.endsWith(".png")),id);
    observations++;
    groups[o.group]=(groups[o.group] ?? 0)+1;
    for(const file of o.evidence) {
      assert(c.references.includes(file),file);
      if(file.endsWith(".png")) samples.add(file);
    }
  }
  if (c.subclass) {
    const b=paths.get(c.subclass);
    assert(b && !used.has(b.sid) && id.startsWith(b.classId+"-"),id);
    assert(r.requirement[0].includes("`"+b.sid+"`"),id);
    assert(b.proof.every(f=>c.references.includes(f)),id);
    assert.deepEqual(c.first,b.first,id);
    assert.equal(c.unlock,b.level,id);
    assert.equal(b.status,"подтверждено",id);
    assert.equal(c.badge,b.file,id);
    assert(!noAction.includes(id),id);
    for (const file of b.proof) if (file.endsWith(".png") && file!=="spellart/subclasses/"+b.classId+".png") samples.add(file);
    used.add(b.sid);
  }
  if (merged) {
    const {review:assessment,...saved} = current.rows.find(v=>v.id===id);
    assert.deepEqual(saved,r,id);
    assert.equal(assessment.source,"review/classes.json",id);
    assert.equal(assessment.assessment,c.verdict,id);
    assert.equal(assessment.detail,c.note,id);
    assert.deepEqual(assessment.evidence,c.references,id);
  }
}
assert.equal(used.size,108);
assert.equal(paths.size,108);
// This scenario explicitly asks for a long press and closing help without use.
assert.deepEqual(noAction,["monk-01"]);
for(const [key,value] of Object.entries(review.byVerdict)) assert.equal(verdicts[key] ?? 0,value,key);
const widths = {};
for (const file of samples) {
  // The independent WebKit pass has its own frame root and its own hashes.
  const prefix = file.startsWith("equipment-webkit/") ? "equipment-webkit/" : "";
  const g = data(prefix+"geometry/samples/"+file.slice(prefix.length)+".json");
  assert.equal(g.sha256,sha(bytes(file)),file);
  assert.equal(prefix+g.file,file);
  assert.equal(g.bundle,review.entry,file);
  assert(phones.some(p=>p.width===g.width && p.height===g.height),file);
  assert.equal(g.font,16,file);
  assert.deepEqual(g.issues,[],file);
  widths[g.width]=(widths[g.width] ?? 0)+1;
}
assert.equal(frames.frames.length,13);
const first = frames.frames.flatMap(f=>f.files);
assert.equal(first.length,15);
for(const {path,sha256} of first) {
  assert(samples.has(path),path);
  assert.equal(sha256,sha(bytes(path)),path);
}
console.log(JSON.stringify({ revision:integration.sha, dirty:integration.dirty, entry:review.entry, merged,
  observationsSHA256:digest, sourceSHA256:review.digest, reviewSHA256:sha(bytes("review/classes.json")),
  framesSHA256:sha(bytes("review/class-frames.json")), classes:checks.size, verdicts, observations, groups, subclasses:used.size,
  firstFrames:first.length, screens:samples.size, widths },null,2));
