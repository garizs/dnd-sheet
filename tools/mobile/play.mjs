// Parts of the combat screen straight from their sources, on four sizes of a phone.
//
//   node tools/mobile/play.mjs arc         pictures, checks and the scenario of one group
//   node tools/mobile/play.mjs arc mage    pictures and checks of one example
//   node tools/mobile/play.mjs arc --upright   the same on an upright phone: only what is asked and what is done outside a fight works there
//   node tools/mobile/play.mjs --all       every group
//   node tools/mobile/play.mjs --build     test-results/mobile/play/index.html, works without a server
//
// Groups live in src/library/play/examples, scenarios in tools/mobile/play/<group>.mjs:
//   export default async ({ page, size, open, fail }) => {}
// size is { width, height }, open(id) loads an example of the group from a clean page, fail(text) reports a violation.
import fs from "node:fs/promises";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { uiArt } from "@garizs/dnd-ui/vite";
import react from "@vitejs/plugin-react";
import sharp from "sharp";
import { createServer } from "vite";
import { styleSheets } from "../../../dnd-core/packages/ui/tools/build.mjs";

const sheet = resolve(import.meta.dirname, "../.."), lane = resolve(sheet, "..");
process.chdir(sheet);
const ui = join(lane, "dnd-core/packages/ui/src"), core = join(lane, "dnd-core/dist");
const installed = resolve("node_modules/@garizs/dnd-ui/dist");
const dir = "test-results/mobile/play";
const slash = path => path.replaceAll("\\", "/");
const upright = process.argv.includes("--upright");
const sizes = (upright ? [[390, 844], [360, 740]] : [[667, 375], [740, 320], [844, 390], [932, 430]]).map(([width, height]) => ({ width, height }));
const tag = size => size.width + "x" + size.height;

// ---- The page from sources ----

const aliases = {
  dedupe: ["react", "react-dom", "@tabler/icons-react", "lucide-react"],
  alias: [
    { find: /^@garizs\/dnd-ui\/(?!.*\.css$)(.+)$/, replacement: slash(ui) + "/$1" },
    { find: /^@garizs\/dnd-core\/(.+)$/, replacement: slash(core) + "/$1.js" },
  ],
};
/** The style sheets keep the address of the installed package, so its fonts are found beside them. */
const styles = () => ({
  name: "play-styles", enforce: "pre",
  load(id) {
    const file = resolve(id.split("?")[0]);
    return ["components", "base", "table"].filter(name => file === join(installed, name + ".css")).map(name => styleSheets()[name])[0];
  },
});

/** An icon package in development is one file of many megabytes, parsed again for every example.
 * Its barrel names a file for each icon: ask only for those. */
function icons() {
  const packages = { "@tabler/icons-react": "tabler-icons-react.mjs", "lucide-react": "lucide-react.mjs" }, found = {};
  const locate = name => found[name] ??= new Map([...readFileSync(resolve("node_modules", name, "dist/esm", packages[name]), "utf8")
    .matchAll(/^export \{([^}]*)\} from '\.\/(icons\/[\w-]+\.mjs)'/gm)]
    .flatMap(([, list, file]) => [...list.matchAll(/default as (\w+)/g)].map(([, icon]) => [icon, slash(resolve("node_modules", name, "dist/esm", file))])));
  return {
    name: "play-icons", enforce: "pre",
    transform: (code, id) => !/\.tsx?(?:\?|$)/.test(id) ? undefined :
      code.replace(/import\s*\{([^}]*)\}\s*from\s*"(@tabler\/icons-react|lucide-react)";/g, (_, list, name) =>
        list.split(",").map(item => item.trim()).filter(item => item && !item.startsWith("type ")).map(item => {
          const [icon, local = icon] = item.split(/\s+as\s+/), file = locate(name).get(icon);
          if (!file) throw Error(`Нет значка ${icon} в ${name}`);
          return `import ${local} from "${file}";`;
        }).join("")),
  };
}

