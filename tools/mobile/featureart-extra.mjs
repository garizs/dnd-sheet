// Supplemental phone runs after featureart-ui and featureart-pwa.
// MOBILE_URL + MOBILE_BUILD also enable byte-for-byte HTTP checks.
import { expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { run, browser, pixels } from "./featureart-play.mjs";
import { leo } from "./profiles.mjs";
import { phones, smallest } from "./viewports.mjs";
import magic from "../../src/data/gen/magicItems.json" with { type: "json" };

const batch = process.env.MOBILE_BATCH;
const stone = "ioun-stone-of-protection";
const hero = ids => ({ ...leo, inventory: ids.map(uid => ({
  uid, baseId: uid === "candle" ? uid : null, magicId: uid === "candle" ? null : uid,
  custom: null, qty: 1, equipped: false, attuned: uid === stone,
})) });
const scrolls = Object.values(magic).filter(m => m.cat === "scroll" && !m.variants.length).map(m => m.id);
expect(scrolls).toHaveLength(10);
const controls = ["portable-hole", "candle", "candle-of-invocation", ...scrolls, stone];
const samples = ["candle", "spell-scroll-2nd", stone];

const inventory = page => page.evaluate(() => {
  const { state } = JSON.parse(localStorage.getItem("dnd-sheet-v1"));
  return state.chars[state.currentId].inventory;
});

async function commands({ p, report, tap, loc, close, dialog, check, state }) {
  report.batch = batch;
  report.description = "Команды и цены в 14 карточках. Закрытие сохраняет состояние персонажа.";
  report.commands = {};
  const saved = await state();
  const initialInventory = await inventory(p);
  await tap("Вещи");
  for (const uid of controls) {
    const row = loc('[data-gear-uid="' + uid + '"]');
    await expect(row).toHaveCount(1);
    await expect(row.locator(".gear-equipped input")).toHaveCount(Number(uid === stone));
    await tap(row.locator(".game-row-main"));
    const button = dialog.locator(".sheet-footer button");
    await expect(button).toHaveCount(Number(uid === stone));
    await expect(dialog.getByRole("button", { name: /Надеть/ })).toHaveCount(0);
    if (uid === "candle") await expect(dialog.locator("[data-price=money]")).toHaveText("1 мм");
    if (uid === "candle-of-invocation") await expect(dialog.getByRole("button", { name: "Настроить", exact: true })).toBeVisible();
    if (uid === stone) {
      await expect(button).toContainText("Выпустить на орбиту");
      await expect(button.locator("[data-price=action]")).toHaveCount(1);
      await expect(button).toContainText("Вручную");
    }
    report.commands[uid] = {
      title: await dialog.locator(".sheet-title").innerText(), footer: await button.allInnerTexts(),
      prices: await dialog.locator("[data-price]").allInnerTexts(), commands: await dialog.locator("button").allInnerTexts(),
    };
    await expect(dialog.locator("[data-art-error]")).toHaveCount(0);
    await check(uid, dialog, "item:" + uid);
    await close();
  }
  expect(await state()).toEqual(saved);
  expect(await inventory(p)).toEqual(initialInventory);
}

async function shape(element, size) {
  await expect(element).toBeVisible();
  const detail = await element.evaluate(async el => {
    const image = el.querySelector("img");
    await image.decode();
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    const img = image.getBoundingClientRect();
    const visible = el.closest(".game-row-main,.sheet-title").contains(hit)
      && image.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true });
    return { key: el.dataset.art, source: image.currentSrc.split("/").at(-1), width:rect.width, height:rect.height,
      imageWidth:img.width, imageHeight:img.height, hit:hit?.className, visible, bed:getComputedStyle(el).backgroundColor };
  });
  expect(detail.visible).toBe(true);
  for (const dim of ["width", "height", "imageWidth", "imageHeight"]) expect(detail[dim]).toBe(size);
  return detail;
}

async function header(dialog, compact) {
  const sizes = await dialog.evaluate(el => {
    const body = el.querySelector(".sheet-body");
    const zone = el.querySelector(".sheet-title");
    const title = zone.querySelector("h2");
    const b = title.getBoundingClientRect();
    const c = zone.querySelector(".sheet-close").getBoundingClientRect();
    const a = zone.querySelector(".game-art").getBoundingClientRect();
    const overlaps = (u,v) => Math.min(u.right,v.right) > Math.max(u.left,v.left) && Math.min(u.bottom,v.bottom) > Math.max(u.top,v.top);
    const range = new Range();
    range.selectNodeContents(title);
    return {
      title:title.innerText, width:el.clientWidth, scale:parseFloat(getComputedStyle(document.documentElement).fontSize),
      bodyX:[getComputedStyle(body).paddingLeft, getComputedStyle(body).paddingRight], bounds:[b.x,b.right],
      lines:Array.from(range.getClientRects(),r => [Math.floor(r.x),Math.ceil(r.right)]), close:[c.width,c.height],
      artAbove:b.y >= a.bottom, closeAbove:b.y >= c.bottom, short:el.hasAttribute("data-short"),
      overlap: overlaps(a,c) || overlaps(a,b) || overlaps(c,b),
    };
  });
  const inset = compact ? "11px" : "17px";
  expect(sizes.bodyX).toEqual([inset,inset]);
  expect(sizes.overlap).toBe(false);
  expect(sizes.scale).toBe(16);
  expect(Math.min(...sizes.close)).toBeGreaterThanOrEqual(44);
  return sizes;
}

