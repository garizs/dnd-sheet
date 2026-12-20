// Supplement to MX-02. All six orders of the same three classes, in one
// local character list. Changes after seeding are made exclusively by touch.
import { phoneFrame } from "./frame.mjs";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expectNoGarbage, seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { hero } from "./multiclassProfiles.mjs";
import { writeLedger } from "./multiclassLedger.mjs";

const orders = ["fcw", "fwc", "cfw", "cwf", "wfc", "wcf"];
const names = ["Лина", "Веста", "Юна", "Фин", "Дан", "Кир"];
const base = { f: ["fighter", 2], c: ["cleric", 2, "life"], w: ["wizard", 3, "evocation"] };
const labels = { f: "Воин 2", c: "Жрец 2", w: "Волшебник 3" };
const badges = { f: "fighter", c: "life", w: "evocation" };
const saves = { f: ["Сила", "Телосложение"], c: ["Мудрость", "Харизма"], w: ["Интеллект", "Мудрость"] };
const source = { c: "Жрец · МДР", w: "Волшебник · ИНТ" };
const spells = { c: ["Жрец", "Направленный снаряд"], w: ["Волшебник", "Теневой клинок"] };
const jobs = orders.map((order, i) => {
  const who = hero("order-" + order, names[i], [8, 13, 13, 15, 13, 9], [...order].map(k => base[k]));
  const prep = [...order].filter(k => k !== "f");
  assert.equal(who.hp.current, { f: 52, c: 51, w: 50 }[order[0]]);
  return { order, prep, who, receipt: [i % 3, Math.floor(i / 3), 0] };
});
const root = resolve("test-results/mobile/spellart/order");
await mkdir(root, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const viewport = { width: 430, height: 932 };
const page = await browser.newPage({ baseURL: process.env.MOBILE_URL || "http://127.0.0.1:5374",
  viewport, isMobile: true, hasTouch: true, reducedMotion: "reduce", locale: "ru-RU" });
page.setDefaultTimeout(5500);
page.setDefaultNavigationTimeout(25000);
const nav = page.locator(".bottomnav");
const modal = page.getByRole("dialog").last();
const errors = watchErrors(page);
const press = (name, scope = page) => scope.getByRole("button", { name, exact: typeof name === "string" });
const tap = (name, scope) => press(name, scope).tap();
const tab = name => tap(name, nav);
const close = () => tap("Закрыть", modal);
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")).state);
const current = async () => {
  const s = await state();
  return s.chars[s.currentId];
};
const screens = [], checks = [];
const report = { status: "ошибка", engine: "Chromium " + browser.version(), viewport, screens, checks, errors,
  scope: "Три класса. Все порядки, два источника Света, положение и фильтр при возврате из карточки, общие ячейки, смена героев и повторный вход." };
async function snap(id) {
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(img => img.decode())); });
  await phoneFrame(page,{ path: resolve(root, id + ".png"), animations: "disabled" });
  await writeFile(resolve(root, id + ".aria.txt"), await page.locator("body").ariaSnapshot());
  screens.push("spellart/order/" + id + ".png");
  await expectNoGarbage(page, id);
  assert.equal(await page.locator("[data-art-error]").count(), 0);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
}
async function identify(job, spent) {
  const { who, order } = job;
  await nav.waitFor();
  const title = page.locator(".player-bar .title");
  await expect(title).toContainText(who.name);
  await expect(title).toContainText([...order].map(k => labels[k]).join(" / "));
  await expect(page.locator('.player-badge [data-art="badge:' + badges[order[0]] + '"] img')).toBeVisible();
  const saved = await current();
  assert.equal(saved.id, who.id);
  assert.deepEqual(saved.slotsUsed.slice(0, 3), spent ? job.receipt : [0, 0, 0]);
  assert.deepEqual(saved.classes, who.classes);
  assert.deepEqual(saved.spells, who.spells);
}
async function pick(job) {
  const card = press(new RegExp("^" + job.who.name + " Человек"));
  const line = await card.innerText();
  const offsets = [...job.order].map(k => line.indexOf(labels[k]));
  assert(offsets.every((n, i) => n >= 0 && (!i || n > offsets[i - 1])), line);
  await card.tap();
}
async function sources(job, spent = false) {
  const [a, b] = job.prep;
  await tab("Бой");
  await expect(press("Хиты " + job.who.hp.current + " из " + job.who.hp.current)).toBeVisible();
  const [one, two] = spent ? job.receipt : [0, 0];
  await tap(new RegExp("Ячейки I " + (4 - one) + "/4 Ячейки II " + (3 - two) + "/3 Ячейки III 2/2"));
  await expect(modal).toContainText(a === "w" ? "3 + 2 = 5" : "2 + 3 = 5");
  await expect(modal).toContainText("Жрец 2 → 2. Для изучения до I");
  await expect(modal).toContainText("Волшебник 3 → 3. Для изучения до II");
  await expect(modal).not.toContainText("Воин");
  if (!spent) {
    for (let i = 0; i < job.receipt[0]; i++) await tap("Потратить · I", modal);
    for (let i = 0; i < job.receipt[1]; i++) await tap("Потратить · II", modal);
  }
  await snap(job.order + (spent ? "-reopened" : "-shared"));
  await close();
  await expect(press(/^Свет · заговор/)).toHaveCount(1);
  await tap(/^Свет · заговор/);
  const check = async k => {
    await expect(press(source[k], modal)).toHaveAttribute("aria-pressed", "true");
    await expect(modal).toContainText("Сложность " + (k === "w" ? 14 : 13));
    await expect(modal).toContainText("Без ячейки");
  };
  await check(a);
  for (const k of [b, a, b, a, b]) {
    await tap(source[k], modal);
    await check(k);
  }
  if (!spent) await snap(job.order + "-light");
  await close();
  await identify(job, true);
}
async function catalog(job) {
  await tab("Магия");
  const order = await press(/^Добавить заклинания · /).allInnerTexts();
  assert.deepEqual(order.map(s => s.trim()), job.prep.map(k => "Добавить заклинания · " + spells[k][0]));
  await tap("Добавить заклинания · Волшебник");
  const select = modal.getByLabel("Фильтр заклинаний");
  for (const name of ["Заговоры", "II", "I", "II"]) await tap(name, modal);
  await select.selectOption("damage");
  await expect(press("III", modal)).toHaveCount(0);
  const row = press(/^Теневой клинок /, modal);
  await row.scrollIntoViewIfNeeded();
  const position = () => row.evaluate(el => ({ top: el.getBoundingClientRect().y, offset: el.closest(".sheet-body").scrollTop,
    focus: el.contains(document.activeElement) }));
  const before = await position();
  assert(before.offset > 0);
  await snap(job.order + "-catalog");
  await row.tap();
  await expect(modal).toContainText("Волшебник · ИНТ · II");
  await close();
  await expect(select).toHaveValue("damage");
  await expect(press("II", modal)).toHaveAttribute("aria-pressed", "true");
  await expect(row).toBeFocused();
  const after = await position();
  assert(Math.abs(before.offset - after.offset) <= 1 && Math.abs(before.top - after.top) <= 1);
  await snap(job.order + "-returned");
  await close();
  await tap("Добавить заклинания · Жрец");
  await expect(press("II", modal)).toHaveCount(0);
  await expect(select).toHaveValue("all");
  await modal.getByLabel("Поиск заклинаний").fill("направ");
  await tap(/^Направленный снаряд /, modal);
  await expect(modal).toContainText("Жрец · МДР · I");
  await close();
  await expect(modal.getByLabel("Поиск заклинаний")).toHaveValue("направ");
  await close();
  return { before, after };
}