async function serve() {
  // Several groups can be checked at once, so every run keeps its own prepared packages.
  // A run that was stopped by force leaves them behind.
  const caches = resolve("node_modules/.cache"), cacheDir = join(caches, "play-" + process.pid);
  for (const [name, pid] of (existsSync(caches) ? readdirSync(caches) : []).map(name => name.match(/^play-(\d+)$/)).filter(Boolean)) {
    try { process.kill(Number(pid), 0); }
    catch (error) { if (error.code === "ESRCH") await fs.rm(join(caches, name), { recursive: true, force: true }); }
  }
  const server = await createServer({
    configFile: false, appType: "mpa", root: sheet, cacheDir, logLevel: "warn", resolve: aliases, plugins: [icons(), react(), styles(), uiArt()],
    server: { port: 0, hmr: false, watch: null, forwardConsole: false, fs: { allow: [lane] } },
    optimizeDeps: { noDiscovery: true, include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime", "zod"] },
  });
  await server.listen();
  return {
    url: server.resolvedUrls.local[0],
    async close() { await server.close(); await fs.rm(cacheDir, { recursive: true, force: true }); },
  };
}

async function standalonePage() {
  const { inlineArt, standalone } = await import("./standalone.mjs");
  const read = async path => JSON.parse(await fs.readFile(join(ui, "registry", path), "utf8"));
  const index = await read("art-index.json"), lock = await read("bg3-lock.json");
  const folders = ["src/library/play", "src/library/play/examples", ui];
  const sources = [...folders.flatMap(folder => readdirSync(folder).filter(name => /\.tsx?$/.test(name)).map(name => join(folder, name))), "src/library/cases.ts"];
  const named = new Set((await Promise.all(sources.map(path => fs.readFile(path, "utf8"))))
    .flatMap(code => [...code.matchAll(/"([a-z]+:[\w:#-]+)"/g)].map(match => match[1])));
  const files = new Set(Object.entries(index).filter(([key, file]) => file && (named.has(key) || /^(?:badge|condition|damage|die):/.test(key))).map(([, file]) => file));
  await standalone({ html: "play.html", entry: "src/library/play/main.tsx", artModule: "src/library/play/art.ts",
    images: await inlineArt(files, lock), out: dir + "/index.html", plugins: [styles()], resolve: aliases });
}

// ---- What is wrong on a picture ----

/** Runs in the page. The top dialog is checked, without one the whole scene. */
function inspect(width) {
  const root = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.querySelector("[data-example]");
  const out = [], all = selector => [...root.querySelectorAll(selector)].filter(e => e.checkVisibility({ visibilityProperty: true }));
  const name = e => "«" + (e.getAttribute("aria-label") || e.textContent.trim() || e.getAttribute("class") || e.tagName).replace(/\s+/g, " ").slice(0, 48) + "»";
  const voice = ".sr-only, .mechanic-voice", scroller = "[data-scroll], .sheet-body, .play-answers";
  const meet = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });

  // The map moves and scales under the finger, so tokens may lie beyond the edge and on each other.
  const buttons = all("button, summary, a[href], [role=button]").filter(e => !e.closest(".ui-field")).map(e => {
    const box = e.getBoundingClientRect();
    let seen = box;
    for (let area = e.parentElement?.closest(scroller); area; area = area.parentElement?.closest(scroller)) seen = meet(seen, area.getBoundingClientRect());
    const corner = getComputedStyle(e).borderTopLeftRadius;
    const round = Math.abs(box.width - box.height) < 1 && (corner === "50%" || parseFloat(corner) >= box.width / 2 && !corner.endsWith("%"));
    return { e, box, seen, round, scrolled: !!e.closest(scroller) };
  });
  for (const { e, box, scrolled } of buttons) {
    if (!scrolled && (box.left < -.5 || box.top < -.5 || box.right > innerWidth + .5 || box.bottom > innerHeight + .5)) out.push("за краем " + name(e));
    if (box.width < 43.5 || box.height < 43.5) out.push(`мелко ${name(e)} ${box.width.toFixed(1)} × ${box.height.toFixed(1)}`);
  }
  buttons.forEach((a, i) => buttons.slice(i + 1).forEach(b => {
    if (a.e.contains(b.e) || b.e.contains(a.e)) return;
    const common = meet(a.seen, b.seen);
    if (common.right - common.left <= 1 || common.bottom - common.top <= 1) return;
    if (a.round && b.round) {
      const middle = ({ box }) => [box.left + box.width / 2, box.top + box.height / 2], [ax, ay] = middle(a), [bx, by] = middle(b);
      if (Math.hypot(ax - bx, ay - by) >= (a.box.width + b.box.width) / 2 - 1) return;
    }
    out.push("пересеклись " + name(a.e) + " и " + name(b.e));
  }));

  for (const e of all("[data-art-error]")) out.push("нет рисунка " + (e.dataset.art || "без имени"));
  for (const e of all("img")) if (!e.getAttribute("src") || !e.naturalWidth) out.push("пустая картинка " + (e.closest("[data-art]")?.dataset.art ?? e.src.slice(-60)));

  // A line begins where the middle of a text box is below everything before it.
  function lines(e) {
    const range = document.createRange();
    range.selectNodeContents(e);
    let count = 0, bottom = -Infinity;
    for (const box of [...range.getClientRects()].filter(r => r.width && r.height).sort((a, b) => a.top - b.top)) {
      if ((box.top + box.bottom) / 2 > bottom) count++;
      bottom = Math.max(bottom, box.bottom);
    }
    return count;
  }
  for (const e of all("*")) {
    if (e.closest(voice)) continue;
    const text = e.childElementCount ? "" : e.textContent.trim();
    if (/\d/.test(text) && /^[−+\-\d/ ]+$/.test(text) && lines(e) > 1) out.push("число в две строки «" + text + "» " + name(e.parentElement));
    if (e.matches("[data-line]")) {
      if (lines(e) > 1) out.push("перенос строки " + name(e));
      if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") out.push(`не помещается ${name(e)} ${e.scrollWidth} из ${e.clientWidth}`);
    }
  }

  const words = [root.textContent, ...all("[aria-label], [title], [alt]").flatMap(e => ["aria-label", "title", "alt"].map(key => e.getAttribute(key) ?? ""))];
  for (const text of words) for (const [bad] of text.matchAll(/undefined|NaN|\[object Object\]/g)) out.push(bad + " в тексте «" + text.trim().slice(0, 48) + "»");
  const wide = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth);
  if (wide > width + 1) out.push("страница шире экрана: " + wide);
  return [...new Set(out)];
}

