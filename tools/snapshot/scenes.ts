// Which screens to open, for whom, and what to press there.

import { catalog } from "../../src/data/catalog";
import { gearLabels } from "../../src/data/gear-labels";
import type { Character } from "../../src/rules/character";
import { BEAST, companion, SERVANT, STEEL, type Partner } from "../../src/rules/companion";
import { derive, type Sheet } from "../../src/rules/derive";
import { gearItem } from "../../src/rules/itemGear";
import { artisan } from "../../src/rules/profiles/artificer";
import { arcana, knowsFeature } from "../../src/rules/profiles/caster";
import { divineState, hasOmen } from "../../src/rules/profiles/divineState";
import { ownPowers } from "../../src/rules/profiles/powers";
import { warrior } from "../../src/rules/profiles/warrior";
import { SURGE } from "../../src/rules/resources";
import { getSpellEffect, markSpellEffect } from "../../src/rules/vitals";
import type { Tree } from "./compare";
import { play, type Row, type Screen } from "./player";
import { beasts } from "@garizs/dnd-core/data/beasts";
import { rangerState } from "../../src/rules/profiles/ranger";
import { archivedForm, archivedRage, archiveTurn, archiveMark, effect, level, STATES, sub } from "./states";

declare global {
  /** Set by the threads of the snapshot, see worker.mjs. */
  var $scene: ((id: string) => void) | undefined;
}

export interface Scene {
  id: string;
  screen?: Screen;
  /** The only spell on the screen of spells. */
  spell?: string;
  /** For heroes of level 20 when not said otherwise. */
  levels?: number[];
  /** Returns false when there is nothing to open for this hero. */
  on: (c: Character, sheet: Sheet) => boolean | void;
  /** Besides the rows that differ from a rested hero. */
  also?: (row: Row) => boolean;
  /** Nothing but those. */
  just?: true;
  /** Ways through one row, when the usual number is not enough. */
  ways?: number;
  /** Lucky or unlucky dice, see player.tsx. */
  luck?: number;
}

/** A spell on a creature called A, the way the card of the spell writes it. */
function onTarget(c: Character, id: "hex" | "hunters-mark" | "call-lightning", slot: number) {
  c.concentration = id;
  c.concentrationSlot = slot;
  markSpellEffect(c, id, slot, id === "call-lightning" ? "self" : "other");
  const effect = getSpellEffect(c, id)!;
  if (id !== "call-lightning") effect.targetName = "A";
  return effect;
}
/** The companion has got an order, its turn has come. */
function acts(c: Character, sheet: Sheet, id: Partner, order: string) {
  const who = companion(c, sheet, id);
  if (!who) return false;
  (c.companions ??= {})[id] = { ...who, hp: Math.ceil(who.max / 2), order, phase: "acting" };
  archiveTurn(c).outsideTurn = true;
}
const learn = (c: Character, classId: string, id: string) => { c.spells = [...c.spells.filter(s => s.id !== id), { id, classId, prepared: true }]; };
const infused = (c: Character, sheet: Sheet, id: string) => STATES.find(s => s.id === id)!.on(c, sheet) !== false;
const wildShape = (test: (b: typeof beasts[number]) => boolean, hp?: number) => (c: Character) => {
  const b = beasts.find(x => !x.elemental && test(x));
  if (level(c, "druid") < 2 || !b) return false;
  archivedForm(c, b);
  if (hp) c.vitals!.form!.current = hp;
};

