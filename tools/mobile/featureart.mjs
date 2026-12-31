// Static contact sheets for human review. These do not replace check-app-art.mjs.
import { phone } from "./viewports.mjs";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { assertBG3 } from "../../docs/mobile/reference/assert-bg3.mjs";
import { packedName } from "@garizs/dnd-ui/drawings";
import { assetName, assetRoot, fetchSet, prepareImage } from "./art-source.mjs";
import { catalogArt } from "./catalog-art.mjs";
import { failedMatches, historicalMatches, verifyDuplicates, verifyFills } from "./featureart-review.mjs";

const root = resolve(import.meta.dirname, "../..");
const output = join(root, "test-results/mobile/featureart");
mkdirSync(join(output, "history"), { recursive: true });
const json = path => JSON.parse(readFileSync(join(root, path), "utf8"));
const save = (name, data) => writeFileSync(join(output, name), JSON.stringify(data, null, 2) + "\n");
const catalog = catalogArt();
const { files, bindings } = catalog;
const lock = json("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json");
const fills = verifyFills(catalog, json("src/data/mobile-art.json"), lock);
const sha = data => createHash("sha256").update(data).digest("hex");
const history = { version: "fa3a303405dff2d805c2973be76b4bf74fff1ddd", matches: historicalMatches(), views: {} };
const oldFiles = [...new Set(Object.values(history.matches).map(r => r.file))].sort();
assert.equal(sha(JSON.stringify(history.matches)), "aa46780ecc6e4cefb1f4e4086f1bbdbaa00629fc2cb16800b8bb0468c26cb5d7");
// Additional files required by the historical negative controls only.
// A file used elsewhere or reconsidered must independently occur in the lock.
const rejected = {
  "Bound_Condition_Icon.webp": "27bc9943f6ca30a0202828080159001c0a3498ab266993035beb6ef881cd863a",
  "Find_Familiar_Crab_Icon.webp": "4749d13f3424ce19ce5554634f60c1ce8476af866ed982aa97d715593bffb9d2",
  "Long_rest_icon.png": "abf34a5f2f3af8c5248deb5291502215606453bbfed612e74d7d205c4e70d9b3",
  "OrbDarkvision_faded.png": "38370ccad60db9b669ad93a09ce0734dcdadd3728c1e1742e79e189f0b17ebde",
  "Ram_Icon.webp": "3c826182528eb761c3713e0ab4d33b2b124ac565bdac925bb1c1ac7606d28212",
  "Dark_Amethyst_Icon.png": "96cc98a7a2bbe130bdc93bc4479274ee39b81cda048c0b9cd850d5f1632513bc",
  "Feather_Token_Faded.png": "8d2a8970de1509504be9dcc72aadef3e46b07d16162f30f6c999f3c4ec266969",
  "Lanceboard_Faded.png": "803bf2d564def922123a059b873dc23ead5af28f6865a29a428ceaafb6b76201",
  "MISC_Arcane_Harpoon_Arrow_Faded.png": "b30af609a52d93a673d42b5e16391cbcf006fbb0fd95ed0f9639b7d076f5ab62",
  "Scroll_Dense_Unfaded_Icon.png": "d22c76bfdf21b7dc9fcea91c8f2122c80db4aa8ce0d5b76625635aced4af68df",
  "Dog_Collar_A_Faded.png": "41c86d308e13a14a7d7de28d2f8f38b9e80d215fdb45c2589e610f98d7d1a82d",
  "Gandrel_Cart_ill.png": "f7c44686bebf76bf01215c52187127bc648e827eca5100f55c8457aa9d0f694f",
  "Swires_sledboard_Unfaded.png": "f0be91e188b293479b566f54555f8dbc550b3f4a8306419a8c512cc07b258f04",
  "Book_Pile_B_Item_Icon.png": "4715188f2b0c52066a6aa454108d8f0c44793ba60bb13e70663f04f27231c3c6",
  "Portrait_Sheep.png": "d3480b4c6b0fceadbb95a82db775fce4d80a139bf606f42cc2b98a252a388185",
  "Wild_Shape_Deep_Rothé_Icon.webp": "3d1ff5fe32de71ecd861925e903648c8585069dee795ebe6ab38235d441620ba",
  "Wild_Shape_Dilophosaurus_Icon.webp": "0f82e704788e4a5ff9cece8d8d75268866532e24ed1de14b00c76ca9f447ea67",
};
assert.deepEqual(files, Object.keys(lock).sort());
const inputs = { ...rejected, ...lock };
for (const name of Object.keys(rejected)) assert.equal(inputs[name], rejected[name], name);
assert.equal(sha(JSON.stringify(oldFiles.map(f => [f, inputs[f]]))),
  "de9b62a79d2f3ae7180d52a8fa7955058de8fe665eed40eaebde5c4d9932da85");
