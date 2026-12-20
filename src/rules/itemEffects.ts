// Machine-readable effects of SRD magic items that change numbers on the sheet.
// Each entry keeps the SRD 5.1 excerpt and shows the rule in Russian.

import type { Ability } from "./types";

import type { ItemEffect } from "@garizs/dnd-core/catalog";
export type { ItemMod, ItemEffect } from "@garizs/dnd-core/catalog";

const ioun = (ability: Ability, nameEn: string, nameRu: string): ItemEffect => ({
  mods: [{ k: "abilityAdd", ability, v: 2, max: 20 }],
  cite: `Your ${nameEn} score increases by 2, to a maximum of 20, while this stone orbits your head.`,
  ruleText: `Ваше значение ${nameRu} увеличивается на 2, максимум до 20, пока этот камень вращается вокруг вашей головы.`,
});

const weaponBonus = (v: number): ItemEffect => ({
  mods: [{ k: "weapon", v }],
  cite: `You gain a +${v} bonus to attack and damage rolls made with this magic weapon.`,
  ruleText: `Бонус +${v} к броскам атаки и урона этим магическим оружием.`,
});
const armorBonus: ItemEffect = {
  mods: [{ k: "armor", v: 1 }],
  cite: "While wearing this armor, you gain a +1 bonus to AC.",
  ruleText: "Пока доспех надет, вы получаете бонус +1 к КД.",
};