const own: Scene[] = [
  { id: "marked target", levels: [5, 11, 20], on(c) {
    if (!level(c, "ranger")) return false;
    onTarget(c, "hunters-mark", 1);
    rangerState(c).target = "A";
  } },
  { id: "hexed target", on(c) { if (!level(c, "warlock")) return false; onTarget(c, "hex", 1); } },
  ...[undefined, 0.99].map((luck): Scene => ({ id: (luck ? "critical " : "") + "blast at a hexed target", levels: luck ? [20] : [5, 11, 20], screen: "spells", spell: "eldritch-blast", luck, on(c) {
    if (!level(c, "warlock")) return false;
    onTarget(c, "hex", 1);
  } })),
  { id: "critical hit", luck: 0.99, ways: 10, on(c, s) {
    if (level(c, "ranger")) { onTarget(c, "hunters-mark", 1); rangerState(c).target = "A"; }
    else ["pact weapon", "rage", "runes", "giants might"].some(id => STATES.find(x => x.id === id)!.on(c, s) !== false);
  } },
  { id: "pact weapon and smite", on(c, s) {
    if (STATES.find(x => x.id === "pact weapon")!.on(c, s) === false) return false;
    c.choices["eldritch-invocations"] = [...c.choices["eldritch-invocations"] ?? [], "eldritch-smite"];
  } },
  { id: "tentacle", on(c) { if (!sub(c, "fathomless")) return false; ownPowers(c).tentacle = { point: "A", expires: 600 }; } },
  { id: "defied death", on(c) { if (!sub(c, "undying", 6)) return false; ownPowers(c).defyDeath = true; } },

  ...([["pair", [3, 5]], ["double", [4, 4]], ["first", [2]]] as const).map(([name, faces]): Scene => ({ id: "wild surge " + name, on(c) {
    if (!sub(c, "path-of-wild-magic", 3)) return false;
    archivedRage(c);
    warrior(c).surgeChoice = [...faces];
  } })),
  { id: "infectious fury", on(c) {
    if (!sub(c, "path-of-the-beast", 10)) return false;
    archivedRage(c, { beast: "claws" });
    warrior(c).infected = true;
  } },
  { id: "call of the hunt", on(c) {
    if (!sub(c, "path-of-the-beast", 14)) return false;
    archivedRage(c, { beast: "tail" });
    warrior(c).hunt = ["A", "B"];
  } },

  { id: "sudden strike", on(c) {
    if (!sub(c, "scout", 17)) return false;
    const t = archiveTurn(c);
    Object.assign(t, { action: "Атака", attacks: 1 });
    t.once = { "sneak-attack": 1, "sneak-target:B": 1, "attack:attempt": 1 };
    // The strike is made with the first weapon in hand, and a sneak attack needs a light or a ranged one.
    for (const i of c.inventory) if (i.equipped && i.baseId && catalog.equipment[i.baseId].weapon?.range === "melee") i.equipped = false;
  } },

  ...(["fire", "force", "protect"] as const).map((mode): Scene => ({ id: "cannon " + mode, levels: [5, 11, 20], on(c) {
    if (!sub(c, "artillerist", 3)) return false;
    const hp = 5 * level(c, "artificer");
    artisan(c).cannons = [{ uid: "cannon", mode, hp, distance: 5, expires: 3600 }, ...(hp >= 75 ? [{ uid: "cannon-2", mode: "fire" as const, hp, distance: 5, expires: 3600 }] : [])];
  } })),
  { id: "elixirs", levels: [5, 11, 20], on(c) {
    if (!sub(c, "alchemist", 3)) return false;
    artisan(c).elixirs = [1, 2, 3, 4, 5, 6].map(kind => ({ uid: "vial", kind }));
  } },
  { id: "restorative reagents", levels: [11, 20], on(c, s) {
    if (!sub(c, "alchemist", 9)) return false;
    artisan(c).reagents = { target: "", bonus: s.mods.int };
  } },
  { id: "healing jolt", on(c) { if (!sub(c, "battle-smith", 9)) return false; artisan(c).healing = level(c, "artificer") >= 15 ? 4 : 2; } },
  { id: "glimmer", on(c) {
    if (!sub(c, "armorer", 15)) return false;
    Object.assign(artisan(c), { model: "infiltrator", shine: "selected" });
  } },
  ...["infusion-radiant-weapon", "infusion-repulsion-shield", "infusion-armor-of-magical-strength", "infusion-helm-of-awareness", "infusion-spell-refueling-ring", "infusion-mind-sharpener"]
    .map((id): Scene => ({ id: "dawn, " + id, on(c, s) {
      if (!infused(c, s, id)) return false;
      for (const i of artisan(c).infusions ?? []) if (i.charges !== undefined) i.charges = 0;
      c.slotsUsed = c.slotsUsed.map((_, i) => Math.min(1, s.slots[i] ?? 0));
    } })),
  { id: "defender strikes", levels: [5, 11, 20], on: (c, s) => sub(c, "battle-smith", 3) ? acts(c, s, STEEL, "Атака") : false },
  { id: "defender repairs", levels: [5, 11, 20], on: (c, s) => sub(c, "battle-smith", 3) ? acts(c, s, STEEL, "Ремонт") : false },
  { id: "defender is down", on(c, s) {
    const who = sub(c, "battle-smith", 3) && companion(c, s, STEEL);
    if (!who) return false;
    (c.companions ??= {})[STEEL] = { ...who, hp: 0, destroyedAt: 0 };
  } },
  { id: "homunculus strikes", on: (c, s) => infused(c, s, SERVANT) ? acts(c, derive(c), SERVANT, "Атака") : false },
  { id: "beast strikes", levels: [5, 11, 20], on: (c, s) => sub(c, "beast-master", 3) ? acts(c, s, BEAST, "Атака") : false },

  { id: "wounded form", on: wildShape(() => true, 1) },
  { id: "form with two kinds of damage", on: wildShape(b => b.attacks.some(a => a.damage.length > 1)) },
  { id: "storm above", levels: [5, 11, 20], on(c) { if (!level(c, "druid")) return false; onTarget(c, "call-lightning", 3); }, also: again },
  { id: "real storm above", on(c) { if (!level(c, "druid")) return false; onTarget(c, "call-lightning", 5).storm = true; }, also: again },
  ...([["fire", "produce-flame"], ["healing", "cure-wounds"]] as const).map(([kind, spell]): Scene => ({ id: "wildfire spirit, " + kind, levels: [11, 20], screen: "spells", spell, on(c) {
    if (!sub(c, "wildfire", 6)) return false;
    const max = 5 + 5 * level(c, "druid");
    divineState(c).spirit = { hp: max, max, expires: 3600 };
    learn(c, "druid", spell);
  } })),
  { id: "wildfire spirit acts", levels: [5, 11, 20], on(c) {
    if (!sub(c, "wildfire", 2)) return false;
    const max = 5 + 5 * level(c, "druid");
    divineState(c).spirit = { hp: max, max, expires: 3600 };
  } },
  ...(["Медведь", "Ястреб", "Единорог"] as const).map((type, i): Scene => ({ id: "totem " + ["bear", "hawk", "unicorn"][i], levels: [5, 11, 20], on(c) {
    if (!sub(c, "shepherd", 2)) return false;
    divineState(c).totem = { type, expires: 60 };
    if (type === "Единорог") divineState(c).healing = "unicorn";
  } })),
  { id: "chalice fills", levels: [5, 11, 20], on(c) {
    if (STATES.find(s => s.id === "stars chalice")!.on(c, derive(c)) === false) return false;
    divineState(c).healing = "chalice";
  } },

  { id: "twilight sanctuary", levels: [5, 11, 20], on(c) { if (!sub(c, "twilight", 2)) return false; divineState(c).twilight = 600; } },
  { id: "balm of peace", levels: [5, 11, 20], on(c) { if (!sub(c, "peace", 2)) return false; divineState(c).balm = []; } },
  { id: "voice of authority", on(c) { if (!sub(c, "order", 1)) return false; divineState(c).orders = ["A"]; } },
  { id: "path to the grave", on(c) { if (!sub(c, "grave", 2)) return false; divineState(c).path = { target: "A" }; } },
  { id: "blessed cantrip", levels: [11, 20], screen: "spells", spell: "sacred-flame", on(c, s) {
    if (!level(c, "cleric") || !knowsFeature(s, "blessed-strikes")) return false;
    learn(c, "cleric", "sacred-flame");
  } },
  ...["power surge", "overchannel", "empowered-evocation", "sculpt-spells"].map((id): Scene => ({ id: id + " in a spell", levels: [11, 20], screen: "spells", spell: "fireball", on(c, s) {
    if (!knowsFeature(s, id === "power surge" ? SURGE : id)) return false;
    learn(c, "wizard", "fireball");
    if (id === "overchannel") arcana(c).overloads = 2;
  } })),
  // TCE RU, с. 66. Меняем холод на кислоту чёрного дракона. PHB RU, с. 102.
  { id: "transmuted cantrip of the dragon's element", levels: [11], screen: "spells", spell: "frostbite", on(c, s) {
    if (!sub(c, "draconic") || !knowsFeature(s, "elemental-affinity")) return false;
    c.choices["dragon-ancestor"] = ["dragon-ancestor-black---acid-damage"];
    c.choices["metamagic-1"] = ["metamagic-transmuted-spell", "metamagic-distant-spell"];
    learn(c, "sorcerer", "frostbite");
  } },
  // The colour of the orb is chosen in the card, the blood answers to its own one.
  { id: "orb of the dragon's element", levels: [11, 20], screen: "spells", spell: "chromatic-orb", on(c, s) {
    if (!sub(c, "draconic") || !knowsFeature(s, "elemental-affinity")) return false;
    c.choices["dragon-ancestor"] = ["dragon-ancestor-black---acid-damage"];
    learn(c, "sorcerer", "chromatic-orb");
  } },
  { id: "wild magic comes", luck: 0, on(c) { if (!sub(c, "wild-magic")) return false; arcana(c).wildSpell = "fireball"; } },
  { id: "wild magic", on(c) { if (!sub(c, "wild-magic")) return false; arcana(c).wildSpell = "fireball"; } },
  ...[0, 40].map((face): Scene => ({ id: "wild magic surges" + (face ? ", known" : ""), on(c) {
    if (!sub(c, "wild-magic")) return false;
    Object.assign(arcana(c), { wildSpell: "fireball", wildSurge: { face, effect: "-" } });
    archiveMark(c, "wild-magic-wild-magic-surge");
  } })),
  ...(["self", "A"] as const).map((target): Scene => ({ id: "bastion on " + target, levels: [11, 20], on(c) {
    if (!sub(c, "clockwork-soul", 6)) return false;
    arcana(c).bastion = { target, dice: 3 };
  }, also: row => row.subject.startsWith("clockwork-soul-bastion-of-law") })),
  { id: "bastion takes a hit", levels: [11, 20], screen: "hits", on(c) {
    if (!sub(c, "clockwork-soul", 6)) return false;
    arcana(c).bastion = { target: "self", dice: 3 };
  } },
  { id: "ward takes a hit", levels: [11, 20], screen: "hits", on: (c, s) => STATES.find(x => x.id === "arcane ward")!.on(c, s) },
  { id: "last hit points", screen: "hits", on(c) { c.hp.current = 2; } },
  { id: "raging, last hit points", screen: "hits", on(c) {
    if (!level(c, "barbarian")) return false;
    archivedRage(c);
    c.hp.current = 2;
  } },
  // The first roll of a fight gives something back to those who have nothing left.
  { id: "initiative with nothing left", just: true, on: (c, s) => STATES.find(x => x.id === "everything spent")!.on(c, s), also: row => row.subject === "die:D20" },
  { id: "bolstered", on(c) {
    if (!sub(c, "path-of-wild-magic", 6)) return false;
    effect(c, "path-of-wild-magic-bolstering-magic", 600);
  }, also: row => row.subject === "die:D20" },

  // The same for everybody: one hero is enough.
  { id: "ally's inspiration", on: c => { c.resourceEffects = { ...c.resourceEffects, ally: { source: "B", die: 12, expires: 600, valor: true } }; }, also: attacks },
  { id: "ally's mote", on: c => { c.resourceEffects = { ...c.resourceEffects, ally: { source: "B", die: 12, expires: 600, mote: { dc: 15, charisma: 4 } } }; }, also: row => row.subject === "die:D20" || row.subject === "base:grapple" },
  { id: "stable", on(c) { c.hp.current = 0; c.deathSaves = { ok: 3, fail: 0, stable: true }; } },
  { id: "dying", on(c) { c.hp.current = 0; } },
  { id: "any hit", screen: "hits", on() {} },
  // What a row of the bag says. Nothing is pressed.
  { id: "shelf", screen: "items", ways: 0, on(c) {
    c.inventory = Object.keys(gearLabels).filter(id => catalog.magicItems[id]).map(id => ({ ...gearItem(null, id), uid: id }));
    c.inventory.push({ ...gearItem("scimitar", "frost-brand"), uid: "frost-brand", equipped: true, attuned: true },
      { ...gearItem("signet-ring"), uid: "signet-ring", stats: { effectDice: "2d10", acBonus: 1 } },
      { ...gearItem("longsword", "flame-tongue"), uid: "flame-tongue", equipped: true, attuned: true }, { ...gearItem("plate-armor", "armor-2"), uid: "armor-2" });
    c.used["gear:fire:flame-tongue"] = 1;
  }, also: row => row.subject.startsWith("item:") },
  { id: "bag", screen: "items", ways: 16, on(c) {
    c.inventory = ["potion-of-healing-common", "potion-of-healing-greater", "potion-of-healing-superior", "potion-of-healing-supreme"].map(id => ({ ...gearItem(null, id), uid: id }));
    c.inventory.push({ ...gearItem(null, "wand-of-magic-missiles"), uid: "wand-of-magic-missiles", equipped: true },
      { ...gearItem("longsword", "flame-tongue"), uid: "flame-tongue", equipped: true, attuned: true },
      { ...gearItem("mace"), uid: "mace", stats: { effectDice: "3d6", effect: "-" } });
    c.used["gear:charges:wand-of-magic-missiles"] = 3;
  }, also: row => row.subject.startsWith("item:") },
  { id: "arcane firearm", screen: "items", levels: [5], ways: 8, on: c => sub(c, "artillerist", 5) && !!c.profiles?.artificer?.firearm,
    also: row => /^item:(?:wand|staff|rod)/.test(row.subject) },
];
const COMMON = ["ally's inspiration", "ally's mote", "stable", "dying", "bag", "shelf", "any hit", "short rest", "long rest"];
function again(row: Row) { return row.subject === "spell:call-lightning" && /^Ударить снова/.test(row.text); }
function attacks(row: Row) { return row.subject !== "unarmed" && !/[:#]/.test(row.subject) && !!catalog.equipment[row.subject]?.weapon; }

/** States that add something to a hit. In the others the weapon is the same as at rest. */
const armed = /^(?:rage(?: frenzy| bite| claws| spikes| necrotic| sea)?|hexblade curse|entropic ward|pact weapon.*|runes|giants might|unwavering mark|wrathful smite|wounded prey|favored foe|ranger .*|first turn|third target|insight|ambush|thrown blade|flourish|genie .*|marked target|hexed target|sudden strike|healing jolt|glimmer|defied death|infectious fury|ally's .*|critical hit|rested)$/;

/** A rested hero, then every state that belongs to a class and brings its own buttons. */
export const SCENES: Scene[] = [
  { id: "rested", levels: [1, 2, 5, 11, 20], on() {} },
  ...STATES.filter(s => !s.sample && !/^(?:infusion-|elixir |cast |attacked)/.test(s.id)).map((s): Scene => ({ id: s.id, levels: armed.test(s.id) ? [5, 11, 20] : [20], on: s.on })),
  ...own,
  // The dice of the morning are thrown by the button that ends the night.
  { id: "elixirs of the morning", screen: "long rest", on(c) { if (!sub(c, "alchemist", 3)) return false; artisan(c).elixirs = []; } },
  { id: "omen of the morning", screen: "long rest", on(c, s) { if (!hasOmen(s)) return false; delete divineState(c).omen; } },
  { id: "short rest", screen: "short rest", ways: 120, on(c, s) { c.hp.current = 1; c.slotsUsed = c.slotsUsed.map((_, i) => s.slots[i] ?? 0); } },
];

const archers = new Set(["artificer", "fighter", "monk", "ranger", "rogue", "multiclass"]);
/** Screens made here, for the test. */
export const OWN = own.map(s => s.id);

/** `only` is one screen instead of all of them. */
export function pressed(file: string, lv: string, hero: Character, spells: string[], only?: string): Record<string, Tree> {
  const out: Record<string, Tree> = {};
  const load = () => structuredClone(hero);
  // Most screens are not for this hero, so what they ask about him is computed once.
  const known = derive(hero);
  const [group, name] = file.split("/");
  const members = catalog.classes[group]?.subclasses;
  // What the class gives to everybody is pressed for its first subclass only.
  const first = group === "multiclass" || name === "base" || !!members && [...members].sort()[0] === name;
  const usual = new Set<string>();
  for (const scene of SCENES) {
    if (!(scene.levels ?? [20]).includes(parseInt(lv)) || scene.id !== "rested" && lv.includes("#")) continue;
    if (COMMON.includes(scene.id) && !(group === "fighter" && first)) continue;
    if (only && scene.id !== "rested" && scene.id !== only) continue;
    globalThis.$scene?.(scene.id);
    const c = load();
    if (scene.on(c, known) === false) continue;
    const sheet = derive(c);
    // A bow says something new only for those who live by it.
    const hands = [sheet.attacks.find(a => a.melee && a.uid !== "unarmed")?.uid, (archers.has(group) && scene.id !== "critical hit" || !sheet.attacks.some(a => a.melee && a.uid !== "unarmed")) && sheet.attacks.find(a => !a.melee)?.uid];
    const rested = scene.id === "rested";
    const tree = play(c, scene.screen ?? "combat", row => {
      const key = row.subject + "|" + row.text;
      if (rested) usual.add(key);
      // The rested screen still has to say which rows are usual.
      if (rested && only && only !== "rested") return false;
      if (scene.also?.(row)) return true;
      if (scene.just) return false;
      if (scene.screen === "items") return false;
      if (scene.screen === "spells") return row.subject === "spell:" + scene.spell;
      if (row.subject.startsWith("spell:") || /^(?:resource|system):/.test(row.subject)) return false;
      if (sheet.attacks.some(a => a.uid === row.subject))
        // A weapon that cannot strike now opens the item itself.
        return !lv.includes("#") && !row.muted && armed.test(scene.id) && (hands.includes(row.subject) || !rested && !usual.has(key));
      if (!rested) return !row.muted && !usual.has(key) && !row.subject.startsWith("base:");
      // Dash, hide and the rest are the same for everybody.
      if (row.subject.startsWith("base:")) return first && group === "fighter" && lv === "20";
      if (/^(?:die|damage|condition|badge):|^$/.test(row.subject)) return false;
      if (group === "race") return row.subject.startsWith("trait:");
      const feature = catalog.features[row.subject.replace(/^feature:/, "").replace(/#.*/, "")];
      return !feature || !!feature.subclass || first;
    }, { ways: scene.ways, only: scene.spell, luck: scene.luck });
    if (rested && (!only || only === "rested")) for (const id of spells) Object.assign(tree, play(load(), "spells", row => row.subject === "spell:" + id, { only: id }));
    if (Object.keys(tree).length) out[scene.id] = tree;
  }
  return out;
}