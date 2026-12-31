# Запасы, цены и ограничения по ID

[Знаки и единицы](resources.md) · [Умения](flows/abilities.md) · [Отдых](flows/rest.md) · [Уровни](progression.md)

Это указатель для реализации. Технические ключи, коды возврата и формулы в таблицах не выводить игроку. Сначала найти владельца, затем его конкретный запас. Цена ссылается на остаток этого же источника. Нельзя завести отдельный счётчик на каждый тратящий приём или вычислить ресурс по русскому названию.

Короткий означает, что подходит и долгий отдых. В графе возврата показан базовый механизм каталога с явными исключениями. Условия профиля, эффекта и источника важнее кода reset. БМ — бонус мастерства персонажа, сокращения характеристик в формулах означают модификаторы. Условие в скобках добавляет единицу при выполнении. Уровень относится к классу владельца, если такой указан.

Изображение в строке действия берётся из [реестра умений](feature-icons.md). Значок **цены** задаёт [словарь](resources.md). Для собственного ограничения без специальной единицы уменьшенный рисунок владельца и число применений. В шапке запаса тот же знак, имя и остаток. Для отдельного права на магию — рисунок заклинания, источник и число применений. У ограничения по ходу — подпись момента и состояние, без выдуманных делений.

Прочерк в столбце расхода означает отсутствие явной ссылки cost.res в карточках. Проверить профиль, ручной учёт, собственные применения и особый переход. Число после # — индекс ненулевого варианта карточки в ACTS. Запись ×N обозначает цену одного применения. Ограничение в карточке и цена действуют совместно, если правило требует обоих.

## Базовые счётчики и особые права

