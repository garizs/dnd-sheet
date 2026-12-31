// Run featureart.mjs first for the decoded per-source pixels, then this against
// a regular dev or preview server. Keep missing drawings distinct from test failures.
import { phone } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { chromium, expect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, watchErrors, expectNoGarbage, expectNoOverflow } from "../../e2e/helpers.ts";
import { assertBG3 } from "../../docs/mobile/reference/assert-bg3.mjs";
import hashes from "@garizs/dnd-ui/registry/bg3-lock.json" with { type: "json" };
import { packedName } from "@garizs/dnd-ui/drawings";
import { catalogArt } from "./catalog-art.mjs";

const out = resolve("test-results/mobile/featureart");
export const pixels = JSON.parse(await readFile(resolve(out, "images.json"), "utf8"));
export const { index, bindings } = catalogArt();
const baseURL = process.env.MOBILE_URL || "http://127.0.0.1:5374";
export const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const selection = process.argv.slice(2);

export async function run(name, ids, hero, fn, options = {}) {
  if (selection.length && !selection.includes(name) && !selection.some(k => ids.includes(k))) return;
  const dir = resolve(out, name);
  await mkdir(dir, { recursive: true });
  const viewport = phone(options.width || 430);
  const recording = options.record ? { recordVideo: { dir, size: viewport } } : {};
  const p = await browser.newPage({ baseURL: options.baseURL || baseURL, viewport, ...recording,
    isMobile: true, hasTouch: true, locale: "ru-RU", reducedMotion: "reduce" });
  p.setDefaultTimeout(6200);
  const report = { name, ids, batch:process.env.MOBILE_BATCH, profile: hero.name, browser: browser.version(), viewport, actions: [], observations: [], errors: watchErrors(p) };
  const loc = selector => p.locator(selector);
  const dialog = loc("dialog[open]").last();
  const tap = async target => {
    const button = typeof target === "string" ? p.getByRole("button", { name: target, exact: true }) : target;
    report.actions.push(await button.getAttribute("aria-label") || (await button.innerText()).slice(0, 100));
    await button.tap();
  };
  const close = () => tap(dialog.locator(".sheet-close"));
  // Specify only the next die in a scenario that depends on its face.
  const face = async (sides, value) => {
    report.actions.push("Грань к" + sides + " · " + value);
    await p.evaluate(([sides, value]) => {
      const original = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = values => {
        if (!(values instanceof Uint32Array) || values.length !== 1) return original(values);
        values[0] = Math.floor((value - 0.5) / sides * 2 ** 32);
        crypto.getRandomValues = original;
        return values;
      };
    }, [sides, value]);
  };
  const hold = async target => {
    report.actions.push("Удержание · " + (await target.innerText()).slice(0, 80));
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    const session = await p.context().newCDPSession(p);
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await p.waitForTimeout(530);
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
  };
  const decode = () => p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, x => x.decode()));
  });
  const state = () => p.evaluate(() => {
    const { state } = JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const { used, turn, hp, resourceHistory, slotsUsed, concentration, choices } = state.chars[state.currentId];
    return { used, turn, hp, resourceHistory, slotsUsed, concentration, choices, history: state.history.slice(0, 4) };
  });
  const snap = async (tag, extra = {}) => {
    await decode();
    await phoneFrame(p,{ path: resolve(dir, tag + ".png") });
    report.observations.push({ tag, file: tag + ".png", action: report.actions.length, state: name === "catalog" ? undefined : await state(), ...extra });
  };
  const check = async (tag, scope, key, sample) => {
    const el = scope.locator('[data-art="' + key + '"]').first();
    await expect(el).toBeVisible();
    if (sample) await assertBG3(el, sample);
    await el.scrollIntoViewIfNeeded();
    const file = index[key] ?? index[key.replace(/#0$/, "")];
    const source = packedName(file, hashes[file]);
    expect((await el.locator("img").getAttribute("src")).endsWith("/" + source)).toBe(true);
    const { width, height } = await el.boundingBox();
    const hash42 = await el.locator("img").evaluate(async img => {
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 42;
      const ctx = canvas.getContext("2d");
      const w = img.naturalWidth, h = img.naturalHeight, s = 42 / Math.max(w, h);
      ctx.drawImage(img, (42 - w*s)/2, (42 - h*s)/2, w*s, h*s);
      const hash = await crypto.subtle.digest("SHA-256", ctx.getImageData(0, 0, 42, 42).data);
      return new Uint8Array(hash).toHex();
    });
    expect(hash42, key).toBe(pixels[file].hash42);
    await snap(tag, { key, sample, fileName: file, source, width, height, hash42 });
    await expectNoOverflow(p, tag);
    await expectNoGarbage(p, tag);
  };
  try {
    await seedCharacter(p, hero);
    report.entry = await p.locator('script[type="module"][src]').first().getAttribute("src");
    if (process.env.MOBILE_BUILD) {
      const { entry } = JSON.parse(await readFile(resolve(out, "checks.json"), "utf8"));
      expect(entry).toBeTruthy();
      expect(report.entry).toBe(entry);
    }
    await fn({ p, state, loc, tap, hold, close, dialog, report, snap, check, decode, face });
    expect(report.errors).toEqual([]);
    report.status = report.gaps?.length ? "missing-art" : "passed";
    console.log(name, report.status, report.observations.length, "screens", report.gaps?.length ?? 0, "missing");
  } catch (e) {
    report.status = "failed";
    report.error = String(e.stack ?? e);
    console.error(name, report.error.slice(0, 680), report.errors.slice(0, 2));
    await p.screenshot({ path: resolve(dir, "failure.png") }).catch(() => {});
    process.exitCode = 1;
  } finally {
    const video = p.video();
    await p.close();
    if (video) {
      await video.saveAs(resolve(dir, "video.webm"));
      await video.delete();
      report.video = "video.webm";
    }
    await writeFile(resolve(dir, "observations.json"), JSON.stringify(report, null, 2) + "\n");
  }
}
