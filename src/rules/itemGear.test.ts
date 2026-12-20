import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { formatDice } from "./dice";
import { normalizeCharacter } from "../state/saves";
import { applyAttune, attuneLimit, linkedItems } from "./attune";
import { performGearAction } from "./itemActions";
import { newTurn } from "./turn";
import { ammoFor, gearItem, recoverArrows, selectAmmo, spendAmmo, spendWand, wandLeft, wandId, rechargeWand,
  setEquipped, setGrip, setOffHand, toggleFire, unitWeight, unpackOne } from "./itemGear";

function hero(classId = "monk", level = 5) {
  const c = blankCharacter();
  c.classes = [{ classId, level, subclassId: null, hpRolls: [] }];
  c.base.dex = c.base.wis = 15;
  return c;
}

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
  it("gear-11 caps healing, pays an action once, preserves the other hero's health on a gift", () => {
    const c = hero(), potion = gearItem(null, "potion-of-healing-common", 2);
    c.inventory.push(potion);
    c.hp.current = 17;
    c.hp.maxOverride = 20;
    const drink = { kind: "potion", target: "self" } as const;
    expect(performGearAction(c, potion.uid, drink, 7).result).toContain("Восстановлено 3 из 7");
    expect(performGearAction(c, potion.uid, drink, 7).error).toBeTruthy();
    expect(potion.qty).toBe(1);
    expect(c.hp.current).toBe(20);
    newTurn(c);
    c.hp.current = 16;
    expect(performGearAction(c, potion.uid, { ...drink, target: "other" }, 5).result).toContain("союзника");
    expect(c.hp.current).toBe(16);
    expect(c.inventory).toHaveLength(0);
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

  it("gear-07 fire lasts while wielded, a manual effect never contributes to damage", () => {
    const c = hero(), sword = gearItem("longsword", "flame-tongue");
    c.inventory = [sword];
    sword.attuned = sword.equipped = true;
    sword.stats = { effectDice: "2d8" };
    expect(derive(c).attacks[0].extraDamage).toBeUndefined();
    toggleFire(c, sword);
    const active = derive(c).attacks[0];
    expect(active.extraDamage).toEqual([{ type: "fire", dice: "2d6" }]);
    expect(formatDice(active.itemEffectDice!)).toBe("2к8");
    setEquipped(c, sword.uid, false);
    setEquipped(c, sword.uid, true);
    expect(derive(c).attacks[0].extraDamage).toBeUndefined();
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

  it("gear-12 stores charges by uid, fails closed without last d20, restores only at dawn", () => {
    const c = hero(), wand = gearItem(null, wandId), other = gearItem(null, wandId);
    c.inventory = [wand, other];
    wand.equipped = true;
    expect(spendWand(c, wand.uid, 5)).toBeUndefined();
    expect(wandLeft(normalizeCharacter(c), wand.uid)).toBe(2);
    expect(spendWand(c, wand.uid, 2)).toContain("к20");
    expect(spendWand(c, wand.uid, 2, 19)).toBeUndefined();
    expect(wandLeft(c, wand.uid)).toBe(0);
    expect(wandLeft(c, other.uid)).toBe(7);
    rechargeWand(c, wand.uid, 4);
    expect(wandLeft(c, wand.uid)).toBe(4);
    expect(spendWand(c, wand.uid, 4, 1)).toBeUndefined();
    expect(c.inventory).toEqual([other]);
    expect(c.slotsUsed.every(n => !n)).toBe(true);
  });

  it("gear-13, gear-19 counts ammunition per shot and ordinary arrow recovery per search", () => {
    const c = hero("ranger"), bow = gearItem("longbow"), arrow = gearItem("arrow", null, 20), magic = gearItem("arrow", "ammunition-2");
    c.inventory = [bow, arrow];
    bow.equipped = true;
    expect(derive(c).weight.total).toBe(3);
    for (let i = 0; i < 3; i++) expect(spendAmmo(c, bow.uid)).toBeUndefined();
    expect(arrow.qty).toBe(17);
    expect(derive(c).weight.total).toBeCloseTo(2.85);
    expect(recoverArrows(c)).toBe(1);
    expect(recoverArrows(c)).toBe(0);
    expect(arrow.qty).toBe(18);
    expect(derive(c).weight.total).toBeCloseTo(2.9);
    c.inventory.push(magic);
    const normal = derive(c).attacks[0];
    selectAmmo(c, bow.uid, magic.uid);
    expect(ammoFor(normalizeCharacter(c), bow.uid)?.selected?.uid).toBe(magic.uid);
    const enchanted = derive(c).attacks[0];
    expect(enchanted.toHit.value).toBe(normal.toHit.value + 2);
    expect(enchanted.damage.flat).toBe(normal.damage.flat + 2);
    spendAmmo(c, bow.uid);
    expect(derive(c).attacks[0].toHit).toEqual(normal.toHit);
    arrow.qty = 1;
    spendAmmo(c, bow.uid);
    expect(spendAmmo(c, bow.uid)).toContain("Пополните");
    expect(ammoFor(c, bow.uid)?.qty).toBe(0);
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
