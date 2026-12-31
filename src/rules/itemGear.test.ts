import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { formatDice } from "./dice";
import { normalizeCharacter } from "../state/saves";
import { applyAttune, attuneLimit, linkedItems } from "./attune";
import { answer, decide, ownFight } from "../table/personalFight";
import { ammoFor, gearItem, recoverArrows, selectAmmo, setEquipped, setGrip, setOffHand, unitWeight, unpackOne } from "./itemGear";

function hero(classId = "monk", level = 5) {
  const c = blankCharacter();
  c.classes = [{ classId, level, subclassId: null, hpRolls: [] }];
  c.base.dex = c.base.wis = 15;
  return c;
}

const ask = (c: Character) => {
  const { command, answers } = c.personal!.pending!, result = ownFight(c, derive(c)).play(command, answers);
  return result.kind === "ask" ? result.questions : [];
};

describe("inventory quantities and personal effects", () => {
  it("keeps dropped copies out of carried weight until the chosen item is picked up", () => {
    const c = hero("druid"), knife = gearItem("dagger"), spare = gearItem("dagger");
    c.inventory = [knife, spare];
    c.profiles = {divine:{ground:[knife.uid,spare.uid]}};
    expect(derive(c).weight.total).toBe(0);
    setEquipped(c,knife.uid,true);
    expect(c.profiles.divine?.ground).toEqual([spare.uid]);
    expect(derive(c).weight.total).toBe(1);
    setEquipped(c,knife.uid,false);
    expect(derive(c).weight.total).toBe(1);
  });
  it("gear-02, gear-15 preserves the monk die, one unconditional rider and the rogue offhand formula", () => {
    const c = hero(), blade = gearItem("dagger"), other = gearItem("dagger");
    c.inventory = [blade, other];
    blade.equipped = other.equipped = true;
    blade.stats = { magical: true, extraDamage: [{ dice: "3d6", type: "psychic" }] };
    const [attack, plain] = derive(c).attacks;
    expect(attack.toHit.value).toBe(6);
    expect(formatDice(attack.damage)).toBe("1к6 + 3");
    expect(attack.extraDamage).toEqual(blade.stats.extraDamage);
    expect(plain.extraDamage).toBeUndefined();
    c.classes = hero("rogue", 1).classes;
    expect(setOffHand(c, other.uid, true)).toBeUndefined();
    expect(formatDice(derive(c).attacks[1].damage)).toBe("1к4");
    setEquipped(c, blade.uid, false);
    expect(setOffHand(c, other.uid, true)).toContain("два лёгких");
  });

  it("gear-03, gear-21 cloak needs wear and bond, removal doesn't end the bond", () => {
    const c = hero(), cloak = gearItem(null, "cloak-of-protection");
    c.inventory = [cloak];
    const stats = () => { const s = derive(c); return [s.ac.value, s.saves.dex.calc.value, s.attuned]; };
    setEquipped(c, cloak.uid, true);
    expect(stats()).toEqual([16, 6, 0]);
    expect(applyAttune(c, { uid: cloak.uid, mode: "attune" })).toBeUndefined();
    expect(stats()).toEqual([17, 7, 1]);
    setEquipped(c, cloak.uid, false);
    expect(stats()).toEqual([16, 6, 1]);
    expect(applyAttune(c, { uid: cloak.uid, mode: "end-attunement" })).toBeUndefined();
    expect(stats()).toEqual([16, 6, 0]);
  });

  it("gear-04 enforces the class limit and separates duplicate copies before attunement", () => {
    const c = hero();
    c.inventory = ["cloak-of-protection", "ring-of-protection", "gauntlets-of-ogre-power", "amulet-of-health"].map(id => gearItem(null, id));
    for (const i of c.inventory.slice(0, 3)) expect(applyAttune(c, { uid: i.uid, mode: "attune" })).toBeUndefined();
    const fourth = c.inventory[3];
    fourth.qty = 2;
    const choice = { uid: fourth.uid, mode: "attune" as const };
    expect(applyAttune(c, choice)).toContain("3/3");
    for (const [level, limit] of [[9, 3], [10, 4], [14, 5], [18, 6]]) {
      c.classes = hero("artificer", level).classes;
      expect(attuneLimit(c)).toBe(limit);
    }
    c.classes = hero("artificer", 10).classes;
    expect(applyAttune(c, choice)).toBeUndefined();
    expect(linkedItems(c)).toHaveLength(4);
    expect(derive(c).warnings.some(w => w.text.startsWith("Настроено"))).toBe(false);
    c.classes = hero("artificer", 14).classes;
    expect(applyAttune(c, { uid: c.inventory[4].uid, mode: "attune" })).toContain("Вторая копия");
    expect(fourth.qty).toBe(1);
  });

  it("gear-05 shield blocks two hands, armor replaces the previous one", () => {
    const c = hero("fighter"), staff = gearItem("quarterstaff"), shield = gearItem("shield"), scale = gearItem("scale-mail");
    c.inventory = [staff, shield, scale, { ...gearItem("leather-armor"), equipped: true }];
    setEquipped(c, scale.uid, true);
    setEquipped(c, staff.uid, true);
    expect(setGrip(c, staff.uid, true)).toBeUndefined();
    expect(derive(c).ac.value).toBe(16);
    expect(formatDice(derive(c).attacks[0].damage)).toContain("1к8");
    setEquipped(c, shield.uid, true);
    expect(setGrip(c, staff.uid, true)).toContain("щитом");
    expect(formatDice(derive(c).attacks[0].damage)).toContain("1к6");
    expect(derive(c).ac.value).toBe(18);
  });

  it("gear-08, gear-16, gear-20 item strength applies once, one pack expands without changing weight", () => {
    const c = hero(), pack = gearItem("explorers-pack", null, 2), amulet = gearItem(null);
    c.inventory = [pack];
    expect(derive(c).weight.total).toBe(118);
    unpackOne(c, pack.uid);
    expect(pack.qty).toBe(1);
    expect(c.inventory).toHaveLength(9);
    expect(derive(c).weight.total).toBe(118);
    const darts = gearItem("dart", null, 8);
    c.inventory = [darts, amulet];
    amulet.custom = { name: "Амулет" };
    amulet.qty = 3;
    amulet.stats = { abilityBonuses: { str: 2 } };
    c.base.str = 15;
    expect(derive(c).weight).toEqual({ total: 2, capacity: 240 });
    amulet.equipped = true;
    darts.qty = 1;
    expect(derive(c).weight).toEqual({ total: 0.25, capacity: 270 });
    expect(derive(normalizeCharacter(c)).scores.str.value).toBe(18);
    expect(c.base.str).toBe(15);
  });

  it("gear-13, gear-19 counts ammunition per shot and ordinary arrow recovery per search", () => {
    const c = hero("ranger"), bow = gearItem("longbow"), arrow = gearItem("arrow", null, 20), magic = gearItem("arrow", "ammunition-2");
    c.inventory = [bow, arrow];
    bow.equipped = true;
    expect(derive(c).weight.total).toBe(3);
    // Три выстрела в личном бою, по одному за ход.
    c.hp.current = 20;
    expect(decide(c, { type: "start", actor: "self" })).toBeUndefined();
    expect(answer(c, "initiative", { by: "hand", faces: [20] })).toBeUndefined();
    for (let i = 0; i < 3; i++) {
      expect(decide(c, { type: "attack", actor: "self", weapon: bow.uid, targets: ["other"] })).toBeUndefined();
      for (let n = 0; c.personal?.pending && n < 9; n++) {
        const [q] = ask(c);
        expect(answer(c, q.key, q.kind === "roll" ? Array.from({ length: q.count }, () => 2) : q.kind === "number" ? q.min : "options" in q ? q.options.slice(0, q.min).map(o => o.id) : { x: 0, y: 0 })).toBeUndefined();
      }
      for (let n = 0; n < 2; n++) expect(decide(c, { type: "next", actor: c.personal!.state!.clock.current })).toBeUndefined();
    }
    expect(decide(c, { type: "stop", actor: "self" })).toBeUndefined();
    expect(c.inventory.find(i => i.uid === arrow.uid)!.qty).toBe(17);
    expect(derive(c).weight.total).toBeCloseTo(2.85);
    expect(recoverArrows(c)).toBe(1);
    expect(recoverArrows(c)).toBe(0);
    expect(c.inventory.find(i => i.uid === arrow.uid)!.qty).toBe(18);
    expect(derive(c).weight.total).toBeCloseTo(2.9);
    c.inventory.push(magic);
    const normal = derive(c).attacks[0];
    selectAmmo(c, bow.uid, magic.uid);
    expect(ammoFor(normalizeCharacter(c), bow.uid)?.selected?.uid).toBe(magic.uid);
    const enchanted = derive(c).attacks[0];
    expect(enchanted.toHit.value).toBe(normal.toHit.value + 2);
    expect(enchanted.damage.flat).toBe(normal.damage.flat + 2);
    for (const [id, weight] of [["blowgun-needle", .02], ["crossbow-bolt", .075], ["sling-bullet", .075]] as const) {
      const ammo = gearItem(id);
      expect(unitWeight(ammo, catalog)).toBeCloseTo(weight);
      ammo.stats = { weight: 2.2 };
      expect(unitWeight(ammo, catalog)).toBe(2.2);
    }
  });

  it("never mutates gear on derivation, hammer +1 is independent of its conditional +4 STR", () => {
    const c = hero("fighter"), hammer = gearItem("maul", "hammer-of-thunderbolts"), belt = gearItem(null, "belt-of-giant-strength-hill"),
      hands = gearItem(null, "gauntlets-of-ogre-power");
    c.inventory = [hammer, belt, hands];
    hammer.equipped = true;
    const choice = { uid: hammer.uid, mode: "attune" as const };
    expect(applyAttune(c, choice)).toContain("пояс");
    expect(derive(c).attacks[0].damage.flat).toBe(1);
    hands.equipped = belt.equipped = belt.attuned = true;
    applyAttune(c, choice);
    const snapshot = structuredClone(c);
    expect(derive(c).scores.str.value).toBe(25);
    expect(c).toEqual(snapshot);
    setEquipped(c, hands.uid, false);
    expect(hammer.attuned).toBe(false);
    expect(derive(c).scores.str.value).toBe(21);
  });
});
