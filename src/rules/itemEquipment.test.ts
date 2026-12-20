import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { normalizeCharacter } from "../state/saves";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { ITEM_EFFECTS } from "./itemEffects";
import { equipmentAction, type EquipmentContext } from "./itemEquipment";
import { gearItem, setEquipped } from "./itemGear";

const items = catalog.magicItemList.filter(item => !item.variants.length);
const forMagic = (id: string, props: EquipmentContext = {}) => {
  expect(catalog.magicItems[id], id).toBeDefined();
  return equipmentAction({ magic: catalog.magicItems[id], ...props });
};
const forBase = (id: string, props: EquipmentContext = {}) => {
  expect(catalog.equipment[id], id).toBeDefined();
  return equipmentAction({ base: catalog.equipment[id], ...props });
};

describe("one inventory action for a real equipment state", () => {
  it("checks every concrete scroll, rod, wand, staff, ring, potion, weapon, ammunition and suit of armor", () => {
    expect(items.filter(m => m.cat === "scroll")).toHaveLength(10);
    expect(items.filter(m => m.cat === "rod")).toHaveLength(6);
    const category: Record<string, string> = {
      scroll:"none", ammunition:"none", potion:"none", rod:"hold", staff:"hold", wand:"hold",
      weapon:"hold", armor:"wear", ring:"wear",
    };
    for (const magic of items) {
      const action = equipmentAction({magic});
      if (magic.cat !== "wondrous-items") expect(action.kind, magic.id).toBe(category[magic.cat]);
      expect(equipmentAction({magic:{...magic,name:"Кинжал",en:"Dagger"}})).toEqual(action);
      if (magic.cat !== "ammunition" && ITEM_EFFECTS[magic.id]) {
        expect(equipmentAction({magic,attuned:true}).command, magic.id).toBeTruthy();
      }
      if (magic.attune) expect(action.condition, magic.id).toBeTruthy();
      if (action.kind === "none") {
        expect(action.checkbox).toBeNull();
        expect(action.command).toBeNull();
        expect(equipmentAction({magic,equipped:true}).command).toBe("Убрать");
      }
    }
  });

  it("keeps attunement independent of wearing, holding, carrying or simply owning an item", () => {
    expect(forMagic("cloak-of-protection").condition).toBe("Нужно надеть и настроить.");
    expect(forMagic("cloak-of-protection",{attuned:true}).condition).toBe("Нужно надеть.");
    expect(forMagic("rod-of-absorption").condition).toBe("Нужно взять в руку и настроить.");
    expect(forMagic("rod-of-absorption",{equipped:true}).condition).toBe("Нужна настройка.");
    expect(forMagic("rod-of-absorption",{attuned:true}).condition).toBe("Нужно взять в руку.");
    expect(forMagic("immovable-rod")).toMatchObject({command:"Взять в руку",condition:null});
    expect(forMagic("candle-of-invocation")).toMatchObject({command:null,condition:"Нужна настройка."});
    expect(forMagic("candle-of-invocation",{attuned:true})).toMatchObject({command:null,condition:null});
    expect(forMagic("stone-of-good-luck-luckstone")).toMatchObject({command:"Носить при себе",checkbox:"При себе"});
    expect(forMagic("pearl-of-power",{equipped:true,attuned:true})).toMatchObject({command:"Убрать",condition:null});
  });

  it("distinguishes manual items and wearable or handheld wonders by ID, independently of labels", () => {
    for (const id of ["portable-hole","bag-of-holding","deck-of-illusions","dust-of-disappearance",
      "well-of-many-worlds","manual-of-bodily-health","feather-token-anchor","crystal-ball-of-telepathy",
      "horseshoes-of-speed","figurine-of-wondrous-power-silver-raven"]) expect(forMagic(id).kind).toBe("none");
    for (const id of ["boots-of-elvenkind","cloak-of-the-manta-ray","amulet-of-health","helm-of-telepathy",
      "robe-of-useful-items","necklace-of-prayer-beads","bracers-of-defense"]) expect(forMagic(id).kind).toBe("wear");
    for (const id of ["wind-fan","rope-of-entanglement","gem-of-brightness"]) expect(forMagic(id).kind).toBe("hold");
    expect(equipmentAction({magic:{...catalog.magicItems["amulet-of-health"],id:"unmapped"}}).kind).toBe("none");
  });

  it("offers orbit only after attunement, with manual payment and no automatic turn changes", () => {
    const stones = items.filter(m => m.id.startsWith("ioun-stone-"));
    expect(stones).toHaveLength(14);
    for (const magic of stones) {
      expect(equipmentAction({magic})).toMatchObject({command:null,checkbox:null,condition:"Сначала настройтесь на камень."});
      expect(equipmentAction({magic,attuned:true})).toMatchObject({command:"Выпустить на орбиту",manualAction:true});
      expect(equipmentAction({magic,attuned:true,equipped:true})).toMatchObject({command:"Убрать",manualAction:true});
      expect(equipmentAction({magic,equipped:true})).toMatchObject({command:"Убрать",condition:"Нужна настройка."});
    }
    const c = blankCharacter();
    const stone = gearItem(null,"ioun-stone-of-protection");
    stone.attuned = true;
    c.inventory = [stone];
    const ac = derive(c).ac.value;
    const turn = structuredClone(c.turn);
    setEquipped(c,stone.uid,true);
    expect(derive(c).ac.value).toBe(ac + 1);
    setEquipped(c,stone.uid,false);
    expect(derive(c).ac.value).toBe(ac);
    expect(stone.attuned).toBe(true);
    expect(c.turn).toEqual(turn);
  });

  it("honours bases, personal effects and infusions without inventing state for unmodified gear", () => {
    for (const id of ["candle","abacus","rope-hempen-50-feet","arrow"]) expect(forBase(id).command).toBeNull();
    for (const id of ["staff","wand","rod","quarterstaff","dagger"]) expect(forBase(id).command).toBe("Взять в руку");
    for (const id of ["shield","scale-mail","amulet"]) expect(forBase(id).command).toBe("Надеть");
    expect(equipmentAction({stats:{effect:"   ",abilityBonuses:{str:0}}}).kind).toBe("none");
    for (const stats of [{acBonus:1},{abilityBonuses:{str:2}},{effect:"Защита"},{effectDice:"2d6"}]) {
      expect(equipmentAction({stats})).toMatchObject({kind:"wear",command:"Надеть"});
    }
    expect(forBase("wand",{infused:true}).command).toBe("Взять в руку");
    expect(forBase("rope-hempen-50-feet",{infused:true}).command).toBeTruthy();
    expect(forMagic("potion-of-healing-common",{stats:{acBonus:1}}).command).toBeNull();
    expect(forMagic("spell-scroll-2nd",{stats:{effect:"Заклинание"}}).command).toBeNull();
    expect(forBase("arrow",{stats:{effectDice:"2d6"}}).command).toBeNull();
  });

  it("does not migrate away legacy inventory records, and separates pickup from putting away", () => {
    const item = {...gearItem(null,"spell-scroll-1st",3),equipped:true,notes:"Хранить в футляре"};
    const c = normalizeCharacter({...blankCharacter(),inventory:[item]});
    const stored = c.inventory[0];
    expect(stored).toMatchObject(item);
    expect(forMagic("spell-scroll-1st",{ground:true,equipped:true})).toMatchObject({command:"Подобрать",pickupOnly:true,checkbox:null});
    expect(forMagic("spell-scroll-1st",{equipped:true})).toMatchObject({kind:"stow",command:"Убрать"});
    setEquipped(c,stored.uid,false);
    expect(c.inventory).toHaveLength(1);
    expect(stored).toMatchObject({...item,equipped:false});
    expect(forMagic("spell-scroll-1st",{equipped:stored.equipped}).command).toBeNull();
    expect(forBase("shield",{ground:true}).command).toBe("Подобрать и надеть");
    expect(forBase("quarterstaff",{ground:true}).command).toBe("Подобрать и взять в руку");
    expect(forMagic("portable-hole",{ground:true})).toMatchObject({command:"Подобрать",pickupOnly:true});
  });
});
