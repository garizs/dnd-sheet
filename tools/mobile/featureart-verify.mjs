// Run from the project root with MOBILE_URL, MOBILE_BUILD, MOBILE_SHA and MOBILE_BATCH.
// --prepare after featureart.mjs verifies HTTP early, before live screenshots.
// No arguments after featureart-ledger.mjs verifies the complete proof locally.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, globSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { historicalMatches } from "./featureart-review.mjs";
import { sourceURL } from "./art-source.mjs";
import { phones, smallest, largest } from "./viewports.mjs";

const root = "test-results/mobile";
const batch = process.env.MOBILE_BATCH;
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const json = path => JSON.parse(readFileSync(path, "utf8"));
const load = name => json(join(root, name));
const digest = file => sha(readFileSync(join(root, file)));
const listed = pattern => globSync(pattern, { cwd:root }).map(f => f.replaceAll("\\","/")).sort();
const previousFiles = {
  "source.json":"8e972d65c14ca4fc0c96341641b069cb124666d1510be68f4299ca47afae33b8",
  "views.json":"963cd5a6774f707203ef900dd68c1c16b503d2720b53fc8cebfa3fd5724deb9b",
  "inspection.png":"240d80b7d1e89db83ed1e2dbea3942003f171e908b8262812d9f420f4ed90a06",
};

function verifyHistory(prepare) {
  const original = process.env.MOBILE_HISTORY || join(process.env.MOBILE_ART_ARCHIVE || root,"featureart/recheck");
  const folder = join(root,"featureart/recheck");
  if (prepare && original) mkdirSync(folder,{ recursive:true });
  for (const [name, expected] of Object.entries(previousFiles)) {
    const dest = join(folder,name);
    if (prepare && original) {
      const from = join(original,name);
      assert.equal(sha(readFileSync(from)),expected,from);
      if (!existsSync(dest)) copyFileSync(from,dest);
    }
    assert(existsSync(dest), "Set MOBILE_HISTORY to the archived featureart/recheck folder and use --prepare");
    assert.equal(sha(readFileSync(dest)),expected,dest);
  }
  const history = load("featureart/history/matches.json");
  assert.deepEqual(history.matches,historicalMatches());
  assert.equal(sha(JSON.stringify(history.matches)),"aa46780ecc6e4cefb1f4e4086f1bbdbaa00629fc2cb16800b8bb0468c26cb5d7");
  return history;
}

// Optional diagnostic of public historical references. It does not write
// sources, evidence or cache files. No old URL participates in the live PWA.
async function checkHistoricalUrls(history) {
  const lock = json("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json");
  const candidates = Object.entries(history.images).filter(([name]) => !Object.hasOwn(lock,name));
  assert.equal(candidates.length,13);
  const failures = [];
  for (const [file,image] of candidates) {
    try {
      const response = await fetch(sourceURL(file), {
        signal:AbortSignal.timeout(25000), redirect:"error",
        headers:{"User-Agent":"dnd-sheet/1.0 (https://github.com/garizs/dnd-sheet)"},
      });
      assert.equal(response.status,200,"HTTP " + response.status);
      const data = Buffer.from(await response.arrayBuffer());
      assert(data.length <= 8388608);
      assert(file.endsWith(".png") ? data.toString("hex",0,8)==="89504e470d0a1a0a" :
        data.toString("ascii",0,4)==="RIFF" && data.toString("ascii",8,12)==="WEBP");
      assert.equal(sha(data),image.hash);
      console.log(file, "HTTP 200",image.hash);
    } catch (error) {
      failures.push([file,error.message,error.cause?.message]);
    }
  }
  console.log({ checked:candidates.length, failures });
  assert.equal(failures.length,0);
}

function expectedBuild(base) {
  const html = readFileSync(join(base, "index.html"), "utf8");
  const entry = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
  const css = html.match(/href="([^"]+\.css)"/)?.[1];
  const revision = process.env.MOBILE_SHA || process.env.MOBILE_REVISION ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding:"utf8" }).trim();
  assert.match(revision,/^[\da-f]{40}$/);
  if (process.env.MOBILE_REVISION) assert.equal(revision, process.env.MOBILE_REVISION);
  if (batch) assert.equal(revision.slice(0,7),batch);
  assert(entry && css);
  const names = readdirSync(join(base,"assets")).filter(f => f.startsWith("bg3-") || /\.(js|css)$/.test(f));
  const files = ["index.html", "manifest.webmanifest", "sw.js", ...names.sort().map(f => "assets/" + f)];
  return {entry, css, revision, files};
}

