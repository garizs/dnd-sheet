// One press is one event: a tap, a hold or a pull. Portions show every action once and keep the places.
export default async ({ page, open, fail }) => {
  const log = () => page.evaluate(() => document.querySelector("[data-log]").dataset.log);
  const same = (what, now, want) => { if (now !== want) fail(`${what}: «${now}» вместо «${want}»`); };
  const middle = async key => {
    const box = await page.locator(`.play-arc [data-key=${key}]`).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const touch = await page.context().newCDPSession(page);
  const send = (type, ...points) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(({ x, y }, id) => ({ x, y, id })) });
  const settle = () => page.waitForTimeout(120);
  // Wait for the event itself, then a little longer: a second one would be an error.
  async function expect(what, want) {
    for (let i = 0; i < 20 && await log() !== want; i++) await page.waitForTimeout(50);
    await settle();
    same(what, await log(), want);
  }

  await open("mage");
  await page.locator("[data-key=missile]").tap();
  await expect("касание", "tap:missile");

  await open("mage");
  const off = await middle("wave");
  await page.touchscreen.tap(off.x, off.y);
  await expect("касание недоступной", "tap:wave");
  same("недоступная не выключена", await page.locator("[data-key=wave]").evaluate(e => e.disabled + " " + e.getAttribute("aria-disabled")), "false true");
  same("имя недоступной", await page.locator("[data-key=wave]").getAttribute("aria-label"), "Волна грома, Действие потрачено");

  for (const key of ["missile", "wave", "bolt"]) {
    await open("mage");
    const from = await middle(key);
    await send("touchStart", from);
    await page.waitForTimeout(620);
    await send("touchMove", { x: from.x - 60, y: from.y - 40 });
    await send("touchEnd");
    await expect("удержание " + key, "hold:" + key);
  }

  for (const key of ["missile", "bolt"]) {
    await open("mage");
    const from = await middle(key);
    await send("touchStart", from);
    await send("touchMove", { x: from.x - 6, y: from.y - 5 });
    await expect("сдвиг меньше 10 точек " + key, "");
    for (const step of [30, 80, 140]) await send("touchMove", { x: from.x - step, y: from.y - step / 2 });
    await page.waitForTimeout(560);
    await send("touchEnd");
    await expect("протягивание " + key, `pull:${key} drop:${key}`);
  }

  await open("mage");
  const mouse = await middle("missile");
  await page.mouse.move(mouse.x, mouse.y);
  await page.mouse.down();
  await page.mouse.move(mouse.x - 200, mouse.y - 60);
  await page.mouse.move(mouse.x, mouse.y);
  await page.mouse.up();
  await expect("мышь вернулась на кнопку", "pull:missile drop:missile");

  await open("mage");
  const closed = await middle("wave");
  await send("touchStart", closed);
  await send("touchMove", { x: closed.x - 40, y: closed.y });
  await send("touchMove", closed);
  await send("touchEnd");
  await expect("протягивание недоступной", "refuse:wave");

  await open("mage");
  const first = await middle("missile"), second = await middle("sleep"), pulled = { x: first.x - 90, y: first.y - 40 };
  await send("touchStart", first);
  await send("touchMove", pulled);
  await send("touchStart", pulled, second);
  await page.waitForTimeout(560);
  await send("touchMove", pulled, { x: second.x - 50, y: second.y });
  // One point less: the second finger is lifted, the first one stays.
  await send("touchMove", pulled);
  await expect("второй палец", "pull:missile");
  await send("touchCancel");
  await expect("отмена указателя", "pull:missile cancel:missile");

  await open("mage");
  await page.locator("[data-key=missile]").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  const next = await page.evaluate(() => document.activeElement.dataset.key);
  await page.keyboard.press("Space");
  await expect("клавиатура", "tap:missile tap:" + next);
  same("Tab ведёт к следующей кнопке", next, "hands");

  await open("many");
  const places = () => page.evaluate(() => [...document.querySelectorAll(".play-arc > button:not([data-main], [data-more])")].map(e => {
    const { left, top } = e.getBoundingClientRect();
    return { key: e.dataset.key, at: Math.round(left) + "," + Math.round(top) };
  }));
  const more = page.locator("[data-more]"), start = await places(), seen = [];
  for (let part = 0; part < 5; part++) {
    const now = await places();
    seen.push(...now.map(p => p.key));
    now.forEach((p, i) => same(`порция ${part + 1}, место ${i + 1}`, p.at, start[i].at));
    same("знак порции " + (part + 1), await more.textContent(), ["+23", "+16", "+9", "+2", "↺"][part]);
    await more.tap();
  }
  same("все действия по одному разу", seen.join(" "), Array.from({ length: 30 }, (_, i) => "n" + (i + 1)).join(" "));
  same("после круга первая порция", (await places())[0].key, "n1");
  await more.tap();
  await page.locator(".play-pages [data-key=common]").tap();
  await page.locator(".play-pages [data-key=attack]").tap();
  same("смена страницы сбросила порцию", (await places())[0].key, "n1");

  await open("corner");
  await page.locator("[data-yes]").tap();
  await page.locator("[data-cancel]").tap();
  await page.locator("[data-key=push]").tap();
  await expect("угол", "yes no tap:push");
  same("выбран один приём", await page.locator(".play-arc [aria-pressed=true]").count(), 1);
};
