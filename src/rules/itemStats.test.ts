import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { normalizeCharacter } from "../state/saves";
import { blankCharacter, type InvItem } from "./character";
import { derive, inventoryName } from "./derive";
import { formatDice } from "./dice";
import { itemStats, validItemDice } from "./itemStats";

function weapon(uid: string): InvItem {
  return { uid, baseId: "longsword", magicId: null, custom: null, equipped: true, attuned: false, qty: 1 };
}
function fighter() {
  const c = blankCharacter();
  c.classes = [{ classId: "fighter", level: 1, subclassId: null, hpRolls: [] }];
  c.raceId = "human";
  c.base.str = 15;
  c.base.cha = 11;
  c.inventory = [weapon("first"), weapon("second")];
  return c;
}

describe("personal item overrides", () => {
  it("applies +1 to hit and damage once, including on an already enchanted base", () => {
    const c = fighter();
    const first = c.inventory[0];
    first.stats = { name: "Рассвет", magical: true, attackBonus: 1, damageBonus: 1 };
    for (const id of [null, "weapon-1"]) {
      first.magicId = id;
      const [a, b] = derive(c).attacks;
      expect(a).toMatchObject({ name: "Рассвет", magical: true, toHit: { value: 6 } });
      expect(formatDice(a.damage)).toBe("1к8 + 4");
      expect(b).toMatchObject({ name: catalog.equipment.longsword.name, magical: false, toHit: { value: 5 } });
      expect(formatDice(b.damage)).toBe("1к8 + 3");
    }
    first.magicId = null;
    first.stats = { magical: true };
    expect(derive(c).attacks[0]).toMatchObject({ magical: true, toHit: { value: 5 }, damage: { flat: 3 } });
  });

  it("persists new properties, normalizes mixed notation and leaves conditional dice out of regular damage", () => {
    const c = fighter();
    c.inventory[0].stats = { name: "Руна", damageType: "radiant", ability: "cha", dice: "2К6 + 1D4−2",
      twoHanded: "3к6", damageBonus: 2, attackBonus: -1, effect: "Против нежити", effectDice: "2к8" };
    const saved = normalizeCharacter(JSON.parse(JSON.stringify(c)));
    const item = saved.inventory[0];
    expect(inventoryName(item)).toBe("Руна");
    expect(item.stats).toMatchObject({ dice: "2d6+1d4-2", effectDice: "2d8" });
    const a = derive(saved).attacks[0];
    expect(a).toMatchObject({ damageType: "radiant", ability: "cha", toHit: { value: 2 }, magical: false, itemEffect: "Против нежити" });
    expect(formatDice(a.damage)).toBe("2к6 + 1к4 + 1");
    item.twoHanded = true;
    expect(formatDice(derive(saved).attacks[0].damage)).toBe("3к6 + 3");
    expect(catalog.equipment.longsword.weapon?.dice).toBe("1d8");
  });

  it("counts weight per copy but AC only while worn, with required attunement", () => {
    const c = fighter();
    c.inventory = [
      { ...weapon("armor"), baseId: "chain-mail", stats: { ac: 17, acBonus: 1, weight: 20 } },
      { ...weapon("shield"), baseId: "shield", stats: { ac: 3, weight: 3 } },
      { ...weapon("charm"), baseId: null, custom: { name: "Амулет", weight: 1 }, qty: 2, stats: { acBonus: 1 } },
    ];
    expect(derive(c)).toMatchObject({ ac: { value: 22 }, weight: { total: 25 } });
    c.inventory[2].equipped = false;
    expect(derive(c).ac.value).toBe(21);
    c.inventory[2] = { ...weapon("ring"), baseId: null, magicId: "ring-of-protection", stats: { acBonus: 2 } };
    expect(derive(c).ac.value).toBe(21);
    c.inventory[2].attuned = true;
    expect(derive(c).ac.value).toBe(24);
  });

  it("uses worn ability bonuses once per stack without changing the hero's base scores", () => {
    const c = fighter();
    const charm = { ...weapon("charm"), baseId: null, custom: { name: "Печать" }, qty: 3,
      stats: itemStats.parse({ abilityBonuses: { str: 2, cha: 29 } }) };
    c.inventory.push(charm);
    expect(derive(c).scores.cha.value).toBe(30);
    expect(derive(c).scores.str.value).toBe(18);
    expect(derive(c).attacks[0].toHit.value).toBe(6);
    charm.equipped = false;
    expect(derive(c).scores.str.value).toBe(16);
    expect(c.base.str).toBe(15);
  });

  it("rejects malformed or oversized formulas before importing or rolling", () => {
    for (const dice of ["", "0к6", "2d1", "21d8", "20к6 + 1к4", "2d101", "1d6+oops", "1d6+-1"]) {
      expect(validItemDice(dice)).toBe(false);
      expect(() => normalizeCharacter({ ...fighter(), inventory: [{ ...weapon("bad"), stats: { dice } }] })).toThrow();
    }
    expect(itemStats.safeParse({ effectDice: "1d6", attackBonus: 100 }).success).toBe(false);
    expect(itemStats.safeParse({ effectDice: "к100", damageBonus: -1, dice: "5" }).success).toBe(true);
  });
});
