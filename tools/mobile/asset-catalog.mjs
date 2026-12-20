// A build-time cross-check, deliberately outside src. No registry or extra
// pictures are shipped with the personal sheet by this audit.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runnerImport } from "vite";
import { packedName } from "../../src/data/art-url.ts";
import { catalogArt } from "./catalog-art.mjs";
import { labels } from "./asset-catalog-labels.mjs";
import { consumerMap } from "./asset-catalog-usage.mjs";
import { verifyFills, verifyDuplicates } from "./featureart-review.mjs";

const read = path => JSON.parse(readFileSync(path,"utf8"));
const load = async path => (await runnerImport("./src/" + path + ".ts", { configFile:false, logLevel:"silent" })).module;
// Only the rule functions are executed here. Their CSS is compiled by the
// ordinary Vite build and measured in the phone tests, not interpreted by Node.
const loadUI = async path => (await runnerImport("./src/ui/" + path + ".tsx", {
  configFile:false, logLevel:"silent", plugins:[{
    name:"asset-check-styles", enforce:"pre",
    resolveId(id) { if (id.endsWith(".css")) return "\0asset-check-style"; },
    load(id) { if (id === "\0asset-check-style") return "export {}"; },
  }],
})).module;
const byValue = object => Object.groupBy(Object.keys(object), key => object[key]);
const assetGroup = ["feature","item","resource","badge","beast","beastact","spell","condition","damage","race","background","die"];

