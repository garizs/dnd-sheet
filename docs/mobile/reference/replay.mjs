// Прогон только эталонного документа. Приложение должно пройти отдельные тесты через свой интерфейс.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const destination = process.argv[2] && resolve(process.argv[2]);
if (destination) await mkdir(destination, { recursive: true });
try {
  const page = await browser.newPage({
    viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.route("https://**/*", route => route.abort());
  const el = selector => page.locator(selector).first();
  const dialog = () => page.locator("dialog[open]").last();
  const modalButton = selector => dialog().locator(selector).first().click();
  const ok = () => modalButton(".lprimary");
  const back = () => modalButton(".lclose");
  const tap = selector => el(selector).tap();
  async function show(name) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, img => img.decode()));
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name);
    assert.deepEqual(errors, []);
    if (destination) await page.screenshot({ path: resolve(destination, name + ".png") });
    console.log("reference", name);
  }
  async function hold(selector) {
    const point = await el(selector).boundingBox();
    await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(560);
    await page.mouse.up();
  }
  async function start(wizard = false) {
    await page.goto(new URL("./tonight.html", import.meta.url).href);
    await page.evaluate(() => document.fonts.ready);
    // Зафиксировать грани только в изолированной странице образца.
    await page.evaluate(() => { crypto.getRandomValues = a => a.fill(Math.floor(10.6 * 2 ** 32 / 20)); });
    if (wizard) {
      await tap(".lhead .lchoose");
      await page.locator(".lperson").filter({ hasText: "Мира" }).tap();
    }
  }
  await start();
  await show("battle");
  await hold(".lcard .lbody");
  assert.match(await dialog().innerText(), /7–27/);
  await show("blade");
  await back();
  await tap(".lcard .lbody");
  assert.match(await dialog().innerText(), /17/);
  await show("rider");
  await hold(".lrider");
  assert.match(await dialog().innerText(), /ошеломлена/);
  await show("hold");
  await back();
  assert.equal(await el(".lrider").getAttribute("aria-pressed"), "false");
  assert.match(await dialog().innerText(), /17/);
  await ok();
  await show("damage");
  await modalButton(".lsecondary");
  await tap(".lcard .lbody");
  await modalButton(".lsecondary");
  await show("bonus");
  await tap(".lblows .lbody");
  await show("move");

  await start(true);
  await show("mage");
  await tap(".lrow .la-fireball");
  await show("fire");
  await ok();
  assert.equal(await dialog().locator(".die").count(), 8);
  assert.match(await dialog().innerText(), /32/);
  assert.match(await dialog().innerText(), /16/);
  await show("fireResult");
  await modalButton(".lsecondary");
  assert.equal(await page.locator(".lbattle .lbank").last().locator(".lon").count(), 0);

  await start(true);
  await tap(".la-shield");
  await ok();
  assert.match(await el(".lhits").innerText(), /КД 18/);
  assert.equal(await page.locator(".lconc").count(), 1);
  await page.evaluate(() => scrollTo(0, 0));
  await show("protection");
  await tap(".lnext");
  assert.match(await el(".lhits").innerText(), /КД 13/);
  await tap(".ncombatbar button:last-child");
  await tap(".nspent");
  await show("rcost");
  await back();
  assert.equal(await page.locator(".lconc").count(), 1);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