async function orbit(dialog, viewport) {
  const apply = dialog.locator(".sheet-footer button");
  await apply.scrollIntoViewIfNeeded();
  await expect(apply).toContainText("Выпустить на орбиту");
  await expect(apply.locator("[data-price=action]")).toHaveCount(1);
  const button = await apply.evaluate(el => {
    const r = el.getBoundingClientRect();
    const tap = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { x:r.x, y:r.y, width:r.width, height:r.height, right:r.right, bottom:r.bottom,
      hit:el.contains(tap), caption:el.innerText, padding:getComputedStyle(el).paddingInline };
  });
  expect(button.hit).toBe(true);
  expect(button.bottom).toBeLessThanOrEqual(viewport.height);
  expect(button.right).toBeLessThanOrEqual(viewport.width);
  expect(Math.min(button.x,button.y)).toBeGreaterThanOrEqual(0);
  expect(Math.min(button.width,button.height)).toBeGreaterThanOrEqual(44);
  return button;
}

async function sizes({ p, loc, tap, close, check, dialog, snap, report, state, decode }) {
  const compact = report.viewport.width === smallest.width;
  report.scale = 100;
  expect(p.viewportSize()).toEqual(report.viewport);
  const saved = await state();
  const initialInventory = await inventory(p);
  report.shapes = {};
  for (const theme of ["dark","light"]) {
    if (theme === "light") {
      report.actions.push("Светлая тема, повторное открытие");
      await p.evaluate(() => localStorage.setItem("dnd-sheet-appearance", JSON.stringify({ mode:"light", tint:null })));
      await p.reload();
    }
    await expect(loc("html")).toHaveAttribute("data-theme", theme);
    await tap("Вещи");
    await decode();
    for (const uid of samples) {
      const row = loc('[data-gear-uid="' + uid + '"]');
      const art = row.locator(".game-row-main > .game-art");
      await art.scrollIntoViewIfNeeded();
      await art.evaluate(el => el.scrollIntoView({ block:"center" }));
      const id = theme + "-" + uid;
      const list = await shape(art, 40);
      await check(id + "-row", row, "item:" + uid);
      await tap(row.locator(".game-row-main"));
      await decode();
      const picture = dialog.locator(".sheet-title > .game-art");
      await picture.scrollIntoViewIfNeeded();
      const card = await shape(picture, compact ? 64 : 72);
      expect(list.source).toBe(card.source);
      if (theme === "light") expect(list.source).toBe(report.shapes["dark-" + uid].list.source);
      report.shapes[id] = { theme, list, card, sizes: await header(dialog, compact) };
      await check(id + "-header", dialog, "item:" + uid);
      if (uid === stone) await snap(id + "-button", { button: await orbit(dialog,report.viewport) });
      await close();
    }
    expect(await state()).toEqual(saved);
    expect(await inventory(p)).toEqual(initialInventory);
  }
}

async function verifyHttp(base, url) {
  const output = "test-results/mobile/featureart/";
  const { entry, delivery } = JSON.parse(readFileSync(output + "checks.json", "utf8"));
  const html = readFileSync(join(base, "index.html"), "utf8");
  const css = html.match(/href="([^"]+\.css)"/)?.[1];
  const revision = process.env.MOBILE_REVISION || execFileSync("git", ["rev-parse", "HEAD"], { encoding:"utf8" }).trim();
  if (batch) expect(revision.startsWith(batch)).toBe(true);
  const names = readdirSync(join(base, "assets")).filter(f => f.startsWith("bg3-") || /\.(js|css)$/.test(f));
  const files = ["index.html", "manifest.webmanifest", "sw.js", ...names.sort().map(f => "assets/" + f)];
  const drawings = files.filter(f => f.startsWith("assets/bg3-")).length;
  expect(drawings).toBe(delivery.verifiedCachePaths);
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const hashes = {};
  let bytes = 0;
  for (const name of files) {
    const local = readFileSync(join(base, name));
    const remote = await fetch(new URL(name, url), { redirect:"error" });
    expect(remote.status, name).toBe(200);
    expect(sha(Buffer.from(await remote.arrayBuffer())), name).toBe(sha(local));
    hashes[name] = sha(local);
    if (name.startsWith("assets/bg3-")) bytes += local.length;
  }
  expect(bytes).toBe(delivery.totalBytes);
  expect(hashes[entry.slice(2)]).toBeTruthy();
  expect(hashes[css.slice(2)]).toBeTruthy();
  for (const proof of Object.values(pixels)) expect(hashes[proof.path], proof.path).toBe(proof.sha256);
  const meta = { revision, batch, entry, css, files:files.length, drawings, bytes, matched:files.length,
    scope:"SHA-256 локальных файлов и ответов HTTP. Автономный запуск сверяется отдельно в offline/availability.json." };
  writeFileSync(output + "rc-sha256.json", JSON.stringify({ ...meta, hashes }, null, 2) + "\n");
  console.log(meta);
}
try {
  await run("commands", ["GEARART-05","GEARART-06"], hero(controls), commands);
  for (const {width} of phones) await run("phone-" + width, ["GEARART-06"], hero(samples), sizes, {width});
} finally {
  await browser.close();
}
if (process.env.MOBILE_BUILD && process.env.MOBILE_URL) await verifyHttp(process.env.MOBILE_BUILD, process.env.MOBILE_URL);
