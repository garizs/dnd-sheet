// Подготовка сохранений v1. Здесь допустимы готовые состояния произвольного
// уровня, в том числе за пределами нового боя. Выдачу на них читает Core.
import { beasts } from "@garizs/dnd-core/data/beasts";
import { archivedForm } from "../../src/test/round";
export { archivedForm };
import { rangerState } from "../../src/rules/profiles/ranger";
import { fromHero } from "@garizs/dnd-core/legacy";
import { adjustCurrent, heroEffects } from "../../src/rules/heroEffects";
import { stamp } from "../../src/rules/stamp";
import { catalog } from "../../src/data/catalog";
import type { Character } from "../../src/rules/character";
import { derive, type Sheet } from "../../src/rules/derive";
import { gearItem, setEquipped } from "../../src/rules/itemGear";
import { listedSpells } from "../../src/rules/listedSpells";
import { giveGear, needsLink } from "../../src/rules/profiles/artificer";
import { arcana, bladeSong, stone } from "../../src/rules/profiles/caster";
import { applyEquipmentRest, infusionProblem } from "../../src/rules/profiles/equipmentRest";
import { endRage, spikedArmor } from "../../src/rules/profiles/barbarian";
import { divineState, forgeItems, restForge } from "../../src/rules/profiles/divineState";
import { CONQUEROR, NIMBUS, profile as paladinState, ROOTS, SACRED, VOW } from "../../src/rules/profiles/paladin";
import { ownPowers } from "../../src/rules/profiles/powers";
import { warrior, type WarriorState } from "../../src/rules/profiles/warrior";
import { AASIMAR, REVELATION } from "../../src/rules/aasimar";
import { SURGE, WARD } from "../../src/rules/resources";
import { recoveryRule } from "@garizs/dnd-core/data/restActs";
import { ABILITIES } from "../../src/rules/types";
import { advanceTime, markFeatureConcentration, markFeatureEffect, markSpellEffect, replaceTemp, setManualCondition } from "../../src/rules/vitals";
import { byLevel } from "./read";

export interface State {
  id: string;
  /** "sample" states do not depend on a class and run on one hero of each class and on multiclass heroes. */
  sample?: true;
  /** Stored as a difference from this state instead of the rested hero. */
  from?: string;
  /** Only for heroes of these levels. */
  levels?: number[];
  /** Returns false when the hero has nothing to switch on. */
  on: (c: Character, sheet: Sheet) => boolean | void;
}

export const has = (s: Sheet, id: string) => s.features.some(f => f.feature.id === id);
export const sub = (c: Character, id: string, level = 1) => c.classes.some(e => e.subclassId === id && e.level >= level);
export const level = (c: Character, id: string) => c.classes.find(e => e.classId === id)?.level ?? 0;
export const effect = (c: Character, id: string, seconds = 60) => { markFeatureEffect(c, id, id, seconds); };

export const archiveTurn = (c: Character) => c.turn ??= {};
export function archiveMark(c: Character, key:string) {
  const t = archiveTurn(c);
  t.once = { ...t.once, [key]: 1 };
}
export function archivedRage(c: Character, choice: Partial<WarriorState> = {}) {
  c.toggles.rage = true;
  (c.vitals ??= {}).rageSeconds = 60;
  Object.assign(warrior(c), choice);
}
const rage = (name: string, path: string | null, from: number, choice: Pick<WarriorState, "beast" | "frenzy" | "divine" | "terrain"> = {}, more?: (c: Character) => void): State => ({
  id: name, ...(name !== "rage" && { from: "rage" }),
  on(c) {
    if (!level(c, "barbarian") || path && !sub(c, path, from)) return false;
    archivedRage(c, choice);
    more?.(c);
  },
});

