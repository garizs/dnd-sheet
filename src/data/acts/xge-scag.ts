// Markup batch: see src/data/acts/core.ts for the style.
// Xanathar's Guide (XGE) and Sword Coast Adventurer's Guide (SCAG): subclasses and XGE invocations.
import type { ActMap } from "../../rules/acts";

const KI_DC = "8 + prof + mod.wis";
const CLERIC_DC = "8 + prof + mod.wis";
const PALADIN_DC = "8 + prof + mod.cha";
const CHA_DC = "8 + prof + mod.cha"; // bard, sorcerer, warlock
const RANGER_DC = "8 + prof + mod.wis";
const STORM_DC = "8 + prof + mod.con";
const SHOT_DC = "8 + prof + mod.int";
const SHOT_DICE = "{2 + 2 * (clevel >= 18)}к6";

export const XGE_SCAG: ActMap = {
  // ---------------- barbarian: Battlerager (SCAG) ----------------
  "battlerager-armor": {
    economy: "bonus",
    when: "вы в ярости и носите шипованный доспех",
    range: "5 фт",
    dice: { expr: "1к4 + {mod.str}", kind: "damage", type: "колющий", label: "Шипы доспеха" },
    stats: [{ label: "атака", value: "+{prof + mod.str}" }, { label: "урон", value: "1к4 + {mod.str}" }],
    summary: "Рукопашная атака шипами доспеха бонусным действием. Если вы схватили существо действием Атака, оно получает 3 колющего урона.",
  },
  "battlerager-reckless-abandon": {
    economy: "none",
    when: "в ярости вы используете Безрассудную атаку",
    dice: { expr: "{max(1, mod.con)}", kind: "temp", label: "Полное безрассудство" },
    stats: [{ label: "врем. хиты", value: "{max(1, mod.con)}" }],
    summary: "Вы получаете временные хиты; остаток пропадает, когда ярость заканчивается.",
  },
  "battlerager-charge": { economy: "bonus", when: "вы в ярости", summary: "Действие Рывок бонусным действием." },
  "battlerager-spiked-retribution": { economy: "passive", when: "в ярости и в шипованном доспехе", stats: [{ label: "урон", value: "3" }], summary: "Существо в 5 фт, попавшее по вам рукопашной атакой, получает 3 колющего урона." },

  // ---------------- barbarian: Totem Warrior (SCAG elk / tiger) ----------------
  "totem-warrior-totem-spirit-elk": { economy: "passive", stats: [{ label: "скорость", value: "+15 фт" }], summary: "Пока вы в ярости и не в тяжёлом доспехе, скорость ходьбы больше." },
  "totem-warrior-totem-spirit-tiger": { economy: "passive", stats: [{ label: "в длину", value: "+10 фт" }, { label: "в высоту", value: "+3 фт" }], summary: "Пока вы в ярости, вы прыгаете дальше и выше." },
  "totem-warrior-aspect-of-the-beast-elk": { economy: "passive", summary: "Ваша скорость путешествия пешком или верхом удваивается — и у до 10 спутников в 60 фт от вас, пока вы дееспособны." },
  "totem-warrior-aspect-of-the-beast-tiger": { economy: "passive", summary: "Владение одним навыком: Атлетика, Акробатика, Скрытность или Выживание." },
  "totem-warrior-totemic-attunement-elk": {
    economy: "bonus",
    when: "вы в ярости и перемещаетесь",
    save: { ability: "str", dc: "8 + mod.str + prof", effect: "провал: сбито с ног и 1к12 + СИЛ дробящего урона" },
    dice: { expr: "1к12 + {mod.str}", kind: "damage", type: "дробящий", label: "Гармония тотема: лось" },
    stats: [{ label: "Сл", value: "{8 + mod.str + prof}" }, { label: "урон", value: "1к12 + {mod.str}" }],
    summary: "Проходите сквозь пространство существа размера Большой или меньше. При проваленном спасброске Силы оно сбито с ног и получает урон.",
  },
  "totem-warrior-totemic-attunement-tiger": {
    economy: "bonus",
    when: "в ярости вы прошли 20 фт по прямой к существу размера Большой или меньше и атакуете его рукопашным оружием",
    summary: "Ещё одна рукопашная атака по этому существу.",
  },

  // ---------------- barbarian: Storm Herald ----------------
  "storm-herald-storm-aura": [
    {
      name: "Аура бури: пустыня",
      economy: "bonus",
      when: "при входе в ярость, затем бонусным действием каждый ход",
      area: "10 фт",
      dice: { expr: "{2 + (clevel >= 5) + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}", kind: "damage", type: "огонь", label: "Аура бури: пустыня" },
      stats: [{ label: "урон огнём", value: "{2 + (clevel >= 5) + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}" }],
      summary: "Все остальные существа в ауре получают урон огнём.",
    },
    {
      name: "Аура бури: море",
      economy: "bonus",
      when: "при входе в ярость, затем бонусным действием каждый ход",
      area: "10 фт",
      save: { ability: "dex", dc: STORM_DC, effect: "успех: половина урона" },
      dice: { expr: "{1 + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}к6", kind: "damage", type: "электричество", label: "Аура бури: море" },
      stats: [{ label: "Сл", value: `{${STORM_DC}}` }, { label: "урон", value: "{1 + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}к6" }],
      summary: "Одно видимое существо в ауре совершает спасбросок Ловкости: провал — урон электричеством, успех — половина.",
    },
    {
      name: "Аура бури: тундра",
      economy: "bonus",
      when: "при входе в ярость, затем бонусным действием каждый ход",
      area: "10 фт",
      dice: { expr: "{2 + (clevel >= 5) + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}", kind: "temp", label: "Аура бури: тундра" },
      stats: [{ label: "врем. хиты", value: "{2 + (clevel >= 5) + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}" }],
      summary: "Выбранные вами существа в ауре получают временные хиты.",
    },
  ],
  "storm-herald-storm-soul": { economy: "passive", summary: "Пустыня: сопротивление огню, действием поджигаете предмет. Море: сопротивление электричеству, дыхание под водой, плавание 30 фт. Тундра: сопротивление холоду, действием превращаете воду в ледяной куб." },
  "storm-herald-shielding-storm": { economy: "passive", summary: "Выбранные вами существа в Ауре бури получают то же сопротивление, что даёт вам Душа бури." },
  "storm-herald-raging-storm": [
    {
      name: "Неистовство бури: пустыня",
      economy: "reaction",
      when: "существо в вашей ауре попало по вам атакой",
      save: { ability: "dex", dc: STORM_DC, effect: "провал: урон огнём" },
      dice: { expr: "{floor(clevel / 2)}", kind: "damage", type: "огонь", label: "Неистовство бури" },
      stats: [{ label: "Сл", value: `{${STORM_DC}}` }, { label: "урон", value: "{floor(clevel / 2)}" }],
      summary: "Атакующий совершает спасбросок Ловкости или получает урон огнём, равный половине уровня варвара.",
    },
    {
      name: "Неистовство бури: море",
      economy: "reaction",
      when: "вы попали атакой по существу в ауре",
      save: { ability: "str", dc: STORM_DC, effect: "провал: сбито с ног" },
      stats: [{ label: "Сл", value: `{${STORM_DC}}` }],
      summary: "Цель совершает спасбросок Силы или сбита с ног.",
    },
    {
      name: "Неистовство бури: тундра",
      economy: "none",
      when: "срабатывает ваша Аура бури",
      save: { ability: "str", dc: STORM_DC, effect: "провал: скорость 0 до начала вашего хода" },
      stats: [{ label: "Сл", value: `{${STORM_DC}}` }],
      summary: "Одно видимое существо в ауре совершает спасбросок Силы, иначе его скорость 0 до начала вашего следующего хода.",
    },
  ],

  // ---------------- barbarian: Ancestral Guardian ----------------
  "ancestral-guardian-ancestral-protectors": { economy: "passive", when: "в ярости, первое попадание атакой на вашем ходу", duration: "до начала вашего хода", summary: "Цель атакует всех, кроме вас, с помехой, а тот, по кому она попадёт, получает сопротивление урону этой атаки." },
  "ancestral-guardian-spirit-shield": {
    economy: "reaction",
    when: "в ярости; видимое вами существо в 30 фт получает урон",
    dice: { expr: "{2 + (clevel >= 10) + (clevel >= 14)}к6", kind: "reduce", label: "Щит предков" },
    stats: [{ label: "снижение", value: "{2 + (clevel >= 10) + (clevel >= 14)}к6" }],
    summary: "Уменьшаете урон, который получает это существо.",
  },
  "ancestral-guardian-consult-the-spirits": { economy: "none", cost: { res: "ancestral-guardian-consult-the-spirits" }, summary: "Накладываете «Гадание» или «Ясновидение» без ячейки и материальных компонентов, через Мудрость." },
  "ancestral-guardian-vengeful-ancestors": { economy: "passive", summary: "Когда Щит предков уменьшает урон от атаки, атакующий получает столько же урона силовым полем." },

  // ---------------- barbarian: Zealot ----------------
  "zealot-divine-fury": {
    economy: "none",
    perTurn: 1,
    on: "hit-weapon",
    when: "в ярости, первое попадание оружием на вашем ходу",
    dice: { expr: "1к6 + {floor(clevel / 2)}", kind: "damage", type: "некротическая энергия или излучение", label: "Божественный гнев" },
    stats: [{ label: "урон", value: "1к6 + {floor(clevel / 2)}" }],
    summary: "Цель получает дополнительный урон выбранного при получении умения вида: некротическая энергия или излучение.",
  },
  "zealot-warrior-of-the-gods": { economy: "passive", summary: "Заклинаниям, единственная цель которых — вернуть вас к жизни, не нужны материальные компоненты." },
  "zealot-fanatical-focus": { economy: "none", when: "в ярости вы провалили спасбросок, раз за ярость", summary: "Перебрасываете спасбросок и берёте новый результат." },
  "zealot-zealous-presence": { economy: "bonus", cost: { res: "zealot-zealous-presence" }, range: "60 фт", duration: "до начала вашего хода", stats: [{ label: "целей", value: "до 10" }], summary: "До десяти существ, которые вас слышат, получают преимущество на броски атаки и спасброски." },
  "zealot-rage-beyond-death": { economy: "passive", summary: "Пока вы в ярости, 0 хитов не лишает вас сознания, и вы не умираете до конца ярости. Тогда вы умираете, только если хитов всё ещё 0." },

  // ---------------- bard: Swords ----------------
  "swords-bonus-proficiencies": { economy: "passive", summary: "Владение средними доспехами и скимитаром; рукопашное оружие, которым вы владеете, служит фокусировкой." },
  "swords-fighting-style": { economy: "passive", summary: "Боевой стиль: «Дуэлянт» (+2 к урону оружием в одной руке) или «Сражение двумя оружиями» (модификатор к урону второй атаки)." },
  "swords-blade-flourish": [
    { economy: "passive", when: "вы совершаете действие Атака", stats: [{ label: "скорость", value: "+10 фт" }], summary: "До конца хода ваша скорость больше." },
    {
      name: "Цветение клинков",
      economy: "none",
      cost: { res: "bardic-inspiration" },
      perTurn: 1,
      on: "hit-weapon",
      when: "попадание оружием в рамках действия Атака",
      dice: { expr: "1к{cs.bard.bardic_inspiration_die}", kind: "damage", label: "Цветение клинков" },
      stats: [{ label: "урон", value: "1к{cs.bard.bardic_inspiration_die}" }],
      summary: "Добавляете кость вдохновения к урону. Оборонительное: столько же к КД; режущее: столько же урона ещё одному существу в 5 фт; мобильное: толкаете цель и идёте за ней реакцией.",
    },
  ],
  "swords-extra-attack": { economy: "passive", stats: [{ label: "атаки", value: "{attacks}" }], summary: "Действием Атака вы атакуете дважды." },
  "swords-master-flourish": { economy: "none", when: "вы применяете цветение клинков", dice: { expr: "1к6", kind: "damage", label: "Мастерское цветение" }, summary: "Вместо кости вдохновения бросаете к6 и не тратите вдохновение." },

  // ---------------- bard: Glamour ----------------
  "glamour-mantle-of-inspiration": {
    economy: "bonus",
    cost: { res: "bardic-inspiration" },
    range: "60 фт",
    dice: { expr: "{5 + 3 * (clevel >= 5) + 3 * (clevel >= 10) + 3 * (clevel >= 15)}", kind: "temp", label: "Мантия вдохновения" },
    stats: [{ label: "врем. хиты", value: "{5 + 3 * (clevel >= 5) + 3 * (clevel >= 10) + 3 * (clevel >= 15)}" }, { label: "союзников", value: "{max(1, mod.cha)}" }],
    summary: "Союзники, видящие вас, получают временные хиты и могут сразу реакцией пройти до своей скорости, не провоцируя атак.",
  },
  "glamour-enthralling-performance": {
    economy: "none",
    cost: { res: "glamour-enthralling-performance" },
    when: "после выступления не короче 1 минуты",
    range: "60 фт",
    duration: "1 час",
    save: { ability: "wis", dc: CHA_DC, effect: "провал: очарован вами" },
    stats: [{ label: "Сл", value: `{${CHA_DC}}` }, { label: "целей", value: "{max(1, mod.cha)}" }],
    summary: "Гуманоиды, видевшие всё выступление, становятся очарованы вами: восхваляют вас и мешают врагам. Эффект кончается от урона или нападения на них и их союзников.",
  },
  "glamour-mantle-of-majesty": { economy: "bonus", cost: { res: "glamour-mantle-of-majesty" }, duration: "1 минута, концентрация", summary: "Накладываете «Приказ» без ячейки и затем каждый ход бонусным действием снова. Очарованные вами автоматически проваливают спасбросок от него." },
  "glamour-unbreakable-majesty": {
    economy: "bonus",
    cost: { res: "glamour-unbreakable-majesty" },
    duration: "1 минута",
    save: { ability: "cha", dc: CHA_DC, effect: "провал: не может атаковать вас в этот ход" },
    stats: [{ label: "Сл", value: `{${CHA_DC}}` }],
    summary: "Существо, впервые за ход атакующее вас, совершает спасбросок Харизмы: провал — меняет цель или теряет атаку, успех — помеха на спасброски от ваших заклинаний в ваш следующий ход.",
  },

  // ---------------- bard: Whispers ----------------
  "whispers-psychic-blades": {
    economy: "none",
    cost: { res: "bardic-inspiration" },
    perTurn: 1,
    on: "hit-weapon",
    when: "на своём ходу вы попали атакой оружием, раз за раунд",
    dice: { expr: "{2 + (clevel >= 5) + 2 * (clevel >= 10) + 3 * (clevel >= 15)}к6", kind: "damage", type: "психический", label: "Психические клинки" },
    stats: [{ label: "урон", value: "{2 + (clevel >= 5) + 2 * (clevel >= 10) + 3 * (clevel >= 15)}к6" }],
    summary: "Тратите Вдохновение барда ради дополнительного психического урона.",
  },
  "whispers-psychic-blades-5": { economy: "passive", stats: [{ label: "урон", value: "3к6" }], summary: "Психические клинки наносят 3к6." },
  "whispers-psychic-blades-10": { economy: "passive", stats: [{ label: "урон", value: "5к6" }], summary: "Психические клинки наносят 5к6." },
  "whispers-psychic-blades-15": { economy: "passive", stats: [{ label: "урон", value: "8к6" }], summary: "Психические клинки наносят 8к6." },
  "whispers-words-of-terror": {
    economy: "none",
    cost: { res: "whispers-words-of-terror" },
    when: "вы поговорили с гуманоидом наедине не меньше минуты",
    duration: "1 час",
    save: { ability: "wis", dc: CHA_DC, effect: "провал: испуган вами или выбранным существом" },
    stats: [{ label: "Сл", value: `{${CHA_DC}}` }],
    summary: "При провале гуманоид испуган, пока его или его союзников не атакуют и не ранят. При успехе он не узнаёт о попытке.",
  },
  "whispers-mantle-of-whispers": [
    { economy: "reaction", cost: { res: "whispers-mantle-of-whispers" }, when: "гуманоид умирает в 30 фт от вас", summary: "Ловите его тень и храните до конца короткого или продолжительного отдыха." },
    {
      name: "Мантия шёпотов: облик",
      economy: "action",
      duration: "1 час",
      stats: [{ label: "Обман", value: "+5" }],
      summary: "Надеваете пойманную тень: выглядите как умерший и знаете общие сведения о его жизни. Разоблачение — Проницательность против вашего Обмана с +5.",
    },
  ],
  "whispers-shadow-lore": {
    economy: "action",
    cost: { res: "whispers-shadow-lore" },
    range: "30 фт",
    duration: "8 часов",
    save: { ability: "wis", dc: CHA_DC, effect: "провал: очарован вами" },
    stats: [{ label: "Сл", value: `{${CHA_DC}}` }],
    summary: "Цель, понимающая ваш язык, верит, что вы знаете её худший секрет, и выполняет ваши команды, но не рискует жизнью и не сражается за вас.",
  },

  // ---------------- cleric: Arcana (SCAG) ----------------
  "arcana-arcane-initiate": { economy: "passive", summary: "Владение Магией и два заговора волшебника, которые для вас — заговоры жреца." },
  "arcana-channel-divinity-arcane-abjuration": {
    economy: "action",
    cost: { res: "channel-divinity" },
    range: "30 фт",
    duration: "1 минута",
    save: { ability: "wis", dc: CLERIC_DC, effect: "провал: изгнано" },
    stats: [{ label: "Сл", value: `{${CLERIC_DC}}` }],
    summary: "Небожитель, элементаль, фея или исчадие, видящее и слышащее вас, при провале изгнано и бежит от вас. С 5 уровня существо с невысоким ПО не на родном плане изгоняется туда.",
  },
  "arcana-spell-breaker": { economy: "none", when: "вы лечите союзника заклинанием 1+ уровня", summary: "Заодно развеиваете на нём одно заклинание не выше уровня ячейки лечащего." },
  "arcana-potent-spellcasting": { economy: "passive", stats: [{ label: "урон заговоров", value: "+{mod.wis}" }], summary: "Модификатор Мудрости добавляется к урону заговоров жреца." },
  "arcana-arcane-mastery": { economy: "passive", summary: "По одному заклинанию волшебника 6–9 уровней становятся доменными: всегда подготовлены." },

  // ---------------- cleric: Forge ----------------
  "forge-bonus-proficiencies": { economy: "passive", summary: "Владение тяжёлыми доспехами и инструментами кузнеца." },
  "forge-blessing-of-the-forge": { economy: "none", cost: { res: "forge-blessing-of-the-forge" }, when: "в конце продолжительного отдыха", stats: [{ label: "бонус", value: "+1" }], summary: "Немагический доспех получает +1 к КД или оружие +1 к атаке и урону до конца следующего продолжительного отдыха." },
  "forge-channel-divinity-artisans-blessing": { economy: "none", cost: { res: "channel-divinity" }, duration: "ритуал 1 час", stats: [{ label: "стоимость", value: "до 100 зм" }], summary: "Создаёте немагический предмет с металлом, сплавляя металл на ту же сумму. Можно скопировать имеющийся предмет." },
  "forge-soul-of-the-forge": { economy: "passive", stats: [{ label: "КД", value: "+1" }], summary: "Сопротивление урону огнём; +1 к КД в тяжёлом доспехе." },
  "forge-divine-strike": {
    economy: "none",
    perTurn: 1,
    on: "hit-weapon",
    when: "на своём ходу вы попали атакой оружием",
    dice: { expr: "{1 + (clevel >= 14)}к8", kind: "damage", type: "огонь", label: "Божественный удар" },
    stats: [{ label: "урон", value: "{1 + (clevel >= 14)}к8" }],
    summary: "Раз в ход дополнительный урон огнём.",
  },
  "forge-divine-strike-improved": { economy: "passive", stats: [{ label: "урон", value: "2к8" }], summary: "Божественный удар наносит 2к8 урона огнём." },
  "forge-saint-of-forge-and-fire": { economy: "passive", summary: "Иммунитет к огню; в тяжёлом доспехе — сопротивление дробящему, колющему и рубящему урону немагических атак." },

  // ---------------- cleric: Grave ----------------
  "grave-circle-of-mortality": { economy: "passive", summary: "Лечение заклинанием существа с 0 хитов — максимум на каждом кубе. «Уход за умирающим» — бонусным действием на 30 фт." },
  "grave-eyes-of-the-grave": { economy: "action", cost: { res: "grave-eyes-of-the-grave" }, range: "60 фт", duration: "до конца следующего хода", summary: "Вы знаете, где находится нежить вокруг, если она не за полным укрытием и не защищена от прорицания." },
  "grave-channel-divinity-path-to-the-grave": { economy: "action", cost: { res: "channel-divinity" }, range: "30 фт", duration: "до конца следующего хода", summary: "Проклинаете видимое существо: к урону первой попавшей по нему атаки вашей или союзника оно уязвимо, и проклятие снимается." },
  "grave-sentinel-at-deaths-door": { economy: "reaction", cost: { res: "grave-sentinel-at-deaths-door" }, when: "критическое попадание по вам или видимому существу в 30 фт", summary: "Критическое попадание становится обычным." },
  "grave-potent-spellcasting": { economy: "passive", stats: [{ label: "урон заговоров", value: "+{mod.wis}" }], summary: "Модификатор Мудрости добавляется к урону заговоров жреца." },
  "grave-keeper-of-souls": { economy: "none", when: "видимый враг умирает в 60 фт; раз до начала вашего хода", range: "60 фт", summary: "Вы или выбранное существо восстанавливаете хиты по числу Костей Хитов умершего врага." },

  // ---------------- druid: Shepherd ----------------
  "shepherd-speech-of-the-woods": { economy: "passive", summary: "Вы знаете сильван; звери понимают вас, а вы их. Дружелюбный зверь может рассказать, что недавно видел." },
  "shepherd-spirit-totem": [
    {
      economy: "bonus",
      cost: { res: "shepherd-spirit-totem" },
      range: "60 фт",
      area: "30 фт",
      duration: "1 минута",
      dice: { expr: "{5 + clevel}", kind: "temp", label: "Дух медведя" },
      stats: [{ label: "медведь: врем. хиты", value: "{5 + clevel}" }, { label: "единорог: лечение", value: "+{clevel}" }],
      summary: "Медведь: временные хиты и преимущество на Силу. Ястреб: преимущество на Внимательность. Единорог: преимущество на поиск существ, и ваше лечение ячейкой лечит и тех, кто в ауре. Дух двигается бонусным действием.",
    },
    { name: "Дух ястреба: преимущество", economy: "reaction", when: "кто-то атакует цель в ауре духа ястреба", summary: "Этот бросок атаки совершается с преимуществом." },
  ],
  "shepherd-mighty-summoner": { economy: "passive", summary: "Вызванные вами звери и феи получают +2 хита за Кость Хитов, их природное оружие считается магическим." },
  "shepherd-guardian-spirit": { economy: "passive", stats: [{ label: "лечение", value: "{floor(clevel / 2)}" }], summary: "Вызванный вами зверь или фея, завершивший ход в ауре Тотема духов, лечится." },
  "shepherd-faithful-summons": { economy: "none", cost: { res: "shepherd-faithful-summons" }, when: "ваши хиты падают до 0 или вы против воли недееспособны", duration: "1 час", summary: "«Призыв животных» как ячейкой 9 уровня без концентрации: четыре зверя с ПО до 2 защищают вас." },

  // ---------------- druid: Dreams ----------------
  "dreams-balm-of-the-summer-court": {
    economy: "bonus",
    cost: { res: "dreams-balm-of-the-summer-court", n: 1, label: "до {floor(clevel / 2)} к6" },
    range: "120 фт",
    dice: { expr: "{floor(clevel / 2)}к6", kind: "heal", label: "Утешение (все кости)" },
    stats: [{ label: "костей за раз", value: "{floor(clevel / 2)}" }, { label: "запас", value: "{clevel}к6" }],
    summary: "Цель восстанавливает хиты по сумме выпавшего и получает 1 временный хит за каждую потраченную кость.",
  },
  "dreams-hearth-of-moonlight-and-shadow": { economy: "none", when: "в начале короткого или продолжительного отдыха", area: "30 фт", stats: [{ label: "Скрытность, Внимательность", value: "+5" }], summary: "Невидимая сфера не проходит через полное укрытие. Вы и союзники внутри получаете +5 к Скрытности и Внимательности, а свет открытого огня не виден снаружи. Сфера исчезает в конце отдыха или когда вы покидаете её." },
  "dreams-hidden-paths": [
    { economy: "bonus", cost: { res: "dreams-hidden-paths" }, range: "60 фт", summary: "Телепортируетесь в видимое свободное место." },
    { name: "Скрытые пути: союзник", economy: "action", cost: { res: "dreams-hidden-paths" }, range: "касание, 30 фт", summary: "Телепортируете согласное существо, которого касаетесь, в видимое свободное место." },
  ],
  "dreams-walker-in-dreams": { economy: "none", cost: { res: "dreams-walker-in-dreams" }, when: "после короткого отдыха", summary: "Без ячейки и материальных компонентов наложите «Вещий сон» (вы — посыльный), «Наблюдение» или «Круг телепортации». Круг ведёт к месту последнего продолжительного отдыха на этом плане. Если вы здесь так не отдыхали, круг не срабатывает и использование сохраняется." },

  // ---------------- fighter: Purple Dragon Knight (SCAG) ----------------
  "purple-dragon-knight-rallying-cry": { economy: "none", when: "вы применяете Второе дыхание", range: "60 фт", stats: [{ label: "лечение", value: "{clevel}" }, { label: "союзников", value: "до 3" }], summary: "Союзники, которые видят и слышат вас, восстанавливают хиты." },
  "purple-dragon-knight-royal-envoy": { economy: "passive", summary: "Владение Убеждением (или другим навыком), бонус мастерства удваивается для проверок Убеждения." },
  "purple-dragon-knight-inspiring-surge": { economy: "none", when: "вы используете Всплеск действий", range: "60 фт", stats: [{ label: "союзников", value: "{1 + (clevel >= 18)}" }], summary: "Союзник, видящий и слышащий вас, реакцией совершает одну атаку оружием." },
  "purple-dragon-knight-bulwark": { economy: "none", when: "вы тратите Упорного на спасбросок Интеллекта, Мудрости или Харизмы", range: "60 фт", summary: "Союзник, проваливший спасбросок против того же эффекта, тоже перебрасывает его." },

  // ---------------- fighter: Cavalier ----------------
  "cavalier-bonus-proficiency": { economy: "passive", summary: "Владение одним навыком из списка или один язык." },
  "cavalier-born-to-the-saddle": { economy: "passive", summary: "Преимущество, чтобы не упасть с животного; падая, приземляетесь на ноги. Сесть или слезть — 5 фт движения." },
  "cavalier-unwavering-mark": [
    { economy: "none", on: "hit-melee-weapon", when: "вы попали рукопашной атакой оружием", duration: "до конца вашего следующего хода", summary: "Помечаете цель: пока она в 5 фт от вас, атакует всех, кроме вас, с помехой." },
    {
      name: "Непоколебимая метка: особая атака",
      economy: "bonus",
      cost: { res: "cavalier-unwavering-mark" },
      when: "помеченное существо ранило кого-то, кроме вас; ваш следующий ход",
      dice: { expr: "{floor(clevel / 2)}", kind: "damage", label: "Особая атака" },
      stats: [{ label: "доп. урон", value: "{floor(clevel / 2)}" }],
      summary: "Рукопашная атака оружием по помеченному с преимуществом и дополнительным уроном.",
    },
  ],
  "cavalier-warding-maneuver": {
    economy: "reaction",
    cost: { res: "cavalier-warding-maneuver" },
    when: "по вам или видимому существу в 5 фт попали атакой; у вас рукопашное оружие или щит",
    dice: { expr: "1к8", kind: "check", label: "к КД" },
    stats: [{ label: "к КД", value: "+1к8" }],
    summary: "Выпавшее добавляется к КД цели против этой атаки; если она всё же попала, у цели сопротивление её урону.",
  },
  "cavalier-hold-the-line": { economy: "reaction", when: "враг перемещается на 5 фт или больше в вашей досягаемости", summary: "Одна рукопашная атака по нему; при попадании его скорость 0 до конца хода." },
  "cavalier-ferocious-charger": {
    economy: "none",
    perTurn: 1,
    on: "hit",
    when: "вы прошли 10 фт по прямой к существу и попали по нему",
    save: { ability: "str", dc: "8 + prof + mod.str", effect: "провал: сбито с ног" },
    stats: [{ label: "Сл", value: "{8 + prof + mod.str}" }],
    summary: "Цель совершает спасбросок Силы или сбита с ног.",
  },
  "cavalier-vigilant-defender": { economy: "reaction", when: "ход другого существа; не в тот ход, когда потрачена обычная реакция", summary: "Особая реакция раз в ход каждого существа — только для атаки по возможности." },

  // ---------------- fighter: Arcane Archer ----------------
  "arcane-archer-arcane-archer-lore": { economy: "passive", summary: "Владение Магией или Природой и заговор «Фокусы» или «Искусство друидов»." },
  "arcane-archer-arcane-shot": { economy: "passive", stats: [{ label: "Сл выстрелов", value: `{${SHOT_DC}}` }, { label: "вариантов", value: "{2 + (clevel >= 7) + (clevel >= 10) + (clevel >= 15) + (clevel >= 18)}" }], summary: "Раз в ход в действии Атака применяете к стреле из лука один известный вариант, решая после попадания. Два использования на короткий отдых." },
  "arcane-archer-magic-arrow": { economy: "passive", summary: "Немагическая стрела из лука может стать магической до попадания или промаха." },
  "arcane-archer-curving-shot": { economy: "bonus", when: "вы промахнулись магической стрелой", summary: "Перебрасываете бросок атаки по другой цели в 60 фт от первой." },
  "arcane-archer-ever-ready-shot": { economy: "passive", summary: "Если при броске инициативы использований Магического выстрела нет, одно восстанавливается." },
  "arcane-shot-banishing-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    on: "hit-ranged-weapon",
    save: { ability: "cha", dc: SHOT_DC, effect: "провал: изгнано до конца своего следующего хода" },
    stats: [{ label: "Сл", value: `{${SHOT_DC}}` }],
    summary: "При провале спасброска цель изгнана в Страну Фей, недееспособна и имеет скорость 0. В конце следующего хода она возвращается на прежнее место или в ближайшее свободное. С 18 уровня попадание также наносит 2к6 урона силовым полем.",
  },
  "arcane-shot-beguiling-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    on: "hit-ranged-weapon",
    save: { ability: "wis", dc: SHOT_DC, effect: "провал: очарована союзником" },
    dice: { expr: SHOT_DICE, kind: "damage", type: "психический", label: "Обманная стрела" },
    stats: [{ label: "Сл", value: `{${SHOT_DC}}` }, { label: "урон", value: SHOT_DICE }],
    summary: "Психический урон; при провале цель очарована выбранным союзником в 30 фт от неё до начала вашего следующего хода.",
  },
  "arcane-shot-bursting-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    on: "hit-ranged-weapon",
    area: "10 фт вокруг цели",
    dice: { expr: SHOT_DICE, kind: "damage", type: "силовое поле", label: "Взрывная стрела" },
    stats: [{ label: "урон", value: SHOT_DICE }],
    summary: "Цель и все существа рядом с ней получают урон силовым полем.",
  },
  "arcane-shot-enfeebling-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    on: "hit-ranged-weapon",
    save: { ability: "con", dc: SHOT_DC, effect: "провал: урон её атак оружием вдвое меньше" },
    dice: { expr: SHOT_DICE, kind: "damage", type: "некротическая", label: "Ослабляющая стрела" },
    stats: [{ label: "Сл", value: `{${SHOT_DC}}` }, { label: "урон", value: SHOT_DICE }],
    summary: "Некротический урон; при провале до начала вашего следующего хода цель наносит оружием вдвое меньше урона.",
  },
  "arcane-shot-grasping-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    on: "hit-ranged-weapon",
    duration: "1 минута",
    dice: { expr: SHOT_DICE, kind: "damage", type: "яд", label: "Сжимающая стрела" },
    stats: [{ label: "урон", value: SHOT_DICE }, { label: "Сл Атлетики", value: `{${SHOT_DC}}` }],
    summary: "Урон ядом, скорость цели −10 фт, и каждый ход при первом перемещении она получает столько же рубящего урона. Заросли снимают действием и проверкой Атлетики.",
  },
  "arcane-shot-piercing-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    area: "линия 30 фт",
    save: { ability: "dex", dc: SHOT_DC, effect: "успех: половина урона" },
    dice: { expr: "{1 + (clevel >= 18)}к6", kind: "damage", type: "колющий", label: "Пронзающая стрела" },
    stats: [{ label: "Сл", value: `{${SHOT_DC}}` }, { label: "доп. урон", value: "{1 + (clevel >= 18)}к6" }],
    summary: "Без броска атаки: стрела проходит сквозь предметы и укрытия, каждое существо на линии получает урон стрелы плюс колющий.",
  },
  "arcane-shot-seeking-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    save: { ability: "dex", dc: SHOT_DC, effect: "успех: половина урона" },
    dice: { expr: "{1 + (clevel >= 18)}к6", kind: "damage", type: "силовое поле", label: "Ищущая стрела" },
    stats: [{ label: "Сл", value: `{${SHOT_DC}}` }, { label: "доп. урон", value: "{1 + (clevel >= 18)}к6" }],
    summary: "Без броска атаки: стрела огибает углы к существу, которое вы видели за минуту. При провале урон стрелы плюс силовое поле, и вы узнаёте, где цель.",
  },
  "arcane-shot-shadow-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    on: "hit-ranged-weapon",
    save: { ability: "wis", dc: SHOT_DC, effect: "провал: видит не дальше 5 фт" },
    dice: { expr: SHOT_DICE, kind: "damage", type: "психический", label: "Теневая стрела" },
    stats: [{ label: "Сл", value: `{${SHOT_DC}}` }, { label: "урон", value: SHOT_DICE }],
    summary: "Психический урон; при провале цель не видит дальше 5 фт до начала вашего следующего хода.",
  },

  // ---------------- fighter: Samurai ----------------
  "samurai-bonus-proficiency": { economy: "passive", summary: "Владение одним навыком из списка или один язык." },
  "samurai-fighting-spirit": {
    economy: "bonus",
    cost: { res: "samurai-fighting-spirit" },
    duration: "до конца хода",
    dice: { expr: "{5 + 5 * (clevel >= 10) + 5 * (clevel >= 15)}", kind: "temp", label: "Боевой дух" },
    stats: [{ label: "врем. хиты", value: "{5 + 5 * (clevel >= 10) + 5 * (clevel >= 15)}" }],
    summary: "Преимущество на броски атаки до конца хода и временные хиты.",
  },
  "samurai-elegant-courtier": { economy: "passive", stats: [{ label: "Убеждение", value: "+{mod.wis}" }], summary: "Добавляете модификатор Мудрости к проверкам Убеждения. Получаете владение спасбросками Мудрости. Если оно у вас уже есть, выберите владение спасбросками Интеллекта или Харизмы." },
  "samurai-tireless-spirit": { economy: "passive", summary: "Если при броске инициативы использований Боевого духа нет, одно восстанавливается." },
  "samurai-rapid-strike": { economy: "none", perTurn: 1, attacks: 1, when: "на своём ходу вы атакуете с преимуществом", summary: "Отказываетесь от преимущества и совершаете ещё одну атаку оружием по этой цели." },
  "samurai-strength-before-death": { economy: "reaction", cost: { res: "samurai-strength-before-death" }, when: "урон опустил ваши хиты до 0, но не убил", summary: "Прерываете текущий ход и сразу совершаете дополнительный. Если в этот ход вы получаете урон при 0 хитов, это провал спасброска от смерти. Если к концу дополнительного хода у вас 0 хитов, вы теряете сознание." },

  // ---------------- monk: Long Death (SCAG) ----------------
  "long-death-touch-of-death": { economy: "none", when: "вы опустили до 0 хиты существа в 5 фт", dice: { expr: "{max(1, mod.wis + clevel)}", kind: "temp", label: "Касание смерти" }, stats: [{ label: "врем. хиты", value: "{max(1, mod.wis + clevel)}" }], summary: "Вы получаете временные хиты." },
  "long-death-hour-of-reaping": { economy: "action", area: "30 фт", save: { ability: "wis", dc: KI_DC, effect: "провал: испуган до конца вашего следующего хода" }, stats: [{ label: "Сл", value: `{${KI_DC}}` }], summary: "Каждое существо, которое вас видит, совершает спасбросок Мудрости или испугано." },
  "long-death-mastery-of-death": { economy: "none", cost: { res: "ki", n: 1 }, when: "ваши хиты опускаются до 0", summary: "Вместо этого у вас остаётся 1 хит." },
  "long-death-touch-of-the-long-death": {
    economy: "action",
    cost: { res: "ki", n: 1, label: "1–10 ци" },
    range: "5 фт",
    save: { ability: "con", dc: KI_DC, effect: "успех: половина урона" },
    stats: [{ label: "Сл", value: `{${KI_DC}}` }, { label: "урон", value: "2к10 за ци" }],
    summary: "Касаетесь существа: при провале спасброска Телосложения оно получает некротический урон, при успехе — половину.",
  },

  // ---------------- monk: Kensei ----------------
  "kensei-path-of-the-kensei": [
    { economy: "passive", stats: [{ label: "ловкое парирование", value: "+2 КД" }], summary: "Два вида оружия кенсэя — монашеское оружие. Безоружный удар в действии Атака с оружием кенсэя в руке даёт +2 к КД до начала хода." },
    { name: "Выстрел кенсэя", economy: "bonus", duration: "до конца хода", dice: { expr: "1к4", kind: "damage", label: "Выстрел кенсэя" }, stats: [{ label: "доп. урон", value: "1к4" }], summary: "Дальнобойные попадания оружием кенсэя наносят дополнительный урон того же вида." },
  ],
  "kensei-one-with-the-blade": [
    { economy: "passive", summary: "Атаки оружием кенсэя считаются магическими." },
    {
      name: "Ловкий удар",
      economy: "none",
      cost: { res: "ki", n: 1 },
      perTurn: 1,
      on: "hit-weapon",
      when: "вы попали оружием кенсэя",
      dice: { expr: "1к{martial}", kind: "damage", label: "Ловкий удар" },
      stats: [{ label: "доп. урон", value: "1к{martial}" }],
      summary: "Цель получает дополнительный урон оружием, равный броску кости боевых искусств.",
    },
  ],
  "kensei-sharpen-the-blade": { economy: "bonus", cost: { res: "ki", n: 1, label: "1–3 ци" }, duration: "1 минута", stats: [{ label: "атака и урон", value: "+1 за ци" }], summary: "Оружие кенсэя в руках получает бонус к атаке и урону. Не действует на магическое оружие с таким бонусом." },
  "kensei-unerring-accuracy": { economy: "none", perTurn: 1, when: "на своём ходу вы промахнулись монашеским оружием", summary: "Перебрасываете бросок атаки." },

  // ---------------- monk: Drunken Master ----------------
  "drunken-master-bonus-proficiencies": { economy: "passive", summary: "Владение Выступлением и инструментами пивовара." },
  "drunken-master-drunken-technique": { economy: "passive", when: "вы используете Шквал ударов", stats: [{ label: "скорость", value: "+10 фт" }], summary: "Вы получаете преимущества Отхода, а скорость до конца хода больше." },
  "drunken-master-tipsy-sway": [
    { economy: "passive", summary: "Встать из положения «сбит с ног» стоит 5 фт движения." },
    { name: "Перенаправить атаку", economy: "reaction", cost: { res: "ki", n: 1 }, when: "рукопашная атака по вам промахнулась", summary: "Атака бьёт другое видимое существо в 5 фт от вас, кроме атакующего." },
  ],
  "drunken-master-drunkards-luck": { economy: "none", cost: { res: "ki", n: 2 }, when: "проверка, атака или спасбросок с помехой", summary: "Отменяете помеху на этом броске." },
  "drunken-master-intoxicated-frenzy": { economy: "passive", stats: [{ label: "атак шквала", value: "до 5" }], summary: "Шквал ударов — до трёх дополнительных атак, но каждая по разному существу." },

  // ---------------- monk: Sun Soul ----------------
  "sun-soul-radiant-sun-bolt": [
    {
      economy: "action",
      when: "вместо атаки действия Атака",
      range: "30 фт",
      dice: { expr: "{cs.monk.martial_arts.dice_count}к{martial} + {mod.dex}", kind: "damage", type: "излучение", label: "Луч сияющего солнца" },
      stats: [{ label: "атака", value: "+{prof + mod.dex}" }, { label: "урон", value: "{cs.monk.martial_arts.dice_count}к{martial} + {mod.dex}" }],
      summary: "Дальнобойная атака заклинанием с Ловкостью и костью боевых искусств, урон излучением.",
    },
    { name: "Луч сияющего солнца: ещё два", economy: "bonus", cost: { res: "ki", n: 1 }, when: "вы использовали эту атаку в действии Атака", summary: "Ещё две такие атаки бонусным действием." },
  ],
  "sun-soul-searing-arc-strike": { economy: "bonus", cost: { res: "ki", n: 2, label: "2+ ци" }, when: "сразу после действия Атака", stats: [{ label: "макс. ци", value: "{floor(clevel / 2)}" }], summary: "Накладываете «Огненные ладони»; каждое дополнительное ци поднимает уровень заклинания на 1." },
  "sun-soul-searing-sunburst": {
    economy: "action",
    cost: { res: "ki", n: 0, label: "0–3 ци" },
    range: "150 фт",
    area: "сфера 20 фт",
    save: { ability: "con", dc: KI_DC, effect: "провал: урон излучением" },
    dice: { expr: "2к6", kind: "damage", type: "излучение", label: "Пылающий солнечный взрыв" },
    stats: [{ label: "Сл", value: `{${KI_DC}}` }, { label: "урон", value: "2к6" }, { label: "за ци", value: "+2к6" }],
    summary: "Шар света взрывается: провалившие спасбросок Телосложения получают урон. До 3 ци — по +2к6 каждое.",
  },
  "sun-soul-sun-shield": [
    { economy: "bonus", area: "30 фт яркий + 30 фт тусклый", summary: "Зажигаете или гасите исходящий от вас свет." },
    {
      name: "Солнечный щит: ответ",
      economy: "reaction",
      when: "вы светитесь и вас ударили рукопашной атакой",
      dice: { expr: "{5 + mod.wis}", kind: "damage", type: "излучение", label: "Солнечный щит" },
      stats: [{ label: "урон", value: "{5 + mod.wis}" }],
      summary: "Атакующий получает урон излучением.",
    },
  ],

  // ---------------- paladin: Crown (SCAG) ----------------
  "crown-champion-challenge": { economy: "bonus", cost: { res: "channel-divinity-paladin" }, range: "30 фт", save: { ability: "wis", dc: PALADIN_DC, effect: "провал: не может по своей воле отойти дальше 30 фт" }, stats: [{ label: "Сл", value: `{${PALADIN_DC}}` }], summary: "Выбранные существа, видящие вас, не могут добровольно удалиться от вас дальше 30 фт." },
  "crown-turn-the-tide": {
    economy: "bonus",
    cost: { res: "channel-divinity-paladin" },
    range: "30 фт",
    dice: { expr: "1к6 + {max(1, mod.cha)}", kind: "heal", label: "Повернуть вспять" },
    stats: [{ label: "лечение", value: "1к6 + {max(1, mod.cha)}" }],
    summary: "Выбранные существа, которые вас слышат и у которых меньше половины хитов, восстанавливают хиты.",
  },
  "crown-divine-allegiance": { economy: "reaction", when: "существо в 5 фт от вас получает урон", summary: "Принимаете этот урон на себя; его нельзя уменьшить или предотвратить." },
  "crown-unyielding-spirit": { economy: "passive", summary: "Преимущество на спасброски от паралича и ошеломления." },
  "crown-exalted-champion": { economy: "action", cost: { res: "crown-exalted-champion" }, duration: "1 час", summary: "Сопротивление урону немагического оружия, союзникам — преимущество на спасброски от смерти, вам и союзникам в 30 фт — на спасброски Мудрости." },

  // ---------------- paladin: Redemption ----------------
  "redemption-oath-spells": { economy: "passive", summary: "Заклинания клятвы всегда подготовлены и не считаются в число подготовленных." },
  "redemption-channel-divinity": [
    { name: "Посол мира", economy: "bonus", cost: { res: "channel-divinity-paladin" }, duration: "10 минут", stats: [{ label: "Убеждение", value: "+5" }], summary: "Бонус к проверкам Убеждения." },
    {
      name: "Возмездие жестокости",
      economy: "reaction",
      cost: { res: "channel-divinity-paladin" },
      when: "атакующий в 30 фт нанёс урон атакой не вам",
      save: { ability: "wis", dc: PALADIN_DC, effect: "успех: половина урона" },
      stats: [{ label: "Сл", value: `{${PALADIN_DC}}` }],
      summary: "Атакующий получает урон излучением, равный нанесённому им; при успехе спасброска Мудрости — половину.",
    },
  ],
  "redemption-aura-of-the-guardian": { economy: "reaction", when: "существо в ауре получает урон", range: "{10 + 20 * (clevel >= 18)} фт", summary: "Принимаете этот урон на себя без сопутствующих эффектов; его нельзя уменьшить." },
  "redemption-protective-spirit": {
    economy: "passive",
    when: "конец вашего хода в бою, хитов меньше половины",
    dice: { expr: "1к6 + {floor(clevel / 2)}", kind: "heal", label: "Дух защитник" },
    stats: [{ label: "лечение", value: "1к6 + {floor(clevel / 2)}" }],
    summary: "Если вы не недееспособны, вы восстанавливаете хиты.",
  },
  "redemption-emissary-of-redemption": { economy: "passive", summary: "Сопротивление всему урону от других существ; попавший по вам получает излучением половину нанесённого. Против того, кому вы навредили, это не действует до продолжительного отдыха." },

  // ---------------- paladin: Conquest ----------------
  "conquest-oath-spells": { economy: "passive", summary: "Заклинания клятвы всегда подготовлены и не считаются в число подготовленных." },
  "conquest-channel-divinity": [
    {
      name: "Покоряющее присутствие",
      economy: "action",
      cost: { res: "channel-divinity-paladin" },
      range: "30 фт",
      duration: "1 минута",
      save: { ability: "wis", dc: PALADIN_DC, effect: "провал: испуган, повтор в конце каждого своего хода" },
      stats: [{ label: "Сл", value: `{${PALADIN_DC}}` }],
      summary: "Выбранные существа совершают спасбросок Мудрости или испуганы.",
    },
    { name: "Направленный удар", economy: "none", cost: { res: "channel-divinity-paladin" }, when: "после броска атаки, до объявления результата", stats: [{ label: "к атаке", value: "+10" }], summary: "Бонус к броску атаки." },
  ],
  "conquest-aura-of-conquest": { economy: "passive", area: "{10 + 20 * (clevel >= 18)} фт", stats: [{ label: "урон", value: "{floor(clevel / 2)}" }], summary: "Испуганное вами существо в ауре имеет скорость 0 и в начале своего хода в ней получает психический урон." },
  "conquest-scornful-rebuke": { economy: "passive", stats: [{ label: "урон", value: "{max(1, mod.cha)}" }], summary: "Попавший по вам атакой получает психический урон, если вы не недееспособны." },
  "conquest-invincible-conqueror": { economy: "action", cost: { res: "conquest-invincible-conqueror" }, duration: "1 минута", stats: [{ label: "крит", value: "19–20" }], summary: "Сопротивление всему урону, ещё одна атака в действии Атака, рукопашные атаки оружием критуют на 19–20." },

  // ---------------- ranger: Horizon Walker ----------------
  "horizon-walker-magic": { economy: "passive", summary: "Дополнительные заклинания подкласса считаются заклинаниями следопыта и не входят в число известных." },
  "horizon-walker-detect-portal": { economy: "action", cost: { res: "horizon-walker-detect-portal" }, range: "1 миля", summary: "Узнаёте направление и расстояние до ближайшего планарного портала." },
  "horizon-walker-planar-warrior": {
    economy: "bonus",
    range: "30 фт",
    dice: { expr: "{1 + (clevel >= 11)}к8", kind: "damage", type: "силовое поле", label: "Планарный воин" },
    stats: [{ label: "доп. урон", value: "{1 + (clevel >= 11)}к8" }],
    summary: "Следующая ваша атака оружием по выбранному существу в этот ход наносит весь урон силовым полем и дополнительный урон.",
  },
  "horizon-walker-ethereal-step": { economy: "bonus", cost: { res: "horizon-walker-ethereal-step" }, duration: "до конца хода", summary: "Накладываете эфирность без ячейки." },
  "horizon-walker-distant-strike": { economy: "passive", when: "действие Атака", stats: [{ label: "телепорт", value: "10 фт" }], summary: "Перед каждой атакой можно телепортироваться. Атаковав двух разных существ, бьёте ещё раз по третьему." },
  "horizon-walker-spectral-defense": { economy: "reaction", when: "вы получаете урон от атаки", summary: "Сопротивление всему урону этой атаки на этот ход." },

  // ---------------- ranger: Gloom Stalker ----------------
  "gloom-stalker-magic": { economy: "passive", summary: "Дополнительные заклинания подкласса считаются заклинаниями следопыта и не входят в число известных." },
  "gloom-stalker-dread-ambusher": [
    { economy: "passive", stats: [{ label: "инициатива", value: "+{mod.wis}" }, { label: "скорость в 1-м ходу", value: "+10 фт" }], summary: "Мудрость добавляется к инициативе. В первом ходу боя действие Атака даёт одну дополнительную атаку оружием." },
    {
      name: "Угроза из засады: урон",
      economy: "none",
      on: "hit-weapon",
      when: "дополнительная атака первого хода боя попала",
      dice: { expr: "1к8", kind: "damage", label: "Угроза из засады" },
      stats: [{ label: "доп. урон", value: "1к8" }],
      summary: "Цель получает урон того же вида, что и урон оружия.",
    },
  ],
  "gloom-stalker-umbral-sight": { economy: "passive", stats: [{ label: "тёмное зрение", value: "60 фт" }], summary: "Тёмное зрение (или +30 фт к расовому). Во тьме вы невидимы для тех, кто видит вас только тёмным зрением." },
  "gloom-stalker-iron-mind": { economy: "passive", summary: "Получаете владение спасбросками Мудрости. Если оно у вас уже есть, выберите владение спасбросками Интеллекта или Харизмы." },
  "gloom-stalker-stalkers-flurry": { economy: "none", perTurn: 1, attacks: 1, when: "вы промахнулись атакой оружием", summary: "Ещё одна атака оружием в рамках того же действия." },
  "gloom-stalker-shadowy-dodge": { economy: "reaction", when: "вас атакуют без преимущества, до результата", summary: "Бросок атаки совершается с помехой." },

  // ---------------- ranger: Monster Slayer ----------------
  "monster-slayer-magic": { economy: "passive", summary: "Дополнительные заклинания подкласса считаются заклинаниями следопыта и не входят в число известных." },
  "monster-slayer-hunters-sense": { economy: "action", cost: { res: "monster-slayer-hunters-sense" }, range: "60 фт", summary: "Узнаёте иммунитеты, сопротивления и уязвимости видимого существа." },
  "monster-slayer-slayers-prey": [
    { economy: "bonus", range: "60 фт", duration: "до отдыха или новой цели", summary: "Отмечаете видимое существо как добычу." },
    {
      name: "Добыча убийцы: урон",
      economy: "none",
      perTurn: 1,
      on: "hit-weapon",
      when: "первое попадание оружием по добыче на вашем ходу",
      dice: { expr: "1к6", kind: "damage", label: "Добыча убийцы" },
      stats: [{ label: "доп. урон", value: "1к6" }],
      summary: "Дополнительный урон оружия.",
    },
  ],
  "monster-slayer-supernatural-defense": { economy: "passive", dice: { expr: "1к6", kind: "check", label: "Сверхъестественная защита" }, stats: [{ label: "бонус", value: "+1к6" }], summary: "Добавляется к спасброскам, которые вызывает ваша добыча, и к проверкам вырваться из её захвата." },
  "monster-slayer-magic-users-nemesis": { economy: "reaction", cost: { res: "monster-slayer-magic-users-nemesis" }, range: "60 фт", when: "видимое существо накладывает заклинание или телепортируется", save: { ability: "wis", dc: RANGER_DC, effect: "провал: заклинание или телепортация не удаётся" }, stats: [{ label: "Сл", value: `{${RANGER_DC}}` }], summary: "Пытаетесь сорвать заклинание или телепортацию." },
  "monster-slayer-slayers-counter": { economy: "reaction", when: "ваша добыча заставляет вас пройти спасбросок", summary: "До спасброска — одна атака оружием по ней. При попадании спасбросок успешен автоматически." },

  // ---------------- rogue: Swashbuckler ----------------
  "swashbuckler-fancy-footwork": { economy: "passive", summary: "Существо, которое вы атаковали в рукопашной на своём ходу, до конца хода не может совершать по вам атаки по возможности." },
  "swashbuckler-rakish-audacity": { economy: "passive", stats: [{ label: "инициатива", value: "+{mod.cha}" }], summary: "Прибавляете модификатор Харизмы к инициативе. Для Скрытой атаки не нужно преимущество, если в пределах 5 футов от вас нет других существ, кроме цели. Остальные правила Скрытой атаки действуют как обычно." },
  "swashbuckler-panache": { economy: "action", duration: "до 1 минуты", when: "цель слышит и понимает вас", stats: [{ label: "проверка", value: "Убеждение" }], summary: "При победе над Проницательностью враждебная цель атакует других с помехой и лишается атак по возможности против них. Эффект кончается, если союзник атакует цель либо накладывает на неё заклинание или цель удаляется дальше 60 фт. Невраждебная цель очарована, пока вы или союзники ей не угрожаете." },
  "swashbuckler-elegant-maneuver": { economy: "bonus", summary: "Преимущество на следующую проверку Акробатики или Атлетики в этом ходу." },
  "swashbuckler-master-duelist": { economy: "none", cost: { res: "swashbuckler-master-duelist" }, when: "вы промахнулись броском атаки", summary: "Перебрасываете атаку с преимуществом." },

  // ---------------- rogue: Mastermind ----------------
  "mastermind-master-of-intrigue": { economy: "passive", summary: "Наборы для маскировки и фальсификации, игровой набор, два языка; подражаете речи и акценту существа, послушав его минуту." },
  "mastermind-master-of-tactics": { economy: "bonus", range: "30 фт", summary: "Действие Помощь бонусным действием; помогая атаковать, цель может быть в 30 фт, если она вас видит или слышит." },
  "mastermind-insightful-manipulator": { economy: "passive", summary: "Понаблюдав за существом минуту вне боя, узнаёте, как оно соотносится с вами по двум из: Интеллект, Мудрость, Харизма, уровень класса." },
  "mastermind-misdirection": { economy: "reaction", when: "вас атакуют, а существо в 5 фт даёт вам укрытие", summary: "Атака перенаправляется на это существо." },
  "mastermind-soul-of-deceit": { economy: "passive", summary: "Ваши мысли не прочесть без согласия, можно показать ложные (Обман против Проницательности). Магия не распознаёт вашу ложь и не принуждает к правде." },

  // ---------------- rogue: Scout ----------------
  "scout-skirmisher": { economy: "reaction", when: "враг заканчивает ход в 5 фт от вас", summary: "Перемещаетесь до половины скорости, не провоцируя атак." },
  "scout-survivalist": { economy: "passive", summary: "Владение Природой и Выживанием с удвоенным бонусом мастерства." },
  "scout-superior-mobility": { economy: "passive", stats: [{ label: "скорость", value: "+10 фт" }], summary: "Скорость, а также лазание и плавание, если есть, больше." },
  "scout-ambush-master": { economy: "passive", summary: "Преимущество на инициативу. Первая цель, по которой вы попали в первом раунде, до начала вашего хода атакуется другими с преимуществом." },
  "scout-sudden-strike": { economy: "bonus", when: "вы совершили действие Атака", summary: "Ещё одна атака; к ней можно применить Скрытую атаку повторно, но не по той же цели." },

  // ---------------- rogue: Inquisitive ----------------
  "inquisitive-ear-for-deceit": { economy: "passive", stats: [{ label: "минимум к20", value: "8" }], summary: "В проверке Проницательности на ложь к20 ниже 8 считается 8." },
  "inquisitive-eye-for-detail": { economy: "bonus", summary: "Проверка Внимательности, чтобы заметить спрятанное, или Анализа, чтобы найти улики." },
  "inquisitive-insightful-fighting": { economy: "bonus", duration: "1 минута", stats: [{ label: "проверка", value: "Проницательность" }], summary: "Проницательность против Обмана цели. Успех — Скрытая атака по ней без преимущества (но не с помехой)." },
  "inquisitive-steady-eye": { economy: "passive", summary: "Преимущество на Внимательность и Анализ, если за ход вы прошли не больше половины скорости." },
  "inquisitive-unerring-eye": { economy: "action", cost: { res: "inquisitive-unerring-eye" }, range: "30 фт", summary: "Чувствуете иллюзии, оборотней и магию обмана рядом, но не что именно скрыто." },
  "inquisitive-eye-for-weakness": { economy: "passive", stats: [{ label: "Скрытая атака", value: "+3к6" }], summary: "Скрытая атака по цели Проницательного боя сильнее." },

  // ---------------- sorcerer: Divine Soul ----------------
  "divine-soul-divine-magic": { economy: "passive", summary: "Заклинания чародея можно выбирать и из списка жреца; плюс одно заклинание по склонности божественного источника." },
  "divine-soul-favored-by-the-gods": { economy: "none", cost: { res: "divine-soul-favored-by-the-gods" }, when: "вы провалили спасбросок или промахнулись атакой", dice: { expr: "2к4", kind: "check", label: "Любимчик богов" }, stats: [{ label: "бонус", value: "+2к4" }], summary: "Добавляете к результату, возможно меняя исход." },
  "divine-soul-empowered-healing": { economy: "none", cost: { res: "sorcery-points", n: 1 }, perTurn: 1, when: "вы или союзник в 5 фт бросаете кубы лечения заклинанием", summary: "Перебрасываете любое число этих кубов один раз." },
  "divine-soul-otherworldly-wings": { economy: "bonus", stats: [{ label: "полёт", value: "30 фт" }], summary: "Выпускаете или убираете спектральные крылья." },
  "divine-soul-unearthly-recovery": { economy: "bonus", cost: { res: "divine-soul-unearthly-recovery" }, when: "у вас меньше половины хитов", stats: [{ label: "лечение", value: "½ максимума" }], summary: "Восстанавливаете хиты, равные половине максимума." },

  // ---------------- sorcerer: Shadow Magic ----------------
  "shadow-magic-eyes-of-the-dark": [
    { economy: "passive", stats: [{ label: "тёмное зрение", value: "120 фт" }], summary: "Вы видите в темноте." },
    { name: "Глаза тьмы: тьма", economy: "action", cost: { res: "sorcery-points", n: 2 }, min: 3, summary: "Накладываете тьму за очки чародейства (или ячейкой) и видите сквозь неё." },
  ],
  "shadow-magic-strength-of-the-grave": { economy: "none", cost: { res: "shadow-magic-strength-of-the-grave" }, when: "урон опустил ваши хиты до 0 (не излучение и не крит)", stats: [{ label: "Сл · спас ХАР", value: "5 + урон" }], summary: "Спасбросок Харизмы: при успехе у вас остаётся 1 хит." },
  "shadow-magic-hound-of-ill-omen": { economy: "bonus", cost: { res: "sorcery-points", n: 3 }, range: "120 фт", duration: "5 минут", stats: [{ label: "врем. хиты гончей", value: "{floor(clevel / 2)}" }], summary: "Гончая-лютый волк преследует цель. Пока гончая рядом с целью, та проходит спасброски от ваших заклинаний с помехой." },
  "shadow-magic-shadow-walk": { economy: "bonus", when: "вы в тусклом свете или темноте", range: "120 фт", summary: "Телепортируетесь в видимое место, тоже в тусклом свете или темноте." },
  "shadow-magic-umbral-form": { economy: "bonus", cost: { res: "sorcery-points", n: 6 }, duration: "1 минута", summary: "Сопротивление всему урону, кроме силового поля и излучения; проходите сквозь существ и предметы." },

  // ---------------- sorcerer: Storm Sorcery ----------------
  "storm-sorcery-wind-speaker": { economy: "passive", summary: "Вы знаете Первичный и понимаете его диалекты: акван, ауран, игнан, терран." },
  "storm-sorcery-tempestuous-magic": { economy: "bonus", when: "сразу до или после заклинания 1+ уровня", stats: [{ label: "полёт", value: "10 фт" }], summary: "Отлетаете, не провоцируя атак." },
  "storm-sorcery-heart-of-the-storm": { economy: "passive", area: "10 фт", stats: [{ label: "урон", value: "{floor(clevel / 2)}" }], summary: "Сопротивление электричеству и звуку. Заклинание 1+ уровня с таким уроном бьёт выбранных существ рядом электричеством или звуком." },
  "storm-sorcery-storm-guide": [
    { economy: "action", area: "сфера 20 фт", summary: "Прекращаете дождь вокруг себя; вернуть его — бонусным действием." },
    { name: "Управление штормом: ветер", economy: "bonus", area: "сфера 100 фт", summary: "Выбираете направление ветра вокруг себя до конца следующего хода." },
  ],
  "storm-sorcery-storms-fury": {
    economy: "reaction",
    when: "по вам попала рукопашная атака",
    save: { ability: "str", dc: CHA_DC, effect: "провал: отталкивается на 20 фт" },
    dice: { expr: "{clevel}", kind: "damage", type: "электричество", label: "Ярость шторма" },
    stats: [{ label: "урон", value: "{clevel}" }, { label: "Сл", value: `{${CHA_DC}}` }],
    summary: "Атакующий получает урон электричеством и при провале спасброска Силы отлетает от вас.",
  },
  "storm-sorcery-wind-soul": [
    { economy: "passive", stats: [{ label: "полёт", value: "60 фт" }], summary: "Иммунитет к электричеству и звуку, магическая скорость полёта." },
    { name: "Душа ветра: раздать полёт", economy: "action", cost: { res: "storm-sorcery-wind-soul" }, range: "30 фт", duration: "1 час", stats: [{ label: "существ", value: "{3 + mod.cha}" }], summary: "Ваш полёт снижается до 30 фт, а выбранные существа получают полёт 30 фт." },
  ],

  // ---------------- warlock: Undying (SCAG) ----------------
  "undying-among-the-dead": { economy: "passive", stats: [{ label: "Сл · спас МДР", value: `{${CHA_DC}}` }], summary: "«Уход за умирающим», преимущество против болезней. Нежить, целящаяся в вас, проходит спасбросок Мудрости или выбирает другую цель." },
  "undying-defy-death": { economy: "none", cost: { res: "undying-defy-death" }, when: "успешный спасбросок от смерти или стабилизация «уходом за умирающим»", dice: { expr: "1к8 + {max(1, mod.con)}", kind: "heal", label: "Отринув смерть" }, stats: [{ label: "лечение", value: "1к8 + {max(1, mod.con)}" }], summary: "Вы восстанавливаете хиты." },
  "undying-undying-nature": { economy: "passive", summary: "Не нужны воздух, еда, питьё и сон; стареете в 10 раз медленнее и не поддаётесь магическому старению." },
  "undying-indestructible-life": { economy: "bonus", cost: { res: "undying-indestructible-life" }, dice: { expr: "1к8 + {clevel}", kind: "heal", label: "Нерушимая жизнь" }, stats: [{ label: "лечение", value: "1к8 + {clevel}" }], summary: "Восстанавливаете хиты; приложенная отрубленная часть тела прирастает." },

  // ---------------- warlock: Hexblade ----------------
  "hexblade-expanded-spell-list": { economy: "passive", summary: "В список заклинаний колдуна добавляются заклинания покровителя." },
  "hexblade-hexblades-curse": {
    economy: "bonus",
    cost: { res: "hexblade-hexblades-curse" },
    range: "30 фт",
    duration: "1 минута",
    stats: [{ label: "урон", value: "+{prof}" }, { label: "крит", value: "19–20" }, { label: "лечение", value: "{max(1, clevel + mod.cha)}" }],
    summary: "Проклятая цель получает от вас больше урона, ваши атаки по ней критуют на 19–20. Если она умрёт, вы восстановите хиты.",
  },
  "hexblade-hex-warrior": { economy: "passive", summary: "Средние доспехи, щиты и воинское оружие. После продолжительного отдыха одно недвуручное оружие атакует через Харизму." },
  "hexblade-accursed-specter": { economy: "none", cost: { res: "hexblade-accursed-specter" }, when: "вы убили гуманоида", stats: [{ label: "врем. хиты", value: "{floor(clevel / 2)}" }, { label: "к атаке", value: "+{max(0, mod.cha)}" }], summary: "Его дух поднимается спектром и служит вам до конца следующего продолжительного отдыха." },
  "hexblade-armor-of-hexes": { economy: "reaction", when: "по вам попала цель вашего Проклятия", dice: { expr: "1к6", kind: "check", label: "Проклятый доспех" }, summary: "Бросаете к6: на 4+ атака промахивается." },
  "hexblade-master-of-hexes": { economy: "none", when: "проклятая цель умерла", range: "30 фт", summary: "Переносите проклятие на другое видимое существо, но не восстанавливаете хиты." },

  // ---------------- warlock: Celestial ----------------
  "celestial-expanded-spell-list": { economy: "passive", summary: "В список заклинаний колдуна добавляются заклинания покровителя." },
  "celestial-bonus-cantrips": { economy: "passive", summary: "Заговоры «свет» и «священное пламя», не в счёт известных." },
  "celestial-healing-light": {
    economy: "bonus",
    cost: { res: "celestial-healing-light", n: 1, label: "1–{max(1, mod.cha)} к6" },
    range: "60 фт",
    dice: { expr: "{max(1, mod.cha)}к6", kind: "heal", label: "Лечащий свет (максимум кубов)" },
    stats: [{ label: "кубов за раз", value: "{max(1, mod.cha)}" }, { label: "запас", value: "{1 + clevel}к6" }],
    summary: "Лечите видимое существо на сумму потраченных к6.",
  },
  "celestial-radiant-soul": { economy: "passive", stats: [{ label: "к урону", value: "+{mod.cha}" }], summary: "Сопротивление излучению. Модификатор Харизмы добавляется к одному броску урона излучением или огнём от заклинания." },
  "celestial-celestial-resilience": { economy: "passive", when: "после короткого или продолжительного отдыха", stats: [{ label: "вам", value: "{clevel + mod.cha}" }, { label: "до 5 существ", value: "{floor(clevel / 2) + mod.cha}" }], summary: "Вы и выбранные существа получаете временные хиты." },
  "celestial-searing-vengeance": {
    economy: "none",
    cost: { res: "celestial-searing-vengeance" },
    when: "в начале хода вы должны сделать спасбросок от смерти",
    area: "30 фт",
    dice: { expr: "2к8 + {mod.cha}", kind: "damage", type: "излучение", label: "Жгучее возмездие" },
    stats: [{ label: "урон", value: "2к8 + {mod.cha}" }],
    summary: "Восстанавливаете половину максимума хитов и можете встать. Выбранные существа рядом получают урон излучением и слепнут до конца хода.",
  },

  // ---------------- warlock: XGE invocations ----------------
  "aspect-of-the-moon": { economy: "passive", summary: "Вам не нужен сон, вас нельзя усыпить; продолжительный отдых — 8 часов лёгкой деятельности." },
  "relentless-hex": { economy: "bonus", range: "30 фт", summary: "Телепортируетесь в место в 5 фт от видимой цели вашего сглаза или проклятия." },
  "maddening-hex": { economy: "bonus", range: "30 фт", dice: { expr: "{max(1, mod.cha)}", kind: "damage", type: "психический", label: "Безумное проклятие" }, stats: [{ label: "урон", value: "{max(1, mod.cha)}" }], summary: "Проклятая цель и выбранные существа в 5 фт от неё получают психический урон." },
  "tomb-of-levistus": {
    economy: "reaction",
    cost: { res: "tomb-of-levistus" },
    when: "вы получаете урон",
    duration: "до конца следующего хода",
    dice: { expr: "{10 * clevel}", kind: "temp", label: "Гробница Левистуса" },
    stats: [{ label: "врем. хиты", value: "{10 * clevel}" }],
    summary: "Лёд даёт временные хиты против этого урона, но до таяния у вас уязвимость к огню, скорость 0 и недееспособность.",
  },
  "gift-of-the-ever-living-ones": { economy: "passive", summary: "Пока фамильяр в 100 фт, кубы восстановления хитов считаются выпавшими на максимум." },
  "gift-of-the-depths": { economy: "passive", summary: "Дыхание под водой, скорость плавания равна ходьбе. Раз на продолжительный отдых — дыхание под водой без ячейки." },
  "lance-of-lethargy": { economy: "none", perTurn: 1, when: "вы попали мистическим зарядом", summary: "Скорость цели −10 фт до конца вашего следующего хода." },
  "eldritch-smite": {
    economy: "none",
    cost: { slot: 1, label: "ячейка колдуна" },
    perTurn: 1,
    on: "hit-weapon",
    when: "вы попали оружием договора",
    stats: [{ label: "урон", value: "1к8 + 1к8 за ур. ячейки" }],
    summary: "Дополнительный урон; цель Огромная или меньше может быть сбита с ног.",
  },
  "cloak-of-flies": { economy: "bonus", cost: { res: "cloak-of-flies" }, area: "5 фт", stats: [{ label: "урон ядом", value: "{max(0, mod.cha)}" }], summary: "Аура мух: преимущество на Запугивание, помеха на другие проверки Харизмы; начавшие ход в ней получают урон ядом." },
  "tricksters-escape": { economy: "action", summary: "Раз на продолжительный отдых накладываете на себя свободу перемещения без ячейки." },
  "ghostly-gaze": { economy: "action", cost: { res: "ghostly-gaze" }, range: "30 фт", duration: "1 минута, концентрация", summary: "Видите сквозь твёрдые объекты и в темноте." },
  "shroud-of-shadow": { economy: "action", summary: "Невидимость без ячейки, сколько угодно раз." },
  "improved-pact-weapon": { economy: "passive", stats: [{ label: "атака и урон", value: "+1" }], summary: "Оружие договора — фокусировка; немагическое получает +1. Можно призвать лук или арбалет." },
  "grasp-of-hadar": { economy: "none", perTurn: 1, when: "вы попали мистическим зарядом", summary: "Подтягиваете цель на 10 фт к себе." },

  // ---------------- wizard: War Magic ----------------
  "war-magic-arcane-deflection": { economy: "reaction", when: "по вам попали или вы провалили спасбросок", stats: [{ label: "КД", value: "+2" }, { label: "спасбросок", value: "+4" }], summary: "Бонус против этой атаки или к спасброску. До конца следующего хода — только заговоры." },
  "war-magic-tactical-wit": { economy: "passive", stats: [{ label: "инициатива", value: "+{mod.int}" }], summary: "Интеллект добавляется к инициативе." },
  "war-magic-power-surge": {
    economy: "none",
    cost: { res: "war-magic-power-surge" },
    perTurn: 1,
    when: "вы наносите урон заклинанием волшебника",
    dice: { expr: "{floor(clevel / 2)}", kind: "damage", type: "силовое поле", label: "Всплеск мощи" },
    stats: [{ label: "урон", value: "{floor(clevel / 2)}" }],
    summary: "Дополнительный урон силовым полем. Новые всплески дают отмена заклинания и короткий отдых с пустым запасом.",
  },
  "war-magic-durable-magic": { economy: "passive", stats: [{ label: "КД", value: "+2" }, { label: "спасброски", value: "+2" }], summary: "Пока вы концентрируетесь на заклинании." },
  "war-magic-deflecting-shroud": { economy: "none", when: "вы применяете Магическое отражение", range: "60 фт", dice: { expr: "{floor(clevel / 2)}", kind: "damage", type: "силовое поле", label: "Отражающий покров" }, stats: [{ label: "урон", value: "{floor(clevel / 2)}" }, { label: "целей", value: "до 3" }], summary: "Существа по вашему выбору получают урон силовым полем." },
};