const localFiles = new Set(Object.values(fills)
  .filter(b => ["generated", "external"].includes(b.status)).map(b => b.file));
const localRoot = join(root, "src/assets/mobile-art");
const deployed = {};
const samples = json("docs/mobile/reference/icons.json");
const assets = new Map();
const originalFiles = [];
const byHash = {};
for (const [file, hash] of Object.entries(lock)) (byHash[hash] ??= []).push(file);
await fetchSet(Object.entries(inputs), async entry => {
  const { file, hash, path } = entry;
  const source = localFiles.has(file) ? join(localRoot, file) : join(assetRoot, assetName(file, hash));
  assert.equal(path, source, file);
  const original = readFileSync(path);
  assert.equal(sha(original), inputs[file], file);
  const data = await prepareImage(entry);
  if (data.equals(original)) originalFiles.push(file);
  const packed = packedName(file, hash);
  const url = "/" + packed;
  if (assets.has(url)) assert(data.equals(assets.get(url)), "Packed name collision " + url);
  assets.set(url, data);
  if (lock[file]) deployed[file] = { path: "assets/" + packed, hash, sha256: sha(data), bytes: data.length };
});
// A case-insensitive filesystem can resolve an incorrectly cased path. Compare
// the actual directory entries, including extensions, before browser testing.
const names = new Set(readdirSync(assetRoot));
assert.deepEqual(readdirSync(localRoot).filter(name => /\.(?:png|webp)$/i.test(name)).sort(), [...localFiles].sort());
for (const file of files) {
  if (localFiles.has(file)) continue;
  const name = assetName(file, lock[file]);
  assert.equal(name, name.toLowerCase());
  assert(names.has(name), name);
}
for (const sample of samples) assert(originalFiles.includes(sample.file), sample.file);
const server = createServer(({ url }, res) => {
  const data = assets.get(url);
  if (data) {
    res.setHeader("Content-Type", url.endsWith(".webp") ? "image/webp" : "image/png");
    res.end(data);
  } else if (url === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end("<!doctype html><title>BG3</title>");
  } else {
    res.writeHead(404).end();
  }
});
const checks = { batch: process.env.MOBILE_BATCH, references: [], rejected: [], views: {}, duplicates: Object.values(byHash).filter(f => f.length > 1) };
verifyDuplicates(checks.duplicates);
checks.history = "history/matches.json";
const pathFor = file => file ? "/" + packedName(file, inputs[file]) : null;
const uniquePaths = [...new Set(files.map(pathFor))];
if (process.env.MOBILE_BUILD) {
  const build = resolve(process.env.MOBILE_BUILD);
  const names = readdirSync(join(build, "assets")).filter(name => name.startsWith("bg3-p"));
  assert.deepEqual(names.sort(), uniquePaths.map(path => path.slice(1)).sort(), "Delivery set or filename case");
  for (const path of uniquePaths) {
    assert(assets.get(path).equals(readFileSync(join(build, "assets", path.slice(1)))), path);
  }
  checks.entry = readFileSync(join(build, "index.html"), "utf8").match(/<script[^>]+src="([^"]+)"/)?.[1];
  assert(checks.entry, "Missing mobile entry script");
}
checks.delivery = {
  sources: files.length,
  verifiedCachePaths: uniquePaths.length,
  localSources: localFiles.size,
  bg3Sources: files.length - localFiles.size,
  filled: Object.keys(fills).length,
  kinds: Object.fromEntries(Object.entries(Object.groupBy(Object.values(fills), b => b.status))
    .map(([kind, rows]) => [kind, rows.length])),
  originals: files.filter(file => originalFiles.includes(file)).length,
  png: uniquePaths.filter(path => path.endsWith(".png")).length,
  webp: uniquePaths.filter(path => path.endsWith(".webp")).length,
  totalBytes: uniquePaths.reduce((sum, name) => sum + assets.get(name).length, 0),
};
const images = {};
const label = {};
const groups = {};
function group(id, title, keys) {
  for (let i = 0; i < keys.length; i += 150) {
    const part = keys.length > 150 ? "-" + (1 + i / 150) : "";
    groups[id + part] = { title, keys: keys.slice(i, i + 150) };
  }
}
function cards(owner) {
  const key = "feature:" + owner.id;
  label[key] = owner.name;
  const keys = [key];
  for (const v of owner.variants) {
    const k = key + "#" + v.index;
    if (bindings[k].file === bindings[key].file) continue;
    label[k] = v.name;
    keys.push(k);
  }
  for (const context of Object.keys(owner.contexts ?? {})) {
    const id = key + "/" + context;
    if (context === "unicorn") label[id] = "Дух единорога";
    keys.push(id);
  }
  return keys;
}
const all = Object.keys(bindings);
const gear = json("docs/mobile/registry/gear.json");
const feats = json("docs/mobile/registry/features.json");
const actions = json("docs/mobile/registry/other-actions.json");
for (const item of gear) label["item:" + item.id] = item.name;
for (const beast of json("src/data/beasts.json")) {
  label["beast:" + beast.id] = beast.name;
  for (const attack of beast.attacks) label["beastact:" + attack.id] = attack.name;
}
for (const group of ["races", "subraces", "backgrounds"]) {
  for (const row of json("src/data/gen/" + group + ".json")) {
    label[(group === "backgrounds" ? "background:" : "race:") + row.id] = row.name;
  }
}
for (const s of json("src/data/gen/spells.json")) label["spell:" + s.id] = s.name;
for (const prefix of ["classes", "subclasses"]) {
  for (const entry of json("src/data/gen/" + prefix + ".json")) label["badge:" + entry.id] = entry.name;
}
group("motif", "Предметы · Проверенные образы", gear.filter(t => t.kind === "motif").map(t => "item:" + t.id));
const failed = failedMatches(bindings);
const gaps = all.filter(key => key.startsWith("beast:") && !bindings[key].file);
for (const item of gear) {
  const key = "item:" + item.id;
  if (!item.groupOnly && (!bindings[key].file || ["pending", "rejected"].includes(bindings[key].status))) gaps.push(key);
}
assert.deepEqual(Object.keys(failed).sort(), gaps.sort());
assert.deepEqual(gaps, []);
checks.failedMatches = failed;
group("filled", "Утверждённые предметы и облики · 81 позиция", Object.keys(fills));
group("history/trials", "Архив fa3a303 · Прежние отрицательные пробы", Object.entries(history.matches).map(([key, record]) => {
  const trial = "trial:" + key;
  assert(record.reason && inputs[record.file], key);
  bindings[trial] = { file: record.file };
  label[trial] = label[key] ?? key.slice(key.indexOf(":") + 1);
  return trial;
}));
const pairs = readFileSync(join(root, "docs/mobile/feature-icons.md"), "utf8")
  .split("### Контрольные пары при 40 px")[1].split("\n")
  .filter(line => /^\| [^|]+ \| \d+ \| \d+ \|/.test(line))
  .flatMap(line => Array.from(line.matchAll(/\[([^\]]+)\]\(https:\/\/bg3\.wiki\/wiki\/File:([^)]+)\)/g),
    m => ({ name: m[1], file: decodeURIComponent(m[2]) })));
