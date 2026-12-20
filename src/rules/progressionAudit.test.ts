import { describe, expect, it } from "vitest";
import progression from "../../docs/mobile/progression.md?raw";
import resourceIndex from "../../docs/mobile/resource-index.md?raw";
import { catalog } from "../data/catalog";
import { blankCharacter, type Character } from "./character";
import { derive, type Sheet } from "./derive";
import { gearItem } from "./itemGear";
import { giveReagents, issueStoredSpell, takeElixir } from "./profiles/artificerUse";
import { applyEquipmentRest } from "./profiles/equipmentRest";
import { newTurn } from "./turn";
import { featureCount, grantedChoices } from "./featureOptions";
import { abilityImprovements, advance, applyLevel, hasAsi, levelFeatures, optionProblem } from "./levelUp";
import { listedSpells } from "./listedSpells";
import { absorbWard, addPowerSurge, applyDivineIntervention, applyWizardCast, spendResources,
  usePowerSurge, INTERVENTION, SURGE, WARD } from "./resources";
import { planRest, projectRest } from "./rest";
import { spellSelectionStatus } from "./spellselection";
import { advanceTime } from "./vitals";

// Freeze the scope and the expected rules independently of the generated game data.
// Compare names against the checked-in contract, never regenerate it in this test.
const paths: Record<string, { die: number; selection: number }> = {
  barbarian: { die: 12, selection: 3 }, bard: { die: 8, selection: 3 },
  cleric: { die: 8, selection: 1 }, druid: { die: 8, selection: 2 },
  fighter: { die: 10, selection: 3 }, monk: { die: 8, selection: 3 },
  paladin: { die: 10, selection: 3 }, ranger: { die: 10, selection: 3 },
  rogue: { die: 8, selection: 3 }, sorcerer: { die: 6, selection: 1 },
  warlock: { die: 8, selection: 1 }, wizard: { die: 6, selection: 2 },
  artificer: { die: 8, selection: 3 },
};

function contract(id: string) {
  const section = progression.split('<a id="' + id + '"></a>')[1].split("<a id=")[0];
  const rows = [...section.matchAll(/^\| (\d+) \| \+(\d+) \| (.*?) \| (.*?) \| (.*?) \|$/gm)]
    .map(([, n, pb, , , names]) => ({ level: +n, pb: +pb, names: names === "—" ? "" : names }));
  const subclasses = [...section.matchAll(/^\| [^|]*\x60([\w-]+)\x60 \| (.*?) \|$/gm)].map(([, sub, text]) => {
    const gains = new Map([...text.matchAll(/\*\*(\d+)\*\* (.*?)(?= · \*\*|$)/g)].map(([, n, names]) => [+n, names]));
    return { sub, gains };
  });
  return { id, rows, subclasses };
}

const contracts = Object.keys(paths).map(contract);
const fullSlots = ["", "2", "3", "42", "43", "432", "433", "4331", "4332", "43331", "43332",
  "433321", "433321", "4333211", "4333211", "43332111", "43332111", "433321111", "433331111", "433332111", "433332211"];
const thresholds = (level: number, ...at: number[]) => at.filter(t => t <= level).length;

function checkMagic(sheet: Sheet, id: string, sub: string | null) {
  const n = sheet.level;
  const third = sub === "arcane-trickster" || sub === "eldritch-knight";
  const half = id === "artificer" || (["paladin", "ranger"].includes(id) && n >= 2);
  const full = ["bard", "cleric", "druid", "sorcerer", "wizard"].includes(id);
  const warlock = id === "warlock";
  const slots = fullSlots[full ? n : half ? Math.ceil(n / 2) : third ? Math.ceil(n / 3) : 0];
  const pact = warlock ? { level: Math.min(5, Math.ceil(n / 2)), count: thresholds(n, 1, 2, 11, 17) } : null;
  expect(sheet.slots).toEqual([...slots.padEnd(9, "0")].map(Number));
  expect(sheet.pact).toEqual(pact);
  const casting = sheet.casting.find(k => k.classId === id);
  if (!slots && !warlock) {
    expect(casting).toBeUndefined();
    return;
  }
  const ability = ["cleric", "druid", "ranger"].includes(id) ? "wis" : ["wizard", "artificer"].includes(id) || third ? "int" : "cha";
  const mod = ability === "cha" ? 4 : 2;
  const attack = mod + sheet.prof.value;
  const prepared = ["cleric", "druid", "wizard"].includes(id) ? n + mod :
    ["paladin", "artificer"].includes(id) ? Math.floor(n / 2) + mod : null;
  const cantripBase: Record<string, number> = { bard: 2, cleric: 3, druid: 2, sorcerer: 4, warlock: 2, wizard: 3 };
  const cantrips = third ? (id === "fighter" ? 2 : 3) + thresholds(n, 10) :
    id === "artificer" ? 2 + thresholds(n, 10, 14) : cantripBase[id] ? cantripBase[id] + thresholds(n, 4, 10) : 0;
  // The bard's normal known list excludes the two Magical Secrets picks at 10, 14 and 18.
  const known = third ? 3 + thresholds(n, 4, 7, 8, 10, 11, 13, 14, 16, 19, 20) :
    warlock ? Math.min(n + 1, 10) + thresholds(n, 11, 13, 15, 17, 19) :
    id === "sorcerer" ? Math.min(n + 1, 12) + thresholds(n, 13, 15, 17) :
    id === "ranger" ? 1 + Math.ceil(n / 2) :
    id === "bard" ? Math.min(n + 3, 12) + thresholds(n, 11, 13, 15, 17) : null;
  expect(casting).toMatchObject({ ability, attack: { value: attack }, dc: { value: 8 + attack },
    maxLevel: pact?.level ?? slots.length, cantrips, known, prepared: prepared == null ? null : { value: prepared } });
}