export const ITEM_EFFECTS: Record<string, ItemEffect> = {
  "berserker-axe": weaponBonus(1),
  "dagger-of-venom": weaponBonus(1),
  "dragon-slayer": weaponBonus(1),
  "giant-slayer": weaponBonus(1),
  "mace-of-smiting": weaponBonus(1),
  "nine-lives-stealer": weaponBonus(2),
  "scimitar-of-speed": weaponBonus(2),
  "dwarven-thrower": weaponBonus(3),
  "vorpal-sword": weaponBonus(3),
  "elven-chain": armorBonus,
  "demon-armor": armorBonus,
  "glamoured-studded-leather-armor": armorBonus,
  ...Object.fromEntries(["black", "blue", "brass", "bronze", "copper", "gold", "green", "red", "silver", "white"]
    .map(color => [`dragon-scale-mail-${color}`, armorBonus])),
  "armor-1": { base: "armor", mods: [{ k: "armor", v: 1 }], cite: "You have a +1 bonus to AC while wearing this armor.", ruleText: "Пока вы носите этот доспех, вы получаете бонус +1 к КД." },
  "armor-2": { base: "armor", mods: [{ k: "armor", v: 2 }], cite: "You have a +2 bonus to AC while wearing this armor.", ruleText: "Пока вы носите этот доспех, вы получаете бонус +2 к КД." },
  "armor-3": { base: "armor", mods: [{ k: "armor", v: 3 }], cite: "You have a +3 bonus to AC while wearing this armor.", ruleText: "Пока вы носите этот доспех, вы получаете бонус +3 к КД." },
  "dwarven-plate": { mods: [{ k: "armor", v: 2 }], cite: "While wearing this armor, you gain a +2 bonus to AC.", ruleText: "Пока вы носите этот доспех, вы получаете бонус +2 к КД." },
  "weapon-1": { base: "weapon", mods: [{ k: "weapon", v: 1 }], cite: "You have a +1 bonus to attack and damage rolls made with this magic weapon.", ruleText: "Вы получаете бонус +1 к броскам атаки и урона этим магическим оружием." },
  "weapon-2": { base: "weapon", mods: [{ k: "weapon", v: 2 }], cite: "You have a +2 bonus to attack and damage rolls made with this magic weapon.", ruleText: "Вы получаете бонус +2 к броскам атаки и урона этим магическим оружием." },
  "weapon-3": { base: "weapon", mods: [{ k: "weapon", v: 3 }], cite: "You have a +3 bonus to attack and damage rolls made with this magic weapon.", ruleText: "Вы получаете бонус +3 к броскам атаки и урона этим магическим оружием." },
  "ammunition-1": { base: "ammunition", mods: [{ k: "weapon", v: 1 }], cite: "You have a +1 bonus to attack and damage rolls made with this piece of magic ammunition.", ruleText: "Вы получаете бонус +1 к броскам атаки и урона, сделанным этим магическим боеприпасом." },
  "ammunition-2": { base: "ammunition", mods: [{ k: "weapon", v: 2 }], cite: "You have a +2 bonus to attack and damage rolls made with this piece of magic ammunition.", ruleText: "Вы получаете бонус +2 к броскам атаки и урона, сделанным этим магическим боеприпасом." },
  "ammunition-3": { base: "ammunition", mods: [{ k: "weapon", v: 3 }], cite: "You have a +3 bonus to attack and damage rolls made with this piece of magic ammunition.", ruleText: "Вы получаете бонус +3 к броскам атаки и урона, сделанным этим магическим боеприпасом." },
  "luck-blade": {
    base: "weapon",
    mods: [{ k: "weapon", v: 1 }, { k: "save", v: 1 }],
    cite: "You gain a +1 bonus to attack and damage rolls made with this magic weapon. While the sword is on your person, you also gain a +1 bonus to saving throws.",
    ruleText: "Вы получаете бонус +1 к броскам атаки и урона этим магическим оружием. Пока меч при вас, вы также получаете бонус +1 к спасброскам.",
  },
  defender: { base: "weapon", mods: [{ k: "weapon", v: 3 }], cite: "You gain a +3 bonus to attack and damage rolls made with this magic weapon.", ruleText: "Вы получаете бонус +3 к броскам атаки и урона этим магическим оружием." },
  "holy-avenger": {
    base: "weapon",
    mods: [{ k: "weapon", v: 3 }, { k: "weaponExtra", dice: "2d10", type: "radiant", when: "по исчадиям и нежити" }],
    cite: "You gain a +3 bonus to attack and damage rolls made with this magic weapon. When you hit a fiend or an undead with it, that creature takes an extra 2d10 radiant damage.",
    ruleText: "Вы получаете бонус +3 к броскам атаки и урона этим магическим оружием. Когда вы попадаете им по исчадию или нежити, это существо получает дополнительные 2к10 урона излучением.",
  },
  "flame-tongue": {
    base: "weapon",
    mods: [{ k: "weaponExtra", dice: "2d6", type: "fire", when: "пока клинок пылает" }],
    cite: "While the sword is ablaze, it deals an extra 2d6 fire damage to any target it hits.",
    ruleText: "Пока меч пылает, он наносит любой цели, по которой попадает, дополнительные 2к6 урона огнём.",
  },
  "sun-blade": {
    mods: [{ k: "weapon", v: 2 }],
    cite: "You gain a +2 bonus to attack and damage rolls made with this weapon, which deals radiant damage instead of slashing damage.",
    ruleText: "Вы получаете бонус +2 к броскам атаки и урона этим оружием, которое наносит урон излучением вместо рубящего урона.",
  },
  "ring-of-protection": { mods: [{ k: "ac", v: 1 }, { k: "save", v: 1 }], cite: "You gain a +1 bonus to AC and saving throws while wearing this ring.", ruleText: "Пока вы носите это кольцо, вы получаете бонус +1 к КД и спасброскам." },
  "cloak-of-protection": { mods: [{ k: "ac", v: 1 }, { k: "save", v: 1 }], cite: "You gain a +1 bonus to AC and saving throws while you wear this cloak.", ruleText: "Пока вы носите этот плащ, вы получаете бонус +1 к КД и спасброскам." },
  "bracers-of-defense": {
    mods: [{ k: "ac", v: 2, when: "noArmorNoShield" }],
    cite: "While wearing these bracers, you gain a +2 bonus to AC if you are wearing no armor and using no shield.",
    ruleText: "Пока вы носите эти наручи, вы получаете бонус +2 к КД, если вы не носите доспех и не используете щит.",
  },
  "stone-of-good-luck-luckstone": {
    mods: [{ k: "check", v: 1 }, { k: "save", v: 1 }],
    cite: "While this polished agate is on your person, you gain a +1 bonus to ability checks and saving throws.",
    ruleText: "Пока этот полированный агат при вас, вы получаете бонус +1 к проверкам характеристик и спасброскам.",
  },
  "amulet-of-health": { mods: [{ k: "abilitySet", ability: "con", v: 19 }], cite: "Your Constitution score is 19 while you wear this amulet.", ruleText: "Пока вы носите этот амулет, ваше значение Телосложения равно 19. Амулет не действует на вас, если ваше Телосложение уже 19 или выше." },
  "gauntlets-of-ogre-power": { mods: [{ k: "abilitySet", ability: "str", v: 19 }], cite: "Your Strength score is 19 while you wear these gauntlets.", ruleText: "Пока вы носите эти рукавицы, ваше значение Силы равно 19. Они не действуют на вас, если ваша Сила уже 19 или выше." },
  "headband-of-intellect": { mods: [{ k: "abilitySet", ability: "int", v: 19 }], cite: "Your Intelligence score is 19 while you wear this headband.", ruleText: "Пока вы носите эту повязку, ваше значение Интеллекта равно 19. Она не действует на вас, если ваш Интеллект уже 19 или выше." },
  "belt-of-giant-strength-hill": { mods: [{ k: "abilitySet", ability: "str", v: 21 }], cite: "Hill Giant | 21", ruleText: "Пока вы носите этот пояс, ваше значение Силы становится равным 21. Если ваша Сила уже равна или превышает значение пояса, предмет на вас не действует." },
  "belt-of-giant-strength-stone": { mods: [{ k: "abilitySet", ability: "str", v: 23 }], cite: "Stone Giant / Frost Giant | 23", ruleText: "Пока вы носите этот пояс, ваше значение Силы становится равным 23. Если ваша Сила уже равна или превышает значение пояса, предмет на вас не действует." },
  "belt-of-giant-strength-frost": { mods: [{ k: "abilitySet", ability: "str", v: 23 }], cite: "Stone Giant / Frost Giant | 23", ruleText: "Пока вы носите этот пояс, ваше значение Силы становится равным 23. Если ваша Сила уже равна или превышает значение пояса, предмет на вас не действует." },
  "belt-of-giant-strength-fire": { mods: [{ k: "abilitySet", ability: "str", v: 25 }], cite: "Fire Giant | 25", ruleText: "Пока вы носите этот пояс, ваше значение Силы становится равным 25. Если ваша Сила уже равна или превышает значение пояса, предмет на вас не действует." },
  "belt-of-giant-strength-cloud": { mods: [{ k: "abilitySet", ability: "str", v: 27 }], cite: "Cloud Giant | 27", ruleText: "Пока вы носите этот пояс, ваше значение Силы становится равным 27. Если ваша Сила уже равна или превышает значение пояса, предмет на вас не действует." },
  "belt-of-giant-strength-storm": { mods: [{ k: "abilitySet", ability: "str", v: 29 }], cite: "Storm Giant | 29", ruleText: "Пока вы носите этот пояс, ваше значение Силы становится равным 29. Если ваша Сила уже равна или превышает значение пояса, предмет на вас не действует." },
  "ioun-stone-of-agility": ioun("dex", "Dexterity", "Ловкости"),
  "ioun-stone-of-fortitude": ioun("con", "Constitution", "Телосложения"),
  "ioun-stone-of-insight": ioun("wis", "Wisdom", "Мудрости"),
  "ioun-stone-of-intellect": ioun("int", "Intelligence", "Интеллекта"),
  "ioun-stone-of-leadership": ioun("cha", "Charisma", "Харизмы"),
  "ioun-stone-of-strength": ioun("str", "Strength", "Силы"),
  "ioun-stone-of-mastery": { mods: [{ k: "prof", v: 1 }], cite: "Your proficiency bonus increases by 1 while this pale green prism orbits your head.", ruleText: "Ваш бонус мастерства увеличивается на 1, пока эта бледно-зелёная призма вращается вокруг вашей головы." },
  "ioun-stone-of-protection": { mods: [{ k: "ac", v: 1 }], cite: "You gain a +1 bonus to AC while this dusty rose prism orbits your head.", ruleText: "Пока эта пыльно-розовая призма вращается вокруг вашей головы, вы получаете бонус +1 к КД." },
  "staff-of-power": {
    mods: [{ k: "weapon", v: 2 }, { k: "ac", v: 2 }, { k: "save", v: 2 }, { k: "spellAttack", v: 2 }],
    cite: "This staff can be wielded as a magic quarterstaff that grants a +2 bonus to attack and damage rolls made with it. While holding it, you gain a +2 bonus to Armor Class, saving throws, and spell attack rolls.",
    ruleText: "Этот посох можно использовать как магический боевой посох, дающий бонус +2 к броскам атаки и урона. Пока вы держите его, вы получаете бонус +2 к КД, спасброскам и броскам атаки заклинаниями.",
  },
  "robe-of-the-archmagi": {
    mods: [{ k: "acBase", base: 15, label: "Мантия архимага" }, { k: "spellDc", v: 2 }, { k: "spellAttack", v: 2 }],
    cite: "If you aren't wearing armor, your base Armor Class is 15 + your Dexterity modifier. Your spell save DC and spell attack bonus each increase by 2.",
    ruleText: "Если вы не носите доспех, ваш базовый КД равен 15 + ваш модификатор Ловкости. Сл спасбросков от ваших заклинаний и ваш бонус к броскам атаки заклинаниями увеличиваются на 2.",
  },
  "wand-of-the-war-mage-1": { mods: [{ k: "spellAttack", v: 1 }], cite: "While holding this wand, you gain a +1 bonus to spell attack rolls.", ruleText: "Пока вы держите этот жезл, вы получаете бонус +1 к броскам атаки заклинаниями." },
  "wand-of-the-war-mage-2": { mods: [{ k: "spellAttack", v: 2 }], cite: "While holding this wand, you gain a bonus to spell attack rolls determined by the wand's rarity: rare (+2).", ruleText: "Пока вы держите этот жезл, вы получаете бонус к броскам атаки заклинаниями, зависящий от редкости жезла: +2 для редкого." },
  "wand-of-the-war-mage-3": { mods: [{ k: "spellAttack", v: 3 }], cite: "While holding this wand, you gain a bonus to spell attack rolls determined by the wand's rarity: very rare (+3).", ruleText: "Пока вы держите этот жезл, вы получаете бонус к броскам атаки заклинаниями, зависящий от редкости жезла: +3 для очень редкого." },
};

/** Magic items whose base is quarterstaff (staff of power works as a weapon) */
export const ITEM_BASE_WEAPON: Record<string, string> = {
  "dagger-of-venom": "dagger",
  "javelin-of-lightning": "javelin",
  "mace-of-disruption": "mace",
  "mace-of-smiting": "mace",
  "mace-of-terror": "mace",
  "scimitar-of-speed": "scimitar",
  "trident-of-fish-command": "trident",
  "hammer-of-thunderbolts": "maul",
  "dwarven-thrower": "warhammer",
  "oathbow": "longbow",
  "staff-of-power": "quarterstaff",
  "sun-blade": "longsword",
};
