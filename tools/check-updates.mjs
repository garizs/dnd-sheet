// Run after npm run build. Use a real browser and a real service worker under the Pages subpath.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, devices, expect } from "@playwright/test";
import { preview } from "vite";

const base = "/dnd-sheet/";
const sw = readFileSync("dist/sw.js", "utf8");
const nextSW = sw.replace(/\{[^{}]*"url":"index\.html"[^{}]*\}/, JSON.stringify({ url: "index.html", revision: "next" }));
assert.notEqual(nextSW, sw);
const index = readFileSync("dist/index.html", "utf8");
let brokenArt, requests = 0, failImage = true, version = 1, failInstall = false;
const server = await preview({
  base, configFile: false, preview: { host: "127.0.0.1", port: 0 },
  plugins: [{
    name: "simulate-pages",
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url.split("?")[0].slice(base.length);
        if (path.startsWith("assets/bg3-")) {
          requests++;
          brokenArt ??= path;
          if (failImage && path === brokenArt) return res.writeHead(503).end();
        }
        if (version === 2 && path === "sw.js") {
          // Change just the HTML revision as a small subsequent deployment.
          res.setHeader("Content-Type", "application/javascript");
          return res.end(nextSW);
        }
        if (version === 2 && path === "index.html") {
          res.setHeader("Content-Type", "text/html");
          return setTimeout(() => failInstall ? res.writeHead(503).end()
            : res.end(index.replace("<body>", '<body data-updated="yes">')), 500);
        }
        next();
      });
    },
  }],
});
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const context = await browser.newContext({ ...devices["Galaxy S9+"] });
  const page = await context.newPage();
  const url = "http://127.0.0.1:" + server.httpServer.address().port + base;
  const panel = page.locator(".offline-state");
  await page.goto(url);
  await expect(panel.getByText("Установлена последняя версия")).toBeVisible({ timeout: 15000 });
  const retry = panel.getByText("Докачать рисунки");
  await expect(retry).toBeVisible({ timeout: 90000 });
  const before = requests;
  assert(before > 1);
  failImage = false;
  await retry.click();
  await expect(panel.getByText("Лист готов к игре без сети")).toBeVisible();
  assert.equal(requests, before + 1);

  await page.reload();
  await expect(panel.getByText("Установлена последняя версия")).toBeVisible();
  version = 2;
  failInstall = true;
  await panel.getByText("Проверить обновления").click();
  await expect(panel.getByText(/Не удалось/)).toBeVisible({ timeout: 15000 });
  failInstall = false;
  await panel.getByText("Проверить обновления").click();
  await expect(page.locator(".update-banner progress[value]")).toBeVisible({ timeout: 15000 });
  const apply = panel.getByText("Обновить", { exact: true });
  await expect(apply).toBeVisible({ timeout: 15000 });
  await expect(page.locator("body")).not.toHaveAttribute("data-updated", "yes");
  await page.locator(".notice button").last().click();
  await apply.click();
  await expect(page.locator("body")).toHaveAttribute("data-updated", "yes");
  await expect(panel.getByText("Лист готов к игре без сети")).toBeVisible();
  assert.equal(requests, before + 1);
  await context.setOffline(true);
  await page.reload();
  await expect(panel.getByText("Лист готов к игре без сети")).toBeVisible();
  assert(await page.evaluate(async path => (await fetch(path)).ok, brokenArt));
  console.log("Install, partial art, retry, update prompt, activation and offline reload passed.");
} finally {
  await browser?.close();
  await server.close();
}