function checkClass(sheet: Sheet, id: string, sub: string | null) {
  const n = sheet.level;
  const steps = (...at: number[]) => thresholds(n, ...at);
  const stat = (key: string, expected: number) => expect(sheet.actVars["cs." + id + "." + key] ?? 0, key).toBe(expected);
  function pool(key: string, expected: number, reset: "long" | "short", die?: number) {
    const matches = sheet.resources.filter(r => r.id === key);
    if (!expected) {
      expect(matches, key).toEqual([]);
    } else {
      expect(matches, key).toHaveLength(1);
      const r = matches[0];
      expect([r.unlimited ? Infinity : r.max, r.reset, r.die], key).toEqual([expected, reset, die ? "к" + die : undefined]);
    }
  }
  const extra = ["barbarian", "monk", "paladin", "ranger"].includes(id) ||
    ["armorer", "battle-smith"].includes(sub ?? "") ? steps(5) :
    ["swords", "valor", "bladesinging"].includes(sub ?? "") ? steps(6) :
    id === "fighter" ? steps(5, 11, 20) : 0;
  expect(sheet.attacksPerAction).toBe(1 + extra);
  switch (id) {
    case "barbarian":
      pool("rage", n === 20 ? Infinity : 2 + steps(3, 6, 12, 17), "long");
      stat("rage_damage_bonus", 2 + steps(9, 16));
      expect(sheet.brutalDice).toBe(steps(9, 13, 17));
      break;
    case "bard":
      pool("bardic-inspiration", 4, n >= 5 ? "short" : "long", 6 + 2 * steps(5, 10, 15));
      stat("song_of_rest_die", n < 2 ? 0 : 6 + 2 * steps(9, 13, 17));
      break;
    case "cleric":
      pool("channel-divinity", steps(2, 6, 18), "short");
      stat("destroy_undead_cr", n < 8 ? steps(5) / 2 : steps(8, 11, 14, 17));
      break;
    case "druid":
      pool("wild-shape", n === 20 ? Infinity : 2 * steps(2), "short");
      stat("wild_shape_max_cr", [0, 0.25, 0.5, 1][steps(2, 4, 8)]);
      stat("wild_shape_swim", steps(4));
      stat("wild_shape_fly", steps(8));
      break;
    case "fighter":
      pool("second-wind", 1, "short");
      pool("action-surge", steps(2, 17), "short");
      pool("indomitable", steps(9, 13, 17), "long");
      break;
    case "monk":
      pool("ki", n < 2 ? 0 : n, "short");
      expect(sheet.actVars.martial).toBe(4 + 2 * steps(5, 11, 17));
      stat("unarmored_movement", [0, 10, 15, 20, 25, 30][steps(2, 6, 10, 14, 18)]);
      break;
    case "paladin":
      pool("divine-sense", 5, "long");
      pool("lay-on-hands", 5 * n, "long");
      pool("channel-divinity-paladin", steps(3), "short");
      stat("aura_range", [0, 10, 30][steps(6, 18)]);
      break;
    case "ranger":
      stat("favored_enemies", steps(1, 6, 14));
      stat("favored_terrain", steps(1, 6, 10));
      break;
    case "rogue":
      expect(sheet.sneakAttack).toBe(Math.ceil(n / 2) + "к6");
      break;
    case "sorcerer":
      pool("sorcery-points", n < 2 ? 0 : n, "long");
      stat("metamagic_known", n < 3 ? 0 : 2 + steps(10, 17));
      break;
    case "warlock":
      stat("invocations_known", n < 2 ? 0 : 2 + steps(5, 7, 9, 12, 15, 18));
      for (let slot = 6; slot <= 9; slot++) pool("act:mystic-arcanum-" + slot + "th-level", steps(2 * slot - 1), "long");
      break;
    case "wizard":
      pool("arcane-recovery", 1, "long");
      stat("arcane_recovery_levels", Math.ceil(n / 2));
      break;
    case "artificer":
      stat("infusions_known", n < 2 ? 0 : 4 + 2 * steps(6, 10, 14, 18));
      stat("infused_items", n < 2 ? 0 : 2 + steps(6, 10, 14, 18));
      break;
  }
}