export async function verifyHttp(base,url) {
  const { entry, css, revision, files } = expectedBuild(base);
  const checks = load("featureart/checks.json");
  assert.equal(checks.entry,entry);
  assert.equal(checks.batch,batch);
  const drawings = files.filter(f => f.startsWith("assets/bg3-")).length;
  assert.equal(drawings,checks.delivery.verifiedCachePaths);
  const hashes = {};
  let bytes = 0;
  for (const name of files) {
    const local = readFileSync(join(base, name));
    const remote = await fetch(new URL(name, url), { redirect:"error" });
    assert.equal(remote.status,200,name);
    hashes[name] = sha(local);
    assert.equal(sha(Buffer.from(await remote.arrayBuffer())),hashes[name],name);
    if (name.startsWith("assets/bg3-")) bytes += local.length;
  }
  assert.equal(bytes,checks.delivery.totalBytes);
  assert(hashes[entry.slice(2)] && hashes[css.slice(2)]);
  for (const proof of Object.values(load("featureart/images.json"))) assert.equal(hashes[proof.path],proof.sha256,proof.path);
  const meta = { revision, batch, entry, css, files:files.length, drawings, bytes, matched:files.length,
    scope:"SHA-256 локальных файлов и ответов HTTP. Автономный запуск сверяется отдельно в offline/availability.json." };
  writeFileSync(join(root,"featureart/rc-sha256.json"), JSON.stringify({ ...meta, hashes }, null, 2) + "\n");
  console.log(meta);
}