assert.equal(pairs.length, 26);
checks.controlPairs = pairs;
group("pairs", "Тринадцать пар умений · Без подписей", pairs.map(({ file }, i) => {
  const key = "pair:" + i;
  assert(lock[file], file);
  bindings[key] = { file };
  label[key] = "";
  return key;
}));
const revised = all.filter(k => bindings[k].previousStatus && !fills[k]);
const revisions = revised.flatMap(k => {
  const old = "review:" + k;
  if (!bindings[k].previous) return [k];
  bindings[old] = { file: bindings[k].previous };
  label[old] = label[k] + " · исходное";
  return [old, k];
});
group("history/replacements", "Архив fa3a303 · Прежние сравнения", revisions);
group("replacements", "Предметы · Утверждённые замены", revised);
group("shapes", "Дикий облик · Формы и действия", all.filter(k => /^beast(act)?:/.test(k)));
group("origins", "Происхождение · Расы, подрасы и предыстории", all.filter(k => /^(race:|background:)/.test(k)));
group("badges", "Классы и подклассы", all.filter(k => k.startsWith("badge:")));
group("symbols", "Цена и эффект", all.filter(k => /^(damage:|die:|condition:)/.test(k) || bindings[k].status === "symbol"));
for (const c of json("src/data/gen/classes.json")) {
  const badges = [c, ...json("src/data/gen/subclasses.json").filter(s => s.class === c.id)].map(x => "badge:" + x.id);
  const rows = feats.filter(t => t.class === c.id && t.status !== "header");
  rows.sort((a, b) => (a.subclass ?? "").localeCompare(b.subclass ?? "") || a.role.localeCompare(b.role));
  group("class-" + c.id, c.name + " · Особенности, пассивные эффекты и варианты", [...badges, ...rows.flatMap(cards)]);
}
group("other", "Общие действия, расы и черты", actions.flatMap(cards));
group("items", "Предметы", gear.map(t => "item:" + t.id).filter(k => bindings[k].file));
group("spells", "Заклинания", all.filter(k => k.startsWith("spell:")));
const shown = new Set(Object.entries(groups).filter(([id]) => !id.startsWith("history/"))
  .flatMap(([, g]) => g.keys.map(k => bindings[k].file)));
