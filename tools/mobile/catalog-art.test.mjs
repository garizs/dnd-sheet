import { describe, expect, it } from "vitest";
import { usesResourceId } from "@garizs/dnd-core/acts";
import { ACTS } from "../../src/data/acts/index";
import { fileForArt, itemArtKey, dieArt } from "../../src/data/art";
import { catalog } from "../../src/data/catalog";
import { imageSource } from "../../src/ui/Art";
import lock from "../../src/data/bg3-lock.json";
import actual from "../../src/data/art-index.json";
import bases from "../../src/data/art-bases.json";
import { packedName } from "../../src/data/art-url";
import { applyMobileArt, catalogArt } from "./catalog-art.mjs";
import { failedMatches, historicalMatches, verifyFills } from "./featureart-review.mjs";
import { isLocalArt, resolveAsset, sourceURL } from "./art-source.mjs";
import additions from "../../src/data/mobile-art.json";
import gear from "../../docs/mobile/registry/gear.json";
import monsters from "../../sources/srd/en/5e-SRD-Monsters.json";

const { index, files, bindings } = catalogArt();
const keys = prefix => Object.keys(index).filter(k => k.startsWith(prefix + ":"));
const idKeys = (prefix, ...collections) => collections.flatMap(c => Object.keys(c).map(id => prefix + ":" + id)).sort();

