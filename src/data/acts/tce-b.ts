// Markup batch: see src/data/acts/core.ts for the style.
// TCE: monk, paladin, ranger, rogue, sorcerer, warlock, wizard — subclasses, optional class features,
// fighting styles, metamagic and eldritch invocations (the TCE monk options and Steady Aim live in core.ts).
import type { ActMap } from "../../rules/acts";

const KI_DC = "8 + prof + mod.wis";
const PAL_DC = "8 + prof + mod.cha";
const RANGER_DC = "8 + prof + mod.wis";
const SORC_DC = "8 + prof + mod.cha";
const WARLOCK_DC = "8 + prof + mod.cha";
/** Soulknife psionic energy die: к6, к8 on 5, к10 on 11, к12 on 17 */
const PSI = "{6 + 2 * (clevel >= 5) + 2 * (clevel >= 11) + 2 * (clevel >= 17)}";
const FINESSE = "max(mod.str, mod.dex)";

export const TCE_B: ActMap = {
  // ---------------- paladin: optional features ----------------
  "paladin-harness-divine-power": {
    economy: "bonus",
    cost: { res: "paladin-harness-divine-power" },
    stats: [{ label: "ячейка до", value: "{ceil(prof / 2)} ур." }],
    summary: "Направляете Божественный канал в магию: касаетесь священного символа, молитесь и возвращаете одну израсходованную ячейку заклинаний уровня не выше {ceil(prof / 2)}.",
  },
  "paladin-martial-versatility": { economy: "passive", summary: "При получении увеличения характеристик паладина можно заменить известный боевой стиль другим, доступным паладину." },
  "fighting-style-blessed-warrior": { economy: "passive", summary: "Вы знаете два заговора жреца — для вас это заклинания паладина на Харизме. С каждым уровнем паладина один из них можно заменить другим заговором жреца." },
  "fighting-style-blind-fighting": { economy: "passive", stats: [{ label: "слепое зрение", value: "10 фт" }], summary: "В пределах 10 фт вы видите всё, что не за полным укрытием, даже ослеплённым или в темноте, и невидимых существ, если они не спрятались от вас." },
  "fighting-style-interception": {
    economy: "reaction",
    when: "видимое вами существо попало по цели, кроме вас, в пределах 5 фт от вас",
    dice: { expr: "1к10 + {prof}", kind: "reduce", label: "Перехват" },
    stats: [{ label: "снижение", value: "1к10 + {prof}" }],
    summary: "Уменьшаете урон этой цели (не ниже 0). Нужен щит, простое или воинское оружие в руках.",
  },

  // ---------------- ranger: optional features ----------------
  "deft-explorer": { economy: "passive", summary: "Хитрец: удвоенный бонус мастерства для одного навыка, которым вы владеете, и ещё два языка. «Бродяга» и «Неутомимый» добавятся на 6 и 10 уровнях." },
  "deft-explorer-roving": { economy: "passive", stats: [{ label: "скорость", value: "+5 фт" }], summary: "Скорость ходьбы выше на 5 фт, а скорости лазания и плавания равны скорости ходьбы." },
  "deft-explorer-tireless": {
    economy: "action",
    cost: { res: "deft-explorer-tireless" },
    dice: { expr: "1к8 + {mod.wis}", kind: "temp", label: "Неутомимый" },
    stats: [{ label: "врем. хиты", value: "1к8 + {mod.wis}" }],
    summary: "Вы получаете временные хиты (минимум 1). Кроме того, в конце каждого короткого отдыха степень истощения снижается на 1.",
  },
  "favored-foe": [
    {
      economy: "none",
      cost: { res: "favored-foe" },
      on: "hit",
      when: "вы попали атакой по существу",
      duration: "1 минута, концентрация",
      summary: "Отмечаете цель как избранного врага. Эффект требует концентрации, как заклинание, и пропадает при её потере.",
    },
    {
      name: "Предпочтительный противник: урон",
      economy: "none",
      perTurn: 1,
      on: "hit",
      when: "вы попали по избранному врагу и нанесли урон",
      dice: { expr: "1к{4 + 2 * (clevel >= 6) + 2 * (clevel >= 14)}", kind: "damage", label: "Предпочтительный противник" },
      stats: [{ label: "урон", value: "1к{4 + 2 * (clevel >= 6) + 2 * (clevel >= 14)}" }],
      summary: "Раз в ход добавляете урон того же типа, что у атаки, — в том числе в ход отметки.",
    },
  ],
  "ranger-spellcasting-focus": { economy: "passive", summary: "Друидическая фокусировка служит вам магической фокусировкой для заклинаний следопыта." },
  "ranger-primal-awareness": { economy: "passive", summary: "Заклинания сверх известных: «Разговор с животными» (3), «Животные чувства» (5), «Разговор с растениями» (9), «Поиск существа» (13), «Общение с природой» (17). Каждое можно наложить без ячейки раз до продолжительного отдыха." },
  "ranger-martial-versatility": { economy: "passive", summary: "При получении увеличения характеристик следопыта можно заменить известный боевой стиль другим, доступным следопыту." },
  "natures-veil": { economy: "bonus", cost: { res: "natures-veil" }, duration: "до начала вашего следующего хода", summary: "Вы магически становитесь невидимым вместе со снаряжением." },
  "ranger-fighting-style-blind-fighting": { economy: "passive", stats: [{ label: "слепое зрение", value: "10 фт" }], summary: "В пределах 10 фт вы видите всё, что не за полным укрытием, даже ослеплённым или в темноте, и невидимых существ, если они не спрятались от вас." },
  "ranger-fighting-style-druidic-warrior": { economy: "passive", summary: "Вы знаете два заговора друида — для вас это заклинания следопыта на Мудрости. С каждым уровнем следопыта один из них можно заменить другим заговором друида." },
  "ranger-fighting-style-thrown-weapon-fighting": { economy: "passive", stats: [{ label: "урон", value: "+2" }], summary: "Метательное оружие достаётся частью атаки, +2 к урону дальнобойной атакой им." },

  // ---------------- sorcerer / warlock / wizard: optional features ----------------
  "sorcerer-sorcerous-versatility": { economy: "passive", summary: "При получении увеличения характеристик чародея можно заменить один вариант метамагии или один заговор чародея другим." },
  "magical-guidance": { economy: "none", cost: { res: "sorcery-points", n: 1 }, when: "вы провалили проверку характеристики", summary: "Перебрасываете к20 и принимаете новый результат." },
  "metamagic-seeking-spell": { economy: "none", cost: { res: "sorcery-points", n: 2 }, when: "вы промахнулись атакой заклинанием", summary: "Перебрасываете к20 и принимаете новый результат. Можно сочетать с другой метамагией на том же заклинании." },
  "metamagic-transmuted-spell": { economy: "none", cost: { res: "sorcery-points", n: 1 }, when: "заклинание наносит урон звуком, кислотой, огнём, холодом, электричеством или ядом", summary: "Меняете этот тип урона на другой из того же списка." },
  "warlock-eldritch-versatility": { economy: "passive", summary: "При увеличении характеристик колдуна можно заменить заговор колдуна, дар договора или с 12 уровня заклинание «Таинственного арканума» другим заклинанием колдуна того же уровня. Если вы больше не отвечаете требованиям воззвания, немедленно замените его доступным." },
  "wizard-cantrip-formulas": { economy: "passive", summary: "После каждого продолжительного отдыха можно заменить один известный заговор волшебника другим из его списка." },

  // ---------------- warlock: Pact of the Talisman and TCE invocations ----------------
  "pact-of-the-talisman": {
    economy: "none",
    cost: { res: "pact-of-the-talisman" },
    when: "владелец талисмана провалил проверку навыка",
    dice: { expr: "1к4", kind: "check", label: "Талисман" },
    stats: [{ label: "к проверке", value: "+1к4" }],
    summary: "Владелец талисмана прибавляет к4 к проваленной проверке навыка.",
  },
  "eldritch-invocation-protection-of-the-talisman": {
    economy: "none",
    cost: { res: "protection-of-the-talisman" },
    when: "носитель талисмана провалил спасбросок",
    dice: { expr: "1к4", kind: "check", label: "Защита талисмана" },
    stats: [{ label: "к спасброску", value: "+1к4" }],
    summary: "Носитель талисмана прибавляет к4 к проваленному спасброску.",
  },
  "eldritch-invocation-rebuke-of-the-talisman": {
    economy: "reaction",
    when: "по носителю талисмана попала атака, нападающий виден вам и в пределах 30 фт",
    range: "30 фт",
    dice: { expr: "{prof}", kind: "damage", type: "психический", label: "Порицание талисмана" },
    stats: [{ label: "урон", value: "{prof}" }, { label: "толчок", value: "10 фт" }],
    summary: "Наносите нападающему психический урон и отталкиваете его на 10 фт от носителя.",
  },
  "eldritch-invocation-bond-of-the-talisman": { economy: "action", cost: { res: "bond-of-the-talisman" }, summary: "Телепортируетесь в ближайшее свободное место рядом с носителем талисмана, если вы на одном плане. Носитель так же может действием телепортироваться к вам." },
  "eldritch-invocation-undying-servitude": { economy: "passive", summary: "Раз в продолжительный отдых вы накладываете восставший труп без траты ячейки." },
  "eldritch-invocation-gift-of-the-protectors": {
    economy: "passive",
    uses: { max: 1, reset: "long" },
    stats: [{ label: "имён", value: "{prof}" }],
    summary: "Существа вписывают имя в вашу Книгу теней. Когда хиты вписанного падают до 0, но оно не гибнет сразу, они становятся равны 1 — раз до продолжительного отдыха. Стереть имя — действием.",
  },
  "eldritch-invocation-far-scribe": {
    economy: "action",
    stats: [{ label: "имён", value: "{prof}" }],
    summary: "Накладываете послание на существо, вписавшее имя в Книгу теней, без ячейки и материальных компонентов: пишете на странице, ответ появляется там же. Записи исчезают через 1 минуту.",
  },
  "eldritch-invocation-eldritch-mind": { economy: "passive", summary: "Спасброски Телосложения для поддержания концентрации — с преимуществом." },
  "eldritch-invocation-investment-of-the-chain-master": [
    { economy: "passive", stats: [{ label: "Сл фамильяра", value: `{${WARLOCK_DC}}` }], summary: "Фамильяр из поиска фамильяра получает скорость полёта или плавания 40 фт, его оружейные атаки магические, а Сл его спасбросков равна Сл ваших заклинаний." },
    { name: "Дар мастера цепи: приказ", economy: "bonus", summary: "Фамильяр совершает действие Атака." },
    { name: "Дар мастера цепи: сопротивление", economy: "reaction", when: "фамильяр получил урон", summary: "Фамильяр получает сопротивление этому типу урона." },
  ],

  // ---------------- Way of the Astral Self ----------------
  "astral-self-arms-of-the-astral-self": {
    economy: "bonus",
    cost: { res: "ki", n: 1 },
    area: "10 фт вокруг вас",
    duration: "10 минут",
    save: { ability: "dex", dc: KI_DC, effect: "провал: урон силовым полем" },
    dice: { expr: "2к{martial}", kind: "damage", type: "силовое поле", label: "Руки астрального «я»" },
    stats: [{ label: "урон", value: "2к{martial}" }, { label: "Сл", value: `{${KI_DC}}` }, { label: "досягаемость", value: "+5 фт" }],
    summary: "Видимые существа по выбору рядом — спасбросок Ловкости или урон силовым полем. Пока руки есть, Мудрость заменяет Силу в проверках и спасбросках Силы, а удары руками достают дальше и бьют силовым полем от Мудрости.",
  },
  "astral-self-visage-of-the-astral-self": {
    economy: "bonus",
    cost: { res: "ki", n: 1 },
    when: "в свой ход; можно вместе с призывом рук",
    duration: "10 минут",
    stats: [{ label: "тёмное зрение", value: "120 фт" }],
    summary: "Видите в обычной и магической темноте; преимущество на Мудрость (Проницательность) и Харизму (Запугивание); речь слышна только одному существу в 60 фт или всем в 600 фт.",
  },
  "astral-self-body-of-the-astral-self": [
    { economy: "none", when: "призваны руки и лик", summary: "Призываете торс, покрывающий тело как доспех." },
    {
      name: "Торс астрального «я»: отражение энергии",
      economy: "reaction",
      when: "вы получаете урон звуком, кислотой, электричеством, огнём, силовым полем или холодом",
      dice: { expr: "1к10 + {mod.wis}", kind: "reduce", label: "Отражение энергии" },
      stats: [{ label: "снижение", value: "1к10 + {mod.wis}" }],
      summary: "Уменьшаете этот урон (минимум на 1).",
    },
    {
      name: "Торс астрального «я»: усиленные руки",
      economy: "none",
      perTurn: 1,
      on: "hit",
      when: "вы попали атакой астральными руками",
      dice: { expr: "1к{martial}", kind: "damage", label: "Усиленные руки" },
      stats: [{ label: "урон", value: "1к{martial}" }],
      summary: "Раз в ход добавляете урон, равный броску кости боевых искусств.",
    },
  ],
  "astral-self-awakened-astral-self": {
    economy: "bonus",
    cost: { res: "ki", n: 5 },
    duration: "10 минут",
    stats: [{ label: "КД", value: "+2" }, { label: "атаки", value: "3" }],
    summary: "Призываете руки, лик и торс одновременно. Эффект заканчивается при смерти или недееспособности. Пока он действует, получаете +2 к КД и можете совершить три атаки вместо двух от «Дополнительной атаки», если все три нанесены руками астрального «я».",
  },

  // ---------------- Way of Mercy ----------------
  "mercy-implements-of-mercy": { economy: "passive", summary: "Владение Проницательностью, Медициной и инструментами травника, а также особая маска." },
  "mercy-hand-of-healing": {
    economy: "action",
    cost: { res: "ki", n: 1 },
    dice: { expr: "1к{martial} + {mod.wis}", kind: "heal", label: "Исцеляющая рука" },
    stats: [{ label: "лечение", value: "1к{martial} + {mod.wis}" }],
    summary: "Касаетесь существа и восстанавливаете ему хиты. В «Шквале ударов» один безоружный удар можно заменить этим умением без траты ци.",
  },
  "mercy-hand-of-harm": {
    economy: "none",
    cost: { res: "ki", n: 1 },
    perTurn: 1,
    on: "hit-unarmed",
    when: "вы попали безоружным ударом",
    dice: { expr: "1к{martial} + {mod.wis}", kind: "damage", type: "некротическая энергия", label: "Повреждающая рука" },
    stats: [{ label: "урон", value: "1к{martial} + {mod.wis}" }],
    summary: "Раз в ход добавляете урон некротической энергией.",
  },
  "mercy-physicians-touch": { economy: "passive", summary: "Исцеляющая рука также снимает болезнь или одно состояние: глухоту, отравление, ошеломление, паралич или слепоту. Повреждающая рука может сделать цель отравленной до конца вашего следующего хода." },
  "mercy-flurry-of-healing-and-harm": { economy: "passive", summary: "В «Шквале ударов» любой безоружный удар можно заменить Исцеляющей рукой без ци, а Повреждающую руку при ударе Шквалом применить без ци (всё так же раз в ход)." },
  "mercy-hand-of-ultimate-mercy": {
    economy: "action",
    cost: { res: "ki", n: 5 },
    dice: { expr: "4к10 + {mod.wis}", kind: "heal", label: "Рука абсолютного милосердия" },
    stats: [{ label: "хиты", value: "4к10 + {mod.wis}" }],
    summary: "Касаетесь трупа существа, умершего не больше 24 часов назад: оно оживает без глухоты, отравления, ошеломления, паралича и слепоты. Повторно — после продолжительного отдыха.",
  },

  // ---------------- Oath of Glory ----------------
  "glory-channel-divinity-peerless-athlete": {
    economy: "bonus",
    cost: { res: "channel-divinity-paladin" },
    duration: "10 минут",
    summary: "Преимущество на Силу (Атлетика) и Ловкость (Акробатика), вдвое больше грузоподъёмность, прыжки в длину и высоту дальше на 10 фт (с разбега).",
  },
  "glory-channel-divinity-inspiring-smite": {
    economy: "bonus",
    cost: { res: "channel-divinity-paladin" },
    when: "сразу после урона Божественной карой",
    range: "30 фт",
    dice: { expr: "2к8 + {clevel}", kind: "temp", label: "Впечатляющий удар" },
    stats: [{ label: "врем. хиты", value: "2к8 + {clevel}" }],
    summary: "Раздаёте временные хиты существам по выбору, включая себя, распределяя как угодно.",
  },
  "glory-aura-of-alacrity": {
    economy: "passive",
    stats: [{ label: "скорость", value: "+10 фт" }, { label: "аура", value: "{5 + 5 * (clevel >= 18)} фт" }],
    summary: "Ваша скорость ходьбы выше. Союзник, начавший ход в ауре, получает +10 фт к скорости ходьбы до конца хода, пока вы дееспособны.",
  },
  "glory-glorious-defense": {
    economy: "reaction",
    cost: { res: "glory-glorious-defense" },
    when: "по вам или видимому существу в 10 фт попадает атака",
    stats: [{ label: "КД", value: "+{max(1, mod.cha)}" }],
    summary: "Цель получает бонус к КД против этой атаки — попадание может стать промахом. При промахе вы той же реакцией атакуете нападавшего оружием, если он в досягаемости.",
  },
  "glory-living-legend": {
    economy: "bonus",
    cost: { res: "glory-living-legend" },
    duration: "1 минута",
    summary: "Проверки Харизмы с преимуществом. Раз в ход можно превратить промах рукопашным оружием в попадание. Проваленный спасбросок можно перебросить реакцией и принять новый результат. Повторно — после продолжительного отдыха или за ячейку 5 уровня.",
  },

  // ---------------- Oath of the Watchers ----------------
  "watchers-channel-divinity-watchers-will": {
    economy: "action",
    cost: { res: "channel-divinity-paladin" },
    range: "30 фт",
    duration: "1 минута",
    stats: [{ label: "существ", value: "{max(1, mod.cha)}" }],
    summary: "Вы и выбранные видимые существа совершаете спасброски Интеллекта, Мудрости и Харизмы с преимуществом.",
  },
  "watchers-channel-divinity-abjure-the-extraplanar": {
    economy: "action",
    cost: { res: "channel-divinity-paladin" },
    area: "радиус 30 фт",
    duration: "1 минута или до урона",
    save: { ability: "wis", dc: PAL_DC, effect: "провал: изгнано" },
    stats: [{ label: "Сл", value: `{${PAL_DC}}` }],
    summary: "Показываете символ. Слышащие вас аберрации, исчадия, небожители, феи и элементали при провале изгнаны. Они бегут прочь и не входят добровольно в радиус 30 фт. Действием могут Рвануть или освободиться от преграды движению, а если бежать некуда — Уклониться.",
  },
  "watchers-aura-of-the-sentinel": {
    economy: "passive",
    stats: [{ label: "инициатива", value: "+{prof}" }, { label: "аура", value: "{10 + 20 * (clevel >= 18)} фт" }],
    summary: "Вы и выбранные существа в ауре добавляете бонус мастерства к инициативе, пока вы не недееспособны.",
  },
  "watchers-vigilant-rebuke": {
    economy: "reaction",
    when: "вы или видимое существо в 30 фт преуспели в спасброске Интеллекта, Мудрости или Харизмы",
    dice: { expr: "2к8 + {mod.cha}", kind: "damage", type: "силовое поле", label: "Бдительное возмездие" },
    stats: [{ label: "урон", value: "2к8 + {mod.cha}" }],
    summary: "Наносите урон силовым полем тому, кто заставил совершить этот спасбросок.",
  },
  "watchers-mortal-bulwark": {
    economy: "bonus",
    cost: { res: "watchers-mortal-bulwark" },
    duration: "1 минута",
    stats: [{ label: "истинное зрение", value: "120 фт" }],
    summary: "Атаки по аберрациям, исчадиям, небожителям, феям и элементалям с преимуществом. Нанеся урон атакой, можете потребовать спасбросок Харизмы. Провал изгоняет цель с чужого плана на родной. Успех защищает её от этого изгнания на 24 часа. Повторно — после продолжительного отдыха или за ячейку 5 уровня.",
  },

  // ---------------- Fey Wanderer ----------------
  "fey-wanderer-dreadful-strikes": {
    economy: "none",
    on: "hit",
    when: "вы попали атакой",
    dice: { expr: "1к{4 + 2 * (clevel >= 11)}", kind: "damage", type: "психический", label: "Ужасающие удары" },
    stats: [{ label: "урон", value: "1к{4 + 2 * (clevel >= 11)}" }],
    summary: "Добавляете психический урон; одно существо получает его не чаще раза за ход.",
  },
  "fey-wanderer-fey-wanderer-magic": { economy: "passive", summary: "Заклинания следопыта сверх известных: «Очарование личности» (3), «Туманный шаг» (5), «Рассеивание магии» (9), «Переносящая дверь» (13), «Фальшивый двойник» (17). Косметический дар Страны Фей можно выбрать или определить броском к6." },
  "fey-wanderer-otherworldly-glamour": { economy: "passive", stats: [{ label: "проверки ХАР", value: "+{max(1, mod.wis)}" }], summary: "Модификатор Мудрости добавляется к проверкам Харизмы; владение Выступлением, Обманом или Убеждением на выбор." },
  "fey-wanderer-beguiling-twist": [
    { economy: "passive", summary: "Спасброски от очарования и испуга — с преимуществом." },
    {
      name: "Заманивающий трюк: реакция",
      economy: "reaction",
      when: "вы или видимое существо в 120 фт преуспели в спасброске от очарования или испуга",
      range: "120 фт",
      duration: "1 минута",
      save: { ability: "wis", dc: RANGER_DC, effect: "провал: очаровано или испугано вами" },
      stats: [{ label: "Сл", value: `{${RANGER_DC}}` }],
      summary: "Другое видимое существо проходит спасбросок Мудрости или очаровано либо испугано вами (на выбор); повторяет спасбросок в конце каждого своего хода.",
    },
  ],
  "fey-wanderer-fey-reinforcements": { economy: "passive", summary: "Вы знаете «Призыв духа феи» сверх известных и накладываете без материальных компонентов, раз в продолжительный отдых — без ячейки. Можно обойтись без концентрации, тогда длительность 1 минута." },
  "fey-wanderer-misty-wanderer": {
    economy: "bonus",
    cost: { res: "fey-wanderer-misty-wanderer" },
    summary: "Накладываете «Туманный шаг» без ячейки. С собой можно взять одно согласное видимое существо в пределах 5 фт. Оно появляется в свободном месте по вашему выбору в пределах 5 фт от точки назначения. Доступно число раз, равное модификатору Мудрости, минимум 1. Использования восстанавливаются после продолжительного отдыха.",
  },

  // ---------------- Swarmkeeper ----------------
  // one of three effects, once per turn: three chips in the attack roll sharing the once-per-turn limit
  "swarmkeeper-gathered-swarm": [
    {
      name: "Рой: урон",
      economy: "none",
      perTurn: 1,
      on: "hit",
      when: "сразу после попадания атакой по существу, в свой ход; один эффект роя за ход",
      dice: { expr: "1к{6 + 2 * (clevel >= 11)}", kind: "damage", type: "колющий", label: "Собранный рой" },
      stats: [{ label: "урон", value: "1к{6 + 2 * (clevel >= 11)}" }],
      summary: "Рой наносит цели дополнительный колющий урон.",
    },
    {
      name: "Рой: сдвинуть цель",
      economy: "none",
      perTurn: 1,
      on: "hit",
      when: "сразу после попадания атакой по существу, в свой ход; один эффект роя за ход",
      save: { ability: "str", dc: RANGER_DC, effect: "провал: рой сдвигает её на 15 фт по горизонтали" },
      stats: [{ label: "сдвиг", value: "15 фт" }],
      summary: "Цель совершает спасбросок Силы, иначе рой сдвигает её на 15 фт по горизонтали в выбранном вами направлении.",
    },
    {
      name: "Рой: сдвинуть себя",
      economy: "none",
      perTurn: 1,
      on: "hit",
      when: "сразу после попадания атакой по существу, в свой ход; один эффект роя за ход",
      stats: [{ label: "сдвиг", value: "5 фт" }],
      summary: "Рой перемещает вас на 5 фт по горизонтали в выбранном направлении.",
    },
  ],
  "swarmkeeper-swarmkeeper-magic": { economy: "passive", summary: "Если ещё не знали, вы узнаёте «Волшебную руку» в виде роя духов природы. Заклинания следопыта сверх известных: «Огонь фей» (3), «Паутина» (5), «Газообразная форма» (9), «Магический глаз» (13), «Нашествие насекомых» (17)." },
  "swarmkeeper-writhing-tide": { economy: "bonus", cost: { res: "swarmkeeper-writhing-tide" }, duration: "1 минута", stats: [{ label: "полёт", value: "10 фт" }], summary: "Вы получаете скорость полёта и можете парить; эффект кончается раньше, если вы недееспособны." },
  "swarmkeeper-mighty-swarm": { economy: "passive", summary: "Урон роя — 1к8. Провалившее спасбросок против перемещения существо можно ещё и сбить с ног. Если рой перемещает вас, получаете укрытие наполовину до начала своего следующего хода." },
  "swarmkeeper-swarming-dispersal": {
    economy: "reaction",
    cost: { res: "swarmkeeper-swarming-dispersal" },
    when: "вы получили урон",
    range: "30 фт",
    summary: "Сопротивление этому урону; вы растворяетесь в рое и телепортируетесь в свободное видимое место.",
  },

  // ---------------- Phantom ----------------
  "phantom-whispers-of-the-dead": { economy: "passive", summary: "После короткого или продолжительного отдыха выбираете навык или инструмент, которым ещё не владеете. Владение сохраняется, пока этим умением не выберете другое." },
  "phantom-wails-from-the-grave": {
    economy: "none",
    cost: { res: "phantom-wails-from-the-grave" },
    on: "hit-weapon",
    when: "сразу после урона Скрытой атакой в ваш ход",
    range: "30 фт от первой цели",
    dice: { expr: "{ceil(cs.rogue.sneak_attack.dice_count / 2)}к6", kind: "damage", type: "некротический", label: "Могильные вопли" },
    stats: [{ label: "урон", value: "{ceil(cs.rogue.sneak_attack.dice_count / 2)}к6" }],
    summary: "Второе видимое существо получает некротический урон от половины костей Скрытой атаки с округлением вверх.",
  },
  "phantom-tokens-of-the-departed": [
    {
      economy: "reaction",
      when: "на ваших глазах в 30 фт умирает существо",
      stats: [{ label: "безделушек", value: "до {prof}" }],
      summary: "Создаёте в свободной ладони безделушку — частицу души. Пока она у вас, спасброски от смерти и Телосложения с преимуществом; после урона Скрытой атакой можно уничтожить её и применить Могильные вопли без траты использования.",
    },
    { name: "Частица души усопшего: вопрос духу", economy: "action", summary: "Уничтожаете свою безделушку и задаёте вопрос духу. Он кратко отвечает на языке, который знал при жизни, и не обязан говорить правду." },
  ],
  "phantom-ghost-walk": {
    economy: "bonus",
    cost: { res: "phantom-ghost-walk" },
    duration: "10 минут",
    stats: [{ label: "полёт", value: "10 фт" }],
    summary: "Парите, атаки по вам с помехой. Проходите сквозь существ и предметы как по труднопроходимой местности. Заканчиваете внутри них ход — получаете 1к10 урона силовым полем. Завершаете форму бонусным действием. Повторно — после продолжительного отдыха или уничтожив безделушку тем же бонусным действием.",
  },
  "phantom-deaths-friend": { economy: "passive", summary: "Могильные вопли наносят урон обоим существам. Если после продолжительного отдыха у вас нет безделушек, одна появляется в руке." },

  // ---------------- Soulknife ----------------
  "soulknife-psionic-power": [
    {
      economy: "bonus",
      uses: { max: 1, reset: "short" },
      stats: [{ label: "кости", value: "{2 * prof}" }, { label: "кость", value: `к${PSI}` }],
      summary: "Возвращаете одну потраченную кость псионической энергии. Все кости восстанавливаются после продолжительного отдыха.",
    },
    {
      name: "Пси-усиленная сноровка",
      economy: "none",
      cost: { res: "soulknife-psionic-dice" },
      when: "вы провалили проверку с навыком или инструментом, которым владеете",
      dice: { expr: `1к${PSI}`, kind: "check", label: "Пси-усиленная сноровка" },
      summary: "Прибавляете кость к проверке; она тратится, только если проверка стала успешной.",
    },
    {
      name: "Психический шёпот",
      economy: "action",
      cost: { res: "soulknife-psionic-dice" },
      stats: [{ label: "существ", value: "{prof}" }, { label: "часов", value: `1к${PSI}` }],
      summary: "Вы и выбранные видимые существа общаетесь телепатически без действий в пределах 1 мили друг от друга. Общий язык не нужен, но каждый должен знать какой-либо язык и может оборвать связь. Первое применение после продолжительного отдыха не тратит кость.",
    },
  ],
  "soulknife-psychic-blades": [
    {
      economy: "action",
      when: "совершая действие Атака",
      range: "60 фт при броске",
      dice: { expr: `1к6 + {${FINESSE}}`, kind: "damage", type: "психический", label: "Психический клинок" },
      stats: [{ label: "атака", value: `+{prof + ${FINESSE}}` }, { label: "урон", value: `1к6 + {${FINESSE}}` }],
      summary: "Атакуете клинком, проявленным в свободной руке: простое рукопашное оружие, фехтовальное и метательное. Клинок исчезает после атаки.",
    },
    {
      name: "Психические клинки: второй клинок",
      economy: "bonus",
      when: "после атаки психическим клинком, другая рука свободна",
      dice: { expr: `1к4 + {${FINESSE}}`, kind: "damage", type: "психический", label: "Второй клинок" },
      stats: [{ label: "урон", value: `1к4 + {${FINESSE}}` }],
      summary: "Атакуете вторым психическим клинком вблизи или издали.",
    },
  ],
  "soulknife-soul-blades": [
    {
      name: "Самонаводящиеся удары",
      economy: "none",
      cost: { res: "soulknife-psionic-dice" },
      when: "атака психическим клинком промахнулась",
      dice: { expr: `1к${PSI}`, kind: "check", label: "Самонаводящиеся удары" },
      summary: "Прибавляете кость к броску атаки; она тратится, только если атака попала.",
    },
    {
      name: "Психическая телепортация",
      economy: "bonus",
      cost: { res: "soulknife-psionic-dice" },
      stats: [{ label: "дальность", value: `к${PSI} × 10 фт` }],
      summary: "Метаете клинок в видимое свободное место на расстояние до результата кости × 10 фт и телепортируетесь туда.",
    },
  ],
  "soulknife-psychic-veil": {
    economy: "action",
    cost: { res: "soulknife-psychic-veil" },
    duration: "1 час",
    summary: "Вы невидимы вместе со снаряжением. Можете закончить эффект без действия. Он прекращается, если вы наносите существу урон или заставляете его сделать спасбросок. Повторно — после продолжительного отдыха или за кость псионической энергии.",
  },
  "soulknife-rend-mind": {
    economy: "none",
    cost: { res: "soulknife-rend-mind" },
    on: "hit-weapon",
    when: "вы нанесли урон Скрытой атакой психическим клинком",
    duration: "1 минута",
    save: { ability: "wis", dc: "8 + prof + mod.dex", effect: "провал: ошеломлено" },
    stats: [{ label: "Сл", value: "{8 + prof + mod.dex}" }],
    summary: "Цель проходит спасбросок Мудрости или ошеломлена; повторяет его в конце каждого своего хода. Повторно — после продолжительного отдыха или за 3 кости псионической энергии.",
  },

  // ---------------- Aberrant Mind ----------------
  "aberrant-mind-psionic-spells": { economy: "passive", summary: "Заклинания таблицы — заклинания чародея сверх известных. При новом уровне чародея можно заменить заклинание из таблицы другим того же уровня из школ Прорицания или Очарования и из списка чародея, колдуна или волшебника." },
  "aberrant-mind-telepathic-speech": {
    economy: "bonus",
    range: "30 фт",
    stats: [{ label: "миль", value: "{max(1, mod.cha)}" }, { label: "минут", value: "{clevel}" }],
    summary: "Телепатическая связь с видимым существом; каждый мысленно говорит на понятном другому языке. Кончается раньше при недееспособности, смерти или новой связи.",
  },
  "aberrant-mind-psionic-sorcery": { economy: "passive", summary: "Псионическое заклинание 1 уровня и выше можно наложить за единицы чародейства, равные его уровню, — тогда без компонентов В, С и нерасходуемых М." },
  "aberrant-mind-psychic-defenses": { economy: "passive", summary: "Сопротивление психическому урону; спасброски от очарования и испуга с преимуществом." },
  "aberrant-mind-revelation-in-flesh": {
    economy: "bonus",
    cost: { res: "sorcery-points", n: 1, label: "1+ ед. чародейства" },
    duration: "10 минут",
    summary: "За каждую единицу выберите одно: видеть невидимых в 60 фт вне полного укрытия, летать со скоростью ходьбы и парить, плавать вдвое быстрее ходьбы и дышать под водой или проходить через щель шириной 1 дюйм без протискивания и вырываться из немагических пут либо захвата за 5 фт движения.",
  },
  "aberrant-mind-warping-implosion": {
    economy: "action",
    cost: { res: "aberrant-mind-warping-implosion" },
    range: "120 фт",
    area: "30 фт от прежнего места",
    save: { ability: "str", dc: SORC_DC, effect: "провал: 3к10 и притягивание, успех: половина" },
    dice: { expr: "3к10", kind: "damage", type: "силовое поле", label: "Искажающий взрыв" },
    stats: [{ label: "урон", value: "3к10" }, { label: "Сл", value: `{${SORC_DC}}` }],
    summary: "Телепортируетесь в видимое свободное место. При провале спасброска существа у прежней точки получают урон и притягиваются к ней по прямой до ближайшего свободного места. При успехе — половина урона без притягивания. Повторно — после продолжительного отдыха или за 5 единиц чародейства.",
  },

  // ---------------- Clockwork Soul ----------------
  "clockwork-soul-clockwork-magic": { economy: "passive", summary: "Заклинания таблицы — заклинания чародея сверх известных. При новом уровне чародея можно заменить заклинание из таблицы другим того же уровня из школ Ограждения или Преобразования и из списка чародея, колдуна или волшебника. Внешний признак связи с порядком можно выбрать или определить броском к6." },
  "clockwork-soul-restore-balance": {
    economy: "none",
    cost: { res: "clockwork-soul-restore-balance" },
    when: "видимое существо в 60 фт собирается бросить к20 с преимуществом или помехой",
    range: "60 фт",
    summary: "Существо бросает без преимущества и помехи.",
  },
  "clockwork-soul-bastion-of-law": {
    economy: "action",
    cost: { res: "sorcery-points", n: 1, label: "1–5 ед. чародейства" },
    range: "30 фт",
    dice: { expr: "1к8", kind: "reduce", label: "Кость щита" },
    stats: [{ label: "щит", value: "к8 за единицу" }],
    summary: "Защита на вас или видимое существо: по к8 за единицу. Получая урон, охраняемый тратит часть костей и уменьшает урон на их результат. Держится до продолжительного отдыха или нового применения.",
  },
  "clockwork-soul-trance-of-order": {
    economy: "bonus",
    cost: { res: "clockwork-soul-trance-of-order" },
    duration: "1 минута",
    summary: "Атаки по вам не получают преимущества, а в своих атаках, проверках и спасбросках к20 от 1 до 9 можно считать 10. Повторно — после продолжительного отдыха или за 5 ед. чародейства.",
  },
  "clockwork-soul-clockwork-cavalcade": {
    economy: "action",
    cost: { res: "clockwork-soul-clockwork-cavalcade" },
    area: "куб 30 фт с центром на вас",
    stats: [{ label: "лечение", value: "до 100" }],
    summary: "В кубе духи распределяют до 100 хитов лечения между выбранными существами, чинят повреждённые предметы, целиком находящиеся в кубе, и снимают с выбранных существ и предметов эффекты заклинаний до 6 уровня включительно. Повторно — после продолжительного отдыха или за 7 единиц чародейства.",
  },

  // ---------------- The Fathomless ----------------
  "fathomless-expanded-spell-list": { economy: "passive", summary: "Список заклинаний колдуна пополняется заклинаниями покровителя." },
  "fathomless-tentacle-of-the-deeps": [
    {
      economy: "bonus",
      cost: { res: "fathomless-tentacle-of-the-deeps" },
      range: "60 фт",
      duration: "1 минута",
      dice: { expr: "{1 + (clevel >= 10)}к8", kind: "damage", type: "холод", label: "Щупальце из глубин" },
      stats: [{ label: "атака", value: "+{prof + mod.cha}" }, { label: "урон", value: "{1 + (clevel >= 10)}к8" }],
      summary: "Создаёте призрачное щупальце и можете атаковать им заклинанием существо в 10 фт от него: урон холодом и −10 фт скорости до начала вашего следующего хода.",
    },
    {
      name: "Щупальце из глубин: атака",
      economy: "bonus",
      when: "в свой ход, щупальце призвано",
      dice: { expr: "{1 + (clevel >= 10)}к8", kind: "damage", type: "холод", label: "Щупальце из глубин" },
      stats: [{ label: "атака", value: "+{prof + mod.cha}" }, { label: "урон", value: "{1 + (clevel >= 10)}к8" }],
      summary: "Сдвигаете щупальце на 30 фт и снова атакуете им.",
    },
  ],
  "fathomless-gift-of-the-sea": { economy: "passive", stats: [{ label: "плавание", value: "40 фт" }], summary: "Скорость плавания и дыхание под водой." },
  "fathomless-oceanic-soul": { economy: "passive", summary: "Сопротивление урону холодом. Полностью под водой вы понимаете речь других погружённых существ, а они — вашу." },
  "fathomless-guardian-coil": {
    economy: "reaction",
    when: "вы или видимое существо в 10 фт от щупальца получает урон",
    dice: { expr: "{1 + (clevel >= 10)}к8", kind: "reduce", label: "Защитный изгиб" },
    stats: [{ label: "снижение", value: "{1 + (clevel >= 10)}к8" }],
    summary: "Уменьшаете этот урон.",
  },
  "fathomless-grasping-tentacles": {
    economy: "passive",
    stats: [{ label: "врем. хиты", value: "{clevel}" }],
    summary: "Вы знаете «Эвардовы чёрные щупальца», раз в продолжительный отдых — без ячейки. Накладывая их, получаете временные хиты, и урон не нарушает концентрацию на них.",
  },
  "fathomless-fathomless-plunge": {
    economy: "action",
    cost: { res: "fathomless-fathomless-plunge" },
    range: "30 фт",
    summary: "Вы и до пяти согласных видимых существ телепортируетесь в виденный водоём не меньше пруда в пределах 1 мили или в пределах 30 фт от него. Каждый появляется в свободном месте не дальше 30 фт от остальных.",
  },

  // ---------------- The Genie ----------------
  "genie-expanded-spell-list": { economy: "passive", summary: "Список заклинаний колдуна пополняется заклинаниями гения и вашей разновидности покровителя (дао, джинн, ифрит или марид)." },
  "genie-genies-vessel": [
    {
      economy: "passive",
      stats: [{ label: "КД сосуда", value: `{${WARLOCK_DC}}` }, { label: "хиты сосуда", value: "{clevel + prof}" }],
      summary: "Крошечный сосуд — ваша магическая фокусировка, с иммунитетом к психическому урону и яду. Утерянный заменяется часовой церемонией во время отдыха.",
    },
    {
      name: "Передышка на дне бутылки",
      economy: "action",
      cost: { res: "genie-genies-vessel-bottles-respite" },
      stats: [{ label: "часов", value: "{2 * prof}" }],
      summary: "Входите в уютный цилиндр радиусом 20 фт и высотой 20 фт, слышите всё вокруг сосуда. Появляетесь рядом с ним по истечении срока, при выходе бонусным действием, смерти или уничтожении сосуда. Вещи внутри остаются, пока их не вынесут.",
    },
    {
      name: "Гнев гения",
      economy: "none",
      perTurn: 1,
      on: "hit",
      when: "вы попали атакой",
      dice: { expr: "{prof}", kind: "damage", label: "Гнев гения" },
      stats: [{ label: "урон", value: "{prof}" }],
      summary: "Раз в ход добавляете урон: дао — дробящий, джинн — звук, ифрит — огонь, марид — холод.",
    },
  ],
  "genie-elemental-gift": {
    economy: "bonus",
    cost: { res: "genie-elemental-gift" },
    duration: "10 минут",
    stats: [{ label: "полёт", value: "30 фт" }],
    summary: "Вы летаете и можете парить. Постоянно — сопротивление урону вашей разновидности: дао — дробящему, джинн — звуку, ифрит — огню, марид — холоду.",
  },
  "genie-sanctuary-vessel": {
    economy: "passive",
    stats: [{ label: "к хитам", value: "+{prof}" }],
    summary: "Берёте в сосуд до пяти согласных видимых существ в 30 фт и можете выпускать их бонусным действием. Все выходят, когда выходите вы или сосуд разрушен. Проведя внутри не менее 10 минут, получают преимущества короткого отдыха. Тратящий кости хитов добавляет ваш бонус мастерства к восстановленным хитам.",
  },
  "genie-limited-wish": { economy: "action", summary: "Просите эффект любого заклинания до 6 уровня со временем накладывания «1 действие» из списка любого класса, без компонентов. Повторно — после 1к4 продолжительных отдыхов." },

  // ---------------- Order of Scribes ----------------
  "scribes-wizardly-quill": { economy: "bonus", summary: "Создаёте Крошечное перо без чернил: копирование заклинания в книгу — 2 минуты за уровень; бонусным действием стираете написанное им в 5 фт." },
  "scribes-awakened-spellbook": { economy: "passive", summary: "Книга служит фокусировкой; заклинание волшебника можно перекрасить в тип урона другого заклинания книги того же уровня, что и ячейка. Раз в продолжительный отдых ритуал — без лишних 10 минут." },
  "scribes-manifest-mind": [
    {
      economy: "bonus",
      uses: { max: 1, reset: "long" },
      range: "60 фт",
      summary: "Проявляете разум книги: призрачный объект с тусклым светом 10 фт и тёмным зрением 60 фт делится с вами увиденным и услышанным. Бонусным действием сдвигаете его на 30 фт. Повторно — после продолжительного отдыха или за ячейку.",
    },
    {
      name: "Пробуждение разума: заклинание через разум",
      economy: "none",
      cost: { res: "scribes-manifest-mind" },
      when: "накладываете заклинание в свой ход",
      summary: "Заклинание исходит из места разума, используя его чувства.",
    },
  ],
  "scribes-master-scrivener": { economy: "passive", summary: "После продолжительного отдыха пером создаёте свиток с заклинанием 1–2 уровня из книги: оно считается на уровень выше, читается действием и только вами. Свитки заклинаний пером — вдвое дешевле и быстрее." },
  "scribes-one-with-the-word": [
    { economy: "passive", summary: "Пока книга при вас, проверки Интеллекта (Магия) — с преимуществом." },
    {
      name: "Единство со словом: избежать урона",
      economy: "reaction",
      cost: { res: "scribes-one-with-the-word" },
      when: "вы получаете урон, пока разум книги проявлен",
      stats: [{ label: "сумма уровней", value: "3к6" }],
      summary: "Освобождаете разум и избегаете урона. Бросьте 3к6 и выберите заклинания с суммой уровней не меньше результата. Если их не хватает, хиты падают до 0. Заклинания исчезают из книги на 1к6 продолжительных отдыхов, и вы не можете накладывать их даже из другой книги или свитка.",
    },
  ],

  // ---------------- Bladesinging ----------------
  "bladesinging-training-in-war-and-song": { economy: "passive", summary: "Владение лёгкими доспехами, одним видом одноручного рукопашного оружия и навыком Выступление." },
  "bladesinging-bladesong": {
    economy: "bonus",
    cost: { res: "bladesinging-bladesong" },
    when: "без среднего и тяжёлого доспеха и щита",
    duration: "1 минута",
    stats: [{ label: "КД", value: "+{max(1, mod.int)}" }, { label: "скорость", value: "+10 фт" }, { label: "концентрация", value: "+{max(1, mod.int)}" }],
    summary: "Также преимущество на Ловкость (Акробатика). Песнь кончается при недееспособности, надевании среднего или тяжёлого доспеха или щита, или атаке оружием двумя руками.",
  },
  "bladesinging-extra-attack": { economy: "passive", stats: [{ label: "атаки", value: "{attacks}" }], summary: "Действием Атака вы атакуете дважды; одну атаку можно заменить заговором." },
  "bladesinging-song-of-defense": {
    economy: "reaction",
    cost: { slot: 1, label: "ячейка любого уровня" },
    when: "вы получаете урон во время песни клинка",
    stats: [{ label: "снижение", value: "5 × ур. ячейки" }],
    summary: "Тратите ячейку и уменьшаете урон на её уровень, умноженный на 5.",
  },
  "bladesinging-song-of-victory": { economy: "passive", stats: [{ label: "урон", value: "+{max(1, mod.int)}" }], summary: "Во время песни клинка к урону рукопашных атак оружием добавляется модификатор Интеллекта." },
};