| Ключ | Источник | Запас | Размер | Возврат | Расход в карточках |
| --- | --- | --- | --- | --- | --- |
| `rage` | [Варвар](classes/barbarian.md) | Ярость | по уровню, с 20 ∞ | долгий | `rage` ×1 |
| `bardic-inspiration` | [Бард](classes/bard.md) | Вдохновение барда | max(1, ХАР) · к6/8/10/12 | долгий, с 5 также короткий | 10 вариантов, см. [связи](#shared) |
| `channel-divinity` | [Жрец](classes/cleric.md) | Божественный канал | 1/2/3 с 2/6/18 ур. | короткий | 17 вариантов, см. [связи](#shared) |
| `channel-divinity-paladin` | [Паладин](classes/paladin.md) | Божественный канал | 1 с 3 ур. Общий с жрецом, см. MX-03 | короткий | 18 вариантов, см. [связи](#shared) |
| `wild-shape` | [Друид](classes/druid.md) | Дикий облик | 2 с 2 ур., с 20 ∞ | короткий | 9 вариантов, см. [связи](#shared) |
| `second-wind` | [Воин](classes/fighter.md) | Второе дыхание | 1 | короткий | `second-wind` ×1 |
| `action-surge` | [Воин](classes/fighter.md) | Всплеск действий | 1 с 2, 2 с 17, раз в ход | короткий | `action-surge-1-use` ×1, `action-surge-2-uses` ×1 |
| `indomitable` | [Воин](classes/fighter.md) | Упорный | 1/2/3 с 9/13/17 ур. | долгий | `indomitable-1-use` ×1, `indomitable-2-uses` ×1, `indomitable-3-uses` ×1 |
| `ki` | [Монах](classes/monk.md) | Ци | ур. монаха, начиная со 2 | короткий с медитацией 30 мин | 44 вариантов, см. [связи](#shared) |
| `divine-sense` | [Паладин](classes/paladin.md) | Божественное чувство | 1 + ХАР, при −1 доступно 0, см. paladin-25 | долгий | `divine-sense` ×1 |
| `lay-on-hands` | [Паладин](classes/paladin.md) | Наложение рук | 5 × ур. паладина, хиты | долгий | `lay-on-hands` ×1, `lay-on-hands#1` ×5 |
| `sorcery-points` | [Чародей](classes/sorcerer.md) | Единицы чародейства | ур. чародея со 2 | долгий | 21 вариантов, см. [связи](#shared) |
| `arcane-recovery` | [Волшебник](classes/wizard.md) | Магическое восстановление | 1 в день, сумма до округлённой вверх половины уровня, не выше V | применение в конце короткого отдыха | `arcane-recovery` ×1 |
| `breath-weapon` | Раса | Оружие дыхания | 1 у базового драконорождённого | короткий | `trait:breath-weapon` ×1, `feat:dragon-fear` ×1 |
| `relentless-endurance` | Раса | Непоколебимая стойкость | 1 при падении до 0 без мгновенной смерти | долгий | `trait:relentless-endurance` ×1 |
| `infernal-hellish-rebuke` | Раса | Адское возмездие | 1 с 3 ур. как II | долгий | — |
| `infernal-darkness` | Раса | Тьма | 1 с 5 ур. | долгий | — |
| `signature-spell:<id>` | [Волшебник](classes/wizard.md) | Фирменное заклинание | 1 на каждое выбранное на 20 ур. | короткий | — |

Обычные ячейки и ячейки договора хранятся отдельно от этих счётчиков. Сумма уровней восстановления не является ячейкой. Арканум привязан к конкретному выбору и уровню. Вдохновение мастера, если оно есть у героя, не тратит кость барда. Заряды вещи учитываются по экземпляру. [Раздельная оплата и пересечения](multiclass.md).

## Особые запасы

### Варвар · 6

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Магическая осведомлённость `path-of-wild-magic-magic-awareness` | [Варвар](classes/barbarian.md) · Путь дикой магии `path-of-wild-magic-magic-awareness` | БМ | долгий | `path-of-wild-magic-magic-awareness` ×1 |
| Поддерживающая магия `path-of-wild-magic-bolstering-magic` | [Варвар](classes/barbarian.md) · Путь дикой магии `path-of-wild-magic-bolstering-magic` | БМ | долгий | `path-of-wild-magic-bolstering-magic` ×1 |
| Заразная ярость `path-of-the-beast-infectious-fury` | [Варвар](classes/barbarian.md) · Путь зверя `path-of-the-beast-infectious-fury` | БМ | долгий | `path-of-the-beast-infectious-fury` ×1 |
| Зов охоты `path-of-the-beast-call-the-hunt` | [Варвар](classes/barbarian.md) · Путь зверя `path-of-the-beast-call-the-hunt` | БМ | долгий | `path-of-the-beast-call-the-hunt` ×1 |
| Совет предков `ancestral-guardian-consult-the-spirits` | [Варвар](classes/barbarian.md) · Путь предка-хранителя `ancestral-guardian-consult-the-spirits` | 1 | короткий | `ancestral-guardian-consult-the-spirits` ×1 |
| Фанатичное присутствие `zealot-zealous-presence` | [Варвар](classes/barbarian.md) · Путь фанатика `zealot-zealous-presence` | 1 | долгий | `zealot-zealous-presence` ×1 |

### Бард · 10

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Универсальная речь `college-of-eloquence-universal-speech` | [Бард](classes/bard.md) · Коллегия красноречия `college-of-eloquence-universal-speech` | 1 | долгий · также можно восстановить, потратив ячейку любого уровня | `college-of-eloquence-universal-speech` ×1 |
| Заразительное вдохновение `college-of-eloquence-infectious-inspiration` | [Бард](classes/bard.md) · Коллегия красноречия `college-of-eloquence-infectious-inspiration` | max(1, ХАР) | долгий | `college-of-eloquence-infectious-inspiration` ×1 |
| Созидательное выступление `college-of-creation-performance-of-creation` | [Бард](classes/bard.md) · Коллегия созидания `college-of-creation-performance-of-creation` | 1 | долгий · также восстанавливается, если потратить ячейку 2+ уровня | `college-of-creation-performance-of-creation` ×1 |
| Оживляющее выступление `college-of-creation-animating-performance` | [Бард](classes/bard.md) · Коллегия созидания `college-of-creation-animating-performance` | 1 | долгий · также восстанавливается, если потратить ячейку 3+ уровня | `college-of-creation-animating-performance` ×1 |
| Завораживающее выступление `glamour-enthralling-performance` | [Бард](classes/bard.md) · Коллегия очарования `glamour-enthralling-performance` | 1 | короткий | `glamour-enthralling-performance` ×1 |
| Мантия величия `glamour-mantle-of-majesty` | [Бард](classes/bard.md) · Коллегия очарования `glamour-mantle-of-majesty` | 1 | долгий | `glamour-mantle-of-majesty` ×1 |
| Несокрушимое величие `glamour-unbreakable-majesty` | [Бард](classes/bard.md) · Коллегия очарования `glamour-unbreakable-majesty` | 1 | короткий | `glamour-unbreakable-majesty` ×1 |
| Слова ужаса `whispers-words-of-terror` | [Бард](classes/bard.md) · Коллегия шёпотов `whispers-words-of-terror` | 1 | короткий | `whispers-words-of-terror` ×1 |
| Мантия шёпотов (тень) `whispers-mantle-of-whispers` | [Бард](classes/bard.md) · Коллегия шёпотов `whispers-mantle-of-whispers` | 1 | короткий | `whispers-mantle-of-whispers` ×1 |
| Знание тени `whispers-shadow-lore` | [Бард](classes/bard.md) · Коллегия шёпотов `whispers-shadow-lore` | 1 | долгий | `whispers-shadow-lore` ×1 |

### Жрец · 12

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Видения прошлого `knowledge-visions-of-the-past` | [Жрец](classes/cleric.md) · Домен знаний `knowledge-visions-of-the-past` | 1 | короткий | `knowledge-visions-of-the-past` ×1 |
| Защищающая вспышка `light-warding-flare` | [Жрец](classes/cleric.md) · Домен света `light-warding-flare` | max(1, МДР) | долгий | `light-warding-flare` ×1 |
| Гнев бури `tempest-wrath-of-the-storm` | [Жрец](classes/cleric.md) · Домен бури `tempest-wrath-of-the-storm` | max(1, МДР) | долгий | `tempest-wrath-of-the-storm` ×1 |
| Боевой священник `war-war-priest` | [Жрец](classes/cleric.md) · Домен войны `war-war-priest` | max(1, МДР) | долгий | `war-war-priest` ×1 |
| Праведное восстановление `cleric-harness-divine-power` | [Жрец](classes/cleric.md) `cleric-harness-divine-power` | 1 + (ур. класса >= 6) + (ур. класса >= 18) | долгий · возврат ячейки не выше половины БМ (вверх) | `cleric-harness-divine-power` ×1 |
| Ободряющая связь `peace-emboldening-bond` | [Жрец](classes/cleric.md) · Домен мира `peace-emboldening-bond` | БМ | долгий | `peace-emboldening-bond` ×1 |
| Воплощение закона `order-embodiment-of-the-law` | [Жрец](classes/cleric.md) · Домен порядка `order-embodiment-of-the-law` | max(1, МДР) | долгий | `order-embodiment-of-the-law` ×1 |
| Глаза ночи (поделиться зрением) `twilight-eyes-of-night` | [Жрец](classes/cleric.md) · Домен сумерек `twilight-eyes-of-night` | 1 | долгий · также восстанавливается, если потратить ячейку любого уровня | `twilight-eyes-of-night#1` ×1 |
| Шаги ночи `twilight-steps-of-night` | [Жрец](classes/cleric.md) · Домен сумерек `twilight-steps-of-night` | БМ | долгий | `twilight-steps-of-night` ×1 |
| Благословение кузницы `forge-blessing-of-the-forge` | [Жрец](classes/cleric.md) · Домен кузни `forge-blessing-of-the-forge` | 1 | долгий | `forge-blessing-of-the-forge` ×1 |
| Глаза могилы `grave-eyes-of-the-grave` | [Жрец](classes/cleric.md) · Домен упокоения `grave-eyes-of-the-grave` | max(1, МДР) | долгий | `grave-eyes-of-the-grave` ×1 |
| Страж на пороге смерти `grave-sentinel-at-deaths-door` | [Жрец](classes/cleric.md) · Домен упокоения `grave-sentinel-at-deaths-door` | max(1, МДР) | долгий | `grave-sentinel-at-deaths-door` ×1 |

### Друид · 10

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Прижигающее пламя `wildfire-cauterizing-flames` | [Друид](classes/druid.md) · Круг дикого огня `wildfire-cauterizing-flames` | БМ | долгий | `wildfire-cauterizing-flames` ×1 |
| Огненное возрождение `wildfire-blazing-revival` | [Друид](classes/druid.md) · Круг дикого огня `wildfire-blazing-revival` | 1 | долгий | `wildfire-blazing-revival` ×1 |
| Направленный снаряд без ячейки `stars-star-map-guiding-bolt` | [Друид](classes/druid.md) · Круг звёзд `stars-star-map` | БМ | долгий | `stars-star-map#1` ×1 |
| Космическое знамение `stars-cosmic-omen` | [Друид](classes/druid.md) · Круг звёзд `stars-cosmic-omen` | БМ | долгий | `stars-cosmic-omen` ×1 |
| Грибковая инфекция `spores-fungal-infestation` | [Друид](classes/druid.md) · Круг спор `spores-fungal-infestation` | max(1, МДР) | долгий | `spores-fungal-infestation` ×1 |
| Тотем духов `shepherd-spirit-totem` | [Друид](classes/druid.md) · Круг пастыря `shepherd-spirit-totem` | 1 | короткий | `shepherd-spirit-totem` ×1 |
| Верные призванные `shepherd-faithful-summons` | [Друид](classes/druid.md) · Круг пастыря `shepherd-faithful-summons` | 1 | долгий | `shepherd-faithful-summons` ×1 |
| Утешение Летнего Двора `dreams-balm-of-the-summer-court` | [Друид](classes/druid.md) · Круг снов `dreams-balm-of-the-summer-court` | ур. класса · к6 | долгий | `dreams-balm-of-the-summer-court` ×1 |
| Скрытые пути `dreams-hidden-paths` | [Друид](classes/druid.md) · Круг снов `dreams-hidden-paths` | max(1, МДР) | долгий | `dreams-hidden-paths` ×1, `dreams-hidden-paths#1` ×1 |
| Странник во снах `dreams-walker-in-dreams` | [Друид](classes/druid.md) · Круг снов `dreams-walker-in-dreams` | 1 | долгий | `dreams-walker-in-dreams` ×1 |

### Воин · 10

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Кости превосходства `superiority-dice` | [Воин](classes/fighter.md) · Мастер боевых искусств `battle-master-combat-superiority` | 4 + (ур. класса >= 7) + (ур. класса >= 15) · 3 ур. к8, 10 ур. к10, 18 ур. к12 | короткий | 23 вариантов, см. [связи](#shared) |
| Кость превосходства (Превосходная техника) `superior-technique-die` | [Воин](classes/fighter.md) `fighter-fighting-style-superior-technique` | 1 · к6 | короткий | — |
| Кости псионической энергии `psi-warrior-psionic-dice` | [Воин](classes/fighter.md) · Пси-воин `psi-warrior-psionic-power` | 2 * БМ · 3 ур. к6, 5 ур. к8, 11 ур. к10, 17 ур. к12 | долгий, одно особое восстановление между отдыхами · бонусным действием можно вернуть одну кость (раз за короткий/долгий отдых) | `psi-warrior-psionic-power` ×1, `psi-warrior-psionic-power#1` ×1, `psi-warrior-guarded-mind` ×1 |
| Мощь великана `rune-knight-giants-might` | [Воин](classes/fighter.md) · Рунный рыцарь `rune-knight-giants-might` | БМ | долгий | `rune-knight-giants-might` ×1 |
| Рунический щит `rune-knight-runic-shield` | [Воин](classes/fighter.md) · Рунный рыцарь `rune-knight-runic-shield` | БМ | долгий | `rune-knight-runic-shield` ×1 |
| Непоколебимая метка (особые атаки) `cavalier-unwavering-mark` | [Воин](classes/fighter.md) · Кавалерист `cavalier-unwavering-mark` | max(1, СИЛ) | долгий | `cavalier-unwavering-mark#1` ×1 |
| Защитный маневр `cavalier-warding-maneuver` | [Воин](classes/fighter.md) · Кавалерист `cavalier-warding-maneuver` | max(1, ТЕЛ) | долгий | `cavalier-warding-maneuver` ×1 |
| Магический выстрел `arcane-archer-arcane-shot` | [Воин](classes/fighter.md) · Мистический лучник `arcane-archer-arcane-shot` | 2 | короткий | 8 вариантов, см. [связи](#shared) |
| Боевой дух `samurai-fighting-spirit` | [Воин](classes/fighter.md) · Самурай `samurai-fighting-spirit` | 3 | долгий | `samurai-fighting-spirit` ×1 |
| Стойкость перед смертью `samurai-strength-before-death` | [Воин](classes/fighter.md) · Самурай `samurai-strength-before-death` | 1 | долгий | `samurai-strength-before-death` ×1 |

### Монах · 1

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Рука абсолютного милосердия `mercy-hand-of-ultimate-mercy` | [Монах](classes/monk.md) · Путь милосердия `mercy-hand-of-ultimate-mercy` | 1 | долгий | — |

### Паладин · 12

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Бессмертный страж `ancients-undying-sentinel` | [Паладин](classes/paladin.md) · Клятва Древних `ancients-undying-sentinel` | 1 | долгий | `ancients-undying-sentinel` ×1 |
| Древний чемпион `ancients-elder-champion` | [Паладин](classes/paladin.md) · Клятва Древних `ancients-elder-champion` | 1 | долгий | `ancients-elder-champion` ×1 |
| Мстящий ангел `vengeance-avenging-angel` | [Паладин](classes/paladin.md) · Клятва мести `vengeance-avenging-angel` | 1 | долгий | `vengeance-avenging-angel` ×1 |
| Возвышенный чемпион `crown-exalted-champion` | [Паладин](classes/paladin.md) · Клятва короны `crown-exalted-champion` | 1 | долгий | `crown-exalted-champion` ×1 |
| Праведное восстановление `paladin-harness-divine-power` | [Паладин](classes/paladin.md) `paladin-harness-divine-power` | 1 + (ур. класса >= 7) + (ур. класса >= 15) | долгий · возврат ячейки не выше половины БМ (вверх) | `paladin-harness-divine-power` ×1 |
| Блестящая оборона `glory-glorious-defense` | [Паладин](classes/paladin.md) · Клятва славы `glory-glorious-defense` | max(1, ХАР) | долгий | `glory-glorious-defense` ×1 |
| Живая легенда `glory-living-legend` | [Паладин](classes/paladin.md) · Клятва славы `glory-living-legend` | 1 | долгий · также восстанавливается, если потратить ячейку 5 уровня | `glory-living-legend` ×1 |
| Оплот смертных `watchers-mortal-bulwark` | [Паладин](classes/paladin.md) · Клятва смотрителей `watchers-mortal-bulwark` | 1 | долгий · также восстанавливается, если потратить ячейку 5 уровня | `watchers-mortal-bulwark` ×1 |
| Вероломный удар `treachery-strike` | [Паладин](classes/paladin.md) · Клятва вероломства `treachery-aura` | 3 | короткий | `treachery-aura#1` ×1 |
| Побег негодяя `treachery-escape` | [Паладин](classes/paladin.md) · Клятва вероломства `treachery-escape` | 1 | короткий | `treachery-escape` ×1 |
| Воплощение обмана `treachery-icon` | [Паладин](classes/paladin.md) · Клятва вероломства `treachery-icon` | 1 | долгий | `treachery-icon` ×1 |
| Непобедимый покоритель `conquest-invincible-conqueror` | [Паладин](classes/paladin.md) · Клятва покорения `conquest-invincible-conqueror` | 1 | долгий | `conquest-invincible-conqueror` ×1 |

### Следопыт · 10

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Неутомимый `deft-explorer-tireless` | [Следопыт](classes/ranger.md) `deft-explorer-tireless` | БМ | долгий · врем. хиты 1к8 + МДР | `deft-explorer-tireless` ×1 |
| Предпочтительный противник `favored-foe` | [Следопыт](classes/ranger.md) `favored-foe` | БМ · 1 ур. к4, 6 ур. к6, 14 ур. к8 | долгий | `favored-foe` ×1 |
| Природная завеса `natures-veil` | [Следопыт](classes/ranger.md) `natures-veil` | БМ | долгий | `natures-veil` ×1 |
| Туманный странник `fey-wanderer-misty-wanderer` | [Следопыт](classes/ranger.md) · Странник фей `fey-wanderer-misty-wanderer` | max(1, МДР) | долгий | `fey-wanderer-misty-wanderer` ×1 |
| Извивающаяся волна `swarmkeeper-writhing-tide` | [Следопыт](classes/ranger.md) · Хранитель роя `swarmkeeper-writhing-tide` | БМ | долгий | `swarmkeeper-writhing-tide` ×1 |
| Растворение в рое `swarmkeeper-swarming-dispersal` | [Следопыт](classes/ranger.md) · Хранитель роя `swarmkeeper-swarming-dispersal` | БМ | долгий | `swarmkeeper-swarming-dispersal` ×1 |
| Обнаружить портал `horizon-walker-detect-portal` | [Следопыт](classes/ranger.md) · Странник горизонта `horizon-walker-detect-portal` | 1 | короткий | `horizon-walker-detect-portal` ×1 |
| Эфирный шаг `horizon-walker-ethereal-step` | [Следопыт](classes/ranger.md) · Странник горизонта `horizon-walker-ethereal-step` | 1 | короткий | `horizon-walker-ethereal-step` ×1 |
| Охотничьи чувства `monster-slayer-hunters-sense` | [Следопыт](classes/ranger.md) · Убийца монстров `monster-slayer-hunters-sense` | max(1, МДР) | долгий, вопреки short в каталоге | `monster-slayer-hunters-sense` ×1 |
| Враг заклинателя `monster-slayer-magic-users-nemesis` | [Следопыт](classes/ranger.md) · Убийца монстров `monster-slayer-magic-users-nemesis` | 1 | короткий | `monster-slayer-magic-users-nemesis` ×1 |

### Плут · 8

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Вор заклинаний `arcane-trickster-spell-thief` | [Плут](classes/rogue.md) · Мистический ловкач `arcane-trickster-spell-thief` | 1 | долгий | `arcane-trickster-spell-thief` ×1 |
| Могильные вопли `phantom-wails-from-the-grave` | [Плут](classes/rogue.md) · Фантом `phantom-wails-from-the-grave` | БМ | долгий | `phantom-wails-from-the-grave` ×1 |
| Призрачная походка `phantom-ghost-walk` | [Плут](classes/rogue.md) · Фантом `phantom-ghost-walk` | 1 | долгий · также можно восстановить, уничтожив безделушку | `phantom-ghost-walk` ×1 |
| Кости псионической энергии `soulknife-psionic-dice` | [Плут](classes/rogue.md) · Клинок душ `soulknife-psionic-power` | 2 * БМ · 3 ур. к6, 5 ур. к8, 11 ур. к10, 17 ур. к12 | долгий, одно особое восстановление между отдыхами · бонусным действием можно вернуть одну кость (раз за короткий/долгий отдых) | `soulknife-psionic-power#1` ×1, `soulknife-psionic-power#2` ×1, `soulknife-soul-blades` ×1, `soulknife-soul-blades#1` ×1 |
| Психическая завеса `soulknife-psychic-veil` | [Плут](classes/rogue.md) · Клинок душ `soulknife-psychic-veil` | 1 | долгий · также можно восстановить, потратив кость псионической энергии | `soulknife-psychic-veil` ×1 |
| Раздирание разума `soulknife-rend-mind` | [Плут](classes/rogue.md) · Клинок душ `soulknife-rend-mind` | 1 | долгий · также можно восстановить, потратив 3 кости псионической энергии | `soulknife-rend-mind` ×1 |
| Мастер дуэлянт `swashbuckler-master-duelist` | [Плут](classes/rogue.md) · Дуэлянт `swashbuckler-master-duelist` | 1 | короткий | `swashbuckler-master-duelist` ×1 |
| Безошибочный взгляд `inquisitive-unerring-eye` | [Плут](classes/rogue.md) · Сыщик `inquisitive-unerring-eye` | max(1, МДР) | долгий | `inquisitive-unerring-eye` ×1 |

### Чародей · 9

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Поток хаоса `wild-magic-tides-of-chaos` | [Чародей](classes/sorcerer.md) · Дикая магия `wild-magic-tides-of-chaos` | 1 | долгий · также восстанавливается после волны дикой магии, вызванной Мастером | `wild-magic-tides-of-chaos` ×1 |
| Искажающий взрыв `aberrant-mind-warping-implosion` | [Чародей](classes/sorcerer.md) · Аберрантный разум `aberrant-mind-warping-implosion` | 1 | долгий · также можно восстановить, потратив 5 единиц чародейства | `aberrant-mind-warping-implosion` ×1 |
| Восстановление баланса `clockwork-soul-restore-balance` | [Чародей](classes/sorcerer.md) · Заводная душа `clockwork-soul-restore-balance` | БМ | долгий | `clockwork-soul-restore-balance` ×1 |
| Медитация порядка `clockwork-soul-trance-of-order` | [Чародей](classes/sorcerer.md) · Заводная душа `clockwork-soul-trance-of-order` | 1 | долгий · также можно восстановить, потратив 5 единиц чародейства | `clockwork-soul-trance-of-order` ×1 |
| Заводная кавалькада `clockwork-soul-clockwork-cavalcade` | [Чародей](classes/sorcerer.md) · Заводная душа `clockwork-soul-clockwork-cavalcade` | 1 | долгий · также можно восстановить, потратив 7 единиц чародейства | `clockwork-soul-clockwork-cavalcade` ×1 |
| Любимчик богов `divine-soul-favored-by-the-gods` | [Чародей](classes/sorcerer.md) · Божественная душа `divine-soul-favored-by-the-gods` | 1 | короткий | `divine-soul-favored-by-the-gods` ×1 |
| Неземное восстановление `divine-soul-unearthly-recovery` | [Чародей](classes/sorcerer.md) · Божественная душа `divine-soul-unearthly-recovery` | 1 | долгий | `divine-soul-unearthly-recovery` ×1 |
| Сила могилы `shadow-magic-strength-of-the-grave` | [Чародей](classes/sorcerer.md) · Теневая магия `shadow-magic-strength-of-the-grave` | 1 | долгий | `shadow-magic-strength-of-the-grave` ×1 |
| Душа ветра (раздать полёт) `storm-sorcery-wind-soul` | [Чародей](classes/sorcerer.md) · Штормовое колдовство `storm-sorcery-wind-soul` | 1 | короткий | `storm-sorcery-wind-soul#1` ×1 |

### Колдун · 20

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Фейская внешность `archfey-fey-presence` | [Колдун](classes/warlock.md) · Архифея `archfey-fey-presence` | 1 | короткий | `archfey-fey-presence` ×1 |
| Туманное исчезновение `archfey-misty-escape` | [Колдун](classes/warlock.md) · Архифея `archfey-misty-escape` | 1 | короткий | `archfey-misty-escape` ×1 |
| Тёмное исступление `archfey-dark-delirium` | [Колдун](classes/warlock.md) · Архифея `archfey-dark-delirium` | 1 | короткий | `archfey-dark-delirium` ×1 |
| Энтропическая опека `great-old-one-entropic-ward` | [Колдун](classes/warlock.md) · Великий Древний `great-old-one-entropic-ward` | 1 | короткий | `great-old-one-entropic-ward` ×1 |
| Отринув смерть `undying-defy-death` | [Колдун](classes/warlock.md) · Бессмертные `undying-defy-death` | 1 | долгий | `undying-defy-death` ×1 |
| Нерушимая жизнь `undying-indestructible-life` | [Колдун](classes/warlock.md) · Бессмертные `undying-indestructible-life` | 1 | короткий | `undying-indestructible-life` ×1 |
| Защита талисмана `protection-of-the-talisman` | [Колдун](classes/warlock.md) `eldritch-invocation-protection-of-the-talisman` | БМ · к4 | долгий | `eldritch-invocation-protection-of-the-talisman` ×1 |
| Связь с талисманом `bond-of-the-talisman` | [Колдун](classes/warlock.md) `eldritch-invocation-bond-of-the-talisman` | БМ | долгий | `eldritch-invocation-bond-of-the-talisman` ×1 |
| Талисман `pact-of-the-talisman` | [Колдун](classes/warlock.md) `pact-of-the-talisman` | БМ · к4 | долгий | `pact-of-the-talisman` ×1 |
| Щупальце из глубин `fathomless-tentacle-of-the-deeps` | [Колдун](classes/warlock.md) · Бездонный `fathomless-tentacle-of-the-deeps` | БМ | долгий | `fathomless-tentacle-of-the-deeps` ×1 |
| Бездонное погружение `fathomless-fathomless-plunge` | [Колдун](classes/warlock.md) · Бездонный `fathomless-fathomless-plunge` | 1 | долгий | `fathomless-fathomless-plunge` ×1 |
| Передышка на дне бутылки `genie-genies-vessel-bottles-respite` | [Колдун](classes/warlock.md) · Гений `genie-genies-vessel` | 1 | долгий | `genie-genies-vessel#1` ×1 |
| Стихийный дар (полёт) `genie-elemental-gift` | [Колдун](classes/warlock.md) · Гений `genie-elemental-gift` | БМ | долгий | `genie-elemental-gift` ×1 |
| Гробница Левистуса `tomb-of-levistus` | [Колдун](classes/warlock.md) `tomb-of-levistus` | 1 | короткий | `tomb-of-levistus` ×1 |
| Плащ мух `cloak-of-flies` | [Колдун](classes/warlock.md) `cloak-of-flies` | 1 | короткий | `cloak-of-flies` ×1 |
| Призрачный взор `ghostly-gaze` | [Колдун](classes/warlock.md) `ghostly-gaze` | 1 | короткий | `ghostly-gaze` ×1 |
| Побег обманщика `act:tricksters-escape` | [Колдун](classes/warlock.md) `tricksters-escape` | 1 | долгий | `tricksters-escape` ×1 |
| Проклятие Ведьмовского клинка `hexblade-hexblades-curse` | [Колдун](classes/warlock.md) · Ведьмовской клинок `hexblade-hexblades-curse` | 1 | короткий | `hexblade-hexblades-curse` ×1 |
| Проклятый спектр `hexblade-accursed-specter` | [Колдун](classes/warlock.md) · Ведьмовской клинок `hexblade-accursed-specter` | 1 | долгий | `hexblade-accursed-specter` ×1 |
| Лечащий свет `celestial-healing-light` | [Колдун](classes/warlock.md) · Небожитель `celestial-healing-light` | 1 + ур. класса · к6 | долгий · за раз не больше кубов, чем модификатор ХАР (минимум 1) | `celestial-healing-light` ×1 |
| Жгучее возмездие `celestial-searing-vengeance` | [Колдун](classes/warlock.md) · Небожитель `celestial-searing-vengeance` | 1 | долгий | `celestial-searing-vengeance` ×1 |

### Волшебник · 12

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Магическая защита (хиты) `abjuration-arcane-ward` | [Волшебник](classes/wizard.md) · Школа Ограждения `abjuration-arcane-ward` | 2 * ур. класса + ИНТ | создание и подпитка по Ограждению, см. волшебника · хиты защиты, восстанавливаются на 2 × уровень заклинания Ограждения | — |
| Безопасное перемещение `conjuration-benign-transposition` | [Волшебник](classes/wizard.md) · Школа Вызова `conjuration-benign-transposition` | 1 | долгий · также восстанавливается при наложении заклинания Вызова 1+ уровня | `conjuration-benign-transposition` ×1 |
| Знамение (броски к20) `divination-portent` | [Волшебник](classes/wizard.md) · Школа Прорицания `divination-portent` | 2 + (ур. класса >= 14) | долгий | `divination-portent` ×1 |
| Третий глаз `divination-the-third-eye` | [Волшебник](classes/wizard.md) · Школа Прорицания `divination-the-third-eye` | 1 | короткий | `divination-the-third-eye` ×1 |
| Инстинктивное очарование `enchantment-instinctive-charm` | [Волшебник](classes/wizard.md) · Школа Очарования `enchantment-instinctive-charm` | 1 | долгий · после успешного спасброска цели умение недоступно до отдыха | `enchantment-instinctive-charm` ×1 |
| Собственная иллюзорность `illusion-illusory-self` | [Волшебник](classes/wizard.md) · Школа Иллюзии `illusion-illusory-self` | 1 | короткий | `illusion-illusory-self` ×1 |
| Перевёртыш `transmutation-shapechanger` | [Волшебник](classes/wizard.md) · Школа Преобразования `transmutation-shapechanger` | 1 | короткий | `transmutation-shapechanger` ×1 |
| Гений преобразования `transmutation-master-transmuter` | [Волшебник](classes/wizard.md) · Школа Преобразования `transmutation-master-transmuter` | 1 | долгий | `transmutation-master-transmuter` ×1 |
| Пробуждение разума (колдовство через разум) `scribes-manifest-mind` | [Волшебник](classes/wizard.md) · Орден писцов `scribes-manifest-mind` | БМ | долгий | `scribes-manifest-mind#1` ×1 |
| Единство со словом `scribes-one-with-the-word` | [Волшебник](classes/wizard.md) · Орден писцов `scribes-one-with-the-word` | 1 | долгий | `scribes-one-with-the-word#1` ×1 |
| Песнь клинка `bladesinging-bladesong` | [Волшебник](classes/wizard.md) · Песнь клинка `bladesinging-bladesong` | БМ | долгий | `bladesinging-bladesong` ×1 |
| Всплески мощи `war-magic-power-surge` | [Волшебник](classes/wizard.md) · Военная магия `war-magic-power-surge` | max(1, ИНТ) | долгий → 1, короткий при нуле → 1 · после долгого отдыха остаётся 1, +1 за отмену заклинания, +1 после короткого отдыха при пустом запасе, доп. урон силовым полем = уровень волшебника / 2 | `war-magic-power-surge` ×1 |

### Изобретатель · 10

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Проблеск гениальности `flash-of-genius` | [Изобретатель](classes/artificer.md) `artificer-flash-of-genius` | max(1, ИНТ) | долгий | `artificer-flash-of-genius` ×1 |
| Хранящий заклинания предмет `spell-storing-item` | [Изобретатель](classes/artificer.md) `artificer-spell-storing-item` | 2 * max(1, ИНТ) | до исчерпания или замены записи, отдых не заряжает · использований сохранённого заклинания | `artificer-spell-storing-item` ×1 |
| Экспериментальные эликсиры `experimental-elixir` | [Изобретатель](classes/artificer.md) · Алхимик `alchemist-experimental-elixir` | 1 + (ур. класса >= 6) + (ур. класса >= 15) | долгий · создаются после долгого отдыха, дополнительные — за ячейку 1+ уровня | `alchemist-experimental-elixir` ×1 |
| Малое восстановление (реагенты) `restorative-reagents` | [Изобретатель](classes/artificer.md) · Алхимик `alchemist-restorative-reagents` | max(1, ИНТ) | долгий | `alchemist-restorative-reagents#1` ×1 |
| Высшее восстановление (мастерство) `chemical-mastery-greater-restoration` | [Изобретатель](classes/artificer.md) · Алхимик `alchemist-chemical-mastery` | 1 | долгий | `alchemist-chemical-mastery#1` ×1 |
| Полное исцеление (мастерство) `chemical-mastery-heal` | [Изобретатель](classes/artificer.md) · Алхимик `alchemist-chemical-mastery` | 1 | долгий | `alchemist-chemical-mastery#2` ×1 |
| Мистическая пушка `eldritch-cannon` | [Изобретатель](classes/artificer.md) · Артиллерист `artillerist-eldritch-cannon` | 1 | долгий · дополнительная пушка — за ячейку заклинаний | `artillerist-eldritch-cannon` ×1 |
| Магическая встряска `arcane-jolt` | [Изобретатель](classes/artificer.md) · Боевой кузнец `battle-smith-arcane-jolt` | max(1, ИНТ) | долгий · 2к6, на 15 уровне 4к6 | `battle-smith-arcane-jolt` ×1 |
| Защитное поле (страж) `defensive-field` | [Изобретатель](classes/artificer.md) · Бронник `armorer-armor-model` | БМ | долгий · временные хиты = уровень изобретателя | `armorer-armor-model#2` ×1 |
| Идеальная броня: страж `armorer-guardian-pull` | [Изобретатель](classes/artificer.md) · Бронник `armorer-perfected-armor` | БМ | долгий | `armorer-perfected-armor` ×1 |

### Раса · 15

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Исцеляющие руки `mpmm-healing-hands` | Раса `trait:mpmm-healing-hands` | 1 | долгий | `trait:mpmm-healing-hands` ×1 |
| Небесное откровение `mpmm-celestial-revelation` | Раса `trait:mpmm-celestial-revelation` | 1 | долгий | `trait:mpmm-radiant-soul` ×1, `trait:mpmm-radiant-consumption` ×1, `trait:mpmm-necrotic-shroud` ×1 |
| Фейский шаг `fey-step` | Раса `trait:fey-step` | 1 | короткий | `trait:fey-step` ×1 |
| Благословение Королевы Воронов `blessing-of-the-raven-queen` | Раса `trait:blessing-of-the-raven-queen` | 1 | долгий | `trait:blessing-of-the-raven-queen` ×1 |
| Исцеляющие руки `healing-hands` | Раса `trait:healing-hands` | 1 | долгий · хиты = ваш уровень | `trait:healing-hands` ×1 |
| Сияющая душа `radiant-soul` | Раса `trait:radiant-soul` | 1 | долгий · с 3 уровня, доп. урон излучением = уровень | `trait:radiant-soul` ×1 |
| Испускание сияния `radiant-consumption` | Раса `trait:radiant-consumption` | 1 | долгий · с 3 уровня | `trait:radiant-consumption` ×1 |
| Саван смерти `necrotic-shroud` | Раса `trait:necrotic-shroud` | 1 | долгий · с 3 уровня | `trait:necrotic-shroud` ×1 |
| Незримая поступь `hidden-step` | Раса `trait:hidden-step` | 1 | короткий | `trait:hidden-step` ×1 |
| Выносливость камня `stones-endurance` | Раса `trait:stones-endurance` | 1 · к12 | короткий · реакция: урон − (к12 + ТЕЛ) | `trait:stones-endurance` ×1 |
| Голодная пасть `hungry-jaws` | Раса `trait:hungry-jaws` | 1 | короткий | `trait:hungry-jaws` ×1 |
| Внезапное нападение `surprise-attack` | Раса `trait:surprise-attack` | 1 | короткий · один раз за бой, +2к6 | `trait:surprise-attack` ×1 |
| Разъярённая мелкота `fury-of-the-small` | Раса `trait:fury-of-the-small` | 1 | короткий · доп. урон = уровень | `trait:fury-of-the-small` ×1 |
| Склонись, съёжься и умоляй `grovel-cower-and-beg` | Раса `trait:grovel-cower-and-beg` | 1 | короткий | `trait:grovel-cower-and-beg` ×1 |
| Сохранить лицо `saving-face` | Раса `trait:saving-face` | 1 | короткий · бонус = числу видимых союзников в 30 фт (макс. +5) | `trait:saving-face` ×1 |

### Черта · 5

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Очки удачи `luck-points` | Черта `feat:lucky` | 3 | долгий | `feat:lucky` ×1 |
| Единицы чародейства (Адепт метамагии) `metamagic-adept-points` | Черта `feat:metamagic-adept` | 2 | долгий | `feat:metamagic-adept` ×1 |
| Второй шанс `second-chance` | Черта `feat:second-chance` | 1 | короткий · также восстанавливается броском инициативы в начале боя | `feat:second-chance` ×1 |
| Исчезновение `fade-away` | Черта `feat:fade-away` | 1 | короткий | `feat:fade-away` ×1 |
| Орочье буйство `orcish-fury` | Черта `feat:orcish-fury` | 1 | короткий | `feat:orcish-fury` ×1 |

## Личные применения приёма

### Жрец · 1

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Божественное вмешательство `act:divine-intervention` | [Жрец](classes/cleric.md) `divine-intervention` | 1 | после успеха 7 дней, иначе долгий | — |

### Друид · 1

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Естественное восстановление `act:natural-recovery` | [Друид](classes/druid.md) · Круг земли `natural-recovery` | 1 | раз в день на коротком отдыхе | — |

### Воин · 11

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Псионическая сила: телекинетическое передвижение `act:psi-warrior-psionic-power#2` | [Воин](classes/fighter.md) · Пси-воин `psi-warrior-psionic-power` | 1 | короткий | — |
| Псионическая сила: вернуть кость `act:psi-warrior-psionic-power#3` | [Воин](classes/fighter.md) · Пси-воин `psi-warrior-psionic-power` | 1 | короткий | — |
| Усиленный пси-прыжок `act:psi-warrior-telekinetic-adept` | [Воин](classes/fighter.md) · Пси-воин `psi-warrior-telekinetic-adept` | 1 | короткий | — |
| Оплот силы `act:psi-warrior-bulwark-of-force` | [Воин](classes/fighter.md) · Пси-воин `psi-warrior-bulwark-of-force` | 1 | долгий, вопреки short в карточке. Далее за кость | — |
| Мастер телекинеза `act:psi-warrior-telekinetic-master` | [Воин](classes/fighter.md) · Пси-воин `psi-warrior-telekinetic-master` | 1 | долгий, вопреки short в карточке. Далее за кость | — |
| Каменная руна: пробуждение `act:rune-stone#1` | [Воин](classes/fighter.md) · Рунный рыцарь `rune-stone` | 1 + (ур. класса >= 15) | короткий | — |
| Ледяная руна: пробуждение `act:rune-frost#1` | [Воин](classes/fighter.md) · Рунный рыцарь `rune-frost` | 1 + (ур. класса >= 15) | короткий | — |
| Облачная руна: пробуждение `act:rune-cloud#1` | [Воин](classes/fighter.md) · Рунный рыцарь `rune-cloud` | 1 + (ур. класса >= 15) | короткий | — |
| Огненная руна: пробуждение `act:rune-fire#1` | [Воин](classes/fighter.md) · Рунный рыцарь `rune-fire` | 1 + (ур. класса >= 15) | короткий | — |
| Холмовая руна: пробуждение `act:rune-hill#1` | [Воин](classes/fighter.md) · Рунный рыцарь `rune-hill` | 1 + (ур. класса >= 15) | короткий | — |
| Штормовая руна: пробуждение `act:rune-storm#1` | [Воин](classes/fighter.md) · Рунный рыцарь `rune-storm` | 1 + (ур. класса >= 15) | короткий | — |

### Монах · 1

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Исцеление тела `act:wholeness-of-body` | [Монах](classes/monk.md) · Путь открытой ладони `wholeness-of-body` | 1 | долгий | — |

### Паладин · 2

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Очищающее касание `act:cleansing-touch` | [Паладин](classes/paladin.md) `cleansing-touch` | max(1, ХАР) | долгий | — |
| Святой нимб `act:holy-nimbus` | [Паладин](classes/paladin.md) · Клятва преданности `holy-nimbus` | 1 | долгий | — |

### Плут · 2

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Удача `act:stroke-of-luck` | [Плут](classes/rogue.md) `stroke-of-luck` | 1 | короткий | — |
| Псионическая сила `act:soulknife-psionic-power` | [Плут](classes/rogue.md) · Клинок душ `soulknife-psionic-power` | 1 | короткий | — |

### Колдун · 15

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Таинственное воззвание: Вор пяти судеб `act:eldritch-invocation-thief-of-five-fates` | [Колдун](classes/warlock.md) `eldritch-invocation-thief-of-five-fates` | 1 | долгий | — |
| Таинственное воззвание: Трясина разума `act:eldritch-invocation-mire-the-mind` | [Колдун](classes/warlock.md) `eldritch-invocation-mire-the-mind` | 1 | долгий | — |
| Таинственное воззвание: Знак дурного предзнаменования `act:eldritch-invocation-sign-of-ill-omen` | [Колдун](classes/warlock.md) `eldritch-invocation-sign-of-ill-omen` | 1 | долгий | — |
| Таинственное воззвание: Завораживающий шёпот `act:eldritch-invocation-bewitching-whispers` | [Колдун](classes/warlock.md) `eldritch-invocation-bewitching-whispers` | 1 | долгий | — |
| Таинственное воззвание: Ужасающее слово `act:eldritch-invocation-dreadful-word` | [Колдун](classes/warlock.md) `eldritch-invocation-dreadful-word` | 1 | долгий | — |
| Таинственное воззвание: Скульптор плоти `act:eldritch-invocation-sculptor-of-flesh` | [Колдун](classes/warlock.md) `eldritch-invocation-sculptor-of-flesh` | 1 | долгий | — |
| Таинственное воззвание: Слуги хаоса `act:eldritch-invocation-minions-of-chaos` | [Колдун](classes/warlock.md) `eldritch-invocation-minions-of-chaos` | 1 | долгий | — |
| Таинственный арканум (6 уровень) `act:mystic-arcanum-6th-level` | [Колдун](classes/warlock.md) `mystic-arcanum-6th-level` | 1 | долгий | — |
| Таинственный арканум (7 уровень) `act:mystic-arcanum-7th-level` | [Колдун](classes/warlock.md) `mystic-arcanum-7th-level` | 1 | долгий | — |
| Таинственный арканум (8 уровень) `act:mystic-arcanum-8th-level` | [Колдун](classes/warlock.md) `mystic-arcanum-8th-level` | 1 | долгий | — |
| Таинственный арканум (9 уровень) `act:mystic-arcanum-9th-level` | [Колдун](classes/warlock.md) `mystic-arcanum-9th-level` | 1 | долгий | — |
| Таинственный мастер `act:eldritch-master` | [Колдун](classes/warlock.md) `eldritch-master` | 1 | долгий | — |
| Удача Темнейшего `act:dark-ones-own-luck` | [Колдун](classes/warlock.md) · Исчадие `dark-ones-own-luck` | 1 | короткий | — |
| Бросок сквозь ад `act:hurl-through-hell` | [Колдун](classes/warlock.md) · Исчадие `hurl-through-hell` | 1 | долгий | — |
| Дар защитников `act:eldritch-invocation-gift-of-the-protectors` | [Колдун](classes/warlock.md) `eldritch-invocation-gift-of-the-protectors` | 1 | долгий | — |

### Волшебник · 1

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Пробуждение разума `act:scribes-manifest-mind` | [Волшебник](classes/wizard.md) · Орден писцов `scribes-manifest-mind` | 1 | долгий | — |

### Изобретатель · 1

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Стальной защитник: ремонт `act:battle-smith-steel-defender#1` | [Изобретатель](classes/artificer.md) · Боевой кузнец `battle-smith-steel-defender` | 3 | долгий | — |

### Черта · 1

| Запас и ключ | Источник | Максимум и кость | Возврат и уточнения | Расход в карточках |
| --- | --- | --- | --- | --- |
| Воинский адепт `act:feat:martial-adept` | Черта `feat:martial-adept` | 1 | короткий | — |

## Встроенная магия с отдельным расходом

Открывается при наличии источника и достижении порога. Для черты или расового свойства брать уровень героя, для классового источника — уровень класса. Указано минимальное условие самой записи магии. Источник тоже должен быть получен. У каждого указанного права одна бесплатная активация до долгого отдыха. Ячейка при этом остаётся целой. Ритуалы, заговоры и источники с платой ячейками сюда не входят.

| Ключ | Источник | Ур. от | Заклинание |
| --- | --- | --- | --- |
| `ranger-primal-awareness:speak-with-animals` | [Следопыт](classes/ranger.md) · Изначальная осведомлённость | 3 | Разговор с животными |
| `ranger-primal-awareness:beast-sense` | [Следопыт](classes/ranger.md) · Изначальная осведомлённость | 5 | Животные чувства |
| `ranger-primal-awareness:speak-with-plants` | [Следопыт](classes/ranger.md) · Изначальная осведомлённость | 9 | Разговор с растениями |
| `ranger-primal-awareness:locate-creature` | [Следопыт](classes/ranger.md) · Изначальная осведомлённость | 13 | Поиск существа |
| `ranger-primal-awareness:commune-with-nature` | [Следопыт](classes/ranger.md) · Изначальная осведомлённость | 17 | Общение с природой |
| `eldritch-invocation-undying-servitude:animate-dead` | [Колдун](classes/warlock.md) · Бессмертный раб | 5 | Восставший труп |
| `psi-warrior-telekinetic-master:telekinesis` | [Воин](classes/fighter.md) · Пси-воин · Мастер телекинеза | 18 | Телекинез |
| `fey-wanderer-fey-reinforcements:summon-fey` | [Следопыт](classes/ranger.md) · Странник фей · Подкрепление фей | 11 | Призыв духа феи |
| `fathomless-grasping-tentacles:black-tentacles` | [Колдун](classes/warlock.md) · Бездонный · Опутывающие щупальца | 10 | Эвардовы чёрные щупальца |
| `gift-of-the-depths:water-breathing` | [Колдун](classes/warlock.md) · Дар глубин | 5 | Подводное дыхание |
| `mingle-with-the-wind:levitate` | Раса · Общение с ветром | 1 | Левитация |
| `merge-with-stone:pass-without-trace` | Раса · Слияние с камнем | 1 | Бесследное передвижение |
| `reach-to-the-blaze:burning-hands` | Раса · Выброс пламени | 3 | Огненные ладони |
| `call-to-the-wave:create-or-destroy-water` | Раса · Призыв волны | 3 | Сотворение или уничтожение воды |
| `githyanki-psionics:jump` | Раса · Псионика гитъянки | 3 | Прыжок |
| `githyanki-psionics:misty-step` | Раса · Псионика гитъянки | 5 | Туманный шаг |
| `githzerai-psionics:shield` | Раса · Псионика гитцераев | 3 | Щит |
| `githzerai-psionics:detect-thoughts` | Раса · Псионика гитцераев | 5 | Обнаружение мыслей |
| `legacy-of-maladomini:ray-of-sickness` | Раса · Наследие Маладомини | 3 | Луч болезни |
| `legacy-of-maladomini:crown-of-madness` | Раса · Наследие Маладомини | 5 | Корона безумия |
| `legacy-of-dis:disguise-self` | Раса · Наследие Диса | 3 | Маскировка |
| `legacy-of-dis:detect-thoughts` | Раса · Наследие Диса | 5 | Обнаружение мыслей |
| `legacy-of-phlegethos:charm-person` | Раса · Наследие Флегетоса | 3 | Очарование личности |
| `legacy-of-phlegethos:suggestion` | Раса · Наследие Флегетоса | 5 | Внушение |
| `legacy-of-malbolge:disguise-self` | Раса · Наследие Малболга | 3 | Маскировка |
| `legacy-of-malbolge:invisibility` | Раса · Наследие Малболга | 5 | Невидимость |
| `legacy-of-stygia:armor-of-agathys` | Раса · Наследие Стигии | 3 | Доспех Агатиса |
| `legacy-of-stygia:darkness` | Раса · Наследие Стигии | 5 | Тьма |
| `legacy-of-minauros:floating-disk` | Раса · Наследие Минауроса | 3 | Тензеров парящий диск |
| `legacy-of-minauros:arcane-lock` | Раса · Наследие Минауроса | 5 | Волшебный замок |
| `legacy-of-cania:burning-hands` | Раса · Наследие Кании | 3 | Огненные ладони |
| `legacy-of-cania:flame-blade` | Раса · Наследие Кании | 5 | Горящий клинок |
| `legacy-of-avernus:searing-smite` | Раса · Наследие Авернуса | 3 | Палящая кара |
| `legacy-of-avernus:branding-smite` | Раса · Наследие Авернуса | 5 | Клеймящая кара |
| `drow-magic:faerie-fire` | Раса · Магия дроу | 3 | Огонь фей |
| `drow-magic:darkness` | Раса · Магия дроу | 5 | Тьма |
| `duergar-magic:enlarge-reduce` | Раса · Магия дуэргаров | 3 | Увеличение/уменьшение |
| `duergar-magic:invisibility` | Раса · Магия дуэргаров | 5 | Невидимость |
| `devils-tongue:charm-person` | Раса · Дьявольский язык | 3 | Очарование личности |
| `devils-tongue:enthrall` | Раса · Дьявольский язык | 5 | Речь златоуста |
| `hellfire:burning-hands` | Раса · Адское пламя | 3 | Огненные ладони |
| `hellfire:darkness` | Раса · Адское пламя | 5 | Тьма |
| `firbolg-magic:detect-magic` | Раса · Магия фирболгов | 1 | Обнаружение магии |
| `firbolg-magic:disguise-self` | Раса · Магия фирболгов | 1 | Маскировка |
| `control-air-and-water:fog-cloud` | Раса · Управление воздухом и водой | 1 | Туманное облако |
| `control-air-and-water:gust-of-wind` | Раса · Управление воздухом и водой | 3 | Порыв ветра |
| `control-air-and-water:wall-of-water` | Раса · Управление воздухом и водой | 5 | Водяная стена |
| `yuan-ti-innate-spellcasting:animal-friendship` | Раса · Врождённая магия | 1 | Дружба с животными |
| `yuan-ti-innate-spellcasting:suggestion` | Раса · Врождённая магия | 3 | Внушение |
| `feat:svirfneblin-magic:blindness-deafness` | Черта · Магия свирфнеблинов | 1 | Глухота/слепота |
| `feat:svirfneblin-magic:blur` | Черта · Магия свирфнеблинов | 1 | Размытый образ |
| `feat:svirfneblin-magic:disguise-self` | Черта · Магия свирфнеблинов | 1 | Маскировка |
| `feat:shadow-touched:invisibility` | Черта · Затронутый тенью | 1 | Невидимость |
| `feat:fey-touched:misty-step` | Черта · Затронутый феями | 1 | Туманный шаг |
| `feat:telepathic:detect-thoughts` | Черта · Телепат | 1 | Обнаружение мыслей |
| `feat:drow-high-magic:levitate` | Черта · Высшая магия дроу | 1 | Левитация |
| `feat:drow-high-magic:dispel-magic` | Черта · Высшая магия дроу | 1 | Рассеивание магии |
| `feat:wood-elf-magic:longstrider` | Черта · Магия лесных эльфов | 1 | Скороход |
| `feat:wood-elf-magic:pass-without-trace` | Черта · Магия лесных эльфов | 1 | Бесследное передвижение |
| `feat:fey-teleportation:misty-step` | Черта · Телепортация фей | 1 | Туманный шаг |

## Ограничения по ходу

Сначала установить, чей это ход. Метка perTurn в данных сама по себе не определяет, допустимо ли событие на чужом ходу. До подтверждения связанного события отметка не расходуется. Цена ресурса, если есть, проверяется одновременно.

| Событие | Владелец | Предел | Условие в карточке |
| --- | --- | --- | --- |
| Скрытая атака `sneak-attack` | [Плут](classes/rogue.md) | 1 | попадание фехтовальным или дальнобойным оружием с преимуществом или если другой враг цели находится в пределах 5 фт от неё, дееспособен, а у вас нет помехи |
| Божественный удар `divine-strike` | [Жрец](classes/cleric.md) · Домен жизни | 1 | вы попали атакой оружием |
| Божественный удар `nature-divine-strike` | [Жрец](classes/cleric.md) · Домен природы | 1 | вы попали атакой оружием |
| Божественный удар `tempest-divine-strike` | [Жрец](classes/cleric.md) · Домен бури | 1 | вы попали атакой оружием |
| Божественный удар `trickery-divine-strike` | [Жрец](classes/cleric.md) · Домен обмана | 1 | вы попали атакой оружием |
| Божественный удар `war-divine-strike` | [Жрец](classes/cleric.md) · Домен войны | 1 | вы попали атакой оружием |
| Убийца врагов `foe-slayer` | [Следопыт](classes/ranger.md) | 1 | атака по избранному врагу |
| Добыча охотника: Убийца колоссов `hunters-prey-colossus-slayer` | [Следопыт](classes/ranger.md) · Охотник | 1 | вы попали атакой оружием по существу, у которого хиты ниже максимума |
| Добыча охотника: Сокрушитель орд `hunters-prey-horde-breaker` | [Следопыт](classes/ranger.md) · Охотник | 1 | вы совершили атаку оружием |
| Разрушительные заклинания `wild-magic-spell-bombardment` | [Чародей](classes/sorcerer.md) · Дикая магия | 1 | на кости урона заклинания выпал максимум |
| Знамение `divination-portent` | [Волшебник](classes/wizard.md) · Школа Прорицания | 1 | до броска атаки, спасброска или проверки — вашего или видимого существа |
| Магическая встряска `battle-smith-arcane-jolt` | [Изобретатель](classes/artificer.md) · Боевой кузнец | 1 | вы попали магическим оружием или по цели попал стальной защитник |
| Лазутчик: метатель молний `armorer-armor-model#3` | [Изобретатель](classes/artificer.md) · Бронник | 1 | вы попали метателем молний |
| Благословлённые удары `blessed-strikes` | [Жрец](classes/cleric.md) | 1 | ваш заговор или атака оружием нанесли урон существу |
| Божественный удар `order-divine-strike` | [Жрец](classes/cleric.md) · Домен порядка | 1 | на своём ходу вы попали атакой оружием |
| Сумеречное святилище: снять испуг или очарование `twilight-channel-divinity-twilight-sanctuary#1` | [Жрец](classes/cleric.md) · Домен сумерек | 1 | вы заканчиваете ход в сфере |
| Божественный удар `twilight-divine-strike` | [Жрец](classes/cleric.md) · Домен сумерек | 1 | на своём ходу вы попали атакой оружием |
| Псионическая сила: псионический удар `psi-warrior-psionic-power#1` | [Воин](classes/fighter.md) · Пси-воин | 1 | вы попали оружием и нанесли урон цели в 30 фт |
| Предпочтительный противник: урон `favored-foe#1` | [Следопыт](classes/ranger.md) | 1 | вы попали по избранному врагу и нанесли урон |
| Торс астрального «я»: усиленные руки `astral-self-body-of-the-astral-self#2` | [Монах](classes/monk.md) · Путь астрального «я» | 1 | вы попали атакой астральными руками |
| Повреждающая рука `mercy-hand-of-harm` | [Монах](classes/monk.md) · Путь милосердия | 1 | вы попали безоружным ударом |
| Рой: урон `swarmkeeper-gathered-swarm` | [Следопыт](classes/ranger.md) · Хранитель роя | 1 | сразу после попадания атакой по существу, в свой ход, один эффект роя за ход |
| Рой: сдвинуть цель `swarmkeeper-gathered-swarm#1` | [Следопыт](classes/ranger.md) · Хранитель роя | 1 | сразу после попадания атакой по существу, в свой ход, один эффект роя за ход |
| Рой: сдвинуть себя `swarmkeeper-gathered-swarm#2` | [Следопыт](classes/ranger.md) · Хранитель роя | 1 | сразу после попадания атакой по существу, в свой ход, один эффект роя за ход |
| Гнев гения `genie-genies-vessel#2` | [Колдун](classes/warlock.md) · Гений | 1 | вы попали атакой |
| Божественный гнев `zealot-divine-fury` | [Варвар](classes/barbarian.md) · Путь фанатика | 1 | в ярости, первое попадание оружием на вашем ходу |
| Цветение клинков `swords-blade-flourish#1` | [Бард](classes/bard.md) · Коллегия мечей | 1 | в свой ход вы попали атакой оружием в рамках действия Атака |
| Психические клинки `whispers-psychic-blades` | [Бард](classes/bard.md) · Коллегия шёпотов | 1 | на своём ходу вы попали атакой оружием, раз за раунд |
| Божественный удар `forge-divine-strike` | [Жрец](classes/cleric.md) · Домен кузни | 1 | на своём ходу вы попали атакой оружием |
| Свирепый натиск `cavalier-ferocious-charger` | [Воин](classes/fighter.md) · Кавалерист | 1 | вы прошли не менее 10 фт по прямой к существу и попали по нему атакой, верхом или пешком |
| Изгоняющая стрела `arcane-shot-banishing-arrow` | [Воин](classes/fighter.md) · Мистический лучник | 1 | hit-ranged-weapon |
| Обманная стрела `arcane-shot-beguiling-arrow` | [Воин](classes/fighter.md) · Мистический лучник | 1 | hit-ranged-weapon |
| Взрывная стрела `arcane-shot-bursting-arrow` | [Воин](classes/fighter.md) · Мистический лучник | 1 | hit-ranged-weapon |
| Ослабляющая стрела `arcane-shot-enfeebling-arrow` | [Воин](classes/fighter.md) · Мистический лучник | 1 | hit-ranged-weapon |
| Сжимающая стрела `arcane-shot-grasping-arrow` | [Воин](classes/fighter.md) · Мистический лучник | 1 | hit-ranged-weapon |
| Пронзающая стрела `arcane-shot-piercing-arrow` | [Воин](classes/fighter.md) · Мистический лучник | 1 | Условие профиля |
| Ищущая стрела `arcane-shot-seeking-arrow` | [Воин](classes/fighter.md) · Мистический лучник | 1 | Условие профиля |
| Теневая стрела `arcane-shot-shadow-arrow` | [Воин](classes/fighter.md) · Мистический лучник | 1 | hit-ranged-weapon |
| Стремительный удар `samurai-rapid-strike` | [Воин](classes/fighter.md) · Самурай | 1 | на своём ходу вы атакуете с преимуществом |
| Ловкий удар `kensei-one-with-the-blade#1` | [Монах](classes/monk.md) · Путь кенсэя | 1 | вы попали оружием кенсэя |
| Безошибочная точность `kensei-unerring-accuracy` | [Монах](classes/monk.md) · Путь кенсэя | 1 | на своём ходу вы промахнулись монашеским оружием |
| Охотничья ярость `gloom-stalker-stalkers-flurry` | [Следопыт](classes/ranger.md) · Сумрачный охотник | 1 | вы промахнулись атакой оружием |
| Добыча убийцы: урон `monster-slayer-slayers-prey#1` | [Следопыт](classes/ranger.md) · Убийца монстров | 1 | первое попадание оружием по добыче на вашем ходу |
| Усиленное лечение `divine-soul-empowered-healing` | [Чародей](classes/sorcerer.md) · Божественная душа | 1 | вы дееспособны, а вы или союзник в 5 фт бросаете кубы лечения заклинанием |
| Копьё Летаргии `lance-of-lethargy` | [Колдун](classes/warlock.md) | 1 | вы попали мистическим зарядом |
| Мистическая кара `eldritch-smite` | [Колдун](classes/warlock.md) | 1 | вы попали оружием договора |
| Хватка Хадара `grasp-of-hadar` | [Колдун](classes/warlock.md) | 1 | вы попали мистическим зарядом |
| Всплеск мощи `war-magic-power-surge` | [Волшебник](classes/wizard.md) · Военная магия | 1 | вы наносите урон заклинанием волшебника |
| Сияющая душа — урон `trait:mpmm-radiant-soul#1` | Раса | 1 | В свой ход в этом облике, когда наносите урон атакой или заклинанием |
| Испускание сияния — урон `trait:mpmm-radiant-consumption#1` | Раса | 1 | В свой ход в этом облике, когда наносите урон атакой или заклинанием |
| Саван смерти — урон `trait:mpmm-necrotic-shroud#1` | Раса | 1 | В свой ход в этом облике, когда наносите урон атакой или заклинанием |
| Сияющая душа: урон `trait:radiant-soul#1` | Раса | 1 | Сияющая душа активна, вы наносите урон атакой или заклинанием |
| Испускание сияния: урон `trait:radiant-consumption#1` | Раса | 1 | Испускание сияния активно, вы наносите урон атакой или заклинанием |
| Саван смерти: урон `trait:necrotic-shroud#1` | Раса | 1 | Саван смерти активен, вы наносите урон атакой или заклинанием |
| Дикий атакующий `feat:savage-attacker` | Черта | 1 | вы бросаете урон рукопашной атаки оружием |
| Крушитель `feat:crusher` | Черта | 1 | вы попали атакой с дробящим уроном |
| Пронзатель `feat:piercer` | Черта | 1 | вы попали атакой с колющим уроном |
| Рубака `feat:slasher` | Черта | 1 | вы попали атакой с рубящим уроном |

## Применения за ячейку

Сначала выбрать допустимый источник и уровень. Указана нижняя граница записи, дополнительные ограничения и повышение эффекта описаны в профиле. Оплата исключает автоматическое второе списание в общем окне магии.

| Действие | Владелец | Минимум | Уточнение |
| --- | --- | --- | --- |
| Боевой дикий облик: лечение `moon-combat-wild-shape#1` | [Друид](classes/druid.md) · Круг Луны | I | вы в диком облике |
| Божественная кара `divine-smite` | [Паладин](classes/paladin.md) | I | вы попали рукопашной атакой оружием |
| Первозданная осведомлённость `primeval-awareness` | [Следопыт](classes/ranger.md) | I | ячейка следопыта |
| Свободное заклинательство: Преобразование ячейки заклинаний `flexible-casting-converting-spell-slot` | [Чародей](classes/sorcerer.md) | I | ячейка любого уровня |
| Дополнительный эликсир `alchemist-experimental-elixir#1` | [Изобретатель](classes/artificer.md) · Алхимик | I | См. профиль |
| Мистическая пушка за ячейку `artillerist-eldritch-cannon#1` | [Изобретатель](classes/artificer.md) · Артиллерист | I | См. профиль |
| Стальной защитник: оживление `battle-smith-steel-defender#3` | [Изобретатель](classes/artificer.md) · Боевой кузнец | I | защитник погиб не больше часа назад |
| Универсальная речь за ячейку `college-of-eloquence-universal-speech#1` | [Бард](classes/bard.md) · Коллегия красноречия | I | См. профиль |
| Созидательное выступление за ячейку `college-of-creation-performance-of-creation#1` | [Бард](classes/bard.md) · Коллегия созидания | II | См. профиль |
| Оживляющее выступление за ячейку `college-of-creation-animating-performance#1` | [Бард](classes/bard.md) · Коллегия созидания | III | См. профиль |
| Глаза ночи за ячейку `twilight-eyes-of-night#2` | [Жрец](classes/cleric.md) · Домен сумерек | I | См. профиль |
| Песнь защиты `bladesinging-song-of-defense` | [Волшебник](classes/wizard.md) · Песнь клинка | I | ячейка любого уровня |
| Мистическая кара `eldritch-smite` | [Колдун](classes/warlock.md) | I | ячейка колдуна |

<a id="shared"></a>

## Несколько потребителей одного запаса

Для двух разных строк из одной группы оставить минимум на один платёж, применить первую, сразу проверить доступность второй и историю. Если остатка не хватает, отказ сохраняет всё, включая действие хода. Проверить обратный порядок.

| Запас | Варианты и стоимость |
| --- | --- |
| `channel-divinity-paladin` | `treachery-duplicate` ×1, `treachery-poison` ×1, `channel-divinity-sacred-weapon` ×1, `channel-divinity-turn-the-unholy` ×1, `ancients-natures-wrath` ×1, `ancients-turn-the-faithless` ×1, `vengeance-abjure-enemy` ×1, `vengeance-vow-of-enmity` ×1, `glory-channel-divinity-peerless-athlete` ×1, `glory-channel-divinity-inspiring-smite` ×1, `watchers-channel-divinity-watchers-will` ×1, `watchers-channel-divinity-abjure-the-extraplanar` ×1, `crown-champion-challenge` ×1, `crown-turn-the-tide` ×1, `redemption-channel-divinity` ×1, `redemption-channel-divinity#1` ×1, `conquest-channel-divinity` ×1, `conquest-channel-divinity#1` ×1 |
| `ki` | `flurry-of-blows` ×1, `patient-defense` ×1, `step-of-the-wind` ×1, `deflect-missiles#1` ×1, `stunning-strike` ×1, `diamond-soul#1` ×1, `empty-body` ×4, `empty-body#1` ×8, `quickened-healing` ×2, `focused-aim` ×1, `quivering-palm` ×3, `shadow-shadow-arts` ×2, `discipline-water-whip` ×2, `discipline-gong-of-the-summit` ×3, `discipline-breath-of-winter` ×6, `discipline-wave-of-rolling-earth` ×6, `discipline-fangs-of-the-fire-snake` ×1, `discipline-fangs-of-the-fire-snake#1` ×1, `discipline-sweeping-cinder-strike` ×2, `discipline-fist-of-four-thunders` ×2, `discipline-rush-of-the-gale-spirits` ×2, `discipline-fist-of-unbroken-air` ×2, `discipline-clench-of-the-north-wind` ×3, `discipline-ride-the-wind` ×4, `discipline-flames-of-the-phoenix` ×4, `discipline-eternal-mountain-defense` ×5, `discipline-river-of-hungry-flame` ×5, `discipline-mist-stance` ×4, `discipline-shape-the-flowing-river` ×1, `astral-self-arms-of-the-astral-self` ×1, `astral-self-visage-of-the-astral-self` ×1, `astral-self-awakened-astral-self` ×5, `mercy-hand-of-healing` ×1, `mercy-hand-of-harm` ×1, `mercy-hand-of-ultimate-mercy` ×5, `long-death-mastery-of-death` ×1, `long-death-touch-of-the-long-death` ×1, `kensei-one-with-the-blade#1` ×1, `kensei-sharpen-the-blade` ×1, `drunken-master-tipsy-sway#1` ×1, `drunken-master-drunkards-luck` ×2, `sun-soul-radiant-sun-bolt#1` ×1, `sun-soul-searing-arc-strike` ×2, `sun-soul-searing-sunburst` ×0 |
| `bardic-inspiration` | `bardic-inspiration-d6` ×1, `bardic-inspiration-d8` ×1, `bardic-inspiration-d10` ×1, `bardic-inspiration-d12` ×1, `cutting-words` ×1, `peerless-skill` ×1, `college-of-eloquence-unsettling-words` ×1, `swords-blade-flourish#1` ×1, `glamour-mantle-of-inspiration` ×1, `whispers-psychic-blades` ×1 |
| `channel-divinity` | `channel-divinity-turn-undead` ×1, `channel-divinity-preserve-life` ×1, `knowledge-channel-divinity-knowledge-of-the-ages` ×1, `knowledge-channel-divinity-read-thoughts` ×1, `light-channel-divinity-radiance-of-the-dawn` ×1, `nature-channel-divinity-charm-animals-and-plants` ×1, `tempest-channel-divinity-destructive-wrath` ×1, `trickery-channel-divinity-invoke-duplicity` ×1, `trickery-channel-divinity-cloak-of-shadows` ×1, `war-channel-divinity-guided-strike` ×1, `war-channel-divinity-war-gods-blessing` ×1, `peace-channel-divinity-balm-of-peace` ×1, `order-channel-divinity-orders-demand` ×1, `twilight-channel-divinity-twilight-sanctuary` ×1, `arcana-channel-divinity-arcane-abjuration` ×1, `forge-channel-divinity-artisans-blessing` ×1, `grave-channel-divinity-path-to-the-grave` ×1 |
| `wild-shape` | `wild-shape-cr-1-4-or-below-no-flying-or-swim-speed` ×1, `wild-shape-cr-1-2-or-below-no-flying-speed` ×1, `wild-shape-cr-1-or-below` ×1, `moon-combat-wild-shape` ×1, `moon-elemental-wild-shape` ×2, `wild-companion` ×1, `wildfire-summon-wildfire-spirit` ×1, `stars-starry-form` ×1, `spores-symbiotic-entity` ×1 |
| `superiority-dice` | `maneuver-evasive-footwork` ×1, `maneuver-lunging-attack` ×1, `maneuver-maneuvering-attack` ×1, `maneuver-menacing-attack` ×1, `maneuver-feinting-attack` ×1, `maneuver-disarming-attack` ×1, `maneuver-trip-attack` ×1, `maneuver-riposte` ×1, `maneuver-distracting-strike` ×1, `maneuver-parry` ×1, `maneuver-goading-attack` ×1, `maneuver-rally` ×1, `maneuver-pushing-attack` ×1, `maneuver-precision-attack` ×1, `maneuver-commanders-strike` ×1, `maneuver-sweeping-attack` ×1, `maneuver-grappling-strike` ×1, `maneuver-quick-toss` ×1, `maneuver-ready` ×1, `maneuver-ambush` ×1, `maneuver-commanding-presence` ×1, `maneuver-bait-and-switch` ×1, `maneuver-tactical-assessment` ×1 |
| `sorcery-points` | `flexible-casting-creating-spell-slots` ×2, `metamagic-careful-spell` ×1, `metamagic-distant-spell` ×1, `metamagic-empowered-spell` ×1, `metamagic-extended-spell` ×1, `metamagic-heightened-spell` ×3, `metamagic-quickened-spell` ×2, `metamagic-subtle-spell` ×1, `metamagic-twinned-spell` ×1, `elemental-affinity#1` ×1, `draconic-presence` ×5, `wild-magic-bend-luck` ×2, `magical-guidance` ×1, `metamagic-seeking-spell` ×2, `metamagic-transmuted-spell` ×1, `aberrant-mind-revelation-in-flesh` ×1, `clockwork-soul-bastion-of-law` ×1, `divine-soul-empowered-healing` ×1, `shadow-magic-eyes-of-the-dark#1` ×2, `shadow-magic-hound-of-ill-omen` ×3, `shadow-magic-umbral-form` ×6 |
| `arcane-archer-arcane-shot` | `arcane-shot-banishing-arrow` ×1, `arcane-shot-beguiling-arrow` ×1, `arcane-shot-bursting-arrow` ×1, `arcane-shot-enfeebling-arrow` ×1, `arcane-shot-grasping-arrow` ×1, `arcane-shot-piercing-arrow` ×1, `arcane-shot-seeking-arrow` ×1, `arcane-shot-shadow-arrow` ×1 |
