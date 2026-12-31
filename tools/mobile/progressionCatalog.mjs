// node tools/mobile/progressionCatalog.mjs
// Compare the working sheet's generated catalog to a real, isolated SRD export.
// This checks the data before bundling. It makes no assertions about the UI.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";

const root = resolve(import.meta.dirname, "../..");
const reportDir = join(root, "test-results/mobile/spellart");
// Full catalog, SRD export. The starting tools of the bard and the monk belong to both: SRD 5.1, Bard and Monk, "Proficiencies".
const counts = {
  classes: [13, 12], subclasses: [108, 12], features: [1134, 409], spells: [477, 319],
  races: [26, 9], subraces: [51, 4], traits: [148, 38], backgrounds: [25, 1], feats: [73, 1],
  equipment: [237, 237], magicItems: [362, 362],
};
const base = {
  barbarian: "berserker", bard: "lore", cleric: "life", druid: "land", fighter: "champion",
  monk: "open-hand", paladin: "devotion", ranger: "hunter", rogue: "thief", sorcerer: "draconic",
  warlock: "fiend", wizard: "evocation",
};
function catalog(dir, srd) {
  const books = Object.fromEntries(Object.entries(counts).map(([kind, limits]) => {
    const rows = JSON.parse(readFileSync(join(dir, "gen", kind + ".json"), "utf8"));
    assert.equal(rows.length, limits[Number(srd)], kind);
    const result = new Map();
    for (const row of rows) {
      assert.ok(row.id && !result.has(row.id), kind + " duplicate or absent id " + row.id);
      if (srd && !["equipment", "magicItems"].includes(kind)) assert.equal(row.source, "srd", kind + "/" + row.id);
      result.set(row.id, row);
    }
    return [kind, result];
  }));
  const classes = [...Object.keys(base), ...(srd ? [] : ["artificer"])];
  assert.deepEqual([...books.classes.keys()].sort(), classes.sort());
  for (const cls of books.classes.values()) {
    assert.deepEqual(cls.levels.map(l => l.level), Array.from({length: 20}, (_, i) => i + 1), cls.id);
    if (srd) assert.deepEqual(cls.subclasses, [base[cls.id]]);
    const children = [...books.subclasses.values()].filter(s => s.class === cls.id).map(s => s.id);
    assert.deepEqual([...cls.subclasses].sort(), children.sort(), cls.id);
  }
  for (const sub of books.subclasses.values()) {
    assert.ok(books.classes.has(sub.class), sub.id);
    for (const { spell, feature } of sub.spells) {
      assert.ok(books.spells.has(spell), sub.id + " → " + spell);
      if (feature) assert.ok(books.features.has(feature), sub.id + " → " + feature);
    }
  }
  for (const row of [...books.classes.values(), ...books.subclasses.values()]) {
    for (const level of row.levels) {
      assert.ok(level.level >= 1 && level.level <= 20, row.id);
      for (const key of level.features) assert.ok(books.features.has(key), row.id + " → " + key);
    }
  }
  for (const row of books.features.values()) {
    const choices = row.invocations ?? (row.choice?.kind === "feature" ? row.choice.options : []);
    for (const key of choices) assert.ok(books.features.has(key), row.id + " → " + key);
  }
  for (const row of books.spells.values()) {
    for (const key of row.classes) assert.ok(books.classes.has(key), row.id + " → " + key);
  }
  return books;
}

function summary(books) {
  return {
    counts: Object.fromEntries(Object.entries(books).map(([kind, map]) => [kind, map.size])),
    paths: Object.fromEntries([...books.classes.values()].map(row => [row.id, row.subclasses])),
    pathsBySource: Object.groupBy([...books.subclasses.values()].map(({ id, source }) => ({ id, source })), row => row.source),
  };
}

const tempParent = resolve(tmpdir());
const temp = mkdtempSync(join(tempParent, "spellart-audit-"));
const out = join(temp, "srd");
mkdirSync(reportDir, { recursive: true });
const report = join(reportDir, "catalog.json");
const save = value => writeFileSync(report, JSON.stringify(value, null, 2) + "\n");
try {
  execFileSync(process.execPath, [join(root, "tools/build-data.mjs"), "--srd-only", out], { cwd: root, stdio: "inherit" });
  const full = catalog(join(root, "src/data"), false);
  const srd = catalog(out, true);
  for (const [kind, map] of Object.entries(full)) {
    const inventory = ["equipment", "magicItems"].includes(kind);
    const expected = [...map.values()].filter(row => inventory || row.source === "srd").map(row => row.id);
    assert.deepEqual([...srd[kind].keys()].sort(), expected.sort(), "SRD ids · " + kind);
  }
  const result = { status: "passed", full: summary(full), srd: summary(srd) };
  save(result);
  console.table({ full: result.full.counts, srd: result.srd.counts });
} catch (error) {
  save({ status: "failed", error: String(error) });
  throw error;
} finally {
  if (dirname(temp) === tempParent) rmSync(temp, { recursive: true, force: true });
}
