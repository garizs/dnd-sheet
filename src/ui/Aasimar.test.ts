import { afterEach, describe, expect, it } from "vitest";
import { ACTS } from "../data/acts";
import { catalog } from "../data/catalog";
import { AASIMAR, REVELATION, WINGS } from "../rules/aasimar";
import { actCards } from "../rules/acts";
import { blankCharacter, type Character } from "../rules/character";
import { finishRestEffects } from "../rules/combat";
import { derive } from "../rules/derive";
import { newTurn } from "../rules/turn";
import { normalizeCharacter } from "../state/saves";
import { useStore } from "../state/store";
import { heroProfile } from "../table/profile";
import { applyCard, blocked } from "./Acts";
import { raceSummary } from "./tabs/FeaturesTab";

const initial = useStore.getState();
afterEach(() => useStore.setState(initial));

function monk(level: number, form = WINGS) {
  const c = blankCharacter();
  c.hp.current = 8;
  c.name = "Заря";
  c.alignment = "chaotic-neutral";
  c.raceId = AASIMAR;
  c.classes = [{ classId: "monk", level, subclassId: "open-hand", hpRolls: [] }];
  c.raceBonusChoice = ["cha", "dex"];
  c.choices = { [AASIMAR]: ["small"], [REVELATION]: [form] };
  return c;
}
const cards = (c: Character) => actCards(c, derive(c), ACTS);
const card = (c: Character, trait: string, i = 0) => cards(c).find(k => k.id === `trait:${trait}#${i}`)!;

describe.skipIf(!catalog.races[AASIMAR])("MPMM p. 7 — аасимар", () => {
  it("keeps flexible scores, size and any alignment independent of Volo's subraces", () => {
    const c = monk(2);
    expect(derive(c).scores.cha.value).toBe(12);
    expect(derive(c).scores.dex.value).toBe(11);
    expect(raceSummary(c)).toContain("размер: маленький");
    expect(heroProfile(c).size).toBe("small");
    expect(heroProfile(c).darkvision).toBe(60);
    expect(derive(c).resists).toEqual(expect.arrayContaining(["radiant", "necrotic"]));
    expect(derive(c).racialSpells).toContainEqual(expect.objectContaining({ spellId: "light", classId: "owner:light-bearer" }));
    expect(derive(c).casting.find(s => s.classId === "owner:light-bearer")?.ability).toBe("cha");
    expect(derive(c).traits.map(t => t.id)).not.toContain(REVELATION);
    expect(derive(c).resources.some(r => r.id === REVELATION)).toBe(false);
    expect(card(c, WINGS)).toBeUndefined();
    expect(card(c, "mpmm-healing-hands").dice?.text).toBe("2к4");
    c.raceBonusChoice = ["str", "wis", "con"];
    for (const a of c.raceBonusChoice) expect(derive(c).scores[a].value).toBe(11);
    c.raceBonusChoice = ["str", "str"];
    expect(derive(c).scores.str.value).toBe(10);
    c.classes.push({ classId: "fighter", level: 1, subclassId: null, hpRolls: [] });
    expect(card(c, WINGS).economy).toBe("bonus");
    c.choices[REVELATION].push("mpmm-necrotic-shroud");
    expect(card(c, WINGS)).toBeUndefined();
    expect(card(c, "mpmm-necrotic-shroud")).toBeUndefined();
    expect(derive(c).warnings.some(w => w.text.includes("Небесное откровение"))).toBe(true);
  });

  it("spends one bonus and one charge, follows walking speed for ten rounds, and can end early", () => {
    const c = monk(6);
    useStore.setState({ chars: { [c.id]: c }, currentId: c.id });
    const current = () => useStore.getState().chars[c.id];
    expect(derive(c).otherSpeeds.fly).toBeUndefined();
    expect(blocked(card(c, WINGS, 1), c, derive(c))).toBeTruthy();
    applyCard(c, derive(c), card(c, WINGS));
    const active = current();
    expect(active.turn?.bonus).toBe("Сияющая душа");
    expect(active.used[REVELATION]).toBe(1);
    expect(derive(active).otherSpeeds.fly).toBe(45);
    expect(heroProfile(active).travel?.speeds?.fly).toBeUndefined();
    expect(card(active, WINGS, 1).dice?.text).toBe("3");
    expect(blocked(card(active, WINGS, 1), active, derive(active))).toBeNull();
    const otherTurn = structuredClone(active);
    otherTurn.turn!.outsideTurn = true;
    expect(blocked(card(otherTurn, WINGS, 1), otherTurn, derive(otherTurn))).toBe("только в свой ход");
    applyCard(active, derive(active), card(active, WINGS, 1));
    expect(blocked(card(current(), WINGS, 1), current(), derive(current()))).toBe("уже было в этом ходу");
    const saved = normalizeCharacter(JSON.parse(JSON.stringify(active)));
    expect(saved.alignment).toBe("chaotic-neutral");
    saved.exhaustion = 2;
    expect(derive(saved).otherSpeeds.fly).toBe(22);
    for (let i = 0; i < 9; i++) newTurn(saved);
    expect(saved.turn?.revelation?.rounds).toBe(1);
    newTurn(saved);
    expect(derive(saved).otherSpeeds.fly).toBeUndefined();
    useStore.getState().update(c.id, newTurn);
    const next = current();
    expect(blocked(card(next, WINGS), next, derive(next))).toBeTruthy();
    applyCard(next, derive(next), card(next, WINGS, 2));
    expect(derive(current()).otherSpeeds.fly).toBeUndefined();
    expect(current().turn?.bonus).toBe("Завершить откровение");
    const rested = structuredClone(active);
    finishRestEffects(rested, undefined, 60);
    expect(derive(rested).otherSpeeds.fly).toBeUndefined();
    expect(rested.used[REVELATION]).toBe(1);
  });

  it("scales dice, damage and fear DC with proficiency and CHA", () => {
    const c = monk(9, "mpmm-necrotic-shroud");
    expect(card(c, "mpmm-healing-hands").dice?.text).toBe("4к4");
    expect(card(c, "mpmm-necrotic-shroud").save).toMatchObject({ ability: "cha", dc: 13 });
    expect(card(c, "mpmm-necrotic-shroud", 1).dice).toMatchObject({ type: "некротический", text: "4" });
    c.choices[REVELATION] = ["mpmm-radiant-consumption"];
    expect(card(c, "mpmm-radiant-consumption").stats[0].value).toBe("4");
    expect(card(c, WINGS)).toBeUndefined();
    expect(derive(c).resources.find(r => r.id === REVELATION)).toMatchObject({ max: 1, reset: "long" });
  });

  it("preserves old protector saves, healing and action economy", () => {
    const c = monk(6);
    c.raceId = "aasimar";
    c.subraceId = "protector-aasimar";
    expect(card(c, "radiant-soul").economy).toBe("action");
    expect(card(c, "healing-hands").dice?.text).toBe("6");
    expect(card(c, WINGS)).toBeUndefined();
    expect(heroProfile(c).size).toBe("medium");
    expect(derive(c).scores.dex.value).toBe(10);
  });
});
