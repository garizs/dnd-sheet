// MOBILE_URL=http://localhost:5174 node tools/mobile/consistency.mjs [weapon rogue fire healing pact rays wind temp] [360 430 440]
// Each route has an independent expected outcome. Missing semantics are recorded
// during the actual interaction, so an early missing marker cannot hide a later
// mismatch in the roll, the spent resource, the inventory or the history.
import { phones } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { sheetEntry, commonEntry } from "./multiclassEntry.mjs";
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, watchErrors, expectNoGarbage } from "../../e2e/helpers.ts";
import { packedName } from "../../src/data/art-url.ts";
import { leo, mira } from "./profiles.mjs";
import { hero, profiles } from "./multiclassProfiles.mjs";
import { nika, sequence } from "./martial-rogue-hero.mjs";
import { ranger, preferred } from "./equipment-cases.mjs";

const baseURL = process.env.MOBILE_URL || "http://localhost:5174";
const folder = resolve(process.env.MOBILE_FRAME_ROOT || "test-results/mobile", "consistency");
const json = async (path, data) => writeFile(path, JSON.stringify(data, null, 2) + "\n");
const modes = phones.map(p=>p.width);
const compact = s => String(s ?? "").replaceAll(/\s/g, "").replaceAll("ё", "е").toLowerCase();
const elemental = new Map([...readFileSync("docs/mobile/damage.md", "utf8")
  .matchAll(/^\| \x60(\w+)\x60 \| ([^|]+) \| \[([^\]]+)\].*?\x60(#[\da-f]+)\x60 \/ \x60(#[\da-f]+)\x60 \| \[(D6_\w+\.png)\]/gm)]
  .map(([, id, name, icon, dark, light, die]) => [id, { name, icon, dark, light, die }]));
assert.equal(elemental.size, 13);
const lock = JSON.parse(readFileSync("src/data/bg3-lock.json", "utf8"));
const artIndex = JSON.parse(readFileSync("src/data/art-index.json", "utf8"));
const asset = file => packedName(file, lock[file]);
const screens = Object.fromEntries(phones.map((p,i)=>[p.width,{...p,theme:i%2?"dark":"light"}]));
const dagger = { name: "Психический кинжал", uid: "psy", attack: 6 };
const sword = { name: "Короткий меч", uid: "blade", attack: 7 };
const battle = hero("wind", "Рада", [15, 11, 13, 9, 13, 11], [["fighter", 5, "champion", "str"]], ["longsword", "shield", "chain-mail"]);
battle.hp.current = 31;
const ren = hero("rays", "Рен", [9, 13, 13, 9, 9, 15], [["warlock", 5, "fiend", "cha"]], ["dagger", "leather-armor"]);
Object.assign(ren, { hp: { ...ren.hp, current: 28 }, concentration: "hex", concentrationSlot: 3, pactUsed: 1,
  vitals: { elapsed: 600, cast: 1, effects: [{ id: "hex", cast: 1, slot: 3, remaining: 28200,
    target: "other", targetName: "Огр", concentration: true, hexAbility: "str" }] } });
const lastPact = { ...profiles["MX-01"], pactUsed: 1, slotsUsed: [4, 3, 2, 0, 0, 0, 0, 0, 0] };

const route = {
  weapon: { fixture: leo, subject: dagger.name, run: t => weapon(t, dagger) },
  rogue: { fixture: nika(), subject: sword.name, run: t => weapon(t, sword) },
  fire: { fixture: mira, subject: "Огненный шар", run: fire },
  healing: { fixture: profiles["MX-01"], subject: "Лечащее слово", run: t => healing(t, false) },
  pact: { fixture: lastPact, subject: "Лечащее слово", run: t => healing(t, true) },
  rays: { fixture: ren, subject: "Мистический заряд", run: rays },
  wind: { fixture: battle, subject: "Второе дыхание", run: wind },
  temp: { fixture: ranger("hunter", 10, [preferred, "deft-explorer", "natures-veil"]), subject: "Неутомимый", run: temp },
};

const readDOM = element => {
  const rect = r => [r.left, r.top, r.width, r.height].map(n => Math.round(n * 10) / 10);
  const box = e => rect(e.getBoundingClientRect());
  // A closed native disclosure can retain the former layout rectangles of
  // its children. Only its summary can still be operated from this frame.
  const shown = e => e.getClientRects().length && e.checkVisibility({visibilityProperty:true})
    && !e.closest("details:not([open]) > :not(summary)");
  const list = (selector, e = element) => [...(e.matches(selector) ? [e] : []), ...e.querySelectorAll(selector)].filter(shown);
  const text = e => (e?.innerText ?? "").replace(/\s+/g, " ").trim();
  const data = e => Object.fromEntries(Object.entries(e.dataset));
  const color = e => "#" + (getComputedStyle(e).color.match(/\d+/g) ?? []).slice(0, 3)
    .map(channel => Number(channel).toString(16).padStart(2, "0")).join("");
  const arts = e => list("[data-art]", e).map(a => {
    const img = a.querySelector("img");
    return { key: a.dataset.art, file: img?.currentSrc?.split("/").at(-1), loaded: !!img?.naturalWidth, box: box(a) };
  });
  const line = e => ({ ...data(e), value: text(e), label: e.getAttribute("aria-label"), box: box(e) });
  const effects = list("[data-effect]").map(e => {
    const badge = list("[data-damage-type]", e)[0] ?? e;
    const content = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    const pieces = [];
    while (content.nextNode()) {
      const node = content.currentNode;
      if (!node.textContent.trim() || node.parentElement.closest(".sr-only")) continue;
      const r = document.createRange();
      r.selectNodeContents(node);
      for (const p of r.getClientRects()) if (p.width && p.height) pieces.push({ value: node.textContent.trim(), box: rect(p) });
    }
    const section = e.closest('[data-mechanic="effects"]');
    return { ...line(e), mode: section?.dataset.mode, type: badge.dataset.damageType,
      labels: list('[data-mechanic="damage-type"],[data-mechanic="effect-label"]', e).map(line),
      labelText: list("[aria-label]", e).map(l => l.getAttribute("aria-label")),
      tint: color(badge), arts: arts(e), pieces };
  });
  const controls = list('[data-mechanic="apply"],button.game-row-main').map(e => ({
    ...line(e), pressed: e.getAttribute("aria-pressed"), disabled: e.disabled || e.getAttribute("aria-disabled") === "true" }));
  return {
    root: line(element), arts: arts(element), effects, controls,
    modifiers: list('[data-mechanic="modifier"]').map(line),
    geometry: list('[data-mechanic="geometry"]').map(g => ({ ...line(g),
      symbols: list("[data-system-symbol]",g).map(s => s.dataset.systemSymbol),
      targets: list("svg[aria-hidden=true]",g).map(box),
      areas: list("[data-fact=area]",g).map(text),
    })),
    facts: list("[data-fact]").map(line),
    outcomes: list('[data-mechanic="outcome"]').map(line),
    prices: list('[data-mechanic="price"],[data-price]').map(e => ({ ...line(e), arts: arts(e) })),
    resources: list("[data-resource]").map(e => ({ ...line(e), arts: arts(e),
      selected: e.closest("[aria-pressed]")?.getAttribute("aria-pressed"),
      cost: e.closest('[data-mechanic="price"]')?.dataset.price })),
    rows: list('[data-mechanic="row"]').map(line),
    summaries: list('[data-mechanic="summary"]').map(line),
    overflow: document.documentElement.scrollWidth - innerWidth,
  };
};

function brief(c) {
  const { hp, turn, inventory, slotsUsed, pactUsed, concentration, used, resourceHistory, pendingAttack, pendingSpell } = c;
  return { hp, turn, inventory, slotsUsed, pactUsed, concentration, used, resourceHistory, pendingAttack, pendingSpell };
}

async function run(name, width, browser) {
  const spec = route[name];
  const { height, theme } = screens[width];
  const id = name + "-" + width;
  const dest = resolve(folder, id);
  await mkdir(dest, { recursive: true });
  const page = await browser.newPage({ baseURL, viewport: { width, height }, hasTouch: true,
    isMobile: true, locale: "ru-RU", reducedMotion: "reduce", colorScheme: theme });
  page.setDefaultTimeout(4200);
  page.setDefaultNavigationTimeout(24000);
  const shots = [], steps = [], differences = [], errors = watchErrors(page);
  const report = { id, name, hero: spec.fixture.name, subject: spec.subject, width, height, theme,
    engine: "Chromium " + browser.version(), steps, shots, differences, errors, status: "ошибка" };
  const modal = page.getByRole("dialog").last();
  const state = async () => page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("dnd-sheet-v1")).state;
    return { c: data.chars[data.currentId], history: data.history };
  });
  const btn = (title, root = page) => root.getByRole("button", { name: title, exact: typeof title === "string" });
  const tap = async (title, root) => {
    const node = typeof title === "string" || title instanceof RegExp ? btn(title, root) : title;
    const label = await node.getAttribute("aria-label") || await node.innerText();
    steps.push("Нажать «" + label.replace(/\s+/g, " ").trim() + "»");
    await node.tap();
  };
  const close = async () => {
    await tap(btn("Закрыть", modal).first());
    await page.waitForTimeout(300);
  };
  const tab = async title => {
    const b = btn(title, page.locator(".bottomnav"));
    await tap(b);
    await expect(b).toHaveAttribute("aria-current", "page");
  };
  const next = async () => {
    await tap("Завершить ход");
    await tap("Следующий ход");
    await expect(btn("Завершить ход")).toBeVisible();
  };
  const dice = async (...values) => {
    steps.push("Заданы грани " + values.map(([face, d]) => "к" + d + " = " + face).join(", "));
    await sequence({ page }, values);
  };
  const snap = async (tag, node = modal, expected = {}) => {
    await expect(node).toBeVisible();
    if (node !== modal) await node.scrollIntoViewIfNeeded();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled(Array.from(document.images, el => el.decode()));
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    const snapshot = await node.evaluate(readDOM);
    const { c, history } = await state();
    const file = String(shots.length + 1).padStart(2, "0") + "-" + tag;
    const aria = await node.ariaSnapshot();
    const frame = { tag, after: steps.length, screenshot: "consistency/" + id + "/" + file + ".png", aria,
      ...snapshot, expected, state: brief(c), history };
    shots.push(frame);
    await phoneFrame(page,{ path: resolve(dest, file + ".png"), animations: "disabled" });
    await expectNoGarbage(page, tag);
    return frame;
  };
  const done = async () => {
    // On a small screen the new Done button can occupy the same pixels as
    // the just-confirmed action. Distinguish reading it from a double tap.
    await page.waitForTimeout(300);
    await tap("Готово", modal);
    await expect(modal).toHaveCount(0);
    await page.waitForTimeout(300);
  };
  const history = async entries => {
    const prior = await state();
    steps.push("Повторно открыть сохранённого героя");
    await page.reload();
    await tap("Кубы");
    const list = modal.locator('[data-mechanic="history"]');
    for (const [index, parts] of entries) {
      const before = prior.history[index];
      const row = list.nth(index);
      await expect(row.locator(".val")).toHaveText(String(before.total));
      await snap("history-" + index, row, { parts, mode: "history", from: before.label, source: before.subtitle, total: before.total });
    }
    const restored = await state();
    assert.deepEqual(restored.history, prior.history);
    assert.deepEqual(brief(restored.c), brief(prior.c));
  };
  const result = async (label, total, parts, n) => {
    await expect(modal.locator(".result-sum .total")).toHaveText(String(total));
    const frame = await snap(label, modal, { parts, mode: "result", total });
    assert.equal(frame.history.length, n);
    const roll = frame.history[0];
    assert.equal(roll.total, total);
    assert.equal(roll.faces.reduce((sum, face) => sum + face.v, 0) + parts.reduce((sum, p) => sum + (p.mod ?? 0), 0), total);
    if (parts.length > 1) assert.deepEqual(roll.groups.map(g => g.total), parts.map(p => p.total));
    return frame;
  };
  const unchanged = async before => {
    const after = await state();
    assert.deepEqual(brief(after.c), brief(before.c));
    assert.deepEqual(after.history, before.history);
  };
  const t = { page, modal, steps, state, tap, btn, close, tab, next, dice, snap, done, result, history, unchanged };
  try {
    await seedCharacter(page, spec.fixture);
    report.entry = await sheetEntry(page);
    await tap("Меню");
    await tap("Оформление", modal);
    await tap("Система", modal);
    await tap("Готово", modal);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await spec.run(t);
    report.completed = true;
  } catch (error) {
    report.problem = String(error.stack ?? error).replaceAll(process.cwd(), ".").replaceAll(process.cwd().replaceAll("\\", "/"), ".").slice(0, 1300);
    await page.screenshot({ path: resolve(dest, "failure.png") }).catch(() => {});
    await writeFile(resolve(dest, "failure.aria.txt"), await page.locator("body").ariaSnapshot().catch(() => ""));
  } finally {
    await page.close();
  }
  inspect(report);
  await json(resolve(dest, "result.json"), report);
  console.log(id, report.status, shots.length, report.problem?.slice(0, 130) ?? "", differences.length, errors.length);
  return report;
}
const effect = (type, formula, total, mod = 0, times = 1) => ({
  kind: type === "heal" ? "heal" : "damage", type: type === "heal" ? undefined : type, formula, times, mod, total,
});
const rowSpec = (kind, parts, extra) => ({ mode: "row", kind, parts, ...extra });
const cardSpec = (parts, extra) => ({ mode: "card", parts, ...extra });
const hitChoice = total => ({mode: "result", total, choosing: true});
const rider = (name, part, active) => rowSpec("ability", [part], { option: name, active });


