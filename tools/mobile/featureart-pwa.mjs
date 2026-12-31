// Run featureart.mjs and npx vite build --outDir test-results/mobile/featureart/build.
// Install on a phone once. Open all catalogues and check all images offline.
import { phone } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { preview } from "vite";
import { chromium, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readdir, mkdir, writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, watchErrors, expectNoOverflow } from "../../e2e/helpers.ts";
import spells from "../../src/data/gen/spells.json" with { type: "json" };
import lock from "@garizs/dnd-ui/registry/bg3-lock.json" with { type: "json" };
import { catalogArt } from "./catalog-art.mjs";
import { packedName } from "@garizs/dnd-ui/drawings";

const { index, files } = catalogArt();
const dest = resolve("test-results/mobile/featureart");
const build = process.env.MOBILE_BUILD ? resolve(process.env.MOBILE_BUILD) : resolve(dest, "build");
const out = resolve(dest, "offline");
await mkdir(out, { recursive: true });
const report = { batch: process.env.MOBILE_BATCH, viewport: phone(430), profiles: {}, rows: {}, downloads: {} };
const save = async () => writeFile(resolve(out, "availability.json"), JSON.stringify(report, null, 2) + "\n");
const contact = JSON.parse(await readFile(resolve(dest, "images.json"), "utf8"));
const checks = JSON.parse(await readFile(resolve(dest, "checks.json"), "utf8"));
expect(Object.keys(contact).sort()).toEqual(files);
const references = JSON.parse(await readFile("docs/mobile/reference/icons.json", "utf8"));
const names = await readdir(resolve(build, "assets"));
const pathFor = file => packedName(file, lock[file]);
const expected = new Set(files.map(pathFor));
// Compare exact spelling independently of case-insensitive local filesystems.
expect(names.filter(x => x.startsWith("bg3-")).sort()).toEqual([...expected].sort());
expect(new Set([...expected].map(x => x.toLowerCase())).size).toBe(expected.size);
expect(Object.keys(lock).sort()).toEqual(files);
for (const { file } of references) {
  const bytes = await readFile(resolve(build, "assets", pathFor(file)));
  expect(createHash("sha256").update(bytes).digest("hex"), file).toBe(lock[file]);
}

const shared = process.env.MOBILE_BUILD && process.env.MOBILE_URL;
const server = shared ? undefined : await preview({ build: { outDir: build }, preview: { host: "127.0.0.1", port: 0, open: false } });
const baseURL = shared || "http://127.0.0.1:" + server.httpServer.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const context = await browser.newContext({ baseURL, viewport: report.viewport, hasTouch: true, isMobile: true, reducedMotion: "reduce", locale: "ru-RU" });
const p = await context.newPage();
p.setDefaultTimeout(10000);
report.engine = "Chromium " + browser.version();
report.errors = watchErrors(p);
const observed = new Set();
const signatures = new Map();
for (const file of files) {
  expect(contact[file].hash).toBe(lock[file]);
  expect(contact[file].path).toBe("assets/" + pathFor(file));
  signatures.set(pathFor(file), contact[file]);
}

