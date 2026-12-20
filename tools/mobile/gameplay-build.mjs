import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { phone } from "./viewports.mjs";

// The deployed script and stylesheet, not just the latest checkout, identify a run.
const revision = execFileSync("git", ["rev-parse","HEAD"], {encoding:"utf8"}).trim();
const version = execFileSync("git", ["rev-parse","--short","HEAD"], {encoding:"utf8"}).trim();
const dir = process.env.MOBILE_BUILD;
const index = dir && readFileSync(resolve(dir,"index.html"),"utf8");
const script = index && index.match(/src="(\.\/assets\/index-[^"]+\.js)"/)?.[1];
const css = index && index.match(/href="(\.\/assets\/index-[^"]+\.css)"/)?.[1];
if (dir) assert(script && css, "Не найдены точные пути JS и CSS в сборке");
if (process.env.MOBILE_SHA) assert(revision.startsWith(process.env.MOBILE_SHA), "Изменилась версия проекта");
export const buildVersion = {revision, version};
export async function browserBuild(page) {
  const info=await page.evaluate(()=>({
    modules:[...document.querySelectorAll('script[type="module"][src]')].map(s=>s.getAttribute("src")),
    styles:[...document.querySelectorAll('link[rel="stylesheet"]')].map(s=>s.getAttribute("href")),
  }));
  if (dir) {
    assert(info.modules.includes(script), "Неожиданный JS "+info.modules.join());
    assert(info.styles.includes(css), "Неожиданный CSS "+info.styles.join());
  }
  return {...buildVersion,...info};
}
export function verifyGameplay(data) {
  assert.equal(data.revision,revision);
  assert.equal(data.version,version);
  if(process.env.MOBILE_URL) assert.equal(data.baseURL,process.env.MOBILE_URL);
  if(dir) {
    assert(data.modules.includes(script), data.name+" JS");
    assert(data.styles.includes(css), data.name+" CSS");
  }
  assert.equal(data.height,phone(data.width).height,data.name);
}
