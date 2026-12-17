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
  "battlerager-spiked-retribution": { economy: "passive", when: "в ярости, дееспособны и в шипованном доспехе", stats: [{ label: "урон", value: "3" }], summary: "Существо в 5 фт, попавшее по вам рукопашной атакой, получает 3 колющего урона." },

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
    when: "в ярости вы прошли не менее 20 фт по прямой к существу размера Большой или меньше и атакуете его рукопашным оружием",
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
      summary: "Аура радиусом 10 фт не проходит сквозь полное укрытие. Все остальные существа в ней получают урон огнём. Среду можно сменить при получении уровня варвара.",
    },
    {
      name: "Аура бури: море",
      economy: "bonus",
      when: "при входе в ярость, затем бонусным действием каждый ход",
      area: "10 фт",
      save: { ability: "dex", dc: STORM_DC, effect: "успех: половина урона" },
      dice: { expr: "{1 + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}к6", kind: "damage", type: "электричество", label: "Аура бури: море" },
      stats: [{ label: "Сл", value: `{${STORM_DC}}` }, { label: "урон", value: "{1 + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}к6" }],
      summary: "Аура радиусом 10 фт не проходит сквозь полное укрытие. Одно другое видимое существо в ней получает урон электричеством при провале спасброска Ловкости, при успехе — половину. Среду можно сменить при получении уровня варвара.",
    },
    {
      name: "Аура бури: тундра",
      economy: "bonus",
      when: "при входе в ярость, затем бонусным действием каждый ход",
      area: "10 фт",
      dice: { expr: "{2 + (clevel >= 5) + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}", kind: "temp", label: "Аура бури: тундра" },
      stats: [{ label: "врем. хиты", value: "{2 + (clevel >= 5) + (clevel >= 10) + (clevel >= 15) + (clevel >= 20)}" }],
      summary: "Аура радиусом 10 фт не проходит сквозь полное укрытие. Выбранные вами существа в ней получают временные хиты. Среду можно сменить при получении уровня варвара.",
    },
  ],
  "storm-herald-storm-soul": { economy: "passive", summary: "Пустыня: сопротивление огню, иммунитет к сильной жаре, действием поджигаете горючий предмет, который никто не носит и не держит. Море: сопротивление электричеству, дыхание под водой, плавание 30 фт. Тундра: сопротивление холоду, иммунитет к сильному холоду, действием превращаете воду касанием в ледяной куб с ребром 5 фт на 1 минуту, если в кубе нет существа. Действует и без ауры." },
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
      save: { ability: "str", dc: STORM_DC, effect: "провал: скорость 0 до начала вашего следующего хода" },
      stats: [{ label: "Сл", value: `{${STORM_DC}}` }],
      summary: "Одно видимое существо в ауре совершает спасбросок Силы, иначе его скорость 0 до начала вашего следующего хода.",
    },
  ],

  // ---------------- barbarian: Ancestral Guardian ----------------
  "ancestral-guardian-ancestral-protectors": { economy: "passive", when: "в ярости, первое попадание атакой на вашем ходу", duration: "до начала вашего следующего хода или конца ярости", summary: "Цель атакует всех, кроме вас, с помехой, а тот, по кому она попадёт, получает сопротивление урону этой атаки." },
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
  "zealot-warrior-of-the-gods": { economy: "passive", summary: "Если единственная задача заклинания — вернуть вас к жизни, причём вы не становитесь нежитью, заклинателю не нужны материальные компоненты." },
  "zealot-fanatical-focus": { economy: "none", when: "в ярости вы провалили спасбросок, раз за ярость", summary: "Перебрасываете спасбросок и берёте новый результат." },
  "zealot-zealous-presence": { economy: "bonus", cost: { res: "zealot-zealous-presence" }, range: "60 фт", duration: "до начала вашего следующего хода", stats: [{ label: "целей", value: "до 10" }], summary: "До десяти выбранных вами существ, которые вас слышат, получают преимущество на броски атаки и спасброски. Восстанавливается после продолжительного отдыха." },
  "zealot-rage-beyond-death": { economy: "passive", summary: "В ярости 0 хитов не лишает вас сознания. Спасброски от смерти и урон при 0 хитов работают как обычно. Если вы должны умереть, смерть откладывается до конца ярости и наступает только при 0 хитов." },

  // ---------------- bard: Swords ----------------
  "swords-bonus-proficiencies": { economy: "passive", summary: "Владение средними доспехами и скимитаром. Простое или воинское рукопашное оружие, которым вы владеете, служит фокусировкой для заклинаний барда." },
  "swords-fighting-style": { economy: "passive", summary: "Один стиль на выбор: «Дуэлянт» (+2 к урону рукопашным оружием в одной руке, если у вас нет другого оружия) или «Сражение двумя оружиями» (модификатор характеристики к урону второй атаки). Нельзя выбрать один стиль дважды." },
  "swords-blade-flourish": [
    { economy: "passive", when: "вы совершаете действие Атака в свой ход", stats: [{ label: "скорость", value: "+10 фт" }], summary: "До конца хода ваша скорость больше." },
    {
      name: "Цветение клинков",
      economy: "none",
      cost: { res: "bardic-inspiration" },
      perTurn: 1,
      on: "hit-weapon",
      when: "в свой ход вы попали атакой оружием в рамках действия Атака",
      dice: { expr: "1к{cs.bard.bardic_inspiration_die}", kind: "damage", label: "Цветение клинков" },
      stats: [{ label: "урон", value: "1к{cs.bard.bardic_inspiration_die}" }],
      summary: "Добавляете кость вдохновения к урону. Оборонительное: столько же к КД до начала следующего хода. Режущее: столько же урона ещё одному выбранному существу в 5 фт от вас. Мобильное: можете оттолкнуть цель на 5 фт плюс результат кости в футах, затем реакцией пройти не дальше своей скорости в свободное место в 5 фт от цели.",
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
    summary: "Гуманоиды, смотревшие или слушавшие всё выступление, при провале восхваляют вас и мешают врагам, избегая насилия, если и так не готовы драться за вас. Чары спадают от урона по цели, вашей атаки по ней либо если цель видит, как вы атакуете или раните её союзника. При успехе цель не узнаёт о попытке.",
  },
  "glamour-mantle-of-majesty": { economy: "bonus", cost: { res: "glamour-mantle-of-majesty" }, duration: "1 минута, концентрация", summary: "Накладываете «Приказ» без ячейки и затем каждый ход бонусным действием снова. Очарованные вами автоматически проваливают спасбросок от него." },
  "glamour-unbreakable-majesty": {
    economy: "bonus",
    cost: { res: "glamour-unbreakable-majesty" },
    duration: "1 минута или до недееспособности",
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
    summary: "При провале гуманоид испуган до конца срока, атаки по нему, получения им урона либо пока он не увидит, как атакуют или ранят его союзника. При успехе он не узнаёт о попытке.",
  },
  "whispers-mantle-of-whispers": [
    { economy: "reaction", cost: { res: "whispers-mantle-of-whispers" }, when: "гуманоид умирает в 30 фт от вас", summary: "Ловите его тень и храните до конца короткого или продолжительного отдыха." },
    {
      name: "Мантия шёпотов: облик",
      economy: "action",
      duration: "1 час",
      stats: [{ label: "Обман", value: "+5" }],
      summary: "Надеваете пойманную тень: выглядите как умерший при жизни и знаете общие сведения о нём, кроме секретов. Можете снять облик бонусным действием. Разоблачение — Проницательность против вашего Обмана с +5.",
    },
  ],
  "whispers-shadow-lore": {
    economy: "action",
    cost: { res: "whispers-shadow-lore" },
    range: "30 фт",
    duration: "8 часов",
    save: { ability: "wis", dc: CHA_DC, effect: "провал: очарован вами" },
    stats: [{ label: "Сл", value: `{${CHA_DC}}` }],
    summary: "Цель должна слышать вас и понимать общий язык. При провале она верит, что вы знаете её худший секрет, и выполняет команды, но не рискует жизнью и не сражается за вас, если и так не склонна. Чары спадают, если вы или союзник атакуете или раните её либо вынуждаете сделать спасбросок. Затем цель не помнит причину страха.",
  },

  // ---------------- cleric: Arcana (SCAG) ----------------
  "arcana-arcane-initiate": { economy: "passive", summary: "Владение Магией и два заговора волшебника, которые для вас — заговоры жреца." },
  "arcana-channel-divinity-arcane-abjuration": {
    economy: "action",
    cost: { res: "channel-divinity" },
    range: "30 фт",
    duration: "1 минута или до получения урона",
    save: { ability: "wis", dc: CLERIC_DC, effect: "провал: изгнано" },
    stats: [{ label: "Сл", value: `{${CLERIC_DC}}` }],
    summary: "Небожитель, элементаль, фея или исчадие должны видеть и слышать вас. При провале цель удаляется, добровольно не приближается ближе 30 фт, не реагирует, может лишь совершить Рывок, освободиться от препятствия движению или Уклоняться, если бежать некуда. С 5 уровня цель вне родного плана изгоняется туда без концентрации, если её ПО не выше порога: 5 уровень — 1/2, 8 — 1, 11 — 2, 14 — 3, 17 — 4.",
  },
  "arcana-spell-breaker": { economy: "none", when: "вы лечите союзника заклинанием 1+ уровня", summary: "Заодно развеиваете на нём одно заклинание не выше уровня ячейки лечащего." },
  "arcana-potent-spellcasting": { economy: "passive", stats: [{ label: "урон заговоров", value: "+{mod.wis}" }], summary: "Модификатор Мудрости добавляется к урону заговоров жреца." },
  "arcana-arcane-mastery": { economy: "passive", summary: "По одному заклинанию волшебника 6–9 уровней становятся доменными: всегда подготовлены и считаются заклинаниями жреца." },

  // ---------------- cleric: Forge ----------------
  "forge-bonus-proficiencies": { economy: "passive", summary: "Владение тяжёлыми доспехами и инструментами кузнеца." },
  "forge-blessing-of-the-forge": { economy: "none", cost: { res: "forge-blessing-of-the-forge" }, when: "в конце продолжительного отдыха", stats: [{ label: "бонус", value: "+1" }], summary: "Прикосновением делаете немагический доспех или простое либо воинское оружие магическим: +1 к КД доспеха либо +1 к атаке и урону оружием. До конца следующего продолжительного отдыха или вашей смерти." },
  "forge-channel-divinity-artisans-blessing": { economy: "none", cost: { res: "channel-divinity" }, duration: "ритуал 1 час", stats: [{ label: "стоимость", value: "до 100 зм" }], summary: "Создаёте в свободном месте на поверхности в 5 фт немагический предмет с металлом, сплавляя металл на ту же сумму, в том числе монеты. Можно изготовить десять боеприпасов или скопировать имеющийся немагический предмет с металлом." },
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
  "grave-circle-of-mortality": { economy: "passive", summary: "Лечение заклинанием существа с 0 хитов — максимум на каждом кубе. «Уход за умирающим» не входит в лимит известных заговоров жреца, накладывается бонусным действием на 30 фт." },
  "grave-eyes-of-the-grave": { economy: "action", cost: { res: "grave-eyes-of-the-grave" }, range: "60 фт", duration: "до конца следующего хода", summary: "Вы знаете только местоположение нежити в пределах 60 фт, если она не за полным укрытием и не защищена от прорицания." },
  "grave-channel-divinity-path-to-the-grave": { economy: "action", cost: { res: "channel-divinity" }, range: "30 фт", duration: "до конца следующего хода", summary: "Проклинаете видимое существо: к урону первой попавшей по нему атаки вашей или союзника оно уязвимо, и проклятие снимается." },
  "grave-sentinel-at-deaths-door": { economy: "reaction", cost: { res: "grave-sentinel-at-deaths-door" }, when: "критическое попадание по вам или видимому существу в 30 фт", summary: "Критическое попадание становится обычным. Все эффекты критического удара отменяются." },
  "grave-potent-spellcasting": { economy: "passive", stats: [{ label: "урон заговоров", value: "+{mod.wis}" }], summary: "Модификатор Мудрости добавляется к урону заговоров жреца." },
  "grave-keeper-of-souls": { economy: "none", when: "вы дееспособны и видимый враг умирает в 60 фт; раз до начала вашего следующего хода", range: "60 фт", summary: "Вы или выбранное существо восстанавливаете хиты по числу Костей Хитов умершего врага." },

  // ---------------- druid: Shepherd ----------------
  "shepherd-speech-of-the-woods": { economy: "passive", summary: "Вы знаете сильван. Звери понимают вашу речь, а вы — их звуки и движения. Звери не понимают сложных идей и не становятся дружелюбными, но дружелюбный зверь может рассказать, что недавно видел и слышал." },
  "shepherd-spirit-totem": [
    {
      economy: "bonus",
      cost: { res: "shepherd-spirit-totem" },
      range: "60 фт",
      area: "30 фт",
      duration: "1 минута или до недееспособности",
      dice: { expr: "{5 + clevel}", kind: "temp", label: "Дух медведя" },
      stats: [{ label: "медведь: врем. хиты", value: "{5 + clevel}" }, { label: "единорог: лечение", value: "+{clevel}" }],
      summary: "Призываете духа в видимой точке, аура — радиус 30 фт. Дух не существо и не предмет. Бонусным действием его можно переместить до 60 фт в видимую точку. Медведь: выбранные в ауре получают временные хиты при появлении духа, вы и союзники в ней — преимущество на проверки и спасброски Силы. Ястреб: вы и союзники в ауре получаете преимущество на проверки Внимательности. Единорог: вы и союзники в ауре получаете преимущество на поиск существ в ней, а ваше лечащее заклинание с затратой ячейки восстанавливает выбранным в ауре хиты по вашему уровню друида.",
    },
    { name: "Дух ястреба: преимущество", economy: "reaction", when: "кто-то атакует цель в ауре духа ястреба", summary: "Этот бросок атаки совершается с преимуществом." },
  ],
  "shepherd-mighty-summoner": { economy: "passive", summary: "Вызванные или созданные вашими заклинаниями звери и феи получают +2 хита за Кость Хитов. Их природное оружие считается магическим для преодоления сопротивления и иммунитета к немагическим атакам." },
  "shepherd-guardian-spirit": { economy: "passive", stats: [{ label: "лечение", value: "{floor(clevel / 2)}" }], summary: "Зверь или фея, появившиеся от вашего заклинания и завершившие ход в ауре Тотема духов, восстанавливают хиты." },
  "shepherd-faithful-summons": { economy: "none", cost: { res: "shepherd-faithful-summons" }, when: "ваши хиты падают до 0 или вы против воли недееспособны", duration: "1 час или до отмены без действия", summary: "«Призыв животных» как ячейкой 9 уровня без концентрации: четыре выбранных зверя с ПО не выше 2 появляются в 20 фт. Если приказов нет, они защищают вас и нападают на врагов." },

  // ---------------- druid: Dreams ----------------
  "dreams-balm-of-the-summer-court": {
    economy: "bonus",
    cost: { res: "dreams-balm-of-the-summer-court", n: 1, label: "1 к6 кнопкой; вручную до {floor(clevel / 2)} к6" },
    range: "120 фт",
    dice: { expr: "1к6", kind: "heal", label: "Утешение Летнего Двора (1 кость)" },
    stats: [{ label: "костей за раз", value: "{floor(clevel / 2)}" }, { label: "запас", value: "{clevel}к6" }],
    summary: "Выберите видимое существо. Оно восстанавливает хиты по сумме выпавшего и получает 1 временный хит за каждую потраченную кость. Кнопка тратит и бросает одну кость. Для лечения несколькими костями бросьте и спишите их вручную. Кости восстанавливаются после продолжительного отдыха.",
  },
  "dreams-hearth-of-moonlight-and-shadow": { economy: "none", when: "в начале короткого или продолжительного отдыха", area: "30 фт", stats: [{ label: "Скрытность, Внимательность", value: "+5" }], summary: "Невидимая сфера не проходит через полное укрытие. Вы и союзники внутри получаете +5 к Скрытности и Внимательности, а свет открытого огня не виден снаружи. Сфера исчезает в конце отдыха или когда вы покидаете её." },
  "dreams-hidden-paths": [
    { economy: "bonus", cost: { res: "dreams-hidden-paths" }, range: "60 фт", summary: "Телепортируетесь в видимое свободное место." },
    { name: "Скрытые пути: союзник", economy: "action", cost: { res: "dreams-hidden-paths" }, range: "касание, 30 фт", summary: "Телепортируете согласное существо, которого касаетесь, в видимое свободное место." },
  ],
  "dreams-walker-in-dreams": { economy: "none", cost: { res: "dreams-walker-in-dreams" }, when: "после короткого отдыха", summary: "Без ячейки и материальных компонентов наложите «Вещий сон» (вы — посыльный), «Наблюдение» или «Круг телепортации». Круг ведёт к месту последнего продолжительного отдыха на этом плане. Если вы здесь так не отдыхали, круг не срабатывает и использование сохраняется." },

  // ---------------- fighter: Purple Dragon Knight (SCAG) ----------------
  "purple-dragon-knight-rallying-cry": { economy: "none", when: "вы применяете Второе дыхание", range: "60 фт", stats: [{ label: "лечение", value: "{clevel}" }, { label: "союзников", value: "до 3" }], summary: "Союзники, которые видят и слышат вас, восстанавливают хиты." },
  "purple-dragon-knight-royal-envoy": { economy: "passive", summary: "Владение Убеждением. Если оно уже есть, выберите Уход за животными, Проницательность, Запугивание или Выступление. Бонус мастерства удваивается для проверок Убеждения независимо от выбора." },
  "purple-dragon-knight-inspiring-surge": { economy: "none", when: "вы используете Всплеск действий", range: "60 фт", stats: [{ label: "союзников", value: "{1 + (clevel >= 18)}" }], summary: "Союзник, видящий и слышащий вас, реакцией совершает одну атаку оружием." },
  "purple-dragon-knight-bulwark": { economy: "none", when: "вы дееспособны и тратите Упорного на спасбросок Интеллекта, Мудрости или Харизмы", range: "60 фт", summary: "Выбранный союзник, который видит или слышит вас и провалил спасбросок против того же эффекта, может перебросить его и обязан принять новый результат." },

  // ---------------- fighter: Cavalier ----------------
  "cavalier-bonus-proficiency": { economy: "passive", summary: "Владение одним навыком на выбор: Уход за животными, История, Проницательность, Выступление или Убеждение. Вместо навыка можно выучить один язык на выбор." },
  "cavalier-born-to-the-saddle": { economy: "passive", summary: "Преимущество на спасброски от падения с ездового животного. Если падаете и дееспособны, приземляетесь на ноги в пределах 10 фт. Сесть или слезть — 5 фт движения." },
  "cavalier-unwavering-mark": [
    { economy: "none", on: "hit-melee-weapon", when: "вы попали рукопашной атакой оружием", duration: "до конца вашего следующего хода", summary: "Помечаете цель: пока она в 5 фт от вас, атакует всех, кроме вас, с помехой. Метка спадает, если вы недееспособны, мертвы или цель пометил кто-то другой." },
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
  "cavalier-hold-the-line": { economy: "reaction", when: "враг перемещается на 5 фт или больше в вашей досягаемости", summary: "Одна атака по возможности. При попадании атакой по возможности скорость цели становится 0 до конца текущего хода." },
  "cavalier-ferocious-charger": {
    economy: "none",
    perTurn: 1,
    on: "hit",
    when: "вы прошли не менее 10 фт по прямой к существу и попали по нему атакой, верхом или пешком",
    save: { ability: "str", dc: "8 + prof + mod.str", effect: "провал: сбито с ног" },
    stats: [{ label: "Сл", value: "{8 + prof + mod.str}" }],
    summary: "Цель совершает спасбросок Силы или сбита с ног.",
  },
  "cavalier-vigilant-defender": { economy: "reaction", when: "ход другого существа; не в тот ход, когда потрачена обычная реакция", summary: "Особая реакция раз в ход каждого существа — только для атаки по возможности." },

  // ---------------- fighter: Arcane Archer ----------------
  "arcane-archer-arcane-archer-lore": { economy: "passive", summary: "Владение Магией или Природой и заговор «Фокусы» или «Искусство друидов». Базовая характеристика заклинания — Интеллект." },
  "arcane-archer-arcane-shot": { economy: "passive", stats: [{ label: "Сл выстрелов", value: `{${SHOT_DC}}` }, { label: "вариантов", value: "{2 + (clevel >= 7) + (clevel >= 10) + (clevel >= 15) + (clevel >= 18)}" }], summary: "Раз в ход в действии Атака применяете к стреле из короткого или длинного лука один известный вариант. Решаете после попадания, кроме вариантов без броска атаки. Два использования, восстановление после короткого или продолжительного отдыха. На 18 уровне варианты усиливаются." },
  "arcane-archer-magic-arrow": { economy: "passive", summary: "Стрелу из короткого или длинного лука можно сделать магической для преодоления сопротивления и иммунитета к немагическим атакам. Чары спадают после попадания или промаха." },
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
    summary: "Психический урон. При провале цель очарована выбранным союзником в 30 фт от неё до начала вашего следующего хода, либо пока союзник не атакует, не ранит её или не вынудит сделать спасбросок.",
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
    duration: "1 минута, до снятия или до повторного применения этой стрелы",
    dice: { expr: SHOT_DICE, kind: "damage", type: "яд", label: "Сжимающая стрела" },
    stats: [{ label: "урон", value: SHOT_DICE }, { label: "Сл Атлетики", value: `{${SHOT_DC}}` }],
    summary: "Урон ядом, скорость цели −10 фт. В свой ход при первом перемещении хотя бы на 1 фт без телепортации она получает столько же рубящего урона. Цель или существо, которое до неё дотягивается, может снять заросли действием и успешной проверкой Атлетики.",
  },
  "arcane-shot-piercing-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    area: "линия 30 × 1 фт",
    save: { ability: "dex", dc: SHOT_DC, effect: "успех: половина урона" },
    dice: { expr: "{1 + (clevel >= 18)}к6", kind: "damage", type: "колющий", label: "Пронзающая стрела" },
    stats: [{ label: "Сл", value: `{${SHOT_DC}}` }, { label: "доп. урон", value: "{1 + (clevel >= 18)}к6" }],
    summary: "Без броска атаки: стрела проходит сквозь предметы и игнорирует укрытия. Каждое существо на линии при провале спасброска получает урон стрелы плюс колющий, при успехе — половину.",
  },
  "arcane-shot-seeking-arrow": {
    economy: "none",
    cost: { res: "arcane-archer-arcane-shot" },
    perTurn: 1,
    save: { ability: "dex", dc: SHOT_DC, effect: "успех: половина урона" },
    dice: { expr: "{1 + (clevel >= 18)}к6", kind: "damage", type: "силовое поле", label: "Ищущая стрела" },
    stats: [{ label: "Сл", value: `{${SHOT_DC}}` }, { label: "доп. урон", value: "{1 + (clevel >= 18)}к6" }],
    summary: "Без броска атаки: стрела огибает углы к существу, которое вы видели за последнюю минуту, игнорируя укрытие на половину и на три четверти. Если цель вне дальности оружия или пути нет, стрела исчезает. При провале — урон стрелы плюс силовое поле, и вы узнаёте местоположение цели. При успехе — половина урона, её местоположение остаётся неизвестным.",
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
  "samurai-bonus-proficiency": { economy: "passive", summary: "Владение одним навыком на выбор: История, Проницательность, Выступление или Убеждение. Вместо навыка можно выучить один язык на выбор." },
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
  "samurai-rapid-strike": { economy: "none", perTurn: 1, attacks: 1, when: "на своём ходу вы атакуете с преимуществом", summary: "Отказываетесь от преимущества и в рамках того же действия совершаете ещё одну атаку оружием по той же цели." },
  "samurai-strength-before-death": { economy: "reaction", cost: { res: "samurai-strength-before-death" }, when: "урон опустил ваши хиты до 0, но не убил", summary: "Прерываете текущий ход и сразу совершаете дополнительный. Получение урона при 0 хитов в этот ход даёт провал спасброска от смерти, а три провала приводят к смерти. Если к концу дополнительного хода у вас 0 хитов, вы теряете сознание." },

  // ---------------- monk: Long Death (SCAG) ----------------
  "long-death-touch-of-death": { economy: "none", when: "вы опустили до 0 хиты существа в 5 фт", dice: { expr: "{max(1, mod.wis + clevel)}", kind: "temp", label: "Касание смерти" }, stats: [{ label: "врем. хиты", value: "{max(1, mod.wis + clevel)}" }], summary: "Вы получаете временные хиты." },
  "long-death-hour-of-reaping": { economy: "action", area: "30 фт", save: { ability: "wis", dc: KI_DC, effect: "провал: испуган до конца вашего следующего хода" }, stats: [{ label: "Сл", value: `{${KI_DC}}` }], summary: "Каждое существо, которое вас видит, совершает спасбросок Мудрости или испугано." },
  "long-death-mastery-of-death": { economy: "none", cost: { res: "ki", n: 1 }, when: "ваши хиты опускаются до 0", summary: "Вместо этого у вас остаётся 1 хит." },
  "long-death-touch-of-the-long-death": {
    economy: "action",
    cost: { res: "ki", n: 1, label: "1 ци кнопкой; вручную до 10 ци" },
    range: "5 фт",
    save: { ability: "con", dc: KI_DC, effect: "успех: половина урона" },
    stats: [{ label: "Сл", value: `{${KI_DC}}` }, { label: "урон", value: "2к10 за ци" }],
    summary: "Касаетесь существа, тратите 1–10 ци и бросаете по 2к10 за каждое потраченное очко. При провале спасброска Телосложения цель получает некротический урон, при успехе — половину. Кнопка тратит 1 ци. При большей трате добавьте разницу вручную в ресурсах.",
  },

  // ---------------- monk: Kensei ----------------
  "kensei-path-of-the-kensei": [
    { economy: "passive", stats: [{ label: "ловкое парирование", value: "+2 КД" }], summary: "Выберите одно рукопашное и одно дальнобойное простое или воинское оружие без свойств «тяжёлое» и «особое». Длинный лук тоже подходит. Вы владеете выбранным оружием, и оно считается монашеским. На 6, 11 и 17 уровнях можно выбрать ещё по одному виду оружия кенсэя. Безоружный удар в действии Атака на своём ходу даёт +2 к КД до начала следующего хода, пока вы держите рукопашное оружие кенсэя и дееспособны. Выберите владение набором каллиграфа или художника." },
    { name: "Выстрел кенсэя", economy: "bonus", duration: "до конца хода", dice: { expr: "1к4", kind: "damage", label: "Выстрел кенсэя" }, stats: [{ label: "доп. урон", value: "1к4" }], summary: "Дальнобойные попадания оружием кенсэя наносят дополнительный урон того же вида." },
  ],
  "kensei-one-with-the-blade": [
    { economy: "passive", summary: "Атаки оружием кенсэя считаются магическими для преодоления сопротивления и иммунитета к немагическим атакам и урону." },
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
  "kensei-sharpen-the-blade": { economy: "bonus", cost: { res: "ki", n: 1, label: "1 ци кнопкой; вручную до 3 ци" }, duration: "1 минута или до повторного применения", stats: [{ label: "атака и урон", value: "+1 за ци" }], summary: "Оружие кенсэя в руках получает +1 к атаке и урону за каждое потраченное очко ци, до 3. На магическое оружие с таким бонусом не действует. Кнопка тратит 1 ци. При большей трате добавьте разницу вручную в ресурсах." },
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
    { name: "Луч сияющего солнца: ещё два", economy: "bonus", cost: { res: "ki", n: 1 }, when: "вы использовали эту атаку в действии Атака в свой ход", summary: "Ещё две такие атаки бонусным действием." },
  ],
  "sun-soul-searing-arc-strike": { economy: "bonus", cost: { res: "ki", n: 2, label: "2 ци кнопкой; больше вручную" }, when: "сразу после действия Атака в свой ход", stats: [{ label: "макс. ци", value: "{floor(clevel / 2)}" }], summary: "Накладываете «Огненные ладони». Каждое дополнительное очко ци повышает уровень заклинания на 1. Кнопка тратит 2 ци. При усилении добавьте разницу вручную в ресурсах." },
  "sun-soul-searing-sunburst": {
    economy: "action",
    cost: { res: "ki", n: 0, label: "без ци кнопкой; усиление до 3 ци вручную" },
    range: "150 фт",
    area: "сфера 20 фт",
    save: { ability: "con", dc: KI_DC, effect: "провал: урон излучением" },
    dice: { expr: "2к6", kind: "damage", type: "излучение", label: "Пылающий солнечный взрыв" },
    stats: [{ label: "Сл", value: `{${KI_DC}}` }, { label: "урон", value: "2к6" }, { label: "за ци", value: "+2к6" }],
    summary: "Шар света взрывается. Провалившие спасбросок Телосложения получают урон, существа за непрозрачным полным укрытием спасбросок не делают. Кнопка бросает базовые 2к6. Можно потратить вручную до 3 ци и добавить по 2к6 за каждое очко.",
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
  "crown-champion-challenge": { economy: "bonus", cost: { res: "channel-divinity-paladin" }, range: "30 фт", save: { ability: "wis", dc: PALADIN_DC, effect: "провал: не может по своей воле отойти дальше 30 фт" }, stats: [{ label: "Сл", value: `{${PALADIN_DC}}` }], summary: "Выбранные существа, видящие вас, при провале не могут добровольно удалиться дальше 30 фт. Для цели эффект заканчивается, если она оказывается дальше 30 фт, становится недееспособной или умирает." },
  "crown-turn-the-tide": {
    economy: "bonus",
    cost: { res: "channel-divinity-paladin" },
    range: "30 фт",
    stats: [{ label: "лечение", value: "1к6 + {mod.cha}, итог не меньше 1" }],
    summary: "Выбранные существа, которые вас слышат и у которых меньше половины хитов, восстанавливают хиты.",
  },
  "crown-divine-allegiance": { economy: "reaction", when: "существо в 5 фт от вас получает урон", summary: "Принимаете этот урон на себя; его нельзя уменьшить или предотвратить." },
  "crown-unyielding-spirit": { economy: "passive", summary: "Преимущество на спасброски от паралича и ошеломления." },
  "crown-exalted-champion": { economy: "action", cost: { res: "crown-exalted-champion" }, duration: "1 час или до недееспособности либо смерти", summary: "Вы получаете сопротивление дробящему, колющему и рубящему урону от немагического оружия. Союзники получают преимущество на спасброски от смерти, вы и союзники в 30 фт — на спасброски Мудрости." },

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
  "redemption-emissary-of-redemption": { economy: "passive", summary: "Сопротивление всему урону от других существ. Существо, попавшее по вам атакой, получает урон излучением, равный половине нанесённого вам этой атакой урона. Если вы атакуете существо, накладываете на него заклинание или наносите ему урон иначе, чем этим умением, обе защиты против него отключаются до продолжительного отдыха." },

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
  "conquest-aura-of-conquest": { economy: "passive", area: "{10 + 20 * (clevel >= 18)} фт", stats: [{ label: "урон", value: "{floor(clevel / 2)}" }], summary: "Аура действует, пока вы дееспособны, и не проходит через полное укрытие. Испуганное вами существо в ауре имеет скорость 0 и в начале своего хода в ней получает психический урон." },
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
    summary: "Выбираете видимое существо. При следующем попадании по нему атакой оружием в этот ход весь урон становится уроном силовым полем, включая дополнительный урон.",
  },
  "horizon-walker-ethereal-step": { economy: "bonus", cost: { res: "horizon-walker-ethereal-step" }, duration: "до конца хода", summary: "Накладываете эфирность без ячейки." },
  "horizon-walker-distant-strike": { economy: "passive", when: "действие Атака", stats: [{ label: "телепорт", value: "10 фт" }], summary: "Перед каждой атакой можно телепортироваться в видимое свободное место в пределах 10 фт. Если в рамках действия атаковали двух разных существ, можно атаковать ещё и третье." },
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
  "monster-slayer-hunters-sense": { economy: "action", cost: { res: "monster-slayer-hunters-sense" }, range: "60 фт", summary: "Узнаёте иммунитеты, сопротивления и уязвимости видимого существа. Если цель защищена от прорицания, вы получаете ответ, будто у неё их нет." },
  "monster-slayer-slayers-prey": [
    { economy: "bonus", range: "60 фт", duration: "до короткого или продолжительного отдыха либо новой цели", summary: "Отмечаете видимое существо как добычу." },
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
  "mastermind-master-of-intrigue": { economy: "passive", summary: "Владение наборами для маскировки и фальсификации, одним игровым набором на выбор, два языка на выбор. Послушав существо не менее минуты, безошибочно подражаете его речи и акценту и можете сойти за носителя знакомого языка." },
  "mastermind-master-of-tactics": { economy: "bonus", range: "30 фт", summary: "Действие Помощь бонусным действием; помогая атаковать, цель может быть в 30 фт, если она вас видит или слышит." },
  "mastermind-insightful-manipulator": { economy: "passive", summary: "После не менее минуты наблюдения или общения вне боя узнаёте у Мастера, равен ли вам, превосходит или уступает вам собеседник по двум выбранным параметрам: Интеллект, Мудрость, Харизма, уровень класса при его наличии. Мастер может также сообщить часть предыстории или черту характера." },
  "mastermind-misdirection": { economy: "reaction", when: "вас атакуют, а существо в 5 фт даёт вам укрытие", summary: "Атака перенаправляется на это существо." },
  "mastermind-soul-of-deceit": { economy: "passive", summary: "Ваши мысли нельзя прочесть без согласия. Можно показать ложные мысли: ваш Обман против Проницательности читающего. По вашему выбору магия покажет, что вы говорите правду, и не может принудить к правде." },

  // ---------------- rogue: Scout ----------------
  "scout-skirmisher": { economy: "reaction", when: "враг заканчивает ход в 5 фт от вас", summary: "Перемещаетесь до половины скорости, не провоцируя атак." },
  "scout-survivalist": { economy: "passive", summary: "Владение Природой и Выживанием с удвоенным бонусом мастерства." },
  "scout-superior-mobility": { economy: "passive", stats: [{ label: "скорость", value: "+10 фт" }], summary: "Скорость, а также лазание и плавание, если есть, больше." },
  "scout-ambush-master": { economy: "passive", summary: "Преимущество на инициативу. Атаки других существ по первой цели, в которую вы попали в первом раунде, совершаются с преимуществом до начала вашего следующего хода." },
  "scout-sudden-strike": { economy: "bonus", when: "вы совершили действие Атака в свой ход", summary: "Ещё одна атака; к ней можно применить Скрытую атаку повторно, но не по той же цели." },

  // ---------------- rogue: Inquisitive ----------------
  "inquisitive-ear-for-deceit": { economy: "passive", stats: [{ label: "минимум к20", value: "8" }], summary: "В проверке Проницательности на ложь к20 ниже 8 считается 8." },
  "inquisitive-eye-for-detail": { economy: "bonus", summary: "Проверка Внимательности, чтобы заметить спрятанное существо или предмет, либо Анализа, чтобы найти или расшифровать улики." },
  "inquisitive-insightful-fighting": { economy: "bonus", duration: "1 минута или до успешного применения против другой цели", stats: [{ label: "проверка", value: "Проницательность" }], summary: "Проницательность против Обмана видимой дееспособной цели. При успехе можно применить Скрытую атаку по ней без преимущества, если нет помехи." },
  "inquisitive-steady-eye": { economy: "passive", summary: "Преимущество на Внимательность и Анализ, если за ход вы прошли не больше половины скорости." },
  "inquisitive-unerring-eye": { economy: "action", cost: { res: "inquisitive-unerring-eye" }, range: "30 фт", summary: "Если вы не ослеплены и не оглохли, ощущаете иллюзии, оборотней в чужом облике и другую магию обмана чувств. Узнаёте о наличии обмана без сведений о его природе и о том, что он скрывает." },
  "inquisitive-eye-for-weakness": { economy: "passive", stats: [{ label: "Скрытая атака", value: "+3к6" }], summary: "Скрытая атака по цели Проницательного боя сильнее." },

  // ---------------- sorcerer: Divine Soul ----------------
  "divine-soul-divine-magic": { economy: "passive", summary: "При изучении и замене заклинаний чародея можно выбирать заговоры и заклинания жреца с обычными ограничениями. Они считаются заклинаниями чародея. Дополнительное заклинание вне лимита известных: добро — «Лечение ран», зло — «Нанесение ран», закон — «Благословение», хаос — «Порча», нейтралитет — «Защита от добра и зла». Его можно заменить только заклинанием жреца." },
  "divine-soul-favored-by-the-gods": { economy: "none", cost: { res: "divine-soul-favored-by-the-gods" }, when: "вы провалили спасбросок или промахнулись атакой", dice: { expr: "2к4", kind: "check", label: "Любимчик богов" }, stats: [{ label: "бонус", value: "+2к4" }], summary: "Добавляете к результату, возможно меняя исход." },
  "divine-soul-empowered-healing": { economy: "none", cost: { res: "sorcery-points", n: 1 }, perTurn: 1, when: "вы дееспособны, а вы или союзник в 5 фт бросаете кубы лечения заклинанием", summary: "Перебрасываете любое число этих кубов один раз." },
  "divine-soul-otherworldly-wings": { economy: "bonus", stats: [{ label: "полёт", value: "30 фт" }], summary: "Выпускаете или убираете спектральные крылья. Они исчезают при недееспособности или смерти. Орлиные — для добра или закона, крылья летучей мыши — для зла или хаоса, стрекозы — для нейтралитета." },
  "divine-soul-unearthly-recovery": { economy: "bonus", cost: { res: "divine-soul-unearthly-recovery" }, when: "у вас меньше половины хитов", stats: [{ label: "лечение", value: "½ максимума" }], summary: "Восстанавливаете хиты, равные половине максимума." },

  // ---------------- sorcerer: Shadow Magic ----------------
  "shadow-magic-eyes-of-the-dark": [
    { economy: "passive", stats: [{ label: "тёмное зрение", value: "120 фт" }], summary: "Вы видите в темноте." },
    { name: "Глаза тьмы: тьма", economy: "action", cost: { res: "sorcery-points", n: 2 }, min: 3, summary: "Знаете «Тьму» сверх лимита известных заклинаний. Видите сквозь неё, только если наложили её за 2 очка чародейства. Для применения ячейкой используйте карточку заклинания." },
  ],
  "shadow-magic-strength-of-the-grave": { economy: "none", cost: { res: "shadow-magic-strength-of-the-grave" }, when: "урон опустил ваши хиты до 0 (не излучение и не крит)", stats: [{ label: "Сл · спас ХАР", value: "5 + урон" }], summary: "Спасбросок Харизмы: при успехе у вас остаётся 1 хит. Отмечайте применение только после успеха: тогда нужен продолжительный отдых." },
  "shadow-magic-hound-of-ill-omen": { economy: "bonus", cost: { res: "sorcery-points", n: 3 }, range: "120 фт", duration: "до 5 минут или до 0 хитов у гончей либо цели", stats: [{ label: "врем. хиты гончей", value: "{floor(clevel / 2)}" }], summary: "Место появления — свободное в 30 фт от видимой цели. Гончая использует параметры лютого волка, но она чудовище Среднего размера, получает временные хиты и бросает свою инициативу. Проходит сквозь существ и предметы как по труднопроходимой местности, получая 5 урона силовым полем, если заканчивает ход внутри предмета. В начале хода узнаёт положение цели и перестаёт быть для неё скрытой. Двигается только кратчайшим путём к цели и атакует только её, включая атаки по возможности. Пока она в 5 фт от цели, та совершает с помехой спасброски от ваших заклинаний." },
  "shadow-magic-shadow-walk": { economy: "bonus", when: "вы в тусклом свете или темноте", range: "120 фт", summary: "Телепортируетесь в видимое свободное место, тоже в тусклом свете или темноте." },
  "shadow-magic-umbral-form": { economy: "bonus", cost: { res: "sorcery-points", n: 6 }, duration: "1 минута", summary: "Сопротивление всему урону, кроме силового поля и излучения. Проходите сквозь существ и предметы как по труднопроходимой местности. Если заканчиваете ход внутри предмета, получаете 5 урона силовым полем. Форма исчезает, если вы недееспособны, умираете или отменяете её бонусным действием." },

  // ---------------- sorcerer: Storm Sorcery ----------------
  "storm-sorcery-wind-speaker": { economy: "passive", summary: "Вы знаете Первичный и понимаете его диалекты: акван, ауран, игнан, терран." },
  "storm-sorcery-tempestuous-magic": { economy: "bonus", when: "в свой ход непосредственно до или после наложения заклинания 1 уровня или выше", stats: [{ label: "полёт", value: "10 фт" }], summary: "Отлетаете, не провоцируя атак." },
  "storm-sorcery-heart-of-the-storm": { economy: "passive", area: "10 фт", stats: [{ label: "урон", value: "{floor(clevel / 2)}" }], summary: "Сопротивление электричеству и звуку. Когда вы начинаете накладывать заклинание 1 уровня или выше, наносящее такой урон, выбранные существа в области получают урон электричеством или звуком по вашему выбору." },
  "storm-sorcery-storm-guide": [
    { economy: "action", area: "сфера 20 фт", summary: "Прекращаете дождь вокруг себя; вернуть его — бонусным действием." },
    { name: "Управление штормом: ветер", economy: "bonus", area: "сфера 100 фт", summary: "Пока дует ветер, раз в раунд выбираете его направление вокруг себя до конца следующего хода. Скорость ветра не меняется." },
  ],
  "storm-sorcery-storms-fury": {
    economy: "reaction",
    when: "по вам попала рукопашная атака",
    save: { ability: "str", dc: CHA_DC, effect: "провал: отталкивается от вас по прямой на 20 фт" },
    dice: { expr: "{clevel}", kind: "damage", type: "электричество", label: "Ярость шторма" },
    stats: [{ label: "урон", value: "{clevel}" }, { label: "Сл", value: `{${CHA_DC}}` }],
    summary: "Атакующий получает урон электричеством и при провале спасброска Силы отлетает от вас.",
  },
  "storm-sorcery-wind-soul": [
    { economy: "passive", stats: [{ label: "полёт", value: "60 фт" }], summary: "Иммунитет к электричеству и звуку, магическая скорость полёта." },
    { name: "Душа ветра: раздать полёт", economy: "action", cost: { res: "storm-sorcery-wind-soul" }, range: "30 фт", duration: "1 час", stats: [{ label: "существ", value: "{3 + mod.cha}" }], summary: "Ваш полёт снижается до 30 фт, а выбранные существа получают магическую скорость полёта 30 фт." },
  ],

  // ---------------- warlock: Undying (SCAG) ----------------
  "undying-among-the-dead": { economy: "passive", stats: [{ label: "Сл · спас МДР", value: `{${CHA_DC}}` }], summary: "«Уход за умирающим» считается заговором колдуна. Преимущество на спасброски от болезней. Нежить, выбирающая вас целью атаки или вредоносного заклинания, делает спасбросок Мудрости. При провале она выбирает другую цель или теряет применение. Для области без выбора вас целью спасбросок не нужен. Успех, ваша атака по нежити или вредоносное заклинание против неё дают ей иммунитет к этому эффекту на 24 часа." },
  "undying-defy-death": { economy: "none", cost: { res: "undying-defy-death" }, when: "успешный спасбросок от смерти или стабилизация «уходом за умирающим»", stats: [{ label: "лечение", value: "1к8 + {mod.con}, итог не меньше 1" }], summary: "Вы восстанавливаете хиты." },
  "undying-undying-nature": { economy: "passive", summary: "Можете неограниченно задерживать дыхание и обходиться без еды, питья и сна. Отдых всё ещё нужен для восстановления и снятия истощения. Стареете на год за десять лет и не поддаётесь магическому старению." },
  "undying-indestructible-life": { economy: "bonus", cost: { res: "undying-indestructible-life" }, dice: { expr: "1к8 + {clevel}", kind: "heal", label: "Нерушимая жизнь" }, stats: [{ label: "лечение", value: "1к8 + {clevel}" }], summary: "Восстанавливаете хиты; приложенная отрубленная часть тела прирастает." },

  // ---------------- warlock: Hexblade ----------------
  "hexblade-expanded-spell-list": { economy: "passive", summary: "В список заклинаний колдуна добавляются заклинания покровителя." },
  "hexblade-hexblades-curse": {
    economy: "bonus",
    cost: { res: "hexblade-hexblades-curse" },
    range: "30 фт",
    duration: "до 1 минуты, до смерти цели, вашей смерти или недееспособности",
    stats: [{ label: "урон", value: "+{prof}" }, { label: "крит", value: "19–20" }, { label: "лечение", value: "{max(1, clevel + mod.cha)}" }],
    summary: "Проклинаете видимое существо. Ваш урон по нему увеличивается на бонус мастерства, атаки по нему критуют на 19–20, а при его смерти вы восстанавливаете хиты. Переключатель учитывает бонус урона оружием, к урону заклинаний прибавляйте его вручную.",
  },
  "hexblade-hex-warrior": { economy: "passive", summary: "Владение средними доспехами, щитами и воинским оружием. После продолжительного отдыха можете коснуться одного оружия, которым владеете и у которого нет свойства «двуручное». До конца следующего продолжительного отдыха можете использовать Харизму вместо Силы или Ловкости к атаке и урону этим оружием. Любое вызванное оружие Договора клинка подходит независимо от типа." },
  "hexblade-accursed-specter": { economy: "none", cost: { res: "hexblade-accursed-specter" }, when: "вы убили гуманоида", stats: [{ label: "врем. хиты", value: "{floor(clevel / 2)}" }, { label: "к атаке", value: "+{max(0, mod.cha)}" }], summary: "Дух поднимается как спектр с временными хитами, собственной инициативой и бонусом к атаке. Подчиняется словесным командам до конца вашего следующего продолжительного отдыха, затем уходит в загробную жизнь." },
  "hexblade-armor-of-hexes": { economy: "reaction", when: "по вам попала цель вашего Проклятия", dice: { expr: "1к6", kind: "check", label: "Проклятый доспех" }, summary: "Бросаете к6: на 4+ атака промахивается." },
  "hexblade-master-of-hexes": { economy: "none", when: "проклятая цель умерла, а вы дееспособны", range: "30 фт", summary: "Переносите проклятие на другое видимое существо, но не восстанавливаете хиты." },

  // ---------------- warlock: Celestial ----------------
  "celestial-expanded-spell-list": { economy: "passive", summary: "В список заклинаний колдуна добавляются заклинания покровителя." },
  "celestial-bonus-cantrips": { economy: "passive", summary: "«Свет» и «Священное пламя» считаются заговорами колдуна и не входят в лимит известных." },
  "celestial-healing-light": {
    economy: "bonus",
    cost: { res: "celestial-healing-light", n: 1, label: "1 к6 кнопкой; вручную до {max(1, mod.cha)} к6" },
    range: "60 фт",
    dice: { expr: "1к6", kind: "heal", label: "Лечащий свет (1 кость)" },
    stats: [{ label: "кубов за раз", value: "{max(1, mod.cha)}" }, { label: "запас", value: "{1 + clevel}к6" }],
    summary: "Лечите видимое существо на сумму потраченных к6. Кнопка тратит и бросает одну кость. Для лечения несколькими костями бросьте и спишите их вручную. Запас восстанавливается после продолжительного отдыха.",
  },
  "celestial-radiant-soul": { economy: "passive", stats: [{ label: "к урону", value: "+{mod.cha}" }], summary: "Сопротивление излучению. При наложении заклинания можете добавить модификатор Харизмы к одному броску урона излучением или огнём по одной цели." },
  "celestial-celestial-resilience": { economy: "passive", when: "после короткого или продолжительного отдыха", stats: [{ label: "вам", value: "{clevel + mod.cha}" }, { label: "до 5 существ", value: "{floor(clevel / 2) + mod.cha}" }], summary: "Вы и до пяти видимых существ по вашему выбору получаете временные хиты." },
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
  "relentless-hex": { economy: "bonus", range: "30 фт", summary: "Телепортируетесь в видимое свободное место в 5 фт от видимой цели вашего «Сглаза» или проклинающего умения колдуна." },
  "maddening-hex": { economy: "bonus", range: "30 фт", dice: { expr: "{max(1, mod.cha)}", kind: "damage", type: "психический", label: "Безумное проклятие" }, stats: [{ label: "урон", value: "{max(1, mod.cha)}" }], summary: "Видимая цель вашего «Сглаза» или проклинающего умения колдуна в 30 фт и выбранные вами существа в 5 фт от неё получают психический урон." },
  "tomb-of-levistus": {
    economy: "reaction",
    cost: { res: "tomb-of-levistus" },
    when: "вы получаете урон",
    duration: "до конца следующего хода",
    dice: { expr: "{10 * clevel}", kind: "temp", label: "Гробница Левистуса" },
    stats: [{ label: "врем. хиты", value: "{10 * clevel}" }],
    summary: "Лёд даёт временные хиты, поглощающие получаемый урон. После поглощения вы уязвимы к огню, ваша скорость становится 0 и вы недееспособны. Эффекты и остаток временных хитов исчезают при таянии.",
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
    summary: "Дополнительный урон силовым полем, цель Огромного размера или меньше можно сбить с ног. Для умения годится только ячейка колдуна.",
  },
  "cloak-of-flies": { economy: "bonus", cost: { res: "cloak-of-flies" }, area: "5 фт", stats: [{ label: "урон ядом", value: "{max(0, mod.cha)}" }], summary: "Аура радиусом 5 фт не проходит сквозь полное укрытие и держится до вашей недееспособности или отмены бонусным действием. Преимущество на Запугивание, помеха на остальные проверки Харизмы. Другие существа, начинающие ход в ауре, получают урон ядом." },
  "tricksters-escape": { economy: "action", summary: "Раз на продолжительный отдых накладываете на себя свободу перемещения без ячейки." },
  "ghostly-gaze": { economy: "action", cost: { res: "ghostly-gaze" }, range: "30 фт", duration: "1 минута, концентрация", summary: "Видите сквозь твёрдые объекты, воспринимая их как прозрачные призрачные образы. Получаете тёмное зрение на 30 фт, если его нет." },
  "shroud-of-shadow": { economy: "action", summary: "Невидимость без ячейки, сколько угодно раз." },
  "improved-pact-weapon": { economy: "passive", stats: [{ label: "атака и урон", value: "+1" }], summary: "Вызванное оружие договора — фокусировка колдуна. Получает +1 к атаке и урону, если оно уже не даёт такой магический бонус. Можно призвать короткий или длинный лук, лёгкий или тяжёлый арбалет." },
  "grasp-of-hadar": { economy: "none", perTurn: 1, when: "вы попали мистическим зарядом", summary: "Подтягиваете цель по прямой на 10 фт ближе к себе." },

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
    summary: "Дополнительный урон силовым полем. Запас равен модификатору Интеллекта, минимум 1. После продолжительного отдыха остаётся ровно 1 всплеск. Получаете 1 при успешной отмене заклинания «Рассеиванием магии» или «Контрзаклинанием», а также после короткого отдыха, если запас был пуст.",
  },
  "war-magic-durable-magic": { economy: "passive", stats: [{ label: "КД", value: "+2" }, { label: "спасброски", value: "+2" }], summary: "Пока вы концентрируетесь на заклинании." },
  "war-magic-deflecting-shroud": { economy: "none", when: "вы применяете Магическое отражение", range: "60 фт", dice: { expr: "{floor(clevel / 2)}", kind: "damage", type: "силовое поле", label: "Отражающий покров" }, stats: [{ label: "урон", value: "{floor(clevel / 2)}" }, { label: "целей", value: "до 3" }], summary: "До трёх выбранных видимых существ в пределах 60 фт получают урон силовым полем." },
};
