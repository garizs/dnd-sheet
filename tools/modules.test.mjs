import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { moduleGraph, reach, rings } from "./modules.mjs";

const graph = moduleGraph(join(import.meta.dirname, "../src"));
const rules = [...graph.keys()].filter(id => id.startsWith("rules/"));

describe("связи модулей правил", () => {
  it("находит кольцо и путь к модулю", () => {
    const sample = new Map([["a", new Set(["b"])], ["b", new Set(["c", "react"])], ["c", new Set(["b"])], ["d", new Set(["a"])]]);
    expect(rings(sample)).toEqual([["b", "c"]]);
    expect(reach(sample, "d").get("c")).toEqual(["d", "a", "b", "c"]);
    // The files are really read: an empty graph has no rings either.
    expect(graph.get("rules/derive")).toContain("rules/heroEffects");
    expect(reach(graph, "ui/tabs/CombatTab").has("rules/vitals")).toBe(true);
    expect(rules.length).toBeGreaterThan(50);
  });

  it("правила не импортируют друг друга по кругу", () => {
    expect(rings(graph).filter(ring => ring.some(id => id.startsWith("rules/")))).toEqual([]);
  });

  it("правилам не нужны экраны, хранилище и React", () => {
    const outside = rules.flatMap(id => [...reach(graph, id)].filter(([to]) => /^(?:ui|state|table|library)\/|^react|^zustand/.test(to)).map(([, path]) => path.join(" → ")));
    expect(outside).toEqual([]);
  });

  it("общие правила зовут классы только через списки обработчиков", () => {
    for (const id of ["rules/vitals", "rules/turn"])
      expect([...graph.get(id)].filter(to => to.startsWith("rules/profiles/") || to.startsWith("rules/attacks/")), id).toEqual([]);
  });
});
