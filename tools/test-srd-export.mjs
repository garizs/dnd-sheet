// node --test tools/test-srd-export.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { inputs, source } from "./srd-export.mjs";

test("Изолированный экспорт SRD из локальных материалов", (t) => {
  const temp = realpathSync(tmpdir());
  const work = mkdtempSync(join(temp, "sheet-srd-"));
  t.after(() => {
    assert.equal(dirname(realpathSync(work)), temp);
    rmSync(work, { recursive: true });
  });
  const sheet = join(work, "sheet");
  const output = join(work, "Сборка SRD", "src", "data");
  const root = resolve(import.meta.dirname, "..");
  const copy = (file) => {
    const to = join(sheet, file);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(root, file), to);
  };
  for (const file of ["package.json", "tools/build-data.mjs", "tools/srd-export.mjs"]) copy(file);
  for (const file of inputs) copy(file);

  // Reading any of these private inputs as data or code should break the build.
  const forbidden = [
    "data/books/local/book.json", "data/guide/classes.json", "data/ru/parts/features-1.99.json",
    "src/data/gen/spells.json",
  ];
  for (const file of forbidden) {
    assert.throws(() => source(join(root, file)), /Неизвестный источник/);
    mkdirSync(dirname(join(sheet, file)), { recursive: true });
    writeFileSync(join(sheet, file), "INVALID PRIVATE INPUT");
  }
  const run = (...args) => execFileSync(process.execPath, ["tools/build-data.mjs", ...args], {
    cwd: sheet, stdio: "pipe", windowsHide: true,
  });
  assert.throws(() => run("--srd-only"), /Usage/);
  assert.throws(() => run("--srd-only", "relative"), /абсолютный путь/);
  const internal = join(sheet, "src/data/new");
  assert.throws(() => run("--srd-only", internal), /вне проекта/);
  assert.ok(!existsSync(internal));
  run("--srd-only", output);
  assert.throws(() => run("--srd-only", output), /уже существует/);
  for (const file of forbidden) assert.equal(readFileSync(join(sheet, file), "utf8"), "INVALID PRIVATE INPUT");

  assert.deepEqual(readdirSync(output), ["gen"]);
  const read = (name) => JSON.parse(readFileSync(join(output, "gen", name + ".json"), "utf8"));
  const categories = ["spells", "classes", "subclasses", "features", "races", "subraces", "traits", "feats", "backgrounds"];
  const names = [...categories, "equipment", "magicItems", "guide", "ref"].map((name) => name + ".json");
  assert.deepEqual(readdirSync(join(output, "gen")).sort(), names.sort());
  for (const name of categories) assert.ok(read(name).every((row) => row.source === "srd"));
  assert.deepEqual(read("guide"), { classes: {}, subclasses: {}, races: {}, backgrounds: {}, glossary: [] });
  assert.equal(read("spells").length, 319);
  const spells = new Map(read("spells").map((s) => [s.id, s]));
  for (const id of ["blade-barrier", "disintegrate", "fire-shield", "fire-storm",
    "forbiddance", "forcecage", "guardian-of-faith", "guards-and-wards",
    "meteor-swarm", "mirage-arcane", "prismatic-wall", "private-sanctum",
    "programmed-illusion", "silent-image", "storm-of-vengeance", "telekinesis", "teleport",
    "wall-of-fire", "wall-of-ice", "wall-of-thorns", "wind-wall"]) {
    assert.equal(spells.get(id).aoe, null);
    assert.ok(spells.get(id).desc.length);
  }
  for (const id of ["black-tentacles", "entangle", "grease"]) {
    assert.equal(spells.get(id).aoe.name, "квадрат на земле");
    assert.equal(spells.get(id).aoe.size, id === "grease" ? 10 : 20);
  }
  assert.deepEqual(spells.get("gust-of-wind").aoe, { type: "line", size: 60, name: "линия" });
  for (const [id, radius] of [["earthquake", 100], ["spike-growth", 20], ["teleportation-circle", 5]]) {
    assert.equal(spells.get(id).aoe.name, "круг на земле");
    assert.equal(spells.get(id).aoe.size, radius);
  }
  assert.deepEqual(spells.get("tiny-hut").aoe, { type: "sphere", size: 10, name: "купол" });
  assert.deepEqual(spells.get("sunburst").aoe, { type: "sphere", size: 60, name: "сфера" });
  assert.deepEqual(spells.get("fireball").aoe, { type: "sphere", size: 20, name: "сфера" });
  const magic = read("magicItems");
  assert.equal(magic.find((i) => i.id === "hammer-of-thunderbolts").attune, true);
  assert.equal(magic.find((i) => i.id === "weapon-1").attune, false);
  const life = read("subclasses").find((s) => s.id === "life");
  assert.equal(life.spellMode, "always");
  assert.deepEqual(life.spells.filter((s) => s.level === 7).map((s) => s.spell).sort(),
    ["death-ward", "guardian-of-faith"]);
  assert.ok(read("spells").some((s) => s.id === "guardian-of-faith"));
  assert.equal(read("features").length, 409);
  // Every choice the SRD gives has to be there: a class taken at the table has no other source for it.
  const features = new Map(read("features").map((f) => [f.id, f])), land = read("subclasses").find((s) => s.id === "land");
  const lands = ["arctic", "coast", "desert", "forest", "grassland", "mountain", "swamp"].map((id) => "circle-of-the-land-" + id);
  assert.deepEqual(land.levels.filter((l) => l.features.includes("circle-of-the-land")).map((l) => l.level), [3]);
  assert.equal(features.get("circle-of-the-land").level, 3);
  assert.deepEqual(features.get("circle-of-the-land").choice.options, lands);
  assert.deepEqual([...new Set(land.spells.map((s) => s.feature))].sort(), lands);
  assert.deepEqual(features.get("bonus-proficiencies").effects, [{ k: "skillChoice", n: 3 }]);
  for (const [id, n] of [["bard", 3], ["monk", 1]]) {
    const tools = id + "-starting-tools";
    assert.ok(read("classes").find((c) => c.id === id).levels[0].features.includes(tools));
    assert.deepEqual(features.get(tools).effects.map((e) => [e.k, e.n]), [["toolChoice", n]]);
    assert.ok(features.get(tools).effects[0].from.includes("lute"));
  }
  const reincarnate = read("spells").find((spell) => spell.id === "reincarnate");
  assert.equal(reincarnate.src, "srd:174");
  assert.ok(reincarnate.desc.includes("| 01-04 | Драконорождённый |"));
  assert.ok(reincarnate.desc.includes("| 97-00 | Тифлинг |"));
  const equipment = read("equipment");
  assert.match(equipment.find((item) => item.id === "lance").desc.join(" "), /5 футов.*верхом/);
  assert.match(equipment.find((item) => item.id === "net").desc.join(" "), /Сл 10.*5 рубящего урона/);
});