// Follow the same hero throughout. Keep the ordinary build unbranched (no optional
// replacements or elective spells) so a new grant cannot be hidden by player picks.
function choose(c: Character, sub: string, improvements: number[]) {
  const { classId, level } = c.classes[0];
  if (level === paths[classId].selection) c.classes[0].subclassId = sub;
  const index = improvements.indexOf(level);
  if (index >= 0) c.asi[classId + ":" + level] = { kind: "asi", abilities: index < 5 ? { str: 2 } : { dex: 2 } };
  return c;
}

function checkAlwaysPrepared(c: Character, sheet: Sheet) {
  const { classId, subclassId } = c.classes[0];
  const sub = subclassId && catalog.subclasses[subclassId];
  if (!sub || !sub.spells?.length) return;
  const granted = sub.spellMode === "expanded" ? [] : sub.spells.filter(s => !s.feature && s.level <= sheet.level);
  const available = listedSpells(c, sheet).filter(s => s.classId === classId && s.prepared && s.always);
  expect(available.map(s => s.spell.id).sort()).toEqual([...new Set(granted.map(s => s.spell))].sort());
}

// Resource thresholds outside the class table. Read the reviewed rows for
// feature-owned pools and personal action uses, including their reset errata.
const pools = resourceIndex.split(/^## /m).filter(section =>
  /^(Особые запасы|Личные применения приёма)\r?\n/.test(section)).flatMap(section =>
  section.split(/\r?\n/).filter(row => row.startsWith("| ") && row.includes("](classes/")).map(row => {
    const [, name, source, amount, recovery] = row.split("|").map(s => s.trim());
    const key = (cell: string) => cell.match(/\x60([^\x60]+)\x60/)![1];
    const [formula, dice] = amount.split(" · ");
    return { id: key(name), feature: key(source), formula, dice, recovery };
  }));

function checkExtraPools(sheet: Sheet) {
  const features = new Set(sheet.features.map(o => o.feature.id));
  const n = sheet.level;
  const pb = sheet.prof.value;
  const maxima: Record<string, number> = {
    "1": 1, "2": 2, "3": 3, "БМ": pb, "2 * БМ": 2 * pb,
    "ур. класса": n, "1 + ур. класса": n + 1,
    "max(1, МДР)": 2, "max(1, ТЕЛ)": 2, "max(1, ХАР)": 4, "max(1, ИНТ)": 2,
    "max(1, СИЛ)": Math.max(1, sheet.mods.str), "2 * max(1, ИНТ)": 4,
    "2 * ур. класса + ИНТ": 2 * n + 2,
    "1 + (ур. класса >= 15)": 1 + thresholds(n, 15),
    "2 + (ур. класса >= 14)": 2 + thresholds(n, 14),
    "1 + (ур. класса >= 6) + (ур. класса >= 15)": 1 + thresholds(n, 6, 15),
    "1 + (ур. класса >= 6) + (ур. класса >= 18)": 1 + thresholds(n, 6, 18),
    "1 + (ур. класса >= 7) + (ур. класса >= 15)": 1 + thresholds(n, 7, 15),
    "4 + (ур. класса >= 7) + (ур. класса >= 15)": 4 + thresholds(n, 7, 15),
  };
  const active = new Map(sheet.resources.map(r => [r.id, r]));
  expect(active.size).toBe(sheet.resources.length);
  for (const { id, feature, formula, dice, recovery } of pools) {
    const r = active.get(id);
    if (!features.has(feature)) {
      if (r) throw new Error(id + " without " + feature);
      continue;
    }
    // The baseline hero has no item to store a spell in. The separate
    // inventory branch below exercises the real carrier and its charges.
    if (id === "spell-storing-item") {
      expect(r).toBeUndefined();
      continue;
    }
    expect(maxima[formula], formula).toBeDefined();
    expect(r?.max, id).toBe(maxima[formula]);
    if (recovery.startsWith("долгий") || id === "act:natural-recovery") expect(r?.reset, id).toBe("long");
    if (recovery.startsWith("короткий")) expect(r?.reset, id).toBe("short");
    if (dice) {
      const die = dice.split(", ").map(text => text.match(/^(?:(\d+) ур\. )?(к\d+)$/)!)
        .filter(match => !match[1] || Number(match[1]) <= n).at(-1);
      expect(r?.die, id).toBe(die?.[2]);
    }
  }
}

