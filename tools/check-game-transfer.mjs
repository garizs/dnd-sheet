// Run from the personal checkout: node tools/check-game-transfer.mjs
// A hero with anything of any book goes to a sheet that has only the SRD, and back home.
// Never write a personal catalogue, character or private game file into the public build.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createServer } from "vite";
import { srdStage } from "./srd-stage.mjs";

const root = resolve(import.meta.dirname, "..");
const categories = ["spells", "classes", "subclasses", "features", "traits", "feats", "races", "subraces", "backgrounds"];

async function open(folder) {
  // Separate module graphs and stores. Neither instance starts a network listener.
  const server = await createServer({
    configFile: false, envDir: false, root, logLevel: "error",
    optimizeDeps: { noDiscovery: true, include: [] }, resolve: { dedupe: ["zustand", "react", "zod"] },
    server: { ws: false, middlewareMode: true, hmr: false, watch: null, fs: { allow: [root, folder] } },
  });
  const api = {};
  for (const file of [
    "data/catalog", "data/personal", "rules/character", "rules/derive", "rules/listedSpells",
    "rules/acts", "state/heroFields", "table/portable", "table/heroTexts", "table/heroFile", "table/heroHome", "table/heroSupplement", "state/store", "state/saves",
  ]) Object.assign(api, await server.ssrLoadModule("/@fs/" + folder.replaceAll("\\", "/") + "/src/" + file + ".ts"));
  return { ...api, close: () => server.close() };
}

const { folder: stage, close } = srdStage();
let home, game;
try {
  home = await open(root);
  game = await open(stage);
} catch (error) {
  await home?.close();
  close();
  throw error;
}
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

// Every field that travels in a file, with the texts and the picture. The clock and the books go their own ways,
// and the journals only grow.
const uncompared = ["updatedAt", "supplement", "log", "resourceHistory"];
function heroData(api, c) {
  const hero = api.withTexts(api.carried(c).character, api.textsOf(c));
  const fields = Object.entries(api.heroFields).filter(([name, rule]) => rule.goes === "file" && !uncompared.includes(name));
  // As a file writes it: a field left empty is the same as one that is not there.
  return JSON.parse(JSON.stringify(Object.fromEntries(fields.map(([name]) => [name, name === "portrait" ? c.portrait : hero[name]]))));
}

function transfer(c, sample) {
  try {
    home.useStore.setState({ transfers: {}, chars: { [c.id]: c }, currentId: c.id });
    const file = game.readHeroFile(home.writeHeroFile(c));
    assert.equal(file.hero.notes, c.notes);
    const remote = game.normalizeCharacter(JSON.parse(JSON.stringify(file.hero)));
    const expected = home.derive(c);
    const sheet = game.derive(remote);
    // Without the captions and the fields the table counts itself, see carried().
    const { profile } = game.carried(remote);
    assert.deepEqual(profile, home.carried(c).profile);
    assert(!JSON.stringify(profile).includes('"supplement"'));
    assert.deepEqual(heroData(game, remote), heroData(home, c));
    assert.deepEqual(cards(game, remote, sheet), cards(home, c, expected));
    for (const field of Object.keys(expected)) {
      if (["features", "traits", "feats", "warnings", "items", "actVars"].includes(field)) continue;
      assert.deepEqual(sheet[field], expected[field], field);
    }
    // And home again: there he is the one of the file, without a second set of the books home has itself.
    home.useStore.setState({ transfers: {}, chars: { [c.id]: { ...c, classes: hero().classes, choices: {}, asi: {}, spells: [] } }, currentId: c.id });
    home.replaceHero(home.readHeroFile(game.writeHeroFile(remote)).hero);
    const back = home.useStore.getState().chars[c.id];
    assert.equal(back.supplement, undefined);
    assert.deepEqual(heroData(home, back), heroData(home, c));
    assert.deepEqual(cards(home, back, home.derive(back)), cards(home, c, expected));
    if (remote.supplement) for (const kind of categories) {
      for (const id of Object.keys(remote.supplement[kind])) {
        assert(!Object.hasOwn(game.catalog[kind], id), "Запись появилась в общем каталоге " + id);
      }
    }
    // The file brings the books of all his next levels too. Only what this hero uses today has been compared above.
    const used = game.heroSupplement(remote);
    if (used) for (const kind of categories) for (const id of Object.keys(used[kind])) covered[kind].add(id);
    count++;
    return remote;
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
  // Every kind of the owner's words and the picture.
  Object.assign(sample, {
    player: "Игрок", alignment: "Нейтральный добрый", story: { history: "Из порта" }, appearance: { eyes: "серые" },
    portrait: "data:image/png;base64,iVBORw0KGgo=",
    inventory: [{ uid: "knife", baseId: "dagger", magicId: null, custom: null, qty: 1, equipped: false, attuned: false, notes: "Подарок" }],
  });
  transfer(sample, "совместное использование нескольких способностей");
  for (const row of rows("subclasses")) transfer(hero(row.class, row.id, 20), row.id);
  for (const row of rows("races")) transfer({ ...hero(), raceId: row.id }, row.id);
  for (const row of rows("subraces")) transfer({ ...hero(), raceId: row.race, subraceId: row.id }, row.id);
  // What a trait lets the player choose: chosen at home, then only at the table.
  for (const row of rows("traits")) for (const pick of row.options ?? []) {
    const race = rows("races").find(x => x.traits.includes(row.id)), subrace = rows("subraces").find(x => x.traits.includes(row.id));
    const c = { ...hero(), raceId: race?.id ?? subrace.race, subraceId: race ? null : subrace.id };
    const picked = { ...c, choices: { [row.id]: [pick] } }, sample = row.id + " / " + pick;
    transfer(picked, sample);
    const late = { ...transfer(c, row.id), choices: picked.choices };
    assert.deepEqual(cards(game, late, game.derive(late)), cards(home, picked, home.derive(picked)), sample + " за столом");
  }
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
  close();
}
