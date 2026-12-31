// Windows of the package: Esc, Back, focus, and nothing reaches the scene under an open one.
export default async ({ page, open, fail }) => {
  const count = () => page.locator("dialog[open]").count();
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute("data-open") ?? document.activeElement?.tagName);
  const leaks = () => page.evaluate(() => document.querySelector(".stand-stage").dataset.leaks ?? "");
  const expect = async (what, read, want) => {
    for (let i = 0; i < 20 && await read() !== want; i++) await page.waitForTimeout(50);
    const now = await read();
    if (now !== want) fail(`${what}: ${now} вместо ${want}`);
  };
  // A card opened by the example itself has nowhere to return the focus, so each check opens its own.
  async function openCard() {
    await page.locator("[data-open=card]").tap();
    await expect("карточка открыта", count, 1);
  }

  // Nothing of a card is cut off: neither the name, nor the slots, nor the button.
  for (const id of ["card", "pools", "plain"]) {
    await open(id);
    for (const text of await page.evaluate(() => {
      const out = [], card = document.querySelector("dialog[open]"), box = card.getBoundingClientRect();
      const [head, body, foot] = [".sheet-title", ".sheet-body", ".sheet-footer"].map(selector => card.querySelector(selector));
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) out.push("карточка за краем");
      if (head.scrollHeight > head.clientHeight + 1 || head.scrollWidth > head.clientWidth + 1) out.push("шапка не помещается");
      if (foot.getBoundingClientRect().bottom > box.bottom + 1) out.push("низ обрезан");
      if (body.scrollWidth > body.clientWidth + 1) out.push("содержание шире карточки");
      if (head.getBoundingClientRect().right > body.getBoundingClientRect().left + 1) out.push("имя на содержании");
      for (const button of foot.querySelectorAll("button")) if (button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1) out.push("не помещается " + button.textContent);
      if (new Set([...foot.querySelectorAll("[data-mechanic=slot-choice]")].map(e => Math.round(e.getBoundingClientRect().top))).size > 1) out.push("ячейки не в один ряд");
      return out;
    })) fail(text);
  }

  await open("card");
  await page.keyboard.press("Escape");
  await expect("Esc закрыл карточку", count, 0);
  await openCard();
  await page.keyboard.press("Escape");
  await expect("Esc закрыл карточку снова", count, 0);
  await expect("фокус после Esc", focused, "card");
  await openCard();
  await page.goBack();
  await expect("Назад закрыл карточку", count, 0);
  await expect("фокус после Назад", focused, "card");
  await expect("страница на месте", () => page.locator("[data-example=card]").count(), 1);

  // The body of the card takes no focus by itself. A map below must stay still all the same.
  await openCard();
  const body = await page.locator("dialog[open] .sheet-body").boundingBox();
  const x = body.x + body.width / 2, y = body.y + body.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.move(x + 20, y + 5);
  await page.mouse.wheel(0, 120);
  await page.touchscreen.tap(x, y);
  await page.keyboard.press("Delete");
  await page.mouse.click(x, y);
  await page.keyboard.press("Delete");
  await page.locator("dialog[open] .sheet-close").focus();
  await page.keyboard.press("Delete");
  await page.mouse.click(x, y, { button: "right" });
  await page.mouse.dblclick(x, y);
  await page.waitForTimeout(100);
  await expect("сцена под карточкой слышит", leaks, "");
  await expect("карточка ещё открыта", count, 1);

  // A tap outside closes a card, but never within 350 ms after it opened.
  await page.waitForTimeout(400);
  await page.touchscreen.tap(8, page.viewportSize().height - 8);
  await expect("касание мимо закрыло карточку", count, 0);

  await open("screen");
  await expect("окно открыто", count, 1);
  await openCardOver();
  await page.keyboard.press("Escape");
  await expect("Esc закрыл только карточку", count, 1);
  await expect("фокус вернулся в окно", focused, "card");
  await openCardOver();
  await page.goBack();
  await expect("Назад закрыл только карточку", count, 1);
  await page.keyboard.press("Delete");
  const area = page.viewportSize();
  await page.mouse.move(area.width / 2, area.height - 20);
  await page.mouse.wheel(0, 120);
  await page.touchscreen.tap(area.width / 2, area.height - 20);
  await page.keyboard.press("Delete");
  await page.waitForTimeout(100);
  await expect("сцена под окном слышит", leaks, "");
  await expect("касание не закрывает окно", count, 1);
  await page.goBack();
  await expect("Назад закрыл окно", count, 0);
  await page.locator("[data-open=screen]").tap();
  await expect("окно открыто снова", count, 1);
  await page.keyboard.press("Escape");
  await expect("Esc закрыл окно", count, 0);
  await expect("фокус после окна", focused, "screen");

  async function openCardOver() {
    await page.locator("dialog[open] [data-open=card]").tap();
    await expect("карточка поверх окна", count, 2);
  }
};
