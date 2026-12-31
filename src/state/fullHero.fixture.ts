import { fromHero } from "@garizs/dnd-core/legacy";
import { catalog } from "../data/catalog";
import type { Character, InvItem } from "../rules/character";
import type { CompanionState } from "../rules/companion";
import type { VitalState } from "../rules/vitals";

type Whole = Required<Character> & {
  vitals: Required<VitalState>; companions: Record<string, Required<CompanionState>>; inventory: [Required<InvItem>, ...InvItem[]];
  story: Required<NonNullable<Character["story"]>>; appearance: Required<NonNullable<Character["appearance"]>>;
  customBackground: Required<NonNullable<Character["customBackground"]>>;
};

/** Every field of a hero has a value here. A new field does not compile without one. Fighter 1 and wizard 4, PHB 2014. */
export function fullHero(): Whole {
  const last = { id: "roll-1", label: "Бросок атаки", dice: "1к20", total: 17, at: 1, parts: [{ label: "Бонус", value: 6 }] };
  const book = { ...catalog.spells["magic-missile"], id: "test-beam", name: "Сияющий луч", source: "phb" as const, src: null, tr: true };
  return {
    v: 1, id: "hero-1", createdAt: 1000, updatedAt: 2000, created: true, name: "Мира", portrait: "data:image/jpeg;base64,/9j/4AAQ",
    startingGear: { uids: ["sword"], gp: 3 },
    raceId: "half-elf", subraceId: null, base: { str: 13, dex: 14, con: 14, int: 15, wis: 10, cha: 8 }, raceBonusChoice: ["int", "con"],
    // The own one is a draft while a book background is chosen, and it is kept too.
    backgroundId: "acolyte",
    customBackground: { name: "Звонарь", description: "Жила при колокольне", feature: "Знает все крыши", skills: ["arcana"], tools: ["thieves-tools"],
      languages: ["elvish"], equipmentId: "acolyte" },
    classes: [{ classId: "fighter", subclassId: null, level: 1, hpRolls: [null] }, { classId: "wizard", subclassId: "evocation", level: 4, hpRolls: [4, null, 6, 2] }],
    hpMethod: "rolled", asi: { "wizard:4": { kind: "feat", featId: "grappler" } },
    skills: ["arcana", "history"], expertise: ["arcana"], extraProfs: ["thieves-tools"], languages: ["common", "elvish", "dwarvish"],
    choices: { "fighter-fighting-style": ["fighter-fighting-style-defense"] },
    spells: [{ id: "magic-missile", classId: "wizard", prepared: true }, { id: "test-beam", classId: "wizard", prepared: false }, { id: "haste", classId: "wizard", prepared: true }],
    spellSets: [{ id: "boss", classId: "wizard", name: "Против босса", goal: "Долгий бой", spells: ["magic-missile"] }],
    inventory: [
      { uid: "sword", baseId: "longsword", magicId: "flame-tongue", custom: null, qty: 1, equipped: true, attuned: true, twoHanded: true, offHand: false,
        notes: "Меч отца", stats: { dice: "1d10", magical: true, attackBonus: 1, name: "Вдова", weight: 2.5, effect: "Тлеет в темноте", effectDice: "2d6" } },
      { uid: "rune", baseId: null, magicId: null, custom: { name: "Руна", desc: "Тёплая на ощупь", weight: 0.5 }, qty: 2, equipped: false, attuned: false },
    ],
    money: { cp: 1, sp: 2, ep: 3, gp: 40, pp: 5 }, xp: 7000,
    hp: { current: 21, temp: 4, maxOverride: 35 }, hitDiceUsed: { 6: 2, 10: 1 }, deathSaves: { ok: 1, fail: 2, stable: false },
    slotsUsed: [2, 1, 0, 0, 0, 0, 0, 0, 0], pactUsed: 0, used: { "second-wind": 1, "gear:fire:sword": 1, "old-pool": 2 },
    conditions: ["poisoned"], exhaustion: 1, concentration: "haste", concentrationSlot: 3, inspiration: true, toggles: { "gear:light": true },
    vitals: {
      elapsed: 7200, lastLongRest: 3600, cast: 2, relentlessDC: 15, deathRolled: false, tempSeconds: 60, stableSeconds: 10, rageSeconds: 6,
      manual: ["poisoned"], sources: { poisoned: "Паук" },
      effects: [{ id: "haste", target: "self", slot: 3, remaining: 60, concentration: true, cast: 2 }],
      active: [{ ...fromHero({ id: "hero-1", conditions: [], exhaustion: 0, effects: [{ id: "bane", target: "self", slot: 1, remaining: 60 }] })[0], uid: "received:bane:1", on: "hero-1", from: "Ведьма", rule: "bane", power: 1, since: { round: 1200, turn: "hero-1", n: 1 } }],
      features: [{ id: "elixir-3", name: "Устойчивость", remaining: 60, detail: "Осталось мало" }],
      events: [{ at: 7200, label: "Ход", changes: ["Ускорение"] }],
      form: { id: "wolf", merged: ["sword"], diceUsed: 1, name: "Волк", current: 5, max: 11, ac: 13, remaining: 3600, con: 12 },
    },
    companions: { wolf: { name: "Серый", hp: 3, max: 8, ac: 12, temp: 1, reaction: "Укус", action: "Рывок", bonus: "Прыжок", order: "Догнать", ownerAttacks: 1,
      attacks: 1, hitDice: 2, attackBonus: 4, damage: "2к4 + 2", phase: "done", destroyedAt: 5, repairAt: 9 } },
    profiles: { paladin: { weapon: "sword", events: [{ at: 123, text: "Священное оружие" }] } },
    resourceEffects: { createdSlots: [1, 0, 0, 0, 0, 0, 0, 0, 0], granted: [{ target: "Союзник", die: 8, expires: 9000 }] },
    log: [{ at: 10, label: "Атака", text: "к20: 14", total: 19 }],
    resourceHistory: [{ at: 10, label: "Оборона", changes: [{ id: "second-wind", name: "Второе дыхание", from: 1, to: 0, art: "resource:second-wind" }] }],
    notes: "Дневник Миры", player: "Аня", alignment: "neutral-good",
    story: { personality: "Прямая", ideals: "Свобода", bonds: "Брат", flaws: "Гордыня", allies: "Гильдия", history: "Дорога на запад" },
    appearance: { age: "24", height: "170", weight: "60", eyes: "Серые", hair: "Рыжие", skin: "Светлая" },
    supplement: { version: 1, pages: "print", growth: 1, acts: {}, spells: { "test-beam": book }, classes: {}, subclasses: {}, features: {}, feats: {}, races: {}, subraces: {}, traits: {}, backgrounds: {} },
    pendingAttack: { uid: "sword", mode: "normal", payment: { from: "action", n: 1, of: 2, label: "Атака" }, last,
      damage: { name: "Вдова", expr: { dice: [{ d: 10, n: 1 }], flat: 1 }, extra: [], crit: false, parts: [], note: "" } },
    pendingSpell: { spellId: "magic-missile", classId: "wizard", access: "wizard", source: "spell", slot: 1, target: "other", targets: ["Враг"],
      stage: "damage", number: 2, outcomes: ["4"], last },
    ready: { trigger: "Враг рядом", response: "Удар", attackId: "sword" }, turn: { action: "Атака" }, fight: true, personal: { feet: 10 },
    transferId: "earlier-file", tableRest: { id: "rest-1", before: JSON.stringify({ hitDiceUsed: { 6: 0 }, ready: null }) },
  };
}
