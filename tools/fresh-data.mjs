import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const time = file => statSync(join(root, file), { throwIfNoEntry: false })?.mtimeMs ?? 0;

/** src/data/gen is not in Git. After somebody else's change of a book or of the builder it stays behind,
 * and the sheet and its tests would silently count with yesterday's catalogue. */
export function freshData() {
  const built = time("src/data/gen/spells.json");
  const books = readdirSync(join(root, "data"), { recursive: true }).map(file => join("data", file));
  if (["tools/build-data.mjs", "tools/mobile-opportunity.mjs", ...books].some(file => time(file) > built)) {
    execFileSync(process.execPath, [join(root, "tools/build-data.mjs")], { cwd: root });
  }
}