async function generators({ index, bases }, api) {
  const { ACTS, ACT_BATCHES } = await load("data/acts/index");
  const { defsFor, BASE_ACTIONS } = await load("rules/acts");
  const { actArt } = await load("rules/abilityList");
  const { variableResourceArt } = await load("rules/resourcesHistory");
  const { slotArt } = await load("rules/resourcesSlot");
  const { resourceArt } = await loadUI("Cost");
  const { itemArt, imageSource } = await loadUI("Art");
  // Distinguish the ID produced by a rule from the ID stored in the image
  // index. For a single option the former ends in #0, the latter may not.
  const outputs = new Map();
  const used = new Set();
  const check = (actual, key) => {
    assert(index[key], "Missing registered image " + key);
    assert.equal(api.fileForArt(actual), index[key], actual);
    assert.equal(imageSource(actual), api.resolveAssetId(key).src, actual);
    if (actual !== key) assert.equal(actual, key + "#0", "Unexpected alias " + actual);
    outputs.set(actual, key);
  };
  const original = Object.values(ACT_BATCHES).flatMap(batch => Object.keys(batch)).sort();
  assert.deepEqual(Object.keys(ACTS).sort(), original, "Duplicate ability owner");
  const contexts = new Set(["sneak-attack","trait:breath-weapon","feat:elemental-adept","feat:magic-initiate"]);
  const ownerKeys = Object.keys(index).filter(key => key.startsWith("feature:"));
  for (const base of BASE_ACTIONS) assert(ACTS["base:" + base.id], base.id);
  for (const key of original) {
    const definitions = defsFor(ACTS, key);
    const base = "feature:" + key;
    assert(index[base] && definitions.length, key);
    const variants = ownerKeys.filter(k => k.startsWith(base + "#"));
    assert.equal(variants.length, definitions.length > 1 ? definitions.length : 0, key);
    if (contexts.has(key)) {
      assert.equal(definitions.length, 1);
      const options = ownerKeys.filter(k => k.startsWith(base + "/"));
      assert(options.length > 1, base);
      for (const option of options) {
        const suffix = option.slice(base.length + 1);
        const [type, shape] = suffix.split("/");
        const card = { key, id:key + "#0" };
        const c = { choices:{ [key]:[suffix] } };
        const sheet = { breath:{type, area:{type:shape}} };
        check(actArt(card,c,sheet,suffix === "ranged"), option);
        if (key === "trait:breath-weapon") {
          check(variableResourceArt("breath-weapon", c, sheet), "resource:breath-weapon/" + suffix);
          check(resourceArt("breath-weapon", c, sheet), "resource:breath-weapon/" + suffix);
        }
        used.add(option);
      }
      continue;
    }
    for (const [i] of definitions.entries()) {
      const card = { key, id:key + "#" + i };
      const expected = variants.length ? base + "#" + i : base;
      check(actArt(card, {choices:{}}, {}), expected);
      used.add(expected);
    }
  }
  // The unicorn is a selected form of the summon, not a third ACTS
  // command. The hawk's separate reaction retains index 1.
  const unicorn = "feature:shepherd-spirit-totem/unicorn";
  assert.equal(index[unicorn], "Aspect_of_the_Beast_Stallion_Icon.webp");
  {
    assert.equal(defsFor(ACTS,"shepherd-spirit-totem").length, 2);
    assert(!index["feature:shepherd-spirit-totem#2"]);
    const forms = ["#0","#1","/unicorn"].map(suffix => index["feature:shepherd-spirit-totem" + suffix]);
    assert.equal(new Set(forms).size, 3);
    const view = readFileSync("src/ui/profiles/circles.tsx","utf8");
    assert(view.includes("/unicorn"), "Unreachable unicorn totem art");
    used.add(unicorn);
  }
  for (const k of ownerKeys) if (k.includes("/") || k.includes("#")) assert(used.has(k), "Orphan variant " + k);
  for (const item of read("src/data/gen/equipment.json")) check(itemArt({baseId:item.id}), "item:" + item.id);
  for (const item of read("src/data/gen/magicItems.json")) {
    if (item.variants.length) {
      assert(item.variants.every(v => index["item:" + v]), item.id);
      continue;
    }
    const preview = bases[item.id];
    check(itemArt({baseId:preview, magicId:item.id}), "item:" + item.id);
    if (preview) {
      const other = preview === "dagger" ? "club" : "dagger";
      check(api.itemArtKey(other, item.id), "item:" + other);
    }
  }
  assert.equal(api.itemArtKey(null, null), "");
  assert.equal(api.fileForArt("item:unlisted-personal-entry"), undefined);
  for (const key of Object.keys(index)) {
    if (key.startsWith("die:")) {
      const [, n, material] = /^die:D(\d+)(?:_(\w+))?$/.exec(key);
      const kinds = material === "Physical" ? ["piercing","slashing","bludgeoning",undefined] : [material?.toLowerCase()];
      for (const kind of kinds) check(api.dieArt(Number(n), kind), key);
    }
    if (key.startsWith("resource:mpmm-celestial-revelation/")) {
      const [id, form] = key.slice(9).split("/");
      check(variableResourceArt(id, {choices:{[id]:[form]}}), key);
      check(resourceArt(id, {choices:{[id]:[form]}}), key);
    } else if (key.startsWith("resource:") && !key.includes("/")) {
      const id = key.slice(9);
      if (id === "breath-weapon") {
        // The resource owner only supplies metadata. Without ancestry the
        // UI requests a choice and never substitutes the owner's picture.
        assert.equal(resourceArt(id), "");
        continue;
      }
      check(resourceArt(id), key);
      if (id.startsWith("act:mystic-arcanum-")) {
        const spellId = { 6:"circle-of-death", 7:"finger-of-death", 8:"dominate-monster", 9:"foresight" }[id.match(/\d/)[0]];
        const chosen = { resourceId:id, spellId };
        check(resourceArt(id, undefined, { racialSpells:[chosen] }), "spell:" + chosen.spellId);
      }
    }
    if (key.startsWith("spell:")) {
      assert.equal(api.fileForArt("resource:signature-spell:" + key.slice(6)), index[key], key);
    }
  }
  check(resourceArt("pact"), "resource:pact-magic");
  check(resourceArt("slot:2"), "resource:spell-slot");
  check(resourceArt("created:2"), "resource:spell-slot");
  check(resourceArt("ally"), "resource:bardic-inspiration");
  check(resourceArt("whispers"), "feature:soulknife-psionic-power#2");
  check(slotArt("pact"), "resource:pact-magic");
  check(slotArt("spell"), "resource:spell-slot");
  assert.equal(api.dieArt(100), "");
  return { used, outputs };
}

