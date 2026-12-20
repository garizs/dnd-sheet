import { fileForArt } from "../../data/art";
import { packedName } from "../../data/art-url";
import { packedImage } from "../../data/packed-image";
import lock from "../../data/bg3-lock.json";
import { systemDrawings, systemFiles, systemGlyphs, systemSymbols } from "./symbolRegistry";

const hashes: Readonly<Record<string, string>> = lock;
const registered = <T extends object>(table: T, id: string): id is Extract<keyof T, string> =>
  Object.hasOwn(table, id);

/** The renderer only accepts a locked game file. User-entered values never become URLs. */
export function resolveGameArt(id: string) {
  const file = fileForArt(id);
  if (!file || !registered(hashes, file)) return;
  return { kind: "art", id, file, src: packedImage(packedName(file, hashes[file])) } as const;
}

/** Only these two families use the common decorative symbol renderer. */
export function resolveSystemSymbol(id: string) {
  if (registered(systemGlyphs, id)) return { kind: "glyph", id, source: systemGlyphs[id] } as const;
  if (registered(systemSymbols, id)) return { kind: "icon", id, source: systemSymbols[id] } as const;
}

/**
 * Public lookup for the personal sheet. Dynamic signs retain their component
 * and state, and launch icons retain their manifest path. Rendering uses the
 * narrow lookups above so the build can omit unused registry descriptions.
 */
export function resolveAssetId(id: string) {
  if (!id.startsWith("system:")) return resolveGameArt(id);
  const symbol = resolveSystemSymbol(id);
  if (symbol) return symbol;
  if (registered(systemDrawings, id)) return { kind: "drawing", id, source: systemDrawings[id] } as const;
  if (registered(systemFiles, id)) return { kind: "app", id, source: systemFiles[id] } as const;
}
