// Original names come only from the reviewed registry. Neither the reference HTML
// nor a user's game directory is a data source. The same files supply every build.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { existsSync, readFileSync } from "node:fs";
import sharp from "sharp";

/** A git worktree borrows the cache of the main checkout instead of downloading everything again. */
function cache(root) {
  const own = resolve(root, ".bg3-cache"), link = resolve(root, ".git");
  if (existsSync(own) || !existsSync(link)) return own;
  try {
    const main = /^gitdir: (.+)[\\/]\.git[\\/]worktrees[\\/]/.exec(readFileSync(link, "utf8"))?.[1];
    return main ? resolve(root, main, ".bg3-cache") : own;
  } catch { return own; } // The main checkout has a folder here, not a file.
}
export const assetRoot = cache(resolve(import.meta.dirname, "../.."));
const localRoot = resolve(import.meta.dirname, "../../src/assets/mobile-art");
export const isLocalArt = file => /^sheet-(item|beast)-[a-z0-9-]+\.webp$/.test(file);
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
export const assetName = (file, hash) => "bg3-" + hash.slice(0, 24) + file.slice(file.lastIndexOf("."));

// Only the list of names comes from the specification, never the demo's bytes.
const originals = new Set(JSON.parse(readFileSync(new URL("../../docs/mobile/reference/icons.json",
  import.meta.url), "utf8")).map(x => x.file));

export async function prepareImage({file, path}) {
  const bytes = await readFile(path);
  if (originals.has(file)) return bytes;
  const image = sharp(bytes);
  const { width, height } = await image.metadata();
  // Leave small sources untouched. The largest header uses 78 CSS pixels.
  if (Math.max(width, height) <= 156) return bytes;
  const scaled = image.resize(156, 156, { fit: "inside" });
  return file.endsWith(".webp") ? scaled.webp({ lossless: true }).toBuffer()
    : scaled.png({ compressionLevel: 8 }).toBuffer();
}

export function sourceURL(file) {
  if (file.startsWith("sheet-")) throw Error("Рисунок листа не загружается из сети " + file);
  if (!/^[^/\\\x00-\x1f]+\.(png|webp)$/.test(file)) throw Error("Неизвестный тип рисунка " + file);
  // MediaWiki uses the first two characters of the name hash as a directory.
  const h = createHash("md5").update(file).digest("hex");
  return "https://bg3.wiki/w/images/" + h[0] + "/" + h.slice(0, 2) + "/" + encodeURIComponent(file);
}

export async function resolveAsset(file, expected) {
  // The approved additions travel with the repository. Do not consult the
  // network or the BG3 cache, even when a local file is absent or damaged.
  if (isLocalArt(file)) {
    const path = resolve(localRoot, file);
    const bytes = await readFile(path);
    const hash = digest(bytes);
    if (expected && hash !== expected) throw Error("Изменён рисунок листа " + file);
    if (bytes.length > 8388608 || (await sharp(bytes).metadata()).format !== "webp") {
      throw Error("Повреждённый рисунок листа " + file);
    }
    return { file, hash, path, size: bytes.length };
  }
  const url = sourceURL(file);
  await mkdir(assetRoot, {recursive:true});
  if (expected) {
    const path = resolve(assetRoot,assetName(file,expected));
    const data = await readFile(path).catch(() => null);
    if (data && digest(data) === expected) return {file, hash:expected, path, size:data.length};
  }
  let failure;
  for (let i=0; i<4; i++) {
    try {
      const res = await fetch(url, {
        signal:AbortSignal.timeout(25000), redirect:"error",
        headers:{"User-Agent":"dnd-sheet/1.0 (https://github.com/garizs/dnd-sheet)"},
      });
      if (res.status === 429 || res.status === 503) await delay(Math.min(90000,1000 * (Number(res.headers.get("retry-after")) || (4 << i))));
      if (!res.ok) throw Error("HTTP " + res.status);
      const data = Buffer.from(await res.arrayBuffer());
      const valid = file.endsWith(".png") ? data.toString("hex",0,8)==="89504e470d0a1a0a" :
        data.toString("ascii",0,4)==="RIFF" && data.toString("ascii",8,12)==="WEBP";
      if (!valid || data.length>8388608) throw Error("Повреждённый рисунок");
      const hash=digest(data);
      if(expected && hash!==expected) throw Error("Источник изменился. Проверьте сверку BG3 для " + file);
      const path=resolve(assetRoot,assetName(file,hash));
      const tmp = path + "." + process.pid + "." + Math.random().toString(36).slice(2) + ".tmp";
      await writeFile(tmp,data);
      await rename(tmp,path);
      return {file,hash,path,size:data.length};
    } catch (e) {
      failure=e;
      if (/HTTP 40[134]|Источник изменился/.test(e.message)) break;
      if (i<3) await delay(500*(2**i));
    }
  }
  throw Error(file + " — " + failure.message);
}

export async function fetchSet(entries, observe, concurrency=3) {
  const queue=entries.entries(), results=[], errors=[];
  const pull = async () => {
    for (const [index,[file, hash]] of queue) {
      try {
        const entry=await resolveAsset(file,hash);
        results[index]=entry;
        if (observe) await observe(entry,index);
      } catch(e) {errors.push(e.message);}
    }
  };
  await Promise.all(Array.from({length:concurrency},pull));
  if(errors.length) throw Error("Ошибки загрузки BG3 (" + errors.length + ")\n" + errors.join("\n"));
  return results;
}