function systemRows(source, api, registry) {
  const out = [];
  const families = [
    ["icon", registry.systemSymbols, "Системные значки"],
    ["glyph", registry.systemGlyphs, "Текстовые знаки"],
    ["drawing", registry.systemDrawings, "Состояния и игровые маркеры"],
    ["app", registry.systemFiles, "Значки приложения"],
  ];
  for (const [family, records, label] of families) for (const [key, meta] of Object.entries(records)) {
    assert.match(key, /^system:[a-z0-9-]+$/);
    assert.deepEqual(api.resolveAssetId(key), { kind:family, id:key, source:meta }, key);
    assert.equal(api.resolveGameArt(key), undefined, key);
    assert(!/^(?:https?:|\/\/|data:)/.test(meta.source), key);
    const file = family === "app" ? meta.source : null;
    const component = family === "drawing" ? meta.source : "src/ui/library/SystemSymbol.tsx";
    const paths = file ? meta.consumers : [component];
    const locations = paths.map(path => {
      const lines = file ? readFileSync(path,"utf8").split(/\r?\n/) : source.get(path);
      assert(lines, "Unreachable symbol source " + path);
      const token = file ? file.split("/").at(-1) : family === "drawing" ? meta.component : "resolveSystemSymbol(id)";
      const line = lines.findIndex(s => s.includes(token)) + 1;
      assert(line, "Missing symbol consumer " + token + " at " + path);
      return { path, line, label };
    });
    out.push({ key, name:meta.name, family:label, kind:"system", status:family, file,
      source:meta.source, locations, state:"used" });
  }
  return out;
}

export async function assetCatalog() {
  const catalog = catalogArt();
  const { index, files, bases, bindings } = catalog;
  const lock = read("src/data/bg3-lock.json");
  assert.deepEqual({ ...index }, read("src/data/art-index.json"));
  assert.deepEqual({ ...bases }, read("src/data/art-bases.json"));
  assert.deepEqual(files, Object.keys(lock).sort());
  verifyDuplicates(Object.values(byValue(lock)).filter(group => group.length > 1));
  verifyFills(catalog, read("src/data/mobile-art.json"), lock);
  const api = { ...await load("data/art"), ...await load("ui/library/assets") };
  const registry = await load("ui/library/symbolRegistry");
  for (const key of ["system:missing", "system:__proto__", "item:toString", "https://example.invalid/image.png",
    "../icons/x.png", "data:image/svg+xml,none", "constructor", ""]) assert.equal(api.resolveAssetId(key), undefined, key);
  const semantic = labels(catalog);
  const { point, direct, source } = consumerMap(catalog, api);
  const { used, outputs } = await generators(catalog, api);
  const related = byValue(index);
  const rows = Object.entries(bindings).map(([key,b]) => {
    const [prefix] = key.split(":");
    assert(assetGroup.includes(prefix), key);
    assert.equal(api.fileForArt(key), b.file ?? undefined, key);
    const meta = semantic.get(key);
    const { state, locations } = point(key, meta, used);
    const { file, status, origin } = b;
    const alias = bindings[origin] ? origin : undefined;
    if (alias) assert.equal(index[alias], file, key);
    const kind = !file ? "heading" : ["external","generated"].includes(status) ? status :
      status === "Аналог" || status === "analogue" || status.startsWith("Эскиз") ? "analogue" : "bg3";
    const path = file ? "assets/" + packedName(file, lock[file]) : null;
    const actual = api.resolveAssetId(key);
    assert.equal(api.resolveSystemSymbol(key), undefined, key);
    assert.deepEqual(actual, api.resolveGameArt(key), key);
    if (file) {
      assert.equal(actual.kind, "art", key);
      assert.equal(actual.file, file, key);
      assert.equal(actual.src, "/" + path, key);
    } else assert.equal(actual, undefined, key);
    return {
      key, name:meta.name, category:meta.category, family:meta.family, file, path, origin, status, kind,
      source:b.source, reason:b.motif || b.review || meta.detail || undefined,
      license:b.license, attribution:b.attribution, url:b.url, related:file ? related[file].filter(id => id !== key) : [],
      state, locations, generates:used.has(key) || outputs.has(key),
      role:meta.role, groupOnly:meta.groupOnly || undefined, direct:direct.has(key), alias,
    };
  });
  return [...rows, ...systemRows(source,api,registry)];
}
