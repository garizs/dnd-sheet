// Produce a static, content-addressed package for a single VTT deployment.
// Never read the personal generated catalogue, arbitrary public files or a previous dist.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "vite";
import configFor from "../vite.config.ts";
import { pins } from "./pins.mjs";
import { srdStage } from "./srd-stage.mjs";

const root = resolve(import.meta.dirname, "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const source = process.env.GITHUB_SHA ?? git("rev-parse", "HEAD");
const epoch = process.env.SOURCE_DATE_EPOCH ?? git("show", "-s", "--format=%ct", source);
if (!/^[a-f0-9]{40}$/.test(source) || !/^\d+$/.test(epoch)) throw Error("Укажите SHA и время коммита листа.");
const builtAt = new Date(Number(epoch) * 1000).toISOString();
const read = file => readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
const pinned = pins();
const metadata = { source, ...pinned, builtAt };
// A linked build stands on uncommitted work, and its version is a hash of the
// contents. A commit time inside would give the same sheet a new version after every commit.
const linked = pinned.core.includes("-rework.");
const dest = join(root, "dist-srd");
const { folder: stage, close } = srdStage();
try {
  for (const name of ["icon.svg", "icon-192.png", "icon-512.png"]) cpSync(join(root, "public", name), join(stage, "public", name));
  writeFileSync(join(stage, "index.html"), read("index.html").replace("<title>Лист 5e</title>",
    '<meta name="referrer" content="no-referrer" />\n    <title>Лист 5e за столом</title>'));
  for (const file of readdirSync(stage, { recursive: true })) {
    if (/\.(css|svg)$/.test(file)) writeFileSync(join(stage, file), readFileSync(join(stage, file), "utf8").replaceAll("\r\n", "\n"));
  }
  await build({ ...configFor({ command: "build", mode: "srd" }), root: stage, configFile: false,
    envDir: false, cacheDir: join(stage, ".cache"), define: {
      __APP_BUILD__: JSON.stringify("VTT"), __APP_BUILT_AT__: JSON.stringify(linked ? "" : builtAt),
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
  // Drawings change less often than code. With them first, the leading chunks stay
  // the same between builds, and package stores keep one copy of them.
  const art = path => /^assets\/bg3-/.test(path) ? 0 : 1;
  const paths = readdirSync(dist, { recursive: true }).map(p => p.replaceAll("\\", "/")).sort();
  for (const path of paths.sort((a, b) => art(a) - art(b))) {
    if (path === "assets") continue;
    if (!/^(?:assets\/)?[\w.-]+\.(?:js|css|html|webmanifest|woff2?|png|webp|svg|md|txt)$/.test(path)) throw Error(path);
    const bytes = readFileSync(join(dist, path));
    files.push({ path, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
    buffers.push(bytes);
  }
  const raw = Buffer.concat(buffers);
  const archive = gzipSync(raw, { level: 9 });
  // The table refuses anything larger, see tools/windows/sheet.mjs in dnd-vtt.
  // December 2026: 50 MiB unpacked and 45 MiB packed, nearly all of it drawings.
  const size = 1024 * 1024;
  const chunks = Math.ceil(archive.length / size);
  if (raw.length > 128 * size || chunks > 128) {
    throw Error(`Лист для стола вырос до ${(raw.length / size).toFixed(1)} МиБ, сжатый до ${chunks} МиБ. Предел 128. Проверьте, что в него попало.`);
  }
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest);
  for (let i = 0; i < chunks; i++) writeFileSync(join(dest, i + ".gz"), archive.subarray(i * size, (i + 1) * size));
  writeFileSync(join(dest, "package.json"), JSON.stringify({
    name: "@garizs/dnd-sheet-srd", version: "1.2.0", private: true, ...metadata, chunks, files: ["*.gz"], assets: files,
  }, null, 2) + "\n");
  console.log(metadata, files.length, "files,", raw.length, "bytes,", archive.length, "packed");
} finally {
  close();
}
