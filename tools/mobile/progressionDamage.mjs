// MOBILE_URL=http://127.0.0.1:5374 node tools/mobile/progressionDamage.mjs [acid ...]
// One real roll per weapon and phone. Switch OS theme and Chromium vision
// emulation without replacing the roll, its formulas, the DOM or the artwork.
import { phones } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { sheetEntry, commonEntry } from "./multiclassEntry.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { expectNoGarbage, seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { packedName } from "@garizs/dnd-ui/drawings";
import { writeLedger } from "./multiclassLedger.mjs";

const baseURL = process.env.MOBILE_URL || "http://127.0.0.1:5374";
const root = resolve("test-results/mobile/spellart");
const dir = resolve(root, "DMG-05");
const script = "tools/mobile/progressionDamage.mjs";
const save = (path, data) => writeFile(path, JSON.stringify(data, null, 2) + "\n");
const read = name => readFileSync(name, "utf8");
const lock = JSON.parse(read("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json"));
const contract = read("docs/mobile/damage.md").replaceAll("\r", "");
const types = new Map([...contract.matchAll(/^\| \x60(\w+)\x60 \| ([^|]+) \| \[([^\]]+)\].*?\x60(#[\da-f]+)\x60 \/ \x60(#[\da-f]+)\x60 \| \[(D6_\w+\.png)\]/gm)]
  .map(([, id, name, icon, dark, light, die]) => [id, { id, name, icon, dark, light, die }]));
assert.equal(types.size, 13);
const all = [
  ["shortsword", "Короткий меч", "piercing"], ["scimitar", "Скимитар", "slashing"],
  ["mace", "Булава", "bludgeoning"],
];
const extras = [...types.keys()].filter(id => !all.some(weapon => weapon[2] === id));
assert.equal(extras.length, 10);
const selected = process.argv.slice(2);
for (const id of selected) assert(types.has(id), id);
const modes = [["dark", false], ["light", false], ["light", true], ["dark", true]];
const views = ["row", "card", "result", "history"];
const jobs = phones.flatMap(viewport => extras.map((extra, i) => {
  const [baseId, name, primary] = all[i % all.length];
  const key = viewport.width + "-" + extra;
  const hero = {
    id: "types-" + key, name: "Алан", raceId: "human", created: true,
    classes: [{ classId: "fighter", subclassId: null, level: 2, hpRolls: [] }],
    base: { str: 15, dex: 13, con: 14, int: 12, wis: 10, cha: 8 },
    backgroundId: "acolyte", languages: ["giant", "dwarvish", "elvish"],
    choices: { "fighter-fighting-style": ["fighter-fighting-style-defense"] },
    skills: ["athletics", "perception"], hp: { current: 20, temp: 0, maxOverride: null },
    inventory: [{ uid: key, baseId, qty: 1, magicId: null, custom: null, attuned: false, equipped: true,
      stats: { magical: true, extraDamage: [{ dice: "1d6", type: extra }] } }],
  };
  return { viewport, key, hero, baseId, name, ids: [primary, extra] };
})).filter(job => !selected.length || job.ids.some(id => selected.includes(id)));

// Recompute each damage subtotal from the rolled faces. Only the weapon
// receives STR +3. A critical doubles dice on both terms, never that bonus.
function calculate(job, damage, hit) {
  assert.equal(damage.attackId, job.key);
  assert.equal(damage.art, "item:" + job.baseId);
  assert.equal(damage.label, "Урон: " + job.name);
  assert.equal(damage.groups.length, 2);
  assert.equal(hit.contextKind, "attack");
  const count = hit.crit ? 2 : 1;
  assert.equal(damage.faces.length, count * 2);
  const terms = job.ids.map((id, i) => {
    const values = damage.faces.slice(i * count, (i + 1) * count).map(f => {
      assert(f.d === 6 && f.v >= 1 && f.v <= 6 && Number.isInteger(f.v));
      return f.v;
    });
    const flat = i ? 0 : 3;
    const total = values.reduce((n, v) => n + v, flat);
    const formula = count + "к6" + (i ? "" : " + 3");
    const type = types.get(id);
    const group = damage.groups[i];
    assert.equal(group.label, type.name);
    assert.equal(group.type, id);
    assert.equal(group.total, total);
    assert.equal(group.flat, flat);
    assert.equal(group.count, count);
    assert.equal(damage.parts[i].value, total);
    assert.equal(damage.parts[i].label, type.name + " · " + formula);
    return { id, values, flat, formula, total };
  });
  assert.equal(damage.total, terms[0].total + terms[1].total);
  return terms;
}

// Measure text runs separately so a wrapping label cannot hide the sign or
// cover the number beside it, even in a narrow history row.
async function inspect(node) {
  return node.evaluate(el => {
    const rect = r => [r.left, r.top, r.right, r.bottom].map(n => Math.round(n * 10) / 10);
    const images = [...el.querySelectorAll("[data-art] img")].map(img => ({
      id: img.closest("[data-art]").dataset.art, source: new URL(img.currentSrc).pathname.split("/").pop(),
      size: img.naturalWidth, box: rect(img.getBoundingClientRect()),
    }));
    const badge = el;
    const mode = el.closest('[data-mechanic="effects"]').dataset.mode;
    const preview = mode === "row" || mode === "card";
    const short = badge.querySelector(".play-type-label");
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const pieces = [];
    while (walker.nextNode()) {
      const text = walker.currentNode;
      if (!text.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      for (const r of range.getClientRects()) if (r.width && r.height) pieces.push({ text: text.textContent.trim(), box: rect(r) });
    }
    const rgb = getComputedStyle(badge).color.match(/\d+/g);
    return {
      id: badge.dataset.damageType, text: el.innerText.replace(/\s+/g, " ").trim(),
      label: short?.innerText ?? badge.querySelector(".item-dice-type")?.innerText ?? badge.innerText,
      title: (short ?? badge.querySelector(".item-dice-type"))?.getAttribute("aria-label"),
      formula: el.querySelector(preview ? ":scope > b" : ".mechanic-formula")?.innerText,
      amount: preview ? undefined : el.querySelector(":scope > b")?.innerText,
      mode, data: { ...el.dataset },
      color: "#" + rgb.map(n => Number(n).toString(16).padStart(2, "0")).join(""),
      pieces, images,
    };
  });
}
function brightness(rgb) {
  const s = rgb.map(c => c / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  return .2126 * s[0] + .7152 * s[1] + .0722 * s[2];
}
function contrast(pixels, viewport, record) {
  // Sample the painted background under the label. Computed body colours
  // alone do not expose a dark panel left behind in light mode.
  const label = record.pieces.find(p => p.text === record.label.trim());
  assert(label, record.text);
  const [left, top, right, bottom] = label.box;
  const colors = new Map();
  for (let y = Math.ceil(top); y < bottom; y++) for (let x = Math.ceil(left); x < right; x++) {
    const i = (y * viewport.width + x) * 3;
    const rgb = pixels.readUIntBE(i, 3);
    colors.set(rgb, (colors.get(rgb) || 0) + 1);
  }
  const bg = [...colors].sort((a, b) => b[1] - a[1])[0][0];
  const background = brightness([bg >> 16, bg >> 8 & 255, bg & 255]);
  const text = brightness([...Buffer.from(record.color.slice(1), "hex")]);
  return { bg: "#" + bg.toString(16).padStart(6, "0"), ratio: (Math.max(text, background) + .05) / (Math.min(text, background) + .05) };
}
function verify(record, expected, viewport, mode, view) {
  const t = types.get(expected.id);
  assert.equal(record.id, t.id);
  assert.equal(record.mode, view);
  assert.equal(record.data.effect, "damage");
  assert.equal(record.data.formula, expected.formula.replace(/^\+/, ""));
  assert.equal(record.data.conditional, undefined);
  assert.equal(record.title, t.name);
  assert.equal(record.color, t[mode], t.id + " · " + mode);
  if (view === "row") {
    assert(record.label === t.name || (/^.{3,}\.$/.test(record.label) && t.name.startsWith(record.label.slice(0, -1))), record.label);
  } else assert.equal(record.label.trim(), t.name);
  assert.equal(record.formula.trim(), expected.formula);
  if (view === "result" || view === "history") {
    assert.equal(Number(record.amount), expected.total);
    assert.equal(Number(record.data.total), expected.total);
  }
  const required = [["damage:" + t.id, t.icon], ["die:" + t.die.slice(0, -4), t.die]];
  for (const [id, file] of required) {
    const image = record.images.find(img => img.id === id);
    assert(image?.size && lock[file], "Нет рисунка " + id + " в " + view);
    assert.equal(image.source, packedName(file, lock[file]));
    assert(image.box[2] - image.box[0] >= 12 && image.box[3] - image.box[1] >= 12, id);
  }
  for (const { box: [x, y, right, bottom] } of [...record.pieces, ...record.images]) {
    assert(x >= 0 && y >= 0 && right <= viewport.width && bottom <= viewport.height, "Вне экрана " + record.text);
  }
  for (const image of record.images) {
    const [x, y, right, bottom] = image.box;
    for (const text of record.pieces) {
      const [a, b, c, d] = text.box;
      assert(Math.min(c, right) - Math.max(a, x) < 1 || Math.min(d, bottom) - Math.max(b, y) < 1,
        image.id + " перекрывает " + text.text);
    }
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
async function run(job) {
  const { key, hero, ids, viewport, name } = job;
  const folder = resolve(dir, key);
  await mkdir(folder, { recursive: true });
  const page = await browser.newPage({ baseURL, viewport, locale: "ru-RU", colorScheme: "dark",
    reducedMotion: "reduce", isMobile: true, hasTouch: true });
  page.setDefaultTimeout(6300);
  page.setDefaultNavigationTimeout(30000);
  const session = await page.context().newCDPSession(page);
  const modal = page.getByRole("dialog").last();
  const errors = watchErrors(page), steps = [], shots = [];
  const report = { ...job, steps, shots, errors, engine: browser.version(), status: "ошибка" };
  const state = () => page.evaluate(() => {
    const { state } = JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const { id, hp, inventory } = state.chars[state.currentId];
    return { id, hp, inventory, history: state.history };
  });
  const tap = async (text, scope = page) => {
    const node = scope.getByRole("button", { name: text, exact: typeof text === "string" }).first();
    steps.push(await node.getAttribute("aria-label") || await node.innerText());
    await node.tap();
  };
  const part = mode => '[data-mechanic="effects"][data-mode="' + mode + '"] [data-effect]';
  const visible = { row: '[data-attack="' + key + '"] [data-mechanic="row"] ' + part("row"),
    card: ".item-dice-list " + part("card"), result: part("result"), history: ".dice-history .li:first-child " + part("history") };
  const vision = type => session.send("Emulation.setEmulatedVisionDeficiency", { type });
  const capture = async (view, terms) => {
    const group = (view === "row" ? page : modal).locator(visible[view]);
    await expect(group).toHaveCount(2);
    const pair = group.first().locator("..");
    await pair.scrollIntoViewIfNeeded();
    for (const [mode, gray] of modes) {
      const tone = mode + (gray ? "-mono" : "");
      await page.emulateMedia({ colorScheme: mode });
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
      await vision(gray ? "achromatopsia" : "none");
      const width = await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, el => el.decode()));
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        return document.documentElement.scrollWidth;
      });
      const records = await Promise.all([0, 1].map(n => inspect(group.nth(n))));
      const file = view + "-" + tone + ".png";
      const screen = await phoneFrame(page,{ path: resolve(folder, file), animations: "disabled" });
      // Check the actual framebuffer. Colour-blindness emulation must affect
      // the screenshots as well as the live composited page.
      const pixels = await sharp(screen).removeAlpha().raw().toBuffer();
      let chroma = 0;
      for (let i = 0; i < pixels.length; i += 3) {
        chroma = Math.max(chroma, Math.abs(pixels[i] - pixels[i + 1]), Math.abs(pixels[i] - pixels[i + 2]));
      }
      const shot = { view, tone, file: "spellart/DMG-05/" + key + "/" + file, records, chroma };
      shots.push(shot);
      assert(gray ? chroma <= 2 : chroma > 10, "Цвет " + tone + " · " + chroma);
      assert(width <= viewport.width + 1);
      records.forEach((r, i) => verify(r, terms[i], viewport, mode, view));
      if (!gray) for (const record of records) {
        record.contrast = contrast(pixels, viewport, record);
        assert(record.contrast.ratio >= 4.5, view + " " + record.id + " · контраст " + record.contrast.ratio);
      }
      if (view === "history" || view === "result") {
        const total = modal.locator(view === "history" ? ".dice-history .li:first-child .val" : ".result-sum .total");
        shot.total = Number(await total.innerText());
        assert.equal(shot.total, report.damage.total);
        assert.deepEqual((await state()).history[0], report.damage);
      }
      await expectNoGarbage(page, key + "/" + view);
    }
    await vision("none");
    await writeFile(resolve(folder, view + ".aria.txt"), await page.locator("body").ariaSnapshot());
  };
  try {
    await seedCharacter(page, hero);
    report.entry = await sheetEntry(page);
    await tap("Меню");
    await tap("Оформление", modal);
    await tap("Система", modal);
    await tap("Готово", modal);
    await tap("Бой", page.locator(".bottomnav"));
    report.before = await state();
    assert.equal(report.before.id, hero.id);
    const before = [{ id: ids[0], formula: "1к6 + 3" }, { id: ids[1], formula: "+1к6" }];
    await capture("row", before);
    await tap("Об атаке · " + name);
    await expect(modal).toContainText("5–15");
    await capture("card", [before[0], { id: ids[1], formula: "1к6" }]);
    await tap("Закрыть", modal);
    assert.deepEqual(await state(), report.before);

    // Natural 1 is a miss. Let that action resolve and make a fresh attack on
    // the next turn. Keep real critical hits, including the doubled dice.
    for (let attempt = 0; attempt < 6; attempt++) {
      await tap(/^Атака /, page.locator('[data-attack="' + key + '"]'));
      await expect(modal.getByRole("status")).toContainText("Итог");
      const roll = (await state()).history[0];
      if (!roll.fumble) break;
      await tap("Промах", modal);
      await tap("Завершить ход");
      await tap("Следующий ход");
    }
    await tap(/^(Попал|Крит) Урон$/, modal);
    await expect(modal.locator(".result-groups")).toBeVisible();
    const stateAfter = await state();
    const [damage, hit] = stateAfter.history;
    Object.assign(report, { damage, hit });
    report.terms = calculate(job, damage, hit);
    assert.deepEqual(stateAfter.hp, report.before.hp);
    assert.deepEqual(stateAfter.inventory, report.before.inventory);
    await capture("result", report.terms);
    await tap("Готово", modal);
    steps.push("Перезагрузить сохранённый лист");
    await page.reload();
    await tap("Кубы");
    report.reopened = await state();
    assert.deepEqual(report.reopened, stateAfter);
    await expect(modal.locator(".dice-history .li").first()).toContainText(damage.dice);
    await capture("history", report.terms);
    assert.deepEqual(errors, []);
    assert.equal(shots.length, 16);
    report.status = "подтверждено";
  } catch (e) {
    report.problem = e.message.split("\n").slice(0, 10).join("\n");
    console.error(key, shots.at(-1)?.view, report.problem.slice(0, 180));
    await page.screenshot({ path: resolve(folder, "error.png") }).catch(() => {});
    await writeFile(resolve(folder, "error.aria.txt"), await page.locator("body").ariaSnapshot().catch(() => ""));
  } finally {
    await page.close();
    await save(resolve(folder, "result.json"), report);
  }
  return report;
}

try {
  const results = [];
  for (const job of jobs) results.push(await run(job));
  const failed = results.filter(r => r.status !== "подтверждено");
  console.log({ cases: results.length, failed: failed.map(r => r.key) });
  if (failed.length) process.exitCode = 1;
  if (!selected.length) {
    const records = results.map(({ key, ids, name, viewport, status, damage, terms, shots, problem, entry }) => ({
      key, ids, name, viewport, status, total: damage?.total, terms, problem, entry,
      file: "spellart/DMG-05/" + key + "/result.json", frames: shots.map(s => s.file),
    }));
    const cells = new Set();
    for (const row of results) if (row.status === "подтверждено") for (const shot of row.shots) {
      for (const r of shot.records) cells.add([row.viewport.width, r.id, shot.view, shot.tone].join("/"));
    }
    const expected = phones.length * types.size * views.length * modes.length;
    const status = !failed.length && cells.size === expected ? "подтверждено" : "ошибка";
    const report = { id: "DMG-05", status, phones, modes, script, engine: "Chromium " + browser.version(),
      entry: commonEntry(results),
      views, types: [...types.keys()], checked: cells.size, expected, records };
    await save(resolve(dir, "report.json"), report);
    await writeLedger(root);
    assert.equal(cells.size, expected);
  }
} finally {
  await browser.close();
}
