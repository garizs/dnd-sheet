// Opens every example of library-table.html on every screen it is made for, looks for
// broken layout and saves a picture of it.
//
//   node tools/table/check-library.mjs                      all areas
//   node tools/table/check-library.mjs --area queue --case long-name
//   node tools/table/check-library.mjs --installed          components from the installed package
//
// Pictures and summary.json: test-results/table/<area>/
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { openLibrary } from "./serve.mjs";

const { values: args } = parseArgs({ options: { area: { type: "string" }, case: { type: "string" }, installed: { type: "boolean" } } });
const results = resolve(import.meta.dirname, "../../test-results/table");
const screens = {
  gm: { sizes: [[1366, 768], [1920, 1080]], press: 28 },
  tablet: { sizes: [[1180, 820]], press: 44, touch: true },
  phone: { sizes: [[844, 390], [667, 375]], press: 44, touch: true },
  tv: { sizes: [[1920, 1080], [3840, 2160]] },
};

/** Names of animations that have not finished. Runs in the page. */
const moving = () => document.getAnimations().filter(({ playState }) => playState !== "finished" && playState !== "idle")
  .map(motion => "анимация не закончена: " + (motion.animationName || motion.transitionProperty || motion.id || motion.effect?.target?.outerHTML.slice(0, 80)));

/** Fonts and pictures are in place, two frames have passed. Runs in the page. */
async function settle() {
  await document.fonts.ready;
  await Promise.all([...document.images].map(image => {
    image.loading = "eager";
    return Promise.race([image.decode().catch(() => {}), new Promise(done => setTimeout(done, 10_000))]);
  }));
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
}

