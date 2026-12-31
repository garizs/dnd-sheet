// Run from the repository root after the eight mobile suites. This verifier
// never launches a browser and never rewrites observations or screenshots.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { phones, referencePhone } from "./viewports.mjs";

const root = resolve(process.env.MOBILE_FRAME_ROOT || "test-results/mobile");
const archived = process.argv.includes("--archived");
assert(process.argv.slice(2).every(a=>a==="--archived"));
assert(process.env.MOBILE_SHA && process.env.MOBILE_BUILD && process.env.MOBILE_URL,
  "Укажите MOBILE_SHA, MOBILE_BUILD и MOBILE_URL проверяемой сборки");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const bytes = path => readFileSync(resolve(root, path));
const data = path => JSON.parse(bytes(path).toString("utf8"));
const all = (dir, end) => readdirSync(resolve(root, dir), { recursive:true })
  .map(s => dir + "/" + s.split(sep).join("/")).filter(s => s.endsWith(end));
const row = path => data("spellart/" + path + ".json");
const badges = row("subclasses"), entry = badges.entry;
const expected = "подтверждено";
const metrics = {};
const views = new Set(phones.map(({width,height}) => width + "x" + height));
const owned = new Set(), mosaics = new Set();
const reference = file => {
  if (/^(src|tools)\//.test(file)) assert(existsSync(file), file);
  else assert(existsSync(resolve(root, file)), file);
  if (file.endsWith(".png")) owned.add(file);
};
const source = report => assert.equal(report.entry, entry, report.id ?? report.sid ?? report.key);
const ledger = row("ledger");
const profile = (width,height) => assert(views.has(width + "x" + height), "Неизвестный профиль " + width);
assert.match(entry, /^\.\/assets\/index-[\w-]+\.js$/);
if (process.env.MOBILE_SHA) {
  assert.match(process.env.MOBILE_SHA,/^[a-f\d]{40}$/);
  // A frozen release may continue to run while another source change is tested.
  // Report those changes explicitly. The actual assets are checked separately.
  const git = args => execFileSync("git",args,{encoding:"utf8"}).trim();
  metrics.app = git(["rev-parse","--verify",process.env.MOBILE_SHA+"^{commit}"]);
  metrics.localChanges = git(["diff","--name-only",metrics.app,"--","src","index.html"]).split(/\r?\n/).filter(Boolean);
  if (!archived) assert.deepEqual(metrics.localChanges,[],"Исходники изменились после сборки");
  metrics.archived = archived;
}
if (process.env.MOBILE_BUILD) {
  const build = process.env.MOBILE_BUILD;
  const html = readFileSync(resolve(build,"index.html"),"utf8");
  assert(html.includes('src="' + entry + '"'), "Сборка не совпадает с отчётом");
  const files = [...html.matchAll(/(?:href|src)="(\.\/assets\/[^"]+\.(?:js|css))"/g)].map(m => m[1]);
  assert(files.includes(entry) && files.some(f => f.endsWith(".css")));
  metrics.build = {};
  for (const file of files) {
    const saved = readFileSync(resolve(build,file));
    if (process.env.MOBILE_URL) {
      const remote = await fetch(new URL(file, process.env.MOBILE_URL));
      assert(remote.ok, file);
      assert.equal(sha(Buffer.from(await remote.arrayBuffer())), sha(saved), file);
    }
    metrics.build[file] = sha(saved);
  }
}

const summary = row("summary"), rules = row("rules"), options = row("tce");
assert.equal(summary.status, "passed");
assert(rules.success && rules.numPassedTests === rules.numTotalTests && rules.numTotalTests === summary.tests);
assert.equal(row("catalog").status, "passed");
assert.equal(summary.progressionRows, 260);
assert.equal(summary.levelStates, 2160);
assert.equal(summary.acceptedAdvances, 2052);
assert.equal(summary.subclasses, 108);
assert.equal(row("sources").optional, 59);
assert.equal(options.records, 59);
assert.equal(options.entries.length, options.records);
assert.equal(options.states, options.records * 20);
assert.equal(options.states, summary.sources.optionLevels);
assert.equal(summary.sources.mandatory, row("sources").mandatory);
assert.equal(summary.paymentChecks, 1168);
metrics.growth = { tests:summary.tests, levels:summary.progressionRows, states:summary.levelStates, advances:summary.acceptedAdvances,
  options:options.records, optionStates:options.states, payments:summary.paymentChecks };
const growth = bytes("spellart/growth-12.tsv").toString("utf8").trim().split(/\r?\n/).slice(1);
assert.equal(growth.length,summary.levelStates);
const paths = new Map(badges.records.map(b => [b.sid,b]));
assert.equal(paths.size,108);
assert.equal(badges.count,108);
assert.equal(badges.passed,108);
assert.deepEqual(badges.viewport,referencePhone);
assert.equal(badges.manifest.sha256,sha(JSON.stringify(JSON.parse(readFileSync("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json","utf8")))));
const levels = new Set();
for (const line of growth) {
  const [id, sid, level, active] = line.split("\t");
  const b = paths.get(sid);
  assert(b && b.classId===id && Number.isInteger(+level) && +level >=1 && +level<=20, line);
  assert.equal(active, +level >= b.level ? sid : "", line);
  levels.add(sid + ":" + level);
}
assert.equal(levels.size, growth.length);
for (const b of paths.values()) {
  const proof = row("subclasses/" + b.sid + "/result");
  const {before,after,right,reopened} = proof.frames;
  source(b);
  source(proof);
  assert.deepEqual(proof.errors,[]);
  assert.equal(proof.status,expected);
  assert.equal(b.status,expected);
  assert.deepEqual(proof.manifest,badges.manifest);
  assert.deepEqual(proof.first,b.first);
  assert.equal(b.before, Math.max(1,b.level-1));
  assert.equal(b.level,proof.level);
  for (const [phase,frame] of Object.entries(proof.frames)) {
    assert.equal(frame.state.classes.length,1);
    const [current] = frame.state.classes;
    assert.equal(current.classId,b.classId);
    assert.equal(current.level,phase === "before" ? b.before : b.level);
    assert.equal(current.subclassId,phase === "before" ? null : b.sid);
    assert(b.proof.includes(frame.screen),frame.screen);
  }
  assert(!before.abilities.some(a=>b.first.includes(a.key)));
  assert.deepEqual(after.abilities,reopened.abilities);
  assert.deepEqual(after.state,reopened.state);
  assert.deepEqual(after.state,right.state);
  assert.deepEqual(right.presentation,b.presentation);
  const first = after.abilities.find(a=>a.key===b.first[0]);
  assert.equal(first.file,b.presentation.file);
  assert.equal(first.title,b.title);
  assert.equal(right.title,b.title);
  for(const f of b.proof) reference(f);
  mosaics.add("spellart/subclasses/" + b.classId + ".png");
}
assert.equal(mosaics.size,13);
metrics.subclasses = { paths:paths.size, first:[...paths.values()].reduce((n,b)=>n+b.first.length,0), mosaics:mosaics.size };

const names = Array.from({length:18},(_,i)=>"MX-"+String(i+1).padStart(2,"0"));
assert.deepEqual(Object.keys(summary.multiclass).sort(),names);
const mx = all("spellart","/result.json").filter(f=>/^spellart\/MX-\d\db?\//.test(f));
assert.equal(mx.length,20);
assert.equal(ledger.length,30);
assert.deepEqual([...new Set(ledger.map(r=>r.id))].sort(),[...names,"DMG-05","UI-08","ranger-14"].sort());
const documented = new Set();
for(const l of ledger) {
  assert.equal(l.status,expected,l.id);
  assert(l.steps.length && l.evidence.length && l.result);
  reference(l.script);
  for(const file of l.evidence) { reference(file); documented.add(file); }
}
for(const file of mx) {
  const r = data(file);
  source(r);
  assert(documented.has(file),file);
  assert.equal(r.status,"passed");
  assert.deepEqual(r.issues,[]);
  assert(names.includes(r.id));
  assert(r.steps.length && r.screens.length);
  for(const shot of r.screens) {
    const path = file.replace(/result\.json$/,shot.file);
    assert(documented.has(path),path);
    assert.deepEqual(shot.failed,[],path);
  }
}
const order = row("order/report"), ranger = row("ranger-14/result");
for(const o of [order,ranger]) {
  source(o);
  assert.equal(o.status,expected);
  assert.deepEqual(o.errors,[]);
}
assert.equal(order.screens.length,74);
assert.equal(ranger.frames.length,7);
for (const file of [...order.screens,...ranger.frames.map(f=>"spellart/ranger-14/"+f.file)]) assert(documented.has(file),file);
metrics.mx = { ids:names.length, paths:mx.length, order:order.screens.length, ranger:ranger.frames.length, ledger:ledger.length };

const damage = row("DMG-05/report");
source(damage);
assert.equal(damage.status,expected);
assert.equal(damage.types.length,13);
assert.equal(damage.records.length,70);
assert.deepEqual(damage.phones,phones);
assert.deepEqual(damage.views,["row","card","result","history"]);
assert.deepEqual(damage.modes,[["dark",false],["light",false],["light",true],["dark",true]]);
const matches = new Set();
for(const sample of damage.records){
  const d = data(sample.file);
  source(sample);
  source(d);
  assert.equal(d.status,expected);
  assert.equal(sample.status,expected);
  assert.deepEqual(d.errors,[]);
  assert.deepEqual(d.viewport,sample.viewport);
  assert.deepEqual(d.ids,sample.ids);
  assert.deepEqual(d.terms,sample.terms);
  assert.deepEqual(d.shots.map(s=>s.file),sample.frames);
  assert.equal(sample.total,d.terms.reduce((n,t)=>n+t.total,0));
  for(const shot of d.shots) {
    assert(documented.has(shot.file),shot.file);
    assert.deepEqual(shot.records.map(t=>t.id),d.ids);
    for(const t of shot.records) matches.add([d.viewport.width,shot.view,shot.tone,t.id].join("/"));
  }
}
for(const {width} of phones) for(const view of damage.views) for(const [theme,mono] of damage.modes) for(const type of damage.types) {
  const key = [width,view,theme+(mono?"-mono":""),type].join("/");
  assert(matches.has(key),key);
}
assert.equal(matches.size,1456);
assert.equal(matches.size,damage.expected);
assert.equal(matches.size,damage.checked);
metrics.damage = matches.size;

for(const [name, cases] of [["consistency",8],["consistency-effects",6]]) {
  const report = data(name+"/report.json");
  source(report);
  assert.deepEqual(report.phones,phones);
  assert.deepEqual(report.failures,[]);
  assert.equal(report.records.length,cases*phones.length);
  const seen = new Set();
  let assertions = 0, frames = 0;
  for (const r of report.records) {
    assert(!seen.has(r.id),r.id);
    seen.add(r.id);
    const d = data(r.observations);
    source(r);
    source(d);
    assert.equal(d.status,expected);
    assert.equal(r.status,expected);
    assert.deepEqual(d.errors,[]);
    assert(!d.problem,r.id);
    if(name === "consistency") {
      assert(d.completed && r.checks === d.checks && d.checks > 0,r.id);
      assertions += d.checks;
      assert.deepEqual(d.differences,[]);
      assert.deepEqual(d.shots.map(s=>s.screenshot),r.frames);
      if(d.name === "rays") {
        const shot = tag => d.shots.find(s=>s.tag===tag);
        const fresh = shot("first"), pending = shot("unconfirmed"), manual = shot("hand"), awarded = shot("awarded");
        for(const s of [fresh, pending, shot("last"), manual]) {
          assert(s.aria.includes("Благословение Темнейшего"),s.tag);
          assert.equal(s.state.hp.temp,0);
        }
        assert.equal(awarded.state.hp.temp,9);
        assert.equal(awarded.state.hp.current,28);
        assert.deepEqual(awarded.history,manual.history);
        assert.equal(manual.history[0].total,15);
        assert.deepEqual(manual.history[0].declared.map(p=>p.type),["force","necrotic"]);
        assert(!manual.history[0].groups?.length);
        assert.deepEqual(fresh.history[0].groups.map(p=>p.total),[9,3]);
        assert.equal(fresh.history[0].total,12);
      }
      for (const f of r.frames) reference(f);
    } else {
      assert.deepEqual(r,d);
      if (r.id.startsWith("unicorn-")) assert.equal(r.unicorn.length,4);
      for (const f of r.frames) reference(f.file);
    }
    frames += r.frames.length;
  }
  for(const {width} of phones) assert.equal([...seen].filter(id=>id.endsWith("-"+width)).length,cases);
  metrics[name] = { passed:seen.size, frames, ...assertions && { assertions } };
}
const tally = new Map();
for(const dir of ["spellart","consistency","consistency-effects"]) {
  const pngs = all(dir,".png");
  const measured = new Set(all("geometry/samples/"+dir,".png.json")
    .map(f=>f.slice("geometry/samples/".length,-".json".length)));
  assert.deepEqual(new Set(pngs.filter(f=>!mosaics.has(f))),measured,dir);
  for(const path of pngs) {
    assert(owned.has(path),"Снимок за пределами отчёта " + path);
    if (mosaics.has(path)) continue;
    const g = data("geometry/samples/"+path+".json");
    assert.equal(g.file,path);
    assert.equal(g.sha256,sha(bytes(path)),path);
    assert.equal(g.bundle,entry,path);
    profile(g.width,g.height);
    assert.equal(g.font,16,path);
    assert.deepEqual(g.issues,[],path);
    assert.deepEqual(g.wrappedWords,[],path);
    tally.set(g.width,(tally.get(g.width) ?? 0)+1);
  }
}
assert.equal(owned.size,[...tally.values()].reduce((a,b)=>a+b)+mosaics.size);
assert.equal(tally.size,phones.length);
console.log(JSON.stringify({entry, ...metrics, verifiedScreens:owned.size-mosaics.size, byWidth:Object.fromEntries(tally)},null,2));
