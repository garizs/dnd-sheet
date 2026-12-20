// Только Playwright. В приложение не импортировать. Образец читается из этого же клона.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("./tonight.html", import.meta.url), "utf8");
const prefix = "liveArt=";
const start = html.indexOf(prefix);
const end = html.indexOf(",liveLinks=", start);
assert.ok(start >= 0 && end > start, "Не найден индекс изображений эталона");
const sample = JSON.parse(html.slice(start + prefix.length, end));

// Передавать локатор одного игрового значка в открытом экране, без привязки к порту и провайдеру.
export async function assertBG3(locator, key) {
  assert.ok(Object.hasOwn(sample, key), "Нет ключа BG3 в образце " + key);
  await locator.scrollIntoViewIfNeeded();
  const error = await locator.evaluate(async (node, expected) => {
    const images = node.matches("img") ? [node] : node.querySelectorAll("img");
    if (images.length !== 1) return "ожидалось одно изображение";
    const image = images[0];
    if (!image.currentSrc && !image.src) return "пустой источник";
    await image.decode();
    const box = image.getBoundingClientRect();
    if (box.width < 1 || box.height < 1 || box.right <= 0 || box.bottom <= 0 ||
        box.left >= innerWidth || box.top >= innerHeight) return "вне видимой области";
    for (let el = image; el; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (style.visibility !== "visible" || Number(style.opacity) === 0) return "изображение скрыто";
    }
    const reference = new Image();
    reference.src = expected;
    await reference.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    function pixels(img) {
      ctx.clearRect(0, 0, 48, 48);
      ctx.drawImage(img, 0, 0, 48, 48);
      return ctx.getImageData(0, 0, 48, 48).data;
    }
    const actual = pixels(image);
    const target = pixels(reference);
    if (target.some((n, i) => actual[i] !== n)) return "рисунок отличается от эталона";
    return null;
  }, sample[key]);
  assert.equal(error, null, "BG3 " + key + " — " + error);
}