async function header(job) {
  const samples = [];
  const title = page.locator(".player-bar .title");
  const line = [...job.order].map(k => labels[k]).join(" / ");
  const description = await title.getAttribute("aria-description");
  assert.deepEqual(description?.split(" / ").map(part => part.split(" (")[0]), [...job.order].map(k => labels[k]));
  for (const [width, height, scale] of [[430, 932, 100], [320, 640, 100], [320, 640, 200], [430, 932, 200]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(percent => { document.documentElement.style.fontSize = percent + "%"; window.scrollTo(0, 0); }, scale);
    await expect(title.locator("span")).toHaveText(line);
    await snap(job.order + "-" + width + "-" + scale);
    const value = await title.evaluate(el => {
      const label = el.querySelector("span");
      const range = document.createRange();
      range.selectNodeContents(label);
      const { left, top, right, bottom } = el.getBoundingClientRect();
      const neighboring = [...el.parentElement.querySelectorAll("button")].filter(b => b !== el).map(b => b.getBoundingClientRect());
      const lines = [...range.getClientRects()];
      const clipped = label.scrollWidth > label.clientWidth + 1 || label.scrollHeight > label.clientHeight + 1 ||
        lines.some(r => r.left < left - 1 || r.right > right + 1 || r.top < top - 1 || r.bottom > bottom + 1 ||
          r.left < 0 || r.right > innerWidth || r.bottom > innerHeight ||
          neighboring.some(b => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top));
      return { clipped, lines: lines.length, size: getComputedStyle(label).fontSize, titleWidth: right - left, titleHeight: bottom - top };
    });
    assert(!value.clipped, line + " · " + width + " · " + scale + "%");
    samples.push({ width, height, scale, line, description, ...value });
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  return samples;
}

try {
  await seedCharacter(page, jobs[0].who);
  await nav.waitFor();
  await page.evaluate(list => {
    const key = "dnd-sheet-v1";
    const storage = JSON.parse(localStorage.getItem(key));
    const blank = storage.state.chars[storage.state.currentId];
    storage.state.chars = Object.fromEntries(list.map((who, i) => [who.id, { ...blank, ...who, updatedAt: blank.updatedAt - i }]));
    localStorage.setItem(key, JSON.stringify(storage));
  }, jobs.map(j => j.who));
  await page.reload();
  for (const [i, job] of jobs.entries()) {
    const item = { order: job.order, who: job.who.name, classes: job.who.classes, before: [0, 0, 0] };
    checks.push(item);
    if (i) await pick(job);
    await identify(job, false);
    await expect(page.getByText(/Нужно доделать/)).toHaveCount(0);
    const known = saves[job.order[0]];
    for (const stat of ["Сила", "Ловкость", "Телосложение", "Интеллект", "Мудрость", "Харизма"]) {
      const suffix = known.includes(stat) ? " Владение" : " Без владения";
      await expect(press(new RegExp("^" + stat + " [^ ]+" + suffix + "$"))).toHaveCount(1);
    }
    item.saves = known;
    item.header = await header(job);
    await sources(job);
    item.catalog = await catalog(job);
    item.paid = (await current()).slotsUsed.slice(0, 3);
    assert.deepEqual(item.paid, job.receipt);
    await tap("К списку");
  }
  await snap("list");
  const order = () => page.locator("button.card.row").evaluateAll(es => es.map(el => el.querySelector("b").textContent));
  const first = await order();
  assert.deepEqual([...first].sort(), [...names].sort());
  for (const job of [jobs[0], jobs[5], jobs[1], jobs[4], jobs[2], jobs[3]]) {
    await pick(job);
    await identify(job, true);
    await tap("Сменить героя · " + job.who.name);
    assert.deepEqual(await order(), first);
  }
  report.list = first;
  await page.reload();
  await page.locator("button.card.row").first().waitFor();
  assert.deepEqual(await order(), first);
  await snap("list-reopened");
  for (const [i, job] of jobs.entries()) {
    await pick(job);
    await identify(job, true);
    await page.reload();
    await identify(job, true);
    checks[i].reopened = (await current()).slotsUsed.slice(0, 3);
    await sources(job, true);
    await tap("К списку");
  }
  assert.deepEqual(errors, []);
  report.status = "подтверждено";
  console.log({ orders, screens: screens.length, checks: checks.length });
} catch (e) {
  report.problem = e.message.split("\n").slice(0, 12).join("\n");
  await snap("error").catch(() => {});
  console.error(checks.at(-1)?.order, report.problem.slice(0, 430));
  process.exitCode = 1;
} finally {
  await writeFile(resolve(root, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
  await writeLedger(resolve(root, ".."));
}