async function weapon(t, w) {
  const { page, tab, tap, modal, snap, state, unchanged, result } = t;
  const isRogue = w === sword;
  const main = effect("piercing", isRogue ? "1к6 + 4" : "1к6 + 3", 7, isRogue ? 4 : 3);
  const extra = effect(isRogue ? "piercing" : "psychic", "3к6", 12);
  const ready = isRogue ? [main] : [main, extra];
  const bag = isRogue ? [effect("piercing", "1к6")] : [effect("piercing", "1к4"), extra];
  await tab("Вещи");
  const before = await state();
  const item = page.locator('[data-gear-uid="' + w.uid + '"] .game-row').first();
  await snap("inventory", item, rowSpec("weapon", bag, { equipment: true }));
  await tap(item.locator(".game-row-main"));
  await snap("item", modal, cardSpec(ready, { equipment: true }));
  await t.close();
  await tab("Бой");
  const line = page.locator('[data-attack="' + w.uid + '"] .game-row').first();
  await snap("attack", line, rowSpec("weapon", ready, { hit: w.attack, equipment: true }));
  await tap("Об атаке · " + w.name);
  await snap("read", modal, cardSpec(ready, { equipment: true }));
  await t.close();
  await unchanged(before);
  if (isRogue) {
    await tap(page.locator(".mode-btn").first());
    await tap("С преимуществом", modal);
    await t.dice([8, 20], [13, 20]);
  } else await t.dice([14, 20]);
  await tap(line.locator(".game-row-main"));
  await expect(modal.locator(".result-sum .total")).toHaveText("20");
  const attack = await snap("hit-choice", modal, hitChoice(20));
  assert.equal(attack.history.length, 1);
  if (isRogue) {
    const add = modal.locator(".game-row").filter({ hasText: "Скрытая атака" }).first();
    await snap("optional", add, rider("Скрытая атака", extra, false));
    await tap(add.locator(".game-row-main"));
    await modal.locator(".aa-inline input").fill("Орк");
    const chosen = await snap("chosen", modal, hitChoice(20));
    await snap("selected", add, rider("Скрытая атака", extra, true));
    assert.equal(chosen.state.turn?.once?.["sneak-attack"] ?? 0, 0);
    assert.deepEqual(chosen.history, attack.history);
    await t.dice([3, 6], [4, 6], [6, 6], [2, 6]);
  } else await t.dice([4, 6], [4, 6], [4, 6], [4, 6]);
  const confirm = modal.locator("button.hit");
  await confirm.scrollIntoViewIfNeeded();
  const b = await confirm.boundingBox();
  const hit = () => page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  t.steps.push("Дважды коснуться «Попал» в одной точке");
  await hit();
  await hit();
  const rolled = [main, extra];
  const after = await result("damage", 19, rolled, 2);
  assert.equal(after.state.turn.attacks, 1);
  if (isRogue) assert.equal(after.state.turn.once["sneak-attack"], 1);
  assert.deepEqual(after.state.inventory, before.c.inventory);
  assert.deepEqual(after.state.hp, before.c.hp);
  await t.done();
  await t.history([[0, rolled]]);
}

