# Изображения всех 477 заклинаний

[Магия](flows/magic.md) · [Правила графики](icons.md) · [Пример карточки](reference/fire.png) · [Книга](reference/book.png) · [Подготовка](reference/prepare.png) · [Бой](reference/mage.png)

Один ID получает один рисунок BG3. В выборе при повышении уровня, книге, подготовке, бою, карточке, результате и активном эффекте рисунок сохраняется. Уровень ячейки, доступность и источник меняют соседние данные. Готовность к применению и отметка подготовки показываются раздельно. Галочка не закрывает изображение.

## Как читать реестр

| Статус | Количество | Основание |
|---|---:|---|
| Образец | 15 | Сохранён конкретный файл из [интерактивного эталона](reference/icons.json), включая версию «Щита» без суффикса Icon |
| Кандидат | 208 | В BG3 найден одноимённый образ, известное переименование или рисунок одной из форм того же заклинания. Требуется сверка в приложении |
| Аналог | 254 | Проектная привязка к конкретному образу из BG3 по действию, цели, предмету или эффекту. Последний столбец объясняет выбор. Это не заявление о наличии одноимённого заклинания в игре |

В столбце «Ориентир» указан смысл, который нужно различать в строке. Он помогает проверяющему. В интерфейсе следует показывать данные героя. Фактические числа, область, доступные формы и ограничения берутся из данных героя и правил настольной игры. Например, кошка у «Поиска фамильяра» не ограничивает выбор кошкой. «Прыжок» связан с [Enhance Leap](https://bg3.wiki/wiki/Enhance_Leap), «Леденящее прикосновение» с [Bone Chill](https://bg3.wiki/wiki/Bone_Chill), «Аура живучести» с [Warden of Vitality](https://bg3.wiki/wiki/Warden_of_Vitality).

**Проверено по метаданным.** [Каталог Sheet](../../tools/build-data.mjs) и [файлы BG3 Wiki](https://bg3.wiki/wiki/List_of_all_spells) сопоставлены по ID. У каждой строки есть своя карточка файла. Для 477 источников проверены наличие, размер и различие контрольных сумм через [MediaWiki imageinfo](https://www.mediawiki.org/wiki/API:Imageinfo). У «Щита» размер 380 × 380, у остальных 144 × 144. Разные файлы могут выглядеть похоже. Проверка читаемости в составе экрана и допустимости поставки каждого файла ещё открыта.

## Приёмка на телефоне

1. Сверить изображение одного ID в списке, карточке и после применения. У «Огненного шара» это тот же огненный завиток, у «Огненного снаряда» летящий заряд. При смене уровня, класса источника и после перезапуска без сети сохраняются рисунок и пропорции.
2. Сопоставить рядом «Огненный шар», «Пылающий шар», «Огненный снаряд» и «Палящий луч». Повторить с «Полётом», «Левитацией» и «Падением пёрышком». Временно скрыть имена на контрольном кадре при ширине рисунка 40 px. Различимы силуэты, включая приглушённое состояние. В рабочем интерфейсе имена остаются.
3. Проверить соседство аналогов с приёмами и эмблемой конкретного героя. Например, различать «Призыв духа феи» и умение «Фейская внешность». Если рисунки совпали, зафиксировать оба ID и кадр. За прямым соответствием сохранить его файл, для конфликтующего аналога подобрать и проверить отдельный образ BG3 до приёмки. Нельзя подменять набор значком школы, буквами или перекраской.
4. Для каждого аналога проверить действие и объект. Пример — рисунок лучей у «Радужных брызг» сообщает форму атаки. Его исходное имя не даёт оснований зафиксировать тип урона огнём. Если картинка вводит игрока в заблуждение, привязка остаётся открытой до проверки конкретной замены.

## По базовому уровню

[Заговоры (44)](#заговоры) · [I (73)](#i-уровень) · [II (73)](#ii-уровень) · [III (67)](#iii-уровень) · [IV (48)](#iv-уровень) · [V (59)](#v-уровень) · [VI (46)](#vi-уровень) · [VII (25)](#vii-уровень) · [VIII (22)](#viii-уровень) · [IX (20)](#ix-уровень)

### Заговоры

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `acid-splash` | Брызги кислоты | [Acid_Splash_Icon.webp](https://bg3.wiki/wiki/File:Acid_Splash_Icon.webp) | Кандидат | Брызги по соседним целям |
| `control-flames` | Власть над огнём | [Produce_Flame_Dismiss_Icon.webp](https://bg3.wiki/wiki/File:Produce_Flame_Dismiss_Icon.webp) | Аналог | Управление уже горящим пламенем |
| `mage-hand` | Волшебная рука | [Mage_Hand_Icon.webp](https://bg3.wiki/wiki/File:Mage_Hand_Icon.webp) | Образец | Действие призрачной руки с предметом |
| `magic-stone` | Волшебный камень | [Transmuter's_Stone_Speed_Icon.webp](https://bg3.wiki/wiki/File:Transmuter%27s_Stone_Speed_Icon.webp) | Аналог | Зачарованный камень для броска |
| `sword-burst` | Вспышка мечей | [Gargantuan_Cleave_Icon.webp](https://bg3.wiki/wiki/File:Gargantuan_Cleave_Icon.webp) | Аналог | Атака клинками вокруг заклинателя |
| `booming-blade` | Громовой клинок | [Booming_Blade_Icon.webp](https://bg3.wiki/wiki/File:Booming_Blade_Icon.webp) | Кандидат | Удар с громовым эффектом при движении |
| `friends` | Дружба | [Friends_Icon.webp](https://bg3.wiki/wiki/File:Friends_Icon.webp) | Кандидат | Краткое преимущество в общении |
| `shillelagh` | Дубинка | [Shillelagh_Icon.webp](https://bg3.wiki/wiki/File:Shillelagh_Icon.webp) | Кандидат | Усиление деревянного оружия |
| `blade-ward` | Защита от оружия | [Blade_Ward_Icon.webp](https://bg3.wiki/wiki/File:Blade_Ward_Icon.webp) | Кандидат | Краткая защита от урона оружием |
| `vicious-mockery` | Злая насмешка | [Vicious_Mockery_Icon.webp](https://bg3.wiki/wiki/File:Vicious_Mockery_Icon.webp) | Кандидат | Психический урон и помеха атаке |
| `druidcraft` | Искусство друидов | [Magic_Initiate_Druid_Icon.webp](https://bg3.wiki/wiki/File:Magic_Initiate_Druid_Icon.webp) | Аналог | Малая магия живой природы |
| `green-flame-blade` | Клинок зелёного пламени | [Flaming_Blade_Icon.webp](https://bg3.wiki/wiki/File:Flaming_Blade_Icon.webp) | Аналог | Пламя, охватывающее клинок |
| `lightning-lure` | Лассо молнии | [Activate_Witch_Bolt_Icon.webp](https://bg3.wiki/wiki/File:Activate_Witch_Bolt_Icon.webp) | Аналог | Притягивающий разряд молнии |
| `chill-touch` | Леденящее прикосновение | [Bone_Chill_Icon.webp](https://bg3.wiki/wiki/File:Bone_Chill_Icon.webp) | Кандидат | Некротическое касание, мешающее лечению |
| `mold-earth` | Лепка земли | [Kick_Up_Muck_Icon.webp](https://bg3.wiki/wiki/File:Kick_Up_Muck_Icon.webp) | Аналог | Перемещение рыхлой земли |
| `ray-of-frost` | Луч холода | [Ray_of_Frost_Icon.webp](https://bg3.wiki/wiki/File:Ray_of_Frost_Icon.webp) | Образец | Холод и снижение скорости |
| `minor-illusion` | Малая иллюзия | [Minor_Illusion_Icon.webp](https://bg3.wiki/wiki/File:Minor_Illusion_Icon.webp) | Кандидат | Звук или неподвижный предмет |
| `true-strike` | Меткий удар | [True_Strike_Icon.webp](https://bg3.wiki/wiki/File:True_Strike_Icon.webp) | Кандидат | Преимущество на будущую атаку |
| `eldritch-blast` | Мистический заряд | [Eldritch_Blast_Icon.webp](https://bg3.wiki/wiki/File:Eldritch_Blast_Icon.webp) | Кандидат | Разряды с независимыми атаками |
| `infestation` | Нашествие | [Legion_of_Bees_Icon.webp](https://bg3.wiki/wiki/File:Legion_of_Bees_Icon.webp) | Аналог | Насекомые нападают на цель |
| `frostbite` | Обморожение | [Frost_Breath_Icon.webp](https://bg3.wiki/wiki/File:Frost_Breath_Icon.webp) | Аналог | Направленный холод |
| `fire-bolt` | Огненный снаряд | [Fire_Bolt_Icon.webp](https://bg3.wiki/wiki/File:Fire_Bolt_Icon.webp) | Образец | Огненный снаряд с броском атаки |
| `primal-savagery` | Первобытная дикость | [Claws_Bear_Icon.webp](https://bg3.wiki/wiki/File:Claws_Bear_Icon.webp) | Аналог | Атака отросшими когтями |
| `dancing-lights` | Пляшущие огоньки | [Dancing_Lights_Icon.webp](https://bg3.wiki/wiki/File:Dancing_Lights_Icon.webp) | Кандидат | Подвижные источники света |
| `toll-the-dead` | Погребальный звон | [Toll_the_Dead_Icon.webp](https://bg3.wiki/wiki/File:Toll_the_Dead_Icon.webp) | Кандидат | Некротический звон и проверка потерянных хитов |
| `mending` | Починка | [Mending_Icon.webp](https://bg3.wiki/wiki/File:Mending_Icon.webp) | Кандидат | Исправление одного повреждения предмета |
| `thunderclap` | Раскат грома | [Heart_of_the_Storm_Thunder_Icon.webp](https://bg3.wiki/wiki/File:Heart_of_the_Storm_Thunder_Icon.webp) | Аналог | Раскат грома рядом с заклинателем |
| `mind-sliver` | Расщепление разума | [Mental_Arrow_Icon.webp](https://bg3.wiki/wiki/File:Mental_Arrow_Icon.webp) | Аналог | Психический укол |
| `light` | Свет | [Light_Icon.webp](https://bg3.wiki/wiki/File:Light_Icon.webp) | Образец | Свет на предмете |
| `sacred-flame` | Священное пламя | [Sacred_Flame_Icon.webp](https://bg3.wiki/wiki/File:Sacred_Flame_Icon.webp) | Кандидат | Излучение и спасбросок ЛОВ |
| `word-of-radiance` | Слово сияния | [Radiance_of_the_Dawn_Icon.webp](https://bg3.wiki/wiki/File:Radiance_of_the_Dawn_Icon.webp) | Аналог | Всплеск сияния вокруг заклинателя |
| `message` | Сообщение | [Perform_whistle_Icon.webp](https://bg3.wiki/wiki/File:Perform_whistle_Icon.webp) | Аналог | Короткий звуковой сигнал на расстоянии |
| `resistance` | Сопротивление | [Resistance_cantrip_Icon.webp](https://bg3.wiki/wiki/File:Resistance_cantrip_Icon.webp) | Кандидат | Усиление спасброска |
| `create-bonfire` | Сотворение костра | [Glyph_of_Warding_Fire_Icon.webp](https://bg3.wiki/wiki/File:Glyph_of_Warding_Fire_Icon.webp) | Аналог | Участок пылающей земли |
| `produce-flame` | Сотворение пламени | [Produce_Flame_Icon.webp](https://bg3.wiki/wiki/File:Produce_Flame_Icon.webp) | Кандидат | Огонь в руке с возможностью броска |
| `thorn-whip` | Терновый кнут | [Thorn_Whip_Icon.webp](https://bg3.wiki/wiki/File:Thorn_Whip_Icon.webp) | Кандидат | Удар и подтягивание к заклинателю |
| `guidance` | Указание | [Guidance_Icon.webp](https://bg3.wiki/wiki/File:Guidance_Icon.webp) | Кандидат | Прибавка к проверке характеристики |
| `spare-the-dying` | Уход за умирающим | [Help_Icon.webp](https://bg3.wiki/wiki/File:Help_Icon.webp) | Аналог | Стабилизация умирающей цели |
| `prestidigitation` | Фокусы | [Toss_a_Coin_Icon.webp](https://bg3.wiki/wiki/File:Toss_a_Coin_Icon.webp) | Аналог | Мелкий магический фокус с предметом |
| `shape-water` | Формование воды | [Harmony_of_Fire_and_Water_Icon.webp](https://bg3.wiki/wiki/File:Harmony_of_Fire_and_Water_Icon.webp) | Аналог | Изменение формы воды |
| `thaumaturgy` | Чудотворство | [Thaumaturgy_Icon.webp](https://bg3.wiki/wiki/File:Thaumaturgy_Icon.webp) | Кандидат | Малые проявления сверхъестественной силы |
| `gust` | Шквал | [Gushing_Air_Icon.webp](https://bg3.wiki/wiki/File:Gushing_Air_Icon.webp) | Аналог | Порыв воздуха, сдвигающий цель |
| `shocking-grasp` | Электрошок | [Shocking_Grasp_Icon.webp](https://bg3.wiki/wiki/File:Shocking_Grasp_Icon.webp) | Кандидат | Электрический удар касанием |
| `poison-spray` | Ядовитые брызги | [Poison_Spray_Icon.webp](https://bg3.wiki/wiki/File:Poison_Spray_Icon.webp) | Кандидат | Ядовитое облачко вблизи |

### I уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `hellish-rebuke` | Адское возмездие | [Hellish_Rebuke_Icon.webp](https://bg3.wiki/wiki/File:Hellish_Rebuke_Icon.webp) | Кандидат | Реакция огнём на полученный урон |
| `silent-image` | Безмолвный образ | [Illusory_Copy_Icon.webp](https://bg3.wiki/wiki/File:Illusory_Copy_Icon.webp) | Аналог | Иллюзорный образ без звука |
| `bless` | Благословение | [Bless_Icon.webp](https://bg3.wiki/wiki/File:Bless_Icon.webp) | Кандидат | Прибавка к атаке и спасброску |
| `divine-favor` | Божественное благоволение | [Divine_Favour_Icon.webp](https://bg3.wiki/wiki/File:Divine_Favour_Icon.webp) | Кандидат | Дополнительное излучение при попадании оружием |
| `witch-bolt` | Ведьмин снаряд | [Witch_Bolt_Icon.webp](https://bg3.wiki/wiki/File:Witch_Bolt_Icon.webp) | Кандидат | Молния с поддержанием связи |
| `thunderwave` | Волна грома | [Thunderwave_Icon.webp](https://bg3.wiki/wiki/File:Thunderwave_Icon.webp) | Кандидат | Громовой толчок в кубе |
| `magic-missile` | Волшебная стрела | [Magic_Missile_Icon.webp](https://bg3.wiki/wiki/File:Magic_Missile_Icon.webp) | Образец | Автопопадание и число стрел |
| `compelled-duel` | Вызов на дуэль | [Compelled_Duel_Icon.webp](https://bg3.wiki/wiki/File:Compelled_Duel_Icon.webp) | Кандидат | Дуэль с выбранной целью |
| `cause-fear` | Вызов страха | [Scare_Icon.webp](https://bg3.wiki/wiki/File:Scare_Icon.webp) | Аналог | Испуг выбранной цели |
| `heroism` | Героизм | [Heroism_Icon.webp](https://bg3.wiki/wiki/File:Heroism_Icon.webp) | Кандидат | Бесстрашие и временные хиты |
| `wrathful-smite` | Гневная кара | [Wrathful_Smite_Icon.webp](https://bg3.wiki/wiki/File:Wrathful_Smite_Icon.webp) | Кандидат | Кара с испугом |
| `hail-of-thorns` | Град шипов | [Hail_of_Thorns_Icon.webp](https://bg3.wiki/wiki/File:Hail_of_Thorns_Icon.webp) | Кандидат | Разлёт шипов после попадания |
| `thunderous-smite` | Громовая кара | [Thunderous_Smite_Icon.webp](https://bg3.wiki/wiki/File:Thunderous_Smite_Icon.webp) | Кандидат | Кара с отбрасыванием |
| `dissonant-whispers` | Диссонирующий шёпот | [Dissonant_Whispers_Icon.webp](https://bg3.wiki/wiki/File:Dissonant_Whispers_Icon.webp) | Кандидат | Психический урон и бегство от голоса |
| `armor-of-agathys` | Доспех Агатиса | [Armour_of_Agathys_Icon.webp](https://bg3.wiki/wiki/File:Armour_of_Agathys_Icon.webp) | Кандидат | Временные хиты с ответным холодом |
| `mage-armor` | Доспехи мага | [Mage_Armour_Icon.webp](https://bg3.wiki/wiki/File:Mage_Armour_Icon.webp) | Образец | Формула базового КД без доспеха |
| `earth-tremor` | Дрожь земли | [Grand_Slam_Icon.webp](https://bg3.wiki/wiki/File:Grand_Slam_Icon.webp) | Аналог | Локальное сотрясение земли |
| `animal-friendship` | Дружба с животными | [Animal_Friendship_Icon.webp](https://bg3.wiki/wiki/File:Animal_Friendship_Icon.webp) | Кандидат | Мирное отношение зверя |
| `tashas-caustic-brew` | Едкое варево Таши | [Corrosive_Spit_Icon.webp](https://bg3.wiki/wiki/File:Corrosive_Spit_Icon.webp) | Аналог | Струя разъедающей кислоты |
| `hideous-laughter` | Жуткий смех Таши | [Tasha's_Hideous_Laughter_Icon.webp](https://bg3.wiki/wiki/File:Tasha%27s_Hideous_Laughter_Icon.webp) | Кандидат | Падение от приступа смеха |
| `protection-from-evil-and-good` | Защита от добра и зла | [Protection_from_Evil_and_Good_Icon.webp](https://bg3.wiki/wiki/File:Protection_from_Evil_and_Good_Icon.webp) | Кандидат | Защита от определённых типов существ |
| `beast-bond` | Звериные узы | [Beast_Tamer_Icon.webp](https://bg3.wiki/wiki/File:Beast_Tamer_Icon.webp) | Аналог | Установление связи со зверем |
| `catapult` | Катапульта | [Throw_Icon.webp](https://bg3.wiki/wiki/File:Throw_Icon.webp) | Аналог | Запуск предмета в цель |
| `ice-knife` | Ледяной кинжал | [Ice_Knife_Icon.webp](https://bg3.wiki/wiki/File:Ice_Knife_Icon.webp) | Кандидат | Атака и отдельный взрыв холода |
| `healing-word` | Лечащее слово | [Healing_Word_Icon.webp](https://bg3.wiki/wiki/File:Healing_Word_Icon.webp) | Кандидат | Лечение на расстоянии за бонусное действие |
| `cure-wounds` | Лечение ран | [Cure_Wounds_Icon.webp](https://bg3.wiki/wiki/File:Cure_Wounds_Icon.webp) | Кандидат | Лечение касанием |
| `ray-of-sickness` | Луч болезни | [Ray_of_Sickness_Icon.webp](https://bg3.wiki/wiki/File:Ray_of_Sickness_Icon.webp) | Кандидат | Отравляющий луч |
| `disguise-self` | Маскировка | [Disguise_Self_Icon.webp](https://bg3.wiki/wiki/File:Disguise_Self_Icon.webp) | Кандидат | Видимая маскировка себя |
| `hunters-mark` | Метка охотника | [Hunter's_Mark_Icon.webp](https://bg3.wiki/wiki/File:Hunter%27s_Mark_Icon.webp) | Кандидат | Метка выбранной добычи |
| `inflict-wounds` | Нанесение ран | [Inflict_Wounds_Icon.webp](https://bg3.wiki/wiki/File:Inflict_Wounds_Icon.webp) | Кандидат | Некротический урон касанием |
| `guiding-bolt` | Направленный снаряд | [Guiding_Bolt_Icon.webp](https://bg3.wiki/wiki/File:Guiding_Bolt_Icon.webp) | Кандидат | Излучение и преимущество следующей атаке |
| `illusory-script` | Невидимое письмо | [Book_Hag_Quest_Icon.webp](https://bg3.wiki/wiki/File:Book_Hag_Quest_Icon.webp) | Аналог | Письмо с тайным смыслом |
| `unseen-servant` | Невидимый слуга | [Invisibility_Feature_Icon.webp](https://bg3.wiki/wiki/File:Invisibility_Feature_Icon.webp) | Аналог | Невидимый помощник |
| `detect-poison-and-disease` | Обнаружение болезней и яда | [Wasteland_Wanderer_Poison_Icon.webp](https://bg3.wiki/wiki/File:Wasteland_Wanderer_Poison_Icon.webp) | Аналог | Поиск ядов, ядовитых существ и болезней |
| `detect-evil-and-good` | Обнаружение добра и зла | [Detect_Evil_and_Good_Icon.webp](https://bg3.wiki/wiki/File:Detect_Evil_and_Good_Icon.webp) | Кандидат | Поиск присутствия определённых существ |
| `detect-magic` | Обнаружение магии | [Inspect_Moonlantern_Icon.webp](https://bg3.wiki/wiki/File:Inspect_Moonlantern_Icon.webp) | Аналог | Магическое обследование окружения |
| `burning-hands` | Огненные ладони | [Burning_Hands_Icon.webp](https://bg3.wiki/wiki/File:Burning_Hands_Icon.webp) | Кандидат | Короткий конус огня |
| `faerie-fire` | Огонь фей | [Faerie_Fire_Icon.webp](https://bg3.wiki/wiki/File:Faerie_Fire_Icon.webp) | Кандидат | Подсветка контуров целей |
| `identify` | Опознание | [Identify_Icon.webp](https://bg3.wiki/wiki/File:Identify_Icon.webp) | Кандидат | Изучение свойств и действующих чар |
| `entangle` | Опутывание | [Entangle_Icon.webp](https://bg3.wiki/wiki/File:Entangle_Icon.webp) | Кандидат | Заросли, удерживающие цели |
| `ensnaring-strike` | Опутывающий удар | [Ensnaring_Strike_Ranged_Icon.webp](https://bg3.wiki/wiki/File:Ensnaring_Strike_Ranged_Icon.webp) | Кандидат | Опутывание после попадания, общий знак для оружия |
| `charm-person` | Очарование личности | [Charm_Person_Icon.webp](https://bg3.wiki/wiki/File:Charm_Person_Icon.webp) | Кандидат | Очарование гуманоида |
| `purify-food-and-drink` | Очищение пищи и питья | [Lay_on_Hands_Cure_Icon.webp](https://bg3.wiki/wiki/File:Lay_on_Hands_Cure_Icon.webp) | Аналог | Очищение от яда и болезней |
| `feather-fall` | Падение пёрышком | [Feather_Fall_Icon.webp](https://bg3.wiki/wiki/File:Feather_Fall_Icon.webp) | Образец | Реакция при падении |
| `searing-smite` | Палящая кара | [Searing_Smite_Icon.webp](https://bg3.wiki/wiki/File:Searing_Smite_Icon.webp) | Кандидат | Кара с поджогом |
| `absorb-elements` | Поглощение стихий | [Absorb_Elements_Icon.webp](https://bg3.wiki/wiki/File:Absorb_Elements_Icon.webp) | Кандидат | Реакция на стихийный урон |
| `find-familiar` | Поиск фамильяра | [Find_Familiar_Cat_Icon.webp](https://bg3.wiki/wiki/File:Find_Familiar_Cat_Icon.webp) | Кандидат | Кошка как одна из форм фамильяра |
| `comprehend-languages` | Понимание языков | [Comprehend_Languages_Icon.webp](https://bg3.wiki/wiki/File:Comprehend_Languages_Icon.webp) | Кандидат | Понимание чужой речи и письменности |
| `bane` | Порча | [Bane_spell_Icon.webp](https://bg3.wiki/wiki/File:Bane_spell_Icon.webp) | Кандидат | Штраф к атаке и спасброску |
| `expeditious-retreat` | Поспешное отступление | [Expeditious_Retreat_Icon.webp](https://bg3.wiki/wiki/File:Expeditious_Retreat_Icon.webp) | Кандидат | Рывок за бонусное действие |
| `command` | Приказ | [Command_Approach_Icon.webp](https://bg3.wiki/wiki/File:Command_Approach_Icon.webp) | Кандидат | Один из вариантов приказа, остальные команды выбираются в карточке |
| `jump` | Прыжок | [Enhance_Leap_Icon.webp](https://bg3.wiki/wiki/File:Enhance_Leap_Icon.webp) | Кандидат | Усиление дальности прыжка |
| `false-life` | Псевдожизнь | [False_Life_Icon.webp](https://bg3.wiki/wiki/File:False_Life_Icon.webp) | Кандидат | Получение временных хитов |
| `speak-with-animals` | Разговор с животными | [Speak_with_Animals_Icon.webp](https://bg3.wiki/wiki/File:Speak_with_Animals_Icon.webp) | Кандидат | Разговор со зверем |
| `arms-of-hadar` | Руки Хадара | [Arms_of_Hadar_Icon.webp](https://bg3.wiki/wiki/File:Arms_of_Hadar_Icon.webp) | Кандидат | Щупальца вокруг заклинателя |
| `color-spray` | Сверкающие брызги | [Colour_Spray_Icon.webp](https://bg3.wiki/wiki/File:Colour_Spray_Icon.webp) | Кандидат | Ослепление в конусе |
| `hex` | Сглаз | [Hex_Icon.webp](https://bg3.wiki/wiki/File:Hex_Icon.webp) | Кандидат | Проклятие и выбор характеристики |
| `alarm` | Сигнал тревоги | [The_Watch_Icon.webp](https://bg3.wiki/wiki/File:The_Watch_Icon.webp) | Аналог | Магическая стража против вторжения |
| `snare` | Силок | [Net_Icon.webp](https://bg3.wiki/wiki/File:Net_Icon.webp) | Аналог | Ловушка для удержания цели |
| `grease` | Скольжение | [Grease_Icon.webp](https://bg3.wiki/wiki/File:Grease_Icon.webp) | Кандидат | Скользкая поверхность |
| `longstrider` | Скороход | [Longstrider_Icon.webp](https://bg3.wiki/wiki/File:Longstrider_Icon.webp) | Кандидат | Увеличение скорости |
| `chaos-bolt` | Снаряд Хаоса | [Wild_Magic_Bolt_of_Light_Activate_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Bolt_of_Light_Activate_Icon.webp) | Аналог | Непредсказуемый магический разряд |
| `create-or-destroy-water` | Сотворение или уничтожение воды | [Create_Water_Icon.webp](https://bg3.wiki/wiki/File:Create_Water_Icon.webp) | Кандидат | Общий знак до выбора создания или уничтожения воды |
| `floating-disk` | Тензеров парящий диск | [Tightening_Orbit_Icon.webp](https://bg3.wiki/wiki/File:Tightening_Orbit_Icon.webp) | Аналог | Плавучий диск, следующий за заклинателем |
| `fog-cloud` | Туманное облако | [Fog_Cloud_Icon.webp](https://bg3.wiki/wiki/File:Fog_Cloud_Icon.webp) | Кандидат | Скрывающий обзор туман |
| `sanctuary` | Убежище | [Sanctuary_Icon.webp](https://bg3.wiki/wiki/File:Sanctuary_Icon.webp) | Кандидат | Защита от выбора существа целью |
| `zephyr-strike` | Удар Зефира | [Zephyr_Flash_Icon.webp](https://bg3.wiki/wiki/File:Zephyr_Flash_Icon.webp) | Аналог | Быстрый удар на ходу |
| `sleep` | Усыпление | [Sleep_Icon.webp](https://bg3.wiki/wiki/File:Sleep_Icon.webp) | Образец | Область сна с лимитом по хитам |
| `chromatic-orb` | Цветной шарик | [Chromatic_Orb_Icon.webp](https://bg3.wiki/wiki/File:Chromatic_Orb_Icon.webp) | Кандидат | Сфера с выбором типа урона |
| `ceremony` | Церемония | [Eternal_Devotion_Icon.webp](https://bg3.wiki/wiki/File:Eternal_Devotion_Icon.webp) | Аналог | Священный обряд |
| `goodberry` | Чудо-ягоды | [Goodberry_Icon.webp](https://bg3.wiki/wiki/File:Goodberry_Icon.webp) | Кандидат | Ягоды, дающие пропитание |
| `shield` | Щит | [Shield_spell.webp](https://bg3.wiki/wiki/File:Shield_spell.webp) | Образец | Реакция, +5 к КД до начала своего хода |
| `shield-of-faith` | Щит веры | [Shield_of_Faith_Icon.webp](https://bg3.wiki/wiki/File:Shield_of_Faith_Icon.webp) | Кандидат | Бонус КД с концентрацией |

### II уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `pass-without-trace` | Бесследное передвижение | [Pass_Without_Trace_Icon.webp](https://bg3.wiki/wiki/File:Pass_Without_Trace_Icon.webp) | Кандидат | Групповой бонус к скрытности |
| `spiritual-weapon` | Божественное оружие | [Spiritual_Weapon_Halberd_Icon.webp](https://bg3.wiki/wiki/File:Spiritual_Weapon_Halberd_Icon.webp) | Кандидат | Одна из форм призванного оружия |
| `continual-flame` | Вечный огонь | [Daylight_Enchant_Item_Icon.webp](https://bg3.wiki/wiki/File:Daylight_Enchant_Item_Icon.webp) | Аналог | Светящееся пламя на предмете |
| `see-invisibility` | Видение невидимого | [See_Invisibility_Icon.webp](https://bg3.wiki/wiki/File:See_Invisibility_Icon.webp) | Кандидат | Обнаружение невидимых существ и предметов |
| `suggestion` | Внушение | [Psionic_Suggestion_Hush_Icon.webp](https://bg3.wiki/wiki/File:Psionic_Suggestion_Hush_Icon.webp) | Аналог | Внушённое действие одной цели |
| `magic-mouth` | Волшебные уста | [Talk_to_the_Sentient_Amulet_Icon.webp](https://bg3.wiki/wiki/File:Talk_to_the_Sentient_Amulet_Icon.webp) | Аналог | Предмет произносит заранее заданное сообщение |
| `arcane-lock` | Волшебный замок | [Arcane_Lock_Icon.webp](https://bg3.wiki/wiki/File:Arcane_Lock_Icon.webp) | Кандидат | Магическое запирание преграды |
| `phantasmal-force` | Воображаемая сила | [Phantasmal_Force_Icon.webp](https://bg3.wiki/wiki/File:Phantasmal_Force_Icon.webp) | Кандидат | Иллюзия в разуме одной цели |
| `augury` | Гадание | [Bad_Omen_Icon.webp](https://bg3.wiki/wiki/File:Bad_Omen_Icon.webp) | Аналог | Знамение добра или беды |
| `blindness-deafness` | Глухота/слепота | [Blindness_Icon.webp](https://bg3.wiki/wiki/File:Blindness_Icon.webp) | Аналог | Потеря зрения как один из двух эффектов |
| `flame-blade` | Горящий клинок | [Flame_Blade_Icon.webp](https://bg3.wiki/wiki/File:Flame_Blade_Icon.webp) | Кандидат | Огненное лезвие для атаки заклинанием |
| `shatter` | Дребезги | [Shatter_Icon.webp](https://bg3.wiki/wiki/File:Shatter_Icon.webp) | Кандидат | Громовой взрыв в сфере |
| `barkskin` | Дубовая кора | [Barkskin_Icon.webp](https://bg3.wiki/wiki/File:Barkskin_Icon.webp) | Кандидат | Нижняя граница КД |
| `dragons-breath` | Дыхание дракона | [Fire_Breath_Cone_Icon.webp](https://bg3.wiki/wiki/File:Fire_Breath_Cone_Icon.webp) | Аналог | Дыхание конусом, стихию определяет выбор |
| `beast-sense` | Животные чувства | [Aspect_of_the_Beast_Eagle_Icon.webp](https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Eagle_Icon.webp) | Аналог | Восприятие через органы чувств зверя |
| `cordon-of-arrows` | Завеса стрел | [Arcane_Shot_Grasping_Arrow_Icon.webp](https://bg3.wiki/wiki/File:Arcane_Shot_Grasping_Arrow_Icon.webp) | Аналог | Охраняющие периметр стрелы |
| `protection-from-poison` | Защита от яда | [Protection_from_Poison_Icon.webp](https://bg3.wiki/wiki/File:Protection_from_Poison_Icon.webp) | Кандидат | Нейтрализация и сопротивление яду |
| `warding-wind` | Защитный ветер | [Primordial_Gales_Icon.webp](https://bg3.wiki/wiki/File:Primordial_Gales_Icon.webp) | Аналог | Порывы ветра вокруг заклинателя |
| `maximilians-earthen-grasp` | Земляная хватка Максимилиана | [Grasping_Appendage_Icon.webp](https://bg3.wiki/wiki/File:Grasping_Appendage_Icon.webp) | Аналог | Захват существа рукой из земли |
| `healing-spirit` | Исцеляющий дух | [Chalice_Healing_Icon.webp](https://bg3.wiki/wiki/File:Chalice_Healing_Icon.webp) | Аналог | Исцеляющий дух в выбранной точке |
| `branding-smite` | Клеймящая кара | [Branding_Smite_Melee_Icon.webp](https://bg3.wiki/wiki/File:Branding_Smite_Melee_Icon.webp) | Кандидат | Клеймо, общий знак для обеих дистанций |
| `crown-of-madness` | Корона безумия | [Crown_of_Madness_Icon.webp](https://bg3.wiki/wiki/File:Crown_of_Madness_Icon.webp) | Кандидат | Вынужденная атака гуманоида |
| `levitate` | Левитация | [Levitate_Icon.webp](https://bg3.wiki/wiki/File:Levitate_Icon.webp) | Кандидат | Подъём и вертикальное перемещение |
| `moonbeam` | Лунный луч | [Moonbeam_Icon.webp](https://bg3.wiki/wiki/File:Moonbeam_Icon.webp) | Кандидат | Подвижный столб лунного света |
| `ray-of-enfeeblement` | Луч слабости | [Ray_of_Enfeeblement_Icon.webp](https://bg3.wiki/wiki/File:Ray_of_Enfeeblement_Icon.webp) | Кандидат | Ослабление урона оружием от СИЛ |
| `magic-weapon` | Магическое оружие | [Magic_Weapon_Icon.webp](https://bg3.wiki/wiki/File:Magic_Weapon_Icon.webp) | Кандидат | Магический бонус оружия |
| `lesser-restoration` | Малое восстановление | [Lesser_Restoration_Icon.webp](https://bg3.wiki/wiki/File:Lesser_Restoration_Icon.webp) | Кандидат | Снятие болезни или конкретного состояния |
| `acid-arrow` | Мельфова кислотная стрела | [Melf's_Acid_Arrow_Icon.webp](https://bg3.wiki/wiki/File:Melf%27s_Acid_Arrow_Icon.webp) | Кандидат | Кислота стрелой, отдельный отложенный урон |
| `prayer-of-healing` | Молебен лечения | [Prayer_of_Healing_Icon.webp](https://bg3.wiki/wiki/File:Prayer_of_Healing_Icon.webp) | Кандидат | Групповое лечение с долгим сотворением |
| `skywrite` | Небесные письмена | [Wild_Magic_Fog_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Fog_Icon.webp) | Аналог | Надпись из облаков в небе |
| `invisibility` | Невидимость | [Invisibility_spell_Icon.webp](https://bg3.wiki/wiki/File:Invisibility_spell_Icon.webp) | Образец | Атака или сотворение прекращают невидимость цели |
| `gentle-repose` | Нетленные останки | [Reaper's_Rigidity_Icon.webp](https://bg3.wiki/wiki/File:Reaper%27s_Rigidity_Icon.webp) | Аналог | Сохранение останков |
| `arcanists-magic-aura` | Нистулова ложная магия | [Wild_Magic_Enchant_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Enchant_Icon.webp) | Аналог | Подмена магического следа объекта |
| `cloud-of-daggers` | Облако кинжалов | [Cloud_of_Daggers_Icon.webp](https://bg3.wiki/wiki/File:Cloud_of_Daggers_Icon.webp) | Кандидат | Область вращающихся кинжалов |
| `zone-of-truth` | Область истины | [Righteous_Clarity_Icon.webp](https://bg3.wiki/wiki/File:Righteous_Clarity_Icon.webp) | Аналог | Принуждение к правдивым ответам |
| `detect-thoughts` | Обнаружение мыслей | [Detect_Thoughts_Icon.webp](https://bg3.wiki/wiki/File:Detect_Thoughts_Icon.webp) | Кандидат | Чтение мыслей |
| `knock` | Открывание | [Knock_Icon.webp](https://bg3.wiki/wiki/File:Knock_Icon.webp) | Образец | Снятие запора или подавление магического замка |
| `mirror-image` | Отражения | [Mirror_Image_Icon.webp](https://bg3.wiki/wiki/File:Mirror_Image_Icon.webp) | Кандидат | Защитные двойники |
| `warding-bond` | Охраняющая связь | [Warding_Bond_Icon.webp](https://bg3.wiki/wiki/File:Warding_Bond_Icon.webp) | Кандидат | Защита с разделением урона |
| `scorching-ray` | Палящий луч | [Scorching_Ray_Icon.webp](https://bg3.wiki/wiki/File:Scorching_Ray_Icon.webp) | Кандидат | Несколько огненных лучей |
| `spider-climb` | Паук | [Expert_Climber_Icon.webp](https://bg3.wiki/wiki/File:Expert_Climber_Icon.webp) | Аналог | Движение по вертикали и потолку |
| `web` | Паутина | [Web_Icon.webp](https://bg3.wiki/wiki/File:Web_Icon.webp) | Образец | Куб паутины и концентрация |
| `aganazzars-scorcher` | Пекло Аганаззара | [Fire_Breath_Line_Icon.webp](https://bg3.wiki/wiki/File:Fire_Breath_Line_Icon.webp) | Аналог | Линия обжигающего огня |
| `pyrotechnics` | Пиротехника | [Dazzling_Breath_Icon.webp](https://bg3.wiki/wiki/File:Dazzling_Breath_Icon.webp) | Аналог | Ослепляющий эффект от пламени |
| `aid` | Подмога | [Aid_Icon.webp](https://bg3.wiki/wiki/File:Aid_Icon.webp) | Кандидат | Повышение максимума и текущих хитов |
| `locate-animals-or-plants` | Поиск животных или растений | [Charm_Animals_and_Plants_Icon.webp](https://bg3.wiki/wiki/File:Charm_Animals_and_Plants_Icon.webp) | Аналог | Внимание к зверям и растениям |
| `find-traps` | Поиск ловушек | [Dungeon_Delver_Perception_Icon.webp](https://bg3.wiki/wiki/File:Dungeon_Delver_Perception_Icon.webp) | Аналог | Обнаружение скрытой ловушки |
| `locate-object` | Поиск предмета | [Arcane_Shot_Seeking_Arrow_Icon.webp](https://bg3.wiki/wiki/File:Arcane_Shot_Seeking_Arrow_Icon.webp) | Аналог | Направление к искомому предмету |
| `find-steed` | Поиск скакуна | [Aspect_of_the_Beast_Stallion_Icon.webp](https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Stallion_Icon.webp) | Аналог | Призыв скакуна |
| `gust-of-wind` | Порыв ветра | [Gust_of_Wind_Icon.webp](https://bg3.wiki/wiki/File:Gust_of_Wind_Icon.webp) | Кандидат | Постоянная линия ветра |
| `animal-messenger` | Почтовое животное | [Dire_Raven_Companion_Icon.webp](https://bg3.wiki/wiki/File:Dire_Raven_Companion_Icon.webp) | Аналог | Птица с поручением доставить слова |
| `summon-beast` | Призыв духа зверя | [Summon_Companion_Bear_Icon.webp](https://bg3.wiki/wiki/File:Summon_Companion_Bear_Icon.webp) | Аналог | Призыв звериного духа |
| `mind-spike` | Пронзание разума | [Mind_Spike_Icon.webp](https://bg3.wiki/wiki/File:Mind_Spike_Icon.webp) | Кандидат | Психический урон и отслеживание цели |
| `tashas-mind-whip` | Психическая плеть Таши | [Mind_Tax_Icon.webp](https://bg3.wiki/wiki/File:Mind_Tax_Icon.webp) | Аналог | Психическая помеха действиям цели |
| `flaming-sphere` | Пылающий шар | [Flaming_Sphere_Icon.webp](https://bg3.wiki/wiki/File:Flaming_Sphere_Icon.webp) | Кандидат | Управляемая огненная сфера |
| `dust-devil` | Пылевой вихрь | [Shifting_Winds_Icon.webp](https://bg3.wiki/wiki/File:Shifting_Winds_Icon.webp) | Аналог | Вихрь пыли |
| `blur` | Размытый образ | [Blur_Icon.webp](https://bg3.wiki/wiki/File:Blur_Icon.webp) | Кандидат | Искажённый силуэт, помеха атакам |
| `heat-metal` | Раскалённый металл | [Heat_Metal_Icon.webp](https://bg3.wiki/wiki/File:Heat_Metal_Icon.webp) | Кандидат | Нагрев металлического предмета |
| `enthrall` | Речь златоуста | [Enthrall_Icon.webp](https://bg3.wiki/wiki/File:Enthrall_Icon.webp) | Кандидат | Отвлечение внимания голосом |
| `alter-self` | Смена обличья | [Formsculpt_Tressym_Icon.webp](https://bg3.wiki/wiki/File:Formsculpt_Tressym_Icon.webp) | Аналог | Изменение тела самого заклинателя |
| `snilloccs-snowball-swarm` | Снежный шквал Сниллока | [Death_Burst_Cold_Icon.webp](https://bg3.wiki/wiki/File:Death_Burst_Cold_Icon.webp) | Аналог | Холодный взрыв в небольшой области |
| `darkvision` | Тёмное зрение | [Darkvision_spell_Icon.webp](https://bg3.wiki/wiki/File:Darkvision_spell_Icon.webp) | Кандидат | Зрение в темноте |
| `shadow-blade` | Теневой клинок | [Shadow_Blade_Icon.webp](https://bg3.wiki/wiki/File:Shadow_Blade_Icon.webp) | Кандидат | Клинок из тени |
| `silence` | Тишина | [Silence_Icon.webp](https://bg3.wiki/wiki/File:Silence_Icon.webp) | Кандидат | Область отсутствия звука |
| `rope-trick` | Трюк с верёвкой | [Hook_class_action_Icon.webp](https://bg3.wiki/wiki/File:Hook_class_action_Icon.webp) | Аналог | Подъём по верёвке в укрытие |
| `misty-step` | Туманный шаг | [Misty_Step_Icon.webp](https://bg3.wiki/wiki/File:Misty_Step_Icon.webp) | Образец | Короткая телепортация за бонусное действие |
| `darkness` | Тьма | [Darkness_Icon.webp](https://bg3.wiki/wiki/File:Darkness_Icon.webp) | Кандидат | Область магической тьмы |
| `enlarge-reduce` | Увеличение/уменьшение | [Enlarge_Reduce_Icon.webp](https://bg3.wiki/wiki/File:Enlarge_Reduce_Icon.webp) | Кандидат | Два направления изменения размера |
| `hold-person` | Удержание личности | [Hold_Person_Icon.webp](https://bg3.wiki/wiki/File:Hold_Person_Icon.webp) | Кандидат | Паралич гуманоида |
| `earthbind` | Узы земли | [Ensnaring_Strands_Icon.webp](https://bg3.wiki/wiki/File:Ensnaring_Strands_Icon.webp) | Аналог | Удержание летящего существа у земли |
| `enhance-ability` | Улучшение характеристики | [Enhance_Ability_Icon.webp](https://bg3.wiki/wiki/File:Enhance_Ability_Icon.webp) | Кандидат | Преимущество на проверки выбранной характеристики |
| `calm-emotions` | Умиротворение | [Calm_Emotions_Icon.webp](https://bg3.wiki/wiki/File:Calm_Emotions_Icon.webp) | Кандидат | Подавление сильных эмоций |
| `spike-growth` | Шипы | [Spike_Growth_Icon.webp](https://bg3.wiki/wiki/File:Spike_Growth_Icon.webp) | Кандидат | Шипы наносят урон при движении |

### III уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `aura-of-vitality` | Аура живучести | [Warden_of_Vitality_Icon.webp](https://bg3.wiki/wiki/File:Warden_of_Vitality_Icon.webp) | Кандидат | Повторное исцеление в области |
| `wall-of-water` | Водяная стена | [Multiattack_Water_Elemental_Icon.webp](https://bg3.wiki/wiki/File:Multiattack_Water_Elemental_Icon.webp) | Аналог | Водная преграда |
| `revivify` | Возрождение | [Revivify_Icon.webp](https://bg3.wiki/wiki/File:Revivify_Icon.webp) | Кандидат | Оживление вскоре после смерти |
| `animate-dead` | Восставший труп | [Animate_Dead_Icon.webp](https://bg3.wiki/wiki/File:Animate_Dead_Icon.webp) | Кандидат | Скелет или зомби из останков |
| `gaseous-form` | Газообразная форма | [Gaseous_Form_Icon.webp](https://bg3.wiki/wiki/File:Gaseous_Form_Icon.webp) | Кандидат | Газообразное тело |
| `hypnotic-pattern` | Гипнотический узор | [Hypnotic_Pattern_Icon.webp](https://bg3.wiki/wiki/File:Hypnotic_Pattern_Icon.webp) | Кандидат | Гипнотическое воздействие в кубе |
| `hunger-of-hadar` | Голод Хадара | [Hunger_of_Hadar_Icon.webp](https://bg3.wiki/wiki/File:Hunger_of_Hadar_Icon.webp) | Кандидат | Сфера тьмы с холодом и кислотой |
| `thunder-step` | Громовой шаг | [Thundering_Vault_Icon.webp](https://bg3.wiki/wiki/File:Thundering_Vault_Icon.webp) | Аналог | Перемещение со взрывом грома |
| `daylight` | Дневной свет | [Daylight_Icon.webp](https://bg3.wiki/wiki/File:Daylight_Icon.webp) | Кандидат | Яркий свет в большой области |
| `catnap` | Дрёма | [Pacifying_Spores_Icon.webp](https://bg3.wiki/wiki/File:Pacifying_Spores_Icon.webp) | Аналог | Усыпляющий отдых нескольких существ |
| `spirit-guardians` | Духовные стражи | [Spirit_Guardians_Icon.webp](https://bg3.wiki/wiki/File:Spirit_Guardians_Icon.webp) | Кандидат | Область духов вокруг заклинателя |
| `slow` | Замедление | [Slow_Icon.webp](https://bg3.wiki/wiki/File:Slow_Icon.webp) | Кандидат | Замедление выбранных целей |
| `protection-from-energy` | Защита от энергии | [Protection_from_Energy_Icon.webp](https://bg3.wiki/wiki/File:Protection_from_Energy_Icon.webp) | Кандидат | Сопротивление выбранному виду энергии |
| `stinking-cloud` | Зловонное облако | [Stinking_Cloud_Icon.webp](https://bg3.wiki/wiki/File:Stinking_Cloud_Icon.webp) | Кандидат | Тошнотворный газ |
| `erupting-earth` | Извержение земли | [Multiattack_Earth_Elemental_Icon.webp](https://bg3.wiki/wiki/File:Multiattack_Earth_Elemental_Icon.webp) | Аналог | Выброс камней и земли |
| `enemies-abound` | Изобилие врагов | [Curse_of_Regret_Icon.webp](https://bg3.wiki/wiki/File:Curse_of_Regret_Icon.webp) | Аналог | Враждебность из-за помрачения рассудка |
| `counterspell` | Контрзаклинание | [Counterspell_Icon.webp](https://bg3.wiki/wiki/File:Counterspell_Icon.webp) | Кандидат | Реакция на чужое сотворение |
| `intellect-fortress` | Крепость интеллекта | [Thought_Shield_Psychic_Resistance_Icon.webp](https://bg3.wiki/wiki/File:Thought_Shield_Psychic_Resistance_Icon.webp) | Аналог | Защита разума от психического урона |
| `tiny-servant` | Крошечный слуга | [Animating_Spores_Icon.webp](https://bg3.wiki/wiki/File:Animating_Spores_Icon.webp) | Аналог | Оживление маленького предмета |
| `tiny-hut` | Леомундова хижина | [Spindleweb_Sanctuary_Icon.webp](https://bg3.wiki/wiki/File:Spindleweb_Sanctuary_Icon.webp) | Аналог | Куполообразное укрытие |
| `magic-circle` | Магический круг | [Magic_Circle_Icon.webp](https://bg3.wiki/wiki/File:Magic_Circle_Icon.webp) | Кандидат | Сдерживание определённых существ в цилиндре |
| `crusaders-mantle` | Мантия крестоносца | [Crusader's_Mantle_Icon.webp](https://bg3.wiki/wiki/File:Crusader%27s_Mantle_Icon.webp) | Кандидат | Союзники усиливают атаки излучением |
| `beacon-of-hope` | Маяк надежды | [Beacon_of_Hope_Icon.webp](https://bg3.wiki/wiki/File:Beacon_of_Hope_Icon.webp) | Кандидат | Надежда и усиление лечения |
| `melfs-minute-meteors` | Мельфовы маленькие метеоры | [Chromatic_Orb_Fire_Icon.webp](https://bg3.wiki/wiki/File:Chromatic_Orb_Fire_Icon.webp) | Аналог | Серия малых огненных сфер |
| `blink` | Мерцание | [Blink_Icon.webp](https://bg3.wiki/wiki/File:Blink_Icon.webp) | Кандидат | Временное исчезновение в эфире |
| `sleet-storm` | Метель | [Sleet_Storm_Icon.webp](https://bg3.wiki/wiki/File:Sleet_Storm_Icon.webp) | Кандидат | Ледяное ненастье в цилиндре |
| `mass-healing-word` | Множественное лечащее слово | [Mass_Healing_Word_Icon.webp](https://bg3.wiki/wiki/File:Mass_Healing_Word_Icon.webp) | Кандидат | Групповое лечение за бонусное действие |
| `lightning-arrow` | Молниевая стрела | [Lightning_Arrow_Icon.webp](https://bg3.wiki/wiki/File:Lightning_Arrow_Icon.webp) | Кандидат | Стрела с разрядом вокруг цели |
| `lightning-bolt` | Молния | [Lightning_Bolt_Icon.webp](https://bg3.wiki/wiki/File:Lightning_Bolt_Icon.webp) | Кандидат | Длинная линия электричества |
| `nondetection` | Необнаружимость | [Shrouded_in_Shadow_Icon.webp](https://bg3.wiki/wiki/File:Shrouded_in_Shadow_Icon.webp) | Аналог | Сокрытие от магического обнаружения |
| `major-image` | Образ | [Wild_Magic_Blur_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Blur_Icon.webp) | Аналог | Зрительная иллюзия со звуком и ощущениями |
| `fireball` | Огненный шар | [Fireball_Icon.webp](https://bg3.wiki/wiki/File:Fireball_Icon.webp) | Образец | Огненная сфера и спасбросок ЛОВ |
| `blinding-smite` | Ослепляющая кара | [Blinding_Smite_Icon.webp](https://bg3.wiki/wiki/File:Blinding_Smite_Icon.webp) | Кандидат | Кара с ослеплением |
| `glyph-of-warding` | Охранные руны | [Glyph_of_Warding_Icon.webp](https://bg3.wiki/wiki/File:Glyph_of_Warding_Icon.webp) | Кандидат | Руна с условием срабатывания |
| `life-transference` | Передача жизни | [Transfuse_Health_Icon.webp](https://bg3.wiki/wiki/File:Transfuse_Health_Icon.webp) | Аналог | Собственные хиты в обмен на лечение союзника |
| `wall-of-sand` | Песчаная стена | [Dirty_Trick_Sand_Toss_Icon.webp](https://bg3.wiki/wiki/File:Dirty_Trick_Sand_Toss_Icon.webp) | Аналог | Завеса песка |
| `water-breathing` | Подводное дыхание | [Wild_Shape_Water_Myrmidon_Icon.webp](https://bg3.wiki/wiki/File:Wild_Shape_Water_Myrmidon_Icon.webp) | Аналог | Возможность находиться под водой |
| `clairvoyance` | Подсматривание | [Third_Eye_See_Invisibility_Icon.webp](https://bg3.wiki/wiki/File:Third_Eye_See_Invisibility_Icon.webp) | Аналог | Удалённый сенсор зрения или слуха |
| `spirit-shroud` | Покров духа | [Circle_of_Bones_Icon.webp](https://bg3.wiki/wiki/File:Circle_of_Bones_Icon.webp) | Аналог | Духи умерших вокруг заклинателя |
| `fly` | Полёт | [Grant_Flight_Icon.webp](https://bg3.wiki/wiki/File:Grant_Flight_Icon.webp) | Образец | Касание, скорость полёта и концентрация |
| `sending` | Послание | [Thought_Shield_Psychic_Reflection_Icon.webp](https://bg3.wiki/wiki/File:Thought_Shield_Psychic_Reflection_Icon.webp) | Аналог | Отправка мысли и мысленный ответ |
| `phantom-steed` | Призрачный скакун | [Splinter_Shadow_Icon.webp](https://bg3.wiki/wiki/File:Splinter_Shadow_Icon.webp) | Аналог | Призрачный образ скакуна |
| `summon-undead` | Призыв духа нежити | [Animate_Dead_Ghoul_Icon.webp](https://bg3.wiki/wiki/File:Animate_Dead_Ghoul_Icon.webp) | Аналог | Дух нежити, один из обликов |
| `summon-shadowspawn` | Призыв духа тени | [Conjure_Shadow_Lantern_Wraith_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Shadow_Lantern_Wraith_Icon.webp) | Аналог | Призыв духа тьмы |
| `summon-fey` | Призыв духа феи | [Moonlight_Butterflies_Icon.webp](https://bg3.wiki/wiki/File:Moonlight_Butterflies_Icon.webp) | Аналог | Дух феи и его волшебные проявления |
| `conjure-animals` | Призыв животных | [Conjure_Animals_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Animals_Icon.webp) | Кандидат | Звери по призыву |
| `conjure-barrage` | Призыв заграждения | [Conjure_Barrage_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Barrage_Icon.webp) | Кандидат | Конус копий оружия или боеприпаса |
| `call-lightning` | Призыв молнии | [Call_Lightning_Icon.webp](https://bg3.wiki/wiki/File:Call_Lightning_Icon.webp) | Кандидат | Грозовая туча и повторный разряд |
| `summon-lesser-demons` | Призыв низших демонов | [Find_Familiar_Quasit_Icon.webp](https://bg3.wiki/wiki/File:Find_Familiar_Quasit_Icon.webp) | Аналог | Призыв малых демонов |
| `vampiric-touch` | Прикосновение вампира | [Vampiric_Touch_Icon.webp](https://bg3.wiki/wiki/File:Vampiric_Touch_Icon.webp) | Кандидат | Атака касанием с восстановлением хитов |
| `tidal-wave` | Приливная волна | [Water_Whip_Knock_Prone_Icon.webp](https://bg3.wiki/wiki/File:Water_Whip_Knock_Prone_Icon.webp) | Аналог | Удар волной, сбивающей с ног |
| `feign-death` | Притворная смерть | [Feign_Death_Icon.webp](https://bg3.wiki/wiki/File:Feign_Death_Icon.webp) | Кандидат | Имитация смерти существа |
| `bestow-curse` | Проклятие | [Bestow_Curse_Icon.webp](https://bg3.wiki/wiki/File:Bestow_Curse_Icon.webp) | Кандидат | Проклятие с выбором эффекта |
| `flame-arrows` | Пылающие стрелы | [Fiery_Shot_Icon.webp](https://bg3.wiki/wiki/File:Fiery_Shot_Icon.webp) | Аналог | Воспламенение боеприпасов |
| `speak-with-dead` | Разговор с мёртвыми | [Speak_with_Dead_Icon.webp](https://bg3.wiki/wiki/File:Speak_with_Dead_Icon.webp) | Кандидат | Вопросы умершему |
| `speak-with-plants` | Разговор с растениями | [Land's_Stride_Plants_Icon.webp](https://bg3.wiki/wiki/File:Land%27s_Stride_Plants_Icon.webp) | Аналог | Общение с растениями |
| `dispel-magic` | Рассеивание магии | [Dispel_Evil_And_Good_Break_Enchantment_Icon.webp](https://bg3.wiki/wiki/File:Dispel_Evil_And_Good_Break_Enchantment_Icon.webp) | Аналог | Снятие действующих чар |
| `plant-growth` | Рост растений | [Plant_Growth_Icon.webp](https://bg3.wiki/wiki/File:Plant_Growth_Icon.webp) | Кандидат | Густая растительность или плодородие |
| `meld-into-stone` | Слияние с камнем | [Stand_Like_Stone_Icon.webp](https://bg3.wiki/wiki/File:Stand_Like_Stone_Icon.webp) | Аналог | Слияние с камнем |
| `remove-curse` | Снятие проклятья | [Remove_Curse_Icon.webp](https://bg3.wiki/wiki/File:Remove_Curse_Icon.webp) | Кандидат | Снятие проклятия |
| `create-food-and-water` | Сотворение пищи и воды | [Divine_Intervention_Golden_Generosity_Icon.webp](https://bg3.wiki/wiki/File:Divine_Intervention_Golden_Generosity_Icon.webp) | Аналог | Дар припасов для группы |
| `wind-wall` | Стена ветров | [Protection_From_Missiles_Icon.webp](https://bg3.wiki/wiki/File:Protection_From_Missiles_Icon.webp) | Аналог | Воздушная преграда против снарядов |
| `elemental-weapon` | Стихийное оружие | [Elemental_Weapon_Icon.webp](https://bg3.wiki/wiki/File:Elemental_Weapon_Icon.webp) | Кандидат | Усиление оружия выбранной стихией |
| `fear` | Ужас | [Fear_Icon.webp](https://bg3.wiki/wiki/File:Fear_Icon.webp) | Кандидат | Испуг в конусе |
| `haste` | Ускорение | [Haste_Icon.webp](https://bg3.wiki/wiki/File:Haste_Icon.webp) | Кандидат | Ускорение и ограниченное дополнительное действие |
| `water-walk` | Хождение по воде | [Unarmoured_Movement_2_Icon.webp](https://bg3.wiki/wiki/File:Unarmoured_Movement_2_Icon.webp) | Аналог | Движение по поверхности воды |
| `tongues` | Языки | [Knowledge_of_the_Ages_Icon.webp](https://bg3.wiki/wiki/File:Knowledge_of_the_Ages_Icon.webp) | Аналог | Владение речью на незнакомых языках |

### IV уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `aura-of-life` | Аура жизни | [Healing_Incense_Aura_Icon.webp](https://bg3.wiki/wiki/File:Healing_Incense_Aura_Icon.webp) | Аналог | Аура, поддерживающая жизнь |
| `aura-of-purity` | Аура очищения | [Strongheart_Resilience_Icon.webp](https://bg3.wiki/wiki/File:Strongheart_Resilience_Icon.webp) | Аналог | Защита группы от болезней и ядов |
| `sickening-radiance` | Болезненное сияние | [Wild_Magic_Bolt_of_Light_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Bolt_of_Light_Icon.webp) | Аналог | Опасная область излучения |
| `faithful-hound` | Верный пёс Морденкайнена | [Find_Familiar_Scratch_Icon.webp](https://bg3.wiki/wiki/File:Find_Familiar_Scratch_Icon.webp) | Аналог | Пёс на страже |
| `control-water` | Власть над водами | [Conjure_Elemental_Water_Myrmidon_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Elemental_Water_Myrmidon_Icon.webp) | Аналог | Управление водной стихией |
| `watery-sphere` | Водяная сфера | [Conjure_Elemental_Water_Elemental_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Elemental_Water_Elemental_Icon.webp) | Аналог | Сдерживающая сфера воды |
| `phantasmal-killer` | Воображаемый убийца | [Phantasmal_Killer_Icon.webp](https://bg3.wiki/wiki/File:Phantasmal_Killer_Icon.webp) | Кандидат | Кошмар одной цели |
| `greater-invisibility` | Высшая невидимость | [Greater_Invisibility_Icon.webp](https://bg3.wiki/wiki/File:Greater_Invisibility_Icon.webp) | Кандидат | Невидимость сохраняется при атаке |
| `giant-insect` | Гигантское насекомое | [Giant_Insect_Spider_Icon.webp](https://bg3.wiki/wiki/File:Giant_Insect_Spider_Icon.webp) | Кандидат | Паук как одна из допустимых форм |
| `ice-storm` | Град | [Ice_Storm_Icon.webp](https://bg3.wiki/wiki/File:Ice_Storm_Icon.webp) | Кандидат | Град в цилиндре |
| `vitriolic-sphere` | Едкий шар | [Chromatic_Orb_Acid_Icon.webp](https://bg3.wiki/wiki/File:Chromatic_Orb_Acid_Icon.webp) | Аналог | Разрыв кислотной сферы |
| `death-ward` | Защита от смерти | [Death_Ward_Icon.webp](https://bg3.wiki/wiki/File:Death_Ward_Icon.webp) | Кандидат | Защита от смертельного исхода |
| `banishment` | Изгнание | [Banishment_Icon.webp](https://bg3.wiki/wiki/File:Banishment_Icon.webp) | Кандидат | Удаление существа с плана |
| `fabricate` | Изготовление | [Experimental_Alchemy_Icon.webp](https://bg3.wiki/wiki/File:Experimental_Alchemy_Icon.webp) | Аналог | Изготовление изделия из сырья |
| `stone-shape` | Изменение формы камня | [Conjure_Elemental_Earth_Myrmidon_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Elemental_Earth_Myrmidon_Icon.webp) | Аналог | Придание камню формы |
| `private-sanctum` | Кабинет Морденкайнена | [Mind_Sanctuary_Icon.webp](https://bg3.wiki/wiki/File:Mind_Sanctuary_Icon.webp) | Аналог | Закрытое от наблюдения пространство |
| `stoneskin` | Каменная кожа | [Stoneskin_Icon.webp](https://bg3.wiki/wiki/File:Stoneskin_Icon.webp) | Кандидат | Сопротивление немагическому физическому урону |
| `secret-chest` | Леомундов потайной сундук | [Dismiss_Arcane_Lock_Icon.webp](https://bg3.wiki/wiki/File:Dismiss_Arcane_Lock_Icon.webp) | Аналог | Магический доступ к спрятанному сундуку |
| `arcane-eye` | Магический глаз | [Arcane_Eye_Icon.webp](https://bg3.wiki/wiki/File:Arcane_Eye_Icon.webp) | Кандидат | Подвижный сенсор наблюдения |
| `hallucinatory-terrain` | Мираж | [Hallucination_Spores_Icon.webp](https://bg3.wiki/wiki/File:Hallucination_Spores_Icon.webp) | Аналог | Искажение восприятия местности |
| `shadow-of-moil` | Облачение тени | [Darkness_Cloak_Icon.webp](https://bg3.wiki/wiki/File:Darkness_Cloak_Icon.webp) | Аналог | Тени, окутывающие заклинателя |
| `staggering-smite` | Оглушающая кара | [Staggering_Smite_Icon.webp](https://bg3.wiki/wiki/File:Staggering_Smite_Icon.webp) | Кандидат | Кара с психическим уроном |
| `wall-of-fire` | Огненная стена | [Wall_of_Fire_Icon.webp](https://bg3.wiki/wiki/File:Wall_of_Fire_Icon.webp) | Кандидат | Обжигающая сторона стены |
| `fire-shield` | Огненный щит | [Fire_Shield_Icon.webp](https://bg3.wiki/wiki/File:Fire_Shield_Icon.webp) | Кандидат | Защита с выбором холода или жара |
| `resilient-sphere` | Отилюков упругий шар | [Otiluke's_Resilient_Sphere_Icon.webp](https://bg3.wiki/wiki/File:Otiluke%27s_Resilient_Sphere_Icon.webp) | Кандидат | Защитная сфера вокруг одной цели |
| `charm-monster` | Очарование монстра | [Fiendish_Charm_Icon.webp](https://bg3.wiki/wiki/File:Fiendish_Charm_Icon.webp) | Аналог | Очарование существа |
| `dimension-door` | Переносящая дверь | [Dimension_Door_Icon.webp](https://bg3.wiki/wiki/File:Dimension_Door_Icon.webp) | Кандидат | Переход вместе с попутчиком |
| `dominate-beast` | Подчинение зверя | [Dominate_Beast_Icon.webp](https://bg3.wiki/wiki/File:Dominate_Beast_Icon.webp) | Кандидат | Контроль над зверем |
| `find-greater-steed` | Поиск высшего скакуна | [Fly_Giant_Eagle_Icon.webp](https://bg3.wiki/wiki/File:Fly_Giant_Eagle_Icon.webp) | Аналог | Призыв летающего скакуна |
| `locate-creature` | Поиск существа | [Prey's_Scent_Icon.webp](https://bg3.wiki/wiki/File:Prey%27s_Scent_Icon.webp) | Аналог | Поиск определённого существа |
| `polymorph` | Превращение | [Polymorph_Icon.webp](https://bg3.wiki/wiki/File:Polymorph_Icon.webp) | Кандидат | Звериная форма одной цели |
| `divination` | Предсказание | [Owl's_Wisdom_Icon.webp](https://bg3.wiki/wiki/File:Owl%27s_Wisdom_Icon.webp) | Аналог | Мудрый ответ на вопрос о будущем |
| `summon-greater-demon` | Призыв высшего демона | [Dreadful_Aspect_Icon.webp](https://bg3.wiki/wiki/File:Dreadful_Aspect_Icon.webp) | Аналог | Явление могучего демона |
| `summon-aberration` | Призыв духа аберрации | [Conjure_Us_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Us_Icon.webp) | Аналог | Призыв аберрации |
| `summon-construct` | Призыв духа конструкта | [Gondian_Steel_Watcher_Icon.webp](https://bg3.wiki/wiki/File:Gondian_Steel_Watcher_Icon.webp) | Аналог | Призыв механического стража |
| `summon-elemental` | Призыв духа стихии | [Conjure_Elemental_Earth_Elemental_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Elemental_Earth_Elemental_Icon.webp) | Аналог | Призыв духа стихии |
| `conjure-woodland-beings` | Призыв лесных обитателей | [Conjure_Woodland_Being_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Woodland_Being_Icon.webp) | Кандидат | Призыв обитателей леса |
| `conjure-minor-elementals` | Призыв малых элементалей | [Conjure_Minor_Elemental_Ice_Mephits_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Minor_Elemental_Ice_Mephits_Icon.webp) | Кандидат | Малые элементали, вариант группы мефитов |
| `compulsion` | Принуждение | [Karsus'_Compulsion_Icon.webp](https://bg3.wiki/wiki/File:Karsus%27_Compulsion_Icon.webp) | Аналог | Принуждение двигаться в указанную сторону |
| `elemental-bane` | Проклятье стихий | [Elemental_Affinity_Damage_Icon.webp](https://bg3.wiki/wiki/File:Elemental_Affinity_Damage_Icon.webp) | Аналог | Ослабление против выбранной стихии |
| `freedom-of-movement` | Свобода перемещения | [Freedom_of_Movement_Icon.webp](https://bg3.wiki/wiki/File:Freedom_of_Movement_Icon.webp) | Кандидат | Защита свободы движения |
| `confusion` | Смятение | [Confusion_Icon.webp](https://bg3.wiki/wiki/File:Confusion_Icon.webp) | Кандидат | Непредсказуемое поведение группы |
| `guardian-of-faith` | Страж веры | [Guardian_of_Faith_Icon.webp](https://bg3.wiki/wiki/File:Guardian_of_Faith_Icon.webp) | Кандидат | Неподвижный страж области |
| `guardian-of-nature` | Страж природы | [Strengthened_Shillelagh_Icon.webp](https://bg3.wiki/wiki/File:Strengthened_Shillelagh_Icon.webp) | Аналог | Усиление силой природы |
| `storm-sphere` | Сфера бури | [Lightning_Aura_Icon.webp](https://bg3.wiki/wiki/File:Lightning_Aura_Icon.webp) | Аналог | Область с разрядами молнии |
| `blight` | Усыхание | [Blight_Icon.webp](https://bg3.wiki/wiki/File:Blight_Icon.webp) | Кандидат | Иссушение одной цели |
| `grasping-vine` | Цепкая лоза | [Grasping_Vine_Icon.webp](https://bg3.wiki/wiki/File:Grasping_Vine_Icon.webp) | Кандидат | Притягивание лозой |
| `black-tentacles` | Эвардовы чёрные щупальца | [Evard's_Black_Tentacles_Icon.webp](https://bg3.wiki/wiki/File:Evard%27s_Black_Tentacles_Icon.webp) | Кандидат | Щупальца, удерживающие в области |

### V уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `swift-quiver` | Быстрый колчан | [Quickspell_Flinger_Icon.webp](https://bg3.wiki/wiki/File:Quickspell_Flinger_Icon.webp) | Аналог | Дополнительные выстрелы |
| `dream` | Вещий сон | [Selûne's_Dream_Icon.webp](https://bg3.wiki/wiki/File:Sel%C3%BBne%27s_Dream_Icon.webp) | Аналог | Посещение чужого сна |
| `control-winds` | Власть над ветрами | [Conjure_Elemental_Air_Elemental_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Elemental_Air_Elemental_Icon.webp) | Аналог | Смена силы и направления ветра |
| `maelstrom` | Водоворот | [Water_Whip_Pull_Icon.webp](https://bg3.wiki/wiki/File:Water_Whip_Pull_Icon.webp) | Аналог | Водоворот стягивает цели к центру |
| `greater-restoration` | Высшее восстановление | [Greater_Restoration_Icon.webp](https://bg3.wiki/wiki/File:Greater_Restoration_Icon.webp) | Кандидат | Снятие тяжёлого длительного эффекта |
| `wrath-of-nature` | Гнев природы | [Wild_Magic_Vine_Growth_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Vine_Growth_Icon.webp) | Аналог | Природа атакует противника |
| `far-step` | Далёкий шаг | [Wild_Magic_Teleport_barbarian_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Teleport_barbarian_Icon.webp) | Аналог | Серия телепортаций |
| `arcane-hand` | Длань Бигби | [Grasping_Pull_Icon.webp](https://bg3.wiki/wiki/File:Grasping_Pull_Icon.webp) | Аналог | Силовая рука для захвата и перемещения |
| `tree-stride` | Древесный путь | [Land's_Stride_Advantage_Icon.webp](https://bg3.wiki/wiki/File:Land%27s_Stride_Advantage_Icon.webp) | Аналог | Переход между деревьями |
| `contagion` | Заражение | [Contagion_Flesh_Rot_Icon.webp](https://bg3.wiki/wiki/File:Contagion_Flesh_Rot_Icon.webp) | Кандидат | Одна из болезней, общий знак до выбора |
| `legend-lore` | Знание легенд | [Book_of_Ancient_Secrets_Icon.webp](https://bg3.wiki/wiki/File:Book_of_Ancient_Secrets_Icon.webp) | Аналог | Сведения о легендарном объекте |
| `banishing-smite` | Изгоняющая кара | [Banishing_Smite_Melee_Icon.webp](https://bg3.wiki/wiki/File:Banishing_Smite_Melee_Icon.webp) | Кандидат | Кара с изгнанием цели |
| `modify-memory` | Изменение памяти | [Fracture_Psyche_Icon.webp](https://bg3.wiki/wiki/File:Fracture_Psyche_Icon.webp) | Аналог | Изменение фрагмента памяти |
| `infernal-calling` | Инфернальный зов | [Mizora,_Agent_of_Avernus_Icon.webp](https://bg3.wiki/wiki/File:Mizora%2C_Agent_of_Avernus_Icon.webp) | Аналог | Появление дьявола из Девяти Преисподних |
| `immolation` | Испепеление | [Self_Immolation_Icon.webp](https://bg3.wiki/wiki/File:Self_Immolation_Icon.webp) | Аналог | Охваченная пламенем цель |
| `wall-of-stone` | Каменная стена | [Wall_of_Stone_Icon.webp](https://bg3.wiki/wiki/File:Wall_of_Stone_Icon.webp) | Кандидат | Каменные секции стены |
| `cone-of-cold` | Конус холода | [Cone_of_Cold_Icon.webp](https://bg3.wiki/wiki/File:Cone_of_Cold_Icon.webp) | Кандидат | Конус обжигающего холода |
| `circle-of-power` | Круг силы | [Heart_of_the_Storm_Resistance_Icon.webp](https://bg3.wiki/wiki/File:Heart_of_the_Storm_Resistance_Icon.webp) | Аналог | Круг сопротивления магии |
| `teleportation-circle` | Круг телепортации | [Magic_Circle_Elemental_Icon.webp](https://bg3.wiki/wiki/File:Magic_Circle_Elemental_Icon.webp) | Аналог | Начертанный круг для перехода |
| `telepathic-bond` | Ментальная связь Рэри | [Companions_Bond_Icon.webp](https://bg3.wiki/wiki/File:Companions_Bond_Icon.webp) | Аналог | Мысленная связь группы |
| `mass-cure-wounds` | Множественное лечение ран | [Mass_Cure_Wounds_Icon.webp](https://bg3.wiki/wiki/File:Mass_Cure_Wounds_Icon.webp) | Кандидат | Групповое лечение за действие |
| `scrying` | Наблюдение | [Third_Eye_Darkvision_Icon.webp](https://bg3.wiki/wiki/File:Third_Eye_Darkvision_Icon.webp) | Аналог | Наблюдение за далёкой целью |
| `insect-plague` | Нашествие насекомых | [Insect_Plague_Icon.webp](https://bg3.wiki/wiki/File:Insect_Plague_Icon.webp) | Кандидат | Область роя насекомых |
| `flame-strike` | Небесный огонь | [Flame_Strike_Icon.webp](https://bg3.wiki/wiki/File:Flame_Strike_Icon.webp) | Кандидат | Столб огня и излучения |
| `enervation` | Обессиливание | [Lifedrinker_Icon.webp](https://bg3.wiki/wiki/File:Lifedrinker_Icon.webp) | Аналог | Вытягивание жизненной силы на расстоянии |
| `geas` | Обет | [Command_Grovel_Icon.webp](https://bg3.wiki/wiki/File:Command_Grovel_Icon.webp) | Аналог | Длительное магическое повеление |
| `cloudkill` | Облако смерти | [Cloudkill_Icon.webp](https://bg3.wiki/wiki/File:Cloudkill_Icon.webp) | Кандидат | Движущаяся область ядовитого газа |
| `commune` | Общение | [Ptarian_Dogma_Icon.webp](https://bg3.wiki/wiki/File:Ptarian_Dogma_Icon.webp) | Аналог | Обращение к божеству за ответом |
| `commune-with-nature` | Общение с природой | [Grassland_Icon.webp](https://bg3.wiki/wiki/File:Grassland_Icon.webp) | Аналог | Обращение к окружающей местности |
| `raise-dead` | Оживление | [Soul_Offering_Icon.webp](https://bg3.wiki/wiki/File:Soul_Offering_Icon.webp) | Аналог | Возвращение души в собственное тело |
| `animate-objects` | Оживление вещей | [Wild_Magic_Enchant_Weapons_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Enchant_Weapons_Icon.webp) | Аналог | Заклинание превращает предметы в бойцов |
| `planar-binding` | Планарные узы | [Planar_Binding_Icon.webp](https://bg3.wiki/wiki/File:Planar_Binding_Icon.webp) | Кандидат | Удержание призванного существа на службе |
| `danse-macabre` | Пляска смерти | [Danse_Macabre_Icon.webp](https://bg3.wiki/wiki/File:Danse_Macabre_Icon.webp) | Кандидат | Одновременное поднятие группы мертвецов |
| `dominate-person` | Подчинение личности | [Dominate_Person_Icon.webp](https://bg3.wiki/wiki/File:Dominate_Person_Icon.webp) | Кандидат | Контроль над гуманоидом |
| `negative-energy-flood` | Поток негативной энергии | [Divine_Strike_Necrotic_Ranged_Icon.webp](https://bg3.wiki/wiki/File:Divine_Strike_Necrotic_Ranged_Icon.webp) | Аналог | Поток некротической энергии в цель |
| `antilife-shell` | Преграда жизни | [Reflective_Shell_Icon.webp](https://bg3.wiki/wiki/File:Reflective_Shell_Icon.webp) | Аналог | Оболочка, преграждающая путь живым |
| `transmute-rock` | Преобразование камня | [Conjure_Minor_Elemental_Mud_Mephits_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Minor_Elemental_Mud_Mephits_Icon.webp) | Аналог | Превращение камня в грязь и обратно |
| `summon-celestial` | Призыв духа небожителя | [Divine_Guardian_Icon.webp](https://bg3.wiki/wiki/File:Divine_Guardian_Icon.webp) | Аналог | Небесный дух в роли защитника |
| `conjure-volley` | Призыв залпа | [Volley_Icon.webp](https://bg3.wiki/wiki/File:Volley_Icon.webp) | Аналог | Залп боеприпасов по области |
| `conjure-elemental` | Призыв элементаля | [Conjure_Elemental_Icon.webp](https://bg3.wiki/wiki/File:Conjure_Elemental_Icon.webp) | Кандидат | Элементаль из выбранной стихии |
| `seeming` | Притворство | [Seeming_Icon.webp](https://bg3.wiki/wiki/File:Seeming_Icon.webp) | Кандидат | Иллюзорная маскировка группы |
| `awaken` | Пробуждение разума | [Awakened_Icon.webp](https://bg3.wiki/wiki/File:Awakened_Icon.webp) | Аналог | Пробуждение разума растения или зверя |
| `destructive-wave` | Разрушительная волна | [Destructive_Wave_Icon.webp](https://bg3.wiki/wiki/File:Destructive_Wave_Icon.webp) | Кандидат | Громовая волна с дополнительным типом урона |
| `dawn` | Рассвет | [Break_of_Dawn_Icon.webp](https://bg3.wiki/wiki/File:Break_of_Dawn_Icon.webp) | Аналог | Столб солнечного света |
| `dispel-evil-and-good` | Рассеивание добра и зла | [Dispel_Evil_And_Good_Icon.webp](https://bg3.wiki/wiki/File:Dispel_Evil_And_Good_Icon.webp) | Кандидат | Защита с возможностью изгнания |
| `reincarnate` | Реинкарнация | [Dismiss_Wild_Shape_Icon.webp](https://bg3.wiki/wiki/File:Dismiss_Wild_Shape_Icon.webp) | Аналог | Возвращение души в новое тело |
| `contact-other-plane` | Связь с иным миром | [Contact_Mizora_Icon.webp](https://bg3.wiki/wiki/File:Contact_Mizora_Icon.webp) | Аналог | Связь с разумом на другом плане |
| `hallow` | Святилище | [Turn_the_Unholy_Icon.webp](https://bg3.wiki/wiki/File:Turn_the_Unholy_Icon.webp) | Аналог | Освящённая область против нечисти |
| `holy-weapon` | Священное оружие | [Sacred_Weapon_Icon.webp](https://bg3.wiki/wiki/File:Sacred_Weapon_Icon.webp) | Аналог | Освящённое оружие |
| `wall-of-force` | Силовая стена | [Shield_of_Thralls_Icon.webp](https://bg3.wiki/wiki/File:Shield_of_Thralls_Icon.webp) | Аналог | Непроницаемая преграда из силы |
| `synaptic-static` | Синоптический разряд | [Synaptic_Discharge_Icon.webp](https://bg3.wiki/wiki/File:Synaptic_Discharge_Icon.webp) | Аналог | Психический взрыв в области |
| `passwall` | Создание прохода | [Force_Tunnel_Icon.webp](https://bg3.wiki/wiki/File:Force_Tunnel_Icon.webp) | Аналог | Проход через препятствие |
| `creation` | Сотворение | [Transmuter's_Stone_passive_feature_Icon.webp](https://bg3.wiki/wiki/File:Transmuter%27s_Stone_passive_feature_Icon.webp) | Аналог | Придание формы материалу |
| `wall-of-light` | Стена света | [Improved_Warding_Flare_Icon.webp](https://bg3.wiki/wiki/File:Improved_Warding_Flare_Icon.webp) | Аналог | Завеса слепящего света |
| `telekinesis` | Телекинез | [Telekinesis_Icon.webp](https://bg3.wiki/wiki/File:Telekinesis_Icon.webp) | Кандидат | Перемещение существа или предмета |
| `steel-wind-strike` | Удар стального ветра | [Slashing_Flourish_Melee_Icon.webp](https://bg3.wiki/wiki/File:Slashing_Flourish_Melee_Icon.webp) | Аналог | Быстрые удары по нескольким противникам |
| `hold-monster` | Удержание чудовища | [Hold_Monster_Icon.webp](https://bg3.wiki/wiki/File:Hold_Monster_Icon.webp) | Кандидат | Паралич существа |
| `skill-empowerment` | Усиление навыка | [Fox's_Cunning_Icon.webp](https://bg3.wiki/wiki/File:Fox%27s_Cunning_Icon.webp) | Аналог | Удвоение мастерства в одном навыке |
| `mislead` | Фальшивый двойник | [Invoke_Duplicity_Icon.webp](https://bg3.wiki/wiki/File:Invoke_Duplicity_Icon.webp) | Аналог | Подвижный двойник вместо заклинателя |

### VI уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `magic-jar` | Волшебный сосуд | [Magic_Jar_Icon.webp](https://bg3.wiki/wiki/File:Magic_Jar_Icon.webp) | Кандидат | Сосуд для души |
| `move-earth` | Движение почвы | [Burrow_Badger_Icon.webp](https://bg3.wiki/wiki/File:Burrow_Badger_Icon.webp) | Аналог | Перемещение масс грунта |
| `instant-summons` | Дромиджево появление | [Dismiss_Pact_Weapon_Icon.webp](https://bg3.wiki/wiki/File:Dismiss_Pact_Weapon_Icon.webp) | Аналог | Призыв связанного предмета |
| `programmed-illusion` | Заданная иллюзия | [Wild_Magic_Intangible_Spirit_Activate_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Intangible_Spirit_Activate_Icon.webp) | Аналог | Иллюзия с заранее заданным условием появления |
| `forbiddance` | Запрет | [Magic_Circle_Fiend_Icon.webp](https://bg3.wiki/wiki/File:Magic_Circle_Fiend_Icon.webp) | Аналог | Запрет входа извне защищаемой области |
| `true-seeing` | Истинное зрение | [True_Seeing_Icon.webp](https://bg3.wiki/wiki/File:True_Seeing_Icon.webp) | Кандидат | Истинное зрение касанием |
| `soul-cage` | Клетка душ | [Seize_Soul_Icon.webp](https://bg3.wiki/wiki/File:Seize_Soul_Icon.webp) | Аналог | Захват души погибшего |
| `bones-of-the-earth` | Кости земли | [Soil-Clogged_Slam_Icon.webp](https://bg3.wiki/wiki/File:Soil-Clogged_Slam_Icon.webp) | Аналог | Подъём каменных столбов из земли |
| `circle-of-death` | Круг смерти | [Circle_of_Death_Icon.webp](https://bg3.wiki/wiki/File:Circle_of_Death_Icon.webp) | Кандидат | Сфера некротической энергии |
| `wall-of-ice` | Ледяная стена | [Wall_of_Ice_Icon.webp](https://bg3.wiki/wiki/File:Wall_of_Ice_Icon.webp) | Кандидат | Ледяная преграда |
| `arcane-gate` | Магические врата | [Arcane_Gate_Icon.webp](https://bg3.wiki/wiki/File:Arcane_Gate_Icon.webp) | Кандидат | Два связанных портала |
| `mental-prison` | Ментальная тюрьма | [Psionic_Dominance_Icon.webp](https://bg3.wiki/wiki/File:Psionic_Dominance_Icon.webp) | Аналог | Мысленная граница, запирающая цель |
| `mass-suggestion` | Множественное внушение | [Mantle_of_Majesty_Approach_Icon.webp](https://bg3.wiki/wiki/File:Mantle_of_Majesty_Approach_Icon.webp) | Аналог | Одна внушённая команда нескольким целям |
| `irresistible-dance` | Неудержимая пляска Отто | [Otto's_Irresistible_Dance_Icon.webp](https://bg3.wiki/wiki/File:Otto%27s_Irresistible_Dance_Icon.webp) | Кандидат | Вынужденный танец одной цели |
| `investiture-of-wind` | Облачение ветра | [Wild_Shape_Air_Myrmidon_Icon.webp](https://bg3.wiki/wiki/File:Wild_Shape_Air_Myrmidon_Icon.webp) | Аналог | Облачение в силу ветра |
| `investiture-of-stone` | Облачение камня | [Wild_Shape_Earth_Myrmidon_Icon.webp](https://bg3.wiki/wiki/File:Wild_Shape_Earth_Myrmidon_Icon.webp) | Аналог | Облачение в силу камня |
| `investiture-of-ice` | Облачение льда | [Fire_Shield_Chill_Icon.webp](https://bg3.wiki/wiki/File:Fire_Shield_Chill_Icon.webp) | Аналог | Покров холода |
| `investiture-of-flame` | Облачение огня | [Fire_Shield_Warm_Icon.webp](https://bg3.wiki/wiki/File:Fire_Shield_Warm_Icon.webp) | Аналог | Покров пламени |
| `flesh-to-stone` | Окаменение | [Flesh_to_Stone_Icon.webp](https://bg3.wiki/wiki/File:Flesh_to_Stone_Icon.webp) | Кандидат | Постепенное превращение в камень |
| `freezing-sphere` | Отилюков ледяной шар | [Otiluke's_Freezing_Sphere_Icon.webp](https://bg3.wiki/wiki/File:Otiluke%27s_Freezing_Sphere_Icon.webp) | Кандидат | Область холода с возможностью отложить взрыв |
| `primordial-ward` | Первородный страж | [Elemental_Affinity_Resistance_Icon.webp](https://bg3.wiki/wiki/File:Elemental_Affinity_Resistance_Icon.webp) | Аналог | Защита от нескольких стихий |
| `heroes-feast` | Пир героев | [Heroes'_Feast_Icon.webp](https://bg3.wiki/wiki/File:Heroes%27_Feast_Icon.webp) | Кандидат | Пир и длительное усиление |
| `planar-ally` | Планарный союзник | [Planar_Ally_Icon.webp](https://bg3.wiki/wiki/File:Planar_Ally_Icon.webp) | Кандидат | Переговоры с призванным союзником |
| `chain-lightning` | Пляшущая молния | [Chain_Lightning_Icon.webp](https://bg3.wiki/wiki/File:Chain_Lightning_Icon.webp) | Кандидат | Молния с переходом на соседние цели |
| `find-the-path` | Поиск пути | [Urban_Tracker_Icon.webp](https://bg3.wiki/wiki/File:Urban_Tracker_Icon.webp) | Аналог | Поиск пути к месту |
| `heal` | Полное исцеление | [Heal_Icon.webp](https://bg3.wiki/wiki/File:Heal_Icon.webp) | Кандидат | Лечение отдельной цели |
| `harm` | Поражение | [Harm_Icon.webp](https://bg3.wiki/wiki/File:Harm_Icon.webp) | Кандидат | Некротический урон и снижение максимума хитов |
| `tashas-otherworldly-guise` | Потусторонний облик Таши | [Fiendish_Ascension_Icon.webp](https://bg3.wiki/wiki/File:Fiendish_Ascension_Icon.webp) | Аналог | Обретение свойств иного плана |
| `contingency` | Предосторожность | [Glyph_of_Warding_Detonation_Icon.webp](https://bg3.wiki/wiki/File:Glyph_of_Warding_Detonation_Icon.webp) | Аналог | Отложенное срабатывание по условию |
| `summon-fiend` | Призыв духа исчадия | [Find_Familiar_Imp_Icon.webp](https://bg3.wiki/wiki/File:Find_Familiar_Imp_Icon.webp) | Аналог | Призыв духа исчадия |
| `conjure-fey` | Призыв феи | [Entangle_Dryad_Icon.webp](https://bg3.wiki/wiki/File:Entangle_Dryad_Icon.webp) | Аналог | Фея на стороне заклинателя |
| `transport-via-plants` | Путешествие через растения | [Land's_Stride_Difficult_Terrain_Icon.webp](https://bg3.wiki/wiki/File:Land%27s_Stride_Difficult_Terrain_Icon.webp) | Аналог | Путь между крупными растениями |
| `eyebite` | Разящее око | [Eyebite_Panicked_Icon.webp](https://bg3.wiki/wiki/File:Eyebite_Panicked_Icon.webp) | Кандидат | Один из вариантов губительного взгляда |
| `scatter` | Раскидывание | [Wild_Magic_Swap_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Swap_Icon.webp) | Аналог | Размещение разных существ в новых точках |
| `disintegrate` | Распад | [Disintegrate_Icon.webp](https://bg3.wiki/wiki/File:Disintegrate_Icon.webp) | Кандидат | Луч распада |
| `druid-grove` | Роща друида | [Forest_Icon.webp](https://bg3.wiki/wiki/File:Forest_Icon.webp) | Аналог | Охраняемая роща |
| `word-of-recall` | Слово возврата | [Teleport_to_Submersible_Icon.webp](https://bg3.wiki/wiki/File:Teleport_to_Submersible_Icon.webp) | Аналог | Экстренное возвращение в указанное место |
| `sunbeam` | Солнечный луч | [Sunbeam_Icon.webp](https://bg3.wiki/wiki/File:Sunbeam_Icon.webp) | Кандидат | Повторный луч солнечного света |
| `create-homunculus` | Сотворение гомункула | [Wild_Magic_Intangible_Spirit_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Intangible_Spirit_Icon.webp) | Аналог | Маленький помощник создателя |
| `create-undead` | Сотворение нежити | [Create_Undead_Icon.webp](https://bg3.wiki/wiki/File:Create_Undead_Icon.webp) | Кандидат | Создание высшей нежити |
| `blade-barrier` | Стена клинков | [Blade_Barrier_Icon.webp](https://bg3.wiki/wiki/File:Blade_Barrier_Icon.webp) | Кандидат | Преграда из вращающихся лезвий |
| `guards-and-wards` | Стражи | [Glyph_of_Warding_Sleep_Icon.webp](https://bg3.wiki/wiki/File:Glyph_of_Warding_Sleep_Icon.webp) | Аналог | Магические ловушки на охраняемой территории |
| `globe-of-invulnerability` | Сфера неуязвимости | [Globe_of_Invulnerability_Icon.webp](https://bg3.wiki/wiki/File:Globe_of_Invulnerability_Icon.webp) | Кандидат | Купол против заклинаний низших уровней |
| `wall-of-thorns` | Терновая стена | [Wall_of_Thorns_Icon.webp](https://bg3.wiki/wiki/File:Wall_of_Thorns_Icon.webp) | Кандидат | Проходимая с ущербом терновая преграда |
| `tensers-transformation` | Трансформация Тензера | [Martial_Exertion_Icon.webp](https://bg3.wiki/wiki/File:Martial_Exertion_Icon.webp) | Аналог | Превращение заклинателя в бойца |
| `wind-walk` | Хождение по ветру | [Wind_Walk_Icon.webp](https://bg3.wiki/wiki/File:Wind_Walk_Icon.webp) | Кандидат | Групповая форма облака |

### VII уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `divine-word` | Божественное слово | [Voice_of_Command_Icon.webp](https://bg3.wiki/wiki/File:Voice_of_Command_Icon.webp) | Аналог | Слово силы, произнесённое вслух |
| `magnificent-mansion` | Великолепный особняк Морденкайнена | [Divine_Revelry_Icon.webp](https://bg3.wiki/wiki/File:Divine_Revelry_Icon.webp) | Аналог | Гостеприимство и пир в магическом убежище |
| `resurrection` | Воскрешение | [Last_Hope_Icon.webp](https://bg3.wiki/wiki/File:Last_Hope_Icon.webp) | Аналог | Воскрешение давно умершего |
| `delayed-blast-fireball` | Замедленный огненный шар | [Detonate_Icon.webp](https://bg3.wiki/wiki/File:Detonate_Icon.webp) | Аналог | Взрыв накопленного огненного заряда |
| `symbol` | Знак | [Glyph_of_Warding_Thunder_Icon.webp](https://bg3.wiki/wiki/File:Glyph_of_Warding_Thunder_Icon.webp) | Аналог | Защитный символ, активируемый условием |
| `reverse-gravity` | Изменение тяготения | [Repulsor_Illithid_Power_Icon.webp](https://bg3.wiki/wiki/File:Repulsor_Illithid_Power_Icon.webp) | Аналог | Отрыв существ и предметов от земли |
| `sequester` | Изоляция | [One_with_Shadows_Icon.webp](https://bg3.wiki/wiki/File:One_with_Shadows_Icon.webp) | Аналог | Сокрытие объекта или существа |
| `crown-of-stars` | Корона звёзд | [Starry_Form_Chalice_Icon.webp](https://bg3.wiki/wiki/File:Starry_Form_Chalice_Icon.webp) | Аналог | Звёзды света над заклинателем |
| `arcane-sword` | Меч Морденкайнена | [Spiritual_Weapon_Greatsword_Icon.webp](https://bg3.wiki/wiki/File:Spiritual_Weapon_Greatsword_Icon.webp) | Аналог | Парящий меч, атакующий по приказу |
| `fire-storm` | Огненная буря | [Rolan's_Firestorm_Icon.webp](https://bg3.wiki/wiki/File:Rolan%27s_Firestorm_Icon.webp) | Аналог | Обрушение огня на выбранные области |
| `finger-of-death` | Перст смерти | [Dethrone_Icon.webp](https://bg3.wiki/wiki/File:Dethrone_Icon.webp) | Аналог | Направленный смертельный некротический удар |
| `simulacrum` | Подобие | [Shaping_of_the_Ice_Icon.webp](https://bg3.wiki/wiki/File:Shaping_of_the_Ice_Icon.webp) | Аналог | Двойник из снега и льда |
| `conjure-celestial` | Призыв небожителя | [Sights_of_the_Seelie_Summon_Deva_Icon.webp](https://bg3.wiki/wiki/File:Sights_of_the_Seelie_Summon_Deva_Icon.webp) | Аналог | Призыв небожителя |
| `project-image` | Проекция | [Displace_Displacer_Beast_Icon.webp](https://bg3.wiki/wiki/File:Displace_Displacer_Beast_Icon.webp) | Аналог | Удалённая проекция двойника |
| `prismatic-spray` | Радужные брызги | [Rays_of_Fire_Icon.webp](https://bg3.wiki/wiki/File:Rays_of_Fire_Icon.webp) | Аналог | Веер лучей, их цвета и последствия указаны в карточке |
| `regenerate` | Регенерация | [Regeneration_Icon.webp](https://bg3.wiki/wiki/File:Regeneration_Icon.webp) | Аналог | Длительное восстановление тела |
| `power-word-pain` | Слово силы: боль | [Power_Word_Ruin_Icon.webp](https://bg3.wiki/wiki/File:Power_Word_Ruin_Icon.webp) | Аналог | Слово, причиняющее мучительную боль |
| `whirlwind` | Смерч | [Whirlwind_Attack_Icon.webp](https://bg3.wiki/wiki/File:Whirlwind_Attack_Icon.webp) | Аналог | Движение вихря |
| `dream-of-the-blue-veil` | Сон синей вуали | [Eyebite_Asleep_Icon.webp](https://bg3.wiki/wiki/File:Eyebite_Asleep_Icon.webp) | Аналог | Врата другого мира во сне |
| `mirage-arcane` | Таинственный мираж | [Veil_of_the_Weird_Icon.webp](https://bg3.wiki/wiki/File:Veil_of_the_Weird_Icon.webp) | Аналог | Иллюзия, скрывающая целую местность |
| `teleport` | Телепортация | [Wild_Magic_Teleport_sorcerer_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Teleport_sorcerer_Icon.webp) | Аналог | Мгновенное перемещение к месту |
| `forcecage` | Узилище | [Karsite_Grip_Icon.webp](https://bg3.wiki/wiki/File:Karsite_Grip_Icon.webp) | Аналог | Силовое удержание в клетке |
| `plane-shift` | Уход в иной мир | [Elemental_Warp_Icon.webp](https://bg3.wiki/wiki/File:Elemental_Warp_Icon.webp) | Аналог | Перемещение между планами |
| `temple-of-the-gods` | Храм богов | [Divine_Intervention_Arm_Thy_Servant_Icon.webp](https://bg3.wiki/wiki/File:Divine_Intervention_Arm_Thy_Servant_Icon.webp) | Аналог | Призыв божественной святыни |
| `etherealness` | Эфирность | [Leave_Ethereal_Plane_Icon.webp](https://bg3.wiki/wiki/File:Leave_Ethereal_Plane_Icon.webp) | Аналог | Переход через границу эфирного плана |

### VIII уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `antipathy-sympathy` | Антипатия/симпатия | [Supernatural_Attraction_Icon.webp](https://bg3.wiki/wiki/File:Supernatural_Attraction_Icon.webp) | Аналог | Влечение к цели и обратный ему страх |
| `holy-aura` | Аура святости | [Guard_The_Faithful_Icon.webp](https://bg3.wiki/wiki/File:Guard_The_Faithful_Icon.webp) | Аналог | Священная защита группы |
| `control-weather` | Власть над погодой | [Heart_of_the_Storm_Lightning_Icon.webp](https://bg3.wiki/wiki/File:Heart_of_the_Storm_Lightning_Icon.webp) | Аналог | Изменение погоды на большой площади |
| `incendiary-cloud` | Воспламеняющаяся туча | [Erupting_Cinder_Icon.webp](https://bg3.wiki/wiki/File:Erupting_Cinder_Icon.webp) | Аналог | Зона раскалённых частиц |
| `clone` | Двойник | [Disguise_Self_Masc_Human_Icon.webp](https://bg3.wiki/wiki/File:Disguise_Self_Masc_Human_Icon.webp) | Аналог | Второе тело той же личности |
| `demiplane` | Демиплан | [Benign_Transposition_Teleport_Icon.webp](https://bg3.wiki/wiki/File:Benign_Transposition_Teleport_Icon.webp) | Аналог | Дверь в личный демиплан |
| `earthquake` | Землетрясение | [Seismic_Strike_Icon.webp](https://bg3.wiki/wiki/File:Seismic_Strike_Icon.webp) | Аналог | Сотрясение почвы и разрушение опоры |
| `illusory-dragon` | Иллюзорный дракон | [Starry_Form_Dragon_Icon.webp](https://bg3.wiki/wiki/File:Starry_Form_Dragon_Icon.webp) | Аналог | Образ дракона |
| `maze` | Лабиринт | [Psychic_Oppression_Icon.webp](https://bg3.wiki/wiki/File:Psychic_Oppression_Icon.webp) | Аналог | Изоляция разума, попытка выбраться из лабиринта |
| `mighty-fortress` | Могучая крепость | [Rampart_Aura_Icon.webp](https://bg3.wiki/wiki/File:Rampart_Aura_Icon.webp) | Аналог | Создание укрепления |
| `glibness` | Находчивость | [Beguiling_Influence_Icon.webp](https://bg3.wiki/wiki/File:Beguiling_Influence_Icon.webp) | Аналог | Убедительность речи |
| `maddening-darkness` | Одуряющая тьма | [Wild_Magic_Dark_Tendrils_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Dark_Tendrils_Icon.webp) | Аналог | Тьма с психическим уроном |
| `dominate-monster` | Подчинение чудовища | [Mind_Mastery_Icon.webp](https://bg3.wiki/wiki/File:Mind_Mastery_Icon.webp) | Аналог | Подчинение чужого разума |
| `animal-shapes` | Превращение в животных | [Wild_Shape_Improvement_Icon.webp](https://bg3.wiki/wiki/File:Wild_Shape_Improvement_Icon.webp) | Аналог | Превращение группы в зверей |
| `antimagic-field` | Преграда магии | [Orb_of_Negation_Icon_(Unused).webp](https://bg3.wiki/wiki/File:Orb_of_Negation_Icon_%28Unused%29.webp) | Аналог | Поле подавления магии. В архиве BG3 знак помечен Unused |
| `feeblemind` | Слабоумие | [Devour_Intellect_Icon.webp](https://bg3.wiki/wiki/File:Devour_Intellect_Icon.webp) | Аналог | Разрушение интеллекта цели |
| `power-word-stun` | Слово Силы: оглушение | [Command_Halt_Icon.webp](https://bg3.wiki/wiki/File:Command_Halt_Icon.webp) | Аналог | Остановка цели словом |
| `mind-blank` | Сокрытие разума | [Steel_Will_Icon.webp](https://bg3.wiki/wiki/File:Steel_Will_Icon.webp) | Аналог | Непроницаемость разума |
| `sunburst` | Солнечный ожог | [Daylight_Sphere_Icon.webp](https://bg3.wiki/wiki/File:Daylight_Sphere_Icon.webp) | Аналог | Вспышка солнечного света в сфере |
| `telepathy` | Телепатия | [Read_Thoughts_Icon.webp](https://bg3.wiki/wiki/File:Read_Thoughts_Icon.webp) | Аналог | Двусторонняя мысленная связь |
| `abi-dalzims-horrid-wilting` | Ужасное увядание Аби-Далзима | [Destroy_Water_Icon.webp](https://bg3.wiki/wiki/File:Destroy_Water_Icon.webp) | Аналог | Иссушение живых существ в области |
| `tsunami` | Цунами | [Slam_Water_Elemental_Icon.webp](https://bg3.wiki/wiki/File:Slam_Water_Elemental_Icon.webp) | Аналог | Напор огромной волны |

### IX уровень

| ID каталога | Заклинание | Источник BG3 | Статус | Ориентир |
|---|---|---|---|---|
| `gate` | Врата | [Benign_Transposition_Swap_Icon.webp](https://bg3.wiki/wiki/File:Benign_Transposition_Swap_Icon.webp) | Аналог | Проход между двумя планами |
| `storm-of-vengeance` | Гроза гнева | [Destructive_Wrath_Icon.webp](https://bg3.wiki/wiki/File:Destructive_Wrath_Icon.webp) | Аналог | Разрушительная сила бури |
| `imprisonment` | Заточение | [Cocoon_Icon.webp](https://bg3.wiki/wiki/File:Cocoon_Icon.webp) | Аналог | Магическое заточение существа |
| `wish` | Исполнение желаний | [Freecast_Icon.webp](https://bg3.wiki/wiki/File:Freecast_Icon.webp) | Аналог | Воспроизведение выбранных чар |
| `true-resurrection` | Истинное воскрешение | [Divine_Intervention_Opulent_Revival_Icon.webp](https://bg3.wiki/wiki/File:Divine_Intervention_Opulent_Revival_Icon.webp) | Аналог | Возвращение к жизни с восстановлением тела |
| `true-polymorph` | Истинное превращение | [Ceremorphosis_Icon.webp](https://bg3.wiki/wiki/File:Ceremorphosis_Icon.webp) | Аналог | Полное преобразование существа |
| `blade-of-disaster` | Клинок разрушения | [Hellflame_Cleave_Icon.webp](https://bg3.wiki/wiki/File:Hellflame_Cleave_Icon.webp) | Аналог | Разрушительный удар магическим клинком |
| `meteor-swarm` | Метеоритный дождь | [Netherese_Orb_Blast_Icon.webp](https://bg3.wiki/wiki/File:Netherese_Orb_Blast_Icon.webp) | Аналог | Разрушительный взрыв небесных тел |
| `mass-heal` | Множественное полное исцеление | [Preserve_Life_Icon.webp](https://bg3.wiki/wiki/File:Preserve_Life_Icon.webp) | Аналог | Распределение исцеления между союзниками |
| `mass-polymorph` | Множественное превращение | [Sights_of_the_Seelie_Bestial_Communion_Wildshape_Icon.webp](https://bg3.wiki/wiki/File:Sights_of_the_Seelie_Bestial_Communion_Wildshape_Icon.webp) | Аналог | Смена облика целой группы |
| `invulnerability` | Неуязвимость | [Aegis_of_the_Absolute_Icon.webp](https://bg3.wiki/wiki/File:Aegis_of_the_Absolute_Icon.webp) | Аналог | Полная защита от урона |
| `time-stop` | Остановка времени | [Haste_Spores_Icon.webp](https://bg3.wiki/wiki/File:Haste_Spores_Icon.webp) | Аналог | Изменение хода времени |
| `shapechange` | Полное превращение | [Wild_Shape_Icon.webp](https://bg3.wiki/wiki/File:Wild_Shape_Icon.webp) | Аналог | Изменение собственной формы |
| `foresight` | Предвидение | [Favourable_Beginnings_Icon.webp](https://bg3.wiki/wiki/File:Favourable_Beginnings_Icon.webp) | Аналог | Предвидение перед проверкой или атакой |
| `astral-projection` | Проекция в астрал | [Astral_Knowledge_Icon.webp](https://bg3.wiki/wiki/File:Astral_Knowledge_Icon.webp) | Аналог | Связь с астральным планом |
| `psychic-scream` | Психический крик | [Mind_Blast_Icon.webp](https://bg3.wiki/wiki/File:Mind_Blast_Icon.webp) | Аналог | Психический удар по нескольким целям |
| `prismatic-wall` | Радужная стена | [Wild_Magic_Protective_Lights_Icon.webp](https://bg3.wiki/wiki/File:Wild_Magic_Protective_Lights_Icon.webp) | Аналог | Преграда из разноцветных защитных слоёв |
| `power-word-heal` | Слово Силы: исцеление | [Lay_on_Hands_Greater_Healing_Icon.webp](https://bg3.wiki/wiki/File:Lay_on_Hands_Greater_Healing_Icon.webp) | Аналог | Полное исцеление одной цели |
| `power-word-kill` | Слово Силы: смерть | [Power_Word_Kill_Icon.webp](https://bg3.wiki/wiki/File:Power_Word_Kill_Icon.webp) | Кандидат | Смертельное слово с порогом хитов |
| `weird` | Смертный ужас | [Ocular_Nightmare_Icon.webp](https://bg3.wiki/wiki/File:Ocular_Nightmare_Icon.webp) | Аналог | Страшные видения для группы целей |
