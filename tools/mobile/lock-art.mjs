// Cache verified original files and hash local illustrations. Extending the
// registry must never silently authorise new bytes for an existing filename.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { catalogArt } from "./catalog-art.mjs";
import { fetchSet, prepareImage } from "./art-source.mjs";

const path = new URL("../../src/data/bg3-lock.json", import.meta.url);
const old = JSON.parse(await readFile(path, "utf8"));
const { files } = catalogArt();
const added = files.filter(f => !old[f]);
assert.deepEqual(Object.keys(old).filter(f => !files.includes(f)), [], "Review removed sources first");
const results = await fetchSet(files.map(f => [f, old[f]]), async entry => {
  if (!old[entry.file]) {
    const bytes = await prepareImage(entry);
    assert(bytes.length > 0, entry.file);
    console.log(entry.file, entry.hash, bytes.length);
  }
});
const actual = Object.fromEntries(results.map(v => [v.file, v.hash]));
if (process.argv.includes("--write")) await writeFile(path, JSON.stringify(actual, null, 2) + "\n");
else assert.deepEqual(actual, old, "Review the additions, then use --write");
console.log({files: files.length, added: added.length});