const spell = (t, key) => t.page.locator('[data-spell-level] .game-row').filter({
  has: t.page.locator('[data-art="spell:' + key + '"]'),
}).first();

async function fire(t) {
  const { modal, tap, snap } = t;
  const parts = [effect("fire", "8к6", 27)];
  await t.tab("Бой");
  await tap("III");
  const start = await t.state();
  const line = spell(t, "fireball");
  await snap("combat", line, rowSpec("spell", parts, { save: 15 }));
  await tap(line.locator(".game-row-main"));
  await snap("confirm", modal, cardSpec(parts, { save: 15, confirm: true, price: { source: "ordinary", level: 3 } }));
  await t.close();
  await t.unchanged(start);
  await tap(line.locator(".game-row-main"));
  await t.dice(...[6, 5, 4, 3, 3, 2, 2, 2].map(n => [n, 6]));
  await tap(/^Наложить и бросить 8к6/, modal);
  const cast = await t.result("damage", 27, parts, 1);
  assert.match(cast.history[0].verdict, /13/);
  await expect(modal).toContainText(/При успехе.*13/);
  assert.equal(cast.state.turn.action, "Огненный шар");
  assert.equal(cast.state.concentration, "web");
  assert.deepEqual(cast.state.slotsUsed.slice(0, 3), [1, 1, 2]);
  await t.done();
  await t.next();
  const before = await t.state();
  await expect(line).toHaveAttribute("data-muted", "true");
  await snap("empty", line, rowSpec("spell", parts, { muted: true }));
  await tap(line.locator(".game-row-main"));
  await snap("blocked", modal, cardSpec(parts, { blocked: true }));
  await expect(t.btn(/^Наложить и бросить 8к6/, modal)).toBeDisabled();
  await expect(modal).toContainText(/ячейк/i);
  await t.close();
  await t.unchanged(before);
  await t.history([[0, parts]]);
}