/** Everything that can be measured on the page. Runs in the page. */
function inspect({ width, height, press, tv }) {
  const notes = [], page = document.documentElement;
  const all = selector => [...document.body.querySelectorAll(selector)];
  const parents = (node, last = document.body) => { const list = []; for (let at = node; at && at !== last; at = at.parentElement) list.push(at); return list; };
  const round = value => Math.round(value * 10) / 10;

  // Words for a screen reader are often kept in a clipped box of one point: nobody sees them.
  const seen = node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !parents(node).some(at => {
    const box = at.getBoundingClientRect();
    return box.width <= 1 && box.height <= 1 && getComputedStyle(at).overflow !== "visible";
  });
  const words = node => {
    if (node.nodeType === Node.TEXT_NODE) return node.data;
    if (node.nodeType !== Node.ELEMENT_NODE || node.getAttribute("aria-hidden") === "true") return "";
    return node.getAttribute("aria-label") ?? node.getAttribute("alt") ?? [...node.childNodes].map(words).join(" ");
  };
  const nameOf = node => ((node.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean).map(id => document.getElementById(id)).filter(Boolean).map(words).join(" ")
    || words(node) || node.getAttribute("title") || "").replace(/\s+/g, " ").trim();
  const called = node => {
    const part = node.closest("[data-part]")?.dataset.part, id = node.closest("[data-id]")?.dataset.id;
    return `<${node.tagName.toLowerCase()}> «${(nameOf(node) || node.textContent.trim()).slice(0, 40)}»${part ? ` part=${part}` : ""}${id ? ` id=${id}` : ""}`;
  };

  for (const node of all("[data-art-error]")) notes.push(`нет рисунка ${node.dataset.art || "без ключа"}: ${node.dataset.artError}`);
  for (const image of document.images) if (!image.complete || !image.naturalWidth) notes.push("рисунок не загрузился: " + image.src.slice(0, 120));

  if (page.scrollWidth > width) notes.push(`страница шире окна: ${page.scrollWidth} > ${width}`);
  const scrolls = node => { const { overflowX, overflowY } = getComputedStyle(node); return /auto|scroll/.test(overflowX + overflowY); };
  for (const node of all("button, input, select, textarea, summary, a[href], h1, h2, h3, h4, h5, h6, [role=button], [role=heading]")) {
    if (!seen(node) || parents(node.parentElement).some(scrolls)) continue;
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // An ordinary page scrolls down to its end, a fixed window has only the height of the screen.
    const fixed = parents(node).some(at => getComputedStyle(at).position === "fixed");
    const top = fixed ? box.top : box.top + scrollY, bottom = fixed ? box.bottom : box.bottom + scrollY;
    if (box.left < -1 || box.right > width + 1 || top < -1 || bottom > (fixed ? height : Math.max(height, page.scrollHeight)) + 1)
      notes.push(`за краем окна: ${called(node)} ${round(box.left)}…${round(box.right)} × ${round(top)}…${round(bottom)}`);
  }

  for (const button of all("button, summary, [role=button]")) {
    if (!seen(button)) continue;
    const box = button.getBoundingClientRect();
    if (press && (box.width < press - .5 || box.height < press - .5)) notes.push(`кнопка меньше ${press}: ${called(button)} ${round(box.width)}×${round(box.height)}`);
    if (!nameOf(button)) notes.push(`у кнопки нет имени: ${button.outerHTML.slice(0, 120)}`);
    for (const node of [button, ...button.querySelectorAll("*")]) {
      if (!(node instanceof HTMLElement) || !node.textContent.trim() || !seen(node)) continue;
      const style = getComputedStyle(node);
      if (/hidden|clip/.test(style.overflowX) && style.textOverflow !== "ellipsis" && node.scrollWidth > node.clientWidth + 1)
        notes.push(`текст кнопки обрезан: ${called(button)} ${node.scrollWidth} > ${node.clientWidth}`);
    }
  }

  const shown = [], texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const small = new Map(), share = Math.min(width / 1920, height / 1080);
  while (texts.nextNode()) {
    const text = texts.currentNode, node = text.parentElement;
    if (!text.data.trim() || node.closest("script, style, noscript")) continue;
    shown.push(text.data);
    if (!tv) continue;
    const place = document.createRange();
    place.selectNodeContents(text);
    const box = place.getBoundingClientRect(), boxed = parents(node).find(at => getComputedStyle(at).display !== "contents");
    if (!box.width || !box.height || (boxed && !seen(boxed))) continue;
    // The size a viewer sees: the font size with every scale above it.
    let size = parseFloat(getComputedStyle(node).fontSize);
    for (const at of parents(node, null)) {
      const style = getComputedStyle(at);
      if (style.transform !== "none") { const m = new DOMMatrix(style.transform); size *= Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)); }
      if (style.scale !== "none") size *= parseFloat(style.scale);
      size *= parseFloat(style.zoom) || 1;
      if (at instanceof SVGSVGElement && at.viewBox.baseVal?.width) size *= at.getBoundingClientRect().width / at.viewBox.baseVal.width;
    }
    if (size < 32 * share - .25) small.set(text.data.trim().slice(0, 40), round(size / share));
  }
  for (const [text, size] of small) notes.push(`на ТВ мельче 32: «${text}» ${size}`);

  for (const node of all("*")) for (const name of ["aria-label", "aria-description", "aria-valuetext", "title", "alt", "placeholder", "data-hint"]) shown.push(node.getAttribute(name) ?? "");
  for (const field of all("input, textarea")) shown.push(field.value);
  for (const text of shown) if (/undefined|NaN|null|\[object /.test(text)) notes.push(`в тексте «${text.trim().slice(0, 80)}»`);
  return notes;
}

async function view(context, url, { area, id, screen, width, height }) {
  const page = await context.newPage(), notes = [], { origin } = new URL(url);
  page.on("pageerror", error => notes.push("исключение: " + error.message.split("\n")[0]));
  page.on("console", message => {
    // React writes a pattern first: "%o", "%s" and only then the error itself.
    const line = message.text().split("\n").find(text => text.replace(/%\w/g, "").trim()) ?? "";
    if (message.type() === "error") notes.push(`console.error: ${line.trim().slice(0, 300)} ${message.location().url.replace(origin, "")}`);
  });
  page.on("request", request => {
    const address = new URL(request.url());
    if (!/^(?:data|blob|about):$/.test(address.protocol) && address.origin !== origin) notes.push("чужой адрес: " + address.origin);
  });
  // A module that does not compile leaves the page empty: there is nothing to wait for.
  const broken = new Promise((_, fail) => page.on("response", answer => {
    if (answer.status() >= 500) fail(Error("не собралось: " + new URL(answer.url()).pathname));
  }));
  broken.catch(() => {});
  try {
    await page.goto(`${url}?area=${area}&screen=${screen}&bare=1#${encodeURIComponent(id)}`);
    await Promise.race([broken, page.locator("[data-case], [data-library-error]").first().waitFor({ state: "attached", timeout: 60_000 })]);
    if (await page.locator("[data-case]").first().getAttribute("data-case", { timeout: 1000 }).catch(() => null) !== id) throw Error("пример не появился");
    notes.push(...await page.evaluate(moving));
    await page.evaluate(settle);
    notes.push(...await page.evaluate(inspect, { width, height, press: screens[screen].press, tv: screen === "tv" }), ...await page.evaluate(moving));
    return { page, notes };
  } catch (error) {
    notes.push(error.message.split("\n")[0]);
    return { page, notes };
  }
}