group("also", "Другие изображения", all.filter(k => bindings[k].file && !shown.has(bindings[k].file) && shown.add(bindings[k].file)));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  const page = await browser.newPage({ viewport: phone(430), deviceScaleFactor: 1, isMobile:true, hasTouch:true });
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1"><style>
    *{box-sizing:border-box}
    body{margin:0;background:#101824;color:#fff2d7;font:13px Arial}
    h1{font:700 20px Georgia;margin:0;padding:12px 10px}
    section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px}
    article{display:flex;align-items:center;gap:6px;background:#1a2332;height:60px;padding:4px;overflow:hidden}
    img,i{width:42px;height:42px;object-fit:contain;border-radius:8px;background:#0c101a;flex-shrink:0}
    i{border:1px dashed #fa8988}
    span{overflow:hidden;height:46px;color:#eff6ff;font:12px/15px Arial;overflow-wrap:anywhere}
    b{color:#face7e;font:11px/15px Arial}
  </style><main><h1></h1><section></section></main>`);
  for (const [id, { title, keys }] of Object.entries(groups)) {
    const records = keys.map((key, index) => ({
      key, index: index + 1, name: label[key] ?? key.slice(key.indexOf(":") + 1), file: bindings[key].file,
      path: pathFor(bindings[key].file), scales: id === "filled",
    }));
    assert(records.every(r => r.file && r.path && assets.has(r.path)), id);
    const metrics = await page.evaluate(async ([title, rows]) => {
      document.querySelector("h1").textContent = title + "   ·   42 px";
      const section = document.querySelector("section");
      section.replaceChildren();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 42;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      return Promise.all(rows.map(async row => {
        const card = document.createElement("article");
        const img = document.createElement(row.path ? "img" : "i");
        const name = document.createElement("span");
        const number = document.createElement("b");
        number.textContent = row.index + " ";
        name.append(number, row.name);
        card.append(img, name);
        section.append(card);
        if (!row.path) return null;
        img.src = row.path;
        await img.decode();
        if (img.clientWidth !== 42 || img.clientHeight !== 42) throw Error(row.file);
        const width = img.naturalWidth;
        const height = img.naturalHeight;
        const scale = 42 / Math.max(width, height);
        ctx.clearRect(0, 0, 42, 42);
        ctx.drawImage(img, (42 - scale * width) / 2, (42 - scale * height) / 2, scale * width, scale * height);
        const pixels = ctx.getImageData(0, 0, 42, 42).data;
        let visible = 0, light = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 3] <= 40) continue;
          visible++;
          if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 95) light++;
        }
        const digest = await crypto.subtle.digest("SHA-256", pixels);
        const metric = { width, height, visible, light, hash42: new Uint8Array(digest).toHex() };
        if (row.scales) {
          for (const size of [40, 44, 90]) {
            // Separate canvases keep asynchronous image decodes independent.
            const c = document.createElement("canvas");
            c.width = c.height = size;
            const g = c.getContext("2d", { willReadFrequently:true });
            const factor = size / Math.max(width, height);
            g.drawImage(img, (size - factor * width) / 2, (size - factor * height) / 2, factor * width, factor * height);
            const rgba = g.getImageData(0, 0, size, size).data;
            let lit = 0;
            for (let i = 0; i < rgba.length; i += 4) {
              if (rgba[i+3] > 40 && Math.max(rgba[i], rgba[i+1], rgba[i+2]) > 95) lit++;
            }
            if (lit < 30) throw Error(row.key + " too dark at " + size);
            metric["hash" + size] = new Uint8Array(await crypto.subtle.digest("SHA-256", rgba)).toHex();
          }
        }
        return metric;
      }));
    }, [title, records]);
    const report = id.startsWith("history/") ? history : checks;
    report.views[id] = records.map(({path, scales, ...row}) => row);
    for (const [idx, metric] of metrics.entries()) {
      const file = records[idx].file;
      if (images[file]) assert.equal(metric.hash42, images[file].hash42, file);
      images[file] = { ...images[file], ...metric, original: originalFiles.includes(file) };
    }
    await page.locator("main").screenshot({ path: join(output, id + ".png"), animations: "disabled" });
  }
  assert.deepEqual(Object.keys(images).sort(), Object.keys(inputs).sort());
  for (let i = 0; i < pairs.length; i += 2) {
    assert.notEqual(images[pairs[i].file].hash42, images[pairs[i+1].file].hash42, pairs[i].name);
  }
  // At the lower limit, compare the seven original reference rows and the
  // thirteen class pairs without their captions. Only the repeated fire pair
  // is additionally viewed without colour. This is a separate inspection page.
  const control = readFileSync(join(root, "docs/mobile/icons.md"), "utf8").split("\n")
    .filter(line => line.startsWith("| ")).slice(1, 8).map(line =>
      line.split("|")[2].trim().split(", ").map(stem => {
        const matches = files.filter(file => file.startsWith(stem + "."));
        assert.equal(matches.length, 1, stem);
        return matches[0];
      }));
  assert.deepEqual(control.map(row => row.length), [2, 2, 3, 3, 2, 4, 5]);
  checks.control40 = [...control, control[1]];
  for (let i = 0; i < pairs.length; i += 2) checks.control40.push([pairs[i].file, pairs[i+1].file]);
  await page.evaluate(async rows => {
    const main = document.querySelector("main");
    main.replaceChildren();
    for (const [i, paths] of rows.entries()) {
      const row = document.createElement("article");
      row.style.cssText = "height:48px;gap:20px;padding:4px 16px;margin-bottom:2px";
      const number = document.createElement("b");
      number.textContent = String(i + 1);
      number.style.width = "20px";
      row.append(number);
      for (const path of paths) {
        const img = new Image(40, 40);
        img.style.cssText = "width:40px;height:40px";
        if (i === 7) img.style.filter = "grayscale(1)";
        img.src = path;
        await img.decode();
        row.append(img);
      }
      main.append(row);
    }
  }, checks.control40.map(row => row.map(pathFor)));
  await page.locator("main").screenshot({ path: join(output, "control-40.png") });
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><img width="42" height="42">');
  const image = page.locator("img");
  const set = src => image.evaluate((el, url) => { el.src = url; }, src);
  for (const { file, sampleKey } of samples) {
    await set(pathFor(file));
    await assertBG3(image, sampleKey);
    checks.references.push(sampleKey);
  }
  for (const [kind, src] of [
    ["fire-bolt", pathFor(bindings["spell:fire-bolt"].file)],
    ["control", "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path stroke="white" d="M0 8h16M8 0v16"/></svg>')],
    ["empty", ""],
  ]) {
    if (src) await set(src);
    else await image.evaluate(el => el.removeAttribute("src"));
    await assert.rejects(assertBG3(image, "fire"), /рисунок отличается|пустой источник/);
    checks.rejected.push(kind);
  }
  await set(pathFor(bindings["spell:fireball"].file));
  await assertBG3(image, "fire");
  checks.blank = files.filter(file => !images[file].visible);
  checks.lowContrast = files.filter(file => images[file].light < 30);
  checks.small = files.filter(file => Math.max(images[file].width, images[file].height) < 42);
  checks.samePixels = Object.values(Object.groupBy(files, file => images[file].hash42)).filter(group => group.length > 1);
  verifyDuplicates(checks.samePixels);
  const referenced = new Set(Object.values(checks.views).flat().map(row => row.file));
  assert.deepEqual([...referenced].sort(), files, "Historical candidates must not enter active sheets");
  for (const [key, record] of Object.entries(fills)) {
    const { file, reconsidered } = record;
    const metrics = images[file];
    assert(Math.max(metrics.width, metrics.height) >= 42 && metrics.visible >= 30 && metrics.light >= 30, key);
    assert.equal(metrics.hash42 === images[history.matches[key].file].hash42, !!reconsidered, key);
    Object.assign(record, deployed[file], metrics);
  }
  for (const size of [40, 42, 44, 90]) {
    const seen = new Map();
    for (const [key, record] of Object.entries(fills)) {
      const digest = record["hash" + size];
      assert.match(digest, /^[0-9a-f]{64}$/, key);
      if (seen.has(digest)) assert.equal(seen.get(digest), record.file, key + " at " + size);
      seen.set(digest, record.file);
    }
  }
  checks.filledMatches = fills;
  checks.itemReview = Object.fromEntries(gear.flatMap(item => {
    const key = "item:" + item.id;
    const b = bindings[key];
    if (!b.review && !b.previousStatus && b.status !== "pending") return [];
    return [[key, { ...b, name: item.name, groupOnly: !!item.groupOnly, criteria: item.rationale,
      evidence: Object.keys(checks.views).filter(name => checks.views[name].some(row => row.key === key || row.key === "review:" + key)) }]];
  }));
  checks.shapes = Object.fromEntries(all.filter(k => /^beast(act)?:/.test(k)).map(k => [k, bindings[k]]));
  const controls = new Set(Object.values(history.views).flat().map(row => row.file));
  history.images = Object.fromEntries([...controls].sort().map(file => [file, { ...images[file], hash: inputs[file] }]));
  save("history/matches.json", history);
  save("images.json", Object.fromEntries(files.map(file => [file, { ...images[file], ...deployed[file] }])));
  save("checks.json", checks);
  console.log({ ...checks.delivery, views: Object.keys(checks.views).length, reference: checks.references.length,
    rejected: checks.rejected.length, blank: checks.blank.length, lowContrast: checks.lowContrast.length,
    small: checks.small.length, duplicatePixels: checks.samePixels.length });
  assert(!checks.blank.length);
} finally {
  await browser.close();
  server.close();
}
