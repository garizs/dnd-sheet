// MOBILE_URL=http://127.0.0.1:5374 node tools/mobile/multiclass.mjs [MX-01 ...]
// A fresh phone and save per scenario. In MX-17 only, open the sheet's slot
// editor programmatically while the previously selected spell stays open.
import { phone } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { sheetEntry } from "./multiclassEntry.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, expectNoGarbage } from "../../e2e/helpers.ts";
import { profiles } from "./multiclassProfiles.mjs";
import { magic } from "./multiclassMagic.mjs";
import { combat } from "./multiclassCombat.mjs";
import { growth } from "./multiclassGrowth.mjs";
import { writeLedger } from "./multiclassLedger.mjs";

const scripts = { ...magic, ...combat, ...growth };
const selected = process.argv.slice(2);
const baseURL = process.env.MOBILE_URL || "http://127.0.0.1:5374";
const dest = resolve("test-results/mobile/spellart");
const jobs = Object.keys(scripts).filter(id => !selected.length || selected.includes(id) || selected.includes(id.slice(0, 5)));
for (const id of selected) if (!jobs.includes(id)) throw new Error("Unknown scenario " + id);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });

async function run(id) {
  const hero = profiles[id];
  const folder = resolve(dest, id);
  await mkdir(folder, { recursive: true });
  const save = (name, json) => writeFile(resolve(folder, name + ".json"), JSON.stringify(json, null, 2) + "\n");
  const page = await browser.newPage({ baseURL, viewport: phone(430),
    isMobile: true, hasTouch: true, reducedMotion: "reduce", locale: "ru-RU" });
  page.setDefaultTimeout(4400);
  page.setDefaultNavigationTimeout(25000);
  const issues = [], steps = [], screens = [];
  const result = { id: id.slice(0, 5), profile: id, status: "running", steps, screens, issues };
  page.on("pageerror", e => issues.push(e.message));
  page.on("response", r => { if (r.status() >= 400) issues.push(r.status() + " " + r.url().slice(0, 200)); });
  const body = page.locator("body"), dialog = page.getByRole("dialog").last();
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")).state);
  const saved = async () => { const data = await state(); return data.chars[data.currentId]; };
  const history = async () => (await state()).history;
  const button = (name, root = page) => root.getByRole("button", { name, exact: typeof name === "string" });
  const tap = async (target, root) => {
    const node = typeof target === "string" || target instanceof RegExp ? button(target, root) : target;
    steps.push((await node.getAttribute("aria-label")) || (await node.innerText()).trim().replaceAll("\n", " "));
    await node.tap();
  };
  const type = async (node, text) => {
    steps.push("Ввод «" + text + "»");
    await node.fill(text);
  };
  const close = () => tap(button("Закрыть", dialog).first());
  const tab = async name => {
    const node = button(name, page.locator(".bottomnav"));
    await tap(node);
    await expect(node).toHaveAttribute("aria-current", "page");
  };
  const turn = async () => {
    await tap("Завершить ход");
    await tap("Следующий ход");
    await expect(button("Завершить ход")).toBeVisible();
  };
  const capture = async (name, check = true) => {
    const file = String(screens.length + 1).padStart(2, "0") + "-" + name;
    const failed = await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const shown = node => {
        const b = node.getBoundingClientRect();
        return b.width && b.height && b.top < innerHeight && b.bottom > 0;
      };
      const art = [...document.querySelectorAll("[data-art]")].filter(shown);
      await Promise.allSettled(art.map(node => node.querySelector("img")?.decode()));
      return art.filter(el => el.dataset.artError || !el.querySelector("img")?.naturalWidth).map(el => el.dataset.art);
    });
    const data = await state();
    const character = data.chars[data.currentId];
    const path = resolve(folder, file + ".png");
    await phoneFrame(page,{ path, animations: "disabled" });
    await writeFile(resolve(folder, file + ".aria.txt"), await body.ariaSnapshot());
    await save(file, { character, history: data.history });
    screens.push({ name, file: file + ".png", afterStep: steps.length, failed,
      hp: character.hp.current, slotsUsed: character.slotsUsed, pactUsed: character.pactUsed,
      used: character.used, turn: character.turn, concentration: character.concentration });
    if (check) {
      expect(failed, "Missing artwork on " + name).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await expectNoGarbage(page, name);
    }
    return character;
  };
  const rest = async (kind = "short", verify) => {
    // The upper right Close button can sit directly above Rest. A separate
    // tap after reading the result is outside the double-tap guard.
    await page.waitForTimeout(300);
    await tap("Отдых");
    if (kind === "long") await tap("Продолжительный", dialog);
    const confirm = button(kind === "long" ? "Завершить продолжительный отдых" : "Завершить короткий отдых", dialog);
    await expect(confirm).toBeEnabled();
    if (verify) await verify(dialog);
    await capture(kind + "-rest");
    await tap(confirm);
    await expect(dialog.getByText("Восстановлено", { exact: true })).toBeVisible();
    await tap("Готово", dialog);
  };
  const reopen = async (name = "Бой") => {
    const original = await saved();
    steps.push("Повторное открытие сохранённого героя");
    await page.reload();
    await tab(name);
    const current = await saved();
    for (const key of ["classes", "hp", "spells", "choices", "slotsUsed", "pactUsed", "used", "concentration",
      "inventory", "turn", "vitals", "profiles", "resourceEffects", "conditions", "toggles", "pendingAttack", "pendingSpell"])
      expect(current[key], key + " after reopening").toEqual(original[key]);
    return current;
  };
  try {
    await save("result", result);
    await seedCharacter(page, hero);
    result.entry = await sheetEntry(page);
    await page.locator(".bottomnav").waitFor();
    await expect(page.getByText(/Нужно доделать/)).toHaveCount(0);
    await tab("Бой");
    await expect(button("Хиты " + hero.hp.current + " из " + hero.hp.current)).toBeVisible();
    await capture("before");
    await scripts[id]({ page, body, dialog, button, hero, saved, history, tap, type, tab, capture, close, turn, rest, steps, reopen });
    await capture("after");
    await reopen();
    await capture("reopened");
    expect(issues).toEqual([]);
    result.status = "passed";
  } catch (error) {
    result.status = "failed";
    result.error = String(error.stack || error).replaceAll(process.cwd(), ".").replaceAll(process.cwd().replaceAll("\\", "/"), ".");
    await capture("failed", false).catch(e => issues.push(e.message));
    console.error(id, result.error.slice(0, 740));
  } finally {
    await save("result", result);
    await page.close();
  }
  console.log(id, result.status, steps.length + " steps", screens.length + " screens");
  return result.status === "passed";
}

try {
  for (const id of jobs) if (!await run(id)) process.exitCode = 1;
} finally {
  await browser.close();
  await writeLedger(dest);
}
