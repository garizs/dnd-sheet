import { expect, it } from "vitest";
import { textsOf } from "../table/heroTexts";
import { fullHero } from "./fullHero.fixture";
import { type HeroFieldRule, heroFields, itemFields } from "./heroFields";

it("decides for every field of a hero where it goes", () => {
  const c = fullHero(), names = (x: object) => Object.keys(x).sort();
  expect(names(heroFields)).toEqual(names(c));
  expect(names(itemFields)).toEqual(names(c.inventory[0]));
});

it("knows what stays at its place, and has a key for every text", () => {
  const rows = Object.entries<HeroFieldRule>(heroFields), of = (test: (rule: HeroFieldRule) => boolean) => rows.filter(([, rule]) => test(rule)).map(([name]) => name).sort();
  expect(of(rule => rule.goes === "place")).toEqual(["fight", "pendingAttack", "pendingSpell", "personal", "ready", "tableRest", "transferId", "turn"]);
  // The texts lie apart at the table and are shown to the owner alone.
  const texts = of(rule => rule.at === "texts");
  expect(of(rule => rule.at === "texts" && rule.seen !== "owner")).toEqual([]);
  expect([...new Set(Object.keys(textsOf({ ...fullHero(), inventory: [] })).map(key => key.split(".")[0]))].sort()).toEqual(texts);
});
