// MOBILE_URL=http://127.0.0.1:5374 node tools/mobile/progressionBadges.mjs [fighter ...]
// This pass isolates the editor and the source filter. It does not claim to
// complete spell/feature choices, use every power or substitute for LevelUp.
import { phone } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { sheetEntry, commonEntry } from "./multiclassEntry.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import { expectNoGarbage, seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { packedName } from "@garizs/dnd-ui/drawings";
import { assetName, assetRoot, prepareImage } from "./art-source.mjs";
import { catalogArt } from "./catalog-art.mjs";

const baseURL = process.env.MOBILE_URL || "http://127.0.0.1:5374";
const root = "test-results/mobile/spellart";
const read = path => readFileSync(path, "utf8");
const json = (path, record) => writeFile(path, JSON.stringify(record, null, 2) + "\n");
const hash = src => createHash("sha256").update(src).digest("hex");
const bind = name => new Map(JSON.parse(read("src/data/gen/" + name + ".json")).map(v => [v.id, v]));
const classes = bind("classes"), subclasses = bind("subclasses"), features = bind("features");
const contract = read("docs/mobile/progression.md").replaceAll("\r", "");
const { index } = catalogArt();
const lock = JSON.parse(read("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json"));
const manifest = { files: Object.keys(lock).length, sha256: hash(JSON.stringify(lock)) };
const threshold = { barbarian: 3, bard: 3, cleric: 1, druid: 2, fighter: 3, monk: 3, paladin: 3,
  ranger: 3, rogue: 3, sorcerer: 1, warlock: 1, wizard: 2, artificer: 3 };
const names = ["Дорн", "Лея", "Тир", "Илия", "Алан", "Уна", "Селин", "Рей", "Кай", "Айна", "Арин", "Вера", "Нор"];
const attributes = {
  barbarian: [15, 13, 14, 8, 12, 10], bard: [8, 14, 13, 12, 10, 15],
  cleric: [13, 10, 14, 8, 15, 12], druid: [10, 13, 14, 12, 15, 8],
  fighter: [15, 13, 14, 12, 10, 8], monk: [12, 15, 13, 10, 14, 8],
  paladin: [15, 10, 13, 8, 12, 14], ranger: [12, 15, 13, 10, 14, 8],
  rogue: [10, 15, 13, 14, 12, 8], sorcerer: [8, 13, 14, 10, 12, 15],
  warlock: [8, 13, 14, 12, 10, 15], wizard: [8, 13, 14, 15, 12, 10],
  artificer: [10, 13, 14, 15, 12, 8],
};
const previousChoices = {
  bard: { "bard-starting-tools#0": ["flute", "lute", "drum"] },
  fighter: { "fighter-fighting-style": ["fighter-fighting-style-defense"] },
  monk: { "monk-starting-tools#0": ["flute"] },
  paladin: { "paladin-fighting-style": ["fighting-style-dueling"] },
  ranger: { "ranger-fighting-style": ["ranger-fighting-style-archery"],
    "favored-enemy-1-type": ["Нежить"], "natural-explorer-1-terrain-type": ["Лес"] },
  rogue: { "rogue-expertise-1": ["acrobatics", "athletics"] },
  artificer: { "artificer-starting-tools#0": ["smiths-tools"], "artificer-infuse-item": [
    "infusion-enhanced-defense", "infusion-enhanced-weapon", "infusion-returning-weapon", "infusion-mind-sharpener"] },
};
const all = Object.keys(threshold).flatMap((id, order) => {
  const block = contract.split('<a id="' + id + '"></a>')[1].split("<a id=")[0];
  const rows = [...block.matchAll(/^\| [^|]*\x60([\w-]+)\x60 \| \*\*(\d+)\*\* (.*?)(?= · \*\*| \|$)/gm)];
  assert.deepEqual(rows.map(r => r[1]).sort(), [...classes.get(id).subclasses].sort());
  return rows.map(([, sid, level, titles]) => {
    const sub = subclasses.get(sid), initial = sub.levels[0], owner = classes.get(id);
    assert.equal(sub.class, id);
    assert.equal(+level, threshold[id]);
    assert.equal(initial.level, +level);
    assert.equal(initial.features.map(k => features.get(k).name).join(", "), titles, sid);
    const before = Math.max(1, +level - 1), dwarf = sid === "battlerager", elf = sid === "bladesinging";
    const base = Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((a, i) => [a, attributes[id][i]]));
    const con = Math.floor((base.con + (dwarf ? 2 : elf ? 0 : 1) - 10) / 2);
    const hero = {
      id: "rights-" + sid, name: names[order], created: true,
      raceId: dwarf ? "dwarf" : elf ? "elf" : "human",
      subraceId: dwarf ? "hill-dwarf" : elf ? "high-elf" : null,
      base, choices: previousChoices[id] ?? {}, expertise: id === "rogue" ? previousChoices.rogue["rogue-expertise-1"] : [],
      backgroundId: "acolyte", languages: dwarf ? ["elvish", "giant"] : elf ? ["dwarvish", "giant", "orc"] : ["dwarvish", "giant", "elvish"],
      skills: owner.skillChoice.from.filter(k => !["insight", "religion"].includes(k)).slice(0, owner.skillChoice.n),
      classes: [{ classId: id, level: before, subclassId: null, hpRolls: [] }],
      hp: { current: owner.hitDie + (before - 1) * (owner.hitDie / 2 + 1) + before * (con + Number(dwarf)), temp: 0, maxOverride: null },
    };
    return { classId: id, className: owner.name, sid, name: sub.name, before, level: +level,
      first: initial.features, later: sub.levels.slice(1).flatMap(l => l.features), titles, hero };
  });
});
assert.equal(classes.size, 13);
assert.equal(all.length, 108);
assert.equal(new Set(all.map(row => row.sid)).size, subclasses.size);
assert.equal(new Set(all.map(r => lock[index["badge:" + r.sid]])).size, 108, "Повтор эмблемы подкласса");
const sel = process.argv.slice(2);
for (const term of sel) assert(all.some(r => term === r.classId || term === r.sid), term);
const jobs = all.filter(r => !sel.length || sel.includes(r.classId) || sel.includes(r.sid));
const viewport = phone(430);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });

