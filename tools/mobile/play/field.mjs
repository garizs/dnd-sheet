// Tokens: an enemy's roll stays secret, an event is played once, thirty moving tokens keep the frame rate.
export default async ({ page, open, fail }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open("rolls");

  // Everything the page tells about the enemy, while the die turns and after it lands.
  const told = await page.evaluate(() => new Promise(done => {
    const out = new Set();
    let turning = 0, landed = 0;
    function look() {
      const token = document.querySelector("[data-token=veteran]"), die = token.querySelector(".die");
      if (!die) { out.add("нет кости"); return; }
      const rolling = die.classList.contains("rolling");
      if (rolling) turning++; else landed++;
      if (token.querySelector("[data-face], [data-sides]")) out.add("есть грань или вид кости");
      const copy = token.cloneNode(true);
      if (rolling) for (const text of copy.querySelectorAll(".die svg text")) text.remove();
      const words = [copy.textContent];
      for (const e of [copy, ...copy.querySelectorAll("*")]) for (const { name, value } of e.attributes) if (/^(?:data-|aria-|title$|alt$)/.test(name)) words.push(value);
      for (const text of words) if (/(?<!\d)(?:[1-9]|[1-3]\d|40)(?!\d)/.test(text)) out.add("число «" + text.trim() + "»");
      if (rolling && token.querySelector("[data-ok], .ui-fx-verdict")) out.add("исход раньше кости");
    }
    document.querySelector("[data-open=roll]").click();
    const timer = setInterval(look, 60);
    setTimeout(() => {
      clearInterval(timer);
      if (!turning) out.add("кость не крутилась");
      if (!landed) out.add("кость не легла");
      done([...out]);
    }, 1600);
  }));
  for (const text of told) fail("бросок врага: " + text);
  const own = await page.locator("[data-token=mira] .ui-fx").innerText();
  if (!/19 ≥ 15/.test(own)) fail("свой бросок не пересчитать: " + own);
  if (await page.locator("[data-token=mira] [data-face='14']").count() !== 1) fail("грань своего броска не видна");

  // The same events on new elements: no turning and no flight, the result at once.
  const again = await page.evaluate(async () => {
    const before = document.querySelector("[data-token=veteran]");
    document.querySelector("[data-open=again]").click();
    let played = 0;
    for (let i = 0; i < 20; i++) {
      await new Promise(requestAnimationFrame);
      played += document.querySelectorAll(".die.rolling, .ui-fx[data-fresh]").length;
    }
    return { played, same: before === document.querySelector("[data-token=veteran]") };
  });
  if (again.same) fail("фигуры не созданы заново");
  if (again.played) fail("показанное событие проиграно снова");

  // A busy computer may delay any single frame, so a slow measurement is repeated.
  await open("crowd");
  if (await page.locator("[data-token]").count() !== 30) fail("фигур не тридцать");
  let slowest = Infinity;
  for (let i = 0; i < 4 && slowest > 50; i++) slowest = Math.min(slowest, await page.evaluate(() => new Promise(done => {
    const place = () => document.querySelector("[data-token=crowd-7]").getBoundingClientRect().left, from = place(), began = performance.now();
    let last = began, longest = 0;
    document.querySelector("[data-open=move]").click();
    requestAnimationFrame(function frame() {
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
      if (now - began < 600) requestAnimationFrame(frame);
      else done(place() === from ? Infinity : longest);
    });
  })));
  if (slowest > 50) fail(`кадр при движении ${Math.round(slowest)} мс`);

  const pressed = () => page.locator("[data-token] button[aria-pressed=true]").count();
  await page.locator("[data-token=crowd-15] button").tap();
  if (await pressed() !== 1) fail("касание не выбрало фигуру");
  await page.locator("[data-token=crowd-10] button").click({ modifiers: ["Shift"] });
  if (await pressed() !== 2) fail("Shift не добавил фигуру");
  await page.locator("[data-token=crowd-20] button").click({ delay: 600 });
  if (await page.locator("[data-token=crowd-20] .ui-token-prone").count() !== 1) fail("удержание не сработало");
  if (await pressed() !== 2) fail("удержание сработало как касание");

  // The cross answers, the map under the layers stays reachable.
  await open("things");
  await page.locator("[data-thing=own] button").tap();
  if (await page.locator("[data-thing=own]").count()) fail("крестик не убрал предмет");
  const under = await page.evaluate(() => {
    const box = document.querySelector("[data-patch=web] .ui-patch-body").getBoundingClientRect();
    return !!document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest(".ui-field");
  });
  if (under) fail("слой поля закрывает клетку от касания");
  await page.emulateMedia({ reducedMotion: "reduce" });
};