async function healing(t, pact) {
  const { modal, tap, snap } = t;
  const base = [effect("heal", "1к4 + 4")];
  const parts = [effect("heal", "2к4 + 4", 9, 4)];
  const source = pact ? "pact" : "ordinary";
  const option = pact ? /^Договор II / : /^Обычная II /;
  await t.tab("Бой");
  await tap("I");
  const before = await t.state();
  const line = spell(t, "healing-word");
  // When only the pact slot is left, the row quotes its actual level.
  await snap("combat", line, rowSpec("spell", pact ? parts : base, pact ? { price: { source, level: 2 } } : {}));
  await tap(line.locator(".game-row-main"));
  await tap(option, modal);
  await snap("choice", modal, cardSpec(parts, { confirm: true, price: { source, level: 2 } }));
  await expect(modal).toContainText(pact ? "Останется 0/2 · короткий отдых" : "Останется 2/3 · долгий отдых");
  await t.close();
  await t.unchanged(before);
  await tap(line.locator(".game-row-main"));
  await tap(option, modal);
  await t.dice([2, 4], [3, 4]);
  await tap(/^Наложить и бросить 2к4/, modal);
  const paid = await t.result("heal", 9, parts, 1);
  // Thea has Fiend levels too. A positive healing roll is not killing damage.
  await expect(t.btn(/^Благословение Темнейшего/, modal)).toHaveCount(0);
  const origin = pact ? "Бард · II · Договор" : "Бард · II";
  assert.equal(paid.history[0].subtitle, origin);
  assert.equal(paid.history[0].effectKind, "heal");
  assert.equal(paid.root.value.includes("Договор"), pact);
  assert(paid.root.value.includes(origin));
  assert.equal(paid.state.turn.bonus, "Лечащее слово");
  assert.equal(paid.state.pactUsed, pact ? 2 : 0);
  assert.deepEqual(paid.state.slotsUsed.slice(0, 3), pact ? [4, 3, 2] : [0, 1, 0]);
  assert.deepEqual(paid.state.hp, before.c.hp);
  assert.deepEqual(paid.state.used, before.c.used);
  await t.done();
  if (pact) {
    await t.next();
    const empty = await t.state();
    await expect(line).toHaveAttribute("data-muted", "true");
    await tap(line.locator(".game-row-main"));
    await snap("unavailable", modal, cardSpec(base, { blocked: true }));
    await expect(t.btn(/^Наложить и бросить/, modal)).toBeDisabled();
    await expect(modal).toContainText(/ячейк/i);
    await t.close();
    await t.unchanged(empty);
  }
  await t.history([[0, parts]]);
}

