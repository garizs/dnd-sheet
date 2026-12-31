// Moments around a fight: one decision on the screen, every tap is sent once.
export default async ({ page, open, fail }) => {
  const expect = async (what, read, want) => {
    for (let i = 0; i < 20 && await read() !== want; i++) await page.waitForTimeout(50);
    const now = await read();
    if (now !== want) fail(`${what}: «${now}» вместо «${want}»`);
  };
  const log = () => page.locator("[data-log]").getAttribute("data-log");
  const windows = () => page.locator("dialog[open]").count();
  const count = selector => page.locator(selector).count();

  for (const [id, ok, bad, button] of [["down", 1, 2, 1], ["waiting", 1, 0, 0], ["stable", 0, 0, 0], ["dead", 1, 3, 0]]) {
    await open(id);
    await expect(id + ", успехи", () => count("[data-kind=ok] > [data-on]"), ok);
    await expect(id + ", провалы", () => count("[data-kind=fail] > [data-on]"), bad);
    await expect(id + ", кнопок", () => count("button"), button);
  }
  await open("down");
  await page.locator("[data-yes]").tap();
  await expect("спасбросок", log, "death");

  await open("effects");
  await page.locator(".stand-stage > .ui-effects-pile").tap();
  await expect("список открыт", windows, 1);
  await expect("прервать можно только своё", () => count("dialog[open] [data-effect-key] button"), 1);
  await page.locator("dialog[open] [data-effect-key=web] button").tap();
  await expect("концентрация прервана", log, "end:web");
  await expect("в списке осталось два", () => count("dialog[open] [data-effect-key]"), 2);

  await open("skills");
  const ids = await page.locator("[data-skill]").evaluateAll(all => all.map(e => e.dataset.skill));
  if (ids.length !== 18) fail("навыков " + ids.length);
  if (!await page.locator(".play-skills-grid").evaluate(e => e.scrollHeight <= e.clientHeight + 1)) fail("навыки не помещаются на экран");
  for (const id of ids) await page.locator(`[data-skill=${id}]`).tap();
  await expect("каждый навык отдал свой id", log, ids.join(" "));
  await page.keyboard.press("Escape");
  await expect("Esc закрыл навыки", windows, 0);

  await open("sets");
  await page.locator("[data-set=boss] .ui-set-main").tap();
  await page.locator("[data-set=crowd] .ui-set-edit").tap();
  await expect("набор и карандаш", log, "tap:boss edit:crowd");
};
