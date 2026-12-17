// Run from the personal checkout after publicSheet(work, ...) in dnd-vtt:
// node tools/check-game-transfer.mjs <work>/sheet-src
// Never write a personal catalogue, character or private game file into the public build.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createServer } from "vite";

if (!process.argv[2]) throw Error("Укажите папку sheet-src, которую подготовила сборка EXE.");
const stage = resolve(process.argv[2]);
const root = resolve(import.meta.dirname, "..");
const categories = ["spells", "classes", "subclasses", "features", "traits", "feats", "races", "subraces", "backgrounds"];

async function open(folder) {
  // Separate module graphs and stores. Neither instance starts a network listener.
  const server = await createServer({
    configFile: false, envDir: false, root, logLevel: "error",
    optimizeDeps: { noDiscovery: true, include: [] }, resolve: { dedupe: ["zustand", "react", "zod"] },
    server: { ws: false, middlewareMode: true, hmr: false, watch: null, fs: { allow: [root, stage] } },
  });
  const api = {};
  for (const file of [
    "data/catalog", "data/personal", "rules/character", "rules/derive", "rules/listedSpells",
    "rules/acts", "table/profile", "table/transfer", "state/store", "state/saves",
  ]) Object.assign(api, await server.ssrLoadModule("/@fs/" + folder.replaceAll("\\", "/") + "/src/" + file + ".ts"));
  return { ...api, close: () => server.close() };
}

const home = await open(root);
const game = await open(stage);
let storage = null;
globalThis.window = { localStorage: { getItem() { return storage; }, setItem(_key, value) { storage = value; } } };
const rows = (kind) => Object.values(home.catalog[kind]);
const covered = Object.fromEntries(categories.map(k => [k, new Set()]));
let count = 0;

function hero(classId = "wizard", subclassId = "evocation", level = 5) {
  const c = home.blankCharacter();
  c.name = "Мира";
  c.notes = "Запись только для владельца";
  c.classes = [{ classId, subclassId, level, hpRolls: [] }];
  c.hp.current = 8;
  Object.assign(c.base, { int: 17, wis: 16, cha: 16 });
  return c;
}

function cards(api, c, sheet) {
  return {
    actions: api.actCards(c, sheet, api.actsFor(c)).map(x => x.name),
    spells: api.listedSpells(c, sheet).map(x => x.spell.name),
    features: sheet.features.map(x => x.feature.id),
    traits: sheet.traits.map(x => x.id),
    feats: sheet.feats.map(x => x.id),
    // Non-player classes absent from the base catalogue don't have a zero counter.
    vars: Object.entries(sheet.actVars).filter(([k, v]) => v || !k.startsWith("lvl.")).sort(),
  };
}

function transfer(c, sample) {
  try {
    home.useStore.setState({ transfers: {}, chars: { [c.id]: c }, currentId: c.id });
    const text = home.exportGameFile(c);
    assert(!text.includes(c.notes));
    const file = game.readGameFile(text);
    const remote = game.normalizeCharacter(JSON.parse(JSON.stringify(file.character)));
    const expected = home.derive(c);
    const sheet = game.derive(remote);
    const wire = JSON.stringify(game.heroProfile(remote));
    assert.equal(wire, JSON.stringify(JSON.parse(text).profile));
    assert(!wire.includes('"supplement"'));
    assert.deepEqual(cards(game, remote, sheet), cards(home, c, expected));
    for (const field of Object.keys(expected)) {
      if (["features", "traits", "feats", "warnings", "items", "actVars"].includes(field)) continue;
      assert.deepEqual(sheet[field], expected[field], field);
    }
    if (remote.supplement) for (const kind of categories) {
      for (const id of Object.keys(remote.supplement[kind])) {
        assert(!Object.hasOwn(game.catalog[kind], id), "Запись появилась в общем каталоге " + id);
        covered[kind].add(id);
      }
    }
    count++;
  } catch (cause) {
    throw Error("Ошибка переноса для " + sample, { cause });
  }
}

try {
  assert(home.catalog.spellList.length > game.catalog.spellList.length, "Нужны личная сборка и отдельная сборка EXE.");
  for (const kind of categories) {
    assert(Object.values(game.catalog[kind]).every(row => !row.source || row.source === "srd"), kind);
  }
  // These are independent calculation probes. Picking a feature here need not
  // form a valid new character in the creation wizard.
  const sample = hero("wizard", "war-magic");
  sample.raceId = "tabaxi";
  sample.backgroundId = "soldier";
  sample.asi["wizard:4"] = { kind: "feat", featId: "lucky" };
  sample.spells = [{ id: "chromatic-orb", classId: "wizard", prepared: true }];
  transfer(sample, "совместное использование нескольких способностей");
  for (const row of rows("subclasses")) transfer(hero(row.class, row.id, 20), row.id);
  for (const row of rows("races")) transfer({ ...hero(), raceId: row.id }, row.id);
  for (const row of rows("subraces")) transfer({ ...hero(), raceId: row.race, subraceId: row.id }, row.id);
  for (const row of rows("backgrounds")) transfer({ ...hero(), backgroundId: row.id }, row.id);
  for (const row of rows("feats")) transfer({ ...hero(), asi: { "wizard:4": { kind: "feat", featId: row.id } } }, row.id);
  for (const row of rows("spells")) {
    if (row.source === "srd" && !row.classes.includes("artificer")) continue;
    const classId = row.classes.includes("artificer") ? "artificer" : row.classes[0] ?? "wizard";
    transfer({ ...hero(classId, null, 20), spells: [{ id: row.id, classId, prepared: true }] }, row.id);
  }
  for (const row of rows("features")) {
    const options = row.choice?.kind === "feature" ? row.choice.options : row.invocations;
    for (const pick of options ?? []) {
      const c = hero(row.class, row.subclass ?? null, 20);
      c.choices[row.id] = [pick];
      transfer(c, row.id + " / " + pick);
    }
    if (row.optional) {
      const c = hero(row.class, row.subclass ?? null, 20);
      c.choices["optional:" + row.class] = [row.id];
      transfer(c, row.id);
    }
  }
  for (const kind of categories) {
    const expected = rows(kind).filter(x => x.source && x.source !== "srd").map(x => x.id);
    assert.deepEqual(covered[kind], new Set(expected), kind);
    console.log(kind, expected.length);
  }
  console.log("Успешных проверок переноса", count);
} finally {
  await home.close();
  await game.close();
}
