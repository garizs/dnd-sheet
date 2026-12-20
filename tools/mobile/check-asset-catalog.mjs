// node tools/mobile/check-asset-catalog.mjs
// Set MOBILE_BUILD and MOBILE_BATCH to additionally compare a production PWA.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { assetCatalog } from "./asset-catalog.mjs";
import { assetName, assetRoot, isLocalArt, prepareImage } from "./art-source.mjs";
import { packedName } from "../../src/data/art-url.ts";
import lock from "../../src/data/bg3-lock.json" with { type:"json" };
import additions from "../../src/data/mobile-art.json" with { type:"json" };

const out = resolve("test-results/mobile/asset-catalog");
const build = process.env.MOBILE_BUILD;
const entry = build && (await readFile(resolve(build,"index.html"),"utf8")).match(/<script[^>]+src="([^"]+)"/)?.[1];
const batch = process.env.MOBILE_BATCH;
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const frequency = (list, by) => Object.fromEntries(Object.entries(Object.groupBy(list, by)).map(([key, group]) => [key, group.length]));
const groupOnlyFiles = ["elemental-gem","manual-of-golems","potion-of-giant-strength","potion-of-resistance",
  "ring-of-elemental-command","ring-of-resistance"].map(id => "item:" + id);
const expected = { race:77, background:25, beast:89, beastact:25, badge:121, spell:477,
  feature:1595, resource:278, item:599, condition:16, die:61, damage:13 };
const report = { status:"running", entry, batch,
  scope:"Статическая проверка личного листа. Указаны потребители из графа импортов и правила формирования ключей. Наличие пути в коде само по себе не подтверждает посещение экрана.",
  assets:{}, files:{}, counts:{} };