// These uses belong to individual objects. No direct edits of c.used confer
// bottles or a stored spell, and a normal rest cannot refill a stored item.
function verifyItemPayments(c: Character, sheet: Sheet) {
  const { classId, subclassId, level } = c.classes[0];
  if (classId !== "artificer") return [];
  const hero = structuredClone(c);
  const pool = (id: string) => derive(hero).resources.find(r => r.id === id);
  const paid: string[] = [];
  if (level === 10 || level === 11) {
    const id = "spell-storing-item";
    const item = { ...gearItem("quarterstaff"), equipped: true };
    hero.inventory.push(item);
    const store = { uid: item.uid, spell: "cure-wounds" };
    expect(pool(id)).toBeUndefined();
    const result = applyEquipmentRest(hero, derive(hero), "long", { store });
    if (level === 10) {
      expect(result).toBeTruthy();
      expect(pool(id)).toBeUndefined();
      return [];
    }
    expect(result).toBeNull();
    expect(pool(id)).toMatchObject({ max: 4, used: 0 });
    for (let n = 1; n <= 4; n++) {
      newTurn(hero);
      expect(issueStoredSpell(hero, item.uid)).toBeNull();
      expect(pool(id)?.used).toBe(n);
      if (n === 1) for (const kind of ["short", "long"] as const) {
        expect(applyEquipmentRest(hero, derive(hero), kind)).toBeNull();
        expect(pool(id)?.used).toBe(1);
      }
    }
    newTurn(hero);
    const empty = structuredClone(hero);
    expect(issueStoredSpell(hero, item.uid)).toBeTruthy();
    expect(hero).toEqual(empty);
    expect(applyEquipmentRest(hero, derive(hero), "long", { store })).toBeNull();
    expect(pool(id)).toMatchObject({ max: 4, used: 0 });
    paid.push(id);
  }
  if (subclassId === "alchemist" && [3, 6, 8, 9, 15].includes(level)) {
    const id = "experimental-elixir";
    const count = level === 3 ? 1 : level < 15 ? 2 : 3;
    expect(sheet.resources.find(r => r.id === id)).toMatchObject({ max: count, used: count });
    hero.inventory.push(gearItem("alchemists-supplies"), gearItem("vial", null, 4));
    const fill = { bottles: count, rolls: [2, 3, 4].slice(0, count) };
    expect(applyEquipmentRest(hero, derive(hero), "long", { bottles: count + 1 })).toBeTruthy();
    expect(applyEquipmentRest(hero, derive(hero), "long", fill)).toBeNull();
    expect(pool(id)).toMatchObject({ max: count, used: 0 });
    expect(applyEquipmentRest(hero, derive(hero), "short")).toBeNull();
    expect(pool(id)?.used).toBe(0);
    for (let n = 1; n <= count; n++) {
      newTurn(hero);
      expect(takeElixir(hero, derive(hero), 0, "")).toBe(true);
      expect(pool(id)?.used).toBe(n);
      if (level < 9) {
        expect(hero.profiles?.artificer?.reagents).toBeUndefined();
        continue;
      }
      // From 9th level every dose first grants 2d6 + INT temporary HP.
      // A new action cannot consume another vial while that roll is pending.
      expect(hero.profiles?.artificer?.reagents).toEqual({ target: "", bonus: 2 });
      newTurn(hero);
      const pending = structuredClone(hero);
      expect(takeElixir(hero, derive(hero), 0, "")).toBe(false);
      expect(giveReagents(hero, 3)).toBe(false);
      expect(giveReagents(hero, 15)).toBe(false);
      expect(hero).toEqual(pending);
      const temp = n === 1 ? 4 : 14;
      expect(giveReagents(hero, temp)).toBe(true);
      expect(hero.hp.temp).toBe(temp);
      expect(giveReagents(hero, temp)).toBe(false);
      expect(pool(id)?.used).toBe(n);
    }
    newTurn(hero);
    const empty = structuredClone(hero);
    expect(takeElixir(hero, derive(hero), 0, "")).toBe(false);
    expect(hero).toEqual(empty);
    expect(applyEquipmentRest(hero, derive(hero), "long", fill)).toBeNull();
    expect(pool(id)?.used).toBe(0);
    paid.push(id);
  }
  expect(hero.slotsUsed).toEqual(c.slotsUsed);
  return paid;
}