// Экземпляр из старого файла уже отмечен в качестве потраченного.
function attacked(c: Character, sheet: Sheet) {
  if (!sheet.attacks.length) return false;
  const t = archiveTurn(c);
  t.action = "Атака";
  t.attacks = (t.attacks ?? 0) + 1;
  if (c.toggles.rage) warrior(c).attacked = true;
}
function castFirst(c: Character, sheet: Sheet, fits: (s: ReturnType<typeof listedSpells>[number]) => boolean, highest = false) {
  const list = listedSpells(c, sheet).filter(l => l.prepared && !l.ritualOnly && fits(l)).sort(byLevel);
  if (highest) list.reverse();
  for (const { spell } of list) {
    const i = sheet.slots.findIndex((n, j) => j + 1 >= spell.level && n > (c.slotsUsed[j] ?? 0));
    const pact = i === -1 && sheet.pact && sheet.pact.level >= spell.level && sheet.pact.count > c.pactUsed;
    if (!pact && i === -1) continue;
    if (pact) c.pactUsed++; else c.slotsUsed[i]++;
    if (spell.conc) {
      c.concentration = spell.id;
      c.concentrationSlot = pact ? sheet.pact!.level : i + 1;
      markSpellEffect(c, spell.id, c.concentrationSlot, "other");
    }
    return;
  }
  return false;
}

/** Everything is spent: the hero a rest has to restore. */
export function tire(c: Character, sheet: Sheet) {
  if (level(c, "barbarian")) archivedRage(c);
  if (sheet.slots.some(Boolean) || sheet.pact) castFirst(c, sheet, l => l.spell.conc);
  // The rest itself spends the recovery of slots.
  for (const r of sheet.resources) if (!r.unlimited && !recoveryRule(r.id)?.slotsOf) c.used[r.id] = r.max;
  c.slotsUsed = sheet.slots.concat(Array(9).fill(0)).slice(0, 9);
  c.pactUsed = sheet.pact?.count ?? 0;
  for (const h of sheet.hitDice) c.hitDiceUsed[h.die] = h.total - 1;
  c.exhaustion = 2;
  c.hp.current = 1;
  replaceTemp(c, 5);
  effect(c, "probe", 60);
  setManualCondition(c, "poisoned", true);
  if (level(c, "druid") >= 2) {
    const b = beasts.find(x => !x.elemental && x.cr <= 0.25);
    if (b) archivedForm(c, b);
  }
  if (sub(c, "genie", 14)) ownPowers(c).wishRests = 2;
  archiveTurn(c).action = "Рывок";
  archiveTurn(c).outsideTurn = true;
}

const best = (_c: Character, elemental: boolean) => beasts.filter(b => !!b.elemental === elemental)
  .sort((a, b) => b.cr - a.cr || (a.id < b.id ? -1 : 1));
const stars = (c: Character, type: "dragon" | "archer" | "chalice") => {
  if (!sub(c, "stars", 2)) return false;
  divineState(c).stars = { type, expires: 600, initial: type === "archer" };
  c.toggles["starry-form"] = true;
};
const element = (type: NonNullable<ReturnType<typeof arcana>["stone"]>): State => ({
  id: "stone " + type,
  on(c, s) {
    if (!has(s, stone)) return false;
    Object.assign(arcana(c), { stone: type, stoneHeld: true });
  },
});
const oath = (id: string, path: string): State => ({ id, on: (c, s) => has(s, id) && sub(c, path) ? effect(c, id) : false });
const spell = (id: string, slot: number, concentration: boolean, target: "self" | "other" = "self"): State => ({
  id, sample: true,
  on(c) {
    if (concentration) { c.concentration = id; c.concentrationSlot = slot; }
    markSpellEffect(c, id, slot, target);
  },
});

const infusions = Object.keys(catalog.features).filter(id => id.startsWith("infusion-") && !id.includes("-replicate-")).sort();