describe("Registry against the mobile specification", () => {
  it("uses lowercase output paths and only shares them for identical originals", () => {
    const hashes = new Map();
    for (const [file, hash] of Object.entries(lock)) {
      const url = packedName(file, hash);
      expect(url).toMatch(/^bg3-p\d+-[a-f0-9]{24}\.(webp|png)$/);
      if (hashes.has(url)) expect(hashes.get(url), file).toBe(hash);
      hashes.set(url, hash);
    }
  });

  it("covers all selectable objects, with independent checks on every previously missing drawing", () => {
    const objects = [...keys("beast"), ...gear.filter(x => !x.groupOnly).map(x => "item:" + x.id)];
    expect(objects).toHaveLength(578 + 89);
    expect(objects.filter(key => !index[key])).toEqual([]);
    expect(failedMatches(bindings)).toEqual({});
    expect(Object.keys(verifyFills({index, bindings}, additions, lock))).toHaveLength(81);
    for (const [key, { file, reason }] of Object.entries(historicalMatches())) {
      expect(bindings[key].reconsidered).toBe(file === index[key]);
      expect(bindings[key].motif).not.toBe(reason);
      expect(fileForArt(key), key).toBe(additions[key].file);
      expect(imageSource(key), key).toBeTruthy();
    }
    expect(fileForArt("beast:quipper")).toBe("FOOD_Fish_B_Faded.png");
    expect(fileForArt("item:immovable-rod")).not.toBe(fileForArt("item:blowgun"));
    expect(fileForArt("item:pipes-of-the-sewers")).not.toBe(fileForArt("item:shawm"));
    expect(new Set(gear.filter(x => x.id.startsWith("ioun-stone-of-"))
      .map(x => fileForArt("item:" + x.id))).size).toBe(14);
  });

  it("rejects an override, omitted source or undocumented replacement", () => {
    const previous = historicalMatches();
    const {["item:abacus"]:abacus, ...other} = additions;
    expect(() => applyMobileArt(index, bindings, other)).toThrow();
    expect(() => applyMobileArt(index, bindings, {...other,"item:dagger":abacus})).toThrow();
    expect(() => applyMobileArt(index, bindings, additions)).toThrow(/Occupied art key/);
    const missing = {...bindings, "item:abacus": {file:null, status:"pending"}};
    expect(failedMatches(missing)).toEqual({"item:abacus":previous["item:abacus"]});
  });

  it("pins the 53 files shipped with the sheet, with no network or cache fallback", async () => {
    const local = files.filter(isLocalArt);
    expect(local).toHaveLength(53);
    for (const file of local) {
      const entry = await resolveAsset(file, lock[file]);
      expect(entry.path.replaceAll("\\","/")).toContain("/src/assets/mobile-art/" + file);
      expect(entry.size).toBeGreaterThan(0);
      expect(() => sourceURL(file)).toThrow();
    }
    expect(isLocalArt("../sheet-item-abacus.webp")).toBe(false);
    await expect(resolveAsset("sheet-item-abacus.webp", "0".repeat(64))).rejects.toThrow(/Изменён/);
    await expect(resolveAsset("sheet-item-absent.webp")).rejects.toThrow(/ENOENT/);
    await expect(resolveAsset("sheet-item-../abacus.webp")).rejects.toThrow();
  });

  it("contains only file names and explicit gaps in the runtime index", () => {
    expect(actual).toEqual(index);
    expect(bases).toEqual(catalogArt().bases);
    expect(Object.keys(lock).sort()).toEqual(files);
    for (const [key, file] of Object.entries(index)) {
      if (!file) {
        expect(bindings[key].reason, key).toBeTruthy();
        expect(imageSource(key)).toBeUndefined();
        continue;
      }
      expect(lock[file], file).toMatch(/^[0-9a-f]{64}$/);
      const source = imageSource(key);
      expect(source, key).toBe(import.meta.env.BASE_URL + "assets/" + packedName(file, lock[file]));
      expect(source.endsWith(file.slice(file.lastIndexOf(".")))).toBe(true);
    }
  });

  it("has 121 distinct class emblems and 477 distinct spells, regardless of aliases", () => {
    expect(keys("badge").sort()).toEqual(idKeys("badge", catalog.classes, catalog.subclasses));
    expect(keys("spell").sort()).toEqual(idKeys("spell", catalog.spells));
    for (const [type, count] of [["badge", 121], ["spell", 477]]) {
      expect(new Set(keys(type).map(k => lock[fileForArt(k)])).size).toBe(count);
    }
  });

  it("maps each race, subrace and background with a visual rationale for analogues", () => {
    expect(keys("race").sort()).toEqual(idKeys("race", catalog.races, catalog.subraces));
    expect(keys("background").sort()).toEqual(idKeys("background", catalog.backgrounds));
    const origins = [...keys("race"), ...keys("background")];
    expect(new Set(origins.map(k => lock[fileForArt(k)])).size).toBe(102);
    for (const k of origins) if (bindings[k].status === "analogue") expect(bindings[k].motif).toBeTruthy();
  });

  it("resolves the seven ART-01 objects to the selected files with no code path for alternate art", () => {
    for (const [key, file] of Object.entries({
      "badge:open-hand": "Class_Monk_Open_Hand_Badge_Icon.png",
      "badge:evocation": "Class_Wizard_Evocation_Badge_Icon.png",
      "item:dagger": "Dagger_Icon.png",
      "feature:flurry-of-blows#0": "Flurry_of_Blows_Icon.webp",
      "spell:fireball": "Fireball_Icon.webp",
      "spell:fire-bolt": "Fire_Bolt_Icon.webp",
      "spell:fly": "Grant_Flight_Icon.webp",
    })) expect(fileForArt(key)).toBe(file);
    expect(imageSource("spell:fireball")).not.toBe(imageSource("spell:fire-bolt"));
    for (const k of ["", "constructor", "__proto__", "item:unknown", "spell:Огненный шар", "feature:flurry-of-blows#1"]) {
      expect(fileForArt(k)).toBeUndefined();
    }
  });

  it("covers all 1130 features and the 231 remaining card owners, preserving original indices", () => {
    expect(Object.keys(catalog.features)).toHaveLength(1130);
    expect(Object.keys(ACTS).filter(id => !catalog.features[id])).toHaveLength(231);
    for (const id of Object.keys(catalog.features)) expect(fileForArt("feature:" + id), id).toBeTruthy();
    let variants = 0;
    for (const [id, entry] of Object.entries(ACTS)) {
      const cards = Array.isArray(entry) ? entry : [entry];
      if (cards.length > 1) variants += cards.length;
      const key = "feature:" + id;
      for (const [i, card] of cards.entries()) {
        const art = fileForArt(key + "#" + i);
        expect(art, key).toBeTruthy();
        if (cards.length === 1) expect(art).toBe(fileForArt(key));
        if (card.uses) expect(fileForArt("resource:" + usesResourceId(id, i)), key).toBeTruthy();
        if (card.cost?.res && card.cost.res !== "mpmm-celestial-revelation") {
          expect(fileForArt("resource:" + card.cost.res), card.cost.res).toBeTruthy();
        }
      }
      expect(fileForArt(key + "#" + cards.length)).toBeUndefined();
    }
    expect(variants).toBe(213);
    expect([0, 1, 2].map(i => fileForArt("feature:open-hand-technique#" + i))).toEqual([
      "Flurry_of_Blows_Topple_Icon.webp", "Flurry_of_Blows_Push_Icon.webp", "Flurry_of_Blows_Stagger_Icon.webp",
    ]);
    expect(fileForArt("feature:deflect-missiles#1")).toBe("Deflect_Missiles_Redirect.webp");
  });

  it("covers 599 item IDs, retaining the real basis and skipping only unavailable group headings", () => {
    expect(keys("item").sort()).toEqual(idKeys("item", catalog.equipment, catalog.magicItems));
    expect(keys("item").filter(k => bindings[k].status === "pending").sort()).toEqual(["item:carpet-of-flying","item:figurine-of-wondrous-power"]);
    expect(keys("item").filter(k => bindings[k].previousStatus === "rejected")).toHaveLength(23);
    expect(keys("item").filter(k => bindings[k].review || bindings[k].previousStatus === "rejected")).toHaveLength(33);
    expect(fileForArt("item:whip")).toBe("Broken_Cane_Faded.png");
    expect(fileForArt("item:whip")).not.toBe(fileForArt("spell:thorn-whip"));
    expect(fileForArt("item:portable-hole")).toBe("Black_Hole_Condition_Icon.webp");
    expect(fileForArt("item:goggles-of-night")).toBe("Sticker_Cosmetic_Glasses_A.webp");
    expect(fileForArt("item:playing-card-set")).toBe("Book_Note_U_Item_Icon.png");
    expect(Object.keys(bases)).toHaveLength(32);
    for (const [id, base] of Object.entries(bases)) {
      expect(catalog.equipment[base]).toBeDefined();
      expect(itemArtKey(base, id)).toBe("item:" + id);
    }
    expect(itemArtKey("dagger", "weapon-1")).toBe("item:dagger");
    expect(itemArtKey("longsword", "sun-blade")).toBe("item:sun-blade");
    expect(itemArtKey("quarterstaff", "staff-of-power")).toBe("item:staff-of-power");
    expect(fileForArt(itemArtKey("dagger", "unknown"))).toBeUndefined();
    expect(fileForArt(itemArtKey(null, null))).toBeUndefined();
  });

  it("tracks every local wild shape and all its SRD actions, including all supplemental silhouettes", () => {
    const forms = monsters.filter(m => (m.type === "beast" && m.challenge_rating <= 6)
      || (m.type === "elemental" && m.index.endsWith("-elemental")));
    const actions = forms.flatMap(m => (m.actions ?? []).map(a => a.name.toLowerCase().replaceAll(" ", "-")));
    expect(forms).toHaveLength(89);
    expect(keys("beast").sort()).toEqual(forms.map(m => "beast:" + m.index).sort());
    expect(keys("beastact").sort()).toEqual([...new Set(actions.map(a => "beastact:" + a))].sort());
    for (const id of keys("beastact")) expect(fileForArt(id), id).toBeTruthy();
    for (const id of keys("beast")) expect(fileForArt(id), id).toBeTruthy();
    expect(fileForArt("beast:camel")).toBe("sheet-beast-camel.webp");
    expect(fileForArt("beast:wolf")).toBe("Wild_Shape_Wolf_Icon.webp");
    expect(fileForArt("resource:scribes-awakened-spellbook")).toBe(fileForArt("feature:scribes-awakened-spellbook"));
  });

  it("keeps embedded spell use, form, class, element and attack context apart", () => {
    expect(fileForArt("resource:signature-spell:fly")).toBe(fileForArt("spell:fly"));
    expect(fileForArt("resource:ranger-primal-awareness:speak-with-animals")).toBe(fileForArt("spell:speak-with-animals"));
    expect(fileForArt("resource:spell-slot")).not.toBe(fileForArt("resource:pact-magic"));
    expect(fileForArt("resource:inspiration")).not.toBe(fileForArt("resource:bardic-inspiration"));
    expect(fileForArt("resource:bardic-inspiration")).not.toBe(fileForArt("feature:bardic-inspiration-d8"));
    expect(fileForArt("resource:ki")).toBe("Monk_Ki_Icon.png");
    expect(fileForArt("resource:channel-divinity")).toBe(fileForArt("resource:channel-divinity-paladin"));
    expect(fileForArt("feature:feat:magic-initiate/wizard")).toBe("Magic_Initiate_Wizard_Icon.webp");
    expect(fileForArt("feature:feat:elemental-adept/thunder")).toBe("Elemental_Adept_Thunder_Icon.webp");
    expect(fileForArt("feature:sneak-attack/ranged")).not.toBe(fileForArt("feature:sneak-attack/melee"));
    expect(fileForArt("feature:trait:breath-weapon/fire/line")).toBe("Fire_Breath_Line_Icon.webp");
    expect(fileForArt("resource:breath-weapon/fire/cone")).toBe("Fire_Breath_Cone_Icon.webp");
    expect(fileForArt("resource:breath-weapon/acid/cone")).toBeUndefined();
    for (const { breath } of Object.values(catalog.traits)) {
      if (!breath) continue;
      const context = "breath-weapon/" + breath.type + "/" + breath.area.type;
      expect(fileForArt("resource:" + context)).toBeTruthy();
      expect(fileForArt("feature:trait:" + context)).toBe(fileForArt("resource:" + context));
    }
    for (const id of catalog.traits["mpmm-celestial-revelation"].options) {
      expect(fileForArt("resource:mpmm-celestial-revelation/" + id)).toBe(fileForArt("feature:trait:" + id));
    }
  });

  it("marks every condition and damage type, with 60 dice for damage and healing plus d20", () => {
    expect(keys("die")).toHaveLength(61);
    for (const c of catalog.ref.conditions) expect(fileForArt("condition:" + c.id), c.id).toBeTruthy();
    for (const d of [...catalog.ref.damageTypes, { id: "healing" }]) {
      if (d.id !== "healing") expect(fileForArt("damage:" + d.id)).toBeTruthy();
      for (const sides of [4, 6, 8, 10, 12]) expect(fileForArt(dieArt(sides, d.id)), d.id).toBeTruthy();
    }
    expect(fileForArt(dieArt(6, "piercing"))).toBe("D6_Physical.png");
    expect(fileForArt(dieArt(6, "slashing"))).toBe("D6_Physical.png");
    expect(fileForArt(dieArt(6, "psychic"))).toBe("D6_Psychic.png");
    expect(fileForArt(dieArt(6, "unknown"))).toBeUndefined();
    expect(fileForArt(dieArt(20))).toBe("D20.png");
    expect(fileForArt(dieArt(100))).toBeUndefined();
  });
});