/** The list as the page itself loads it. */
async function listOf(browser, url, area) {
  const page = await browser.newPage();
  try {
    await page.goto(url + "?area=" + area);
    return await page.evaluate(async name => (await (await import("/src/library/table/cases.ts")).load[name]()).cases
      .map(({ id, on }) => ({ id, on: on ?? ["gm"] })), area);
  } finally { await page.close(); }
}

const areas = ["base", "queue", "turn", "edit", "prep", "mob", "tv"];
if (args.area && !areas.includes(args.area)) throw Error("Нет области " + args.area);
const library = await openLibrary({ ui: args.installed ? "installed" : "source" });
// On Windows use installed Edge, as playwright.config.ts does.
const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined });
let views = 0, remarks = 0;
try {
  for (const area of args.area ? [args.area] : areas) {
    const folder = join(results, area), report = [];
    let list;
    try { list = await listOf(browser, library.url, area); }
    catch (error) {
      remarks++;
      console.log(`${area}: область не загрузилась: ${error.message.split("\n")[0]}`);
      continue;
    }
    const wrong = [...new Set(list.map(({ id }) => id))].length !== list.length ? "повторяется имя примера" : "";
    if (wrong) { remarks++; console.log(`${area}: ${wrong}`); }
    const chosen = list.filter(({ id }) => !args.case || id === args.case);
    if (!args.case) await rm(folder, { recursive: true, force: true });
    if (!chosen.length) {
      if (args.case) { remarks++; console.log(`${area}: нет примера ${args.case}`); }
      else console.log(`${area}: примеров нет`);
      continue;
    }
    await mkdir(folder, { recursive: true });
    for (const [screen, { sizes, touch = false }] of Object.entries(screens)) for (const [width, height] of sizes) {
      const viewport = { width, height };
      const context = await browser.newContext({
        viewport, screen: viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, reducedMotion: "reduce", colorScheme: "dark", locale: "ru-RU",
      });
      for (const { id, on } of chosen) if (on.includes(screen)) {
        const { page, notes } = await view(context, library.url, { area, id, screen, width, height });
        // The width names the picture. A computer and a television may share it.
        const file = `${id}-${screen === "tv" && on.includes("gm") ? "tv-" : ""}${width}.png`;
        await page.screenshot({ path: join(folder, file), fullPage: true }).catch(error => notes.push("снимок: " + error.message.split("\n")[0]));
        await page.close();
        const unique = [...new Set(notes)];
        report.push({ case: id, screen, width, height, file, notes: unique });
        views++; remarks += unique.length;
        for (const note of unique.slice(0, 8)) console.log(`${area}/${id} ${screen} ${width}×${height}: ${note}`);
        if (unique.length > 8) console.log(`${area}/${id} ${screen} ${width}×${height}: и ещё ${unique.length - 8}, все в summary.json`);
      }
      await context.close();
    }
    const count = report.reduce((sum, { notes }) => sum + notes.length, 0);
    await writeFile(join(folder, "summary.json"), JSON.stringify({ area, only: args.case, views: report.length, remarks: count, report }, null, 2) + "\n");
  }
} finally {
  await browser.close();
  await library.close();
}
console.log(`Видов ${views}, замечаний ${remarks}`);
process.exitCode = remarks ? 1 : 0;
