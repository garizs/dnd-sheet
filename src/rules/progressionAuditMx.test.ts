import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { actsFor } from "../data/personal";
import { applyProtectiveField, invocationStatus, payInvocation } from "./abilityUse";
import { actCards } from "./acts";
import { aimed, attemptsLeft, hitCards, quoteAttempt } from "./attempt";
import { blankCharacter, type Character } from "./character";
import { availableSlots, divineSmiteDice, recordHit, setRage, spendSlot } from "./combat";
import { derive } from "./derive";
import { criticalDice } from "./dice";
import { advance, applyLevel, cannotAddClass } from "./levelUp";
import { listedSpells, spellListKey } from "./listedSpells";
import { beasts, formLimit, takeBody } from "./profiles/beast";
import { applyBardInspiration, recoverPsionicDie, spendResources } from "./resources";
import { planRest, projectRest, restProblem } from "./rest";
import { castLocalSpell, moveMark, spellGate, type SpellDraft } from "./spellAction";
import { computeSpell } from "./spellcalc";
import { groupKnown, togglePreparation } from "./spellPreparation";
import { selectableSpell } from "./spellselection";
import { applyCardPlan, cardPlan, economyBlocked, newTurn, planHit, turnMut, turnOf } from "./turn";
import { activeEffects } from "./vitals";

// Exercise rules and persisted hero data only. Roll presentation and
// confirmation dialogs have separate browser scenarios.
const hero = (...classes: [string, number, string?][]) => {
  const c = blankCharacter();
  c.classes = classes.map(([classId, level, sub]) => ({ classId, level, subclassId: sub ?? null, hpRolls: [] }));
  c.base = { str: 15, dex: 13, con: 13, int: 15, wis: 13, cha: 17 };
  c.hp.current = derive(c).hpMax.value;
  return c;
};
const spells = (c: Character, classId: string, ...ids: string[]) => {
  for (const id of ids) c.spells.push({ classId, id, prepared: true });
};
const access = (c: Character, classId: string, id: string) =>
  listedSpells(c, derive(c)).find(l => l.classId === classId && l.spell.id === id)!;
function draft(c: Character, classId: string, spellId: string, slot: number, pact = false): SpellDraft {
  return { classId, spellId, access: spellListKey(access(c, classId, spellId)), target: "other",
    source: pact ? "pact" : slot ? "spellcasting:" + slot : "", confirmed: true, slot };
}
const caster = (c: Character, id: string) => derive(c).casting.find(k => k.classId === id)!;
const pool = (c: Character, id: string) => derive(c).resources.find(r => r.id === id)!;
const cards = (c: Character) => actCards(c, derive(c), actsFor(c));
const card = (c: Character, key: string) => cards(c).find(k => k.key === key)!;
const item = (c: Character, id: string) => c.inventory.push({
  uid: id, baseId: id, magicId: null, custom: null, equipped: true, attuned: false, qty: 1,
});
const attack = (c: Character, uid: string) => derive(c).attacks.find(a => a.uid === uid)!;

function rest(c: Character, kind: "short" | "long" = "short") {
  const sheet = derive(c);
  const d = planRest(c, sheet, kind);
  expect(restProblem(c, sheet, d)).toBeNull();
  return projectRest(c, sheet, d).next;
}

function spendCard(c: Character, key: string) {
  const k = card(c, key);
  const s = derive(c);
  const plan = cardPlan(turnOf(c), k, s.attacksPerAction, !!c.toggles.rage, false);
  if (typeof plan === "string" || economyBlocked(turnOf(c), k.economy)) return false;
  if (k.cost && "res" in k.cost && !spendResources(c, s, { [k.cost.res]: k.cost.n })) return false;
  applyCardPlan(turnMut(c), k, plan);
  return true;
}

function strike(c: Character, uid: string) {
  const sheet = derive(c);
  const a = attack(c, uid);
  const quote = quoteAttempt(turnOf(c), sheet, a);
  if ("error" in quote) throw new Error(quote.error);
  c.turn = quote.next;
  return hitCards(cards(c), a, sheet, quote.payment);
}

function series(c: Character, uid: string) {
  expect(derive(c).attacksPerAction).toBe(2);
  for (const left of [1, 0]) {
    strike(c, uid);
    expect(attemptsLeft(turnOf(c), 2)).toBe(left);
  }
  expect(quoteAttempt(turnOf(c), derive(c), attack(c, uid))).toHaveProperty("error");
}