async function rays(t) {
  const { modal, tap, snap, btn } = t;
  const blessing = btn(/^Благословение Темнейшего/, modal);
  const award = btn(/^Временные хиты/, modal);
  const requireConfirmation = async () => {
    await expect(blessing).toContainText("9");
    await tap(blessing);
    await expect(award).toBeDisabled();
    assert.equal((await t.state()).c.hp.temp, 0);
  };
  await t.tab("Бой");
  const line = spell(t, "eldritch-blast");
  const both = [effect("force", "1к10 + 4", undefined, 4, 2)];
  await snap("combat", line, rowSpec("spell", both, { hit: 7 }));
  await tap(line.locator(".game-row-main"));
  await tap(modal.getByText(/^Цели · /).first());
  for (const [i, target] of ["Огр", "Тролль"].entries()) await modal.getByLabel("Цель " + (i + 1), { exact: true }).fill(target);
  await snap("targets", modal, cardSpec(both, { confirm: true }));
  await t.dice([13, 20]);
  await tap(/^Наложить/, modal);
  const hex = btn(/^Отмеченная цель/, modal);
  await expect(hex).toBeVisible();
  const add = modal.locator(".game-row").filter({ has: t.page.locator('[data-art="spell:hex"]') });
  const extra = effect("necrotic", "1к6", 3);
  await snap("optional", add, rider("Отмеченная цель · Сглаз", extra, false));
  await tap(hex);
  const selected = await snap("marked", modal, hitChoice(20));
  await expect(blessing).toHaveCount(0);
  await snap("selected", add, rider("Отмеченная цель · Сглаз", extra, true));
  assert.equal(selected.history.length, 1);
  assert.equal(selected.history[0].total, 20);
  await t.dice([5, 10], [3, 6]);
  await tap(/^Попал/, modal);
  const marked = [effect("force", "1к10 + 4", 9, 4), extra];
  const first = await t.result("first", 12, marked, 2);
  assert.equal(first.history[0].effectKind, "damage");
  await requireConfirmation();
  await snap("unconfirmed", modal, { mode: "result", total: 12, parts: marked });
  await t.dice([12, 20]);
  await tap(/^Следующий луч/, modal);
  await expect(hex).toHaveCount(0);
  const second = await snap("other", modal, hitChoice(19));
  await expect(blessing).toHaveCount(0);
  assert(!second.effects.some(a => a.type === "necrotic"));
  assert.equal(second.history[0].total, 19);
  await t.dice([6, 10]);
  await tap(/^Попал/, modal);
  const plain = [effect("force", "1к10 + 4", 10, 4)];
  const last = await t.result("last", 10, plain, 4);
  await requireConfirmation();
  assert.equal(last.state.turn.spells.length, 1);
  assert.equal(last.state.pactUsed, 1);
  assert.equal(last.state.concentration, "hex");
  await t.done();
  await t.history([[2, marked], [0, plain]]);
  await t.close();
  await t.tab("Бой");
  await t.next();
  await tap(/^к20 обычно/);
  await modal.getByRole("checkbox", { name:"Физические кости" }).check();
  await t.done();
  const submit = async value => {
    await expect(modal.getByRole("heading").first()).toContainText("Физический бросок");
    t.steps.push("Ввести вручную " + value);
    await modal.locator("input").first().fill(String(value));
    // This can be the same tap position as Hit in the previous dialog.
    await t.page.waitForTimeout(300);
    await tap(/^Подтвердить/,modal);
    await expect(modal.getByRole("heading").first()).not.toContainText("Физический бросок");
    await t.page.waitForTimeout(300);
  };
  await tap(line.locator(".game-row-main"));
  await tap(modal.getByText(/^Цели · /).first());
  for (const [i, target] of ["Огр", "Тролль"].entries()) await modal.getByLabel("Цель " + (i + 1), { exact: true }).fill(target);
  await tap(/^Наложить/, modal);
  await submit(13);
  await expect(blessing).toHaveCount(0);
  await tap(hex);
  await tap(/^Попал/, modal);
  await submit(15);
  const manualParts = marked.map(p => ({ ...p, total: undefined, manual: true }));
  const manual = await snap("hand", modal, { mode: "result", total: 15, parts: manualParts });
  const roll = manual.history[0];
  assert.equal(roll.total, 15);
  assert.equal(roll.effectKind, "damage");
  assert.deepEqual(roll.declared.map(g => g.type), ["force", "necrotic"]);
  assert(!roll.groups?.length && !roll.faces?.length);
  await requireConfirmation();
  await modal.getByLabel(/От моего урона/).check();
  await expect(award).toBeEnabled();
  await tap(award);
  await expect(modal).toContainText("Получено временных хитов · 9");
  await expect(award).toHaveCount(0);
  const paid = await snap("awarded", modal, { mode: "result", total: 15, parts: manualParts });
  assert.equal(paid.state.hp.temp, 9);
  assert.equal(paid.state.hp.current, 28);
  assert.equal(paid.state.turn.spells.length, 1);
  assert.equal(paid.state.pactUsed, 1);
  assert.deepEqual(paid.history, manual.history);
  await tap(/^Следующий луч/, modal);
  await submit(8);
  await expect(blessing).toHaveCount(0);
  await tap(/^Промах/, modal);
  await expect(modal).toHaveCount(0);
  await t.history([[1, manualParts]]);
  assert.equal((await t.state()).c.hp.temp, 9);
}

