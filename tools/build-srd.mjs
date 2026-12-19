// Produce a static, content-addressed package for a single VTT deployment.
// Never read the personal generated catalogue, arbitrary public files or a previous dist.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "vite";
import configFor from "../vite.config.ts";

const root = resolve(import.meta.dirname, "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const source = process.env.GITHUB_SHA ?? git("rev-parse", "HEAD");
const epoch = process.env.SOURCE_DATE_EPOCH ?? git("show", "-s", "--format=%ct", source);
if (!/^[a-f0-9]{40}$/.test(source) || !/^\d+$/.test(epoch)) throw Error("Укажите SHA и время коммита листа.");
const builtAt = new Date(Number(epoch) * 1000).toISOString();
const read = file => readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
const deps = JSON.parse(read("package.json")).dependencies;
const client = JSON.parse(read("node_modules/@garizs/dnd-vtt-client/package.json"));
if (client.core !== deps["@garizs/dnd-core"]) throw Error("Версии Core в клиенте и листе различаются.");
const pin = name => {
  const ref = deps["@garizs/" + name]?.split("/").at(-1);
  if (!/^[a-f0-9]{40}$/.test(ref)) throw Error("Нужен точный SHA " + name);
  return ref;
};
const metadata = { source, core: pin("dnd-core"), client: pin("dnd-vtt-client"), builtAt };
const temp = mkdtempSync(join(tmpdir(), "sheet-export-"));
const stage = mkdtempSync(join(root, ".srd-"));
const dest = join(root, "dist-srd");
try {
  const data = join(temp, "public-data");
  execFileSync(process.execPath, [join(root, "tools/build-data.mjs"), "--srd-only", data], { cwd: root });
  const skip = new Set(["data/gen", "data/acts", "data/acts.ts"].map(p => join(root, "src", p)));
  cpSync(join(root, "src"), join(stage, "src"), {
    recursive: true, filter: file => !skip.has(file) && !file.includes(".test."),
  });
  cpSync(data, join(stage, "src/data"), { recursive: true });
  for (const name of ["icon.svg", "icon-192.png", "icon-512.png"]) cpSync(join(root, "public", name), join(stage, "public", name));
  writeFileSync(join(stage, "index.html"), read("index.html").replace("<title>Лист 5e</title>",
    '<meta name="referrer" content="no-referrer" />\n    <title>Лист 5e за столом</title>'));
  for (const file of readdirSync(stage, { recursive: true })) {
    if (/\.(css|svg)$/.test(file)) writeFileSync(join(stage, file), readFileSync(join(stage, file), "utf8").replaceAll("\r\n", "\n"));
  }
  await build({ ...configFor({ command: "build", mode: "srd" }), root: stage, configFile: false,
    envDir: false, cacheDir: join(stage, ".cache"), define: {
      __APP_BUILD__: JSON.stringify("VTT"), __APP_BUILT_AT__: JSON.stringify(builtAt),
      "import.meta.env.VITE_STANDALONE_SHEET": JSON.stringify("false"),
    },
    resolve: { alias: { "@garizs/sheet-host": join(stage, "src/table/host.ts") } },
  });
  const dist = join(stage, "dist");
  const notice = read("README.md").split("## Лицензия контента")[1]?.trim();
  if (!notice?.includes("creativecommons.org/licenses/by/4.0")) throw Error("Отсутствует атрибуция SRD.");
  writeFileSync(join(dist, "NOTICE.txt"), notice + "\n\n" + read("sources/srd/LICENSE.md"));
  // Chunks are transport only. Their concatenation is a gzip of the raw files
  // in manifest order. Verify sizes and individual SHA-256s before serving.
  const files = [], buffers = [];
  for (const path of readdirSync(dist, { recursive: true }).map(p => p.replaceAll("\\", "/")).sort()) {
    if (path === "assets") continue;
    if (!/^(?:assets\/)?[\w.-]+\.(?:js|css|html|webmanifest|woff2?|png|svg|md|txt)$/.test(path)) throw Error(path);
    const bytes = readFileSync(join(dist, path));
    files.push({ path, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
    buffers.push(bytes);
  }
  const archive = gzipSync(Buffer.concat(buffers), { level: 9 });
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest);
  const size = 192 * 1024;
  const chunks = Math.ceil(archive.length / size);
  for (let i = 0; i < chunks; i++) writeFileSync(join(dest, i + ".gz"), archive.subarray(i * size, (i + 1) * size));
  writeFileSync(join(dest, "package.json"), JSON.stringify({
    name: "@garizs/dnd-sheet-srd", version: "1.0.0", private: true, ...metadata, chunks, files: ["*.gz"], assets: files,
  }, null, 2) + "\n");
  console.log(metadata, files.length, "files,", archive.length, "bytes");
} finally {
  for (const dir of [temp, stage]) rmSync(dir, { recursive: true, force: true });
}
