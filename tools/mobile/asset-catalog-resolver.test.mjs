import { describe, expect, it } from "vitest";
import { imageSource, packedName, resolveGameArt, setArtSource } from "@garizs/dnd-ui/drawings";
import { systemGlyphs as shownGlyphs, systemIcons } from "@garizs/dnd-ui/symbols";
import { resolveAssetId, resolveSystemSymbol, systemSymbols, systemGlyphs, systemDrawings, systemFiles } from "./symbolRegistry.ts";
import index from "@garizs/dnd-ui/registry/art-index.json";
import lock from "@garizs/dnd-ui/registry/bg3-lock.json";

const registries = { icon:systemSymbols, glyph:systemGlyphs, drawing:systemDrawings, app:systemFiles };

setArtSource(import.meta.env.BASE_URL + "assets/");

describe("personal sheet asset lookup", () => {
  it("describes exactly the signs the library can draw", () => {
    expect(Object.fromEntries(Object.entries(systemSymbols).map(([id,s]) => [id, s.component])))
      .toEqual(Object.fromEntries(Object.entries(systemIcons).map(([id,s]) => [id, s.component])));
    expect(Object.fromEntries(Object.entries(systemGlyphs).map(([id,s]) => [id, s.symbol]))).toEqual(shownGlyphs);
  });
  it("keeps the ID sets disjoint and exposes exactly the registered symbol metadata", () => {
    const keys = new Set(Object.keys(index));
    for (const [kind, records] of Object.entries(registries)) {
      for (const [id,source] of Object.entries(records)) {
        expect(keys.has(id), id).toBe(false);
        keys.add(id);
        expect(resolveAssetId(id)).toEqual({kind,id,source});
        expect(resolveGameArt(id)).toBeUndefined();
        expect(imageSource(id)).toBeUndefined();
        const simple = kind === "glyph" || kind === "icon";
        expect(resolveSystemSymbol(id)).toEqual(simple ? resolveAssetId(id) : undefined);
      }
    }
  });

  it("returns only local locked URLs and retains two empty parent headings", () => {
    const empty = [];
    for (const [id,file] of Object.entries(index)) {
      if (!file) empty.push(id);
      const src = file ? import.meta.env.BASE_URL + "assets/" + packedName(file,lock[file]) : undefined;
      const result = file ? {kind:"art", id, file, src} : undefined;
      expect(resolveAssetId(id), id).toEqual(result);
      expect(resolveGameArt(id), id).toEqual(result);
      expect(imageSource(id), id).toBe(src);
      expect(resolveSystemSymbol(id)).toBeUndefined();
    }
    expect(empty.sort()).toEqual(["item:carpet-of-flying","item:figurine-of-wondrous-power"]);
  });

  it("retains the actual ID of a permitted action alias or signature spell", () => {
    for (const [id,owner] of [["feature:base:dash#0","feature:base:dash"],
      ["resource:signature-spell:fireball","spell:fireball"]]) {
      const result = resolveAssetId(id);
      expect(result?.id).toBe(id);
      expect(result?.file).toBe(index[owner]);
      expect(result?.src).toBe(imageSource(owner));
    }
  });

  it("keeps the unicorn totem separate from summoning and the hawk reaction", () => {
    const owner = "feature:shepherd-spirit-totem";
    const keys = ["#0","#1","/unicorn"].map(s => owner + s);
    const files = keys.map(id => resolveAssetId(id)?.file);
    expect(files[2]).toBe("Aspect_of_the_Beast_Stallion_Icon.webp");
    expect(new Set(files).size).toBe(3);
    expect(resolveAssetId(owner + "#2")).toBeUndefined();
  });

  it("rejects remote URLs, paths, unknown aliases and prototype names", () => {
    for (const id of ["", "unknown", "system:missing", "system:__proto__", "constructor", "__proto__",
      "feature:base:dash#50", "item:dagger#0", "spell:unregistered", "resource:signature-spell:unknown",
      "/assets/not-registered.webp","../image.png","https://example.invalid/remote.png","data:image/png;base64,"]) {
      expect(resolveAssetId(id), id).toBeUndefined();
      expect(imageSource(id), id).toBeUndefined();
    }
  });
});