// ---- Pictures and scenarios ----

const examplesDir = "src/library/play/examples";
const groups = () => readdirSync(examplesDir).filter(name => name.endsWith(".tsx")).map(name => name.slice(0, -4)).sort();

/** Files stay in the cache of one context. Every size gets a new page, so a scenario may change it freely. */
async function phone(browser, reducedMotion) {
  const context = await browser.newContext({ viewport: sizes[0], isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion, locale: "ru-RU" });
  context.setDefaultTimeout(8000);
  return context;
}

async function session(context, url, group, size, report, note = "") {
  const page = await context.newPage(), local = new URL(url).origin;
  await page.setViewportSize(size);
  let place = group;
  const fail = text => report(`${place} ${tag(size)}${note}: ${text}`);
  await page.route(address => address.origin !== local && !/^(?:data|blob):$/.test(address.protocol), route => {
    fail("запрос наружу " + route.request().url());
    return route.abort();
  });
  page.on("pageerror", error => fail("ошибка страницы: " + error.message));
  page.on("console", message => { if (message.type() === "error") fail("консоль: " + message.text().slice(0, 400)); });
  page.on("response", response => { if (response.status() >= 400) fail(response.status() + " " + response.url()); });
  /** A new address every time: nothing is left from the previous example, its dialogs or history. */
  async function open(id) {
    place = id ? group + "/" + id : group;
    await page.goto(`${url}play.html?${++visit}#${place}`);
    await page.waitForSelector("[data-example], body[data-failed]", { state: "attached", timeout: 30_000 });
    const failed = await page.evaluate(async () => {
      if (document.body.dataset.failed) return document.body.dataset.failed;
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    if (failed) throw Error("Пример не открылся: " + failed);
  }
  return { page, open, fail, close: () => page.close() };
}

let visit = 0;

/** Six pictures of a group at most on one list, two in a row. */
async function contactSheets(group, size, ids) {
  const label = 24, gap = 8, perList = 6, made = [];
  for (let from = 0; from < ids.length; from += perList) {
    const part = ids.slice(from, from + perList), rows = Math.ceil(part.length / 2), step = size.height + label + gap;
    const layers = part.flatMap((id, i) => {
      const left = i % 2 * (size.width + gap), top = Math.floor(i / 2) * step;
      const caption = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${label}"><text x="6" y="17" font-family="Arial" font-size="15" fill="#fff">${group}/${id}</text></svg>`;
      return [{ input: Buffer.from(caption), left, top }, { input: `${dir}/${group}/${id}-${tag(size)}.png`, left, top: top + label }];
    });
    const file = `${dir}/${group}-${tag(size)}${from ? "-" + (from / perList + 1) : ""}.png`;
    await sharp({ create: { width: size.width * 2 + gap, height: rows * step - gap, channels: 3, background: "#444" } }).composite(layers).png().toFile(file);
    made.push(file);
  }
  return made;
}

async function check(browser, url, group, only, report) {
  await fs.mkdir(`${dir}/${group}`, { recursive: true });
  if (!only) for (const name of await fs.readdir(dir)) if (name.startsWith(group + "-") && name.endsWith(".png")) await fs.rm(join(dir, name));
  const scenario = `tools/mobile/play/${group}.mjs`;
  let ids = [];
  /** One broken example must not hide the others. */
  const attempt = async (view, job) => { try { await job(); return true; } catch (error) { view.fail(error.message.split("\n")[0]); return false; } };
  const still = await phone(browser, "reduce");
  for (const size of sizes) {
    const view = await session(still, url, group, size, report);
    if (!ids.length) {
      if (!await attempt(view, () => view.open(only))) { await still.close(); return; }
      ids = only ? [only] : (await view.page.getAttribute("[data-example]", "data-examples")).split(" ");
    }
    const shown = [];
    for (const id of ids) await attempt(view, async () => {
      await view.open(id);
      for (const text of await view.page.evaluate(inspect, size.width)) view.fail(text);
      await view.page.screenshot({ path: `${dir}/${group}/${id}-${tag(size)}.png` });
      shown.push(id);
    });
    if (only) { console.log(`${dir}/${group}/${only}-${tag(size)}.png`); await view.close(); continue; }
    for (const file of await contactSheets(group, size, shown)) console.log(file);
    if (!upright && existsSync(scenario)) {
      const { default: run } = await import(pathToFileURL(scenario));
      await attempt(view, () => run({ page: view.page, size, open: view.open, fail: view.fail }));
    }
    await view.close();
  }
  await still.close();
  // The same examples with animations: only errors of the page matter.
  const lively = await phone(browser, "no-preference"), moving = await session(lively, url, group, sizes.at(-1), report, " с анимацией");
  for (const id of ids) await attempt(moving, async () => { await moving.open(id); await moving.page.waitForTimeout(700); });
  await lively.close();
}

const args = process.argv.slice(2).filter(arg => arg !== "--upright");
if (args[0] === "--build") await standalonePage();
else {
  const known = groups(), wanted = args[0] === "--all" ? known : args.slice(0, 1);
  if (!wanted.length || wanted.some(name => !known.includes(name))) {
    console.error("node tools/mobile/play.mjs <группа> [пример] | --all | --build. Группы: " + known.join(", "));
    process.exit(2);
  }
  const began = Date.now(), problems = [], report = text => { if (!problems.includes(text)) { problems.push(text); console.log("НАРУШЕНИЕ " + text); } };
  const server = await serve();
  // On Windows use installed Edge, like playwright.config.ts.
  const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined, executablePath: process.env.CHROMIUM_PATH });
  try { for (const group of wanted) await check(browser, server.url, group, args[0] === "--all" ? undefined : args[1], report); }
  finally { await browser.close(); await server.close(); }
  console.log(`Группы: ${wanted.join(", ")}. Нарушений: ${problems.length}, секунд ${Math.round((Date.now() - began) / 1000)}`);
  if (problems.length) process.exitCode = 1;
}
