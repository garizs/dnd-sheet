// The sheet is loaded unmodified. No test styles, routes or layout overrides.
// Reuse only the authenticated RC16 *history* from an unpacked evidence tree.
// MOBILE_ART_ARCHIVE points to its test-results/mobile if it is elsewhere.
// MOBILE_GRID_BASE is optional for recreating it from original measurements.
import { chromium, webkit, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { seedCharacter, watchErrors, expectNoOverflow } from "../../e2e/helpers.ts";
import { phoneFrame } from "./frame.mjs";
import { smallest, largest } from "./viewports.mjs";
import { leo } from "./profiles.mjs";
import gear from "../../docs/mobile/registry/gear.json" with { type:"json" };
import index from "@garizs/dnd-ui/registry/art-index.json" with { type:"json" };
import lock from "@garizs/dnd-ui/registry/bg3-lock.json" with { type:"json" };
import { packedName } from "@garizs/dnd-ui/drawings";

const root = resolve("test-results/mobile");
const group = "review/grid";
const base = process.env.MOBILE_URL;
const build = process.env.MOBILE_BUILD;
const batch = process.env.MOBILE_BATCH;
const old = process.env.MOBILE_GRID_BASE;
assert(base && build && /^[0-9a-f]{7}$/.test(batch), "Set MOBILE_URL, MOBILE_BUILD and MOBILE_BATCH");
const entry = readFileSync(resolve(build,"index.html"), "utf8").match(/<script[^>]+src="([^"]+)"/)?.[1];
assert(entry, "Missing application entry");
const controls = ["alms-box","dice-set"];
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const save = (file, data) => {
  const path = resolve(root, file);
  mkdirSync(resolve(path, ".."), { recursive:true });
  writeFileSync(path, data);
  return { path:file, sha256:sha(data) };
};
const store = (file, value) => save(file, JSON.stringify(value, null, 2) + "\n");
const previous = { entry:"./assets/index-Cr6y1v1u.js", batch:"61108fd", files:[], runs:[], issueCount:0 };
const report = { batch, entry, status:"running", runs:[], previous:null };
const oldIndex = old && resolve(old, "rc16-grid-history.json");
const archived = resolve(process.env.MOBILE_ART_ARCHIVE || root);
const previousDigest = "45f624ebd0bdb79f56aa9b3285abb56a9a7604bc0a55f08e402a1c922e0d14f2";
const layouts = [smallest, largest];
const expected = gear.filter(t => !t.groupOnly).map(t => "item:" + t.id).sort();
assert.equal(expected.length, 578);
function importOriginal(engine, viewport) {
  const id = engine + "-" + viewport.width;
  const source = resolve(old, "rc16-grid-" + id);
  const dir = group + "/history/" + id;
  // Historical records contain diagnostics for two CSS variants. Import only
  // the original page, exactly as it was before the temporary CSS experiment.
  const samples = JSON.parse(readFileSync(resolve(source,"comparison.json"), "utf8"));
  const rows = samples.flatMap(row => row.before);
  assert.deepEqual(rows.map(r => r.key).sort(), expected);
  const bad = rows.filter(v => v.w > v.cw || v.h > v.ch);
  assert.deepEqual(bad.map(r => r.key).sort(), controls.map(k => "item:" + k));
  const frames = controls.map(key => save(dir + "/" + key + ".png", readFileSync(resolve(source, key + "-before.png"))));
  const data = { engine, ...viewport, count:rows.length, issues:bad, rows, frames };
  const record = store(dir + "/measurements.json", data);
  previous.files.push(...frames, record);
  previous.runs.push({ engine, ...viewport, count:rows.length, issues:bad, frames, measurements:record.path });
  previous.issueCount += bad.length;
}

