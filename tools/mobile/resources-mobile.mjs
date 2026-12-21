// Exercise the personal sheet through the same controls used in a campaign.
// MOBILE_URL may refer to the separate production-preview process.
import { phoneFrame } from "./frame.mjs";
import { phone, referencePhone } from "./viewports.mjs";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter } from "../../e2e/helpers.ts";
import { narrate } from "./narrate.mjs";

import { assetName, assetRoot, prepareImage } from "./art-source.mjs";

const target = resolve(process.env.RESOURCE_RESULTS || "test-results/mobile/resources");
await mkdir(target, { recursive: true });
const hashes = JSON.parse(await readFile(new URL("../../src/data/bg3-lock.json", import.meta.url), "utf8"));
const art = JSON.parse(await readFile(new URL("../../src/data/art-index.json",import.meta.url),"utf8"));
const server = process.env.MOBILE_URL ? null : await (await createServer({ server: { host: "127.0.0.1", open: false, port: 0, hmr:false, watch:null } })).listen();
const baseURL = process.env.MOBILE_URL ?? "http://127.0.0.1:" + server.httpServer.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const selected = process.argv.slice(2);
const career = (classId, level, subclassId = null) => ({classId, level, subclassId, hpRolls: []});
const observations = [];

async function scenario(name, profile, run, width = referencePhone.width) {
  if (selected.length && !selected.includes(name)) return;
  const viewport = phone(width);
  const { height } = viewport;
  const record = /^(RES-08-\d+|RES-09-12|warlock-02|bard-02)$/.test(name);
  const page = await browser.newPage({ baseURL, viewport,
    recordVideo: record ? {dir: target, size: viewport} : undefined,
    isMobile: true, hasTouch: true, locale: "ru-RU", reducedMotion: "reduce" });
  page.setDefaultTimeout(8500);
  page.setDefaultNavigationTimeout(25000);
  const issues = [];
  const shots = [];
  const narration = {};
  const read = async (key, selector) => {
    narration[key] = await narrate(page, undefined, selector);
    await writeFile(resolve(target, name + "-speech.json"), JSON.stringify(narration, null, 2));
    return narration[key].join(" ");
  };
  page.on("pageerror", e => issues.push(e.message));
  page.on("response", r => { if (r.status() >= 500) issues.push([r.status(), r.url()].join(" ")); });
  const bar = id => page.locator('.res-bar[data-resource="' + id + '"]').first();
  const tab = async label => {
    const button = page.locator(".bottomnav").getByRole("button", {name: label, exact: true});
    await button.tap();
    await expect(button).toHaveAttribute("aria-current", "page");
  };
  const dialog = page.getByRole("dialog").last();
  const close = async () => {
    await dialog.getByRole("banner").getByRole("button", {name: "Закрыть", exact: true}).tap();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  };
  const saved = () => page.evaluate(id => JSON.parse(localStorage.getItem("dnd-sheet-v1")).state.chars[id], profile.id);
  async function shot(tag, root = page.locator("body")) {
    const file = name + "-" + tag;
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled([...document.images].filter(x => x.loading !== "lazy").map(x => x.decode()));
    });
    await phoneFrame(page,{ path: resolve(target, file + ".png") });
    await writeFile(resolve(target, file + ".aria.txt"), await root.ariaSnapshot());
    shots.push(file + ".png");
    const overflow = await root.locator(".res-bar, .res-header, .res-summary, .res-history, .res-price, .res-portent, .res-adjust, .res-details, .power-form, .power-list, .res-scale, .res-balance, .slot-price, .slot-squares")
      .evaluateAll(els => els.filter(e => e.clientWidth && (e.scrollWidth > e.clientWidth + 2 ||
        e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).map(e => e.className));
    expect(overflow).toEqual([]);
  }
  try {
    await seedCharacter(page, profile);
    await page.locator(".bottomnav").waitFor();
    if (process.env.RESOURCE_OFFLINE === "1") {
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await page.context().setOffline(true);
      await page.reload();
      await page.locator(".bottomnav").waitFor();
    }
    expect(await page.evaluate(() => [innerWidth,innerHeight,getComputedStyle(document.documentElement).fontSize]))
      .toEqual([width,height,"16px"]);
    const btn = (name,root=page)=>root.getByRole("button",{name}).first();
    const tap = (name,root)=>btn(name,root).tap();
    const submit = async value=>{
      await expect(dialog.getByRole("heading").first()).toContainText("Физический бросок");
      await dialog.locator("input").first().fill(String(value));
      await tap(/^Подтвердить/,dialog);
    };
    const physical = async(value=true)=>{
      if (await btn(/^Скрыть$/).isVisible()) await tap(/^Скрыть$/);
      await tap(/^к20 (обычно|вручную)/);
      await dialog.getByRole("checkbox",{name:"Физические кости"}).setChecked(value);
      await tap(/^Готово/,dialog);
    };
    const next = async()=>{
      if ((await saved()).turn?.outsideTurn !== true) await tap(/^Завершить ход/);
      await tap(/^Следующий ход/);
    };
    const time = async(minutes)=>{
      await tap(/^Отдых$/);
      await dialog.locator(".rest-clock summary").tap();
      await tap(/^Учесть время без отдыха/,dialog);
      await dialog.getByLabel("Прошло минут").fill(String(minutes));
      await tap(/^Учесть время без отдыха/,dialog);
      return saved();
    };
    const rest = async(kind="short",tag)=>{
      await tap(/^Отдых$/);
      if (kind==="long") await tap(/^Продолжительный/,dialog);
      if (tag) await shot(tag+"-preview",dialog);
      await tap(kind==="long"?/^Завершить продолжительный отдых/:/^Завершить короткий отдых/,dialog);
      await expect(btn(/^Готово/,dialog)).toBeVisible();
      if (tag) await shot(tag+"-result",dialog);
      await tap(/^Готово/,dialog);
      return saved();
    };
    const reopen = async(label="Бой")=>{
      await page.reload();
      await tab(label);
      return saved();
    };
    const badge = async id=>{
      const icon=page.locator('[data-art="badge:'+id+'"]').first();
      const file=art["badge:"+id];
      await matchesAsset(icon,file);
      return file;
    };
    const result = await run({ page, profile, bar, tab, dialog, close, shot, saved, btn, tap, submit, physical, next, rest, reopen, badge, time, read });
    expect(issues).toEqual([]);
    observations.push({name, profile: profile.id, classes:profile.classes, width, height, zoom:100, shots, result});
    console.log(name, "OK", JSON.stringify(result).slice(0,250));
  } catch (e) {
    observations.push({name, profile: profile.id, issues, error: e.message.slice(0,800), shots});
    await page.screenshot({path: resolve(target, name + "-error.png")}).catch(() => {});
    await writeFile(resolve(target,name+"-error.aria.txt"),await page.locator("body").ariaSnapshot()).catch(()=>{});
    console.error(name, issues.slice(0, 2), e.message.slice(0, 700));
    process.exitCode = 1;
  } finally {
    const clip = page.video();
    await page.close();
    if (clip) {
      await clip.saveAs(resolve(target, name + ".webm"));
      await clip.delete();
      observations.at(-1).clip = name + ".webm";
    }
    await writeFile(resolve(target, name + ".json"), JSON.stringify(observations.at(-1), null, 2));
  }
}

