// The sheet a table ships: its own sources with the data of the SRD alone.
// Never read the personal generated catalogue: build-data.mjs --srd-only names its sources itself.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

/** folder: its src is the src of the sheet of a table. It lies inside the project, or its modules would not find
 * node_modules. Whoever has asked for it closes it, after a failure too. */
export function srdStage() {
  const stage = mkdtempSync(join(root, ".srd-"));
  const close = () => rmSync(stage, { recursive: true, force: true });
  let temp;
  try {
    temp = mkdtempSync(join(tmpdir(), "sheet-export-"));
    const data = join(temp, "public-data");
    execFileSync(process.execPath, [join(root, "tools/build-data.mjs"), "--srd-only", data], { cwd: root });
    const skip = new Set([join(root, "src/data/gen")]);
    cpSync(join(root, "src"), join(stage, "src"), {
      recursive: true, filter: file => !skip.has(file) && !file.includes(".test."),
    });
    cpSync(data, join(stage, "src/data"), { recursive: true });
    return { folder: stage, close };
  } catch (error) {
    close();
    throw error;
  } finally {
    if (temp) rmSync(temp, { recursive: true, force: true });
  }
}
