import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import bookPages from "../data/book-pages.json";

describe("spell data against the books", () => {
  it("cites a page of a known book in every entry", () => {
    const books = new Set([...Object.keys(bookPages), "srd"]);
    for (const kind of ["spells", "features", "classes", "subclasses", "races", "subraces", "traits", "backgrounds", "feats"] as const)
      for (const row of Object.values(catalog[kind])) {
        if (!row.src) continue;
        const [name, page] = row.src.split(":");
        expect(books.has(name) && Number(page) > 0, kind + "/" + row.id + " " + row.src).toBe(true);
      }
  });
});
