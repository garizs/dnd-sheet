// Node 24+. Запуск из корня проекта после npm run data. Проверяет приложение, а не HTML-образец.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { createServer, preview } from "vite";
import { seedCharacter } from "../../e2e/helpers.ts";
import { assertBG3 } from "./reference/assert-bg3.mjs";

const mode = process.argv[2] ?? "dev";
assert.ok(["dev", "preview"].includes(mode), "Допустимы dev и preview");
assert.ok(!process.env.DND_PERSONAL_ART, "Уберите DND_PERSONAL_ART перед проверкой основного запуска");
const address = { host: "127.0.0.1", port: 0, open: false };
const failures = [];
let server, browser;
try {
  server = mode === "dev"
    ? await (await createServer({ server: address })).listen()
    : await preview({ preview: address });
  const port = server.httpServer.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  for (const wizard of [false, true]) {
    const page = await browser.newPage({
      baseURL: "http://127.0.0.1:" + port, viewport: { width: 430, height: 932 },
      isMobile: true, hasTouch: true, reducedMotion: "reduce", locale: "ru-RU",
    });
    page.setDefaultTimeout(12000);
    const name = wizard ? "Мира" : "Лев";
    const classId = wizard ? "wizard" : "monk";
    const subclassId = wizard ? "evocation" : "open-hand";
    await seedCharacter(page, {
      id: "art-" + classId, name, created: true, raceId: "human",
      base: { str: 12, dex: 16, con: 14, int: wizard ? 18 : 10, wis: 16, cha: 10 },
      classes: [{ classId, subclassId, level: 5, hpRolls: [] }],
      inventory: wizard ? [] : [
        { uid: "dag", baseId: "dagger", magicId: null, custom: null, qty: 1, equipped: true, attuned: false },
      ],
      spells: wizard ? ["fire-bolt", "fireball", "fly"].map(id => ({ id, classId, prepared: true })) : [],
    });
    const battle = page.locator(".bottomnav").getByRole("button", { name: "Бой", exact: true });
    await battle.tap();
    await page.locator('.bottomnav [aria-current="page"]').filter({ hasText: "Бой" }).first().waitFor();
    const checks = wizard
      ? [["badge:evocation", "evoke"], ["spell:fire-bolt", "Fire_Bolt"], ["spell:fireball", "fire"], ["spell:fly", "fly"]]
      : [["badge:open-hand", "palm"], ["item:dagger", "blade"], ["feature:flurry-of-blows", "blows"]];
    for (const [id, key] of checks) {
      const target = page.locator('[data-art="' + id + '"], [data-art^="' + id + '#"]').filter({ visible: true }).first();
      try {
        await target.waitFor({ timeout: 2000 });
        await assertBG3(target, key);
        console.log(mode, name, id, "OK");
      } catch (error) {
        const reason = error.name === "TimeoutError" ? "нет видимого элемента data-art" : error.message.split("\n")[0];
        failures.push([mode, name, id, reason].join(" "));
      }
    }
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
}