async function wind(t) {
  const { modal, tap, snap, btn } = t;
  await t.tab("Бой");
  const line = t.page.locator(".game-row").filter({ has: btn(/^Второе дыхание/) }).first();
  const initial = await t.state();
  const parts = [effect("heal", "1к10 + 5", 11, 5)];
  await snap("combat", line, rowSpec("ability", parts, { resource: "second-wind" }));
  await tap(line.locator(".game-row-main"));
  await snap("confirm", modal, cardSpec(parts, { confirm: true, resource: "second-wind" }));
  await t.close();
  await t.unchanged(initial);
  await tap(line.locator(".game-row-main"));
  await t.dice([6, 10]);
  await tap("Лечиться на 1к10 + 5", modal);
  const response = await t.result("heal", 11, parts, 1);
  assert.equal(response.state.hp.current, 42);
  assert.equal(response.state.used["second-wind"], 1);
  assert.equal(response.state.turn.bonus, "Второе дыхание");
  await t.done();
  await t.next();
  const spent = await t.state();
  await expect(line).toHaveAttribute("data-muted", "true");
  await tap(line.locator(".game-row-main"));
  await expect(btn(/^Лечиться/, modal)).toHaveCount(0);
  await expect(modal).toContainText(/0\/1/);
  await expect(modal).toContainText(/короткого.*отдыха/);
  await snap("spent", modal, cardSpec(parts, { blocked: true }));
  await t.close();
  await t.unchanged(spent);
  await t.history([[0, parts]]);
}


async function temp(t) {
  const { modal, page, tap, snap } = t;
  const key = "deft-explorer-tireless";
  await t.tab("Бой");
  const line = page.locator('[data-act="' + key + '"] .game-row').first();
  const before = await t.state();
  const parts = [{ kind: "temp", formula: "1к8 + 3", total: 8, mod: 3, times: 1 }];
  await snap("combat", line, rowSpec("ability", parts, { debit: key }));
  await tap(line.locator(".game-row-main"));
  await snap("confirm", modal, cardSpec(parts, { confirm: true, debit: key }));
  await t.close();
  await t.unchanged(before);
  await tap(line.locator(".game-row-main"));
  await t.dice([5, 8]);
  await tap(/^Применить/, modal);
  const gain = await t.result("temporary", 8, parts, 1);
  assert.deepEqual(gain.state.hp, { ...before.c.hp, temp: 8 });
  assert.equal(gain.state.used[key], 1);
  assert.equal(gain.history[0].effectKind, "temp");
  await t.done();
  await t.history([[0, parts]]);
}