// Pay the full remaining allowance on a throwaway branch. A rejected second
// payment must leave both that allowance and every other counter intact.
function verifyPayments(c: Character, sheet: Sheet, old?: Sheet) {
  const copy = structuredClone(c);
  if (sheet.resources.some(r => r.id === WARD)) {
    expect(spendResources(copy, sheet, { [WARD]: 1 })).toBe(false);
    expect(applyWizardCast(copy, sheet, "mage-armor", 1)).toBe(true);
    sheet = derive(copy);
  }
  const changed = sheet.resources.filter(r => {
    const was = old?.resources.find(prev => prev.id === r.id);
    return !r.unlimited && r.max > r.used && (was?.max !== r.max || was.die !== r.die || was.reset !== r.reset);
  });
  if (!changed.length) return [];
  const prices = Object.fromEntries(changed.map(r => [r.id, r.max - r.used]));
  expect(spendResources(copy, sheet, prices)).toBe(true);
  const paid = derive(copy);
  const after = structuredClone(copy);
  for (const { id, max } of changed) {
    expect(paid.resources.find(r => r.id === id)?.used, id).toBe(max);
    expect(spendResources(copy, paid, { [id]: 1 }), id).toBe(false);
  }
  expect(copy).toEqual(after);
  for (const kind of ["short", "long"] as const) {
    const projected = projectRest(copy, paid, planRest(copy, paid, kind)).next;
    const next = derive(projected);
    for (const { id, max, reset } of changed) {
      const keep = [WARD, "arcane-recovery"].includes(id) || (kind === "short" && reset === "long");
      const restored = id === "sorcery-points" && sheet.level === 20 && kind === "short" ? 4 : 0;
      if (id === SURGE) {
        expect(next.resources.find(r => r.id === id)?.used, id + " after " + kind).toBe(max - 1);
        continue;
      }
      expect(next.resources.find(r => r.id === id)?.used, id + " after " + kind).toBe(keep ? max - restored : 0);
    }
  }
  return changed.map(r => r.id);
}

function reportLevel(c: Character, s: Sheet, prior?: { c: Character; sheet: Sheet }) {
  const { classId, subclassId } = c.classes[0];
  const before = new Set(prior?.sheet.features.map(f => f.feature.id));
  const additions = s.features.filter(o => !before.has(o.feature.id)).map(o => o.feature);
  const prompts = prior ? levelFeatures(prior.sheet, s, c, classId) : additions;
  const decisions = prompts.map(f => ({
    id: f.id, picks: featureCount(f, s.level),
    grants: grantedChoices(f).map(g => ({ key: g.key, count: g.count })),
    effects: (f.effects ?? []).filter(e => e.k.endsWith("Choice")).map(e => e.k),
  })).filter(d => d.picks || d.grants.length || d.effects.length);
  const casting = s.casting.find(k => k.classId === classId);
  const magic = casting && spellSelectionStatus(c, casting, prior?.c);
  if (magic) {
    expect(magic.cantrips).toEqual({ count: 0, limit: casting!.cantrips });
    if (magic.known) expect(magic.known).toEqual({ count: 0, limit: casting!.known });
    if (magic.book) expect(magic.book).toEqual({ count: 0, limit: prior ? 2 : 6 });
    if (magic.cantrips.limit || magic.known?.limit || magic.book?.limit) expect(magic.ready).toBe(false);
  }
  return {
    level: s.level, subclassId, pb: s.prof.value, hp: s.hpMax.value, current: c.hp.current,
    paid: [...verifyPayments(c, s, prior?.sheet), ...verifyItemPayments(c, s)],
    hitDice: s.hitDice, attacks: s.attacksPerAction, additions: additions.map(f => f.id),
    asi: c.asi[classId + ":" + s.level], decisions, slots: s.slots, pact: s.pact,
    casting: magic && { cantrips: magic.cantrips, known: magic.known, prepared: magic.prepared, book: magic.book },
    resources: s.resources.map(r => ({ id: r.id, max: r.max, die: r.die, used: r.used, reset: r.reset, unlimited: r.unlimited })),
  };
}

function snapshot(s: Sheet) {
  return {
    level: s.level, pb: s.prof.value, hp: s.hpMax.value, stats: s.scores, hitDice: s.hitDice,
    attacks: s.attacksPerAction, casting: s.casting, slots: s.slots, pact: s.pact,
    features: s.features.map(f => f.feature.id), resources: s.resources, variables: s.actVars,
  };
}

