// node tools/check-art-update.mjs [standalone build]. Test the two worker lifetimes
// separately: a player can accept the new sheet while the old art queue is stalled.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, devices, expect } from "@playwright/test";
import { preview } from "vite";

const base = "/dnd-sheet/";
const dist = resolve(process.argv[2] ?? "dist");
const sw = readFileSync(resolve(dist, "sw.js"), "utf8");
const nextSW = sw.replace(/\{[^{}]*"url":"index\.html"[^{}]*\}/, JSON.stringify({ url: "index.html", revision: "second" }));
assert.notEqual(nextSW, sw);
const html = readFileSync(resolve(dist, "index.html"), "utf8");
const pending = new Set();
const stalled = new Set();
let nextVersion = false;
const resumed = new Set();
let saved;
let repeats = 0;
const server = await preview({
  base, configFile: false, preview: { host: "127.0.0.1", port: 0 }, build: { outDir: dist },
  plugins: [{
    name: "stalled-art",
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url.split("?")[0].slice(base.length);
        if (path.startsWith("assets/bg3-") && req.headers["sec-fetch-dest"] === "empty") {
          // One successful image, then block all four downloaders before the update.
          if (!saved) {
            saved = path;
            return next();
          }
          if (path === saved) repeats++;
          if (!nextVersion) {
            stalled.add(path);
            pending.add(res);
            res.once("close", () => pending.delete(res));
            return;
          }
          if (stalled.has(path)) resumed.add(path);
        }
        if (nextVersion && path === "sw.js") {
          res.setHeader("Content-Type", "application/javascript");
          return res.end(nextSW);
        }
        if (nextVersion && path === "index.html") {
          res.setHeader("Content-Type", "text/html");
          return res.end(html.replace(/<body\b/, '<body data-updated="yes"'));
        }
        next();
      });
    },
  }],
});
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ ...devices["Galaxy S9+"] });
  const url = "http://127.0.0.1:" + server.httpServer.address().port + base;
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => pending.size, { timeout: 15000 }).toBe(4);
  assert((await page.reload()).fromServiceWorker());
  nextVersion = true;
  await page.evaluate(() => navigator.serviceWorker.ready.then(r => r.update()).then(() => true));
  const update = page.getByRole("button", { name: "Обновить", exact: true }).last();
  await update.waitFor({ timeout: 15000 });
  assert.equal(pending.size, 4);
  assert.equal(resumed.size, 0);
  await Promise.all([page.waitForEvent("load", { timeout: 10000 }), update.tap()]);
  assert.equal(await page.locator("body").getAttribute("data-updated"), "yes");
  await expect.poll(() => !pending.size && resumed.size).toBe(4);
  assert.deepEqual(resumed, stalled);
  await expect.poll(() => page.evaluate(async urls => {
    const hits = await Promise.all(urls.map(url => caches.match(url, { ignoreSearch: true })));
    return hits.every(hit => hit?.ok);
  }, [saved, ...stalled])).toBe(true);
  assert.equal(repeats, 0);
  console.log("Обновление прошло без ожидания рисунков. Новый лист возобновил прерванную загрузку.");
} finally {
  for (const response of pending) response.destroy();
  await browser?.close();
  await server.close();
}
