// A question gets one answer, only from a tap, and shows no number that has not been given.
export default async ({ page, open, fail }) => {
  const expect = async (what, read, want) => {
    for (let i = 0; i < 20 && await read() !== want; i++) await page.waitForTimeout(50);
    const now = await read();
    if (now !== want) fail(`${what}: «${now}» вместо «${want}»`);
  };
  const sent = () => page.locator("[data-sent]").getAttribute("data-sent");
  const answer = () => page.locator("[data-question]").getAttribute("data-answer");
  const seen = selector => page.evaluate(selector => [...document.querySelectorAll(selector)].map(e => e.textContent.trim()).join(" "), selector);
  const level = () => page.evaluate(() => document.querySelector("[data-question] .slot-price").dataset.level);

  await open("shield");
  await expect("первый ответ выбран", answer, "shield");
  await expect("КД со «Щитом»", () => seen(".play-versus-ac b"), "13 18");
  await expect("цена «Щита»", level, "1");
  await page.locator(".play-arc [data-key=absorb]").tap();
  await expect("выбран второй ответ", answer, "absorb");
  await expect("КД со вторым ответом", () => seen(".play-versus-ac b"), "13");
  await expect("цена второго ответа", level, "2");
  await expect("выбор ещё не ответ", sent, "[]");
  await page.locator("[data-yes]").tap();
  await expect("большая кнопка", sent, '["absorb"]');

  await open("shield");
  await page.locator("[data-cancel]").tap();
  await expect("крестик", sent, "[null]");

  await open("shield");
  await page.evaluate(() => { const yes = document.querySelector("[data-yes]"); yes.click(); yes.click(); document.querySelector("[data-cancel]").click(); });
  await page.waitForTimeout(150);
  await expect("быстрые касания", sent, '["shield"]');

  await open("shield");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await page.waitForTimeout(5000);
  await expect("молчание и клавиши не отвечают", sent, "[]");
  if (!await page.locator("[data-question]").count()) fail("вопрос исчез без ответа");

  await open("save");
  if (await page.locator("[data-cancel]").count()) fail("спасбросок можно отклонить");

  await open("check");
  await page.evaluate(() => { const yes = document.querySelector("[data-yes]"); yes.click(); yes.click(); });
  await expect("проверка брошена один раз", () => page.locator("[data-rolled]").getAttribute("data-rolled"), "1");

  // Dice like 1к8 and к20 are names. Every other number must come from the data of the example.
  for (const [id, known] of [["crit", ["13"]], ["path", ["1", "2", "3", "5", "15"]]]) {
    await open(id);
    const numbers = await page.evaluate(() => {
      const scene = document.querySelector(".stand-stage"), words = [];
      for (const e of [scene, ...scene.querySelectorAll("*")]) {
        for (const node of e.childNodes) if (node.nodeType === 3) words.push(node.data);
        for (const name of ["aria-label", "aria-description", "title", "alt"]) words.push(e.getAttribute(name) ?? "");
      }
      return words.flatMap(text => text.replace(/\d*к\d+/g, "").match(/\d+/g) ?? []);
    });
    for (const number of new Set(numbers)) if (!known.includes(number)) fail(`${id}: лишнее число ${number}`);
  }
};