// Match the actual bytes in the browser cache to the pinned original after the
// same lossless packing used at build time. A filename alone is insufficient.
const packed = new Map();
async function badge(page, id) {
  const key = "badge:" + id, file = index[key], digest = lock[file];
  assert(file && digest, "Нет исходника " + key);
  const img = page.locator('.player-badge [data-art="' + key + '"] img');
  await expect(img).toBeVisible();
  await expect(img).toBeInViewport({ ratio: 1 });
  const observed = await img.evaluate(async el => {
    await el.decode();
    const rect = el.getBoundingClientRect();
    const data = await (await fetch(el.currentSrc, { cache: "force-cache" })).arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", data);
    return { url: new URL(el.currentSrc).pathname, decoded: [el.naturalWidth, el.naturalHeight],
      displayed: [rect.width, rect.height], visible: Boolean(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest(".player-badge")),
      sha256: [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2, "0")).join("") };
  });
  assert(observed.url.endsWith("/assets/" + packedName(file, digest)), observed.url);
  assert(observed.visible && Math.min(...observed.decoded) > 0 && Math.min(...observed.displayed) >= 32);
  if (!packed.has(digest)) {
    const path = resolve(assetRoot, assetName(file, digest));
    assert.equal(hash(await readFile(path)), digest);
    packed.set(digest, hash(await prepareImage({ file, path })));
  }
  assert.equal(observed.sha256, packed.get(digest), key);
  return { key, file, original: digest, ...observed };
}

