// Reference markup: SRD/PHB monk, fighter, rogue (+ Open Hand, Champion, Thief, their TCE class
// options), basic actions, Tavern Brawler. Other files follow the same style — see src/rules/acts.ts.
//
// Rules of the markup:
//  - summary: one or two sentences in own words, only what the rules text says;
//  - numbers go to stats / dice / save as {expr} templates over sheet vars
//    (prof, level, clevel, mod.*, score.*, lvl.<class>, cs.<class>.<key>, martial, attacks);
//  - passive features that only change numbers elsewhere get economy "passive" and a short summary.
import type { ActMap } from "../../rules/acts";

const KI_DC = "8 + prof + mod.wis";
const UNARMED = "{cs.monk.martial_arts.dice_count}к{martial} + {max(mod.str, mod.dex)}";

export const CORE: ActMap = {
  // ---------------- monk ----------------
  "monk-unarmored-defense": { economy: "passive", stats: [{ label: "КД", value: "{10 + mod.dex + mod.wis}" }], summary: "Без доспехов и щита ваш КД равен 10 + модификатор Ловкости + модификатор Мудрости." },
  "martial-arts": {
    economy: "bonus",
    when: "после действия Атака безоружным ударом или оружием монаха",
    stats: [{ label: "удар", value: UNARMED }, { label: "атака", value: "+{prof + max(mod.str, mod.dex)}" }],
    attacks: 1,
    summary: "Без доспехов и щита, без оружия или только с оружием монаха: можно использовать Ловкость для атаки и урона, а также кость боевых искусств вместо обычной кости урона. После действия Атака с этим оружием или безоружным ударом можно нанести один безоружный удар бонусным действием.",
  },
  ki: { economy: "passive", stats: [{ label: "ци", value: "{cs.monk.ki_points}" }, { label: "Сл ци", value: `{${KI_DC}}` }], summary: "Запас ци восстанавливается после короткого или продолжительного отдыха, если вы медитировали не менее 30 минут во время отдыха. Сл спасброска от ваших умений ци — {8 + prof + mod.wis}." },
  "flurry-of-blows": {
    economy: "bonus",
    cost: { res: "ki", n: 1 },
    when: "сразу после действия Атака",
    stats: [{ label: "удара", value: "2" }, { label: "атака", value: "+{prof + max(mod.str, mod.dex)}" }, { label: "урон", value: UNARMED }],
    attacks: 2,
    summary: "Два безоружных удара бонусным действием вместо одного.",
  },
  "patient-defense": { economy: "bonus", cost: { res: "ki", n: 1 }, duration: "до начала вашего хода", summary: "Действие Уклонение бонусным действием: атаки видимых вами существ по вам с помехой, спасброски Ловкости с преимуществом. Эффект теряется при недееспособности или снижении скорости до 0." },
  "step-of-the-wind": { economy: "bonus", cost: { res: "ki", n: 1 }, summary: "Отход или Рывок бонусным действием, и до конца хода дальность ваших прыжков удваивается." },
  "unarmored-movement-1": { economy: "passive", stats: [{ label: "скорость", value: "+{cs.monk.unarmored_movement} фт" }], summary: "Без доспехов и щита ваша скорость больше." },
  "unarmored-movement-2": { economy: "passive", summary: "Без доспехов и щита на своём ходу вы бегаете по вертикальным поверхностям и по жидкости, не падая." },
  "deflect-missiles": [
    {
      economy: "reaction",
      when: "в вас попали дальнобойной атакой оружием",
      dice: { expr: "1к10 + {mod.dex} + {clevel}", kind: "reduce", label: "Снижение урона" },
      stats: [{ label: "снижение", value: "1к10 + {mod.dex + clevel}" }],
      summary: "Уменьшаете урон от снаряда. Если урон снижен до 0 и снаряд помещается в ладони, можете поймать его свободной рукой.",
    },
    {
      name: "Бросок пойманного снаряда",
      economy: "none",
      cost: { res: "ki", n: 1 },
      when: "сразу после поимки снаряда, той же реакцией",
      range: "20/60 фт",
      stats: [{ label: "атака", value: "+{prof + max(mod.str, mod.dex)}" }],
      summary: "Бросаете пойманный снаряд как оружие монаха, с владением.",
    },
  ],
  "slow-fall": { economy: "reaction", when: "вы падаете", stats: [{ label: "снижение", value: "{5 * clevel}" }], summary: "Урон от падения уменьшается." },
  "monk-extra-attack": { economy: "passive", stats: [{ label: "атаки", value: "{attacks}" }], summary: "Действием Атака вы атакуете дважды." },
  "stunning-strike": {
    economy: "none",
    cost: { res: "ki", n: 1 },
    on: "hit-melee-weapon",
    when: "вы попали рукопашной атакой оружием",
    save: { ability: "con", dc: KI_DC, effect: "провал: ошеломлена до конца вашего следующего хода" },
    stats: [{ label: "Сл", value: `{${KI_DC}}` }],
    summary: "Цель совершает спасбросок Телосложения или становится ошеломлённой до конца вашего следующего хода.",
  },
  "ki-empowered-strikes": { economy: "passive", summary: "Ваши безоружные удары считаются магическими для преодоления сопротивления и иммунитета." },
  "monk-evasion": { economy: "passive", summary: "Спасбросок Ловкости от эффекта «половина урона при успехе»: успех — урона нет, провал — половина." },
  "stillness-of-mind": { economy: "action", summary: "Оканчиваете на себе один эффект, из-за которого вы очарованы или испуганы." },
  "purity-of-body": { economy: "passive", summary: "Иммунитет к болезням и яду." },
  "tongue-of-the-sun-and-moon": { economy: "passive", summary: "Вы понимаете речь на любом языке, а любое существо, понимающее хотя бы один язык, понимает вашу речь." },
  "diamond-soul": [
    { economy: "passive", summary: "Вы владеете всеми спасбросками." },
    { name: "Алмазная душа: переброс", economy: "none", cost: { res: "ki", n: 1 }, when: "вы провалили спасбросок", summary: "Перебрасываете спасбросок и берёте второй результат." },
  ],
  "monk-timeless-body": { economy: "passive", summary: "Вы не страдаете от немощи старости и не можете быть магически состарены. Вы всё ещё можете умереть от старости. Еда и вода вам не нужны." },
  "empty-body": [
    { economy: "action", cost: { res: "ki", n: 4 }, duration: "1 минута", summary: "Вы невидимы и получаете сопротивление всем видам урона, кроме урона силовым полем." },
    { name: "Пустое тело: проекция в астрал", economy: "action", cost: { res: "ki", n: 8 }, summary: "Накладываете заклинание проекция в астрал без материальных компонентов, только на себя." },
  ],
  "perfect-self": { economy: "passive", summary: "Если при броске инициативы у вас нет ци, вы получаете 4 ци." },
  // TCE monk options
  "dedicated-weapon": { economy: "passive", summary: "После короткого или продолжительного отдыха коснитесь простого или воинского оружия, которым владеете (не тяжёлого и не особого). Оно считается оружием монаха до следующего применения умения." },
  "ki-fueled-attack": {
    economy: "bonus",
    when: "вы потратили ци действием на этом ходу",
    stats: [{ label: "безоружная атака", value: "+{prof + max(mod.str, mod.dex)}" }, { label: "безоружный урон", value: UNARMED }],
    attacks: 1,
    summary: "Одна атака безоружным ударом или оружием монаха до конца хода.",
  },
  "quickened-healing": {
    economy: "action",
    cost: { res: "ki", n: 2 },
    dice: { expr: "1к{martial} + {prof}", kind: "heal", label: "Ускоренное исцеление" },
    stats: [{ label: "лечение", value: "1к{martial} + {prof}" }],
    summary: "Восстанавливаете хиты: кость боевых искусств + бонус мастерства.",
  },
  "focused-aim": {
    economy: "none",
    cost: { res: "ki", n: 1, label: "1–3 ци" },
    when: "вы промахнулись броском атаки",
    stats: [{ label: "к атаке", value: "+2 за ци" }],
    summary: "Тратите от 1 до 3 ци, каждая даёт +2 к этому броску атаки — промах может стать попаданием.",
  },
  // Way of the Open Hand
  // one of three effects per Flurry hit: three chips in the attack roll, the player picks one
  "open-hand-technique": [
    {
      name: "Ладонь: сбить с ног",
      economy: "none",
      on: "hit-pool-unarmed",
      when: "вы попали ударом Шквала ударов, один эффект на удар",
      save: { ability: "dex", dc: KI_DC, effect: "провал: падает ничком" },
      summary: "Цель совершает спасбросок Ловкости или падает ничком.",
    },
    {
      name: "Ладонь: оттолкнуть",
      economy: "none",
      on: "hit-pool-unarmed",
      when: "вы попали ударом Шквала ударов, один эффект на удар",
      save: { ability: "str", dc: KI_DC, effect: "провал: отталкиваете до 15 фт" },
      stats: [{ label: "толчок", value: "до 15 фт" }],
      summary: "Цель совершает спасбросок Силы или вы отталкиваете её от себя до 15 фт.",
    },
    {
      name: "Ладонь: без реакций",
      economy: "none",
      on: "hit-pool-unarmed",
      when: "вы попали ударом Шквала ударов, один эффект на удар",
      summary: "Без спасброска: до конца вашего следующего хода цель не может совершать реакции.",
    },
  ],
  "wholeness-of-body": {
    economy: "action",
    uses: { max: 1, reset: "long" },
    stats: [{ label: "лечение", value: "{3 * clevel}" }],
    summary: "Вы восстанавливаете хиты, равные утроенному уровню монаха.",
  },
  tranquility: { economy: "passive", stats: [{ label: "Сл · спас МДР", value: `{${KI_DC}}` }], summary: "В конце продолжительного отдыха на вас действует эффект заклинания убежище до начала следующего продолжительного отдыха. Эффект кончается досрочно, если вы атакуете или накладываете заклинание на врага." },
  "quivering-palm": [
    {
      economy: "none",
      cost: { res: "ki", n: 3 },
      on: "hit-unarmed",
      when: "вы попали безоружным ударом",
      duration: "{clevel} дней",
      summary: "Запускаете в теле цели смертельные вибрации. Позже вы можете их оборвать.",
    },
    {
      name: "Дрожащая ладонь: оборвать",
      economy: "action",
      save: { ability: "con", dc: KI_DC, effect: "провал: хиты падают до 0" },
      dice: { expr: "10к10", kind: "damage", type: "некротическая", label: "Дрожащая ладонь" },
      stats: [{ label: "Сл", value: `{${KI_DC}}` }, { label: "при успехе", value: "10к10" }],
      summary: "Цель на одном плане с вами совершает спасбросок Телосложения: провал — хиты падают до 0, успех — 10к10 некротического урона.",
    },
  ],

  // ---------------- fighter ----------------
  "fighter-fighting-style-archery": { economy: "passive", stats: [{ label: "дальн. атака", value: "+2" }], summary: "+2 к броскам атаки дальнобойным оружием." },
  "fighter-fighting-style-defense": { economy: "passive", stats: [{ label: "КД", value: "+1" }], summary: "+1 к КД, пока вы носите доспех." },
  "fighter-fighting-style-dueling": { economy: "passive", stats: [{ label: "урон", value: "+2" }], summary: "+2 к урону, когда в одной руке рукопашное оружие, а другого оружия нет." },
  "fighter-fighting-style-great-weapon-fighting": { economy: "passive", summary: "Двуручное или универсальное оружие двумя руками: 1 или 2 на кости урона можно перебросить один раз." },
  "fighter-fighting-style-protection": { economy: "reaction", when: "видимое вами существо атакует не вас, а цель в пределах 5 фт от вас", summary: "Помеха на этот бросок атаки. Нужен щит в руке." },
  "fighter-fighting-style-two-weapon-fighting": { economy: "passive", summary: "Атака второй рукой добавляет модификатор характеристики к урону." },
  "fighter-fighting-style-blind-fighting": { economy: "passive", stats: [{ label: "слепое зрение", value: "10 фт" }], summary: "В пределах 10 фт видите всё вне полного укрытия, даже в темноте и будучи ослеплённым. Невидимое существо видите, если оно от вас не спряталось." },
  "fighter-fighting-style-interception": {
    economy: "reaction",
    when: "видимое вами существо попало по цели, кроме вас, в пределах 5 фт от вас",
    dice: { expr: "1к10 + {prof}", kind: "reduce", label: "Перехват" },
    stats: [{ label: "снижение", value: "1к10 + {prof}" }],
    summary: "Уменьшаете урон этой цели (не ниже 0). Нужен щит, простое или воинское оружие.",
  },
  "fighter-fighting-style-superior-technique": { economy: "passive", stats: [{ label: "кость", value: "к6" }], summary: "Вы изучаете один приём мастера боевых искусств и получаете дополнительную кость превосходства к6. Сл приёма равна 8 + бонус мастерства + модификатор Силы или Ловкости на ваш выбор. Кость восстанавливается после короткого или продолжительного отдыха." },
  "fighter-fighting-style-thrown-weapon-fighting": { economy: "passive", stats: [{ label: "урон", value: "+2" }], summary: "Оружие с метательным свойством достаётся частью атаки, +2 к урону дальнобойной атакой им." },
  "fighter-fighting-style-unarmed-fighting": { economy: "passive", stats: [{ label: "удар", value: "1к6 + {mod.str}" }, { label: "урон при захвате", value: "1к4" }], summary: "Безоружный удар наносит 1к6 + модификатор Силы дробящего урона. Используйте к8 вместо к6, если в руках нет ни оружия, ни щита. В начале своего хода можете нанести схваченному вами существу 1к4 дробящего урона." },
  "second-wind": {
    economy: "bonus",
    cost: { res: "second-wind" },
    dice: { expr: "1к10 + {clevel}", kind: "heal", label: "Второе дыхание" },
    stats: [{ label: "лечение", value: "1к10 + {clevel}" }],
    summary: "Вы восстанавливаете хиты.",
  },
  "action-surge-1-use": { economy: "none", cost: { res: "action-surge" }, when: "на своём ходу", max: 16, addsAction: true, summary: "Вы совершаете одно дополнительное действие." },
  "action-surge-2-uses": { economy: "none", cost: { res: "action-surge" }, when: "на своём ходу, раз за ход", addsAction: true, summary: "Вы совершаете одно дополнительное действие. Два использования между отдыхами, но не больше одного за ход." },
  "extra-attack-1": { economy: "passive", max: 10, stats: [{ label: "атаки", value: "{attacks}" }], summary: "Действием Атака вы атакуете дважды." },
  "extra-attack-2": { economy: "passive", max: 19, stats: [{ label: "атаки", value: "{attacks}" }], summary: "Действием Атака вы атакуете трижды." },
  "extra-attack-3": { economy: "passive", stats: [{ label: "атаки", value: "{attacks}" }], summary: "Действием Атака вы атакуете четыре раза." },
  "indomitable-1-use": { economy: "none", cost: { res: "indomitable" }, when: "вы провалили спасбросок", max: 12, summary: "Перебрасываете спасбросок и берёте новый результат." },
  "indomitable-2-uses": { economy: "none", cost: { res: "indomitable" }, when: "вы провалили спасбросок", max: 16, summary: "Перебрасываете спасбросок и берёте новый результат." },
  "indomitable-3-uses": { economy: "none", cost: { res: "indomitable" }, when: "вы провалили спасбросок", summary: "Перебрасываете спасбросок и берёте новый результат." },
  "fighter-martial-versatility": { economy: "passive", summary: "При получении увеличения характеристик можно заменить боевой стиль или приём на другой." },
  // Champion
  "improved-critical": { economy: "passive", stats: [{ label: "крит", value: "19–20" }], summary: "Атаки оружием критуют на 19 и 20." },
  "remarkable-athlete": { economy: "passive", stats: [{ label: "к проверкам", value: "+{ceil(prof / 2)}" }], summary: "Половина бонуса мастерства к проверкам Силы, Ловкости и Телосложения без владения; прыжок с разбега длиннее на {mod.str} фт." },
  "additional-fighting-style": { economy: "passive", summary: "Вы выбираете второй боевой стиль." },
  "superior-critical": { economy: "passive", stats: [{ label: "крит", value: "18–20" }], summary: "Атаки оружием критуют на 18–20." },
  survivor: { economy: "passive", stats: [{ label: "в начале хода", value: "+{5 + mod.con} хитов" }], summary: "Если у вас не больше половины хитов (но не 0), в начале каждого хода вы восстанавливаете хиты." },

  // ---------------- rogue ----------------
  "rogue-expertise-1": { economy: "passive", summary: "Выберите два навыка, которыми владеете, либо такой навык и владение воровскими инструментами. Бонус мастерства удваивается в проверках с выбранными владениями." },
  "rogue-expertise-2": { economy: "passive", summary: "Бонус мастерства удваивается в проверках ещё с двумя выбранными владениями навыками или воровскими инструментами." },
  "sneak-attack": {
    economy: "none",
    perTurn: 1,
    on: "hit-weapon",
    when: "попадание фехтовальным или дальнобойным оружием с преимуществом или если другой враг цели находится в пределах 5 фт от неё, дееспособен, а у вас нет помехи",
    dice: { expr: "{cs.rogue.sneak_attack.dice_count}к6", kind: "damage", label: "Скрытая атака" },
    stats: [{ label: "урон", value: "{cs.rogue.sneak_attack.dice_count}к6" }],
    summary: "Раз в ход добавляете урон к попаданию. Преимущество не требуется, если другой дееспособный враг цели находится в пределах 5 фт от неё, а у вас нет помехи.",
  },
  "thieves-cant": { economy: "passive", summary: "Тайный язык и знаки воров: прячете сообщение в обычном разговоре." },
  "cunning-action": { economy: "bonus", summary: "Рывок, Отход или Засада бонусным действием." },
  "uncanny-dodge": { economy: "reaction", when: "видимый вами атакующий попал по вам атакой", summary: "Урон от этой атаки уменьшается вдвое." },
  "rogue-evasion": { economy: "passive", summary: "Спасбросок Ловкости от эффекта «половина урона при успехе»: успех — урона нет, провал — половина." },
  "reliable-talent": { economy: "passive", stats: [{ label: "минимум", value: "10" }], summary: "В проверках с владением результат к20 ниже 10 считается 10." },
  blindsense: { economy: "passive", stats: [{ label: "радиус", value: "10 фт" }], summary: "Если вы слышите, то знаете, где в пределах 10 фт спрятанное или невидимое существо." },
  "slippery-mind": { economy: "passive", summary: "Вы владеете спасбросками Мудрости." },
  elusive: { economy: "passive", summary: "Пока вы не недееспособны, броски атаки по вам не получают преимущества." },
  "stroke-of-luck": { economy: "none", uses: { max: 1, reset: "short" }, when: "вы промахнулись атакой по цели в пределах дистанции или провалили проверку", summary: "Промах становится попаданием, либо к20 проверки считается 20." },
  "steady-aim": { economy: "bonus", when: "вы ещё не перемещались на этом ходу", summary: "Преимущество на следующий бросок атаки в этом ходу, но скорость падает до 0 до конца хода." },
  // Thief
  "fast-hands": { economy: "bonus", summary: "Хитрым действием также: проверка Ловкости рук, обезвреживание ловушки или вскрытие замка воровскими инструментами, действие Использование предмета." },
  "second-story-work": { economy: "passive", stats: [{ label: "прыжок", value: "+{mod.dex} фт" }], summary: "Лазание не тратит дополнительное перемещение, прыжок с разбега длиннее." },
  "supreme-sneak": { economy: "passive", summary: "Преимущество на Скрытность, если за ход вы переместились не больше чем на половину скорости." },
  "use-magic-device": { economy: "passive", summary: "Вы игнорируете требования классов, рас и уровней при использовании магических предметов." },
  "thiefs-reflexes": { economy: "passive", summary: "Если вас не застали врасплох, в первом раунде у вас два хода: первый по вашей инициативе, второй по инициативе с вычетом 10." },

  // ---------------- feats ----------------
  "feat:tavern-brawler": { economy: "bonus", on: "hit-unarmed", when: "на своём ходу вы попали безоружным ударом или импровизированным оружием", summary: "Пытаетесь схватить цель." },

  // ---------------- basic actions ----------------
  "base:dash": { economy: "action", stats: [{ label: "перемещение", value: "+скорость" }], summary: "Вы получаете дополнительное перемещение на этот ход, равное вашей скорости." },
  "base:disengage": { economy: "action", summary: "До конца хода ваше перемещение не провоцирует атак по возможности." },
  "base:dodge": { economy: "action", duration: "до начала вашего хода", summary: "Атаки по вам с помехой, если вы видите атакующего. Спасброски Ловкости с преимуществом. Эффект теряется при недееспособности или снижении скорости до 0." },
  "base:help": { economy: "action", summary: "Союзник получает преимущество на следующую проверку для этой задачи до начала вашего следующего хода. Можно помочь с атакой по цели в пределах 5 фт от вас: первая атака союзника по ней до вашего следующего хода совершается с преимуществом." },
  "base:hide": { economy: "action", stats: [{ label: "проверка", value: "Скрытность" }], summary: "Проверка Ловкости (Скрытность), чтобы спрятаться." },
  "base:ready": { economy: "action", summary: "Назовите наблюдаемое условие. Если оно сработает до начала вашего следующего хода, вы можете реакцией выполнить выбранное действие или переместиться на расстояние в пределах скорости. Для подготовленного заклинания нужен обычный расход при накладывании, время накладывания в одно действие и концентрация до выпуска." },
  "base:search": { economy: "action", summary: "Проверка Мудрости (Внимательность) или Интеллекта (Анализ) — что-то ищете." },
  "base:use-object": { economy: "action", summary: "Используете предмет, требующий действия, или второй предмет за ход." },
  "base:grapple": { economy: "action", when: "вместо одной атаки действия Атака", stats: [{ label: "проверка", value: "Атлетика" }], summary: "Свободной рукой хватаете цель в пределах досягаемости, не более чем на один размер крупнее вас. Сила (Атлетика) против Силы (Атлетика) или Ловкости (Акробатика) цели на её выбор. При успехе цель схвачена, её скорость 0." },
  "base:shove": { economy: "action", when: "вместо одной атаки действия Атака", stats: [{ label: "проверка", value: "Атлетика" }], summary: "Выберите цель в пределах досягаемости, не более чем на один размер крупнее вас. Сила (Атлетика) против Силы (Атлетика) или Ловкости (Акробатика) цели на её выбор. При успехе сбиваете цель с ног или отталкиваете от себя на 5 фт." },
  "base:opportunity-attack": { economy: "reaction", when: "видимый враг покидает вашу досягаемость", summary: "Одна рукопашная атака по нему непосредственно перед выходом из досягаемости. Отход, телепортация и перемещение без расхода собственного перемещения, действия или реакции её не провоцируют." },
};
