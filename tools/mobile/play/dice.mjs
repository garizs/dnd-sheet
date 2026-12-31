// The player's own dice: every number on "Done" and every answer is compared with Core.
import { isDeepStrictEqual } from "node:util";
import { planD20, planDamage, resolveRoll, rollBounds, markedFaces } from "../../../../dnd-core/dist/plan.js";

export default async ({ page, size, open, fail }) => {
  const at = selector => page.locator(selector), count = selector => at(selector).count();
  const expect = async (what, read, want) => {
    for (let i = 0; i < 20 && !isDeepStrictEqual(await read(), want); i++) await page.waitForTimeout(50);
    const now = await read();
    if (!isDeepStrictEqual(now, want)) fail(`${what}: ${JSON.stringify(now)} вместо ${JSON.stringify(want)}`);
  };
  const total = () => at("[data-done] b").innerText();
  const hint = async () => await count(".ui-dice-hint") ? at(".ui-dice-hint").innerText() : "";
  const sent = async () => JSON.parse(await at("[data-sent]").getAttribute("data-sent"));
  const windows = () => count("dialog[open]");
  /** The answered window closes a little later and takes its step back in history. A new page must not meet it halfway. */
  const shut = what => expect(what + ", окно закрылось после ответа", () => page.evaluate(() => !document.querySelector("dialog[open]") && !history.state?.__sheetLayer), true);
  const sums = () => at("[data-heap] [data-sum]").allInnerTexts();
  const faces = async (...list) => { for (const n of list) await at(`[data-face-key="${n}"]`).tap(); };
  const type = async text => { for (const c of String(text)) await at(`[data-digit="${c}"]`).tap(); };
  const wipe = async () => { for (let i = 0; i < 3; i++) await at("[data-digit=erase]").tap(); };
  const closed = async (what, words) => {
    await expect(what + ", число", total, "…");
    if (!await at("[data-done]").isDisabled()) fail(what + ": «Готово» открыто");
    if (words !== undefined) await expect(what + ", подсказка", hint, words);
  };
  /** The examples open empty, so what has been entered gets pictures of its own. */
  const shot = name => page.screenshot({ path: `test-results/mobile/play/dice/entered-${name}-${size.width}x${size.height}.png` });
  /** The number on the button, then the answer, then the same roll counted by Core. */
  async function finish(what, want, input) {
    await expect(what + ", число", total, String(want));
    await expect(what + ", подсказка", hint, "");
    const plan = JSON.parse(await at("[data-plan]").getAttribute("data-plan")), before = (await sent()).length;
    await at("[data-done]").tap();
    await expect(what + ", ответ", async () => (await sent()).slice(before), [input]);
    const answer = resolveRoll(plan, input);
    if (!answer.ok || answer.result.total !== want) fail(`${what}: Core говорит ${JSON.stringify(answer)}`);
    await shut(what);
  }

  // ---- Every example of the table ----

  await open("attack");
  await expect("граней у к20", () => count("[data-face-key]"), 20);
  await closed("пустой ввод", "");
  await faces(11);
  await finish("attack", 17, { by: "hand", faces: [11] });
  await open("attack");
  await faces(12);
  await expect("«Готово» заперто, пока ответ в пути", () => page.evaluate(async () => {
    const done = document.querySelector("[data-done]");
    for (let i = 0; i < 3; i++) { done.click(); await Promise.resolve(); }
    return done.disabled && done.getAttribute("aria-busy") === "true";
  }), true);
  await expect("повторное касание", sent, [{ by: "hand", faces: [12] }]);
  await shut("повторное касание");

  await open("blessed");
  await expect("места костей", () => count("[data-slot]"), 3);
  await expect("подпись кости", () => at(".ui-dice-pile").nth(1).locator(".ui-dice-need").innerText().then(t => t.replace(/\s+/g, " ")), "Благословение 1к4");
  await faces(11, 17);
  await expect("граней у к4", () => count("[data-face-key]"), 4);
  await closed("без кости «Благословения»", "");
  await faces(3);
  await expect("не считается меньшая к20", () => at("[data-off]").evaluateAll(l => l.map(e => e.dataset.slot)), ["0"]);
  await finish("blessed", 26, { by: "hand", faces: [11, 17, 3] });

  await open("lucky");
  await faces(1);
  await expect("просит переброс", () => count("[data-again]"), 1);
  await closed("до переброса", "");
  await shot("lucky");
  await faces(14);
  await expect("итог с перебросом", total, "19");
  // Another first face asks for the reroll anew or not at all.
  await at("[data-slot='0']").tap();
  await faces(9);
  await expect("переброса больше нет", () => count("[data-slot]"), 1);
  await expect("итог без переброса", total, "14");
  await faces(1);
  await closed("переброс заново", "");
  await faces(14);
  await finish("lucky", 19, { by: "hand", faces: [1, 14] });

  await open("damage");
  await faces(4);
  await expect("итог первой части", sums, ["= 7"]);
  await faces(4, 4, 4);
  await expect("итоги частей", sums, ["= 7", "= 12"]);
  await shot("damage");
  await at("[data-heap='1'] [data-slot='1']").tap();
  await faces(6);
  await expect("исправленная кость", total, "21");
  await at("[data-heap='1'] [data-slot='1']").tap();
  await faces(4);
  await finish("damage", 19, { by: "hand", faces: [4, 4, 4, 4] });

  await open("crit");
  await expect("костей в частях", async () => [await count("[data-heap='0'] [data-slot]"), await count("[data-heap='1'] [data-slot]")], [2, 6]);
  await at("[data-heap='0'] [data-by-sum]").tap();
  await type(13);
  await closed("13 на 2к6", "На 2к6 бывает от 2 до 12");
  await shot("crit");
  await wipe();
  await type(1);
  await closed("1 на 2к6", "На 2к6 бывает от 2 до 12");
  await type(2);
  await expect("сумма ведёт к следующей кости", () => at("[aria-current][data-slot]").evaluate(e => e.closest("[data-heap]").dataset.heap + "/" + e.dataset.slot), "1/0");
  await faces(1, 2, 3, 4, 5, 6);
  await finish("crit", 36, { by: "hand", sums: [12, 21] });
  await open("crit");
  await faces(6, 6, 1, 2, 3, 4, 5, 6);
  await finish("crit гранями", 36, { by: "hand", faces: [6, 6, 1, 2, 3, 4, 5, 6] });

  await open("many");
  await expect("сразу сумма", () => at("[data-slot]").getAttribute("data-slot"), "sum");
  for (const n of [999, 241, 39]) {
    await type(n);
    await closed(n + " на 40к6", "На 40к6 бывает от 40 до 240");
    await wipe();
  }
  await type(240);
  await expect("верхняя граница", total, "240");
  // One digit more than the longest number is a mistake, even when the first three fit.
  await type(1);
  await closed("2401 на 40к6", "На 40к6 бывает от 40 до 240");
  await wipe();
  await wipe();
  await type(137);
  await finish("many", 137, { by: "hand", sums: [137] });
  await open("many");
  await at("[data-by-sum]").tap();
  await expect("сорок мест", () => count("[data-slot]"), 40);
  for (let i = 0; i < 39; i++) await faces(1);
  await expect("текущая кость на виду", () => page.evaluate(() => {
    const cell = document.querySelector("[aria-current][data-slot]").getBoundingClientRect(), area = document.querySelector("dialog [data-scroll]").getBoundingClientRect();
    return cell.left >= area.left - 1 && cell.right <= area.right + 1;
  }), true);
  await expect("клавиши и «Готово» на месте", () => page.evaluate(() => [...document.querySelectorAll("[data-face-key], [data-done]")].every(e => {
    const box = e.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
  })), true);
  await faces(6);
  await finish("many гранями", 45, { by: "hand", faces: [...Array(39).fill(1), 6] });

  await open("self");
  await expect("кнопок грани нет", () => count("[data-natural]"), 0);
  for (const n of [27, 999, 6]) {
    await type(n);
    await closed(n + " при атаке +6", "С твоими прибавками бывает от 7 до 26");
    await wipe();
  }
  await type(26);
  await finish("self", 26, { by: "self", totals: [26] });

  await open("self-blessed");
  await expect("кнопки граней", () => at("[data-natural]").allInnerTexts(), ["На к20 выпало 1", "На к20 выпало 20", "Другое число"]);
  await type(25);
  await closed("25 без грани", "");
  await at("[data-natural='20']").tap();
  await closed("25 при 20 на к20", "С твоими прибавками бывает от 27 до 30");
  await shot("self-blessed");
  await at("[data-natural='0']").tap();
  await finish("self-blessed", 25, { by: "self", totals: [25], natural: 0 });

  await open("mode");
  for (const way of ["table", "self", "hand"]) {
    await at(`[data-testid=dice-${way}]`).tap();
    await expect("выбран " + way, () => at(".ui-dice-modes [aria-pressed=true]").evaluateAll(l => l.map(e => e.dataset.diceMode)), [way]);
  }

  await open("light");
  await expect("светлый фон", () => page.evaluate(() => {
    const [r, g, b] = getComputedStyle(document.querySelector("dialog[open]")).backgroundColor.match(/[\d.]+/g).map(Number);
    return r + g + b > 600;
  }), true);
  await faces(4, 4, 4, 4);
  await finish("light", 19, { by: "hand", faces: [4, 4, 4, 4] });

  // ---- The window ----

  const show = detail => page.evaluate(d => window.dispatchEvent(new CustomEvent("dice-plan", { detail: d })), detail);
  await open("damage");
  await faces(5);
  await show({ error: "Цель уже ушла из боя" });
  await expect("отказ сервера", hint, "Цель уже ушла из боя");
  await expect("перерисовка не стирает ввод", sums, ["= 8"]);
  await show({ plan: planDamage("Кинжал", [{ label: "Кинжал", type: "piercing", dice: { n: 1, d: 4, plus: 3 } }]) });
  await closed("новый план начинает заново", "");
  await expect("граней у к4", () => count("[data-face-key]"), 4);
  for (const [what, close] of [["Esc", () => page.keyboard.press("Escape")], ["Назад", () => page.goBack()], ["крестик", () => at("dialog[open] [data-button=icon].ghost").tap()]]) {
    await close();
    await expect(what + " закрыл окно", windows, 0);
    await expect(what + " ничего не ответил", sent, []);
    await at("[data-open=dice]").tap();
    await expect("окно открыто снова", windows, 1);
  }
  await at("[data-by-table]").tap();
  await expect("бросает стол", sent, ["table"]);

  // Three crit faces of a Champion with a bonus die: each has a key.
  await show({ mode: "self", plan: planD20({ kind: "attack", label: "Двуручный меч", bonus: 9, critFrom: 18, dice: [{ d: 4, source: "Благословение" }] }) });
  await expect("грани воителя", () => at("[data-natural]").evaluateAll(l => l.map(e => e.dataset.natural)), ["1", "18", "19", "20", "0"]);

  // A keyboard of a computer: digits, Enter for the next die and for the answer, Backspace, Tab.
  await show({ mode: "hand", plan: planD20({ kind: "attack", label: "Меч", bonus: 6, advantage: true, dice: [{ d: 4, source: "Порча", negative: true }] }) });
  for (const k of ["1", "Enter", "1", "7", "9", "4"]) await page.keyboard.press(k);
  await expect("клавиши", total, "19");
  await page.keyboard.press("Backspace");
  await closed("стёрто с клавиатуры", "");
  await page.keyboard.press("2");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("5");
  await expect("Tab ведёт к соседней кости", total, "9");
  await page.keyboard.press("Enter");
  await expect("Enter отвечает", async () => (await sent()).at(-1), { by: "hand", faces: [1, 5, 2] });
  await expect("сцена под окном слышит", () => at(".stand-stage").evaluate(e => e.dataset.leaks ?? ""), "");
  await shut("клавиатура");

  if (size.width !== 844) return;

  // ---- The sheet is held upright: the same window in a narrow page ----

  // A tall page would show the list of examples with the phone in a frame.
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = query => query === "(min-height:480px)" ? Object.assign(new EventTarget(), { matches: false }) : real(query);
  });
  await page.setViewportSize({ width: 375, height: 667 });
  for (const id of ["blessed", "crit", "self-blessed", "light-mode"]) {
    await open(id);
    if (id === "self-blessed") await type(99);
    for (const text of await page.evaluate(() => {
      const root = document.querySelector("dialog[open]") ?? document.querySelector("[data-example]"), out = [];
      const list = [...root.querySelectorAll("button")].filter(e => !e.closest(".ui-dice-heaps")).map(e => [e.getAttribute("aria-label") ?? e.textContent, e.getBoundingClientRect()]);
      list.forEach(([name, a], i) => {
        if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) out.push("стоя за краем " + name);
        if (a.width < 43.5 || a.height < 43.5) out.push("стоя мелко " + name);
        for (const [other, b] of list.slice(i + 1)) if (a.left + 1 < b.right && b.left + 1 < a.right && a.top + 1 < b.bottom && b.top + 1 < a.bottom) out.push("стоя пересеклись " + name + " и " + other);
      });
      return out;
    })) fail(id + " " + text);
    await page.screenshot({ path: `test-results/mobile/play/dice/upright-${id}.png` });
  }
  await page.setViewportSize(size);
  await open("damage");

  // ---- 200 random plans in both modes: a bound is accepted, one more and 999 are not ----

  const began = Date.now();
  let seed = 20261223;
  const random = () => { // mulberry32
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
  const from = (a, b) => a + Math.floor(random() * (b - a + 1)), one = list => list[from(0, list.length - 1)];
  const dies = [4, 6, 8, 10, 12, 20], bonus = () => from(-3, 12);
  function anyPlan() {
    if (random() < .5) return planD20({ kind: one(["attack", "save", "check"]), label: "Проверка", bonus: bonus(), mode: one(["normal", "advantage", "disadvantage"]),
      critFrom: one([20, 20, 19, 18]), dice: random() < .5 ? [{ d: one([4, 6, 8]), source: "Бафф", ...(random() < .3 ? { negative: true } : {}) }] : [] });
    return planDamage("Урон", Array.from({ length: from(1, 2) }, (_, i) => ({ label: "Часть " + i, type: one(["fire", "cold", "slashing"]), dice: { n: from(1, 12), d: one(dies), plus: bonus() } })), random() < .4);
  }
  // A step is what is pressed and what "Done" must show afterwards.
  const number = (part, n) => ({ part, n: String(n) }), cases = [];
  for (let i = 0; i < 200; i++) {
    const plan = anyPlan(), check = plan.kind !== "damage";
    const sweep = (mode, limits, say, first) => {
      const steps = [...first, ...limits.map(([, hi], g) => number(g, hi))], top = limits.map(([, hi]) => hi);
      steps.at(-1).want = say(top);
      // Below zero there is nothing to press when the lowest number is zero.
      limits.forEach(([lo, hi], g) => steps.push({ ...number(g, hi + 1), want: "…" }, { ...number(g, 999), want: "…" },
        ...(lo ? [{ ...number(g, lo - 1), want: "…" }] : []), { ...number(g, lo), want: say(top.with(g, lo)) }, { ...number(g, hi), want: say(top) }));
      cases.push({ plan, mode, steps });
    };
    const count = input => { const answer = resolveRoll(plan, input); if (!answer.ok) throw Error("Core не принял " + JSON.stringify([plan, input, answer])); return String(answer.result.total).replace("-", "−"); };
    // By hand: the best and the worst faces, more than six dice come as a sum. A sum is only for damage.
    const dice = plan.groups.flatMap(g => g.dice);
    if (plan.groups.every(g => g.dice.length <= 6)) for (const best of [true, false]) {
      const list = dice.map(d => best === !d.negative ? d.d : 1);
      cases.push({ plan, mode: "hand", steps: [{ part: 0, first: true }, ...list.map((face, k) => ({ face, sides: dice[k].d, ...(k === list.length - 1 ? { want: count({ by: "hand", faces: list }) } : {}) }))] });
    }
    if (!check) sweep("hand", rollBounds(plan).groups.map(([lo, hi], g) => [lo - plan.groups[g].flat, hi - plan.groups[g].flat]), s => count({ by: "hand", sums: s }),
      plan.groups.map((g, part) => ({ part, flip: true, only: g.dice.length <= 6 })).filter(s => s.only));
    // A ready total. With another die beside the d20 its face is named first.
    const low = resolveRoll(plan, { by: "self", totals: rollBounds(plan).groups.map(([lo]) => lo) });
    const natural = !low.ok && low.error === "natural" ? one([...markedFaces(plan), 0]) : undefined;
    sweep("self", rollBounds(plan, natural).groups, totals => count({ by: "self", totals, natural }), natural === undefined ? [] : [{ natural }]);
  }
  const wrong = await page.evaluate(async cases => {
    const one = s => document.querySelector(s), wrong = [];
    const settled = () => new Promise(done => { const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); });
    const press = async s => { const e = one(s); if (!e || e.disabled) throw Error("нет кнопки " + s); e.click(); await settled(); };
    for (const { plan, mode, steps } of cases) try {
      // Two cases of one plan arrive here as one object, and only another object starts the entry anew.
      window.dispatchEvent(new CustomEvent("dice-plan", { detail: { plan: structuredClone(plan), mode } }));
      await settled();
      for (const { part, n, flip, first, face, sides, natural, want } of steps) {
        if (flip) await press(`[data-heap="${part}"] [data-by-sum]`);
        else if (first) await press(`[data-heap="0"] [data-slot="0"]`);
        else if (natural !== undefined) await press(`[data-natural="${natural}"]`);
        else if (face) {
          if (document.querySelectorAll("[data-face-key]").length !== sides) throw Error("клавиш не " + sides);
          await press(`[data-face-key="${face}"]`);
        } else {
          const field = `[data-heap="${part}"] [data-slot="sum"]`;
          await press(field);
          for (let i = 0; i < 6 && one(field).textContent !== "?"; i++) await press("[data-digit=erase]");
          for (const c of n) await press(`[data-digit="${c}"]`);
        }
        if (want === undefined) continue;
        const done = one("[data-done]"), shown = done.querySelector("b").textContent;
        if (shown !== want || done.disabled !== (want === "…")) wrong.push(`${mode} ${n ?? "грани"}: ${shown} вместо ${want}, ${JSON.stringify(plan)}`);
      }
      // The last step of every case is a number that is accepted.
      await press("[data-done]");
      const sent = JSON.parse(one("[data-sent]").dataset.sent).at(-1);
      wrong.push({ plan, sent, want: steps.at(-1).want });
    } catch (error) { wrong.push(`${mode}: ${error.message}, ${JSON.stringify(plan)}`); }
    return wrong;
  }, cases);
  const broken = wrong.flatMap(item => {
    if (typeof item === "string") return [item];
    const answer = resolveRoll(item.plan, item.sent);
    return answer.ok && String(answer.result.total).replace("-", "−") === item.want ? [] : [`ответ ${JSON.stringify(item.sent)} не равен ${item.want}, ${JSON.stringify(item.plan)}`];
  });
  for (const text of broken.slice(0, 5)) fail(text);
  if (broken.length > 5) fail(`случайные планы, ещё ${broken.length - 5}`);
  console.log(`200 случайных планов, бросков ${cases.length}, секунд ${Math.round((Date.now() - began) / 1000)}`);
};