await mkdir(out, { recursive:true });
try {
  if (build) assert(entry && /^[0-9a-f]{7}$/.test(batch), "Set MOBILE_BATCH and MOBILE_BUILD to the same release");
  const rows = await assetCatalog();
  const art = rows.filter(row => row.kind !== "system");
  const symbols = rows.filter(row => row.kind === "system");
  const named = art.filter(r => r.file);
  const groups = Object.groupBy(named, row => row.file);
  const keys = new Set(rows.map(row => row.key));
  assert.equal(keys.size, rows.length);
  assert.equal(art.length, 3376);
  assert.deepEqual(frequency(art, row => row.key.split(":")[0]), expected);
  assert.deepEqual(art.filter(row => !row.file).map(r => r.key).sort(),
    ["item:carpet-of-flying","item:figurine-of-wondrous-power"]);
  assert.equal(art.filter(row => row.groupOnly).length, 21);
  assert.equal(art.filter(row => row.role === "fold").length, 107);
  assert.deepEqual(Object.keys(groups).sort(), Object.keys(lock).sort());

  for (const row of rows) {
    const { key, name, file, path, kind, state, locations } = row;
    assert.match(name, /[а-яё]/iu, key);
    assert(["heading","used","indirect"].includes(state), key);
    assert(locations.length && locations.every(p => p.path && p.label && (p.line > 0 || kind === "system")), key);
    assert(!locations.some(p => p.path.startsWith("src/table/")), key);
    if (kind !== "system") {
      if (file) {
        assert.equal(path, "assets/" + packedName(file, lock[file]), key);
        const related = groups[file].map(r => r.key).filter(id => id !== key);
        assert.deepEqual(row.related, related, key);
        if (kind === "bg3" || kind === "analogue") {
          const base = "https://bg3.wiki/wiki/File:";
          assert(row.source.startsWith(base), key);
          assert.equal(decodeURIComponent(row.source.slice(base.length)), file, key);
          assert(!isLocalArt(file), key);
        } else {
          assert(["generated","external"].includes(kind) && isLocalArt(file), key);
          assert.equal(row.source, "src/assets/mobile-art/" + file, key);
        }
      } else {
        assert.equal(kind,"heading", key);
        assert.equal(state,"heading", key);
        assert(row.groupOnly && !path, key);
      }
    }
    report.assets[key] = row;
  }

  // Hash the exact files used by the source routes. These fingerprints let a
  // later check distinguish moved anchors from a different sheet revision.
  const sourcePaths = [...new Set([...rows.flatMap(row => row.locations.map(p => p.path)),
    "src/data/art.ts", "src/ui/Art.tsx", "src/ui/library/SystemSymbol.tsx", "src/ui/library/symbolRegistry.ts",
    "src/ui/library/assets.ts", "src/data/art-index.json", "src/data/bg3-lock.json",
    "src/data/art-bases.json", "src/data/mobile-art.json"])].sort();
  report.sources = Object.fromEntries(await Promise.all(sourcePaths.map(async path => [path, digest(await readFile(path))])));
  report.sourceDigest = digest(JSON.stringify(report.sources));
  if (process.env.MOBILE_SYMBOL_SUMMARY) {
    const summary = JSON.parse(await readFile(process.env.MOBILE_SYMBOL_SUMMARY, "utf8"));
    const actual = symbols.map(({key, name, source}) => [key, name, source]).sort();
    assert.deepEqual(summary.assets.map(({key, name, source}) => [key,name,source]).sort(), actual,
      "Symbol usage report and asset registry disagree");
    report.systemVerified = actual.length;
  }
  const local = resolve("src/assets/mobile-art");
  const localNames = (await readdir(local)).filter(name => /\.(png|jpe?g|webp|svg|avif|gif)$/i.test(name)).sort();
  const bg3Names = new Set(await readdir(assetRoot));
  assert.deepEqual(localNames, Object.keys(lock).filter(isLocalArt).sort());
  const onlyHeadings = [];
  const indirect = [];
  const received = new Map();
  for (const [file, hash] of Object.entries(lock)) {
    // Inspect the actual source directory. Never repair a failed check by
    // silently re-downloading a changed or missing image during this audit.
    const external = isLocalArt(file);
    const name = external ? file : assetName(file,hash);
    if (!external) assert(bg3Names.has(name), name);
    const path = join(external ? local : assetRoot, name);
    const bytes = await readFile(path);
    assert.equal(digest(bytes), hash, file);
    const meta = await sharp(bytes).metadata();
    assert.equal(meta.format, file.endsWith(".png") ? "png" : "webp", file);
    assert(meta.width && meta.height, file);
    const prepared = await prepareImage({file,path});
    const info = await sharp(prepared).metadata();
    const url = "assets/" + packedName(file, hash);
    const packedHash = digest(prepared);
    if (received.has(url)) assert.equal(received.get(url), packedHash, file);
    received.set(url, packedHash);
    if (build) assert.equal(digest(await readFile(resolve(build,url))), packedHash, file);
    const list = groups[file];
    const keyList = list.map(r => r.key);
    if (list.every(r => r.state === "heading")) onlyHeadings.push(...keyList);
    if (list.every(r => r.state !== "used") && list.some(r => r.state === "indirect")) indirect.push(...keyList);
    report.files[file] = {
      hash, width:meta.width, height:meta.height, path:url, packedHash, packedWidth:info.width, packedHeight:info.height,
      keys:keyList, use:frequency(list, r => r.state),
    };
  }
  assert.deepEqual(onlyHeadings.sort(), groupOnlyFiles, "New file with only excluded heading references");
  if (build) {
    const packed = (await readdir(resolve(build,"assets"))).filter(name => name.startsWith("bg3-")).map(name => "assets/" + name);
    assert.deepEqual(packed.sort(), [...received.keys()].sort());
  }
  const restored = art.filter(r => r.origin === "mobile-art.json");
  assert.deepEqual(restored.map(r => r.key).sort(), Object.keys(additions).sort());
  assert(restored.every(r => r.file && r.state === "used"));
  report.counts = {
    game:art.length, system:symbols.length, total:rows.length, sources:Object.keys(groups).length,
    packed:received.size, packedVerified:build ? received.size : 0,
    families:frequency(art, row => row.key.split(":")[0]), byUse:frequency(art,row => row.state),
    direct:art.filter(r => r.direct).length, checkedWithGenerator:art.filter(r => r.generates).length,
    filled:restored.length, filledKinds:frequency(restored,r => r.kind), local:localNames.length,
  };
  report.classification = {
    used:"Указана строка, карточка, эффект или общий компонент личного листа.",
    indirect:"Исходный ключ семейства с отдельными вариантами. В бою отображается выбранный вариант.",
    heading:"Служебный шаг или объединяющий заголовок. Самостоятельной строки выбора нет.",
  };
  report.onlyHeadings = onlyHeadings;
  report.onlyIndirect = indirect;
  report.unregistered = [];
  report.status = "passed";
  console.log(report.status, report.counts, { onlyHeadings, indirect });
} catch (error) {
  report.status = "failed";
  report.error = String(error);
  throw error;
} finally {
  await writeFile(resolve(out,"checks.json"), JSON.stringify(report,null,2) + "\n");
}
