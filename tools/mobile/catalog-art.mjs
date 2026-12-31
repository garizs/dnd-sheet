// From the mobile specification. No fetch, game catalogue, demo HTML or images required.
// node tools/mobile/catalog-art.mjs --write       regenerate the ID → filename index
// node tools/mobile/catalog-art.mjs --files       print the sorted, unique delivery list
// node tools/mobile/catalog-art.mjs --audit       print bindings, sources and open gaps
// node tools/mobile/catalog-art.mjs               check the committed index
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { origins } from "./featureart-origins.mjs";
import { motifs, replacements, unsuitable } from "./featureart-gear.mjs";
import { shapes } from "./featureart-shapes.mjs";
import { historicalMatches } from "./featureart-review.mjs";

const docs = new URL("../../docs/mobile/", import.meta.url);
// The registry lives with the components. Next to a checkout of Core it can be regenerated there,
// then run node tools/art.mjs --lock in dnd-core/packages/ui.
const sources = new URL("../../../dnd-core/packages/ui/src/registry/", import.meta.url);
const registry = existsSync(sources) ? sources : new URL("../../node_modules/@garizs/dnd-ui/dist/registry/", import.meta.url);
const indexPath = new URL("art-index.json", registry);
const basePath = new URL("art-bases.json", registry);
const mobilePath = new URL("../../src/data/mobile-art.json", import.meta.url);
const read = name => readFileSync(new URL(name, docs), "utf8").replaceAll("\r\n", "\n");
const json = name => JSON.parse(read(name));
const wiki = "https://bg3.wiki/wiki/File:";
const urls = text => Array.from(text.matchAll(/\]\((https:\/\/bg3\.wiki\/wiki\/File:[^)]+)\)/g), m => m[1]);
function filename(url) {
  assert(url?.startsWith(wiki), "Missing BG3 file page: " + url);
  const file = decodeURIComponent(url.slice(wiki.length)).replaceAll(" ", "_").normalize("NFC");
  assert(/^[\p{L}\d_,.'+’()-]+\.(png|webp)$/u.test(file) && !file.includes(".."), file);
  return file;
}
const rows = name => read(name).split("\n").filter(s => s.startsWith("| `"));
const code = text => text.match(/`([^`]+)`/)?.[1];

// The resource can be shared by many actions. Its price has its own icon, selected
// explicitly from resources.md and resource-sources.md, never by translated label.
const symbols = {
  rage: "Rage_Charges_Icons.png",
  "bardic-inspiration": "Bardic_Inspiration_Resource_Icon.png",
  "channel-divinity": "Channel_Divinity_Charges_Icon.png",
  "channel-divinity-paladin": "Channel_Divinity_Charges_Icon.png",
  "wild-shape": "Wild_Shape_Charges_Icon.png",
  "second-wind": "Second_Wind_Icon.webp",
  "action-surge": "Action_Surge_Icon.webp",
  indomitable: "Indomitable_Icon.webp",
  ki: "Monk_Ki_Icon.png",
  "divine-sense": "Divine_Sense_Icon.webp",
  "lay-on-hands": "Lay_on_Hands_Resource_Icon.png",
  "sorcery-points": "Sorcery_Points_Icons.png",
  "metamagic-adept-points": "Sorcery_Points_Icons.png",
  "arcane-recovery": "Arcane_Recovery_Charges_Icons.png",
  "spell-slot": "Spell_Slot_Icon.png",
  "pact-magic": "Class_Warlock_Badge_Icon.png",
  inspiration: "Inspiration_Icon.png",
  "luck-points": "Luck_Point_Resource_Icon.png",
  "relentless-endurance": "Relentless_Endurance_Icon.webp",
  "superiority-dice": "Superiority_Die_d8_Icon.png",
  "superior-technique-die": "Superiority_Die_d8_Icon.png",
  "act:feat:martial-adept": "Superiority_Die_d8_Icon.png",
  "arcane-archer-arcane-shot": "Arcane_Arrow_Resource_Icon.png",
  "psi-warrior-psionic-dice": "Psionic_Overload_Icon.webp",
  "soulknife-psionic-dice": "Shadow_Blade_Icon.webp",
  "celestial-healing-light": "Healing_Incense_Aura_Icon.webp",
  "divination-portent": "Portent_Icon.webp",
  "abjuration-arcane-ward": "Arcane_Ward_Icon.webp",
  "war-war-priest": "War_Priest_Charges_Icon.png",
  "act:natural-recovery": "Natural_Recovery_Charges_Icon.png",
  "stars-star-map-guiding-bolt": "Star_Map_Resource_Icon.png",
  "stars-cosmic-omen": "Cosmic_Omen_Resource_Icon.png",
  "spores-fungal-infestation": "Fungal_Infestation_Charge_Icon.png",
  "act:wholeness-of-body": "Wholeness_of_Body_Icon.webp",
  "swarmkeeper-writhing-tide": "Writhing_Current_Resource_Icon.png",
  "bladesinging-bladesong": "Bladesong_Resource_Icon.png",
  "wild-magic-tides-of-chaos": "Tides_of_Chaos_Resource_Icon.png",
  "arcane-jolt": "Synaptic_Discharge_Icon.webp",
  "flash-of-genius": "Favourable_Beginnings_Icon.webp",
  "spell-storing-item": "Arcane_Battery_Passive_Feature_Icon.webp",
  "infusion-mind-sharpener": "Mind_Sanctuary_Icon.webp",
  "artificer-infuse-item": "Wild_Magic_Weapon_Infusion_Icon.webp",
  "favored-foe": "Ogre's_Mark_Icon.webp",
};

// Non-default modes of the owner, including two distinct chemical mastery spells.
const ownerArt = {
  "breath-weapon": "feature:trait:breath-weapon",
  "infernal-hellish-rebuke": "spell:hellish-rebuke",
  "infernal-darkness": "spell:darkness",
  "chemical-mastery-greater-restoration": "feature:alchemist-chemical-mastery#1",
  "chemical-mastery-heal": "feature:alchemist-chemical-mastery#2",
  "defensive-field": "feature:armorer-armor-model#2",
  "armorer-guardian-pull": "feature:armorer-perfected-armor#0",
  "genie-genies-vessel-bottles-respite": "feature:genie-genies-vessel#1",
  "treachery-strike": "feature:treachery-aura#1",
};

/** Only the 60 previously unillustrated selectable items and 21 forms were
 * authorised for additional sources. Nothing else can override the registry. */
export function applyMobileArt(index, bindings, additions) {
  const historical = historicalMatches();
  const ids = Object.keys(historical).sort();
  assert.equal(ids.filter(k => k.startsWith("item:")).length, 60);
  assert.equal(ids.filter(k => k.startsWith("beast:")).length, 21);
  assert.deepEqual(Object.keys(additions).sort(), ids, "Unexpected set of mobile illustrations");
  for (const key of ids) {
    const {file, source, reason, kind, license, url, attribution} = additions[key];
    const old = bindings[key];
    assert.equal(index[key], null, "Occupied art key " + key);
    assert(old?.reason && ["pending", "rejected"].includes(old.status), key);
    assert(reason?.trim() && reason !== old.reason, key);
    if (kind === "generated" || kind === "external") {
      assert.equal(file, "sheet-" + key.replace(":", "-") + ".webp", key);
      assert.equal(source, "src/assets/mobile-art/" + file, key);
      if (kind === "external") {
        assert.equal(key, "item:cart");
        assert(license?.trim() && attribution?.trim() && url?.startsWith("https://"), key);
      }
    } else {
      assert(kind === "analogue" || kind === "original", key);
      assert.equal(file, filename(source), key);
    }
    index[key] = file;
    bindings[key] = {
      file, status: kind, source, origin: "mobile-art.json", motif: reason,
      previous: old.file, previousReason: old.reason, previousStatus: old.status,
      sharedWith: ids.filter(id => id !== key && additions[id].file === file),
      reconsidered: historical[key].file === file,
      ...(kind === "external" ? { license, url, attribution } : {}),
    };
  }
}

export function catalogArt() {
  // Only the map of machine identifiers to file names is shipped.
  const index = Object.create(null);
  const bindings = Object.create(null);
  const bases = Object.create(null);
  function put(key, source, origin, status, file) {
    assert(/^[a-z]+:[\w:/#-]+$/.test(key), key);
    assert(!Object.hasOwn(index, key), "Duplicate art key " + key);
    const actual = status === "pending" ? null : filename(source);
    if (file !== undefined) assert.equal(actual, file, "Source mismatch for " + key);
    index[key] = actual;
    bindings[key] = { file: actual, source, origin, status };
  }
  function alias(key, owner) {
    const ref = bindings[owner];
    assert(ref?.file, "Missing " + owner + " for " + key);
    put(key, ref.source, owner, ref.status, ref.file);
  }
  for (const [key, [file, motif]] of Object.entries(origins)) {
    put(key, wiki + encodeURIComponent(file), "featureart-origins.mjs", motif ? "analogue" : "candidate", file);
    if (motif) bindings[key].motif = motif;
  }
  for (const [key, [file, reason]] of Object.entries(shapes)) {
    const status = !file ? "pending" : reason ? "analogue" : "candidate";
    put(key, file && wiki + encodeURIComponent(file), "featureart-shapes.mjs", status, file);
    if (reason) bindings[key][file ? "motif" : "reason"] = reason;
  }
  for (const [prefix, name] of [["badge", "badges.md"], ["spell", "spell-icons.md"]]) {
    const seen = new Set();
    for (const line of rows(name)) {
      const key = prefix + ":" + code(line);
      const [source] = urls(line);
      put(key, source, name, line.split("|")[4].trim());
      assert(!seen.has(index[key]), "Duplicate image for " + key);
      seen.add(index[key]);
    }
  }
  for (const name of ["features", "other-actions", "gear"]) {
    const origin = "registry/" + name + ".json";
    for (const entry of json(origin)) {
      const key = (name === "gear" ? "item:" : "feature:") + entry.id;
      if (name === "gear" && Object.hasOwn(replacements, entry.id)) {
        assert(["analogue", "pending"].includes(entry.status), key);
        const [file, motif] = replacements[entry.id];
        put(key, wiki + encodeURIComponent(file), "featureart-gear.mjs", "analogue", file);
        Object.assign(bindings[key], { motif, previous: entry.file, previousStatus: entry.status });
        continue;
      }
      const add = (suffix, r) => {
        put(key + suffix, r.source, origin, r.status, r.file);
        if (r.status === "analogue" && (r.motif || r.rationale)) {
          bindings[key + suffix].motif = r.motif || r.rationale;
        }
      };
      add("", entry);
      if (entry.status === "pending") bindings[key].reason = entry.rationale;
      if (entry.status === "basis") {
        assert(entry.previewBase && index["item:" + entry.previewBase], "Missing base for " + key);
        bases[entry.id] = entry.previewBase;
      }
      const refusal = name === "gear" && Object.hasOwn(unsuitable, entry.id) && unsuitable[entry.id];
      if (entry.kind === "motif" || refusal) {
        assert(entry.status === "analogue", key);
        assert(refusal || Object.hasOwn(motifs, entry.id), "Unreviewed motif " + key);
        const [approved, review] = refusal ? [false, refusal] : motifs[entry.id];
        bindings[key].review = review;
        if (!approved) {
          Object.assign(bindings[key], { status: "rejected", reason: review });
          index[key] = null;
        }
      }
      for (const [i, variant] of (entry.variants ?? []).entries()) {
        assert.equal(i, variant.index, "Variant order for " + key);
        add("#" + i, variant);
      }
      for (const [context, r] of Object.entries(entry.contexts ?? {})) {
        add("/" + context, r);
        if (entry.id === "trait:breath-weapon") alias("resource:breath-weapon/" + context, key + "/" + context);
      }
      if (entry.parent === "mpmm-celestial-revelation") {
        alias("resource:" + entry.parent + "/" + entry.id.slice("trait:".length), key);
      }
    }
  }

  const samples = json("reference/icons.json");
  for (const [key, name] of [["feature:unarmed-strike", "Unarmed_Strike"], ["condition:concentration", "focus"], ["die:D20", "d20"]]) {
    const ref = samples.find(r => r.sampleKey === name);
    put(key, ref.source, "reference/icons.json", "reference", ref.file);
  }
  const dice = new Map();
  for (const line of rows("damage.md")) {
    const [source, die] = urls(line);
    put((die ? "damage:" : "condition:") + code(line), source, "damage.md", line.includes("Аналог") ? "analogue" : "source");
    if (die) dice.set(filename(die), die);
  }
  const [healing] = urls(read("damage.md")).filter(s => s.endsWith("D6_Healing.png"));
  dice.set(filename(healing), healing);
  // The twelve verified series in damage.md have these five sizes, never d20 or d100.
  assert.equal(dice.size, 12);
  for (const [d6, source] of dice) {
    assert(d6.startsWith("D6_"), d6);
    for (const sides of [4, 6, 8, 10, 12]) {
      const die = d6.replace("D6_", "D" + sides + "_");
      put("die:" + die.slice(0, -4), source.replace(d6, die), "damage.md", "series", die);
    }
  }

  const sources = new Map();
  for (const doc of ["resources.md", "resource-sources.md"]) {
    for (const url of urls(read(doc))) sources.set(filename(url), { url, doc });
  }
  function symbol(key, file) {
    const ref = sources.get(file);
    assert(ref, "Undocumented resource symbol " + file);
    put(key, ref.url, ref.doc, "symbol", file);
  }
  for (const [id, file] of Object.entries(symbols)) symbol("resource:" + id, file);
  symbol("feature:sneak-attack/ranged", "Sneak_Attack_Ranged_Icon.webp");
  alias("feature:sneak-attack/melee", "feature:sneak-attack");
  alias("resource:scribes-awakened-spellbook", "feature:scribes-awakened-spellbook");
  // Concentration held by the item names the charge, not the feature that has made it.
  alias("feature:spell-storing-item", "feature:artificer-spell-storing-item");

  // Each section of the index cites the owner. Resolve personal uses to the
  // specific variant, magic grants to the spell, pool charges to their source.
  const sections = read("resource-index.md").split(/^## /m);
  for (const [i, title] of ["Базовые счётчики", "Особые запасы", "Личные применения", "Встроенная магия"].entries()) {
    const text = sections[i + 1];
    assert(text.startsWith(title), "Check resource index " + title);
    for (const line of text.split("\n").filter(s => s.startsWith("| ") && s.includes("`"))) {
      const [, first, second] = line.split("|");
      const id = code(first);
      const key = "resource:" + id;
      if (id === "signature-spell:<id>" || Object.hasOwn(symbols, id)) continue;
      if (id === "mpmm-celestial-revelation") {
        // The header has no standalone action or icon. Only the three chosen forms have art.
        assert.equal(Object.keys(index).filter(k => k.startsWith(key + "/")).length, 3);
        continue;
      }
      let owner = ownerArt[id];
      if (!owner && i === 1) owner = "feature:" + code(second);
      if (!owner && i === 2) {
        const card = "feature:" + id.slice("act:".length);
        owner = index[card + "#0"] ? card + "#0" : card;
      }
      if (!owner && i === 3) owner = "spell:" + id.split(":").at(-1);
      alias(key, owner);
    }
  }

  applyMobileArt(index, bindings, JSON.parse(readFileSync(mobilePath, "utf8")));
  const files = Array.from(new Set(Object.values(index).filter(Boolean))).sort();
  for (const ref of samples) assert(files.includes(ref.file), "Missing reference " + ref.sampleKey);
  for (const file of sources.keys()) assert(files.includes(file), "Unused resource source " + file);
  assert.equal(new Set(files.map(file => file.toLowerCase())).size, files.length, "Case collision");
  return { index, files, bindings, bases };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { index, files, bindings, bases } = catalogArt();
  const mode = process.argv[2];
  if (mode === "--files") console.log(JSON.stringify(files, null, 2));
  else if (mode === "--audit") console.log(JSON.stringify(bindings, null, 2));
  else {
    assert(!mode || mode === "--write", "Use --files, --audit or --write");
    for (const [path, data] of [[indexPath, index], [basePath, bases]]) {
      const output = JSON.stringify(data, null, 2) + "\n";
      if (mode) writeFileSync(path, output);
      assert(readFileSync(path, "utf8").replaceAll("\r\n", "\n") === output,
        "Regenerate with node tools/mobile/catalog-art.mjs --write");
    }
    const count = status => Object.values(bindings).filter(v => v.status === status).length;
    console.log({ keys: Object.keys(index).length, files: files.length, pending: count("pending"), rejected: count("rejected") });
  }
}