try {
  await p.goto("/");
  report.entry = await p.locator('script[type="module"][src]').first().getAttribute("src");
  const html = await readFile(resolve(build, "index.html"), "utf8");
  expect(report.entry).toBe(html.match(/<script[^>]+src="([^"]+)"/)?.[1]);
  if (checks.entry) expect(report.entry).toBe(checks.entry);
  const keys = await p.evaluate(async () => {
    await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => setTimeout(() => reject(Error("PWA timeout")), 120000))]);
    const keys = [];
    for (const key of await caches.keys()) {
      const cache = await caches.open(key);
      for (const req of await cache.keys()) keys.push(new URL(req.url).pathname.split("/").at(-1));
    }
    return keys;
  });
  report.cacheEntries = keys.length;
  expect(keys.filter(k => k.startsWith("bg3-")).sort()).toEqual([...expected].sort());
  expect((await p.reload()).fromServiceWorker()).toBe(true);
  await context.setOffline(true);
  expect((await p.reload()).fromServiceWorker()).toBe(true);
  p.on("response", response => {
    const key = new URL(response.url()).pathname.split("/").at(-1);
    if (response.fromServiceWorker() && response.ok() && expected.has(key)) observed.add(key);
  });

  // Real phone UI. The union of the nine level-20 lists contains all 477
  // spells. No fabricated spellbook or in-page test component is necessary.
  const classes = { wizard: "evocation", cleric: "life", druid: "land", paladin: "devotion",
    ranger: "hunter", bard: "lore", warlock: "fiend", sorcerer: "draconic", artificer: "alchemist" };
  for (const [classId, subclassId] of Object.entries(classes)) {
    await seedCharacter(p, {
      created: true, id: "offline-" + classId, name: "Дана", raceId: "human",
      classes: [{ classId, subclassId, level: 20, hpRolls: [] }],
      base: { str: 13, dex: 13, con: 12, int: 14, wis: 13, cha: 14 },
    });
    await p.locator(".bottomnav").getByRole("button", { name: "Магия", exact: true }).tap();
    await p.getByRole("button", { name: "Добавить заклинания", exact: true }).tap();
    const rows = p.locator('dialog[open] .game-row-main > [data-art^="spell:"]');
    await rows.first().waitFor();
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => img.decode()));
    });
    const data = await rows.evaluateAll(els => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 42;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      return Promise.all(els.map(async el => {
        const img = el.querySelector("img");
        const r = img.getBoundingClientRect();
        const w = img.naturalWidth, h = img.naturalHeight, scale = 42 / Math.max(w, h);
        ctx.clearRect(0, 0, 42, 42);
        ctx.drawImage(img, (42 - w * scale) / 2, (42 - h * scale) / 2, w * scale, h * scale);
        const pixels = ctx.getImageData(0, 0, 42, 42).data;
        const hash = await crypto.subtle.digest("SHA-256", pixels);
        return {
          key: el.dataset.art, title: el.closest(".game-row").querySelector(".game-row-title").innerText,
          src: img.currentSrc.split("/").at(-1), width: r.width, height: r.height,
          hash42: new Uint8Array(hash).toHex(),
        };
      }));
    });
    const profile = report.profiles[classId] = { subclassId, total: data.length, ids: [] };
    for (const row of data) {
      const id = row.key.slice(6);
      expect(row.title, id).toBe(spells.find(s => s.id === id).name);
      expect(row.src, id).toBe(pathFor(index[row.key]));
      expect(row.hash42, id).toBe(signatures.get(row.src).hash42);
      expect(row.width, id).toBe(42);
      expect(row.height, id).toBe(42);
      profile.ids.push(id);
      report.rows[id] ??= { ...row, file: index[row.key] };
    }
    expect(new Set(profile.ids).size).toBe(data.length);
    await expectNoOverflow(p, classId);
    // Capture only rows not documented by an earlier class. The image must be
    // unobscured and inside the sheet scrollport, not merely present in the DOM.
    let first = profile.ids.findIndex(id => !report.rows[id].shot);
    while (first !== -1) {
      const visible = await rows.evaluateAll((els, start) => {
        const body = els[0].closest(".sheet-body");
        const { top, bottom } = body.getBoundingClientRect();
        body.scrollTop += els[start].closest(".game-row").getBoundingClientRect().top - top - 6;
        const ids = [];
        for (const art of els.slice(start)) {
          const r = art.getBoundingClientRect();
          if (r.top < top || r.bottom > bottom || !art.closest(".game-row").contains(document.elementFromPoint(r.x + 15, r.y + 15))) break;
          ids.push(art.dataset.art.slice(6));
        }
        return ids;
      }, first);
      expect(visible.length, profile.ids[first]).toBeGreaterThan(0);
      const shot = classId + "-" + String(first + 1).padStart(3, "0") + ".png";
      await phoneFrame(p,{ path: resolve(out, shot) });
      for (const id of visible) report.rows[id].shot ??= shot;
      first = profile.ids.findIndex(id => !report.rows[id].shot);
    }
    console.log(classId, profile.total, Object.keys(report.rows).length);
  }
  expect(Object.keys(report.rows).sort()).toEqual(spells.map(s => s.id).sort());
  expect(new Set(Object.values(report.rows).map(s => s.src)).size).toBe(spells.length);
  await save();

  // Independent availability probe for every original path, including prices,
  // conditions and dice. Decode off-DOM. Never write anything to the player UI.
  for (let i = 0; i < expected.size; i += 60) {
    const batch = [...expected].slice(i, i + 60);
    const actual = await p.evaluate(async names => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 42;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      return Promise.all(names.map(async name => {
        const response = await fetch("/assets/" + name);
        if (!response.ok) throw Error(name + " HTTP " + response.status);
        const blob = await response.blob();
        const sha256 = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())).toHex();
        const url = URL.createObjectURL(blob);
        try {
          const img = new Image(42, 42);
          img.src = url;
          await img.decode();
          const w = img.naturalWidth, h = img.naturalHeight, scale = 42 / Math.max(w, h);
          ctx.clearRect(0, 0, 42, 42);
          ctx.drawImage(img, (42 - w * scale) / 2, (42 - h * scale) / 2, w * scale, h * scale);
          const pixels = ctx.getImageData(0, 0, 42, 42).data;
          const hash = await crypto.subtle.digest("SHA-256", pixels);
          return { name, size: blob.size, type: blob.type, hash42: new Uint8Array(hash).toHex(), sha256 };
        } finally { URL.revokeObjectURL(url); }
      }));
    }, batch);
    for (const image of actual) {
      const signature = signatures.get(image.name);
      expect(image.hash42, image.name).toBe(signature.hash42);
      expect(image.sha256, image.name).toBe(signature.sha256);
      expect(image.size, image.name).toBe(signature.bytes);
      expect(image.type).toBe(image.name.endsWith(".png") ? "image/png" : "image/webp");
      report.downloads[image.name] = image;
    }
  }
  expect([...observed].sort()).toEqual([...expected].sort());
  expect(report.errors).toEqual([]);
  report.serviceWorkerResponses = observed.size;
  report.byCategory = {};
  for (const [key, file] of Object.entries(index)) {
    const row = report.byCategory[key.split(":")[0]] ??= { decoded: 0, unmapped: 0 };
    if (file && report.downloads[pathFor(file)]) row.decoded++;
    else row.unmapped++;
  }
  expect(report.byCategory.item.unmapped).toBe(2); // Only non-selectable headings.
  expect(report.byCategory.beast.unmapped).toBe(0);
  report.filled = {};
  for (const [key, proof] of Object.entries(checks.filledMatches)) {
    const file = index[key];
    const path = pathFor(file);
    const image = report.downloads[path];
    expect(observed.has(path), key).toBe(true);
    expect([file, lock[file], image.sha256, image.hash42], key).toEqual([proof.file, proof.hash, proof.sha256, proof.hash42]);
    report.filled[key] = { file, path, sha256: image.sha256, hash42: image.hash42, source: proof.source };
  }
  expect(Object.keys(report.filled)).toHaveLength(81);
  report.status = "passed";
  console.log("All spells", Object.keys(report.rows).length, "assets", observed.size);
} catch (error) {
  report.status = "failed";
  report.error = String(error.message);
  await p.screenshot({ path: resolve(out, "failure.png") });
  throw error;
} finally {
  await save();
  await browser.close();
  await server?.close();
}