describe("MX · multiclass states and payments · 2014", () => {
  it("MX-01 · either pool, spell from either class and short rest", () => {
    const c = hero(["bard", 5, "lore"], ["warlock", 3, "fiend"]);
    spells(c, "bard", "healing-word");
    spells(c, "warlock", "charm-person");
    expect(derive(c).slots.slice(0, 4)).toEqual([4, 3, 2, 0]);
    expect(derive(c).pact).toEqual({ count: 2, level: 2 });
    expect(castLocalSpell(c, draft(c, "bard", "healing-word", 2))).toBeNull();
    expect([c.slotsUsed[1], c.pactUsed]).toEqual([1, 0]);
    newTurn(c);
    expect(castLocalSpell(c, draft(c, "bard", "healing-word", 2, true))).toBeNull();
    expect([c.slotsUsed[1], c.pactUsed]).toEqual([1, 1]);
    newTurn(c);
    expect(applyBardInspiration(c, derive(c), "Лев")).toBe(true);
    expect(pool(c, "bardic-inspiration").used).toBe(1);
    const next = rest(c);
    expect([next.slotsUsed[1], next.pactUsed, pool(next, "bardic-inspiration").used]).toEqual([1, 0, 0]);
    expect(castLocalSpell(next, draft(next, "warlock", "charm-person", 2))).toBeNull();
    expect([next.slotsUsed[1], next.pactUsed]).toEqual([2, 0]);
  });

  it("MX-02 · wizard and cleric prepare separately and can upcast to III", () => {
    const c = hero(["wizard", 3, "evocation"], ["cleric", 2, "life"]);
    spells(c, "wizard", "fire-bolt");
    spells(c, "cleric", "guiding-bolt", "sacred-flame");
    const s = derive(c);
    expect(s.slots.slice(0, 4)).toEqual([4, 3, 2, 0]);
    expect(caster(c, "wizard")).toMatchObject({ maxLevel: 2, prepared: { value: 6 } });
    expect(caster(c, "cleric")).toMatchObject({ maxLevel: 1, prepared: { value: 4 } });
    expect(computeSpell(catalog.spells["fire-bolt"], c, s, { classId: "wizard" }).attack?.value).toBe(6);
    const bolt = computeSpell(catalog.spells["guiding-bolt"], c, s, { classId: "cleric", slot: 3 });
    expect(bolt.attack?.value).toBe(5);
    expect(bolt.effects[0].expr.dice).toEqual([{ n: 6, d: 6 }]);
    expect(computeSpell(catalog.spells["sacred-flame"], c, s, { classId: "cleric" }))
      .toMatchObject({ attack: null, save: { ability: "dex", dc: { value: 13 } } });
    expect(castLocalSpell(c, draft(c, "cleric", "guiding-bolt", 3))).toBeNull();
    expect(c.slotsUsed.slice(0, 3)).toEqual([0, 0, 1]);
  });

  it("MX-03 · two Channel Divinity effects have different DCs and one allowance", () => {
    const c = hero(["cleric", 6, "life"], ["paladin", 4, "devotion"]);
    const channel = "channel-divinity";
    const effects = ["channel-divinity-turn-undead", "channel-divinity-turn-the-unholy"];
    expect(derive(c).resources.filter(r => r.id.startsWith(channel))).toHaveLength(1);
    expect(pool(c, channel)).toMatchObject({ used: 0, max: 2, reset: "short" });
    for (const [i, key] of effects.entries()) {
      const k = card(c, key);
      expect(k.cost).toMatchObject({ res: channel, n: 1, left: 2 - i });
      expect(k.save?.dc).toBe(i ? 16 : 14);
      expect(spendCard(c, key)).toBe(true);
      expect(pool(c, channel).used).toBe(i + 1);
      newTurn(c);
    }
    const before = structuredClone(c);
    for (const key of effects) expect(spendCard(c, key)).toBe(false);
    expect(c).toEqual(before);
    expect(pool(rest(c), channel)).toMatchObject({ used: 0, max: 2 });
  });

  it("MX-04 · two attacks per action, surge, melee STR rage damage only", () => {
    const c = hero(["fighter", 5, "champion"], ["barbarian", 5, "berserker"]);
    item(c, "handaxe");
    item(c, "longbow");
    const melee = attack(c, "handaxe").damage.flat;
    const ranged = attack(c, "longbow").damage.flat;
    setRage(c, true);
    const axe = attack(c, "handaxe");
    expect(axe.ability).toBe("str");
    expect(axe.damage.flat).toBe(melee + 2);
    expect(aimed(axe, derive(c), true).damage.flat).toBe(melee);
    expect(attack(c, "longbow").damage.flat).toBe(ranged);
    series(c, "handaxe");
    expect(spendCard(c, "action-surge-1-use")).toBe(true);
    series(c, "handaxe");
    expect(spendCard(c, "action-surge-1-use")).toBe(false);
  });

  it("MX-05 · a dagger can sneak attack once, a punch cannot, one bonus action", () => {
    const c = hero(["monk", 5, "open-hand"], ["rogue", 3, "thief"]);
    item(c, "dagger");
    const s = derive(c);
    const sneak = strike(c, "dagger").find(k => k.key === "sneak-attack")!;
    expect(sneak.dice?.expr.dice).toEqual([{ n: 2, d: 6 }]);
    const hit = planHit(turnOf(c), [sneak], s.attacksPerAction, false, [])!;
    c.turn = hit.next;
    expect(planHit(turnOf(c), [sneak], s.attacksPerAction, false, [])).toBeUndefined();
    expect(strike(c, "unarmed").some(k => k.key === "sneak-attack")).toBe(false);
    const alt = structuredClone(c);
    expect(spendCard(c, "flurry-of-blows")).toBe(true);
    expect(spendCard(c, "cunning-action")).toBe(false);
    expect(pool(c, "ki").used).toBe(1);
    expect(spendCard(alt, "cunning-action")).toBe(true);
    expect(spendCard(alt, "flurry-of-blows")).toBe(false);
    expect(pool(alt, "ki").used).toBe(0);
  });

  it("MX-06 · rage ends concentration, beast HP absorbs damage and prompts a save", () => {
    const c = hero(["barbarian", 3, "berserker"], ["druid", 5, "moon"]);
    spells(c, "druid", "entangle");
    expect(castLocalSpell(c, draft(c, "druid", "entangle", 1))).toBeNull();
    expect(c.concentration).toBe("entangle");
    const rage = structuredClone(c);
    setRage(rage, true);
    expect(rage.concentration).toBeNull();
    const hp = c.hp.current;
    newTurn(c);
    const bear = beasts.find(b => b.id === "brown-bear")!;
    expect(formLimit(c, beasts.find(b => b.id === "polar-bear")!)).toBe("ПО выше 1");
    expect(formLimit(c, bear)).toBeNull();
    expect(pool(c, "wild-shape").used).toBe(0);
    expect(spendResources(c, derive(c), { "wild-shape": 1 })).toBe(true);
    takeBody(c, bear, {});
    expect(c.vitals?.form).toMatchObject({ id: "brown-bear", current: 34, max: 34, con: 3, remaining: 7200 });
    expect(pool(c, "wild-shape").used).toBe(1);
    expect(c.concentration).toBe("entangle");
    expect(recordHit(c, derive(c), 24)).toBe(12);
    expect(c.hp.current).toBe(hp);
    expect(c.vitals?.form?.current).toBe(10);
    expect(c.concentration).toBe("entangle");
  });

  it("MX-07 · selecting and discarding a critical smite leaves payment pending", () => {
    const c = hero(["paladin", 2], ["sorcerer", 3, "draconic"]);
    item(c, "longsword");
    const s = derive(c);
    expect(s.slots.slice(0, 3)).toEqual([4, 3, 0]);
    const smite = strike(c, "longsword").find(k => k.key === "divine-smite")!;
    const before = structuredClone(c);
    const slots = availableSlots(c, s);
    const chosen = slots.find(k => k.level === 2)!;
    const preview = () => planHit(turnOf(c), [smite], s.attacksPerAction, false, slots, chosen)!;
    expect(preview().selected[0].slot?.level).toBe(2);
    expect(c).toEqual(before);
    const hit = preview();
    const slot = hit.selected[0].slot!;
    expect(criticalDice(divineSmiteDice(slot.level), true).dice).toEqual([{ n: 6, d: 8 }]);
    expect(spendSlot(c, s, slot)).toBe(true);
    c.turn = hit.next;
    expect(c.slotsUsed.slice(0, 3)).toEqual([0, 1, 0]);
    expect(pool(c, "sorcery-points").used).toBe(0);
  });

  it("MX-08 · Hunter’s Mark lasts across both series and can change targets without a slot", () => {
    const c = hero(["ranger", 5, "hunter"], ["fighter", 3, "champion"]);
    item(c, "longbow");
    spells(c, "ranger", "hunters-mark");
    const mark = () => attack(c, "longbow").extra.filter(e => /Метка охотника/.test(e.when ?? ""));
    expect(mark()).toEqual([]);
    const start = draft(c, "ranger", "hunters-mark", 1);
    start.targets = ["Огр"];
    expect(castLocalSpell(c, start)).toBeNull();
    expect(c.concentration).toBe("hunters-mark");
    expect(economyBlocked(turnOf(c), "bonus")).toBeTruthy();
    expect(mark()).toMatchObject([{ dice: "1к6", when: expect.stringContaining("отмеченной цели") }]);
    series(c, "longbow");
    expect(spendCard(c, "action-surge-1-use")).toBe(true);
    series(c, "longbow");
    const marks = () => activeEffects(c).filter(e => e.concentration);
    expect(marks()).toMatchObject([{ id: "hunters-mark", targetName: "Огр", remaining: 3600 }]);
    expect(mark()).toHaveLength(1);
    expect(c.slotsUsed[0]).toBe(1);
    expect(moveMark(c, "hunters-mark", "Орк", true)).toBeTruthy();
    newTurn(c);
    const before = structuredClone(c);
    expect(moveMark(c, "hunters-mark", "Орк", false)).toBeTruthy();
    expect(moveMark(c, "hunters-mark", "Огр", true)).toBeTruthy();
    expect(c).toEqual(before);
    expect(moveMark(c, "hunters-mark", "Орк", true)).toBeNull();
    expect(marks()).toMatchObject([{ id: "hunters-mark", targetName: "Орк", remaining: 3600 }]);
    expect(c.slotsUsed).toEqual(before.slotsUsed);
    expect(economyBlocked(turnOf(c), "bonus")).toBeTruthy();
  });

  it("MX-09 · artificer rounds up for common slots without raising either list", () => {
    const c = hero(["artificer", 3, "alchemist"], ["wizard", 2, "evocation"]);
    expect(derive(c).slots.slice(0, 3)).toEqual([4, 3, 0]);
    for (const id of ["artificer", "wizard"]) {
      const k = caster(c, id);
      expect(k.maxLevel).toBe(1);
      expect(selectableSpell(catalog.spells["detect-magic"], c, k)).toBe(true);
      expect(catalog.spells["invisibility"].classes).toContain(id);
      expect(selectableSpell(catalog.spells["invisibility"], c, k)).toBe(false);
    }
    spells(c, "wizard", "magic-missile");
    expect(castLocalSpell(c, draft(c, "wizard", "magic-missile", 2))).toBeNull();
    expect(c.slotsUsed[1]).toBe(1);
  });

  it("MX-10 · unpreparing wizard Sleep preserves bard access after a JSON round trip", () => {
    const c = hero(["bard", 3, "lore"], ["wizard", 2, "evocation"]);
    for (const id of ["bard", "wizard"]) spells(c, id, "sleep");
    const groups = (x: Character) => groupKnown(listedSpells(x, derive(x)), true);
    expect(groups(c)).toHaveLength(1);
    expect(groups(c)[0]).toHaveLength(2);
    const hidden = draft(c, "wizard", "sleep", 1);
    c.spells = togglePreparation(c, caster(c, "wizard"), access(c, "wizard", "sleep"))!;
    const x: Character = JSON.parse(JSON.stringify(c));
    expect(groups(x)[0].map(l => l.classId)).toEqual(["bard"]);
    expect(castLocalSpell(x, hidden)).toBeTruthy();
    expect(castLocalSpell(x, draft(x, "bard", "sleep", 1))).toBeNull();
    newTurn(x);
    x.slotsUsed = [...derive(x).slots];
    const noSlots = structuredClone(x);
    expect(castLocalSpell(x, draft(x, "bard", "sleep", 1))).toBeTruthy();
    expect(x).toEqual(noSlots);
  });

  it("MX-11 · first Unarmored Defense only, including its own shield restriction", () => {
    for (const [first, second] of [["monk", "barbarian"], ["barbarian", "monk"]]) {
      const c = hero([first, 1], [second, 1]);
      c.base.con = 17; // DEX +2, WIS +2, CON +4
      const sub = first === "monk";
      const s = derive(c);
      expect(s.features.filter(f => f.feature.id.endsWith("unarmored-defense")).map(f => f.classId)).toEqual([first]);
      expect(s.ac.value).toBe(sub ? 14 : 16);
      expect(s.ac.parts.map(p => p.label)).toContain(sub ? "Модификатор МДР" : "Модификатор ТЕЛ");
      item(c, "shield");
      expect(derive(c).ac.value).toBe(sub ? 14 : 18);
      c.inventory[0].equipped = false;
      expect(derive(c).ac).toEqual(s.ac);
    }
  });

  it("MX-12 · each third-caster rounds down separately in a shared slot pool", () => {
    const c = hero(["fighter", 4, "eldritch-knight"], ["rogue", 4, "arcane-trickster"]);
    const s = derive(c);
    expect([s.level, s.prof.value]).toEqual([8, 3]);
    expect(s.slots.slice(0, 3)).toEqual([3, 0, 0]);
    expect(s.casting.map(k => [k.classId, k.list, k.maxLevel, k.cantrips, k.known])).toEqual([
      ["fighter", "wizard", 1, 2, 4], ["rogue", "wizard", 1, 3, 4],
    ]);
    expect(s.pact).toBeNull();
  });

  it("MX-13 · one grouped Fire Bolt, two modifiers, total-level scaling and no spend", () => {
    const c = hero(["sorcerer", 3, "draconic"], ["wizard", 2, "evocation"]);
    c.base.int = 13;
    for (const id of ["sorcerer", "wizard"]) spells(c, id, "fire-bolt");
    const before = structuredClone(c);
    const s = derive(c);
    const groups = groupKnown(listedSpells(c, s), true);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(2);
    for (const { spell, classId } of groups[0]) {
      const result = computeSpell(spell, c, s, { classId });
      expect(result.attack?.value).toBe(classId === "sorcerer" ? 7 : 5);
      expect(result.effects[0].expr.dice).toEqual([{ n: 2, d: 10 }]);
    }
    expect(c).toEqual(before);
  });

  it("MX-14 · Mire the Mind needs Pact Magic and a separate long-rest use", () => {
    const c = hero(["warlock", 5, "fiend"], ["bard", 5, "lore"]);
    const key = "eldritch-invocation-mire-the-mind";
    c.choices["eldritch-invocations"] = [key];
    c.pactUsed = 2;
    expect(derive(c).pact).toEqual({ count: 2, level: 3 });
    expect(derive(c).slots[2]).toBe(2);
    const before = structuredClone(c);
    expect(invocationStatus(c, derive(c), card(c, key))).toMatch(/договора/);
    expect(payInvocation(c, derive(c), card(c, key))).toBe(false);
    expect(c).toEqual(before);
    const next = rest(c);
    expect(payInvocation(next, derive(next), card(next, key))).toBe(true);
    expect([next.pactUsed, next.slotsUsed[2]]).toEqual([1, 0]);
    const spent = rest(next);
    expect(spent.pactUsed).toBe(0);
    expect(payInvocation(spent, derive(spent), card(spent, key))).toBe(false);
    expect(spent.pactUsed).toBe(0);
    const renewed = rest(spent, "long");
    expect(payInvocation(renewed, derive(renewed), card(renewed, key))).toBe(true);
  });

  it("MX-15 · Psi Warrior and Soulknife spend and recover different psionic dice", () => {
    const c = hero(["fighter", 5, "psi-warrior"], ["rogue", 3, "soulknife"]);
    const warrior = "psi-warrior-psionic-dice", knife = "soulknife-psionic-dice";
    expect(pool(c, warrior)).toMatchObject({ die: "к8", used: 0, max: 6 });
    expect(pool(c, knife)).toMatchObject({ die: "к6", used: 0, max: 6 });
    const key = "psi-warrior-psionic-power";
    expect(card(c, key)).toMatchObject({ economy: "reaction", cost: { res: warrior, n: 1 } });
    const before = structuredClone(c);
    expect(applyProtectiveField(c, derive(c), 15, 9)).toBeNull();
    expect(c).toEqual(before);
    expect(applyProtectiveField(c, derive(c), 15, 8)).toBe(4);
    expect(economyBlocked(turnOf(c), "reaction")).toBeTruthy();
    expect(applyProtectiveField(c, derive(c), 15, 1)).toBeNull();
    expect(pool(c, warrior).used).toBe(1);
    expect(pool(c, knife).used).toBe(0);
    newTurn(c);
    expect(recoverPsionicDie(c, derive(c), warrior)).toBe(true);
    expect(pool(c, warrior).used).toBe(0);
    expect(economyBlocked(turnOf(c), "bonus")).toBeTruthy();
    expect(applyProtectiveField(c, derive(c), 4, 1)).toBe(0);
    newTurn(c);
    expect(recoverPsionicDie(c, derive(c), warrior)).toBe(false);
    const next = rest(c);
    expect(pool(next, warrior).used).toBe(1);
    expect(pool(next, knife).used).toBe(0);
    expect(recoverPsionicDie(next, derive(next), warrior)).toBe(true);
  });

  it("MX-16 · qualifying Pact Magic leaves a lone subclass caster’s three I slots", () => {
    const c = hero(["fighter", 4, "eldritch-knight"]);
    c.base.cha = 11;
    expect(cannotAddClass(c, derive(c), "warlock")).toBeTruthy();
    expect(() => advance(c, "warlock")).toThrow();
    c.base.cha = 12;
    const next = advance(c, "warlock");
    next.classes[1].subclassId = "fiend";
    expect(applyLevel(c, next, derive(c), derive(next))).toBe(true);
    const s = derive(c);
    expect(s.slots.slice(0, 3)).toEqual([3, 0, 0]);
    expect(s.pact).toEqual({ count: 1, level: 1 });
    expect(s.level).toBe(5);
  });

  it("MX-17 · a stale pact payment fails, confirmation pays only the newly chosen II", () => {
    const c = hero(["bard", 5, "lore"], ["warlock", 3, "fiend"]);
    spells(c, "bard", "healing-word");
    const d = draft(c, "bard", "healing-word", 2, true);
    d.targets = ["Лев"];
    const reason = (x: SpellDraft) => spellGate(c, derive(c), access(c, "bard", "healing-word"), x);
    expect(reason(d)).toBeNull();
    c.pactUsed = 2; // the local allowance changed after the original quote
    const before = structuredClone(c);
    expect(reason(d)).toBeTruthy();
    expect(castLocalSpell(c, d)).toBeTruthy();
    expect(c).toEqual(before);
    const replacement = { ...d, source: "spellcasting:2" };
    expect(reason(replacement)).toBeNull();
    expect(castLocalSpell(c, replacement)).toBeNull();
    expect([c.slotsUsed[1], c.pactUsed]).toEqual([1, 2]);
    expect(castLocalSpell(c, replacement)).toBeTruthy();
    expect(c.slotsUsed[1]).toBe(1);
  });

  it("MX-18 · two level-six drafts diverge and only the accepted one survives", () => {
    const c = hero(["bard", 4, "lore"], ["warlock", 1, "fiend"]);
    const original = structuredClone(c);
    const bard = advance(c, "bard");
    const warlock = advance(c, "warlock");
    expect(pool(bard, "bardic-inspiration")).toMatchObject({ max: 4, die: "к8", reset: "short" });
    expect(derive(bard).slots.slice(0, 4)).toEqual([4, 3, 2, 0]);
    expect(derive(bard).pact).toEqual({ level: 1, count: 1 });
    expect(pool(warlock, "bardic-inspiration")).toMatchObject({ max: 4, die: "к6", reset: "long" });
    expect(derive(warlock).slots.slice(0, 4)).toEqual([4, 3, 0, 0]);
    expect(derive(warlock).pact).toEqual({ level: 1, count: 2 });
    expect(derive(warlock).actVars["cs.warlock.invocations_known"]).toBe(2);
    expect(c).toEqual(original);
    const before = derive(c);
    expect(applyLevel(c, bard, before, derive(bard))).toBe(true);
    expect(applyLevel(c, warlock, before, derive(warlock))).toBe(false);
    expect(c.classes.map(e => e.level)).toEqual([5, 1]);
    expect(derive(c).pact).toEqual({ level: 1, count: 1 });
    expect(derive(c).features.some(e => e.feature.id === "eldritch-invocations")).toBe(false);
  });
});
