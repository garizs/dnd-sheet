import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pinId, samePins, sameAsTable } from "./pins.mjs";

const sha = "521b16bad3435ecedcf279b3be5704dc52fe701d", other = "208053e74b5d148bd791c47912b1607d9aebae06";
const url = (repo, id) => `https://codeload.github.com/garizs/${repo}/tar.gz/${id}`;
const pack = (name, version, up = "../") => `file:${up}.work/packs/garizs-${name}-${version}.tgz`;
const one = "1.1.0-rework.0123456789ab", two = "1.1.0-rework.ba9876543210";
const deps = (core, client) => ({ "@garizs/dnd-core": core, "@garizs/dnd-vtt-client": client });

describe("закреплённые Core и клиент стола", () => {
  it("узнаёт архив коммита и собранный файл с любой глубины", () => {
    expect(pinId(url("dnd-core", sha))).toBe(sha);
    expect(pinId(pack("dnd-core", one))).toBe(one);
    expect(pinId(pack("dnd-vtt-client", one, "../../../"))).toBe(one);
  });

  it.each(["1.0.0", "^1.0.0", "", "file:../dnd-core", "github:garizs/dnd-core#master", url("dnd-core", "master"),
    url("dnd-core", sha.slice(0, 7)), pack("dnd-core", "1.1.0"), "https://example.org/dnd-core/tar.gz/" + sha])("не принимает неточную версию %j", spec => {
    expect(pinId(spec)).toBeUndefined();
    expect(() => samePins(deps(spec, pack("dnd-vtt-client", two)), { core: spec }, {})).toThrow("Нужна точная версия @garizs/dnd-core.");
  });

  it("пропускает одинаковый Core в обоих видах", () => {
    expect(samePins(deps(url("dnd-core", sha), url("dnd-vtt", other)), { core: url("dnd-core", sha), version: "1.0.0" }, { version: "1.0.0" }))
      .toEqual({ core: sha, client: other });
    expect(samePins(deps(pack("dnd-core", one), pack("dnd-vtt-client", two)), { core: one, version: two }, { version: one }))
      .toEqual({ core: one, client: two });
  });

  it("останавливает разный Core и устаревшую установку", () => {
    const linked = deps(pack("dnd-core", one), pack("dnd-vtt-client", two));
    expect(() => samePins(linked, { core: two, version: two }, { version: one })).toThrow(`Разный Core: у листа ${one}, у клиента стола ${two}.`);
    expect(() => samePins(linked, { core: url("dnd-core", sha), version: two }, { version: one })).toThrow("Разный Core");
    expect(() => samePins(deps(url("dnd-core", sha), url("dnd-vtt", other)), { core: url("dnd-core", other) }, {})).toThrow("Разный Core");
    expect(() => samePins(linked, { core: one, version: two }, { version: "1.0.0" })).toThrow("Установлен dnd-core 1.0.0");
    expect(() => samePins(linked, { core: one, version: "1.0.0" }, { version: one })).toThrow("Установлен dnd-vtt-client 1.0.0");
  });

  it("сверяется со столом в соседней папке, даже если свой клиент собран с тем же Core", () => {
    const table = mkdtempSync(join(tmpdir(), "dnd-pins-"));
    try {
      expect(() => sameAsTable(one, table)).not.toThrow();
      mkdirSync(join(table, "packages/shared"), { recursive: true });
      const lay = core => writeFileSync(join(table, "packages/shared/package.json"), JSON.stringify({ dependencies: core && { "@garizs/dnd-core": core } }));
      lay(pack("dnd-core", one, "../../../"));
      expect(() => sameAsTable(one, table)).not.toThrow();
      lay(pack("dnd-core", two, "../../../"));
      expect(() => sameAsTable(one, table)).toThrow(`Разный Core: у листа ${one}, у стола ${two} в папке ${table}.`);
      expect(() => sameAsTable(sha, table)).not.toThrow();
      lay(url("dnd-core", sha));
      expect(() => sameAsTable(one, table)).toThrow(`у стола ${sha}`);
      lay();
      expect(() => sameAsTable(one, table)).toThrow("у стола не указан");
    } finally { rmSync(table, { recursive: true, force: true }); }
  });
});