async function measure(engine, browser, viewport) {
  const dir = group + "/" + engine + "-" + viewport.width;
  mkdirSync(resolve(root, dir), { recursive:true });
  const p = await browser.newPage({ baseURL:base, locale:"ru-RU", hasTouch:true, isMobile:true, viewport,
    reducedMotion:"reduce", deviceScaleFactor:1 });
  const run = { engine, ...viewport, version:browser.version(), count:0, rows:[], issues:[], frames:[], errors:watchErrors(p) };
  report.runs.push(run);
  const tap = name => p.getByRole("button", { name, exact:true }).tap();
  try {
    await seedCharacter(p, leo);
    const metrics = await p.evaluate(() => [innerWidth,innerHeight,parseFloat(getComputedStyle(document.documentElement).fontSize)]);
    assert.deepEqual(metrics, [viewport.width,viewport.height,16]);
    assert.equal(await p.locator('script[type="module"][src]').first().getAttribute("src"), entry);
    await tap("Вещи");
    await tap("+ Добавить");
    for (const catalog of ["equipment","magicItems"]) {
      if (catalog === "magicItems") {
        await tap("Магические");
        await p.getByLabel("Редкость").selectOption("all");
      }
      const items = p.locator(".catalog-item");
      const entries = gear.filter(t => !t.groupOnly && t.catalog === catalog).map(t => "item:" + t.id);
      await expect(items).toHaveCount(entries.length);
      const rows = await items.evaluateAll(async nodes => {
        await document.fonts.ready;
        return Promise.all(nodes.map(async item => {
          const art = item.querySelector(".game-art");
          const image = art.querySelector("img");
          await image.decode();
          const b = art.getBoundingClientRect();
          const r = image.getBoundingClientRect();
          const row = item.getBoundingClientRect();
          const outside = box => Math.max(0, box.left-r.left, r.right-box.right, box.top-r.top, r.bottom-box.bottom);
          return { key:art.dataset.art, file:new URL(image.currentSrc).pathname.split("/").at(-1),
            width:b.width, height:b.height, imageWidth:r.width, imageHeight:r.height,
            fit:getComputedStyle(image).objectFit, overflow:outside(b), rowOverflow:outside(row) };
        }));
      });
      assert.deepEqual(rows.map(row => row.key).sort(), entries.sort());
      for (const r of rows) {
        const source = index[r.key];
        assert.equal(r.file, packedName(source, lock[source]), r.key);
        const { width, height, imageWidth, imageHeight, fit, overflow, rowOverflow } = r;
        if (width < 40 || width > 44 || width !== height || imageHeight !== height || imageWidth !== width ||
            overflow > 0.01 || rowOverflow > 0.01 || fit !== "contain") run.issues.push(r);
      }
      run.rows.push(...rows);
      run.count += rows.length;
      await expectNoOverflow(p, catalog);
      if (catalog !== "equipment") continue;
      for (const key of controls) {
        const item = items.filter({ has:p.locator('[data-art="item:' + key + '"]') });
        await item.evaluate(el => el.scrollIntoView({ block:"center" }));
        await expect(item).toBeInViewport();
        const file = dir + "/" + key + ".png";
        await phoneFrame(p, { path:resolve(root, file) });
        const sha256 = sha(readFileSync(resolve(root,file)));
        const geometry = JSON.parse(readFileSync(resolve(root,"geometry/samples/" + file + ".json"),"utf8"));
        assert.equal(geometry.sha256, sha256);
        assert.equal(geometry.bundle, entry);
        assert.deepEqual(geometry.issues, []);
        run.frames.push({ file, sha256 });
      }
    }
    assert.deepEqual(run.rows.map(r => r.key).sort(), expected);
    assert.deepEqual(run.errors, []);
    console.log(engine, viewport.width, run.count, "rows", run.issues.length, "overflow or invalid size");
  } finally {
    await p.close();
  }
}

function readHistory() {
  // All RC16 file names and hashes are pinned before using any path.
  // A previous release's normal runs, screenshots and status are never imported.
  const index = resolve(archived,group,"checks.json");
  if (!oldIndex && !process.env.MOBILE_ART_ARCHIVE && !existsSync(index)) return null;
  const archive = oldIndex ? JSON.parse(readFileSync(oldIndex,"utf8"))
    : JSON.parse(readFileSync(index,"utf8")).previous;
  assert.equal(sha(JSON.stringify(archive)), previousDigest);
  if (oldIndex) {
    for (const {engine,width,height} of archive.runs) importOriginal(engine, {width,height});
    assert.deepEqual(previous,archive);
  } else {
    for (const {path,sha256} of archive.files) {
      const bytes = readFileSync(resolve(archived,path));
      assert.equal(sha(bytes),sha256,path);
      if (archived !== root) save(path,bytes);
    }
  }
  return archive;
}

report.previous = readHistory();
try {
  for (const [engine, api] of Object.entries({chromium, webkit})) {
    const browser = await api.launch(engine === "chromium" ? { executablePath:process.env.CHROMIUM_PATH || undefined } : {});
    try {
      for (const viewport of layouts) await measure(engine, browser, viewport);
    } finally {
      await browser.close();
    }
  }
  assert.equal(report.runs.length, 4);
  report.count = report.runs.reduce((n,r) => n + r.count, 0);
  report.issueCount = report.runs.reduce((n,r) => n + r.issues.length, 0);
  assert.equal(report.issueCount, 0);
  report.status = "passed";
} catch (error) {
  report.status = "failed";
  report.error = String(error);
  throw error;
} finally {
  store(group + "/checks.json", report);
}