function finalCheck(base) {
  const { entry, css, revision, files } = expectedBuild(base);
  const archive = load("featureart/archive.json");
  const ledger = load("featureart/ledger.json");
  const hashes = load("featureart/rc-sha256.json");
  const offline = load("featureart/offline/availability.json");
  const checks = load("featureart/checks.json");
  const geometry = load("featureart/geometry.json");
  const grid = load("review/grid/checks.json");
  const index = load("asset-catalog/checks.json");
  const symbols = load("system-symbols/summary.json");
  const current = [archive, ...ledger, hashes, offline, checks, geometry, grid, index];
  for (const record of current) {
    assert.equal(record.entry,entry);
    assert.equal(record.batch,batch);
  }
  assert.equal(hashes.css,css);
  assert.equal(archive.css,css);
  assert.equal(hashes.revision,revision);
  assert.equal(hashes.matched,files.length);
  assert.deepEqual(Object.keys(hashes.hashes).sort(),files.sort());
  for (const path of files) assert.equal(sha(readFileSync(join(base,path))),hashes.hashes[path],path);
  assert.equal(index.status,"passed");
  assert.equal(index.sourceDigest,sha(JSON.stringify(index.sources)));
  for (const [path,value] of Object.entries(index.sources)) assert.equal(sha(readFileSync(path)),value,path);
  assert.equal(index.systemVerified,symbols.assets.length);
  assert.deepEqual(symbols.issues,[]);
  for (const {key,name,source} of symbols.assets) {
    const asset = index.assets[key];
    assert.deepEqual([asset.kind,asset.name,asset.source],["system",name,source],key);
  }
  for (const image of Object.values(index.files)) assert.equal(hashes.hashes[image.path],image.packedHash,image.path);
  assert.equal(hashes.drawings,index.counts.packedVerified);
  assert.equal(offline.status,"passed");
  assert.equal(offline.serviceWorkerResponses,hashes.drawings);
  assert.equal(Object.keys(offline.downloads).length,hashes.drawings);
  for (const [name,file] of Object.entries(offline.downloads)) assert.equal(hashes.hashes["assets/"+name],file.sha256,name);
  const items = load("featureart/catalog/observations.json");
  assert.equal(Object.keys(items.rows).length,578);
  assert.equal(Object.keys(offline.rows).length,477);
  assert.equal(Object.keys(offline.filled).length,81);
  for (const row of [...Object.values(items.rows),...Object.values(offline.rows)]) {
    assert.equal(row.hash42,offline.downloads[row.src].hash42,row.key);
  }
  const accepted = load("equipment/GEARART-05/result.json").art.approved;
  for (const key of ["item:abacus","item:portable-hole"]) {
    const target = checks.filledMatches[key];
    const item = accepted[key];
    for (const row of [item.list,item.card,item.reopened]) {
      assert(row.visible && row.pixels && row.nonblank && row.status === 200,key);
      assert.equal(row.sha256,hashes.hashes[target.path],key);
    }
  }
  assert.deepEqual(ledger.map(r => r.id).sort(),["ART-02","FIG-01","FIG-02","FIG-03","FIG-04",
    "GEARART-01","GEARART-02","GEARART-03","GEARART-04","GEARART-05","GEARART-06"]);
  assert(ledger.every(r => r.status === "подтверждено"));
  const all = listed("featureart/**/*").filter(f => f !== "featureart/archive.json" && statSync(join(root,f)).isFile());
  assert.deepEqual(archive.featureart,all);
  for (const file of [...archive.featureart,...archive.equipment]) assert(statSync(join(root,file)).size > 0,file);
  assert.deepEqual(archive.geometry,listed("geometry/samples/featureart/**/*.png.json"));
  const sample = file => {
    const row = load("geometry/samples/" + file + ".json");
    assert.equal(row.bundle,entry,file);
    assert.equal(row.file,file);
    assert.equal(row.font,16,file);
    assert.equal(row.sha256,digest(file),file);
    assert.deepEqual(row.issues,[],file);
    assert(phones.some(p => p.width === row.width && p.height === row.height),file);
    return row;
  };
  const screens = archive.geometry.map(path => sample(load(path).file));
  const equipment = archive.equipment.filter(path => path.endsWith(".png")).map(sample);
  assert.equal(equipment.length,45);
  assert.equal(geometry.frames,screens.length);
  assert.equal(geometry.controls,screens.reduce((n,r)=>n+r.controls,0));
  assert.equal(geometry.disabled,screens.reduce((n,r)=>n+r.disabled,0));
  assert.equal(geometry.stale,0);
  assert.deepEqual(geometry.issues,[]);
  assert.equal(grid.status,"passed");
  assert.equal(grid.issueCount,0);
  assert.equal(grid.count,4*578);
  for (const engine of ["chromium","webkit"]) for (const view of [smallest,largest]) {
    const run = grid.runs.find(r=>r.engine === engine && r.width === view.width && r.height === view.height);
    assert(run && run.count === 578 && run.frames.length === 2);
    assert.deepEqual(run.issues,[]);
    for (const frame of run.frames) assert.equal(sample(frame.file).sha256,frame.sha256,frame.file);
  }
  assert.equal(sha(JSON.stringify(grid.previous)),"45f624ebd0bdb79f56aa9b3285abb56a9a7604bc0a55f08e402a1c922e0d14f2");
  assert.notEqual(grid.previous.batch,batch);
  for (const frame of grid.previous.files) assert.equal(digest(frame.path),frame.sha256,frame.path);
  console.log({batch,entry,css,ledger:ledger.length,http:files.length,offline:offline.serviceWorkerResponses,
    frames:screens.length,controls:geometry.controls,min:[geometry.minWidth,geometry.minHeight],equipment:equipment.length,
    profiles:phones.length,measured:grid.count,historicalIssues:grid.previous?.issueCount,gridIssues:grid.issueCount,
    sourceDigest:index.sourceDigest,system:index.systemVerified,archive:digest("featureart/archive.json")});
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const base = process.env.MOBILE_BUILD;
  assert(base && /^[0-9a-f]{7}$/.test(batch),"Set MOBILE_BUILD and MOBILE_BATCH");
  const prepare = process.argv[2] === "--prepare";
  const urls = process.argv[2] === "--check-history-urls";
  assert(prepare || urls || process.argv.length === 2,"Usage: node tools/mobile/featureart-verify.mjs [--prepare|--check-history-urls]");
  const history = verifyHistory(prepare);
  if (urls) await checkHistoricalUrls(history);
  else if (prepare) {
    assert(process.env.MOBILE_URL,"Set MOBILE_URL");
    await verifyHttp(base,process.env.MOBILE_URL);
  } else finalCheck(base);
}