describe("progression · single class · 2014", () => {
  it("has the exact classes, 260 levels and 108 paths in the approved contract", ({ task }) => {
    Object.assign(task.meta, { resourceIds: pools.map(p => p.id) });
    expect(catalog.classList.map(c => c.id).sort()).toEqual(Object.keys(paths).sort());
    expect(contracts.flatMap(c => c.rows)).toHaveLength(260);
    expect(contracts.flatMap(c => c.subclasses)).toHaveLength(108);
    expect(pools).toHaveLength(165);
    for (const { id, rows, subclasses } of contracts) {
      expect(rows.map(row => row.level)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      expect(subclasses.map(x => x.sub).sort(), id).toEqual([...catalog.classes[id].subclasses].sort());
      for (const { sub, gains } of subclasses) {
        expect(catalog.subclasses[sub].class).toBe(id);
        expect([...gains.keys()][0], sub).toBe(paths[id].selection);
      }
    }
  });

  for (const { id, rows, subclasses } of contracts) {
    const { die, selection } = paths[id];
    const improvements = id === "fighter" ? [4, 6, 8, 12, 14, 16, 19] :
      id === "rogue" ? [4, 8, 10, 12, 16, 19] : [4, 8, 12, 16, 19];
    for (const { sub, gains } of subclasses) it(id + "/" + sub + " · 1 → 20", ({ task }) => {
      const levels: ReturnType<typeof reportLevel>[] = [];
      Object.assign(task.meta, { classId: id, subclassId: sub, levels });
      let c = blankCharacter();
      c.base = { str: 9, dex: 13, con: 13, int: 13, wis: 13, cha: 17 }; // human +1 to each
      c.classes = [{ classId: id, level: 1, subclassId: null, hpRolls: [] }];
      choose(c, sub, improvements);
      c.conditions = ["poisoned"];
      c.hp.temp = 3;
      c.hp.current = die + 2 + Number(sub === "draconic") - 1;
      c.hitDiceUsed[die] = 1;
      let before = derive(c);
      for (const { level: n, pb, names } of rows) {
        try {
          const previousIds = new Set(n === 1 ? [] : before.features.map(f => f.feature.id));
          const prior = n === 1 ? undefined : { c: structuredClone(c), sheet: before };
          if (n > 1) {
            const original = prior!.c;
            const preview = choose(advance(c, id), sub, improvements);
            const expected = snapshot(derive(preview));
            preview.classes[0].level = 0;
            preview.choices.cancelled = ["discard"];
            preview.used.cancelled = 1;
            expect(c).toEqual(original);

            const draft = choose(advance(c, id), sub, improvements);
            const next = derive(draft);
            expect(snapshot(next)).toEqual(expected);
            expect(applyLevel(c, draft, before, next)).toBe(true);
            expect(applyLevel(c, draft, before, next)).toBe(false);
            expect(snapshot(derive(c))).toEqual(expected);
            c = JSON.parse(JSON.stringify(c));
            expect(c).toMatchObject({
              conditions: original.conditions, slotsUsed: original.slotsUsed, pactUsed: original.pactUsed,
              used: original.used, hp: { temp: 3 }, choices: {},
            });
            before = derive(c);
            expect(snapshot(before)).toEqual(expected);
          }
          const sheet = before;
          const hp = die + (die / 2 + 1) * (n - 1) + n * (2 + Number(sub === "draconic")) +
            (id === "barbarian" && n === 20 ? 40 : 0);
          const activeSub = n >= selection ? sub : null;
          expect(c.classes[0].subclassId).toBe(activeSub);
          expect([sheet.level, sheet.prof.value, sheet.hpMax.value, c.hp.current]).toEqual([n, pb, hp, hp - 1]);
          expect(sheet.hitDice).toEqual([{ die, total: n, used: 1 }]);
          expect(pb).toBe(2 + Math.floor((n - 1) / 4));
          const asi = improvements.filter(lv => lv <= n);
          expect(hasAsi(id, n)).toBe(asi.includes(n));
          expect(abilityImprovements(c).map(x => x.key)).toEqual(asi.map(lv => id + ":" + lv));
          expect(sheet.scores.str.value).toBe(10 + 2 * Math.min(5, asi.length) + (id === "barbarian" && n === 20 ? 4 : 0));
          expect(sheet.scores.dex.value).toBe(14 + 2 * Math.max(0, asi.length - 5));
          const added = sheet.features.filter(x => !previousIds.has(x.feature.id));
          expect(added.map(x => x.feature.name).join(", ")).toBe([names, gains.get(n)].filter(Boolean).join(", "));
          for (const feat of previousIds) expect(sheet.features.some(x => x.feature.id === feat), feat).toBe(true);
          checkMagic(sheet, id, activeSub);
          checkClass(sheet, id, activeSub);
          checkAlwaysPrepared(c, sheet);
          checkExtraPools(sheet);
          levels.push(reportLevel(c, sheet, prior));
          // Leave one spent use/slot in every finite pool for the next transition.
          for (const r of sheet.resources) {
            if (r.unlimited || !r.max) continue;
            if (r.id === WARD || r.id === SURGE || r.id === "experimental-elixir") {
              expect(r.used, r.id).toBe(r.max - Number(r.id === SURGE));
              continue;
            }
            expect(r.used, r.id).toBe(c.used[r.id] ?? 0);
            c.used[r.id] = 1;
          }
          sheet.slots.forEach((slots, i) => { if (slots) c.slotsUsed[i] = 1; });
          if (sheet.pact) c.pactUsed = 1;
          before = derive(c);
        } catch (error) {
          throw new Error(id + "/" + sub + " level " + n + " · " + String(error), { cause: error });
        }
      }
      const max = structuredClone(c);
      expect(() => advance(c, id)).toThrow();
      expect(c).toEqual(max);
    });
  }
});

// Isolate optional sources from the default progression. Select valid bundles
// at each boundary to cover the 26 branch-specific pools in the resource index.
const options: [string, string, string, (level: number) => Record<string, string[]>][] = [
  ["cleric", "life", "harness", n => ({ "optional:cleric": n >= 2 ? ["cleric-harness-divine-power"] : [] })],
  ["paladin", "devotion", "harness", n => ({ "optional:paladin": n >= 3 ? ["paladin-harness-divine-power"] : [] })],
  ["ranger", "hunter", "replacements", n => ({
    "optional:ranger": ["deft-explorer", "favored-foe", ...(n >= 10 ? ["natures-veil"] : [])],
  })],
  ["fighter", "rune-knight", "cloud", n => ({
    "fighter-fighting-style": ["fighter-fighting-style-superior-technique"],
    "fighter-fighting-style-superior-technique": ["maneuver-trip-attack"],
    "rune-knight-rune-carver": ["rune-cloud", "rune-fire", "rune-hill", "rune-frost", "rune-stone"].slice(0, thresholds(n, 3, 3, 7, 10, 15)),
  })],
  ["fighter", "rune-knight", "storm", n => ({
    "rune-knight-rune-carver": ["rune-frost", "rune-stone", "rune-storm", "rune-cloud", "rune-fire"].slice(0, thresholds(n, 3, 3, 7, 10, 15)),
  })],
  ["warlock", "fiend", "talisman", n => ({
    "pact-boon": n >= 3 ? ["pact-of-the-talisman"] : [],
    "eldritch-invocations": [
      "eldritch-invocation-thief-of-five-fates", "eldritch-invocation-armor-of-shadows",
      "eldritch-invocation-mire-the-mind", "eldritch-invocation-protection-of-the-talisman",
      "eldritch-invocation-minions-of-chaos", "eldritch-invocation-bond-of-the-talisman",
      "eldritch-invocation-bewitching-whispers", "ghostly-gaze",
    ].slice(0, thresholds(n, 2, 2, 5, 7, 9, 12, 15, 18)),
  })],
  ["warlock", "fiend", "tome", n => ({
    "pact-boon": n >= 3 ? ["pact-of-the-tome"] : [],
    "pact-of-the-tome": n >= 3 ? ["guidance", "light", "fire-bolt"] : [],
    "eldritch-invocations": [
      "eldritch-invocation-beast-speech", "eldritch-invocation-eldritch-sight",
      "eldritch-invocation-sign-of-ill-omen", "eldritch-invocation-dreadful-word",
      "eldritch-invocation-gift-of-the-protectors", "eldritch-invocation-sculptor-of-flesh",
      "tomb-of-levistus", "cloak-of-flies",
    ].slice(0, thresholds(n, 2, 2, 5, 7, 9, 12, 15, 18)),
  })],
];

describe("progression · optional sources", () => {
  for (const [id, sub, branch, picks] of options) it(id + "/" + sub + " · " + branch, ({ task }) => {
    const c = blankCharacter();
    c.base = { str: 9, dex: 13, con: 13, int: 13, wis: 13, cha: 17 };
    c.classes = [{ classId: id, level: 1, subclassId: null, hpRolls: [] }];
    const checks: { level: number; paid: string[] }[] = [];
    Object.assign(task.meta, { branch, checks });
    let old: Sheet | undefined;
    for (let n = 1; n <= 20; n++) {
      const draft = n === 1 ? c : advance(c, id);
      if (n === paths[id].selection) draft.classes[0].subclassId = sub;
      draft.choices = picks(n);
      for (const [key, chosen] of Object.entries(draft.choices)) {
        if (!chosen.length || key.startsWith("optional:") || key === "pact-of-the-tome") continue;
        expect(optionProblem(catalog.features[key], draft, n, c), key).toBeUndefined();
      }
      if (n > 1) expect(applyLevel(c, draft, derive(c), derive(draft))).toBe(true);
      const current = derive(c);
      if (id === "ranger") expect(current.features.some(o => o.feature.id.startsWith("favored-enemy-"))).toBe(false);
      for (const [key, selected] of Object.entries(draft.choices)) {
        if (key === "pact-of-the-tome") continue;
        for (const feature of selected) expect(current.features.some(f => f.feature.id === feature), feature).toBe(true);
      }
      checkExtraPools(current);
      const paid = verifyPayments(c, current, old);
      if (paid.length) checks.push({ level: n, paid });
      old = current;
    }
  });
});

describe("progression · conditional resources", () => {
  function hero(id: string, level: number, sub: string) {
    const c = blankCharacter();
    c.base.int = 15;
    c.classes = [{ classId: id, level, subclassId: sub, hpRolls: [] }];
    c.hp.current = derive(c).hpMax.value;
    return c;
  }
  function rest(c: Character, kind: "short" | "long") {
    const sheet = derive(c);
    return projectRest(c, sheet, planRest(c, sheet, kind)).next;
  }
  const left = (c: Character, id: string) => {
    const r = derive(c).resources.find(r => r.id === id)!;
    return r.max - r.used;
  };

  it("cleric-08 · failed intervention refreshes after sleep, success after seven days", () => {
    const c = hero("cleric", 10, "life");
    const failed = structuredClone(c);
    expect(applyDivineIntervention(failed, derive(failed), 11)).toBe("failed");
    expect(left(rest(failed, "short"), INTERVENTION)).toBe(0);
    expect(left(rest(failed, "long"), INTERVENTION)).toBe(1);
    expect(applyDivineIntervention(c, derive(c), 10)).toBe("success");
    const x = rest(c, "long");
    expect(left(x, INTERVENTION)).toBe(0);
    advanceTime(x, (7 * 24 - 8) * 3600 - 1);
    expect(applyDivineIntervention(x, derive(x), 1)).toBe(false);
    advanceTime(x, 1);
    expect(applyDivineIntervention(x, derive(x), 11)).toBe("failed");
    const high = hero("cleric", 20, "life");
    expect(applyDivineIntervention(high, derive(high), 100)).toBe("success");
  });

  it("wizard-14 · unevoked, intact and depleted Arcane Ward are distinct", () => {
    const c = hero("wizard", 2, "abjuration");
    expect(left(c, WARD)).toBe(0);
    expect(applyWizardCast(c, derive(c), "magic-missile", 1)).toBe(false);
    expect(applyWizardCast(c, derive(c), "mage-armor", 1)).toBe(true);
    expect(left(c, WARD)).toBe(7);
    expect(absorbWard(c, derive(c), 9)).toBe(2);
    expect(left(c, WARD)).toBe(0);
    expect(applyWizardCast(c, derive(c), "shield", 1)).toBe(true);
    expect(left(c, WARD)).toBe(2);
    expect(left(rest(c, "short"), WARD)).toBe(2);
    const next = rest(c, "long");
    expect(left(next, WARD)).toBe(0);
    expect(applyWizardCast(next, derive(next), "shield", 1)).toBe(true);
    expect(left(next, WARD)).toBe(7);
  });

  it("war magic · one surge on long rest and on short rest only if empty", () => {
    const c = hero("wizard", 7, "war-magic");
    expect(left(c, SURGE)).toBe(1);
    expect(addPowerSurge(c, derive(c))).toBe(true);
    expect(left(rest(c, "short"), SURGE)).toBe(2);
    expect(left(rest(c, "long"), SURGE)).toBe(1);
    expect(usePowerSurge(c, derive(c))).toBe(3);
    expect(usePowerSurge(c, derive(c))).toBe(0);
    const next = rest(c, "short");
    expect(usePowerSurge(next, derive(next))).toBe(3);
    expect(left(next, SURGE)).toBe(0);
    expect(left(rest(next, "short"), SURGE)).toBe(1);
  });
});