function inspect(report) {
  const { shots, differences, width, subject, theme } = report;
  const media = new Map(), paints = new Map();
  const sourceArt = shots[0]?.arts[0]?.file;
  let checks = 0;
  const compare = (tag, ok, reason, actual, expected) => {
    checks++;
    if (!ok) differences.push({ tag, reason, actual, expected });
  };
  for (const frame of shots) {
    const { tag, expected: e, root, effects, controls, prices, resources, facts, aria } = frame;
    const check = (ok, ...about) => compare(tag, ok, ...about);
    if (e.option) {
      check(controls[0]?.pressed === String(e.active), "Состояние выбора прибавки", controls[0]?.pressed, e.active);
      check(effects.length === 1 && (effects[0].conditional === "true") !== e.active,
        "Условность до и после выбора", effects.map(p => p.conditional), !e.active);
    } else if (e.parts || e.blocked || e.choosing) {
      check(frame.arts[0]?.file === sourceArt && !!sourceArt, "Основное изображение отличается", frame.arts[0]?.file, sourceArt);
      check(compact(aria).includes(compact(subject)), "Нет доступного имени в представлении", aria.slice(0, 100), subject);
    }
    check(frame.overflow <= 1, "Горизонтальная прокрутка", frame.overflow);
    for (const art of frame.arts) {
      check(art.loaded && art.file, "Изображение не загружено", art.key);
      const file = artIndex[art.key] ?? artIndex[art.key.replace(/#0$/, "")];
      check(file && lock[file] && art.file === asset(file), "Несовпадение изображения с реестром BG3", [art.key, art.file], file);
      if (media.has(art.key)) check(art.file === media.get(art.key), "Другой файл того же знака", art.file, media.get(art.key));
      else media.set(art.key, art.file);
    }
    if (e.mode === "row") {
      check(root.mechanic === "row" && (!e.kind || e.kind === root.kind), "Базовый ряд", [root.mechanic, root.kind], e.kind);
      const button = controls[0];
      check(button?.box[3] >= 44, "Малая область нажатия", button?.box);
      if (e.kind) check(compact(aria).includes(compact(e.option ?? subject)), "Нет имени действия", aria.slice(0, 160), e.option ?? subject);
      if (e.muted) check(root.muted === "true", "Нет признака отказа", root.muted);
    }
    if (e.mode === "card" || e.mode === "result" || e.blocked) {
      check(root.mechanic === "card" && !!root.kind && !!root.mode, "Карточка, вид и состояние", [root.mechanic, root.kind, root.mode]);
      if (e.mode === "result") check(root.mode === "result" && root.kind === "roll", "Ожидался результат", root.mode);
      if (e.confirm) check(root.mode === "apply", "Ожидалось применение", root.mode);
      if (e.equipment) check(root.mode === "read" && root.kind === "weapon", "Ожидалось описание оружия", root.mode);
      if (e.mode === "card") check(compact(root.value).includes(compact(subject)), "Потеряно имя", root.value.slice(0, 90), subject);
    }
    if (e.mode === "result") check(frame.outcomes.length === 1 && Number(frame.outcomes[0].total) === e.total,
      "Общий итог", frame.outcomes.map(a => a.total), e.total);
    if (e.choosing) for (const label of ["Попал", "Промах"]) check(controls.some(c => c.mechanic === "apply" &&
      !c.disabled && c.box[3] >= 44 && c.value.startsWith(label)), "Подтверждение исхода атаки", controls.map(c => c.value), label);
    if (e.mode === "history") {
      check(root.mechanic === "history" && Number(root.total) === e.total, "Общий итог в истории", root.total, e.total);
      check(compact(root.value).includes(compact(e.from)), "Название в истории", root.value, e.from);
      if (e.source && e.source !== e.from) check(facts.some(p => p.fact === "source" && p.value === e.source), "Источник в истории", facts, e.source);
    }
    if (e.confirm) {
      check(controls.some(c => c.mechanic === "apply" && !c.disabled && c.box[3] >= 44), "Нет активного подтверждения 44 px", controls.map(c => c.value));
      check(frame.summaries.length > 0 && prices.length > 0, "Нет сводки с ценой", prices);
    }
    const cost = { healing: "bonus", pact: "bonus", rays: "action", fire: "action" }[report.name];
    if (e.option) check(!prices.some(p => ["action", "bonus", "reaction", "resource", "slot"].includes(p.price)),
      "Добавке приписана отдельная оплата", prices.map(p => p.price));
    if (cost && !e.option && (e.mode === "row" || e.confirm)) {
      check(prices.some(p => p.price === cost), "Цена действия", prices.map(p => p.price), cost);
    }
    if (e.blocked) {
      check(root.mode === "blocked", "Ожидалась причина отказа", root.mode);
      check(!controls.some(c => c.mechanic === "apply" && !c.disabled), "Доступна оплата при ограничении", controls.map(c => c.value));
      check(/ячейк|заряд|отдых|применени|недоступ|уже|0\/1/i.test(root.value), "Не видно причины", root.value.slice(-140));
    }
    if (e.price) {
      const offered = resources.filter(p => p.source && p.selected !== "false" && p.mode !== "stock");
      check(offered.some(p => +p.level === e.price.level && p.source === e.price.source && p.arts.some(a => a.loaded)),
        "Источник, уровень и знак цены", offered.map(p => [p.source, p.level, p.mode]), e.price);
      const summary = offered.filter(p => p.cost || p.mode === "cost" || p.mode === "preview");
      const choices = resources.filter(p => p.mode === "choice" && p.selected === "true");
      if (resources.some(p => p.mode === "choice")) {
        check(choices.length === 1 && choices[0].source === e.price.source && +choices[0].level === e.price.level &&
          choices[0].arts[0]?.file === summary[0]?.arts[0]?.file, "Оплата отличается от выбранной", choices, summary);
      }
      check(summary.some(p => p.source === e.price.source && +p.level === e.price.level),
        "Нет выбранной цены в сводке", summary.map(p => [p.source, p.level, p.mode]), e.price);
    }
    if (e.resource) check(resources.some(p => p.resource === e.resource && p.value === "1/1" && p.cost === "stock"),
      "Источник и остаток", resources.map(p => [p.resource, p.value]), e.resource);
    if (e.debit) check(resources.some(p => p.resource === e.debit && p.value === "1" && p.cost === "resource"),
      "Источник и цена применения", resources.map(p => [p.resource, p.value]), e.debit);
    if (e.save) check(facts.some(f => f.fact === "save" && f.value.includes("ЛОВ") && f.value.includes(String(e.save))), "Спасбросок ЛОВ", facts, e.save);
    if (e.hit) check(facts.some(f => f.fact === "attack" && compact(f.value).includes("+" + e.hit)) && frame.arts.some(a => a.key === "die:D20"),
      "Обозначение к20 и бонуса", facts, e.hit);
    if (e.hit) check(frame.modifiers.some(m => m.signed === "true" && compact(m.value) === "+" + e.hit),
      "Знак и значение модификатора атаки", frame.modifiers, e.hit);
    if (e.confirm && ["fire","healing","pact","rays"].includes(report.name)) {
      const [g] = frame.geometry;
      check(frame.geometry.length === 1 && g.targets.some(([, ,w,h]) => w >= 40 && h >= 40),
        "Область или дистанция на карточке", frame.geometry);
      if (report.name === "fire") check(g?.shape === "sphere" && g.areas.includes("Радиус 20 фт"),
        "Сфера огненного шара", g);
      else {
        const [target,symbol] = report.name === "rays" ? ["attack","system:focus-2"] : ["range","system:arrows-horizontal"];
        check(g?.shape === "target" && g.target === target && g.symbols.includes(symbol),
          "Режим цели и знак дистанции", g, [target,symbol]);
      }
    }
    if (!e.parts) continue;
    const visible = effects.filter(p => p.mode === e.mode && (e.option || p.conditional !== "true"));
    check(visible.length === e.parts.length, "Число сопоставимых частей", visible.length, e.parts.length);
    for (const [i, part] of e.parts.entries()) {
      const a = visible[i];
      if (!a) continue;
      const key = part.type ?? part.kind;
      const planned = elemental.get(part.type);
      check(a.effect === part.kind && a.type === part.type, "Тип эффекта", [a.effect, a.type], [part.kind, part.type]);
      check(a.labels.length === 1 && a.labels[0].mechanic === (planned ? "damage-type" : "effect-label"),
        "Единая подпись типа", a.labels, part.kind);
      check(compact(a.formula) === compact(part.formula) && compact(a.value).includes(compact(part.formula)),
        "Формула на экране", [a.formula, a.value], part.formula);
      check(+(a.times ?? 1) === part.times && (part.times === 1 || compact(a.value).includes(part.times + "×")), "Число частей", a.times, part.times);
      if (part.manual) {
        check(a.total === undefined, "Ручной итог нельзя раскладывать по типам", a.total);
      } else if (["history", "result"].includes(e.mode)) {
        const subtotal = a.pieces.some(p => p.value === String(part.total));
        check(Number(a.total) === part.total && (e.parts.length === 1 ? !subtotal && e.total === part.total : subtotal),
          "Промежуточные значения нужны только у составного результата", [a.total, a.value], part.total);
      }
      const die = part.formula.match(/к(\d+)/)[1];
      const material = planned ? planned.die.split("_")[1].replace(".png", "") : "Healing";
      const art = "die:D" + die + "_" + material;
      check(a.arts.some(p => p.key === art && p.file === asset("D" + die + "_" + material + ".png")),
        "Материал кости и файл BG3", a.arts.map(p => [p.key, p.file]), art);
      if (planned) {
        check(a.tint === planned[theme], "Цвет типа", a.tint, planned[theme]);
        check(a.arts.some(p => p.key === "damage:" + part.type && p.file === asset(planned.icon)),
          "Знак типа и файл BG3", a.arts.map(p => [p.key, p.file]), part.type);
        // A sentence in the card takes the instrumental case. Standalone
        // badges keep their full nominative including in the accessible name.
        const inflected = e.mode === "card" && { force: "Урон силовым полем", fire: "Урон огнём" }[part.type];
        const names = [planned.name, inflected].filter(Boolean);
        check(names.some(name => a.labelText.some(v => compact(v).includes(compact(name)))) &&
          a.pieces.some(p => compact(p.value).includes(compact(planned.name).slice(0, 3)) ||
            !!inflected && compact(p.value) === compact(inflected)),
          "Видимая и доступная подпись", [a.value, a.labelText], planned.name);
      }
      if (part.kind === "heal" || part.kind === "temp") {
        const label = part.kind === "heal" ? "Лечение" : "Временные хиты";
        const color = theme === "dark" ? "#91dfbe" : "#2f7d32";
        check(a.tint === color, "Цвет восстановления", a.tint, color);
        check(a.labelText.includes(label) && a.value.includes(label), "Вид и подпись восстановления", [a.value, a.labelText], label);
      }
      if (paints.has(key)) check(a.tint === paints.get(key), "Другой цвет того же типа", a.tint, paints.get(key));
      else paints.set(key, a.tint);
      for (const { key: image, box: [x, y, w, h] } of a.arts) {
        check(w >= 12 && h >= 12, "Малый или скрытый знак", [image, w, h]);
        for (const piece of a.pieces) {
          const [l, t, dw, dh] = piece.box;
          check(Math.min(l + dw, x + w) - Math.max(l, x) < 1 || Math.min(t + dh, y + h) - Math.max(t, y) < 1,
            "Знак перекрывает значение", [image, piece.value]);
        }
      }
      for (const p of [...a.arts, ...a.pieces]) check(p.box[0] >= 0 && p.box[0] + p.box[2] <= width + 1, "За полем экрана", [p.value ?? p.key, p.box]);
    }
  }
  report.checks = checks;
  report.status = report.completed && !differences.length && !report.errors.length ? "подтверждено" : "ошибка";
}

const args = process.argv.slice(2);
const cases = Object.keys(route).filter(id => !args.some(a => a in route) || args.includes(id));
const widths = modes.filter(n => !args.some(a => modes.includes(+a)) || args.includes(String(n)));
assert(args.every(a => a in route || modes.includes(+a)));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const reports = [];
  for (const name of cases) for (const width of widths) reports.push(await run(name, width, browser));
  const failures = reports.filter(r => r.status !== "подтверждено").map(r => r.id);
  if (!args.length) {
    const records = reports.map(({ id, hero, width, height, theme, subject, status, checks, differences, errors, problem, shots, entry }) =>
      ({ id, hero, width, height, theme, subject, status, checks, differences, errors, problem, entry, observations: "consistency/" + id + "/result.json", frames: shots.map(s => s.screenshot) }));
    await json(resolve(folder, "report.json"), {
      entry: commonEntry(reports),
      scope: "Личный мобильный лист в портретной ориентации при 100%. Заданы грани цифровых бросков и общий ручной итог за два типа урона. Гибель врага подтверждает игрок. Проверены доступность, траты, расчёт, история и повторный вход.",
      phones,
      source: "tools/mobile/consistency.mjs", cases, widths, failures, records,
    });
  }
  if (failures.length) process.exitCode = 1;
} finally { await browser.close(); }
