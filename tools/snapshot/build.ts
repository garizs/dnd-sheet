// Builds the heroes. Every choice takes the least used option, so that the whole
// set together covers races, feats, spells, weapons, armor and magic items.
// The result is stored in the snapshot and is not rebuilt during a check: a new
// row in the catalogue must not replace the heroes themselves.

import { catalog } from "../../src/data/catalog";
import { AASIMAR, REVELATION } from "../../src/rules/aasimar";
import { applyAttune, attuneReason } from "../../src/rules/attune";
import { isTool } from "../../src/rules/background";
import { blankCharacter, type Character } from "../../src/rules/character";
import { derive } from "../../src/rules/derive";
import { countAt, choiceKey, fitsSpellChoice } from "../../src/rules/effects";
import { featureCount, grantedChoices, matchesGrant, optionalFeature, optionRestriction } from "../../src/rules/featureOptions";
import { ITEM_BASE_WEAPON, ITEM_EFFECTS } from "../../src/rules/itemEffects";
import { gearItem, setEquipped, setOffHand } from "../../src/rules/itemGear";
import { abilityImprovements } from "../../src/rules/levelUp";
import { applyEquipmentRest, infusionProblem, resistances } from "../../src/rules/profiles/equipmentRest";
import { artLimit, needsLink, type Infusion } from "../../src/rules/profiles/artificer";
import { spellSelectionBlocked, spellSelectionStatus } from "../../src/rules/spellselection";
import { ABILITIES, type Ability, type Feature } from "../../src/rules/types";

const LEVELS = [1, 5, 11, 20];
type Entry = [classId: string, level: number, subclassId?: string | null];

/** Two monk-like defenses, a rage and a beast. Shared channels and a pact. Three tables of slots at once. */
const MULTICLASS: Record<string, Entry[][]> = {
  "barbarian-monk-druid": [
    [["barbarian", 3, "totem-warrior"], ["monk", 2]],
    [["barbarian", 5, "totem-warrior"], ["monk", 4, "open-hand"], ["druid", 2, "moon"]],
    [["barbarian", 9, "totem-warrior"], ["monk", 6, "open-hand"], ["druid", 5, "moon"]],
  ],
  "paladin-cleric-warlock": [
    [["paladin", 3, "devotion"], ["cleric", 2, "life"]],
    [["paladin", 6, "devotion"], ["cleric", 3, "life"], ["warlock", 2, "hexblade"]],
    [["paladin", 8, "devotion"], ["cleric", 6, "life"], ["warlock", 6, "hexblade"]],
  ],
  "fighter-wizard-rogue-artificer": [
    [["fighter", 3, "eldritch-knight"], ["wizard", 2, "abjuration"]],
    [["fighter", 5, "eldritch-knight"], ["wizard", 3, "abjuration"], ["rogue", 3, "arcane-trickster"]],
    [["fighter", 7, "eldritch-knight"], ["wizard", 4, "abjuration"], ["rogue", 5, "arcane-trickster"], ["artificer", 4, "armorer"]],
  ],
};

const priority: Record<string, Ability[]> = {
  barbarian: ["str", "con", "dex", "wis", "cha", "int"], bard: ["cha", "dex", "con", "wis", "int", "str"],
  cleric: ["wis", "str", "con", "cha", "dex", "int"], druid: ["wis", "con", "dex", "int", "cha", "str"],
  fighter: ["str", "con", "dex", "int", "wis", "cha"], monk: ["dex", "wis", "con", "str", "int", "cha"],
  paladin: ["str", "cha", "con", "wis", "dex", "int"], ranger: ["dex", "wis", "con", "str", "int", "cha"],
  rogue: ["dex", "int", "con", "cha", "wis", "str"], sorcerer: ["cha", "con", "dex", "wis", "int", "str"],
  warlock: ["cha", "con", "dex", "wis", "int", "str"], wizard: ["int", "dex", "con", "wis", "cha", "str"],
  artificer: ["int", "con", "dex", "wis", "str", "cha"],
};

