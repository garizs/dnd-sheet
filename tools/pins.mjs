// Which Core and which table client this checkout is pinned to. Released versions
// are commit archives (40 hex). A working branch takes packed files made by
// dnd-vtt/tools/link.mjs, their version ends with a hash of the contents.
// The sheet and the table must run the same rules, so a build stops on any difference.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** "https://…/tar.gz/<sha>" → sha, "file:…/garizs-dnd-core-<version>.tgz" → version. */
export function pinId(spec) {
  return /^https:\/\/codeload\.github\.com\/garizs\/[\w-]+\/tar\.gz\/([0-9a-f]{40})$/.exec(spec)?.[1]
    ?? /^file:(?:[^/]+\/)*garizs-[a-z-]+-(\d+\.\d+\.\d+-rework\.[0-9a-f]{12})\.tgz$/.exec(spec)?.[1];
}

const again = " Запустите node tools/link.mjs в папке dnd-vtt.";

/** `core` in the client is either the dependency it was built with or its version. */
export function samePins(deps, client, installed) {
  const [core, table] = ["core", "vtt-client"].map(name => {
    const id = pinId(deps["@garizs/dnd-" + name] ?? "");
    if (!id) throw Error("Нужна точная версия @garizs/dnd-" + name + ".");
    return id;
  });
  if ((pinId(client.core) ?? client.core) !== core) {
    throw Error(`Разный Core: у листа ${core}, у клиента стола ${pinId(client.core) ?? client.core}.` + again);
  }
  // A packed file knows its own version. An old node_modules would build other rules than package.json says.
  for (const [name, id, version] of [["dnd-core", core, installed.version], ["dnd-vtt-client", table, client.version]]) {
    if (id.includes("-rework.") && id !== version) throw Error(`Установлен ${name} ${version}, а в package.json указан ${id}.` + again);
  }
  return { core, client: table };
}

/** The client may agree with the sheet while the table next door has moved to other rules.
 *  Only a working branch looks there: released versions are pinned one after another. */
export function sameAsTable(core, table = process.env.DND_TABLE_DIR ?? resolve(import.meta.dirname, "../../dnd-vtt")) {
  const file = join(table, "packages/shared/package.json");
  if (!core.includes("-rework.") || !existsSync(file)) return;
  const spec = JSON.parse(readFileSync(file, "utf8")).dependencies?.["@garizs/dnd-core"] ?? "не указан", id = pinId(spec) ?? spec;
  if (id !== core) throw Error(`Разный Core: у листа ${core}, у стола ${id} в папке ${table}.` + again);
}

export function pins(root = resolve(import.meta.dirname, "..")) {
  const read = file => JSON.parse(readFileSync(join(root, file), "utf8"));
  const manifest = name => {
    const file = `node_modules/@garizs/${name}/package.json`;
    if (!existsSync(join(root, file))) throw Error("Не установлен @garizs/" + name + ". Выполните npm ci.");
    return read(file);
  };
  const found = samePins(read("package.json").dependencies, manifest("dnd-vtt-client"), manifest("dnd-core"));
  sameAsTable(found.core);
  return found;
}

if (import.meta.main) {
  try { pins(); }
  catch (error) { console.error(error.message); process.exit(1); }
}
