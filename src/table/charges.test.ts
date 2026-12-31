import { expect, it } from "vitest";
import { blankCharacter } from "../rules/character";
import { gearItem } from "../rules/itemGear";
import { artisan, giveGear, infused, sharpener } from "../rules/profiles/artificer";
import { infusionRadiantWeapon, infusionRepulsionShield } from "@garizs/dnd-core/skills/heroes/artificer";
import { view } from "../test/play";
const radiantWeapon = infusionRadiantWeapon.id, pushShield = infusionRepulsionShield.id;
import { readHeroFile, writeHeroFile } from "./heroFile";
import { withLive } from "./heroLive";
import { carried } from "./portable";
import { heroProfile } from "./profile";

function smith() {
  const c = blankCharacter();
  c.hp.current = 10;
  c.name = "Руна";
  c.raceId = "human";
  c.classes = [{ classId: "artificer", level: 8, subclassId: "battle-smith", hpRolls: [] }];
  c.choices["artificer-infuse-item"] = [sharpener, radiantWeapon];
  c.inventory = ["longsword", "scale-mail"].map(uid => ({ ...gearItem(uid), uid, equipped: true }));
  artisan(c).infusions = [{ id: sharpener, uid: "scale-mail", charges: 2 }, { id: radiantWeapon, uid: "longsword", charges: 3, linked: true }];
  return c;
}
it("TCE RU с. 21 и 23. Обратно домой приходят оставшиеся заряды на тех же вещах", () => {
  const c = smith(), profile = heroProfile(c, undefined, true);
  const resources = profile.resources.map(({ id, used, copy }) => ({ id, copy, used: copy ? used + 1 : used }));
  expect(resources.find(r => r.id === radiantWeapon)).toMatchObject({ copy: "longsword", used: 2 });
  expect(resources.find(r => r.id === sharpener)).toMatchObject({ copy: "scale-mail", used: 3 });
  const now: Parameters<typeof withLive>[1] = {
    characterId: c.id, name: c.name, inventory: profile.inventory!, money: profile.money!, xp: 0,
    hp: profile.hp, slotsUsed: profile.slots.used, pactUsed: 0, resources,
    concentration: null, inspiration: false, conditions: [], exhaustion: 0,
  };
  const old = withLive(c, { ...now, resources: resources.filter(r => !r.copy) });
  expect(infused(old).map(row => row.charges)).toEqual([2, 3]);
  expect(() => withLive(c, { ...now, resources: resources.map(r => r.copy ? { ...r, copy: "other" } : r) })).toThrow();
  expect(() => withLive(c, { ...now, resources: resources.map(({ id, used }) => ({ id, used })) })).toThrow();
  const required = resources.find(r => !r.copy);
  expect(required).toBeDefined();
  expect(() => withLive(c, { ...now, resources: resources.filter(r => r !== required) })).toThrow();
  const back = withLive(c, now);
  expect(infused(c).map(row => row.charges)).toEqual([2, 3]);
  const home = readHeroFile(writeHeroFile(back)).hero;
  expect(infused(home).map(row => row.charges)).toEqual([1, 2]);
  const returned = carried(home).character;
  for (const id of [radiantWeapon, sharpener]) {
    expect(back.used[id]).toBeUndefined();
    expect(returned.used[id]).toBeUndefined();
  }
});
it("Переданная вещь, снятый доспех и оружие без настройки реакции не дают", () => {
  const c = smith(), active = () => view(c).world.state.actors.self.items.flatMap(i => i.enchantments ?? []).map(k => k.slice("effect:".length));
  expect(active().sort()).toEqual([sharpener, radiantWeapon]);
  c.inventory[1].equipped = false;
  infused(c)[1].linked = false;
  expect(active()).toEqual([]);
  giveGear(c, c.inventory[1], "Друг");
  expect(heroProfile(c).resources.find(r => r.id === sharpener)).toBeUndefined();
  expect(infused(c)[0].charges).toBe(2);
});
it("TCE RU с. 22. Заряд Отталкивающего щита возвращается домой на том же щите", () => {
  const c = smith();
  c.choices["artificer-infuse-item"] = [pushShield];
  c.inventory = [{ ...gearItem("shield"), uid: "ward", equipped: true }];
  artisan(c).infusions = [{ id: pushShield, uid: "ward", charges: 2, linked: true }];
  const profile = heroProfile(c, undefined, true);
  expect(profile.resources.find(r => r.id === pushShield)).toMatchObject({ used: 2, copy: "ward" });
  const back = withLive(c, {
    characterId: c.id, name: c.name, inventory: profile.inventory!, money: profile.money!, xp: 0,
    hp: profile.hp, slotsUsed: profile.slots.used, pactUsed: 0,
    resources: profile.resources.map(({ id, used, copy }) => ({ id, copy, used: id === pushShield ? 3 : used })),
    concentration: null, inspiration: false, conditions: [], exhaustion: 0,
  });
  const home = readHeroFile(writeHeroFile(back)).hero;
  expect(infused(home)).toMatchObject([{ uid: "ward", charges: 1 }]);
  expect(home.used[pushShield]).toBeUndefined();
  expect(heroProfile(home).resources.find(r => r.id === pushShield)).toMatchObject({ used: 3, copy: "ward" });
});