/** The least used first, then by name. No randomness and no dependence on the order of the catalogue. */
class Turns {
  readonly used = new Map<string, number>();
  order(kind: string, options: readonly string[]) {
    const n = (id: string) => this.used.get(kind + "/" + id) ?? 0;
    return [...new Set(options)].sort((a, b) => n(a) - n(b) || (a < b ? -1 : a > b ? 1 : 0));
  }
  mark(kind: string, id: string) { this.used.set(kind + "/" + id, (this.used.get(kind + "/" + id) ?? 0) + 1); }
  take(kind: string, options: readonly string[], n = 1, allowed: (id: string) => boolean = () => true): string[] {
    const out: string[] = [];
    for (const id of this.order(kind, options)) {
      if (out.length >= n) break;
      if (!allowed(id)) continue;
      out.push(id);
      this.mark(kind, id);
    }
    return out;
  }
}

/** Racial feats and feats for casters need a matching hero. The catalogue keeps this condition as text only. */
function fits(c: Character, featId: string) {
  const text = catalog.feats[featId].prereqText ?? "";
  const race = catalog.races[c.raceId], sub = catalog.subraces[c.subraceId ?? ""];
  const sheet = derive(c);
  if (catalog.feats[featId].prereq.some(p => sheet.scores[p.ability].value < p.min)) return false;
  if (/заклинани/i.test(text)) return sheet.casting.some(k => k.maxLevel > 0);
  const armor = text.match(/Владение (лёгк|средн|тяжёл)/)?.[1];
  if (armor) return sheet.profs.has("all-armor") || sheet.profs.has({ лёгк: "light-armor", средн: "medium-armor", тяжёл: "heavy-armor" }[armor]!);
  if (/воинским оружием/.test(text)) return sheet.profs.has("martial-weapons");
  if (/ИНТ или МДР/.test(text)) return sheet.scores.int.value >= 13 || sheet.scores.wis.value >= 13;
  if (!text) return true;
  const small = /Маленького/.test(text) && race.size === "Маленький";
  const words = text.toLowerCase();
  const detail = words.match(/\((.+)\)/)?.[1];
  if (small) return true;
  if (!words.split(/[ ,(]+/).includes(race.name.toLowerCase())) return false;
  return !detail || !!sub?.name.toLowerCase().includes(detail.split(" ")[0].slice(0, 5));
}

/** Optional class features come first: some of them replace what follows. */
function options(c: Character, turns: Turns) {
  for (const e of c.classes) {
    const key = "optional:" + e.classId;
    const list = Object.values(catalog.features).filter(f => f.class === e.classId && optionalFeature(f) && f.level <= e.level).map(f => f.id);
    // With them and without them in turn, so that both the replaced and the replacing feature count.
    if (list.length && e.level > 1 && turns.take("optional " + e.classId, ["on", "without"])[0] === "on") c.choices[key] = list.sort();
  }
}

function choose(c: Character, turns: Turns) {
  for (let round = 0; round < 6; round++) {
    const before = JSON.stringify(c);
    let sheet = derive(c);
    for (const t of sheet.traits) {
      if ((c.choices[t.id] ?? []).length) continue;
      const list = t.options ?? t.spellOptions ?? t.profChoice?.from.filter(p => !sheet.profs.has(p));
      if (list?.length) c.choices[t.id] = turns.take("trait:" + t.id, list, t.profChoice?.n ?? 1);
    }
    // Half of the invocations depend on the boon of the pact.
    const features = [...sheet.features].sort((a, b) => Number(b.feature.id === "pact-boon") - Number(a.feature.id === "pact-boon"));
    for (const { feature: f, classId } of features) {
      const level = c.classes.find(e => e.classId === classId)!.level;
      const picks = c.choices[f.id] ?? [];
      if (f.choice?.kind === "enemy" || f.choice?.kind === "terrain") {
        const list = f.choice.kind === "enemy" ? ["undead", "beasts", "fiends"] : ["forest", "mountain", "swamp"];
        c.choices[f.id] = list.slice(Number(f.id.match(/\d/)?.[0] ?? 1) - 1).slice(0, countAt(f.choice.n, level));
      } else if (f.choice?.kind === "expertise") {
        const skills = Object.keys(sheet.skills).filter(s => sheet.skills[s].prof === "prof" && !c.expertise.includes(s));
        const n = countAt(f.choice.n, level) - picks.length;
        if (n > 0) {
          const next = turns.take("expertise", skills, n);
          c.choices[f.id] = [...picks, ...next];
          c.expertise = [...c.expertise, ...next];
        }
      } else if (f.choice?.kind === "feature" || f.invocations) {
        const options = (f.invocations ?? f.choice?.options ?? []).filter((id): id is string => !!id && !!catalog.features[id] && !picks.includes(id));
        const first = f.id === "four-elements-disciplines" && !picks.length ? ["discipline-elemental-attunement"] : [];
        for (let left = featureCount(f, level) - picks.length - first.length; left > 0; left--) {
          // Every second infusion is a copy of a magic item: there are too many of them to go in turn.
          const copy = f.id === "artificer-infuse-item" ? (picks.length + first.length) % 2 === 1 : undefined;
          const [id] = turns.take("option:" + f.id, options.filter(id => ![...picks, ...first].includes(id)), 1,
            id => (copy === undefined || copy === id.includes("-replicate-")) && !optionRestriction(c, f, catalog.features[id], level));
          if (!id) break;
          first.push(id);
          c.choices[f.id] = [...picks, ...first];
        }
      }
      if (["cleric", "druid", "wizard", "bard", "sorcerer", "warlock", "fighter", "paladin", "ranger"].includes(classId)) for (const g of grantedChoices(f)) {
        const have = c.choices[g.key] ?? [];
        if (have.length >= g.count) continue;
        const list = catalog.spellList.filter(s => !have.includes(s.id) && matchesGrant(g, s, c) &&
          (g.book ? c.spells.some(k => k.classId === "wizard" && k.id === s.id) : !c.spells.some(k => k.id === s.id && k.classId === classId))).map(s => s.id);
        const next = turns.take("spell", list, g.count - have.length);
        if (next.length) c.choices[g.key] = [...have, ...next];
      }
      sheet = derive(c);
    }
    for (const o of sheet.owners) o.effects.forEach((e, i) => {
      const key = choiceKey(o.id, i);
      if ((c.choices[key] ?? []).length) return;
      const now = derive(c);
      if (e.k === "skillChoice") c.choices[key] = turns.take("skill", (e.from ?? Object.keys(now.skills)).filter(s => !now.profs.has("skill-" + s)), e.n);
      else if (e.k === "expertiseChoice") c.choices[key] = turns.take("expertise", (e.from ?? Object.keys(now.skills)).filter(s => now.skills[s]?.prof === "prof"), e.n);
      else if (e.k === "toolChoice") c.choices[key] = turns.take("tool", (e.from ?? Object.keys(catalog.ref.proficiencies).filter(p => isTool(catalog.ref.proficiencies[p].type))).filter(p => !now.profs.has(p)), e.n);
      else if (e.k === "languageChoice") c.choices[key] = turns.take("language", catalog.ref.languages.map(l => l.id).filter(l => !now.effectLanguages.includes(l) && !c.languages.includes(l)), e.n);
      else if (e.k === "abilityChoice") {
        const useful = turns.take("ability", e.from ?? ABILITIES, e.n, a => now.scores[a as Ability].value < (e.max ?? 20) && !(e.saveProf && now.saves[a as Ability].prof));
        c.choices[key] = useful.length ? useful : turns.take("ability", e.from ?? ABILITIES, e.n);
      }
      else if (e.k === "spellChoice") c.choices[key] = turns.take("spell", catalog.spellList.filter(s => fitsSpellChoice(e, s)).map(s => s.id), e.n);
      else if (e.k === "featChoice") c.choices[key] = turns.take("feat", Object.keys(catalog.feats), e.n, id => !now.feats.some(f => f.id === id) && fits(c, id));
    });
    pickSpells(c, turns);
    if (JSON.stringify(c) === before) return;
  }
}

function pickSpells(c: Character, turns: Turns) {
  const sheet = derive(c);
  for (const caster of sheet.casting) {
    if (!caster.list) continue;
    const { classId } = caster;
    const add = (level: (n: number) => boolean, room: () => boolean, prepared: () => boolean) => {
      const list = catalog.spellList.filter(s => level(s.level) && s.level <= Math.max(caster.maxLevel, 0) && !c.spells.some(k => k.classId === classId && k.id === s.id));
      // High slots are rare, so among the equally rare spells the highest goes first.
      const n = (id: string) => turns.used.get("spell/" + id) ?? 0;
      for (const id of turns.order("spell", list.map(s => s.id)).sort((a, b) => n(a) - n(b) || catalog.spells[b].level - catalog.spells[a].level)) {
        if (!room()) return;
        if (spellSelectionBlocked(c, caster, catalog.spells[id])) continue;
        c.spells.push({ id, classId, prepared: prepared() });
        turns.mark("spell", id);
      }
    };
    const status = () => spellSelectionStatus(c, caster);
    if (classId === "rogue" && !c.spells.some(s => s.classId === classId && s.id === "mage-hand")) c.spells.push({ id: "mage-hand", classId, prepared: true });
    // Spell Mastery and Signature Spells are chosen from the book.
    if (classId === "wizard" && c.classes.find(e => e.classId === "wizard")!.level >= 18) for (const n of [1, 2, 3, 3]) {
      const owned = c.spells.filter(s => s.classId === classId && catalog.spells[s.id].level === n).length;
      if (owned >= (n === 3 ? 2 : 1)) continue;
      const [id] = turns.take("spell", catalog.spellList.filter(s => s.level === n && s.classes.includes("wizard") && !c.spells.some(k => k.id === s.id)).map(s => s.id));
      c.spells.push({ id, classId, prepared: false });
    }
    add(n => n === 0, () => status().cantrips.count < status().cantrips.limit, () => true);
    add(n => n > 0, () => {
      const s = status();
      return s.known ? s.known.count < s.known.limit : s.book?.limit != null ? s.book.count < s.book.limit : !!s.prepared && s.prepared.count < s.prepared.limit;
    }, () => !caster.prepared || (status().prepared?.count ?? 0) < caster.prepared.value);
  }
}

const abilityOf = (c: Character) => priority[c.classes[0].classId];

function improve(c: Character, turns: Turns) {
  abilityImprovements(c).forEach(({ key }, i) => {
    const sheet = derive(c);
    const have = new Set(sheet.feats.map(f => f.id));
    if (i % 2 === 0) {
      const [featId] = turns.take("feat", Object.keys(catalog.feats).filter(id => !have.has(id)), 1, id => fits(c, id));
      if (featId) { c.asi[key] = { kind: "feat", featId }; return; }
    }
    const [first, second] = abilityOf(c).filter(a => sheet.scores[a].value < 20);
    c.asi[key] = { kind: "asi", abilities: sheet.scores[first].value <= 18 ? { [first]: 2 } : { [first]: 1, [second]: 1 } };
  });
}

/** Magic weapons which are made only of some kinds of weapon. */
const sword = /sword|scimitar|rapier/;
const blades: Record<string, RegExp> = { "berserker-axe": /axe/, "giant-slayer": /axe|sword|scimitar|rapier/, "dragon-slayer": sword, "nine-lives-stealer": sword,
  "vorpal-sword": sword, "frost-brand": sword, "flame-tongue": sword, "luck-blade": sword, defender: sword, "holy-avenger": sword };

function equip(c: Character, turns: Turns) {
  const add = (baseId: string | null, magicId: string | null = null, qty = 1) => {
    const item = gearItem(baseId, magicId, qty);
    item.uid = c.inventory.some(i => i.uid === (magicId ?? baseId)) ? `${magicId ?? baseId}-${c.inventory.length}` : (magicId ?? baseId)!;
    c.inventory.push(item);
    return item;
  };
  const sheet = derive(c);
  const cls = c.classes[0].classId;
  const monk = c.classes.some(e => e.classId === "monk");
  const weapons = catalog.equipmentList.filter(e => e.weapon && e.weapon.dice && (sheet.profs.has(e.weapon.cat + "-weapons") || sheet.profs.has(e.id) || sheet.profs.has(e.id + "s")));
  const [melee] = turns.take("weapon", weapons.filter(e => e.weapon!.range === "melee").map(e => e.id));
  const [ranged] = turns.take("weapon", weapons.filter(e => e.weapon!.range === "ranged").map(e => e.id));
  if (melee) add(melee).equipped = true;
  if (ranged) add(ranged).equipped = true;
  const ammo: Record<string, string> = { longbow: "arrow", shortbow: "arrow", blowgun: "blowgun-needle", sling: "sling-bullet",
    "crossbow-light": "crossbow-bolt", "crossbow-heavy": "crossbow-bolt", "crossbow-hand": "crossbow-bolt" };
  if (ammo[ranged]) {
    const magic = turns.take("ammo", ["none", "ammunition-1", "ammunition-2", "ammunition-3"])[0];
    add(ammo[ranged], magic === "none" ? null : magic, 20);
  }
  const hands = melee ? catalog.equipment[melee].weapon! : null;
  const free = !hands?.props.includes("two-handed");
  const style = turns.take("hands:" + (free ? hands?.props.includes("light") ? "light" : hands?.twoHanded ? "versatile" : "one" : "two"),
    free ? ["empty", "shield", ...(hands?.twoHanded ? ["both"] : []), ...(hands?.props.includes("light") ? ["second"] : [])] : ["two"])[0];
  const proficient = (cat: string) => sheet.profs.has("all-armor") || sheet.profs.has(cat + "-armor");
  const suits = catalog.equipmentList.filter(e => e.armor && e.armor.cat !== "shield" && proficient(e.armor.cat)).map(e => e.id);
  const wear = !monk && turns.take("armored:" + cls, suits.length ? ["yes", "yes+", ...(cls === "barbarian" ? ["no"] : [])] : ["no"])[0] !== "no";
  if (wear) add(turns.take("armor", suits)[0]).equipped = true;
  if (style === "shield" && !monk && sheet.profs.has("shields")) add("shield").equipped = true;
  if (style === "both") c.inventory[0].twoHanded = true;
  if (style === "second" && melee) {
    const second = add(turns.take("weapon", weapons.filter(e => e.weapon!.range === "melee" && e.weapon!.props.includes("light")).map(e => e.id))[0]);
    second.equipped = true;
    setOffHand(c, second.uid, true);
  }
  if (c.classes.some(e => e.classId === "artificer")) return;

  // Magic: first the items that change numbers, one for each slot of the body.
  const level = sheet.level;
  if (level < 5) return;
  const worn = (test: (id: string) => boolean) => c.inventory.find(i => i.equipped && !i.magicId && i.baseId && test(i.baseId));
  for (const kind of ["weapon", "armor"] as const) {
    const target = worn(id => kind === "weapon" ? !!catalog.equipment[id].weapon : !!catalog.equipment[id].armor);
    if (!target) continue;
    const list = Object.keys(ITEM_EFFECTS).filter(id => catalog.magicItems[id] && ITEM_EFFECTS[id].base === kind && !blades[id]);
    if (kind === "weapon") list.push(...Object.keys(blades).filter(id => blades[id].test(target.baseId!) && (id !== "holy-avenger" || cls === "paladin")));
    const [magicId] = turns.take("magic", [...list, "none:" + kind]);
    if (magicId.startsWith("none")) continue;
    target.magicId = magicId;
  }
  // Two or three more, of any kind. Whole weapons and suits come with their own base.
  const suitOf = (id: string) => ({ "dwarven-plate": "plate-armor", "demon-armor": "plate-armor", "elven-chain": "chain-shirt",
    "glamoured-studded-leather-armor": "studded-leather-armor" })[id] ?? (id.startsWith("dragon-scale-mail") ? "scale-mail" : null);
  const wearable = Object.values(catalog.magicItems).filter(m => !m.variants.length && !blades[m.id] && m.id !== "hammer-of-thunderbolts" &&
    (ITEM_EFFECTS[m.id] && !ITEM_EFFECTS[m.id].base || ITEM_BASE_WEAPON[m.id]));
  for (const magicId of turns.take("magic", wearable.map(m => m.id), level >= 11 ? 3 : 2, id => {
    const suit = suitOf(id);
    // The elven chain needs no proficiency. Any other suit has to be one the hero can wear.
    if (suit && (monk || c.inventory.some(i => i.magicId && suitOf(i.magicId)) || id !== "elven-chain" && !proficient(catalog.equipment[suit].armor!.cat))) return false;
    const probe = structuredClone(c);
    const item = gearItem(null, id);
    probe.inventory.push(item);
    return !catalog.magicItems[id].attune || !attuneReason(probe, { uid: item.uid, mode: "attune" });
  })) {
    const item = add(suitOf(magicId), magicId);
    setEquipped(c, item.uid, true);
  }
  for (const item of c.inventory) if (item.equipped && item.magicId && catalog.magicItems[item.magicId].attune) applyAttune(c, { uid: item.uid, mode: "attune" });
}

/** An artificer prepares the equipment during a rest, by the same commands as in the app. */
function tinker(c: Character, turns: Turns) {
  const e = c.classes.find(k => k.classId === "artificer");
  if (!e) return;
  const add = (baseId: string) => {
    const item = { ...gearItem(baseId), uid: baseId };
    if (!c.inventory.some(i => i.uid === baseId)) c.inventory.push(item);
  };
  for (const id of ["thieves-tools", "tinkers-tools", "smiths-tools", "alchemists-supplies", "woodcarvers-tools", "wand", "staff", "crystal", "signet-ring", "shield",
    "robes", "backpack", "pouch", "clothes-common"]) if (catalog.equipment[id]) add(id);
  c.inventory.push({ ...gearItem("vial", null, 4), uid: "vial" });
  const wand = c.inventory.find(i => /wand|staff/.test(i.baseId ?? ""));
  if (wand) wand.equipped = true;
  const rest = (plan: Parameters<typeof applyEquipmentRest>[3]) => {
    const error = applyEquipmentRest(c, derive(c), "long", plan);
    if (error) throw Error(`${c.id}: ${error}`);
  };
  if (e.subclassId === "armorer" && e.level >= 3) {
    if (!c.inventory.some(i => i.equipped && i.baseId && catalog.equipment[i.baseId].armor && catalog.equipment[i.baseId].armor!.cat !== "shield")) {
      add("chain-shirt");
      setEquipped(c, "chain-shirt", true);
    }
    const armor = c.inventory.find(i => i.equipped && i.baseId && catalog.equipment[i.baseId].armor && catalog.equipment[i.baseId].armor!.cat !== "shield")!;
    rest({ armor: armor.uid, model: turns.take("model", ["guardian", "infiltrator"])[0] as "guardian" });
  }
  if (e.level >= 2) {
    const limit = artLimit(c).max;
    for (const id of turns.order("infusion", c.choices["artificer-infuse-item"] ?? [])) {
      if ((c.profiles?.artificer?.infusions?.length ?? 0) >= limit) break;
      for (const item of c.inventory) {
        const plan: Infusion = { uid: item.uid, id, ...(needsLink(c, id) && { linked: true }), ...(id === "infusion-resistant-armor" && { resistance: turns.take("resistance", resistances)[0] }) };
        const base = catalog.equipment[item.baseId ?? ""];
        // A copied cloak is made of clothes, not of a hammer.
        if (item.magicId || id.startsWith("infusion-replicate-") && (base.weapon || base.armor || base.cat === "tools" || c.profiles?.artificer?.infusions?.some(i => i.uid === item.uid)) || infusionProblem(c, plan)) continue;
        if (applyEquipmentRest(structuredClone(c), derive(c), "long", { infusions: [plan] })) continue;
        rest({ infusions: [plan] });
        item.equipped = true;
        turns.mark("infusion", id);
        break;
      }
    }
  }
  if (e.subclassId === "artillerist" && e.level >= 5 && wand) rest({ firearm: wand.uid });
  if (e.level >= 11) rest({ store: { uid: c.inventory[0].uid, spell: "cure-wounds" } });
  if (e.subclassId === "alchemist" && e.level >= 3) rest({ bottles: e.level >= 15 ? 3 : e.level >= 6 ? 2 : 1, rolls: [2, 3, 5].slice(0, e.level >= 15 ? 3 : e.level >= 6 ? 2 : 1) });
  // The log of the workshop is text.
  if (c.profiles?.artificer) delete c.profiles.artificer.events;
}

/** A hero made for one thing: a race to choose from, or a class without its optional features. */
interface Wish { race?: string; plain?: boolean }

function build(id: string, classes: Entry[], turns: Turns, wish: Wish = {}): Character {
  const c = blankCharacter();
  c.id = id;
  c.name = "Probe";
  c.createdAt = c.updatedAt = 0;
  c.classes = classes.map(([classId, level, subclassId]) => ({ classId, level, subclassId: subclassId ?? null, hpRolls: [] }));
  if (turns.take("hp", ["average", "rolled"])[0] === "rolled") {
    c.hpMethod = "rolled";
    // Low and high faces in turn, so that the minimum of one hit point per level shows too.
    for (const e of c.classes) e.hpRolls = Array.from({ length: e.level }, (_, i) => 1 + i * 5 % catalog.classes[e.classId].hitDie);
  }
  // Half of the invocations need this one cantrip.
  if (c.classes.some(e => e.classId === "warlock")) {
    c.spells.push({ id: "eldritch-blast", classId: "warlock", prepared: true });
    turns.mark("spell", "eldritch-blast");
  }
  const order = abilityOf(c);
  const values = classes.length > 1 ? [15, 15, 14, 14, 13, 13] : [15, 14, 13, 12, 10, 8];
  order.forEach((a, i) => { c.base[a] = values[i]; });
  const races = catalog.raceList.flatMap(r => [r.id + "/", ...r.subraces.map(s => r.id + "/" + s)]);
  const [raceId, subraceId] = (wish.race ?? turns.take("race", races)[0]).split("/");
  c.raceId = raceId;
  c.subraceId = subraceId || null;
  const race = catalog.races[raceId];
  if (raceId === AASIMAR) {
    c.raceBonusChoice = order.slice(0, 2);
    c.choices[AASIMAR] = [turns.take("size", ["small", "medium"])[0]];
    if (derive(c).level >= 3) c.choices[REVELATION] = turns.take("revelation", catalog.traits[REVELATION].options!);
  } else if (race.bonusChoice) c.raceBonusChoice = order.filter(a => race.bonusChoice!.from.includes(a)).slice(0, race.bonusChoice.n);
  if (classes.length > 1 && turns.take("background kind", ["custom", "book", "book+"])[0] === "custom") {
    c.customBackground = { name: "Probe", description: "", feature: "Probe", skills: ["history", "persuasion"], tools: ["dice-set"], languages: ["elvish"] };
  } else [c.backgroundId] = turns.take("background", Object.keys(catalog.backgrounds));
  c.classes.forEach((e, i) => {
    const cls = catalog.classes[e.classId];
    const n = i === 0 ? cls.skillChoice?.n ?? 0 : cls.multiSkill;
    c.skills.push(...turns.take("skill", (cls.skillChoice?.from ?? []).filter(s => !derive(c).profs.has("skill-" + s)), n));
  });
  const languages = (race.languageChoice?.n ?? 0) + (catalog.subraces[subraceId]?.languageChoice?.n ?? 0) + (catalog.backgrounds[c.backgroundId ?? ""]?.languageChoice?.n ?? 0);
  c.languages = turns.take("language", catalog.ref.languages.map(l => l.id).filter(l => !race.languages.includes(l)), languages);
  if (!wish.plain) options(c, turns);
  choose(c, turns);
  improve(c, turns);
  choose(c, turns);
  equip(c, turns);
  tinker(c, turns);
  c.created = true;
  c.hp.current = derive(c).hpMax.value;
  return c;
}

/** "barbarian/berserker" → heroes by level. */
export function buildAll(): { heroes: Record<string, Record<string, Character>>; turns: Turns } {
  const turns = new Turns();
  const heroes: Record<string, Record<string, Character>> = {};
  const put = (file: string, level: number, classes: Entry[]) => {
    (heroes[file] ??= {})[level] = build(file.replace("/", "-") + "-" + level, classes, turns);
  };
  for (const cls of [...catalog.classList].sort((a, b) => a.id < b.id ? -1 : 1)) {
    const first = Math.min(...cls.subclasses.flatMap(s => catalog.subclasses[s].levels.map(l => l.level)));
    if (first > 1) put(cls.id + "/base", 1, [[cls.id, 1]]);
    for (const sub of [...cls.subclasses].sort()) for (const level of LEVELS) if (level >= first) put(cls.id + "/" + sub, level, [[cls.id, level, sub]]);
  }
  // More heroes until every fighting style, invocation, maneuver, circle and ancestry has been taken once.
  const sources = Object.values(catalog.features).filter(f => f.choice?.kind === "feature" || f.invocations);
  const missing = (f: Feature) => (f.invocations ?? f.choice!.options ?? []).filter((id): id is string => !!id && !!catalog.features[id] && !turns.used.has(`option:${f.id}/${id}`));
  for (const f of sources) for (let n = 2; missing(f).length && n < 12; n++) {
    const sub = f.subclass ?? [...catalog.classes[f.class].subclasses].sort()[(n - 2) % catalog.classes[f.class].subclasses.length];
    const file = f.class + "/" + sub, before = missing(f).length;
    let key = 2;
    while (heroes[file]["20 #" + key]) key++;
    heroes[file]["20 #" + key] = build(`${f.class}-${sub}-20-${key}`, [[f.class, 20, sub]], turns);
    // Another ten heroes will not help if this one took nothing new.
    if (missing(f).length === before && n > 6) break;
  }
  for (const [file, steps] of Object.entries(MULTICLASS)) for (const classes of steps) put("multiclass/" + file, classes.reduce((n, [, level]) => n + level, 0), classes);
  const extra = (file: string, level: string, make: (id: string) => Character) => {
    let key = level;
    for (let n = 2; heroes[file]?.[key]; n++) key = `${level} #${n}`;
    (heroes[file] ??= {})[key] = make(`${file}-${key}`.replace(/[/ #]+/g, "-"));
  };
  // The heroes above meet a race five times. A dragonborn has ten ancestries, a half-elf eighteen skills.
  const homes = catalog.raceList.flatMap(r => [{ race: r.id + "/", traits: r.traits }, ...r.subraces.map(s => ({ race: r.id + "/" + s, traits: [...r.traits, ...catalog.subraces[s].traits] }))]);
  const classes = catalog.classList.map(cls => cls.id).sort();
  for (const trait of Object.values(catalog.traits).sort((a, b) => a.id < b.id ? -1 : 1)) {
    const home = homes.find(h => h.traits.includes(trait.id));
    const all = trait.options ?? trait.spellOptions ?? trait.profChoice?.from ?? [];
    const left = () => all.filter(id => !turns.used.has(`trait:${trait.id}/${id}`)).length;
    if (!home || !all.length || home.race.startsWith(AASIMAR)) continue;
    for (let before = left() + 1; left() && left() < before;) {
      before = left();
      const [cls] = turns.take("race class", classes);
      extra("race/" + home.race.split("/")[0], "11", id => build(id, [[cls, 11, [...catalog.classes[cls].subclasses].sort()[0]]], turns, { race: home.race }));
    }
  }
  // Features that a chosen optional feature has replaced for everybody of the 20th level, where they are at their strongest.
  const have = new Set(Object.values(heroes).flatMap(levels => Object.values(levels)).map(c => derive(c)).filter(s => s.level === 20).flatMap(s => s.features.map(f => f.feature.id)));
  for (const f of Object.values(catalog.features).sort((a, b) => a.id < b.id ? -1 : 1)) {
    if (have.has(f.id) || optionalFeature(f)) continue;
    const sub = f.subclass ?? [...catalog.classes[f.class].subclasses].sort()[0];
    const probe = blankCharacter();
    probe.classes = [{ classId: f.class, level: 20, subclassId: sub, hpRolls: [] }];
    if (!derive(probe).features.some(x => x.feature.id === f.id)) continue;
    extra(f.class + "/" + sub, "20", id => build(id, [[f.class, 20, sub]], turns, { plain: true }));
    for (const x of derive(Object.values(heroes[f.class + "/" + sub]).at(-1)!).features) have.add(x.feature.id);
  }
  return { heroes, turns };
}

/** A save file, except that spells are listed by class and "-" marks an unprepared one. */
export type Saved = Omit<Partial<Character>, "spells"> & { spells?: Record<string, string[]> };

export function compact(c: Character): Saved {
  const blank = blankCharacter();
  const rows = Object.entries(c).filter(([k, v]) => ["v", "id", "raceId", "classes", "base", "hp"].includes(k) || JSON.stringify(v) !== JSON.stringify(blank[k as keyof Character]));
  const saved: Record<string, unknown> = Object.fromEntries(rows);
  // Fields equal to the defaults of an item come back while reading a save.
  if (saved.inventory) saved.inventory = c.inventory.map(i => Object.fromEntries(Object.entries(i)
    .filter(([f, x]) => f === "uid" || x !== null && x !== false && !(f === "qty" && x === 1))));
  if (saved.spells) saved.spells = Object.fromEntries([...new Set(c.spells.map(s => s.classId))]
    .map(classId => [classId, c.spells.filter(s => s.classId === classId).map(s => (s.prepared ? "" : "-") + s.id)]));
  return saved as Saved;
}

export function expand({ spells, ...hero }: Saved): Partial<Character> {
  if (!spells) return hero;
  return { ...hero, spells: Object.entries(spells).flatMap(([classId, ids]) =>
    ids.map(id => ({ id: id.replace(/^-/, ""), classId, prepared: !id.startsWith("-") }))) };
}