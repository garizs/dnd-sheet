import { expect, it } from "vitest";
import { pool } from "./pool.mjs";
import { readFileSync } from "node:fs";
import { exact, isKnown, sameSite } from "./known.mjs";
import { sitePlugin } from "./sites.mjs";

it("Строгое исключение охватывает только свою формулу в своей функции", () => {
  const one = { file: "Core dist/example.js", kind: "dice", name: "save", text: "flat(7)" };
  const site = { ...one, line: 2 };
  expect(sameSite(one, site)).toBe(true);
  for (const other of [{ file: "a.js" }, { name: "heal" }, { kind: "text" }, { text: "flat(70)" }, { text: one.text + " + 1" }])
    expect(sameSite(one, { ...site, ...other })).toBe(false);
  expect(sameSite({ ...one, line: 4 }, site)).toBe(false);
  const unnamed = { ...site, name: undefined }, clipped = { ...site, text: "x".repeat(90) };
  expect(sameSite({ ...one, name: null }, unnamed)).toBe(false);
  expect(sameSite({ ...one, name: null, line: 2 }, unnamed)).toBe(true);
  expect(sameSite({ ...one, text: clipped.text }, clipped)).toBe(false);
  expect(sameSite(clipped, clipped)).toBe(true);
  expect(sameSite({ ...one, name: undefined }, { ...site, name: undefined })).toBe(false);
});

it("Прежнее исключение для ответа стола больше не скрывает близкие формулы", () => {
  const file = "src/table/rolls.ts", { plugin, sites } = sitePlugin(() => file);
  plugin.transform(readFileSync(new URL("../../" + file, import.meta.url), "utf8"), "/" + file);
  const site = sites.find(s => s.name === "matches" && s.kind === "dice");
  expect(isKnown(site)).toBe(true);
  expect(isKnown({ ...site, text: "{ dice: others, flat: 1 }" })).toBe(false);
  expect(isKnown({ ...site, name: "damage" })).toBe(false);
});

it("У flat из Core есть постоянная величина, включая ноль. Страж замечает её и портит только по запросу", async () => {
  const { plugin, sites } = sitePlugin(() => "Core dist/probe.js");
  const { code } = plugin.transform(`
    import { flat } from "${import.meta.resolve("@garizs/dnd-core/dice")}";
    const start = flat(5);
    export const unknown = [];
    export function price(n) { return [start, flat(n), flat("7"), {dice: [], flat: 3}]; }
  `, "/probe.js");
  const index = text => sites.findIndex(site => site.kind === "dice" && site.text === text);
  const start = index("flat(5)"), dynamic = index("flat(n)"), ordinary = index("{dice: [], flat: 3}");
  expect(index('flat("7")')).toBeGreaterThanOrEqual(0);
  const options = { start: "data:text/javascript,", program: "data:text/javascript," + encodeURIComponent(code), hits: true };
  const normal = pool(options, 1), spoiled = pool({ ...options, site: start }, 1);
  try {
    expect(await normal.constants).toEqual([start]);
    const answer = await normal.call("price", [0]);
    expect(answer.value).toEqual([{ dice: [], flat: 5 }, { dice: [], flat: 0 }, { dice: [], flat: "7" }, { dice: [], flat: 3 }]);
    expect(answer.scenes[0].hits).toEqual([dynamic, ordinary]);
    expect((await spoiled.call("price", [0])).value[0]).toEqual({ dice: [], flat: 6 });
    expect((await normal.call("price", [0], { site: dynamic })).value[1]).toEqual({ dice: [], flat: 1 });
    expect((await normal.call("price", [0], { site: ordinary })).value[3].flat).toBe(4);
    expect((await normal.call("price", [0])).value).toEqual(answer.value);
  } finally {
    await Promise.all([normal.close(), spoiled.close()]);
  }
});

it("Стихийное оружие V круга. Прибавка Gain из Core меняет размер грани и сохраняет число костей и поправку", async () => {
  const { plugin, sites } = sitePlugin(() => "Core dist/probe.js");
  const { code } = plugin.transform(`
    const d = (n, d) => ({ n, d });
    // PHB RU, с. 280.
    const gain = { flat: 1, dice: d(1, 4) };
    export const unknown = [];
    export function preview(flat, n, sides) { return [gain, { flat, dice: d(n, sides) }]; }
  `, "/probe.js");
  const [initial, next] = sites.flatMap((s, i) => s.kind === "dice" ? [i] : []);
  const options = { start: "data:text/javascript,", program: "data:text/javascript," + encodeURIComponent(code), hits: true };
  const normal = pool(options, 1), spoiled = pool({ ...options, site: initial }, 1);
  try {
    const args = [1, 1, 4], plain = { flat: 1, dice: { n: 1, d: 4 } }, changed = { flat: 1, dice: { n: 1, d: 5 } };
    expect(await normal.constants).toEqual([initial]);
    expect((await spoiled.call("preview", args)).value).toEqual([changed, plain]);
    const reply = await normal.call("preview", args, { site: next });
    expect(reply.scenes[0].hits).toEqual([next]);
    expect(reply.value).toEqual([plain, changed]);
    for (const bad of [[Infinity, 1, 4], [1, NaN, 4], [1, 1, "4"]]) {
      const answer = await normal.call("preview", bad, { site: next });
      expect(answer.scenes[0].hits).toEqual([]);
      expect(answer.value[1]).toEqual({ flat: bad[0], dice: { n: bad[1], d: bad[2] } });
    }
  } finally {
    await Promise.all([normal.close(), spoiled.close()]);
  }
});

it("У каждого точного исключения одно место в той же сборке. Соседние места проверяются", () => {
  const perFile = new Map();
  for (const entry of exact) {
    const { file } = entry;
    if (!perFile.has(file)) {
      const where = file.replace(/^Core /, "node_modules/@garizs/dnd-core/");
      const { plugin, sites } = sitePlugin(() => file);
      plugin.transform(readFileSync(new URL("../../" + where, import.meta.url), "utf8"), "/" + where);
      perFile.set(file, sites);
    }
    expect(entry.why.trim(), file).toBeTruthy();
    const local = perFile.get(file).filter(s => sameSite(entry, s));
    expect(local, file + " " + entry.text).toHaveLength(1);
    const [site] = local;
    expect(isKnown(site)).toBe(true);
    expect(isKnown({ ...site, text: site.text + " + 1" }), file + " " + entry.text).toBe(false);
  }
});