export const STATES: State[] = [
  rage("rage", null, 1),
  { id: "rage, next turn", from: "rage", on(c, s) {
    if (!level(c, "barbarian")) return false;
    archivedRage(c);
    if (attacked(c, s) === false) return false;
    c.turn = {};
  } },
  { id: "rage without an attack", from: "rage", on(c) {
    if (!level(c, "barbarian")) return false;
    archivedRage(c);
    endRage(c, "idle");
  } },
  rage("rage in plate", null, 1, {}, c => {
    const item = { ...gearItem("plate-armor"), uid: "extra-plate-armor" };
    c.inventory.push(item);
    setEquipped(c, item.uid, true);
  }),
  rage("rage reckless", null, 2, {}, c => { warrior(c).reckless = true; }),
  rage("rage frenzy", "berserker", 3, { frenzy: true }, c => { warrior(c).furious = true; }),
  rage("rage frenzy is over", "berserker", 3, { frenzy: true }, c => { endRage(c, "stop"); }),
  { id: "rage at zero hit points", from: "rage", on(c, s) {
    if (!level(c, "barbarian")) return false;
    archivedRage(c);
    c.hp.current = 0;
    endRage(c,"zero");
  } },
  ...(["bite", "tail"] as const).map(beast => rage("rage " + beast, "path-of-the-beast", 3, { beast })),
  // Claws need both hands free.
  rage("rage claws", "path-of-the-beast", 3, { beast: "claws" }, c => {
    for (const i of c.inventory) if (i.baseId && (catalog.equipment[i.baseId].weapon || catalog.equipment[i.baseId].armor?.cat === "shield")) setEquipped(c, i.uid, false);
  }),
  ...(["desert", "sea", "tundra"] as const).map(terrain => rage("rage " + terrain, "storm-herald", 3, { terrain })),
  rage("rage necrotic", "zealot", 3, { divine: "necrotic" }),
  rage("rage surge 6", "path-of-wild-magic", 3, {}, c => { warrior(c).surge = 6; }),
  { id: "rage spikes", from: "rage", on(c, s) {
    if (!sub(c, "battlerager", 3)) return false;
    c.inventory.push({ ...gearItem("spiked-armor"), uid: "spiked-armor", equipped: false });
    setEquipped(c, "spiked-armor", true);
    archivedRage(c);
    return spikedArmor(c, derive(c));
  } },
  ...(["swim", "climb"] as const).map((movement): State => ({ id: "beast " + movement, on(c) {
    if (!sub(c, "path-of-the-beast", 6)) return false;
    warrior(c).movement = movement;
  } })),

  { id: "form", on(c) {
    const [b] = best(c, false);
    if (level(c, "druid") < 2 || !b) return false;
    archivedForm(c, b);
  } },
  { id: "form worn gear", on(c) {
    const b = best(c, false)[1];
    if (level(c, "druid") < 2 || !b || !c.inventory.some(i => i.equipped)) return false;
    archivedForm(c, b, true);
  } },
  { id: "form elemental", on(c) {
    const [b] = best(c, true);
    if (!sub(c, "moon", 10) || !b) return false;
    archivedForm(c, b);
  } },
  { id: "stars dragon", on: c => stars(c, "dragon") }, { id: "stars archer", on: c => stars(c, "archer") }, { id: "stars chalice", on: c => stars(c, "chalice") },
  { id: "symbiosis", on(c) {
    if (!sub(c, "spores", 2)) return false;
    replaceTemp(c, 4 * level(c, "druid"));
    divineState(c).symbiosis = 600;
    c.toggles["symbiotic-entity"] = true;
  } },

  // toggles that a feature declares by itself
  ...["awakened-astral-self", "divine-soul-wings", "hexblade-curse-active", "bladesong"].map((id): State => ({
    id: "toggle " + id,
    on(c, s) {
      if (!s.toggles.some(t => t.id === id) && !has(s, id) &&
          !(id === "bladesong" && sub(c, "bladesinging")) && !(id === "hexblade-curse-active" && sub(c,"hexblade")) &&
          !(id === "awakened-astral-self" && sub(c, "astral-self", 17)) && !(id === "divine-soul-wings" && sub(c, "divine-soul", 14))) return false;
      c.toggles[id] = true;
      if (id === "bladesong") effect(c, bladeSong);
    },
  })),

  ...(["weapon", "armor"] as const).map((kind): State => ({ id: "forge " + kind, on(c) {
    const item = forgeItems(c).find(i => !i.magical && !!catalog.equipment[c.inventory.find(x => x.uid === i.uid)!.baseId!][kind]);
    return !!item && restForge(c, item.uid) === null;
  } })),
  { id: "knowledge of the ages", on(c, s) {
    const skill = Object.keys(s.skills).find(k => s.skills[k].prof === "none");
    if (!has(s, "knowledge-channel-divinity-knowledge-of-the-ages") || !skill) return false;
    effect(c, "knowledge-channel-divinity-knowledge-of-the-ages", 600);
    divineState(c).knowledge = skill;
  } },

  ...(["dao", "djinni", "efreeti", "marid"] as const).map((genie): State => ({ id: "genie " + genie, on(c) {
    if (!sub(c, "genie")) return false;
    c.choices = { ...c.choices, "genie-expanded-spell-list": ["genie-" + genie] };
    ownPowers(c).vessel = "held";
  } })),
  { id: "hexblade curse", on(c, s) {
    if (!has(s, "hexblade-hexblades-curse")) return false;
    effect(c, "hexblade-hexblades-curse");
    ownPowers(c).weaponTarget = "A";
  } },
  { id: "entropic ward", on(c, s) {
    if (!has(s, "great-old-one-entropic-ward")) return false;
    effect(c, "great-old-one-entropic-ward");
    ownPowers(c).weaponTarget = "A";
  } },
  { id: "pact weapon", on(c) {
    if (!c.choices["pact-boon"]?.includes("pact-of-the-blade")) return false;
    ownPowers(c).blade = "pact:greataxe";
    c.inventory.push({ ...gearItem("greataxe"), uid: ownPowers(c).blade!, equipped: true });
    c.turn = {};
  } },
  { id: "book of shadows lost", on(c) {
    if (!c.choices["pact-boon"]?.includes("pact-of-the-tome")) return false;
    ownPowers(c).bookLost = true;
  } },

  element("con"), element("speed"), element("darkvision"), element("fire"),
  { id: "sacred weapon", on(c, s) {
    const weapon = s.attacks.find(a => a.uid !== "unarmed");
    if (!sub(c, "devotion", 3) || !weapon) return false;
    effect(c, SACRED);
    paladinState(c).weapon = weapon.uid;
  } },
  { id: "wrathful smite", on(c) {
    if (level(c, "paladin") < 2) return false;
    c.concentration = "wrathful-smite";
    c.concentrationSlot = 1;
    markSpellEffect(c, "wrathful-smite", 1);
  } },
  { id: "vow of enmity", on(c) {
    if (!sub(c, "vengeance", 3)) return false;
    effect(c, VOW);
    Object.assign(paladinState(c), { enemy: "A", targetSelected: true });
  } },
  { id: "natures wrath", on(c) {
    if (!sub(c, "ancients", 3)) return false;
    effect(c, ROOTS);
    paladinState(c).restrained = "A";
  } },
  oath(CONQUEROR, "conquest"), oath("vengeance-avenging-angel", "vengeance"), oath(NIMBUS, "devotion"), oath("ancients-elder-champion", "ancients"),
  oath("glory-living-legend", "glory"), oath("watchers-mortal-bulwark", "watchers"), oath("treachery-icon", "treachery"), oath("crown-exalted-champion", "crown"),

  { id: "flourish", on(c) {
    if (!sub(c, "swords", 3)) return false;
    ownPowers(c).flourish = 5;
    archiveMark(c, "blade-flourish:speed");
  } },
  { id: "inspiration given", on: (c, s) => {
    if (!level(c,"bard")) return false;
    (c.resourceEffects ??= {}).granted = [{ target: "A", die: 8, expires: 600 }];
    c.used["bardic-inspiration"] = 1;
  } },
  { id: "giants might", on(c, s) {
    if (!has(s, "rune-knight-giants-might")) return false;
    warrior(c).giant = 10;
  } },
  { id: "runes", on(c) {
    const runes = c.choices["rune-knight-rune-carver"];
    if (!runes?.length || !c.inventory.length) return false;
    warrior(c).runes = Object.fromEntries(runes.map((id, i) => [id, c.inventory[i % c.inventory.length].uid]));
  } },
  { id: "fighting spirit", on(c, s) {
    if (!has(s, "samurai-fighting-spirit")) return false;
    warrior(c).spirit = true;
    replaceTemp(c, 5);
  } },
  { id: "unwavering mark", on(c, s) {
    if (!has(s, "cavalier-unwavering-mark")) return false;
    Object.assign(warrior(c), { marked: "A", reprisal: "A" });
  } },
  { id: "action surge", on(c) {
    if (level(c, "fighter") < 2) return false;
    archiveTurn(c).action = "Рывок";
    archiveTurn(c).extraActions = 1;
  } },
  { id: "war magic", on(c) {
    if (!sub(c, "eldritch-knight", 7)) return false;
    archiveTurn(c).spells = [{ economy: "action", level: 0 }];
    archiveTurn(c).action = "Заговор";
  } },

  { id: "agile parry", on(c, s) {
    if (!sub(c, "kensei", 3) || !s.attacks.length) return false;
    archiveMark(c, "attack:unarmed");
    effect(c, "kensei-agile-parry", 6);
  } },
  { id: "flurry of blows", on(c, s) {
    if (level(c,"monk") < 2) return false;
    c.turn = { action: "Атака", attacks: s.attacksPerAction, bonus: "Шквал ударов",
      pool: { label: "Шквал ударов", left: 2, kind: "unarmed" } };
  } },
  { id: "drunken technique", on(c, s) {
    if (!has(s, "drunken-master-drunken-technique")) return false;
    archiveMark(c, "drunken-technique");
  } },
  { id: "empty body", on: (c, s) => has(s, "empty-body") ? effect(c, "empty-body") : false },
  { id: "steady aim", on: (c, s) => has(s, "steady-aim") ? archiveMark(c,"steady-aim") : false },
  { id: "insight", on: (c, s) => has(s, "inquisitive-insightful-fighting") ? effect(c, "inquisitive-insightful-fighting") : false },
  { id: "ambush", on(c, s) {
    if (!has(s, "assassin-assassinate")) return false;
    archiveMark(c, "first-attack");
    archiveMark(c, "surprised");
  } },
  { id: "thrown blade", on(c, s) {
    if (!has(s, "soulknife-psychic-blades")) return false;
    archiveMark(c, "throw-blade");
    archiveMark(c, "soulknife-psychic-blades");
  } },
  { id: "favored foe", on(c, s) {
    if (!has(s, "favored-foe")) return false;
    Object.assign(rangerState(c), { target:"A", favored:true });
    markFeatureConcentration(c, "favored-foe", "Избранный враг", 60);
  } },
  { id: "first turn", on(c) {
    if (!sub(c, "gloom-stalker", 3)) return false;
    rangerState(c).first = true;
  } },
  { id: "first turn, last attack", from: "first turn", on(c, s) {
    if (!sub(c, "gloom-stalker", 3)) return false;
    rangerState(c).first = true;
    c.turn = {action:"Атака", attacks:s.attacksPerAction};
  } },
  { id: "hand of healing", on(c, s) {
    if (!has(s, "mercy-hand-of-healing")) return false;
    archiveMark(c,"mercy-hand-of-healing");
  } },
  ...(["multiattack-volley", "multiattack-whirlwind-attack"] as const).map((kind): State => ({ id: kind, on(c, s) {
    if (!has(s,kind)) return false;
    // В старой описи лук и двуручное оружие могли быть отмечены одновременно.
    const weapon = c.inventory.find(row => row.baseId && catalog.equipment[row.baseId]?.weapon?.range ===
      (kind === "multiattack-volley" ? "ranged" : "melee"));
    if (!weapon) return false;
    rangerState(c).series = {kind, weapon:weapon.uid, targets:["A","B","C"]};
  } })),
  { id: "third target", on(c, s) {
    if (!sub(c, "horizon-walker", 11) || attacked(c, s) === false) return false;
    rangerState(c).struck = ["A", "B"];
  } },
  { id: "stalkers flurry", on(c, s) {
    if (!sub(c, "gloom-stalker", 11) || attacked(c, s) === false) return false;
    archiveMark(c,"gloom-stalker-stalkers-flurry");
  } },
  ...(["prey", "planar"] as const).map((kind): State => ({ id: "ranger " + kind, on(c) {
    if (!sub(c, kind === "prey" ? "monster-slayer" : "horizon-walker",3)) return false;
    rangerState(c)[kind] = "A";
  } })),
  { id: "wounded prey", on(c, s) {
    if (!has(s, "hunters-prey-colossus-slayer")) return false;
    Object.assign(rangerState(c),{ target:"A", wounded:true });
  } },
  { id: "natures veil", on(c, s) {
    if (!has(s,"natures-veil")) return false;
    rangerState(c).veil = true;
    setManualCondition(c,"invisible", true);
  } },

  { id: "draconic resistance", on: (c, s) => has(s, "elemental-affinity") ? effect(c, "draconic-resistance:fire", 3600) : false },
  { id: "created slot", on(c) {
    if (level(c,"sorcerer") < 2) return false;
    (c.resourceEffects ??= {}).createdSlots = [1,0,0,0,0,0,0,0,0];
  } },
  { id: "arcane ward", on(c,s) {
    if (!s.resources.some(r => r.id === WARD)) return false;
    (c.resourceEffects ??= {}).ward = true;
    c.used[WARD] = 0;
  } },
  { id: "power surge", on(c,s) {
    const row = s.resources.find(r => r.id === SURGE);
    if (!row) return false;
    c.used[SURGE] = Math.max(0,row.max - 1);
  } },

  // Each infusion on a fitting object, known or not.
  ...infusions.map((id): State => ({ id: id, levels: [5, 20], on(c, s) {
    if (level(c, "artificer") < catalog.features[id].level) return false;
    c.choices["artificer-infuse-item"] = [id];
    c.profiles!.artificer!.infusions = [];
    // Boots, a helmet and a ring have no row of their own in the catalogue.
    c.inventory.push({ ...gearItem(null), uid: "extra-item", custom: { name: "Probe" } });
    if (id === "infusion-arcane-propulsion-armor") for (const i of c.inventory) if (i.baseId && !catalog.equipment[i.baseId].armor?.dex) setEquipped(c, i.uid, false);
    for (const item of [...c.inventory].sort((a, b) => Number(b.equipped) - Number(a.equipped))) {
      const plan = { uid: item.uid, id, ...(needsLink(c, id) && { linked: true }), ...(id === "infusion-resistant-armor" && { resistance: "fire" }) };
      if (infusionProblem(c, plan) || applyEquipmentRest(c, s, "long", { infusions: [plan] })) continue;
      setEquipped(c, item.uid, true);
      return;
    }
    return false;
  } })),
  { id: "infused item given away", on(c) {
    const item = c.inventory.find(i => i.equipped && c.profiles?.artificer?.infusions?.some(x => x.uid === i.uid));
    if (!item) return false;
    giveGear(c, item, "A");
  } },
  { id: "defensive field", on: (c, s) => c.profiles?.artificer?.model === "guardian" ? replaceTemp(c,level(c,"artificer")) : false },
  { id: "other armor model", on(c, s) {
    const a = c.profiles?.artificer;
    return !!a?.model && !applyEquipmentRest(c, s, "short", { model: a.model === "guardian" ? "infiltrator" : "guardian" });
  } },
  ...[2, 3].map((kind): State => ({ id: "elixir " + kind, on(c, s) {
    if (!sub(c, "alchemist", 3)) return false;
    c.profiles!.artificer!.elixirs = [];
    effect(c, "experimental-elixir:" + kind, 600);
  } })),

  { id: "revelation", on(c) {
    const form = c.choices[REVELATION]?.[0];
    if (c.raceId !== AASIMAR || !form || c.classes.reduce((n, e) => n + e.level, 0) < 3) return false;
    archiveTurn(c).revelation = { form, rounds: 10 };
  } },
  { id: "burning blade", on(c) {
    const item = c.inventory.find(i => i.magicId === "flame-tongue" && i.attuned);
    if (!item) return false;
    c.used["gear:fire:" + item.uid] = 1;
  } },
  { id: "copied ritual", on(c, s) {
    if (!has(s, "eldritch-invocation-book-of-ancient-secrets")) return false;
    ownPowers(c).copied = ["detect-magic", "identify", "phantom-steed"];
  } },
  { id: "intervention answered", on: (c, s) => { if (level(c, "cleric") < 10) return false; (c.resourceEffects ??= {}).interventionUntil = 604800; } },
  { id: "breath spent", on(c, s) {
    if (!s.breath) return false;
    c.used["breath-weapon"] = 1;
  } },

  { id: "cast concentration", on: (c, s) => castFirst(c, s, l => l.spell.conc && l.spell.level > 0) },
  { id: "cast highest", on: (c, s) => castFirst(c, s, l => !l.spell.conc && l.spell.level > 0, true) },
  { id: "attacked", on: (c, s) => attacked(c, s) },
  { id: "everything spent", levels: [20], on(c, s) {
    for (const r of s.resources) if (!r.unlimited) c.used[r.id] = r.max;
    c.pactUsed = s.pact?.count ?? 0;
    // One high slot is left: some abilities can be repeated for it.
    c.slotsUsed = c.slotsUsed.map((_, i) => Math.max(0, (s.slots[i] ?? 0) - Number(i === 4)));
  } },
  { id: "wounded, next turn", levels: [20], on(c, s) {
    c.hp.current = Math.floor(s.hpMax.value * 0.4);
    if (attacked(c, s) === false) return false;
    c.turn = {};
  } },

  // the same for everybody
  ...catalog.ref.conditions.filter(x => x.id !== "exhaustion").map((x): State => ({ id: x.id, sample: true, on: c => { setManualCondition(c, x.id, true); } })),
  ...[1, 2, 3, 4, 5, 6].map((n): State => ({ id: "exhaustion " + n, sample: true, on: (c) => { c.exhaustion = n; } })),
  spell("bless", 1, true), spell("shield-of-faith", 1, true), spell("mage-armor", 1, false), spell("shield", 1, false), spell("haste", 3, true), spell("fly", 3, true),
  spell("greater-invisibility", 4, true), spell("hunters-mark", 1, true, "other"), spell("hex", 1, true, "other"),
  { id: "feature concentration", sample: true, on: c => { markFeatureConcentration(c, "probe", "probe", 60); } },
  { id: "bless ends after a minute", sample: true, on(c) {
    c.concentration = "bless";
    c.concentrationSlot = 1;
    markSpellEffect(c, "bless", 1);
    advanceTime(c, 60);
  } },
  ...(["action", "bonus", "reaction"] as const).map((k): State => ({ id: k + " spent", sample: true, on: c => { archiveTurn(c)[k] = "Рывок"; } })),
  { id: "other creature's turn", sample: true, on: c => { archiveTurn(c).outsideTurn = true; } },
  { id: "new turn after an attack", sample: true, on: (c, s) => { attacked(c, s); c.turn = {}; } },
  // Подмога от союзника поднимает текущие хиты и предел, PHB RU, с. 257.
  { id: "aid from an ally", levels: [5], on(c) {
    if (!sub(c, "life") || level(c, "cleric") !== 5) return false;
    const before = heroEffects(c);
    (c.vitals ??= {}).active = fromHero({ id:c.id, conditions:[], exhaustion:0,
      effects:[{id:"aid", target:"self", slot:2, remaining:28800}] }, undefined, stamp(c))
      .map(e => ({ ...e, from:"A", uid:"received:aid" }));
    adjustCurrent(c,before);
  } },
  { id: "half hit points", sample: true, on: (c, s) => { c.hp.current = Math.floor(s.hpMax.value / 2); } },
  { id: "zero hit points", sample: true, on: (c, s) => { c.hp.current = 0; } },
  { id: "hammer of thunderbolts", sample: true, on(c) {
    for (const id of ["belt-of-giant-strength-hill", "gauntlets-of-ogre-power", "hammer-of-thunderbolts"]) {
      for (const i of c.inventory) if (i.magicId === id) i.equipped = i.attuned = false;
      c.inventory.push({ ...gearItem(null, id), uid: "extra-" + id, equipped: true, attuned: true });
    }
  } },
  { id: "edited items", sample: true, on(c, s) {
    const weapon = s.attacks.find(a => a.uid !== "unarmed"), worn = s.items.find(x => x.item.equipped && x.base?.armor);
    for (const i of c.inventory) {
      if (i.uid === weapon?.uid) i.stats = { attackBonus: 2, damageBonus: 3, extraDamage: [{ dice: "1d4", type: "acid" }], damageType: "force", ability: "cha", dice: "2d4", effect: "-", effectDice: "1d12" };
      if (i.uid === worn?.item.uid) i.stats = { ac: 15, acBonus: 1 };
    }
    c.inventory.push({ ...gearItem("signet-ring"), uid: "extra-ring", equipped: true, stats: { abilityBonuses: { wis: 2, cha: 4 }, acBonus: 1, weight: 5 } });
  } },
  { id: "manual maximum", sample: true, on: c => { c.hp.maxOverride = 99; } },
  { id: "all abilities 1", sample: true, on(c) {
    for (const a of ABILITIES) c.base[a] = 1;
    c.hpMethod = "rolled";
    for (const e of c.classes) e.hpRolls = Array(e.level).fill(1);
  } },
  { id: "shield without armor", sample: true, on(c, s) {
    for (const x of s.items) if (x.item.equipped && x.base?.armor) setEquipped(c, x.item.uid, false);
    c.inventory.push({ ...gearItem("shield"), uid: "extra-shield" });
    setEquipped(c, "extra-shield", true);
  } },
  { id: "no armor", sample: true, on(c, s) {
    const worn = s.items.filter(x => x.item.equipped && x.base?.armor);
    for (const x of worn) setEquipped(c, x.item.uid, false);
    return worn.length > 0;
  } },
  { id: "plate and shield", sample: true, on(c) {
    for (const id of ["plate-armor", "shield"]) {
      const item = { ...gearItem(id), uid: "extra-" + id };
      c.inventory.push(item);
      setEquipped(c, item.uid, true);
    }
  } },
];