async function matchesAsset(locator, filename) {
  const hash = hashes[filename];
  expect(hash).toBeTruthy();
  const img = locator.locator("img").first();
  await expect(img).toBeVisible();
  const actual = await img.evaluate(async node => {
    await node.decode();
    return { path: node.currentSrc, pixels: node.naturalWidth };
  });
  expect(actual.pixels).toBeGreaterThan(0);
  expect(actual.path).toContain("-" + hash.slice(0, 24));
  expect(await samePixels(img, filename)).toBe(true);
  return actual;
}

async function samePixels(img, file) {
  const path = resolve(assetRoot, assetName(file, hashes[file]));
  const bytes = await prepareImage({file, path});
  const src = "data:image/" + file.split(".").at(-1) + ";base64," + bytes.toString("base64");
  await img.scrollIntoViewIfNeeded();
  return img.evaluate(async (node, data) => {
    const expected = new Image();
    expected.src = data;
    await Promise.all([node.decode(), expected.decode()]);
    const rect = node.getBoundingClientRect();
    if (rect.right <= 0 || rect.left >= innerWidth || rect.bottom <= 0 || rect.top >= innerHeight) return false;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext("2d", {willReadFrequently:true});
    const pixels = image => {
      ctx.clearRect(0,0,48,48);
      ctx.drawImage(image,0,0,48,48);
      return ctx.getImageData(0,0,48,48).data;
    };
    const a = pixels(node), b = pixels(expected);
    return a.every((v,i) => v === b[i]);
  },src);
}
export { expect, hashes, career, scenario, matchesAsset, samePixels };

// The information target is read-only. The row opens a preview even when
// casting is forbidden, with a disabled confirmation and a specific reason.
export async function blockedSpell({page,dialog,close,saved}, name, reason, confirmMaterial=false) {
  const before = await saved();
  await page.getByRole("button",{name:"Описание. "+name,exact:true}).tap();
  await expect(dialog.getByRole("heading",{name,exact:true})).toBeVisible();
  await expect(dialog.getByRole("button",{name:/Наложить/})).toHaveCount(0);
  await close();
  await page.getByRole("button",{name:new RegExp("^"+name+" ·")}).tap();
  await expect(dialog.getByRole("heading",{name,exact:true})).toBeVisible();
  if (confirmMaterial) await dialog.getByRole("checkbox",{name:/Подтверждаю компоненты/}).check();
  const confirm=dialog.getByRole("button",{name:/^Наложить/});
  await expect(confirm).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(dialog.getByRole("contentinfo").getByRole("status")).toContainText(reason);
  expect(await saved()).toEqual(before);
}

/** Supply the physical faces to a digital-only roll in this isolated browser.
 * The regular roll, modifiers, spending and persisted state all run in the app. */
export async function faces(page,...requested) {
  await page.evaluate(queue=>{
    const original=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=out=>{
      if (!(out instanceof Uint32Array && out.length===1 && queue.length)) return original(out);
      const [d,v]=queue.shift();
      out[0]=Math.floor((v-.5)*2**32/d);
      if(!queue.length)crypto.getRandomValues=original;
      return out;
    };
  },requested);
}
/** Check every displayed damage component and the complete physical input range.
 * A flat rider must remain distinct from the critical dice of the underlying hit. */
export async function expectDamagePrompt(dialog, parts, min, max) {
  await expect(dialog.getByRole("textbox",{name:"Итог с модификаторами · "+min+"–"+max,exact:true})).toBeVisible();
  const groups=dialog.locator('[data-mechanic="effects"][data-mode="card"] [data-effect="damage"]');
  await expect(groups).toHaveCount(parts.length);
  for (const [i,[type,formula]] of parts.entries()) {
    const group=groups.nth(i);
    await expect(group).toBeVisible();
    await expect(group).toHaveAttribute("data-damage-type",type);
    await expect(group).toHaveAttribute("data-formula",formula);
    await expect(group).toContainText(formula);
  }
}

export async function finish() {
  await browser.close();
  await server?.close();
}