async function run(row) {
  const { sid, name, classId, className, hero, level, first, before, later, titles } = row;
  const dir = resolve(root, "subclasses", sid);
  await mkdir(dir, { recursive: true });
  const page = await browser.newPage({ baseURL, viewport, locale: "ru-RU",
    reducedMotion: "reduce", isMobile: true, hasTouch: true });
  page.setDefaultTimeout(5100);
  page.setDefaultNavigationTimeout(25000);
  const steps = [], frames = {}, errors = watchErrors(page);
  const result = { sid, name, classId, className, hero, before, level, first, titles, manifest,
    browser: browser.version(), viewport, steps, frames, errors, status: "ошибка" };
  const nav = page.locator(".bottomnav"), modal = page.getByRole("dialog").last();
  const button = (name, scope = page) => scope.getByRole("button", { name, exact: typeof name === "string" }).first();
  const tap = async (name, scope) => {
    const target = button(name, scope);
    steps.push((await target.getAttribute("aria-label")) || await target.innerText());
    await target.tap();
  };
  const state = () => page.evaluate(() => {
    const { state } = JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const { id, classes, hp, choices, used, slotsUsed, pactUsed } = state.chars[state.currentId];
    return { id, classes, hp, choices, used, slotsUsed, pactUsed };
  });
  const abilityRows = () => page.locator("[data-ability]").evaluateAll(es => es.map(el => {
    const passive = el.matches("button.aa-tile");
    const box = passive ? el : el.querySelector(".game-row");
    const target = passive ? el : box?.querySelector("button.game-row-main");
    const art = target?.querySelector("[data-art]");
    const bounds = target?.getBoundingClientRect();
    return {
      key: el.dataset.ability, variant: el.dataset.variant, group: el.closest("[data-group]")?.dataset.group,
      mechanic: box?.dataset.mechanic, kind: box?.dataset.kind, muted: box?.dataset.muted === "true",
      art: art?.dataset.art, file: art?.querySelector("img")?.currentSrc.split("/").at(-1),
      title: target?.querySelector(".game-row-title,b")?.innerText, text: el.innerText,
      size: bounds && [bounds.width, bounds.height], price: box?.querySelector(".game-row-price [data-price]")?.dataset.price,
      effects: [...el.querySelectorAll("[data-effect]")].map(e => ({kind: e.dataset.effect, formula: e.dataset.formula,
        type: e.dataset.damageType, mode: e.closest("[data-mechanic=effects]")?.dataset.mode})),
    };
  }));
  const capture = async (tag, id) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(i => i.decode()));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const frame = frames[tag] = { screen: "spellart/subclasses/" + sid + "/" + tag + ".png",
      state: await state(), badge: id && await badge(page, id),
      abilities: id && await abilityRows(), afterStep: steps.length };
    await phoneFrame(page,{ path: resolve(dir, tag + ".png"), animations: "disabled" });
    await writeFile(resolve(dir, tag + ".aria.txt"), await page.locator("body").ariaSnapshot());
    assert.equal(frame.state.id, hero.id);
    assert.equal(await page.locator("[data-art-error]").count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await expectNoGarbage(page, tag);
    return frame;
  };
  const filter = async selected => {
    await tap("Фильтр умений");
    const sources = modal.getByRole("combobox");
    const values = await sources.locator("option").evaluateAll(opts => opts.map(o => o.value));
    assert(values.includes(classId));
    assert.equal(values.includes(sid), selected);
    if (selected) {
      steps.push("Источник · " + name);
      await sources.selectOption(sid);
    }
    await tap("Готово", modal);
    if (selected) await expect(page.locator(".aa-line")).toContainText(name + " · " + level + " ур.");
  };
  const confirm = async tag => {
    await tap("Умения", nav);
    await filter(true);
    const frame = await capture(tag, sid);
    assert.deepEqual(frame.state.classes, [{ classId, level, subclassId: sid, hpRolls: [] }]);
    const keys = new Set(frame.abilities.map(a => a.key));
    for (const id of first) assert(keys.has(id), "Пропущено в фильтре " + id);
    for (const id of later) assert(!keys.has(id), "Преждевременный доступ " + id);
    for (const a of frame.abilities) {
      assert(a.title && a.art && a.group && features.get(a.key)?.subclass === sid, a.key);
      assert(a.size && Math.min(...a.size) >= 44, "Малая цель " + a.key);
      const file = index[a.art] ?? index[a.art.replace(/#0$/, "")];
      assert(file && lock[file], a.art);
      const owner = "feature:" + a.key;
      assert(a.art === owner || a.art.startsWith(owner + "#") ||
        a.art === "badge:" + sid && file === index[owner], "Чужая иллюстрация " + a.art);
      assert.equal(a.file, packedName(file, lock[file]), a.art);
      if (a.group === "passive") {
        assert.equal(a.mechanic, "passive", a.key);
        assert.equal(a.kind, "feature", a.key);
      } else {
        assert.equal(a.mechanic, "row", a.key);
        assert.equal(a.kind, "ability", a.key);
        assert(a.price, "Нет цены или перехода " + a.key);
      }
      for (const part of a.effects) assert.equal(part.mode, "row", a.key);
    }
    return frame;
  };

  try {
    await seedCharacter(page, hero);
    result.entry = await sheetEntry(page);
    await tap("Умения", nav);
    await filter(false);
    const prior = await capture("before", classId);
    assert.deepEqual(prior.state.classes, hero.classes);
    assert(!prior.abilities.some(a => first.includes(a.key) || later.includes(a.key)));
    assert.equal(await page.locator('[data-art="badge:' + sid + '"]').count(), 0);
    await tap("Меню");
    await tap(/Редактировать/, modal);
    const choice = page.getByRole("combobox", { name: "Подкласс · " + className, exact: true });
    if (level > 1) {
      await expect(page.getByText("Подкласс выбирается на " + level + " уровне.", { exact: true })).toBeVisible();
      assert.equal(await choice.count(), 0);
      await tap("Больше");
    }
    await expect(choice).toHaveValue("");
    if (sid === "treachery") {
      // Test-only Unearthed Arcana character. The editor must hide this
      // option until a player explicitly opts into the optional source.
      const ua = page.getByRole("checkbox", { name: "UA согласовано" });
      await expect(ua).not.toBeChecked();
      await expect(choice.locator('option[value="treachery"]')).toHaveCount(0);
      steps.push("Тестовый герой · UA согласовано");
      await ua.tap();
      await expect(ua).toBeChecked();
    }
    await choice.selectOption(sid);
    steps.push("Выбрать · " + name);
    await expect(choice).toHaveValue(sid);
    await expect(page.locator('[data-art="badge:' + sid + '"] img').first()).toBeVisible();
    assert.deepEqual(await state(), prior.state);
    await tap("Готово");
    const after = await confirm("after");
    assert.notEqual(after.badge.sha256, prior.badge.sha256, "Эмблема не изменилась");

    const key = first[0], row = page.locator('[data-ability="' + key + '"]').first();
    const target = await row.locator(".game-row-main").count() ? row.locator(".game-row-main") : row;
    const firstRow = after.abilities.find(a => a.key === key);
    const { title } = firstRow;
    steps.push("Открыть · " + title);
    // The first ability can overlap the previous filter confirmation.
    // Let the guard for an accidental second tap on that point expire.
    await page.waitForTimeout(300);
    await target.tap();
    await expect(modal).toBeVisible();
    const detail = await capture("right");
    detail.title = await modal.getByRole("heading").first().innerText();
    detail.text = await modal.innerText();
    const presentation = detail.presentation = await modal.evaluate(el => {
      const art = el.querySelector(".sheet-title [data-art]");
      return {mechanic: el.dataset.mechanic, kind: el.dataset.kind, mode: el.dataset.mode,
        art: art?.dataset.art, file: art?.querySelector("img")?.currentSrc.split("/").at(-1)};
    });
    assert.equal(presentation.mechanic, "card");
    assert.equal(presentation.kind, firstRow.kind, key);
    assert.equal(presentation.mode, firstRow.muted ? "blocked" : "read", key);
    assert.equal(presentation.art, firstRow.art, key);
    assert.equal(presentation.file, firstRow.file, key);
    assert.equal(detail.title, title);
    assert(detail.text.length > title.length + 10);
    await tap("Закрыть", modal);
    assert.deepEqual(await state(), after.state, "Открытие карточки изменило лист");
    steps.push("Перезагрузить лист");
    await page.reload();
    const reopened = await confirm("reopened");
    assert.deepEqual(reopened.state, after.state);
    assert.deepEqual(reopened.badge, after.badge);
    assert.deepEqual(reopened.abilities, after.abilities);
    assert.deepEqual(errors, []);
    result.status = "подтверждено";
  } catch (e) {
    result.problem = e.message.split("\n").slice(0, 9).join("\n");
    await page.screenshot({ path: resolve(dir, "error.png") }).catch(() => {});
    await writeFile(resolve(dir, "error.aria.txt"), await page.locator("body").ariaSnapshot().catch(() => ""));
    console.error(sid, result.problem.slice(0, 100));
  } finally {
    await page.close();
    await json(resolve(dir, "result.json"), result);
  }
  return result;
}

// The summary is a printed index of phone screenshots only. It never loads the
// sheet at a second viewport or changes the stored pictures.
async function summary(reports) {
  const records = [];
  for (const id of Object.keys(threshold)) {
    const list = reports.filter(r => r.classId === id);
    if (!list.length) continue;
    const complete = list.length === all.filter(r => r.classId === id).length && list.every(r => r.status === "подтверждено");
    const sheet = complete ? "spellart/subclasses/" + id + ".png" : null;
    const cards = [];
    for (const r of list) {
      const { sid, first, level, before, name, hero, status, frames, problem } = r;
      const evidence = ["spellart/subclasses/" + sid + "/result.json", ...Object.values(frames).map(f => f.screen)];
      if (complete) {
        const image = async tag => '<img src="data:image/png;base64,' + (await readFile("test-results/mobile/" + frames[tag].screen)).toString("base64") + '">';
        cards.push("<article><h2>" + name + " · " + before + " → " + level + "</h2><p>" + sid + "</p><div>" +
          await image("before") + await image("after") + "</div></article>");
        evidence.push(sheet);
      }
      records.push({ sid, classId: id, name, hero: hero.name, before, level, first, status, entry:r.entry,
        rows: frames.after?.abilities?.map(({key, variant, mechanic, kind}) => ({key, variant, mechanic, kind})),
        presentation: frames.right?.presentation,
        file: frames.after?.badge?.file, title: frames.right?.title, proof: evidence, problem });
    }
    if (!complete) continue;
    const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true });
    await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
      'body{background:#141721;color:white;font:14px Arial;margin:0}article{break-inside:avoid;padding:4px}' +
      'h2,p{margin:3px;font-size:15px}p{color:#e9c881}img{width:210px}div{display:flex;gap:2px}</style>' +
      '<h2>' + list[0].className + ' · до и после выбора</h2>' + cards.join(""));
    await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
    await page.screenshot({ path: "test-results/mobile/" + sheet, fullPage: true });
    await page.close();
  }
  if (!sel.length) {
    const entries = records.flatMap(r => r.rows ?? []);
    const report = { manifest, script: "tools/mobile/progressionBadges.mjs", viewport,
      entry: commonEntry(records),
      rows: entries.filter(r => r.mechanic === "row").length, passiveTiles: entries.filter(r => r.mechanic === "passive").length,
      openedCards: records.filter(r => r.presentation?.mechanic === "card").length,
      engine: "Chromium " + browser.version(), count: records.length, passed: records.filter(r => r.status === "подтверждено").length,
      scope: "Личный лист. Эмблемы, выбор в редакторе, права по источнику, все строки и пассивные плитки специализации, первая карточка и повторный вход. На уровне 1 сравнение до и после выбора на том же уровне.",
      records };
    assert.equal(manifest.sha256, hash(JSON.stringify(JSON.parse(read("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json")))), "Манифест изменён во время прогона");
    await json(resolve(root, "subclasses.json"), report);
  }
}
try {
  const reports = [];
  // Other mobile suites may run alongside this pass on the same host.
  for (const job of jobs) {
    reports.push(await run(job));
    if (reports.length % 12 === 0) console.log(reports.length + "/" + jobs.length);
  }
  await summary(reports);
  const failed = reports.filter(r => r.status !== "подтверждено").map(r => r.sid);
  console.log({ tested: reports.length, failed, manifest });
  if (failed.length) process.exitCode = 1;
} finally {
  await browser.close();
}
