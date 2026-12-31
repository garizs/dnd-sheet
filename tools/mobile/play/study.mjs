// Nothing about a closed part reaches the page, and nothing under the window hears a touch.
export default async ({ page, open, fail }) => {
  const expect = async (what, read, want) => {
    for (let i = 0; i < 20 && await read() !== want; i++) await page.waitForTimeout(50);
    const now = await read();
    if (now !== want) fail(`${what}: «${now}» вместо «${want}»`);
  };
  const windows = () => page.locator("dialog[open]").count();
  const leaks = () => page.evaluate(() => document.querySelector(".stand-stage").dataset.leaks ?? "");
  const locks = () => page.locator("dialog[open] .ui-study-lock").count();

  // Bonuses of the hero are 5, 3 and 1. The armour class is learned in the second example.
  for (const [id, known, closed] of [["unknown", ["5", "3", "1"], 4], ["partial", ["5", "3", "1", "17", "0", "2"], 3]]) {
    await open(id);
    await expect(id + ", замков", locks, closed);
    const words = await page.evaluate(() => {
      const root = document.querySelector("dialog[open]"), out = [];
      for (const e of [root, ...root.querySelectorAll("*")]) {
        for (const node of e.childNodes) if (node.nodeType === 3) out.push(node.data);
        for (const { name, value } of e.attributes) if (/^(?:aria-|title$|alt$)/.test(name) && !/^aria-(?:labelledby|describedby|controls)$/.test(name) || /^data-(?!art|system-symbol)/.test(name)) out.push(value);
      }
      return out;
    });
    for (const text of words) {
      for (const number of text.match(/\d+/g) ?? []) if (!known.includes(number)) fail(`${id}: лишнее число «${text}»`);
      if (/(?:^|[^а-яё])сл(?:$|[^а-яё])|сложност/i.test(text)) fail(`${id}: видна сложность «${text}»`);
    }
  }
  await open("empty");
  await expect("известно, что пусто", locks, 0);

  const closing = [["крестик", () => page.locator(".ui-study-close").tap()], ["Esc", () => page.keyboard.press("Escape")], ["Назад", () => page.goBack()]];
  await open("full");
  for (const [name, close] of closing) {
    await expect("окно открыто", windows, 1);
    await close();
    await expect(name + " закрывает", windows, 0);
    await page.waitForTimeout(300);
    await page.locator("[data-open=study]").tap();
  }
  await expect("окно открыто снова", windows, 1);
  const body = await page.locator(".ui-study-body").boundingBox(), x = body.x + body.width / 2, y = body.y + body.height / 2;
  await page.mouse.move(x, y);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 300);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(150);
  await expect("сцена под окном слышит", leaks, "");
  if (!await page.locator(".ui-study-body").evaluate(e => e.scrollTop + e.clientHeight >= e.scrollHeight - 2)) fail("середина не прокручивается до конца");

  await page.locator("[data-way=insight]").tap();
  await expect("бросок", () => page.locator("[data-rolled]").getAttribute("data-rolled"), "insight");
  await open("blocked");
  await expect("в чужой ход бросить нельзя", () => page.locator("[data-way]:disabled").count(), 3);
  await expect("причина в имени", () => page.locator("[data-way=lore]").getAttribute("aria-label"), "История, +5, Не твой ход");

  await open("waits");
  await page.locator(".ui-study-wait").tap();
  await expect("отложенный бросок открывается из окна", () => page.locator("[data-taken]").count(), 1);
  await expect("пока бросок ждёт, нового нет", () => page.locator("[data-way]:disabled").count(), 3);

  await open("outcome");
  for (const text of await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect(), plate = box(".play-roll"), out = [];
    const meets = b => plate.left < b.right && b.left < plate.right && plate.top < b.bottom && b.top < plate.bottom;
    if (meets(box(".ui-study-body"))) out.push("бросок закрывает разделы");
    if (meets(box(".ui-study-close"))) out.push("бросок закрывает крестик");
    if ([...document.querySelectorAll("[data-way]")].some(e => meets(e.getBoundingClientRect()))) out.push("бросок закрывает кнопки");
    const total = document.querySelector(".play-roll .total");
    if (total.getBoundingClientRect().right > plate.right) out.push("итог вылез из плашки");
    return out;
  })) fail(text);
};
