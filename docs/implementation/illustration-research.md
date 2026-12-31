# Графика для 60 предметов и 21 облика друида

В версии `fa3a303` оставалась 81 позиция без согласованного рисунка. Для каждого объекта проверили, есть ли точное изображение в BG3. Затем сопоставили силуэт и назначение с другими файлами игры. Когда узнаваемого аналога не хватало, проверили сторонние наборы и условия использования. Для остальных объектов создали новые иллюстрации. В каждой записи отдельно указаны принятый файл и источники, просмотренные при поиске.

Точных совпадений в этой группе не обнаружили. Выбрали 28 аналогов из BG3, одну иллюстрацию из внешнего набора и 52 новые иллюстрации. На 81 игровой ID приходится 77 разных файлов. Четыре размера ковра используют один рисунок. Предмет «Слон» и облик слона также указывают на один файл. Размер, грузоподъёмность и действие зависят от игровых данных.

Это снимок решений при подборе. Рабочие привязки и сведения об авторах хранятся в [mobile-art.json](../../src/data/mobile-art.json), контрольные суммы исходных файлов — в [bg3-lock.json](https://github.com/garizs/dnd-core/blob/master/packages/ui/src/registry/bg3-lock.json). Проверка после упаковки сравнивает именно байты, полученные приложением. Хеш исходника и хеш оптимизированного изображения могут различаться.

Обозначение «Новая иллюстрация» означает оригинал, созданный с помощью OpenAI ImageGen. Ни одна из этих работ не является официальной иконкой игры. В исходных запросах сохранены формулировки для последующей доработки. Повтор запроса может дать другой рисунок. В приложении используются закреплённые в репозитории файлы WebP.

## Сводка

| Назначение | Аналоги BG3 | Сторонние | Новые | Всего |
| --- | ---: | ---: | ---: | ---: |
| Предметы | 22 | 1 | 37 | 60 |
| Облики | 6 | 0 | 15 | 21 |

## Предметы

### Абак · `item:abacus`

**Новая иллюстрация.** Деревянная рама с рядами разноцветных костяшек. Между костяшками видны просветы.

- Исходный кандидат № 22 — `Lanceboard_Faded.png`. На доске видны клетки. Нет спиц и отдельных костяшек для счёта.
- Точное совпадение. В указателях снаряжения и иконок BG3 не обнаружены abacus или counting frame.
- Сопоставление с BG3. У Lanceboard шахматные клетки, у ChalkboardShopFaded видны мелкие надписи. У обоих отсутствуют костяшки на спицах.
- Дополнительные источники. Счёты Delapouite доступны по CC BY 3.0. Плоская пиктограмма не передаёт объём и текстуру дерева. У Plus Utilities — Icons на Nexus запрещено повторное использование файлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/3/3b/Lanceboard_Faded.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/6/6e/ChalkboardShopFaded.png>), [game-icons.net · 3](<https://game-icons.net/1x1/delapouite/abacus.html>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-abacus.webp](<../../src/assets/mobile-art/sheet-item-abacus.webp>). SHA-256 `f2646b009126cea9acd2bf606b9a9994674e5b048269cadd79930c2350d1db8f`.
- PNG перед подготовкой для телефона · SHA-256 `5aef8c967febbb1bba58c7b189ccec73ed9b39fe2e52ceefe20756be44022951`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A medieval merchant's wooden abacus, viewed from the front and slightly above, its broad rectangular walnut frame tilted clockwise about 20 degrees, subtly reinforced worn brass corners. Five parallel horizontal brass wires with clearly separated clusters of round ivory, honey amber and a few dark red beads pushed to opposite sides, and an open gap in the middle of each wire. Visible gaps through to transparent background. This should read unmistakably as a counting frame even when tiny. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Аппарат Квалиша · `item:apparatus-of-the-crab`

**Аналог BG3.** Закрытая металлическая бочка изображает аппарат в исходном виде, до выдвижения лап и клешней.

- Исходный кандидат № 23 — `Find_Familiar_Crab_Icon.webp`. Клешни без механического корпуса.
- Точное совпадение. В реестре нет крабоподобного аппарата с выдвижными клешнями.
- Сопоставление с BG3. У металлической капсулы замкнутая крышка, скобы и тёмная обечайка. Золотой контур краба выглядит живым, а значок телепортации на подлодку показывает человека.
- Дополнительные источники. Проверены моды с превращением в стального стража и Features from DnD 5E Spelljammer. В них не найден отдельный закрытый аппарат в форме бочки.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:GTY_Barrel_A_Faded.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Find_Familiar_Crab_Icon.webp>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Teleport_to_Submersible_Icon.webp>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/13195>).
- Выбранный файл — [GTY_Barrel_A_Faded.webp](<https://bg3.wiki/wiki/File:GTY_Barrel_A_Faded.webp>). SHA-256 `fe6342478fe6c2d615171e7aa511574f3dda2c966d4eaee04cfb010c38be94bc`.

### Веер ветра · `item:wind-fan`

**Аналог BG3.** Веер позволяет вызвать «Порыв ветра». Завитки воздуха совпадают со знаком одноимённого заклинания.

- Исходный кандидат № 81 — `Gust_of_Wind_Icon.webp`. Порыв ветра без веера.
- Точное совпадение. Раскладного веера с отдельной инвентарной иконкой в BG3 нет.
- Сопоставление с BG3. Бирюзовые линии воздуха расходятся и закручиваются на концах. Графика кузнечного меха уже обозначает трутницу.
- Дополнительные источники. В проверенных наборах инвентарных иконок и модах с веерами отдельного подходящего предмета найти не удалось. В BG3 доступен собственный знак нужного заклинания.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Gust_of_Wind_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Bellows_Faded.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/Gust_Of_Wind>), [bg3.wiki · 4](<https://bg3.wiki/wiki/Scroll_of_Gust_of_Wind>).
- Выбранный файл — [Gust_of_Wind_Icon.webp](<https://bg3.wiki/wiki/File:Gust_of_Wind_Icon.webp>). SHA-256 `7b45672678658669b92072b9164cdcc926e56e95145988ba46efc35ca46aedd4`.

### Верблюд · `item:camel`

**Новая иллюстрация.** Верховое животное с горбом и длинной изогнутой шеей. В списке превращений у верблюда свой знак.

- Исходный кандидат № 25 — `Aspect_of_the_Beast_Stallion_Icon.webp`. Виден вздыбленный конь. Нет длинной шеи и горба верблюда.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Верблюд» не найдена.
- Сопоставление с BG3. Aspect_of_the_Beast_Stallion_Icon.webp. Виден вздыбленный конь. Нет длинной шеи и горба верблюда. У вола рога, у знака состояния жеребца короткие уши и грива.
- Дополнительные источники. Среди описанных ездовых животных модов Mounts of Faerun и Find Steed подходящий портрет не подтверждён. В наборе domecore верблюд №040 выполнен в пиксельном стиле 32×32.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Stallion_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Aspect_of_the_Stallion_Condition_Icon.webp>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Caravan_Ox.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/27580>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/27081?tab=description>), [domecore.itch.io · 7](<https://domecore.itch.io/pixel-animals-pets-wildlife-icons-pack>).
- Выбранный файл — [sheet-item-camel.webp](<../../src/assets/mobile-art/sheet-item-camel.webp>). SHA-256 `6a0f601718d2eb7be43f1c65eac9f7f5cb7efa822559cf879d6cc43ec0d2b693`.
- PNG перед подготовкой для телефона · SHA-256 `4d0cb0895cd670da59a399c49778e7d11236fb93ee8ec421e842c5f908d178ab`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single tawny ochre dromedary camel, full body, standing with a long elegantly curved neck and a single prominent high round hump. Facing left in near side view, its head turned slightly towards the viewer. Warm sandy shaggy coat, darker knees, simple russet leather halter and four distinct long legs with broad two-toed feet. No rider, no saddle or cargo. Keep the profile of its back unobstructed. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Военный корабль · `item:warship`

**Новая иллюстрация.** Военное судно с высокими бортами и укреплёнными надстройками.

- Исходный кандидат № 78 — `Background_Sailor_Icon.png`. Штурвал без высоких бортов боевого судна и парусов.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Военный корабль» не найдена.
- Сопоставление с BG3. Background_Sailor_Icon.png. Штурвал без высоких бортов боевого судна и парусов. В сценах Гейла и гавани корпус судна мелкий или скрыт. На значке перемещения к подлодке стрелка и фигура.
- Дополнительные источники. В Uncharted — Pirates of Faerun предлагаются карты. В Icons: Pirates & Age of Sail пять судов и две лодки требуют покупки. Game-icons предлагает одноцветные символы CC BY 3.0.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Background_Sailor_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:GaleA3RomSkyBoat.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Counting_House_Docks.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Morphic_Pool_Dock.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Teleport_to_Submersible_Icon.webp>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 7](<https://www.nexusmods.com/baldursgate3/mods/24533>), [dgbaumgart.itch.io · 8](<https://dgbaumgart.itch.io/icons-pirates-age-of-sail>), [game-icons.net · 9](<https://game-icons.net/1x1/lorc/galleon.html>).
- Выбранный файл — [sheet-item-warship.webp](<../../src/assets/mobile-art/sheet-item-warship.webp>). SHA-256 `27f2bd8e0475d32ef924a1638f2d272bbb6978d62f31f9652a369024dcae251a`.
- PNG перед подготовкой для телефона · SHA-256 `28edc26713f1bee5b7835fbd2c7beb0e74402294821427ddb9a0ddb161fb7f6c`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A complete imposing medieval fantasy WARSHIP, a powerful fortress-like two-masted war carrack. Show the broad tall armored hull running from a bronze beaked bow at lower left to a towering raised square stern castle on the right, viewed slightly from above with the whole near broadside visible. Dark oak boards, blackened iron reinforcement belts with large warm bronze studs, crenellated wooden fighting towers front and rear, four conspicuous square dark firing ports on the side. Two billowing dark oxblood crimson square sails edged in rich old gold on separate masts, a slim forked gold pennant above. Use a few decisive ropes, bold materials and strong value contrast. Keep the heavy high-sided hull dominant, the whole majestic silhouette large. No heraldry, no skull, no oars, no crew, no water, waves, stand or scenery. Every spar, mast and hull end entirely within the square. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Галера · `item:galley`

**Новая иллюстрация.** На длинном узком корпусе галеры заметен ряд параллельных вёсел.

- Исходный кандидат № 53 — `Background_Sailor_Icon.png`. Штурвал без корпуса и ряда вёсел галеры.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Галера» не найдена.
- Сопоставление с BG3. Background_Sailor_Icon.png. Штурвал без корпуса и ряда вёсел галеры. В сценах Гейла и гавани корпус судна мелкий или скрыт. На значке перемещения к подлодке стрелка и фигура.
- Дополнительные источники. В Uncharted — Pirates of Faerun предлагаются карты. В Icons: Pirates & Age of Sail пять судов и две лодки требуют покупки. Game-icons предлагает одноцветные символы CC BY 3.0.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Background_Sailor_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:GaleA3RomSkyBoat.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Counting_House_Docks.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Morphic_Pool_Dock.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Teleport_to_Submersible_Icon.webp>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 7](<https://www.nexusmods.com/baldursgate3/mods/24533>), [dgbaumgart.itch.io · 8](<https://dgbaumgart.itch.io/icons-pirates-age-of-sail>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/galley.html>).
- Выбранный файл — [sheet-item-galley.webp](<../../src/assets/mobile-art/sheet-item-galley.webp>). SHA-256 `f8442179f74049d939cf172dc217c6c10414c1723c6e532fb3c0e411e65a8215`.
- PNG перед подготовкой для телефона · SHA-256 `7dcec3786d8ddb31102555237deebaf824c83b44f31e793254faed983234f633`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A complete medieval Mediterranean oared GALLEY. Its very low, slender dark walnut hull runs diagonally from a long pointed bronze ram at lower left to a raised stern at upper right. Show the whole craft slightly from above with the near side very visible. The unmistakable main feature is a long rhythmic comb of a dozen parallel blond wooden oars angled out from the near side toward the lower right, broad blades spaced clearly against transparent air, and a hint of matching oars beyond the far side. One sharply slanted yard carries a taut triangular burnt vermilion lateen sail with a narrow cream hem. Small low brass rail, weathered ochre planks. Keep the mast and all rigging simple. Bold unified silhouette. No crew, no water, no waves, no sea, no landscape or base. All oar blades, ram and sail fully within the square. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Железные ленты Биларро · `item:iron-bands-of-binding`

**Аналог BG3.** Рыжеватый шар с тёмными полосами передаёт сложенные железные ленты. В исходном рисунке использована кожаная фактура.

- Исходный кандидат № 56 — `Bound_Condition_Icon.webp`. Переплетённые руки без различимых металлических лент.
- Точное совпадение. Сферы Биларро с раскрывающимися лентами в архиве нет.
- Сопоставление с BG3. Ржаво-красная сфера с двумя широкими тёмными полосами. У бомб есть шипы или запал, а Bound показывает связанную кисть.
- Дополнительные источники. В поиске по Iron Bands of Binding найдены описания предмета для настольной игры. Проверенной отдельной инвентарной иконки в модах BG3 нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Ball_Faded.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Bound_Condition_Icon.webp>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Runepowder_Bomb_Unfaded_Icon.png>), [a5e.tools · 4](<https://www.a5e.tools/node/999>).
- Выбранный файл — [Ball_Faded.png](<https://bg3.wiki/wiki/File:Ball_Faded.png>). SHA-256 `848b703ef66916a050b706691d9a4d1e4ed667d67d5e13569b00856e9509b56b`.

### Карета · `item:carriage`

**Новая иллюстрация.** Пассажирская карета с закрытым кузовом и окном. У грузового фургона кузов под тентом.

- Исходный кандидат № 30 — `Gandrel_Cart_ill.png`. В сцене с повозкой не видно закрытой пассажирской кабины с окном.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Карета» не найдена.
- Сопоставление с BG3. Gandrel_Cart_ill.png. В сцене с повозкой не видно закрытой пассажирской кабины с окном.
- Дополнительные источники. В Medieval Cart от Remos видны открытый кузов, груз и оглобли. Закрытой кабины нет ни у этой телеги, ни у Old Wagon.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Gandrel_Cart_ill.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/3125>), [remos.itch.io · 3](<https://remos.itch.io/medieval-cart-isometric-top-down>), [game-icons.net · 4](<https://game-icons.net/1x1/delapouite/old-wagon.html>).
- Выбранный файл — [sheet-item-carriage.webp](<../../src/assets/mobile-art/sheet-item-carriage.webp>). SHA-256 `63dd5b9aa0c366c359ba7792467f8976e89f06a1a74b279dfcee8c3262671e29`.
- PNG перед подготовкой для телефона · SHA-256 `87b5977975fbd7b0d37c9907634d2df787b4e7debf0a1fb87df701f9cbe562a1`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A compact late-medieval enclosed passenger carriage, unhitched and viewed from the front-left. A single richly carved burgundy and walnut cabin with a slightly curved black roof, a prominent window with drawn cream curtains, small latched door, front coachman bench and one brass lantern. Four functional spoked wooden wheels on two axles, the rear pair larger than front, two short shafts for the harness. A strong single cabin silhouette. No horse, no people, no modern elements, all wheels and shafts within frame. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Килевая лодка · `item:keelboat`

**Новая иллюстрация.** Небольшая речная лодка с выраженным килем и невысокой мачтой.

- Исходный кандидат № 57 — `Background_Sailor_Icon.png`. Штурвал без низкого корпуса и киля.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Килевая лодка» не найдена.
- Сопоставление с BG3. Background_Sailor_Icon.png. Штурвал без низкого корпуса и киля. В сценах Гейла и гавани корпус судна мелкий или скрыт. На значке перемещения к подлодке стрелка и фигура.
- Дополнительные источники. В Uncharted — Pirates of Faerun предлагаются карты. В Icons: Pirates & Age of Sail пять судов и две лодки требуют покупки. Game-icons предлагает одноцветные символы CC BY 3.0.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Background_Sailor_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:GaleA3RomSkyBoat.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Counting_House_Docks.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Morphic_Pool_Dock.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Teleport_to_Submersible_Icon.webp>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 7](<https://www.nexusmods.com/baldursgate3/mods/24533>), [dgbaumgart.itch.io · 8](<https://dgbaumgart.itch.io/icons-pirates-age-of-sail>), [game-icons.net · 9](<https://game-icons.net/tags/boat.html>).
- Выбранный файл — [sheet-item-keelboat.webp](<../../src/assets/mobile-art/sheet-item-keelboat.webp>). SHA-256 `c11f41aa2635a38999cfe81b72785d424d7b058762cbad289bb647a98ab7750a`.
- PNG перед подготовкой для телефона · SHA-256 `5c76e8f2d3f88e74e51527029ea1cb6482fa42dbab38ba56817ebdb38438fabe`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A complete small medieval river trading KEELBOAT, distinctive low, shallow-sided and long with a flat open cargo deck. Show the entire weathered honey-oak craft from slightly above, bow low at the lower left, stern at upper right, clear near broadside. Under its length a single conspicuous thick dark projecting wooden keel with a bright bronze lower edge. One squat mast near the bow has a single modest, pale ochre four-corner lug sail on a tilted yard, much shorter than the hull. A little low arched wooden cuddy with a faded green tarred roof on the stern deck and a single long steering sweep at the rear. Make the thick keel, low hull, one sail and small roof the bold features. Very simple rigging. No bank of oars, no shields or decoration, no crew, no water, waves, shore, scenery or base. All tips and edges inside the square. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Ковёр-самолёт (3 фута × 5 футов) · `item:carpet-of-flying-3x5`

**Аналог BG3.** Свёрнутый пергамент с широкой зелёной каймой напоминает край развёрнутого ковра. Размер указан в названии.

- Исходный кандидат № 26 — `Clutter_Bedroll_Faded.webp`. Тугой спальный свёрток с ремнями. Нельзя различить раскрытый ковёр и бахрому.
- Точное совпадение. В доступных значках BG3 нет раскрытого ковра-самолёта. Размеры заданы в вариантах предмета.
- Сопоставление с BG3. Зелёный валик с золотым орнаментом, край разложенного прямоугольного полотна и светлая кайма. На значке 36 пикселей остаётся видна форма свёртка. Спальный мешок с ремнями для этого не подходит.
- Дополнительные источники. В JWL Discordant Instruments есть Cowardly Magic Carpet. Автор отмечает сторонние материалы и запрещает перенос в другие игры. Отдельного разрешения на конкретную картинку нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Book_Parchment_N_Item_Icon.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/9119>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Clutter_Bedroll_Faded.webp>).
- Выбранный файл — [Book_Parchment_N_Item_Icon.png](<https://bg3.wiki/wiki/File:Book_Parchment_N_Item_Icon.png>). SHA-256 `212a806ce72e175e60dcf0fe5dc8b90ea526e2fb9664ec21569af2f29c8a70b5`.

### Ковёр-самолёт (4 фута × 6 футов) · `item:carpet-of-flying-4x6`

**Аналог BG3.** Свёрнутый пергамент с широкой зелёной каймой напоминает край развёрнутого ковра. Размер указан в названии.

- Исходный кандидат № 27 — `Clutter_Bedroll_Faded.webp`. Тугой спальный свёрток с ремнями. Нельзя различить раскрытый ковёр и бахрому.
- Точное совпадение. В доступных значках BG3 нет раскрытого ковра-самолёта. Размеры заданы в вариантах предмета.
- Сопоставление с BG3. Зелёный валик с золотым орнаментом, край разложенного прямоугольного полотна и светлая кайма. На значке 36 пикселей остаётся видна форма свёртка. Спальный мешок с ремнями для этого не подходит.
- Дополнительные источники. В JWL Discordant Instruments есть Cowardly Magic Carpet. Автор отмечает сторонние материалы и запрещает перенос в другие игры. Отдельного разрешения на конкретную картинку нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Book_Parchment_N_Item_Icon.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/9119>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Clutter_Bedroll_Faded.webp>).
- Выбранный файл — [Book_Parchment_N_Item_Icon.png](<https://bg3.wiki/wiki/File:Book_Parchment_N_Item_Icon.png>). SHA-256 `212a806ce72e175e60dcf0fe5dc8b90ea526e2fb9664ec21569af2f29c8a70b5`.

### Ковёр-самолёт (5 футов × 7 футов) · `item:carpet-of-flying-5x7`

**Аналог BG3.** Свёрнутый пергамент с широкой зелёной каймой напоминает край развёрнутого ковра. Размер указан в названии.

- Исходный кандидат № 28 — `Clutter_Bedroll_Faded.webp`. Тугой спальный свёрток с ремнями. Нельзя различить раскрытый ковёр и бахрому.
- Точное совпадение. В доступных значках BG3 нет раскрытого ковра-самолёта. Размеры заданы в вариантах предмета.
- Сопоставление с BG3. Зелёный валик с золотым орнаментом, край разложенного прямоугольного полотна и светлая кайма. На значке 36 пикселей остаётся видна форма свёртка. Спальный мешок с ремнями для этого не подходит.
- Дополнительные источники. В JWL Discordant Instruments есть Cowardly Magic Carpet. Автор отмечает сторонние материалы и запрещает перенос в другие игры. Отдельного разрешения на конкретную картинку нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Book_Parchment_N_Item_Icon.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/9119>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Clutter_Bedroll_Faded.webp>).
- Выбранный файл — [Book_Parchment_N_Item_Icon.png](<https://bg3.wiki/wiki/File:Book_Parchment_N_Item_Icon.png>). SHA-256 `212a806ce72e175e60dcf0fe5dc8b90ea526e2fb9664ec21569af2f29c8a70b5`.

### Ковёр-самолёт (6 футов × 9 футов) · `item:carpet-of-flying-6x9`

**Аналог BG3.** Свёрнутый пергамент с широкой зелёной каймой напоминает край развёрнутого ковра. Размер указан в названии.

- Исходный кандидат № 29 — `Clutter_Bedroll_Faded.webp`. Тугой спальный свёрток с ремнями. Нельзя различить раскрытый ковёр и бахрому.
- Точное совпадение. В доступных значках BG3 нет раскрытого ковра-самолёта. Размеры заданы в вариантах предмета.
- Сопоставление с BG3. Зелёный валик с золотым орнаментом, край разложенного прямоугольного полотна и светлая кайма. На значке 36 пикселей остаётся видна форма свёртка. Спальный мешок с ремнями для этого не подходит.
- Дополнительные источники. В JWL Discordant Instruments есть Cowardly Magic Carpet. Автор отмечает сторонние материалы и запрещает перенос в другие игры. Отдельного разрешения на конкретную картинку нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Book_Parchment_N_Item_Icon.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/9119>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Clutter_Bedroll_Faded.webp>).
- Выбранный файл — [Book_Parchment_N_Item_Icon.png](<https://bg3.wiki/wiki/File:Book_Parchment_N_Item_Icon.png>). SHA-256 `212a806ce72e175e60dcf0fe5dc8b90ea526e2fb9664ec21569af2f29c8a70b5`.

### Колесница · `item:chariot`

**Новая иллюстрация.** Боевой экипаж на двух колёсах с высоким передним щитом и открытой площадкой сзади.

- Исходный кандидат № 36 — `Gandrel_Cart_ill.png`. Нет читаемого переднего щита и открытой площадки колесницы.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Колесница» не найдена.
- Сопоставление с BG3. Gandrel_Cart_ill.png. Нет читаемого переднего щита и открытой площадки колесницы.
- Дополнительные источники. В Medieval Cart от Remos видны открытый кузов, груз и оглобли. У Chariot от Cathelineau подходящая форма, но это плоская монохромная графика.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Gandrel_Cart_ill.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/3125>), [remos.itch.io · 3](<https://remos.itch.io/medieval-cart-isometric-top-down>), [game-icons.net · 4](<https://game-icons.net/1x1/cathelineau/chariot.html>).
- Выбранный файл — [sheet-item-chariot.webp](<../../src/assets/mobile-art/sheet-item-chariot.webp>). SHA-256 `f1fdd42b585bccc86d24b22d150ee308d6de34c68f492c79d41d2e01379796b2`.
- PNG перед подготовкой для телефона · SHA-256 `42eb9b8175f096490fa8cb40723b59837686f497026275600f5b1a6fdb108eb0`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A compact ancient two-wheeled war chariot seen in a slightly elevated dynamic three-quarter view, without horses or driver. Two large bronze-rimmed wooden spoked wheels on a SINGLE axle, a lightweight standing platform open at the back, a broad curved waist-high bronze and muted crimson wooden shield protecting its front and wrapping partway down its sides. A single central hitch pole projects diagonally toward lower left, complete and in frame. The empty standing area is visible behind the front shield. No seat, cargo, canopy, extra axle or modern parts. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Колода иллюзий · `item:deck-of-illusions`

**Аналог BG3.** Дракон на пергаментной карте напоминает об иллюзии существа. У второй колоды на карте солнце.

- Исходный кандидат № 37 — `Book_Note_U_Item_Icon.png`. Одиночная карта с орнаментом, нет призрачной фигуры. Совпала бы с обычными игральными картами.
- Точное совпадение. Иконки колоды иллюзий среди инвентаря BG3 не найдено.
- Сопоставление с BG3. На светлом прямоугольнике нарисована голова с длинной изогнутой шеей. Уменьшение сохраняет тёмный контур дракона. Обычный набор игральных карт уже обозначен Book_Note_U с мастями.
- Дополнительные источники. В JWL Deck of Many Things автор прямо указывает на использование сканов Wizards of the Coast. Отдельного разрешения на исходные рисунки карт нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Book_Note_J_Item_Icon.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/7820>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Book_Note_U_Item_Icon.png>).
- Выбранный файл — [Book_Note_J_Item_Icon.png](<https://bg3.wiki/wiki/File:Book_Note_J_Item_Icon.png>). SHA-256 `503db7c472341231bda6c9974a54432abf8b938d47805bc37ab390f89441dd55`.

### Колода многих вещей · `item:deck-of-many-things`

**Аналог BG3.** Карта с лучистым солнцем отсылает к одной из карт колоды. Она отличается от дракона на Колоде иллюзий.

- Исходный кандидат № 38 — `Book_Pile_B_Item_Icon.png`. Стопка книг с корешками. На картах должны читаться разные рисунки.
- Точное совпадение. В архиве BG3 нет отдельной колоды многих вещей.
- Сопоставление с BG3. На листке отчётливо читаются круг и расходящиеся лучи. Метка отличается от длинного дракона колоды иллюзий и от мастей простых карт.
- Дополнительные источники. У мода JWL Deck of Many Things изображения взяты из печатных материалов Wizards of the Coast. На странице мода автор отдельно оговаривает это происхождение.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Book_Note_I_Item_Icon.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/7820>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Book_Pile_B_Item_Icon.png>).
- Выбранный файл — [Book_Note_I_Item_Icon.png](<https://bg3.wiki/wiki/File:Book_Note_I_Item_Icon.png>). SHA-256 `cd3b49695625cf66057faaccfb9dc402ed72d8f1b2e4c42aeb16c341620c1819`.

### Колодец многих миров · `item:well-of-many-worlds`

**Аналог BG3.** Светлая арка в угловатой рамке обозначает межпланарный переход и отличается от красной круглой дыры.

- Исходный кандидат № 79 — `Dimension_Door_Icon.webp`. Дверной проём без признаков колодца на полотне.
- Точное совпадение. У Колодца многих миров отдельной инвентарной иконки нет.
- Сопоставление с BG3. Светлый арочный проход в рамке с четырьмя углами. В центре один проход, вокруг него расходящиеся лучи. Отсутствует спираль дыры.
- Дополнительные источники. В проверенных наборах модификаций не найден отдельный значок этого предмета. D&D Beyond описывает переносное межпланарное окно.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Arcane_Gate_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Dimension_Door_Icon.webp>), [dndbeyond.com · 3](<https://www.dndbeyond.com/magic-items/9229200-well-of-many-worlds>).
- Выбранный файл — [Arcane_Gate_Icon.webp](<https://bg3.wiki/wiki/File:Arcane_Gate_Icon.webp>). SHA-256 `b16a91203e84447b50b86f7e85250b365b2d96d70bf2822112831779b1bed090`.

### Колчан · `item:quiver`

**Новая иллюстрация.** Кожаный колчан с оперёнными стрелами. У магического колчана свой рисунок.

- Исходный кандидат № 63 — `Ammunition_Icon.png`. Две стрелы без колчана.
- Точное совпадение. В проверенных предметных иконках BG3 не обнаружен отдельный колчан со стрелами.
- Сопоставление с BG3. У Ammunition видны только стрелы. У Trap_Disarm_Toolkit_Item из кожаной сумки выступают щипцы и крюк без оперения.
- Дополнительные источники. Vanilla QOL — Quiver на mod.io не позволил подтвердить отдельное изображение и условия его использования. В Bags Bags Bags есть разрешение с атрибуцией для бесплатного использования, но подходящий отдельный рисунок не проверен.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/9/99/Ammunition_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/f/ff/Trap_Disarm_Toolkit_Item_Icon.png>), [mod.io · 3](<https://mod.io/g/baldursgate3/m/vanillaquiver>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/880?BH=3>).
- Выбранный файл — [sheet-item-quiver.webp](<../../src/assets/mobile-art/sheet-item-quiver.webp>). SHA-256 `ad897c2959ac6bf88bfc5b65a12fc69fcda34c97b811b8764e0d6a42a0c0c70f`.
- PNG перед подготовкой для телефона · SHA-256 `c428eac8304f6b6f03080f096d02a55700f8434abfff6d9d404089a235dfd225`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single long chestnut-brown leather archery quiver with a dark bronze reinforced oval mouth, a sewn leather seam and a short leather side strap, filled with five parallel ash-shaft arrows whose white and russet-red feather fletchings splay out clearly at the top. The capped base points lower-left, the feathers upper-right. The cylindrical leather case is two thirds the total length. The arrows sit points-down, no arrowheads visible. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Колчан Элонны · `item:efficient-quiver`

**Новая иллюстрация.** Украшенный магический колчан с несколькими отделениями. Для обычного колчана используется другой рисунок.

- Исходный кандидат № 41 — `Ammunition_Icon.png`. Две стрелы без секций колчана.
- Точное совпадение. Колчан с тремя отделениями в оригинале не найден.
- Сопоставление с BG3. Ammunition показывает стрелы без футляра. У Arcane Ammunition виден только красный наконечник. Эти обозначения можно принять за расходуемый боеприпас.
- Дополнительные источники. Elven Weaponry и FTSortingBags требуют отдельного разрешения на использование ресурсов. У Auridh доступен DDS колчана. Его зелёное золочёное оформление, лук и копьё повторяют иллюстрацию D&D Beyond с акварельной плашкой. Отдельных условий на исходный рисунок не найдено.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Ammunition_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Arcane_Ammunition_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/4246>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/22369>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/1091>), [github.com · 6](<https://github.com/Auridh/AutosortContainers>), [dndbeyond.com · 7](<https://www.dndbeyond.com/magic-items/4628-efficient-quiver>).
- Выбранный файл — [sheet-item-efficient-quiver.webp](<../../src/assets/mobile-art/sheet-item-efficient-quiver.webp>). SHA-256 `00ce2bd3b240e9352212dff5e1f5e4bafff17eddce7c1198ecd6753023afa8e8`.
- PNG перед подготовкой для телефона · SHA-256 `fa35cff088e1a089165a069ad2e02080189b7f7c3857c2f849af9846dd16a938`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A magical three-compartment quiver made of deep indigo leather with antique gold fittings. A compact, unified casing with three adjoining cylindrical sleeves of staggered heights and three conspicuous oval brass rims like steps. From the shortest sleeve protrude three silver and teal feathered arrow tails, from the middle sleeve a slender throwing javelin with a bright steel point, and from the tall sleeve a single polished wooden staff with a little faceted blue stone end cap. Two antique brass bands hold the sleeves together. A tiny embossed eight-pointed star ornaments the front. Angled from its capped base at lower right to the fletchings at upper left. All ammunition stays inside the holder. No bow, no floating pieces. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Контейнер для арбалетных болтов · `item:case-crossbow-bolt`

**Аналог BG3.** Закрытый деревянный ящик с двумя металлическими стяжками передаёт материал и форму контейнера. Вид боеприпасов указан в названии.

- Исходный кандидат № 32 — `MISC_Arcane_Harpoon_Arrow_Faded.png`. Виден снаряд с остриём. Закрытого футляра нет.
- Точное совпадение. Самостоятельного закрытого контейнера для арбалетных болтов в проверенных значках BG3 не найдено.
- Сопоставление с BG3. У Small_Traveling_Chest_A_Unfaded видны низкий деревянный корпус, крышка, застёжки и две металлические стяжки. Small_Traveling_Chest_Icon темнее и теряет детализацию. У Gales_Pouch корпус кожаный. У MISC_Arcane_Harpoon_Arrow виден только снаряд.
- Дополнительные источники. Bags Bags Bags добавляет 21 контейнер и допускает использование с указанием автора и ограничениями на продажу. Доступный образец закрытого футляра болтов в этом наборе не подтверждён.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/2/25/Small_Traveling_Chest_A_Unfaded.webp>), [bg3.wiki · 2](<https://bg3.wiki/w/images/1/16/Small_Traveling_Chest_Icon.webp>), [bg3.wiki · 3](<https://bg3.wiki/w/images/9/96/Gales_Pouch_Icon.png>), [bg3.wiki · 4](<https://bg3.wiki/w/images/0/04/MISC_Arcane_Harpoon_Arrow_Faded.png>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/880?BH=3>), [mod.io · 6](<https://mod.io/g/baldursgate3/m/smart-bags>).
- Выбранный файл — [Small_Traveling_Chest_A_Unfaded.webp](<https://bg3.wiki/wiki/File:Small_Traveling_Chest_A_Unfaded.webp>). SHA-256 `352566c9dc12374b6342d17d1af54b67e63309547c943d3eb364f5d74416734f`.

### Контейнер для карт и свитков · `item:case-map-or-scroll`

**Аналог BG3.** Туго свёрнутый пергамент с двумя жёсткими торцами передаёт форму тубуса. В описании предмета тубус кожаный.

- Исходный кандидат № 33 — `Scroll_Dense_Unfaded_Icon.png`. Виден свёрнутый пергамент. Не различить закрытый тубус с крышкой.
- Точное совпадение. В проверенных записях BG3 не обнаружен отдельный тубус карты или свитка.
- Сопоставление с BG3. У Scroll_Dense_Unfaded виден туго свёрнутый цилиндр с окованными торцами и перевязью. Отдельная крышка не различима.
- Дополнительные источники. Для Bags Bags Bags доступны условия использования с указанием автора и ограничениями на продажу. Самостоятельный файл изображения закрытого тубуса на странице не подтверждён.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/7/73/Scroll_Dense_Unfaded_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/8/8d/Scroll.png>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/880?BH=3>), [mod.io · 4](<https://mod.io/g/baldursgate3/m/smart-bags>).
- Выбранный файл — [Scroll_Dense_Unfaded_Icon.png](<https://bg3.wiki/wiki/File:Scroll_Dense_Unfaded_Icon.png>). SHA-256 `d22c76bfdf21b7dc9fcea91c8f2122c80db4aa8ce0d5b76625635aced4af68df`.

### Ладья · `item:longship`

**Новая иллюстрация.** Длинный корпус, высокий изогнутый нос и щиты вдоль борта.

- Исходный кандидат № 59 — `Background_Sailor_Icon.png`. Нет вытянутого корпуса ладьи и поднятого носа.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Ладья» не найдена.
- Сопоставление с BG3. Background_Sailor_Icon.png. Нет вытянутого корпуса ладьи и поднятого носа. В сценах Гейла и гавани корпус судна мелкий или скрыт. На значке перемещения к подлодке стрелка и фигура.
- Дополнительные источники. В Uncharted — Pirates of Faerun предлагаются карты. В Icons: Pirates & Age of Sail пять судов и две лодки требуют покупки. Game-icons предлагает одноцветные символы CC BY 3.0.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Background_Sailor_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:GaleA3RomSkyBoat.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Counting_House_Docks.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Morphic_Pool_Dock.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Teleport_to_Submersible_Icon.webp>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 7](<https://www.nexusmods.com/baldursgate3/mods/24533>), [dgbaumgart.itch.io · 8](<https://dgbaumgart.itch.io/icons-pirates-age-of-sail>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/drakkar.html>).
- Выбранный файл — [sheet-item-longship.webp](<../../src/assets/mobile-art/sheet-item-longship.webp>). SHA-256 `9ac1eac00f30cf12f8f31fcacece1d97b59edef55c86fea25d45fc2e56dad7cb`.
- PNG перед подготовкой для телефона · SHA-256 `5bade6a29eece09f6c07fb6de4ab26bb4acb1422a1b9050d02dbe1559c79e542`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A complete medieval northern Viking LONGSHIP in an iconic Norse drakkar silhouette. Its long narrow clinker-built dark walnut hull runs diagonally from a soaring, carved dragon-neck prow at lower left to a curling tail at upper right, viewed slightly from above with a clear near broadside. The striking high upturned prow ends with a warm gold carved dragon head in profile facing left. One central mast with a bold billowing square sail of wide alternating muted Nordic blue and warm ivory vertical stripes. A row of six clearly separated round shields of aged brass and blue iron along the side. No extended oars. Keep the sail, prow and shields large and clear, sparse simple rigging. No people, water or waves, no stand, shore or scenery. Show the entire ship inside the square. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Лестница (10 футов) · `item:ladder-10-foot`

**Новая иллюстрация.** Две дубовые стойки с железными накладками и поперечными ступенями. Между перекладинами виден фон.

- Исходный кандидат № 58 — `Instrument_PanFlute_Icon.png`. У трубок разная длина и одна перевязь. Нет двух стоек и ряда перекладин.
- Точное совпадение. Предметной иконки переносной лестницы в указателях BG3 нет.
- Сопоставление с BG3. У Instrument_PanFlute трубки разной длины, поперечины сосредоточены сверху. У Item_GEN_Wood_Plank видны разрозненные доски.
- Дополнительные источники. Лестница Delapouite по CC BY 3.0 представляет собой плоский вектор без фактуры дерева и освещения BG3. У Plus Utilities — Icons на Nexus запрещено повторное использование файлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/2/2a/Instrument_PanFlute_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/a/a1/Item_GEN_Wood_Plank_Faded.png>), [game-icons.net · 3](<https://game-icons.net/1x1/delapouite/ladder.html>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-ladder-10-foot.webp](<../../src/assets/mobile-art/sheet-item-ladder-10-foot.webp>). SHA-256 `2529287e78daa641bd8981adfff7001d9719565aaaebe4a233639d847acc816c`.
- PNG перед подготовкой для телефона · SHA-256 `506b8c091e27fef01eabbb4c0c94941a1004eb24d233a3b5ea4124078981236f`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A sturdy medieval ten-foot wooden climbing ladder, its two straight dark oak rails with seven chunky, evenly spaced thick tawny wooden rungs between them. Brass-studded rough dark iron bindings on the ends and subtle hemp lashings. The entire ladder angles diagonally from the lower left toward the upper right. Obvious empty gaps between rungs. No wall, scaffold or props. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Мел (1 кусочек) · `item:chalk-1-piece`

**Новая иллюстрация.** Светлая палочка мела со скошенным краем и крошкой.

- Исходный кандидат № 35 — `Extract_White_Salts_Icon.png`. Рассыпчатая соль вместо цельного куска мела.
- Точное совпадение. Для одного бруска мела в проверенных значках BG3 совпадения нет. Доска с меловыми надписями также проверена.
- Сопоставление с BG3. Extract_White_Salts показывает сыпучую соль, Divine_Bone_Shard_Item имеет неровный конец и сиреневый блеск, у Candle есть пламя.
- Дополнительные источники. В поиске по ремесленным модам BG3 не подтверждён отдельный файл белого мела с указанными условиями использования. У Plus Utilities — Icons на Nexus запрещено повторное использование файлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/5/51/Extract_White_Salts_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/1/13/Divine_Bone_Shard_Item_Icon.png>), [bg3.wiki · 3](<https://bg3.wiki/w/images/4/41/Candle_Icon.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/17280?BH=1>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-chalk-1-piece.webp](<../../src/assets/mobile-art/sheet-item-chalk-1-piece.webp>). SHA-256 `1bbbe9037481484579a65a34750c9aeb09562c79ce2986b415dc2a2003c23ef9`.
- PNG перед подготовкой для телефона · SHA-256 `ccf53ab70073aad2fd2b41ced4a87e0893d9e0490c2ee37f037cd84709a4745b`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single unmistakable thick short stick of ordinary white writing chalk, warm matte ivory with cool pale gray lower facet. It lies diagonally from lower left to upper right, about four times longer than thick. Rough powdery unpolished surface, crisp chipped bevels, smoothly worn slant writing tip at the lower left and blunt snapped circular end facing the viewer at upper right. A few tiny crumbs touching the worn tip. No wrapper, no bands, no metal, no tool, no crystal, no ground. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Мул · `item:mule`

**Новая иллюстрация.** Вьючный мул с поклажей по бокам и удлинёнными ушами. Для облика друида используется отдельный знак.

- Исходный кандидат № 60 — `Aspect_of_the_Beast_Stallion_Icon.webp`. У коня короткие уши. Нет признаков мула или вьючной поклажи.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Мул» не найдена.
- Сопоставление с BG3. Aspect_of_the_Beast_Stallion_Icon.webp. У коня короткие уши. Нет признаков мула или вьючной поклажи. У вола рога, у знака состояния жеребца короткие уши и грива.
- Дополнительные источники. Среди описанных ездовых животных модов Mounts of Faerun и Find Steed подходящий портрет не подтверждён. Силуэт осла от Skoll не передаёт пропорции мула и поклажу.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Stallion_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Aspect_of_the_Stallion_Condition_Icon.webp>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Caravan_Ox.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/27580>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/27081?tab=description>), [game-icons.net · 7](<https://game-icons.net/1x1/skoll/donkey.html>).
- Выбранный файл — [sheet-item-mule.webp](<../../src/assets/mobile-art/sheet-item-mule.webp>). SHA-256 `ea625a9ba5c370fdf63c5737eff51825951dc10f75bc3a782ff7ff9a851639fe`.
- PNG перед подготовкой для телефона · SHA-256 `026d26329a2aba0b44c23e1bc3ee01947299a92e2e44ff05082cfe3558bd6df1`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A tall, sturdy dark bay pack mule facing right in full-body near side profile, long and narrow horse-like head with elongated upright mule ears, tan muzzle, short upright black mane, black tail, powerful legs with four distinct hooves. A natural canvas pack saddle carrying two large square warm ochre saddlebags and a small sage green bedroll, leather harness and buckles. No rider. Leave space around all four hooves and the tips of the ears. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Оковы измерений · `item:dimensional-shackles`

**Аналог BG3.** Красная цепь с манжетой передаёт связывание. Такой же знак используется для состояния «Опутанный».

- Исходный кандидат № 39 — `Shackled_Condition_Icon.webp`. Выглядят как обычные кандалы, не различить два предмета.
- Точное совпадение. Готовой пары пространственных оков в архиве нет.
- Сопоставление с BG3. Красная цепь и манжета на конечности читаются на малом размере. У обычных наручников два кулака и натянутая поперёк цепь. У выбранного знака диагональная цепь к одной скобе.
- Дополнительные источники. JWL Discordant Instruments содержит Dimensional Shackles. Для части рисунков указано авторство сторонних правообладателей, перенос в другие игры запрещён.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Restrained_Condition_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Shackled_Condition_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/9119>).
- Выбранный файл — [Restrained_Condition_Icon.webp](<https://bg3.wiki/wiki/File:Restrained_Condition_Icon.webp>). SHA-256 `2e341ed9111d3df150293bde74f4e8892a6957eef7d29ab9d34600b709233595`.

### Осёл · `item:donkey`

**Новая иллюстрация.** Длинные стоячие уши, светлая морда и короткая грива отличают осла от лошади.

- Исходный кандидат № 40 — `Aspect_of_the_Beast_Stallion_Icon.webp`. Конь без поклажи. Нет длинных ослиных ушей и сбруи.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Осёл» не найдена.
- Сопоставление с BG3. Aspect_of_the_Beast_Stallion_Icon.webp. Конь без поклажи. Нет длинных ослиных ушей и сбруи. У вола рога, у знака состояния жеребца короткие уши и грива.
- Дополнительные источники. Среди описанных ездовых животных модов Mounts of Faerun и Find Steed подходящий портрет не подтверждён. Donkey от Skoll в Game-icons представляет собой плоский одноцветный силуэт.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Stallion_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Aspect_of_the_Stallion_Condition_Icon.webp>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Caravan_Ox.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/27580>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/27081?tab=description>), [game-icons.net · 7](<https://game-icons.net/1x1/skoll/donkey.html>).
- Выбранный файл — [sheet-item-donkey.webp](<../../src/assets/mobile-art/sheet-item-donkey.webp>). SHA-256 `805f2075368ee239df136a370a744484e78272f943233f937d0ed2162519d9b4`.
- PNG перед подготовкой для телефона · SHA-256 `2c7832611b586595afe5fc73afccff070598049bf20d148c63e3122c49cf21af`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A small sturdy full-bodied grey donkey standing in left-facing three-quarter profile. Its very long dark-tipped upright ears, white muzzle and pale belly, short stiff black mane, dark dorsal stripe and slender tufted tail are immediately legible. Simple russet leather halter. Four short sturdy legs with little dark hooves, compact anatomy, no saddle, no packs or rider. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Палатка, двухместная · `item:tent-two-person`

**Новая иллюстрация.** Невысокая двускатная палатка с треугольным входом и натянутыми оттяжками.

- Исходный кандидат № 76 — `Long_rest_icon.png`. Луна вместо палатки.
- Точное совпадение. У палаток лагеря в проверенных источниках BG3 не найдено самостоятельной инвентарной иконки.
- Сопоставление с BG3. Long_rest_icon изображает месяц, Camp_Supplies костёр, а Camp_Supply_Sack показывает рюкзак со скаткой.
- Дополнительные источники. DECOR — HOUSING — Themed Tents разрешает использование с указанием автора и ограничением продажи. Набор добавляет устанавливаемые объекты с переключаемыми крышами. Отдельный предметный рисунок двухместной палатки не подтверждён.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/d/dc/Long_rest_icon.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/5/5b/Camp_Supplies_Icon.png>), [bg3.wiki · 3](<https://bg3.wiki/w/images/1/15/Camp_Supply_Sack_Icon.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/10267>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-tent-two-person.webp](<../../src/assets/mobile-art/sheet-item-tent-two-person.webp>). SHA-256 `2ea859072ab3a7107ba9e98a2e98dd0842efea822a46a82cc266d08827b8905a`.
- PNG перед подготовкой для телефона · SHA-256 `8ffe0f7c2664af7c403e9985898d4b6ac41218b4dce5dac34739d47368b1182c`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single small pitched two-person A-frame medieval camping tent in weathered warm khaki canvas, dark reddish brown leather ties and one muted russet edge stripe. Clear triangular dark open doorway facing lower-left with the two entrance flaps tied back, and broad sloping cloth roof receding to upper-right, short wooden pole peeking above ridge and two taut rope lines. Sturdy simple low profile. Tent itself only. No grass, ground patch, landscape, people, fire, lantern, flag or belongings. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Парусный корабль · `item:sailing-ship`

**Новая иллюстрация.** Торговое судно с парусами над деревянным корпусом.

- Исходный кандидат № 71 — `Background_Sailor_Icon.png`. Видно только штурвал, нет паруса и корпуса.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Парусный корабль» не найдена.
- Сопоставление с BG3. Background_Sailor_Icon.png. Видно только штурвал, нет паруса и корпуса. В сценах Гейла и гавани корпус судна мелкий или скрыт. На значке перемещения к подлодке стрелка и фигура.
- Дополнительные источники. В Uncharted — Pirates of Faerun предлагаются карты. В Icons: Pirates & Age of Sail пять судов и две лодки требуют покупки. Game-icons предлагает одноцветные символы CC BY 3.0.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Background_Sailor_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:GaleA3RomSkyBoat.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Counting_House_Docks.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Morphic_Pool_Dock.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Teleport_to_Submersible_Icon.webp>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 7](<https://www.nexusmods.com/baldursgate3/mods/24533>), [dgbaumgart.itch.io · 8](<https://dgbaumgart.itch.io/icons-pirates-age-of-sail>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/sailboat.html>).
- Выбранный файл — [sheet-item-sailing-ship.webp](<../../src/assets/mobile-art/sheet-item-sailing-ship.webp>). SHA-256 `0d8a5baff71fe051b58c29f04df55e581abc7efbaed9476a69c1959b292f9ee1`.
- PNG перед подготовкой для телефона · SHA-256 `3c7ce354f17180e2bfe4a2f35a37fddcfb81f16af22a45d7c1378dd495e6bf56`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A complete medieval ocean-going merchant SAILING SHIP, a graceful fast wooden caravel propelled entirely by wind. The unmistakable silhouette is a cluster of large sunlit wind-filled ivory linen sails rising on two tall masts, a broad creamy square mainsail with a smaller topsail, a triangular lateen mizzen sail and a small triangular headsail over the bowsprit. Clear transparent gaps between distinct sails, a few dark rope stays, a single small faded teal streamer at the masthead. Light honey-oak curving hull with a slim teal-painted rail and fine brass trim, slightly raised stern. Pointed bowsprit toward the lower left, stern to upper right, slightly elevated three-quarter view. The sails are the brightest, largest shapes and take two thirds of the composition. No cannons, gunports, row oars or armor. No people, no water, waves, stand, shore or scenery. All ends of the ship, mastheads, keel and sails entirely visible within the square. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Переносная дыра · `item:portable-hole`

**Аналог BG3.** Красный круг обозначает открытый вход в хранилище. Свёрнутое полотно на значке не показано.

- Исходный кандидат № 62 — `Black_Hole_Icon.webp`. Вихрь без развёрнутого полотна.
- Точное совпадение. Специальной иконки развёрнутой переносной дыры нет.
- Сопоставление с BG3. Круглая тёмная воронка со светлой спиралью к центру. В отличие от разреженного контура заклинания фон диска заполнен.
- Дополнительные источники. В обсуждении Bag of Holding Reforged переносная дыра упоминается как правило для внепространственных хранилищ. Отдельной подходящей иконки оно не даёт.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Black_Hole_Condition_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Black_Hole_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/10878?tab=posts>).
- Выбранный файл — [Black_Hole_Condition_Icon.webp](<https://bg3.wiki/wiki/File:Black_Hole_Condition_Icon.webp>). SHA-256 `6655a6453db5885444fc4edb6d5fe0760dc669f898cbf4e1aa24ea54b0ce2c62`.

### Подзорная труба · `item:spyglass`

**Новая иллюстрация.** Выдвижные секции латунного корпуса ведут от окуляра к широкому объективу.

- Исходный кандидат № 75 — `Crystalline_Lens_Icon.png`. Изображена только линза, отсутствует корпус подзорной трубы.
- Точное совпадение. Труба у Надиры в Изумрудной роще встречается в игровой сцене. Отдельной предметной иконки в указателях не обнаружено.
- Сопоставление с BG3. Crystalline_Lens показывает только линзу, у Metal_Pipe_A нет выдвижных секций и стекла. Эта труба уже обозначает духовую трубку.
- Дополнительные источники. В Enhanced World Tooltips spyglass относится к интерфейсу. Пиктограмма Lorc по CC BY 3.0 не передаёт объёмные латунные секции.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/a/a2/Crystalline_Lens_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/a/a1/Metal_Pipe_A_Faded.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/Nadira>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/2037?tab=logs>), [game-icons.net · 5](<https://game-icons.net/1x1/lorc/spyglass.html>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-spyglass.webp](<../../src/assets/mobile-art/sheet-item-spyglass.webp>). SHA-256 `af622f24733ce3232f129c47a4b3f3f17bc0421a68d9c9bffa83d5fcb88a27d9`.
- PNG перед подготовкой для телефона · SHA-256 `dfe925d76e4f17df248483d09badd1cea6eea5c7a7ea278f242a985aec231004`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. One fully extended portable maritime spyglass, a classic hand telescope with three telescoping aged brass tube sections of successively larger diameter, little eyepiece lower left; dramatically larger circular blue glass objective upper right angled toward the viewer and catching a single pale reflection. An embossed but plain dark oxblood leather wrap around the middle barrel with one seam. The stepped tube profile, glass and rims are the focus. No tripod, no strap, no stars, no scenery in the lens. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Подковы ветра · `item:horseshoes-of-a-zephyr`

**Новая иллюстрация.** Крылья и бирюзовые вставки обозначают движение над землёй.

- Исходный кандидат № 54 — `Aspect_of_the_Beast_Stallion_Icon.webp`. Виден конь. Нет подков с признаком движения над поверхностью.
- Точное совпадение. Летающих железных подков среди файлов BG3 нет.
- Сопоставление с BG3. Zephyr Flash изображает выпад, а Wind Walk показывает человеческие фигуры. Обычный силуэт лошади уже обозначает ездовых животных.
- Дополнительные источники. В Mounts of Faerun присутствуют материалы разных авторов. Проверяемой отдельной иконки подков с парением и ясным происхождением найти не удалось.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Zephyr_Flash_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Wind_Walk_Icon.webp>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Stallion_Icon.webp>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/27580>).
- Выбранный файл — [sheet-item-horseshoes-of-a-zephyr.webp](<../../src/assets/mobile-art/sheet-item-horseshoes-of-a-zephyr.webp>). SHA-256 `a66f1be060af2200e34f3828ee19f82cd7fc64995a76ceb79b93a4eb9eed274f`.
- PNG перед подготовкой для телефона · SHA-256 `2ece82a2afe0ba4bb4fd4e7e8f270853cbbe43cdbf9a38868d8e5f1b30b584b3`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. One light silver-grey U-shaped horseshoe of a zephyr, representing the enchanted set. Its open ends face upward, leaning 18 degrees to the left. The curved dark steel center has six punched nail holes. Small elegant sculpted silver feathered wings sweep up and out from the outside shoulder of each arm, and one inset pale turquoise wind curl accents the toe. Keep the open U-shaped space prominent. Wings are part of the forged horseshoe and remain shorter than its arms. No clouds or detached effects. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Подковы скорости · `item:horseshoes-of-speed`

**Новая иллюстрация.** Бронзовые шевроны подчёркивают ускорение и отличают подковы от крылатых подков ветра.

- Исходный кандидат № 55 — `Aspect_of_the_Beast_Stallion_Icon.webp`. Виден бегущий конь без подков. Повторился бы образ скакуна.
- Точное совпадение. Нет готового комплекта подков скорости.
- Сопоставление с BG3. У Longstrider и The Speedy Lightfeet человек и сапоги. Значок со скакуном обозначает само животное. Эти варианты не позволяют отличить оба вида подков.
- Дополнительные источники. В Mounts of Faerun и Boots of Haste не найден отдельный пригодный значок подков скорости. Второй мод работает с сапогами.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Longstrider_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:The_Speedy_Lightfeet_Icon.png>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/27580>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3601>).
- Выбранный файл — [sheet-item-horseshoes-of-speed.webp](<../../src/assets/mobile-art/sheet-item-horseshoes-of-speed.webp>). SHA-256 `1f8cc445312bfe922a1a08f5b3bfde3d34a053e69b268df2c14fad7f9a407d63`.
- PNG перед подготовкой для телефона · SHA-256 `321ed24b1457d317fb1cdf4ec709f1690183336635317409d7e58d412bddc5b1`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single chunky wrought-iron horseshoe of speed, as the emblem of an enchanted set. A strong, clear U shape, rounded toe at the bottom and two open heels at the top, tilted clockwise 22 degrees. Along each broad dark blued-iron arm are three deeply cut nail slots with warm brass rims. A pair of small sharply swept-back copper-gold chevrons inset on the curved toe suggests acceleration. Distressed steel, hard silver bevels, no wings, no sparkles or motion trails. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Сани · `item:sled`

**Новая иллюстрация.** Деревянная площадка опирается на два длинных загнутых полоза.

- Исходный кандидат № 73 — `Swires_sledboard_Unfaded.png`. На рисунке многогранная доска без полозьев.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Сани» не найдена.
- Сопоставление с BG3. Swires_sledboard_Unfaded.png. На рисунке многогранная доска без полозьев.
- Дополнительные источники. Winter Sprites от Romandy содержит сани и требует покупки. В Snow & Winter от bobkingg пиксельные значки.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Swires_sledboard_Unfaded.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/3125>), [romandy.itch.io · 3](<https://romandy.itch.io/winter-sprites-2d>), [bobkingg.itch.io · 4](<https://bobkingg.itch.io/snow-winter-icons-pack-20-pixel-art-winter-icons>).
- Выбранный файл — [sheet-item-sled.webp](<../../src/assets/mobile-art/sheet-item-sled.webp>). SHA-256 `adaf5109c50a9ae55fbf3eb7dab31e467a73568695211913a0bb9517c783d15b`.
- PNG перед подготовкой для телефона · SHA-256 `a9b44fe35b113448bf4917cb26138db3e9f84531b2a541b1b76b80ba7d889eb6`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. One unhitched medieval wooden freight sled for snowy roads, viewed from slightly above with the front toward the lower left. Two long parallel iron-edged oak runners curve up prominently in front, connected by a single low slatted timber deck and one low wooden back rail. A short thick hemp tow rope loop bridges the runner tips. The clear open space between both curved runners and the flat deck is the focal point. Worn pale oak slats, old iron, simple dark red leather lashings. No wheels, no cabin, no animal, no snow or landscape, no holiday decorations or rider. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Седельные сумки · `item:saddlebags`

**Новая иллюстрация.** Два кожаных отделения соединены широкой перемычкой для седла.

- Исходный кандидат № 70 — `Leather_Pouch_A_Faded.webp`. Одинарный мешок без второй сумки и седельного крепления.
- Точное совпадение. В проверенном каталоге предметов BG3 не обнаружена пара сумок для седла.
- Сопоставление с BG3. CONT_gen_pouch_leather_old_a показывает одиночный подсумок с клапаном. У Supply_Pack на переднем плане находятся припасы и свёрток без перемычки.
- Дополнительные источники. У Bags Bags Bags есть условия атрибуции и запрет продажи. Изображение пары седельных сумок в доступных материалах Bags Bags Bags и Smart Bags установить не удалось.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/5/5a/CONT_gen_pouch_leather_old_a_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/a/aa/Supply_Pack_Icon.png>), [bg3.wiki · 3](<https://bg3.wiki/w/images/3/3a/Leather_Pouch_A_Faded.webp>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/880?BH=3>), [mod.io · 5](<https://mod.io/g/baldursgate3/m/smart-bags>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-saddlebags.webp](<../../src/assets/mobile-art/sheet-item-saddlebags.webp>). SHA-256 `43337c1d8e7a931a13d240da69893547b990e09df7633f9106fe586d522ef25d`.
- PNG перед подготовкой для телефона · SHA-256 `2a78af440d7f2f00a4f16a949d0a88cc3d553ee02d1a9505083ec78c523343ad`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single connected pair of medieval horse saddlebags, two matching weathered chestnut-brown leather pannier bags joined by ONE broad flat arched leather yoke bridging the gap across their tops. Display the pair hanging side by side in a relaxed shallow inverted U, both matching front flaps visible, two distinct bag silhouettes with a clear wide transparent gap below the connecting yoke. Each has one brass buckle fastening a central strap and a curved stitched flap. No horse, saddle, props, backpack or long shoulder straps. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Седло, военное · `item:saddle-military`

**Новая иллюстрация.** Высокие луки удерживают всадника в военном седле.

- Исходный кандидат № 67 — `Camp_Supply_Sack_Icon.png`. Ремни удерживают свёрток. Нет высокой луки и опоры для всадника.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Седло, военное» не найдена.
- Сопоставление с BG3. Camp_Supply_Sack_Icon.png. Ремни удерживают свёрток. Нет высокой луки и опоры для всадника.
- Дополнительные источники. В Mounts of Faerun описана модель, отдельное изображение с подтверждёнными правами не найдено. В Horse riding плоская заливка, у Mulato пиксельные изображения 32×32.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Camp_Supply_Sack_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Backpack_A_Faded.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Supply_Pack_Icon.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/27580>), [meng-xing.itch.io · 6](<https://meng-xing.itch.io/familiars-mount-gear-pet-eggs-rpg-icons>), [noattributionicons.com · 7](<https://noattributionicons.com/packs/horse-riding/>), [mulato.itch.io · 8](<https://mulato.itch.io/horse-stable-tack-32>).
- Выбранный файл — [sheet-item-saddle-military.webp](<../../src/assets/mobile-art/sheet-item-saddle-military.webp>). SHA-256 `3a7f4722c671190ed351e28435d98d52ae34d930ebb2be1b37157f607d088a04`.
- PNG перед подготовкой для телефона · SHA-256 `40a10884bd02eafc3b603fb6e79583c3e4a57cc46e77dbbdb09f69c66759b002`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single medieval heavy cavalry war saddle, empty, shown from slightly above and from the side. Very high, upright steel-plated pommel and equally high flared protective steel cantle surround a deep black leather seat. The pronounced U-shaped upper silhouette, bright riveted metal edging, a dark oxblood red quilted saddlecloth and heavy angular iron stirrup on the near side make it clearly military. Functional, spare and sturdy. No rider, animal, weapons, packs, ground or display stand. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Седло, грузовое · `item:saddle-pack`

**Новая иллюстрация.** Жёсткий вьючный каркас и крепления для груза по бокам.

- Исходный кандидат № 68 — `Camp_Supply_Sack_Icon.png`. Видна поклажа без седла и крепления по бокам.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Седло, грузовое» не найдена.
- Сопоставление с BG3. Camp_Supply_Sack_Icon.png. Видна поклажа без седла и крепления по бокам.
- Дополнительные источники. В Mounts of Faerun описана модель, отдельное изображение с подтверждёнными правами не найдено. В Horse riding плоская заливка, у Mulato пиксельные изображения 32×32. В архиве M-Xing Studio Vol. 39 №16 есть боковая сумка с фонарём. LICENSE.txt запрещает распространение с лёгким доступом к исходным изображениям.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Camp_Supply_Sack_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Backpack_A_Faded.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Supply_Pack_Icon.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/27580>), [meng-xing.itch.io · 6](<https://meng-xing.itch.io/familiars-mount-gear-pet-eggs-rpg-icons>), [noattributionicons.com · 7](<https://noattributionicons.com/packs/horse-riding/>), [mulato.itch.io · 8](<https://mulato.itch.io/horse-stable-tack-32>).
- Выбранный файл — [sheet-item-saddle-pack.webp](<../../src/assets/mobile-art/sheet-item-saddle-pack.webp>). SHA-256 `344919f38576c6b5b3ad13f1e9611dacdc5aae4a4f6772b8a9a5f342df596503`.
- PNG перед подготовкой для телефона · SHA-256 `4eccd5ecf77439561a962e8dbc68382719c3f2600af158eebe7fa4abbde6bee2`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. One medieval pack saddle for carrying cargo on a mule, displayed alone from a slightly elevated three-quarter angle. The two unmistakable crossed oak X-shaped supports of a traditional sawbuck packsaddle rise above a padded tan wool pad curving over the empty arch where the animal would fit. Two matching square ochre canvas panniers on opposite sides, dark brown leather cinches and a thick, simple hemp lashing attach them to the central wood frame. Keep the X supports large and visible. No seat, no riding stirrups, no horse, no rolls or boxes above the saddle. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Седло, ездовое · `item:saddle-riding`

**Новая иллюстрация.** Ездовое седло с кожаным сиденьем и стременами.

- Исходный кандидат № 69 — `Camp_Supply_Sack_Icon.png`. Рюкзак со свёртком. Сиденье и стремена отсутствуют.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Седло, ездовое» не найдена.
- Сопоставление с BG3. Camp_Supply_Sack_Icon.png. Рюкзак со свёртком. Сиденье и стремена отсутствуют.
- Дополнительные источники. В Mounts of Faerun описана модель, отдельное изображение с подтверждёнными правами не найдено. В Horse riding плоская заливка, у Mulato пиксельные изображения 32×32.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Camp_Supply_Sack_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Backpack_A_Faded.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Supply_Pack_Icon.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/27580>), [meng-xing.itch.io · 6](<https://meng-xing.itch.io/familiars-mount-gear-pet-eggs-rpg-icons>), [noattributionicons.com · 7](<https://noattributionicons.com/packs/horse-riding/>), [mulato.itch.io · 8](<https://mulato.itch.io/horse-stable-tack-32>).
- Выбранный файл — [sheet-item-saddle-riding.webp](<../../src/assets/mobile-art/sheet-item-saddle-riding.webp>). SHA-256 `a012ce6e9aac14bb004362f4ccdba5b332ffd695fb440acaa98473c5033297b9`.
- PNG перед подготовкой для телефона · SHA-256 `03ffd231ea5b16502f736fb72bfcbcef7a52bbd2702deff145e8412909d6a722`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A plain medieval riding saddle in warm chestnut-brown leather for everyday horse travel, isolated and empty. The iconic low scooped smooth seat is seen slightly from above and the side, a rounded low pommel and modest raised cantle, broad well-worn leather flaps over a narrow cream wool lining and a clearly visible hanging D-shaped silver stirrup held by a leather strap. Warm honey highlights, simple functional construction. No armor, saddle bags, elaborate decoration, animal, person, display stand or western saddle horn. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Седло, экзотическое · `item:saddle-exotic`

**Новая иллюстрация.** Необычные опоры и дополнительные крепления для седла особой формы.

- Исходный кандидат № 66 — `Camp_Supply_Sack_Icon.png`. Виден мешок со свёртком. Нет сиденья с нестандартной упряжью.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Седло, экзотическое» не найдена.
- Сопоставление с BG3. Camp_Supply_Sack_Icon.png. Виден мешок со свёртком. Нет сиденья с нестандартной упряжью.
- Дополнительные источники. В Mounts of Faerun описана модель, отдельное изображение с подтверждёнными правами не найдено. В Horse riding плоская заливка, у Mulato пиксельные изображения 32×32. В архиве M-Xing Studio Vol. 39 №07 есть костяное светящееся седло. LICENSE.txt запрещает распространение с лёгким доступом к исходным изображениям.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Camp_Supply_Sack_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Backpack_A_Faded.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Supply_Pack_Icon.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/27580>), [meng-xing.itch.io · 6](<https://meng-xing.itch.io/familiars-mount-gear-pet-eggs-rpg-icons>), [noattributionicons.com · 7](<https://noattributionicons.com/packs/horse-riding/>), [mulato.itch.io · 8](<https://mulato.itch.io/horse-stable-tack-32>).
- Выбранный файл — [sheet-item-saddle-exotic.webp](<../../src/assets/mobile-art/sheet-item-saddle-exotic.webp>). SHA-256 `d58cabebfa595b68c71da3db195ba2056be65eadeab06b7e712c4feb869d86c3`.
- PNG перед подготовкой для телефона · SHA-256 `d7334068ca58b91652eb1a101909f32d8daac2b8b1fc546075e48757d2762f93`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. One exotic riding saddle for a fantastical flying mount. Deep curved seat in dark teal dragon hide, arched ivory horn supports with flowing ribbed detailing, a wavy scalloped aqua scale blanket and a broad leather thigh harness for secure flight. A single prominent bronze stirrup on the near side with hooked feather-shaped fixtures. Show its recognisable concave seat, raised front and back, and hanging stirrup in slightly elevated profile. No creature, wearer, cargo, wings, glow or gemstones. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Сигнальный свисток · `item:signal-whistle`

**Новая иллюстрация.** У короткого свистка видны мундштук, отверстие и кольцо под шнурок.

- Исходный кандидат № 72 — `Perform_whistle_Icon.webp`. Свист губами без мундштука.
- Точное совпадение. Perform (whistle) в BG3 — свист исполнителя без музыкального инструмента. Отдельный предмет-свисток не найден.
- Сопоставление с BG3. У Perform_whistle видны профиль и нота. У Instrument_Flute длинный корпус с рядом отверстий. У Instrument_Horn доминирует раструб.
- Дополнительные источники. Свисток Delapouite по CC BY 3.0 плоский, лишён материала и объёмного освещения инвентаря. У Plus Utilities — Icons на Nexus запрещено повторное использование файлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/c/cd/Perform_whistle_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/w/images/2/23/Instrument_Flute_Icon.png>), [bg3.wiki · 3](<https://bg3.wiki/w/images/b/b4/Instrument_Horn_Icon.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/Whistle>), [game-icons.net · 5](<https://game-icons.net/1x1/delapouite/whistle.html>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-signal-whistle.webp](<../../src/assets/mobile-art/sheet-item-signal-whistle.webp>). SHA-256 `669d685cfdcc816c1133165e0ca6ccc72e321263048ca4ce66e214d36de2d711`.
- PNG перед подготовкой для телефона · SHA-256 `391bb970217717a9675748bb218710a9fe5fa2bfd99f1b380e71539703ecec82`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. One small medieval brass signalling whistle, immediately legible as a pea whistle. A round hollow drum chamber lower-right, extended flat rectangular mouthpiece pointing upper left with a narrow dark mouth opening, clearly cut rectangular sound slot on top just before the round drum. A little empty brass loop for attaching a cord at the back, no cord attached. Worn pale golden brass with subtle verdigris in seams. No music notes, no person, no bird, no flute holes. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Складная лодка · `item:folding-boat`

**Аналог BG3.** Деревянный ящик с металлическими накладками показывает лодку в сложенном виде, как она хранится в рюкзаке.

- Исходный кандидат № 52 — `Small_Traveling_Chest_A_Unfaded.webp`. По правилам в сложенном состоянии это ящик. По критерию рисунка одного сундука недостаточно, корпус лодки не читается.
- Точное совпадение. У складной лодки нет собственного инвентарного значка BG3.
- Сопоставление с BG3. Виден вытянутый тёмный ящик из досок с металлическими полосами. Вариант путешественника уже обозначает набор дипломата. Сцены с лодками содержат персонажей и пейзаж.
- Дополнительные источники. В Features from DnD 5E Spelljammer не найден отдельный значок складной лодки в виде футляра.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Common_Chest_B_Unfaded.webp>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/13195>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Small_Traveling_Chest_A_Unfaded.webp>).
- Выбранный файл — [Common_Chest_B_Unfaded.webp](<https://bg3.wiki/wiki/File:Common_Chest_B_Unfaded.webp>). SHA-256 `d05b2058d8990d90145595199f954a07ea7c0f7675f6ad3bfeffb7da9e7a3c23`.

### Слон · `item:elephant`

**Аналог BG3.** На портрете Валерии видны хобот и большие уши. Шляпа, трубка и крылья принадлежат голлифанту из BG3.

- Исходный кандидат № 42 — `Tusk_Attack_Icon.webp`. Есть два клыка, но нет хобота, ушей и силуэта слона.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Слон» не найдена.
- Сопоставление с BG3. На Portrait_Valeria.png в 42 пикселях видны лоб и длинный загнутый хобот. Это крылатый голлифант Валерия, у модели в полный рост крылья заслоняют тело. Tusk_Attack_Icon.webp. Есть два клыка, но нет хобота, ушей и силуэта слона.
- Дополнительные источники. Отдельный слон у Delapouite выполнен плоским контуром. Портрет из самой игры узнаваемее в инвентаре.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Portrait_Valeria.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Valeria_Model.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Tusk_Attack_Icon.webp>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [game-icons.net · 5](<https://game-icons.net/1x1/delapouite/elephant.html>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/27580>), [bg3.wiki · 7](<https://bg3.wiki/wiki/Valeria>).
- Выбранный файл — [Portrait_Valeria.png](<https://bg3.wiki/wiki/File:Portrait_Valeria.png>). SHA-256 `cd35071ffdf2b13dfd13032e258a0941da4d001384195af56f9bc0e1c212b678`.

### Статуэтка чудесной силы (бронзовый грифон) · `item:figurine-of-wondrous-power-bronze-griffon`

**Новая иллюстрация.** Бронзовая фигурка грифона с клювом, крыльями и львиным туловищем.

- Исходный кандидат № 43 — `Aspect_of_the_Beast_Eagle_Icon.webp`. Силуэт орла без львиного туловища и признаков бронзовой статуэтки.
- Точное совпадение. В проверенных файлах нет статуэтки грифона.
- Сопоставление с BG3. У золотого орла есть клюв и крылья. Тела льва и передних лап грифона нет. На значке он остаётся птицей.
- Дополнительные источники. В Vestments of the Faithful проверены фигурки из разных материалов, включая кварцевого орла. В Armouries of the Allegiant есть травертиновый медведь. Бронзовый грифон с подходящей иконкой не найден.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Eagle%27s_Splendour_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Rage_Eagle_Heart_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/4718?BH=1>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/14505?tab=logs>).
- Выбранный файл — [sheet-item-figurine-of-wondrous-power-bronze-griffon.webp](<../../src/assets/mobile-art/sheet-item-figurine-of-wondrous-power-bronze-griffon.webp>). SHA-256 `5dc147684e93de6439af16e0c41a827c4de468d236a162e636e663dc61e3a28e`.
- PNG перед подготовкой для телефона · SHA-256 `8bad3c22aa9b9c6a61ddb241c9f4278d23f23d8d20e4eb0ab881106ed87a4226`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A miniature statuette of a bronze griffon on a narrow integral oval bronze plinth. Whole seated lion body and curled lion tail, prominent eagle head facing left with hooked beak and pointed ears, two eagle talons in front and lion haunches behind. Two high, swept-back eagle wings rise above the shoulders with broad chiseled feather groups. A cast sculpture in warm antique bronze with dark verdigris in the recesses. Uniform metal throughout, no living fur or colored feathers. Compact clear heraldic silhouette. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Статуэтка чудесной силы (золотые львы) · `item:figurine-of-wondrous-power-golden-lions`

**Новая иллюстрация.** Две золотые фигурки львов образуют пару.

- Исходный кандидат № 45 — `Aspect_of_the_Beast_Tiger_Icon.webp`. Один полосатый тигр. Обе золотые фигурки львов отсутствуют.
- Точное совпадение. Для пары золотых львов нет отдельной иконки BG3.
- Сопоставление с BG3. В Aspect of the Beast Tiger один полосатый зверь. У Rage Tiger Heart золотой контур рычащей головы. Парность и грива не читаются.
- Дополнительные источники. Conjure Animals and Summon Beast Spells требует разрешения автора на использование ресурсов. Среди проверенных фигурок Vestments of the Faithful не найдена пара львов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Tiger_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Rage_Tiger_Heart_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/13458?tab=description>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/4718?BH=1>).
- Выбранный файл — [sheet-item-figurine-of-wondrous-power-golden-lions.webp](<../../src/assets/mobile-art/sheet-item-figurine-of-wondrous-power-golden-lions.webp>). SHA-256 `492f29efe65fa1a4cbb162cf4bc14c36eae871b1f68f94f7ae2557dec3c81235`.
- PNG перед подготовкой для телефона · SHA-256 `3feeacb87dc3beca7ddabd2c38d0e7047d6681c04c85f349de38dbd89f2fad5d`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A matched pair of exactly TWO miniature guardian lion figurines forming a single magic item set. Both figures are seated adult male lions made of polished antique yellow gold with finely chiselled sweeping manes, proud faces, thick paws planted firmly on their own tiny oval gold bases, and curled tails. The nearer lion on the left looks left, the slightly farther one on the right looks right. The figures together form a compact twin silhouette with two clearly separate heads and a small transparent gap between their mane outlines. Dark honey gold shadows and brilliant pale gold wear on raised edges. No living fur, no wings. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Статуэтка чудесной силы (костяные козлы) · `item:figurine-of-wondrous-power-ivory-goats`

**Новая иллюстрация.** Набор светлых резных фигурок козлов с загнутыми рогами.

- Исходный кандидат № 46 — `Portrait_Sheep.png`. Портрет овцы. Нет рогатых костяных фигурок козлов.
- Точное совпадение. В архиве нет комплекта из трёх костяных козлов.
- Сопоставление с BG3. У Tableau of Ibex and Rose приходится рассматривать крошечную картину в раме. У роте длинная шерсть, тяжёлая бычья морда. Ни одна из этих иконок не даёт три миниатюры.
- Дополнительные источники. Find Familiar – Sheep показывает овцу и требует разрешения автора. В наборе Vestments of the Faithful не найден комплект из трёх козлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Tableau_of_Ibex_and_Rose_Faded.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Wild_Shape_Deep_Roth%C3%A9_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/5361>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/4718?BH=1>).
- Выбранный файл — [sheet-item-figurine-of-wondrous-power-ivory-goats.webp](<../../src/assets/mobile-art/sheet-item-figurine-of-wondrous-power-ivory-goats.webp>). SHA-256 `071c8a0505ce41afcfad1f68159da9b13d77e3cbf9838e1218caa24a69c0dd4c`.
- PNG перед подготовкой для телефона · SHA-256 `33ee152c69fc5debd465391d0b97ad90c43b96cd07eb647dbf95a28fd338221e`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. An enchanted chess-piece set consisting of exactly THREE separate ivory goat statuettes close together in a compact triangular grouping. One taller goat stands at the back center, facing the viewer. Two slightly smaller goats stand at front left and front right, facing outwards in opposite directions. All three have visible distinct heads with small beards and prominent ridged horns swept backwards. Leave clear gaps between the three pairs of horns. Each stands firmly on its own tiny carved oval base. Entirely carved from warm creamy aged ivory, amber etching in the grooves, gently polished surfaces. No living fur or painted features. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Статуэтка чудесной силы (мраморный слон) · `item:figurine-of-wondrous-power-marble-elephant`

**Новая иллюстрация.** Светлая фигурка слона с бивнями и хоботом передаёт фактуру мрамора.

- Исходный кандидат № 47 — `Tusk_Attack_Icon.webp`. Пасть с клыками без хобота, силуэта слона и мраморного основания.
- Точное совпадение. Статуэтки из светлого мрамора в виде слона нет.
- Сопоставление с BG3. На портрете Валерии виден хобот. Крылья, шапка, трубка и тёмный портретный фон выдают конкретного персонажа. Tusk Attack показывает зубы без хобота.
- Дополнительные источники. В наборах Vestments of the Faithful и Armouries of the Allegiant есть статуэтки зверей из камня. Отдельный мраморный слон в них не найден.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Portrait_Valeria.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Tusk_Attack_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/4718?BH=1>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/14505?tab=logs>).
- Выбранный файл — [sheet-item-figurine-of-wondrous-power-marble-elephant.webp](<../../src/assets/mobile-art/sheet-item-figurine-of-wondrous-power-marble-elephant.webp>). SHA-256 `3bd5fd4117b1ad8d06e52b4689d5629dcafd46fc90f1e8fb836fc8cc418b338e`.
- PNG перед подготовкой для телефона · SHA-256 `2ce75ce6441877df790ada2450d3eb1c6a80b43ea6303c8b732738a395ad91e0`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A finely sculpted miniature standing elephant of pale white marble with subtle bluish gray stone veins, carved together with a thin oval marble plinth. Elephant faces left, in three quarter view, two broad flared ears, two short tusks with intact points, long trunk curling up like a C on the left side with a clear opening between its tip and the brow. Heavy four-legged stance and rounded back. Delicately chiseled folds are visible in the stone. Monolithic cold white marble with blue shadows and pinprick warm edge wear. No harness, no armor, no wings, no decoration. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Статуэтка чудесной силы (обсидиановый скакун) · `item:figurine-of-wondrous-power-obsidian-steed`

**Аналог BG3.** Светлый силуэт скакуна на тёмном каменном фоне передаёт пробуждение статуэтки.

- Исходный кандидат № 48 — `Aspect_of_the_Beast_Stallion_Icon.webp`. Повтор обычного коня без признаков обсидиана и статуэтки.
- Точное совпадение. В BG3 нет отдельной обсидиановой статуэтки скакуна.
- Сопоставление с BG3. Светлый контур вставшей на дыбы лошади на тёмно-синем круглом фоне отделяет её от ездовых животных с прозрачным контуром и без диска.
- Дополнительные источники. В Mounts of Faerun нет проверенной иконки обсидиановой статуэтки. У части ассетов отдельные авторы.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Aspect_of_the_Stallion_Condition_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Stallion_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/27580>).
- Выбранный файл — [Aspect_of_the_Stallion_Condition_Icon.webp](<https://bg3.wiki/wiki/File:Aspect_of_the_Stallion_Condition_Icon.webp>). SHA-256 `089f9f102c1c9611880b060e6a9d48a474c36990052f6d966aa2267ea6711fc5`.

### Статуэтка чудесной силы (ониксовая собака) · `item:figurine-of-wondrous-power-onyx-dog`

**Аналог BG3.** Стойка, уши и тёмный силуэт гончей в золотой окантовке показывают ожившую фигурку. Вид камня указан в названии.

- Исходный кандидат № 49 — `Hound_of_Ill_Omen_Icon.webp`. Силуэт собаки без признаков ониксовой статуэтки.
- Точное совпадение. Ониксовой статуэтки собаки нет.
- Сопоставление с BG3. Светлый контур собаки в полный рост с тёмным силуэтом, стоячими ушами и светлой опорой под лапами. Обычный волк представлен мордой анфас.
- Дополнительные источники. В Vestments of the Faithful указан волк из вольфрамита. Это другой зверь и материал. Отдельного каменного пса не найдено.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Hound_of_Ill_Omen_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Wolf_Companion_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/4718?BH=1>).
- Выбранный файл — [Hound_of_Ill_Omen_Icon.webp](<https://bg3.wiki/wiki/File:Hound_of_Ill_Omen_Icon.webp>). SHA-256 `564a88b9070369f6bc9c6b66da831eccd602472a672ef4c3ad8914849ea1c4a8`.

### Статуэтка чудесной силы (серебряный ворон) · `item:figurine-of-wondrous-power-silver-raven`

**Аналог BG3.** Светлый контур расправленных крыльев передаёт цвет серебра. У облика ворона тот же знак.

- Исходный кандидат № 51 — `Find_Familiar_Raven_Icon.webp`. Летящая птица без признаков серебряной статуэтки.
- Точное совпадение. Инвентарной фигурки серебряного ворона нет.
- Сопоставление с BG3. Серебристый силуэт летящего ворона с раскрытыми крыльями и длинным хвостом. Форма отличается от золотой сидящей птицы Find Familiar.
- Дополнительные источники. В проверенной серии фигурок Vestments of the Faithful отдельная серебряная птица не найдена.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Wild_Shape_Dire_Raven_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Find_Familiar_Raven_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/4718?BH=1>).
- Выбранный файл — [Wild_Shape_Dire_Raven_Icon.webp](<https://bg3.wiki/wiki/File:Wild_Shape_Dire_Raven_Icon.webp>). SHA-256 `85a285a19878e9b56347ee4fd277fa33d78bd8729c0d69532c853160842e9225`.

### Статуэтка чудесной силы (серпентиновая сова) · `item:figurine-of-wondrous-power-serpentine-owl`

**Аналог BG3.** Фронтальный силуэт совы с треугольной опорой. Материал фигурки указан в названии.

- Исходный кандидат № 50 — `Owl's_Wisdom_Icon.webp`. Голова совы без признаков статуэтки из змеевика.
- Точное совпадение. Статуэтки совы из змеевика в каталоге нет.
- Сопоставление с BG3. Золотой контур сидящей птицы на круглом тёмном основании. Видны глаза, клюв и сложенные крылья. Плашка отличает его от прозрачного знака мудрости.
- Дополнительные источники. В Vestments of the Faithful найден кварцевый орёл. Для совы из змеевика отдельного материала нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Owl%27s_Wisdom_Condition_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Owl%27s_Wisdom_Icon.webp>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/4718?BH=1>).
- Выбранный файл — [Owl's_Wisdom_Condition_Icon.webp](<https://bg3.wiki/wiki/File:Owl's_Wisdom_Condition_Icon.webp>). SHA-256 `6ff1aee40fe51e1fa05899d00aaa4e9ebd9ce3beeefb0024cd9590cd44a1a388`.

### Статуэтка чудесной силы (эбеновая муха) · `item:figurine-of-wondrous-power-ebony-fly`

**Новая иллюстрация.** Фигурка мухи из чёрного дерева. Крылья и лапки выделяются на тёмном корпусе.

- Исходный кандидат № 44 — `Insect_Plague_Icon.webp`. Крылатый рой. Нет одной статуэтки мухи из чёрного дерева.
- Точное совпадение. Отдельной эбеновой мухи нет. Fly в реестре обозначает полёт.
- Сопоставление с BG3. У Insect Plague и Legion of Bees в кадре много насекомых. У эмблемы Повелителя роя хорошо видны жёлтые полосы и четыре крыла пчелы.
- Дополнительные источники. В Swarmkeeper Ranger проверен призыв роя. В серии статуэток Vestments of the Faithful не найден одиночный силуэт резной мухи.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Insect_Plague_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Class_Ranger_Swarmkeeper_Badge_Icon.png>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/494>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/4718?BH=1>).
- Выбранный файл — [sheet-item-figurine-of-wondrous-power-ebony-fly.webp](<../../src/assets/mobile-art/sheet-item-figurine-of-wondrous-power-ebony-fly.webp>). SHA-256 `170c1df85230b7d7bdc2ef3e64dce27cc934d7b1e6905439f30e2b3bdd7c1b78`.
- PNG перед подготовкой для телефона · SHA-256 `d14c9eff597775c1feddc6bd8fbcc9ad4ebd6d9c379075e1fdeaa7c480a4138c`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A thumbnail-sized magic statuette of a single housefly carved entirely from dark, polished black ebony, viewed from above and slightly from the front. Black insect body angled from lower left head to upper right abdomen. Two large rounded faceted eyes, two short antennae, six carved legs, a single pair of broadly spread dark wooden wings carved with silver-blue recessed veins. Strong bright polished edges and faint dark brown woodgrain. Make the fly feel like a small, precious carved artifact, not a living insect. No stripes, no extra wings, no stinger. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Таран, портативный · `item:ram-portable`

**Новая иллюстрация.** Окованный торец и боковые ручки помогают узнать переносной таран.

- Исходный кандидат № 64 — `Ram_Icon.webp`. Удар рогами без переносного тарана.
- Точное совпадение. Поиск Ram в BG3 находит значок удара рогами. Предметного изображения переносного тарана в указателях нет.
- Сопоставление с BG3. У Ram отсутствует деревянное бревно. Club и Item_WPN_MINOTAUR_Greatclub_A показаны с зауженной рукоятью и не имеют боковых скоб для переноса.
- Дополнительные источники. Поиск среди модов BG3 не дал самостоятельного рисунка ручного тарана с подтверждёнными условиями. У Plus Utilities — Icons на Nexus запрещено повторное использование файлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/7/74/Ram_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/w/images/5/5b/Club_Icon.png>), [bg3.wiki · 3](<https://bg3.wiki/w/images/c/c7/Item_WPN_MINOTAUR_Greatclub_A_Faded.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-ram-portable.webp](<../../src/assets/mobile-art/sheet-item-ram-portable.webp>). SHA-256 `22f36bcd73c86ed05284c69312454022b3eec0bac034c143d877b8d1d6176389`.
- PNG перед подготовкой для телефона · SHA-256 `3098711b8e1662d9251748a9505a7d00367e9d6c9368a32ce5b32a657c9046ec`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single portable medieval battering ram, one chunky straight cylindrical oak log about four times as long as its diameter, held diagonally in space from lower-left to upper-right. The lower-left ends in a very clear broad flat circular dark iron striking cap facing the viewer, reinforced by thick iron hoop with large bronze rivets. Crucial silhouette: two spaced large rectangular iron carrying handles protrude upwards with open transparent spaces inside them, attached securely to the top of the log near both ends. Rough wood grain, iron bands. No wheels, no horns, no animal heads, no spikes, no weapon grip, no frame. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Телега · `item:cart`

**Сторонняя иллюстрация.** Открытая деревянная телега с грузом и двумя оглоблями. Выбран ракурс, где видны обода и доски кузова.

- Исходный кандидат № 31 — `Gandrel_Cart_ill.png`. Общий вид сцены. В миниатюре не различить открытый кузов, колёса и оглобли.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Телега» не найдена.
- Сопоставление с BG3. Gandrel_Cart_ill.png. Общий вид сцены. В миниатюре не различить открытый кузов, колёса и оглобли.
- Дополнительные источники. В Medieval Cart от Remos видны открытый кузов, груз и оглобли. Выбран ракурс cart_150000.png из шестнадцати. Различимы колёса и груз при 40 и 90 пикселях.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Gandrel_Cart_ill.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/3125>), [remos.itch.io · 3](<https://remos.itch.io/medieval-cart-isometric-top-down>), [game-icons.net · 4](<https://game-icons.net/1x1/delapouite/old-wagon.html>), [creativecommons.org · 5](<https://creativecommons.org/licenses/by/4.0/>).
- Выбранный файл — [sheet-item-cart.webp](<../../src/assets/mobile-art/sheet-item-cart.webp>). SHA-256 `6eac70053b7b19f7b36891742a8a932615494f7e2e7fbb782cc877122207d926`.
- [Medieval Cart](<https://remos.itch.io/medieval-cart-isometric-top-down>) · Remos · [CC BY 4.0](<https://creativecommons.org/licenses/by/4.0/>). Bleed's Game Art - patreon.com/bleed. Убраны прозрачные поля. Миниатюра сохранена в WebP.
- Исходник `cart_isometric.zip/cart_150000.png` · SHA-256 `e32064a8de26470e213b6948b5dd9c68593ae7e90888fc13d2ac744c6a9ac6f8`.

### Точильный камень · `item:whetstone`

**Аналог BG3.** Плоский серебряный слиток с тёмной гранью передаёт форму точильного бруска. На поверхности осталось клеймо.

- Исходный кандидат № 80 — `Heavy_Stone_Icon.png`. Округлый голыш не похож на точильный брусок.
- Точное совпадение. Tud Whetstone — имя персонажа BG3. Самостоятельной предметной иконки оселка в проверенных источниках нет.
- Сопоставление с BG3. Silver_Ingot выглядит как тёмный сизый продолговатый брусок. У Heavy_Stone закруглённые бока без рабочей плоскости.
- Дополнительные источники. Smithing Whetstone в Artificium Instrumenta упоминается как станция крафта на четыре ячейки. В Kela Craft Project описана точилка в лагере. Доступная отдельная иконка ручного бруска не подтверждена.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/7/74/Silver_Ingot_Faded.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/f/f6/Heavy_Stone_Icon.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/Tud_Whetstone>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/17280?BH=1>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/14790?tab=posts>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [Silver_Ingot_Faded.png](<https://bg3.wiki/wiki/File:Silver_Ingot_Faded.png>). SHA-256 `64d8a0dfbca4887a221b968d851bc606710c9415456c353739cffc919a437e19`.

### Удила и уздечка · `item:bit-and-bridle`

**Новая иллюстрация.** Кожаные ремни соединяют удила, боковые кольца и длинную петлю поводьев.

- Исходный кандидат № 24 — `Dog_Collar_A_Faded.png`. Один замкнутый ремень ошейника. Нет удил и поводьев.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Удила и уздечка» не найдена.
- Сопоставление с BG3. Dog_Collar_A_Faded.png. Один замкнутый ремень ошейника. Нет удил и поводьев.
- Дополнительные источники. В Mounts of Faerun описана модель, отдельное изображение с подтверждёнными правами не найдено. В Horse riding плоская заливка, у Mulato пиксельные изображения 32×32. В архиве M-Xing Studio Vol. 39 №14 есть уздечка с шипами. LICENSE.txt запрещает распространение с лёгким доступом к исходным изображениям.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Dog_Collar_A_Faded.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:Belts_Unfaded_Icon.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Dog_Collar_Icon.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/27580>), [meng-xing.itch.io · 6](<https://meng-xing.itch.io/familiars-mount-gear-pet-eggs-rpg-icons>), [noattributionicons.com · 7](<https://noattributionicons.com/packs/horse-riding/>), [mulato.itch.io · 8](<https://mulato.itch.io/horse-stable-tack-32>).
- Выбранный файл — [sheet-item-bit-and-bridle.webp](<../../src/assets/mobile-art/sheet-item-bit-and-bridle.webp>). SHA-256 `7463ea9e8dd2c6a3507c161e8cd62b2a2b569c6dd5fbb456f1d7504ca0b4ec0d`.
- PNG перед подготовкой для телефона · SHA-256 `277f2799c2659b9b1f0493b9d4eeffe63df00bf8619b7e31409a3a12f8c4834c`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. An empty horse bridle suspended in its natural shape as a single complete set of equestrian tack. Thick dark chestnut leather headpiece, curved browband, two cheekpieces, noseband, one clearly visible polished steel snaffle bit with two generous silver rings connected by a jointed mouthpiece near the base. The attached reins form a single folded loop to the right. Broad highlights on the worn leather edges and a few brass buckles. No animal, no head, no hands, no hook, no tangle of loose straps. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Фургон · `item:wagon`

**Новая иллюстрация.** Высокий крытый верх и борта отличают фургон от открытой телеги.

- Исходный кандидат № 77 — `Gandrel_Cart_ill.png`. В сцене с повозкой не различить высокий грузовой фургон в рабочем размере.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Фургон» не найдена.
- Сопоставление с BG3. Gandrel_Cart_ill.png. В сцене с повозкой не различить высокий грузовой фургон в рабочем размере.
- Дополнительные источники. В Medieval Cart от Remos видны открытый кузов, груз и оглобли. У Old Wagon от Delapouite есть верх, но рисунок монохромный. Телега Remos открытая.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Gandrel_Cart_ill.png>), [nexusmods.com · 2](<https://www.nexusmods.com/baldursgate3/mods/3125>), [remos.itch.io · 3](<https://remos.itch.io/medieval-cart-isometric-top-down>), [game-icons.net · 4](<https://game-icons.net/1x1/delapouite/old-wagon.html>).
- Выбранный файл — [sheet-item-wagon.webp](<../../src/assets/mobile-art/sheet-item-wagon.webp>). SHA-256 `77455d0d7d9efd811a18bf55c0699cde0ab6de53000528267ac707ba0cffbcc9`.
- PNG перед подготовкой для телефона · SHA-256 `586ee6921dc94429b81c1019efb3282246a6b3eb98bf78b94429a4b7c15f49d8`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. One unhitched covered medieval freight wagon, seen in elevated three-quarter view, front toward lower right. A tall distinctive hooped canopy of weathered warm ivory canvas stretched over three bowed wooden ribs, the open end revealing a dark interior with a small crate. High plank sides of medium oak timber bound with black iron, four sturdy wooden spoked wheels on two axles, short central wooden hitch. Compact rectangular cargo wagon silhouette with the rounded pale canvas arch dominating. No horse, driver, glass windows, decoration, flags, drop shadows, dust or landscape. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Цепь (10 футов) · `item:chain-10-feet`

**Новая иллюстрация.** Крупные железные звенья со сквозными просветами и свободным концом цепи.

- Исходный кандидат № 34 — `Shackled_Condition_Icon.webp`. Показаны руки в кандалах, длина цепи не читается.
- Точное совпадение. Chain of Liberation в BG3 обозначает кольчугу. Отдельный отрезок цепи в проверенных значках не найден.
- Сопоставление с BG3. В Shackled показаны кисти в кандалах. Значок уже используется для кандалов. У Flail видна рукоять оружия, у Mayrinas_Locket преобладает кулон.
- Дополнительные источники. У Lorc по CC BY 3.0 есть плоское изображение волнистых цепей без объёма и стальных бликов. У Plus Utilities — Icons на Nexus запрещено повторное использование файлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/0/08/Shackled_Condition_Icon.webp>), [bg3.wiki · 2](<https://bg3.wiki/w/images/c/c3/Flail_Faded.png>), [bg3.wiki · 3](<https://bg3.wiki/w/images/2/24/Mayrinas_Locket_Icon.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/Chain_of_Liberation>), [game-icons.net · 5](<https://game-icons.net/1x1/lorc/wavy-chains.html>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-chain-10-feet.webp](<../../src/assets/mobile-art/sheet-item-chain-10-feet.webp>). SHA-256 `17175e170763845b756611afa6243579dd0586bce1a4af54095e63e8937abf78`.
- PNG перед подготовкой для телефона · SHA-256 `6cda15e722ca819f060ad1e14a80b9dd8f04c1767408581ac4431e3f015d612a`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single loose length of stout medieval dark iron chain, falling into a compact broad S curve across the square, with two clearly separated free ends. Show about thirteen heavy interlocking oval links, alternating broad open links with edge-on links. Weathered cool steel and subtle warm rust in the creases. Generous transparent holes inside the open links, visibly chunky glinting iron. No cuffs, no lock, no clasps, no jewelry. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Шипы, железные · `item:spike-iron`

**Новая иллюстрация.** Кованое острие и плоская шляпка отличают железный шип от шлямбура с проушиной.

- Исходный кандидат № 74 — `Throwable_Caltrops_Pack_Icon.png`. Связка калтропов вместо отдельных прямых штырей.
- Точное совпадение. У проверенных BG3-иконок с именами spike и caltrops нет одиночного прямого железного штыря.
- Сопоставление с BG3. В Throwable_Caltrops_Pack шипы направлены в разные стороны. У Head_of_a_Broken_Spear отчётливо видны золотое кольцо и перекладина, у Broken_Pike широкое лезвие.
- Дополнительные источники. В описании BG3 Crafting Overhaul отдельного рисунка такого штыря с разрешением на использование не подтверждено. У Plus Utilities — Icons на Nexus запрещено повторное использование файлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/4/4e/Throwable_Caltrops_Pack_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/2/21/Head_of_a_Broken_Spear_Icon.png>), [bg3.wiki · 3](<https://bg3.wiki/w/images/0/06/Broken_Pike_Faded.png>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/17280?BH=1>), [nexusmods.com · 5](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [sheet-item-spike-iron.webp](<../../src/assets/mobile-art/sheet-item-spike-iron.webp>). SHA-256 `a886fe22ffae7ef73d2003d94cf42f6c56a2701f38b79bc6dc9730b9ae0345bd`.
- PNG перед подготовкой для телефона · SHA-256 `197f0fc039ea9a3861b892900e61247415b54130d41b71ce3b4547aacba8fe90`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A single large hand-forged iron spike, like a very thick square-shanked blacksmith nail, diagonal from sharp tapered point at lower-left to a broad thick flattened roughly square hammer-struck head at upper-right. Visibly long straight shaft with four planes catching the light, narrow point, cool iron-gray hammered material with restrained brown wear and bright silver glints. Plain flat solid head, no eyelet, no ring, no rope, no hilt, no threads, no decoration. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Шлюпка · `item:rowboat`

**Новая иллюстрация.** Открытая гребная лодка с поперечными скамьями и парой вёсел.

- Исходный кандидат № 65 — `Background_Sailor_Icon.png`. Нет небольшого корпуса шлюпки и пары вёсел.
- Точное совпадение. В каталоге BG3 из 27 931 файла и предметных рисунках проекта отдельная иконка «Шлюпка» не найдена.
- Сопоставление с BG3. Background_Sailor_Icon.png. Нет небольшого корпуса шлюпки и пары вёсел. В сценах Гейла и гавани корпус судна мелкий или скрыт. На значке перемещения к подлодке стрелка и фигура.
- Дополнительные источники. В Uncharted — Pirates of Faerun предлагаются карты. В Icons: Pirates & Age of Sail пять судов и две лодки требуют покупки. Game-icons предлагает одноцветные символы CC BY 3.0.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/File:Background_Sailor_Icon.png>), [bg3.wiki · 2](<https://bg3.wiki/wiki/File:GaleA3RomSkyBoat.png>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Counting_House_Docks.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Morphic_Pool_Dock.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Teleport_to_Submersible_Icon.webp>), [nexusmods.com · 6](<https://www.nexusmods.com/baldursgate3/mods/3125>), [nexusmods.com · 7](<https://www.nexusmods.com/baldursgate3/mods/24533>), [dgbaumgart.itch.io · 8](<https://dgbaumgart.itch.io/icons-pirates-age-of-sail>), [game-icons.net · 9](<https://game-icons.net/tags/boat.html>).
- Выбранный файл — [sheet-item-rowboat.webp](<../../src/assets/mobile-art/sheet-item-rowboat.webp>). SHA-256 `c13278689a9ee3034bf7c64342720ad788c5cc15a38113166d9cf977e0dfa32d`.
- PNG перед подготовкой для телефона · SHA-256 `1c89aa2b8e7f7aafa0cf9d60f20ea569787b7abfa40d6f0603e6fb7278f0897f`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original high-quality hand-painted fantasy RPG inventory icon, matching the understated realism, proportions, palette and craftsmanship of Baldur's Gate 3 inventory item art for a character sheet. Square composition, real transparent alpha background, no tile, frame, border or ground. One object only. A complete small medieval wooden ROWBOAT for two people. Slightly elevated view into its open, broad oval bowl of a hull, pointed bow at lower left and flat stern transom at upper right, oriented diagonally. Golden honey-oak clinker planks, dark rich walnut seams, two sturdy transverse bench seats, a narrow weathered teal strip around the gunwale. A matched pair of long ash rowing oars attached at the oarlocks, one to each side, their wide paddle-shaped lighter blades extending outward on the opposing diagonal. Make the boat the dominant, large, legible silhouette, readable as an empty open dinghy with two oars. No sails, no mast, no people, no water or waves, no cargo, no landscape or base. Show the complete hull, benches and both oars with all tips inside the square. Mild 3/4 perspective, a compact silhouette filling 88–92% of the square with a small clear margin; show all edges. Stylized realistic game render with hand-painted materials, muted earthy colors, dark cool shadows on the object, a warm upper-left key, cool upper rim, delicate bright silver and ivory edge glints, lower right edge falling into shadow. Strong separation of 3–5 large shapes for legibility at 40 pixels. Fine wear and brushwork at full size. No labels, text, letters, numerals, watermark, external drop shadow, ambient glow or unrelated props.
~~~

</details>

### Шлямбур · `item:piton`

**Аналог BG3.** На рисунке рукояти рычага видны металлический стержень и проушина. Ими шлямбур отличается от железного шипа с плоской шляпкой.

- Исходный кандидат № 61 — `Misc_Needle_Faded.png`. Различима швейная игла с ушком, отсутствует клин шлямбура.
- Точное совпадение. Специального стального шлямбура в указателях BG3 не обнаружено.
- Сопоставление с BG3. У Lever_Handle различимы металлический стержень и крупное круглое ушко. У Misc_Needle слишком тонкая швейная игла.
- Дополнительные источники. В описании набора для ремесла BG3 не подтверждена отдельная иконка шлямбура. У Plus Utilities — Icons на Nexus запрещено повторное использование файлов.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/w/images/0/06/Lever_Handle_Faded.png>), [bg3.wiki · 2](<https://bg3.wiki/w/images/f/f0/Misc_Needle_Faded.png>), [nexusmods.com · 3](<https://www.nexusmods.com/baldursgate3/mods/17280?BH=1>), [nexusmods.com · 4](<https://www.nexusmods.com/baldursgate3/mods/5633>).
- Выбранный файл — [Lever_Handle_Faded.png](<https://bg3.wiki/wiki/File:Lever_Handle_Faded.png>). SHA-256 `7f12aed2d47e442ca74a83e5b032ebd5007f432e1e784795852b0a4a5dd6e78b`.

## Облики друида

### Верблюд · `beast:camel`

**Новая иллюстрация.** Светлый контур выделяет горб и длинную шею верблюда в списке превращений.

- Исходный кандидат № 1 — `Aspect_of_the_Beast_Stallion_Icon.webp`. Виден вздыбленный конь. Нет длинной шеи и горба верблюда.
- Точное совпадение. В индексе BG3 не найдены Camel, Bactrian или Dromedary. В перечне форм друида верблюда нет.
- Сопоставление с BG3. Aspect_of_the_Beast_Stallion_Icon.webp показывает лошадь с короткой шеей, уже обозначающую четыре конские формы. У Portrait_Ox.png видны рога быка.
- Дополнительные источники. У Delapouite в Game-icons.net верблюд с двумя горбами, CC BY 3.0. При 40 px это белый сплошной силуэт. В Druid Wild Shape Overhaul не нашёл готовый знак верблюда.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Stallion_Icon.webp>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Portrait_Ox.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Aspect_of_the_Stallion_Condition_Icon.webp>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Portrait_Deep_Roth%C3%A9.png>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/camel.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/camel.svg>).
- Выбранный файл — [sheet-beast-camel.webp](<../../src/assets/mobile-art/sheet-beast-camel.webp>). SHA-256 `f3404caa9d9b739fb1df362750a010a74563b5aa36a27be3f6f62322d1c02468`.
- PNG перед подготовкой для телефона · SHA-256 `9a5332134ff2a3a4668710bb9642dfed11e30b1b5054a3071c68f35df1367a0a`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. A single Bactrian camel in full body profile striding left, two pronounced tall humps, long S-curved upright neck, narrow camel muzzle, four slim long legs with broad feet, one front knee bent and short dangling tail. Natural animal, no saddle or rider. Keep the tall neck, both humps and long legs exceptionally easy to see. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Гигантская многоножка · `beast:giant-centipede`

**Новая иллюстрация.** Голубой контур повторяет сегменты тела, изгиб усиков и ряды коротких ног.

- Исходный кандидат № 4 — `Giant_Insect_Spider_Icon.webp`. Два паука без вытянутого сегментированного тела многоножки.
- Точное совпадение. По Centipede и Millipede в BG3 нет точного файла. Portrait_Worm.png оказался портретом персонажа.
- Сопоставление с BG3. У Carrion_Crawler_Tentacle_Icon.png изгиб как у многоножки, но нет ни головы с усиками, ни парных ног. На Giant_Insect_Spider_Icon.webp два паука.
- Дополнительные источники. Centipede от Lorc доступна под CC BY 3.0. Мелкие тонкие ноги на белом силуэте и квадратная подложка не совпадают со свечением форм. У FreeGameSprites пиксельный спрайт.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Carrion_Crawler_Tentacle_Icon.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Giant_Insect_Spider_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Worm.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Astral_Tadpole_Faded.png>), [freegamesprites.com · 7](<https://freegamesprites.com/en/assets/giant-centipede>), [mod.io · 8](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 9](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 10](<https://game-icons.net/1x1/lorc/centipede.html>), [github.com · 11](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/lorc/centipede.svg>).
- Выбранный файл — [sheet-beast-giant-centipede.webp](<../../src/assets/mobile-art/sheet-beast-giant-centipede.webp>). SHA-256 `1503551d7917070e69a5a7c67876f167f9eed23a94516b2bb545109e6d4e0ae4`.
- PNG перед подготовкой для телефона · SHA-256 `02e03a3e88089d5e9760500359266edad35baf3d482d6bff659a3f7f70fd924b`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. A single giant venomous centipede in top view, its long tapering, jointed body bent into a deep sweeping S from upper left to lower right. A fierce broad head, paired curved venom pincers and two slender antennae. Show a clear rhythmic double row of widely spaced, angular legs along both sides of its 9 large segments, two rear tail prongs. Keep separation between adjacent legs and between the curves of the body for readability at 40 pixels. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Гигантская ящерица · `beast:giant-lizard`

**Аналог BG3.** Голова алиорама с красным гребнем напоминает крупную зубастую ящерицу. У малого облика синий гребень.

- Исходный кандидат № 7 — `Wild_Shape_Dilophosaurus_Icon.webp`. Двуногий динозавр с гребнями. Нет четырёхногой ящерицы.
- Точное совпадение. У отдельной формы Giant Lizard нет изображения BG3. Portrait_Salamander.png показывает женщину, а не животное.
- Сопоставление с BG3. В Portrait_Chult_Alioramus.png видны красный гребень, раскрытая пасть и сильная шея крупной рептилии. Wild_Shape_Dilophosaurus_Icon.webp слишком явно показывает динозавра на двух ногах.
- Дополнительные источники. В Circle of the Claw упоминается Alioramus. У Forgotten Adventures в наборе 56 есть Giant Riding Lizard, встраивание фишки в программу требует иных условий.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Chult_Alioramus.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Portrait_Salamander.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Wild_Shape_Dilophosaurus_Icon.webp>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Portrait_Dilophosaurus.png>), [forgotten-adventures.net · 7](<https://www.forgotten-adventures.net/product/tokens/creatures/creature-tokens-pack-56/>), [forgotten-adventures.net · 8](<https://www.forgotten-adventures.net/info/>), [mod.io · 9](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 10](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 11](<https://game-icons.net/1x1/lorc/lizard-tongue.html>), [github.com · 12](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/lorc/lizard-tongue.svg>).
- Выбранный файл — [Portrait_Chult_Alioramus.png](<https://bg3.wiki/wiki/File:Portrait_Chult_Alioramus.png>). SHA-256 `a4976aa0ddd7067a65b7c5bce4ee1a5665d35b25814a34e85d98e50ab1340245`.

### Гигантский гриф · `beast:giant-vulture`

**Аналог BG3.** У древнего гигантского орла на портрете ясно видны тяжёлый загнутый клюв и выступающая шея. У обычного грифа светлый контур.

- Исходный кандидат № 9 — `Aspect_of_the_Beast_Eagle_Icon.webp`. Видны расправленные крылья орла. Нет характерной голой шеи стервятника.
- Точное совпадение. Имен Giant Vulture, Condor и Buzzard в проверенных файлах нет. Среди птиц BG3 есть гигантские орлы.
- Сопоставление с BG3. В Portrait_Ancient_Giant_Eagle.png на 40 px видны крупный загнутый клюв, согнутая шея и мощные приподнятые крылья. Шея оперена, это орёл.
- Дополнительные источники. Приоритет отдан портрету BG3. Condor Emblem от Lorc — симметричный геральдический знак.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Ancient_Giant_Eagle.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Fly_Giant_Eagle_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Eagle_Icon.webp>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Portrait_Hook_Horror_(creature).png>), [bg3.wiki · 7](<https://bg3.wiki/wiki/File:Portrait_Giant_Eagle_(creature).png>), [mod.io · 8](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 9](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 10](<https://game-icons.net/1x1/lorc/condor-emblem.html>), [github.com · 11](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/lorc/condor-emblem.svg>).
- Выбранный файл — [Portrait_Ancient_Giant_Eagle.png](<https://bg3.wiki/wiki/File:Portrait_Ancient_Giant_Eagle.png>). SHA-256 `5cd1f323e9fe330bd31ef230214d82c0e1edf7dd42a97643b2909964fc53ad9a`.

### Гигантский козёл · `beast:giant-goat`

**Аналог BG3.** Силуэт глубинного ротэ передаёт массивную фигуру крупного рогатого зверя. У обычного козла более узкая морда и длинная бородка.

- Исходный кандидат № 6 — `Wild_Shape_Deep_Rothé_Icon.webp`. Горбатый бык с широкой мордой. Не видно бороды и загнутых назад козлиных рогов.
- Точное совпадение. Доступный предмет Tableau_of_Ibex_and_Rose_Faded.png показывает картину в раме. Файла гигантского козла в списке Wild Shape нет.
- Сопоставление с BG3. В Wild_Shape_Deep_Rothé_Icon.webp хорошо видны пара длинных рогов, бородка, могучая шея. Голова тяжелее козлиной, за спиной выделяется горб.
- Дополнительные источники. Приоритет отдан знаку BG3. Ram Profile от Delapouite — белая голова барана со спиральным рогом.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Wild_Shape_Deep_Roth%C3%A9_Icon.webp>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Tableau_of_Ibex_and_Rose_Faded.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Elder_Roth%C3%A9.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Ram_Icon.webp>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/ram-profile.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/ram-profile.svg>).
- Выбранный файл — [Wild_Shape_Deep_Rothé_Icon.webp](<https://bg3.wiki/wiki/File:Wild_Shape_Deep_Roth%C3%A9_Icon.webp>). SHA-256 `3d1ff5fe32de71ecd861925e903648c8585069dee795ebe6ab38235d441620ba`.

### Гигантский морской конёк · `beast:giant-sea-horse`

**Новая иллюстрация.** Крупный гребень, костные пластины и тугая спираль хвоста отличают гигантский облик.

- Исходный кандидат № 8 — `FOOD_Fish_B_Faded.png`. Обычная рыба с раздвоенным хвостом. Нет изогнутой шеи и свёрнутого хвоста конька.
- Точное совпадение. Имена Seahorse, Sea Horse и Hippocamp отсутствуют в проверенном списке BG3.
- Сопоставление с BG3. FOOD_Fish_A_Faded.png и FOOD_Fish_C_Faded.png — рыбы без трубчатого рыла и завитка хвоста. У огненной змеи нет плавников.
- Дополнительные источники. В Game-icons.net нашёл один Seahorse от Delapouite, CC BY 3.0. При повторе для гиганта получились бы одинаковые белые силуэты обоих коньков.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:FOOD_Fish_A_Faded.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:FOOD_Fish_C_Faded.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:FOOD_Fish_B_Faded.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Fangs_of_the_Fire_Snake_Icon.webp>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/seahorse.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/seahorse.svg>).
- Выбранный файл — [sheet-beast-giant-sea-horse.webp](<../../src/assets/mobile-art/sheet-beast-giant-sea-horse.webp>). SHA-256 `86dbf9ccc55ef7b71d86c2c962e050911b457c543c722dd686628475b2ee689f`.
- PNG перед подготовкой для телефона · SHA-256 `c8f5b11e2470870fcd7a96784b96cdfa2b8d0978425bcff6220e913a639e6283`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. A massive giant seahorse in upright side profile looking LEFT, with a pronounced pointed crown, a bold serrated bony ridge on its arched neck, an elongated tubular horse-like snout, thick, strong, armor-plated belly and tapering segmented tail wrapped into a single tight curled spiral at its base. A small fin projects from its back. Keep all shapes broad and distinct, only a few interior marks and lots of transparent negative space. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Гигантский огненный жук · `beast:giant-fire-beetle`

**Новая иллюстрация.** Твёрдые надкрылья и пара светящихся желёз у головы отличают жука от других насекомых.

- Исходный кандидат № 5 — `Insect_Plague_Icon.webp`. Крылатый рой без надкрылий и светящихся желёз жука.
- Точное совпадение. В подборке BG3 нет жука со светящимися железами. Найден только предмет Scarab of Protection.
- Сопоставление с BG3. У Scarab_of_Protection_Faded.png на 40 px доминируют цепочка и кулон. Этот файл уже обозначает амулет. Class_Ranger_Swarmkeeper_Hotbar_Icon.png показывает пчелу.
- Дополнительные источники. Flying Beetle у Delapouite доступен под CC BY 3.0. Его раскрытые крылья не передают светящиеся железы. Mistcharter предлагает отдельные игровые фишки, разрешение на поставку в приложении не подтверждено.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Class_Ranger_Swarmkeeper_Hotbar_Icon.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Scarab_of_Protection_Faded.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Insect_Plague_Icon.webp>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Class_Ranger_Swarmkeeper_Badge_Icon.png>), [bg3.wiki · 7](<https://bg3.wiki/wiki/File:Flurry_of_Moths_Icon.webp>), [mistchartermaps.com · 8](<https://mistchartermaps.com/products/giant-fire-beetle-tokens>), [mod.io · 9](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 10](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 11](<https://game-icons.net/1x1/delapouite/flying-beetle.html>), [github.com · 12](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/flying-beetle.svg>).
- Выбранный файл — [sheet-beast-giant-fire-beetle.webp](<../../src/assets/mobile-art/sheet-beast-giant-fire-beetle.webp>). SHA-256 `c606844cdf48812cfd11d54b24fd17502769ba60b88fc44db5ddd5f9d1f221d2`.
- PNG перед подготовкой для телефона · SHA-256 `46b0d6ea5ae3d6f2af035e27012f38e00ba7e1ef9c8ab2a6333fa07e407acc92`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. A giant fire beetle viewed from above, tilted slightly towards the upper left. Its compact oval wing cases lie closed with a single clear central seam. Short curved mandibles, two short antennae and six angular legs, three on each side. Two bright white-blue luminous oval glands flanking its small head are the brightest accents, like its living lanterns. No flames, no necklace, no objects around the insect, no additional colors. Keep large interior areas transparent. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Гриф · `beast:vulture`

**Новая иллюстрация.** Голая шея с воротником перьев и загнутый клюв. У гигантского грифа цветной портрет.

- Исходный кандидат № 21 — `Aspect_of_the_Beast_Eagle_Icon.webp`. Видны расправленные крылья орла. Нет характерной голой шеи стервятника.
- Точное совпадение. В списке птиц BG3 и среди файлов с названиями Vulture, Condor и Buzzard нет грифа.
- Сопоставление с BG3. Portrait_Giant_Eagle_(creature).png на 40 px почти дублирует выбранный для гигантского грифа Portrait_Ancient_Giant_Eagle.png. У Portrait_Raven.png прямой вороний клюв.
- Дополнительные источники. Vulture от Lorc под CC BY 3.0 — белый силуэт сидящей птицы. При малом размере плохо видны изгиб голой шеи и воротник перьев.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Ancient_Giant_Eagle.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Portrait_Giant_Eagle_(creature).png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Raven.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Eagle_Icon.webp>), [bg3.wiki · 7](<https://bg3.wiki/wiki/File:Portrait_Hook_Horror_(creature).png>), [mod.io · 8](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 9](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 10](<https://game-icons.net/1x1/lorc/vulture.html>), [github.com · 11](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/lorc/vulture.svg>).
- Выбранный файл — [sheet-beast-vulture.webp](<../../src/assets/mobile-art/sheet-beast-vulture.webp>). SHA-256 `6defad309a757d5edc19591f508327aaf8b8ad5a738edb4afab782b9d280a7ca`.
- PNG перед подготовкой для телефона · SHA-256 `e0c4836efb7d2377ce69716c8064ddd24c14dcded1a352e6ecce8187084beabf`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. The profile of a single vulture head and upper shoulders facing RIGHT. Emphasize a large downturned hooked scavenger beak, smooth bald narrow head with a tiny stern eye, unmistakable elongated bare neck hunched into a deep curved S above a bold ruff of pointed collar feathers, one line hinting at a folded wing. Distinctive vulture posture with the head projecting far forward and down. Keep it a sparse luminous outline with mostly transparent open areas. No spread wings, crest, skull or prey. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Козёл · `beast:goat`

**Новая иллюстрация.** Узкая морда, загнутые назад рога и бородка отличают козла от крупного рогатого облика.

- Исходный кандидат № 10 — `Portrait_Sheep.png`. У овцы шерстяное руно. Не видно козлиных рогов и бороды.
- Точное совпадение. Иконки отдельного козла в BG3 нет. На Tableau_of_Ibex_and_Rose_Unfaded.png животное едва видно внутри рамы.
- Сопоставление с BG3. Portrait_Sheep.png показывает крупное руно, короткие уши и морду без рогов. Роте уже выбран для гигантской формы.
- Дополнительные источники. У Skoll есть Goat под CC BY 3.0. Видны козлиные рога и борода, но знак выполнен сплошной белой заливкой без голубой линии.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Sheep.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Tableau_of_Ibex_and_Rose_Unfaded.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Deep_Roth%C3%A9.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Ram_Icon.webp>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/skoll/goat.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/skoll/goat.svg>).
- Выбранный файл — [sheet-beast-goat.webp](<../../src/assets/mobile-art/sheet-beast-goat.webp>). SHA-256 `797cdbcf6eabab2e15f775e20a04ef8be52ad36e8f3192ac303df56816ccee74`.
- PNG перед подготовкой для телефона · SHA-256 `89ae0f4872ed0e7fade42ed0cd22fc7793e393b37c56bd62cf767e9b4d260f9a`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. The slim angular head and upper neck of an adult wild billy goat looking right in three quarter profile. Two long separate gently backward sweeping tapering horns, narrow long muzzle, pointed ears angled sideways and a distinctive little tufted beard under the chin. Thin blue contour, only a few expressive accents, dark transparent face. No coiled ram horns, no wool and no shoulders. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Косатка · `beast:killer-whale`

**Новая иллюстрация.** Высокий спинной плавник и светлое пятно у глаза отличают косатку от акулы.

- Исходный кандидат № 11 — `Bulette_Bite_Icon.webp`. Треугольные зубы используются для акулы. Нет белых пятен и высокого спинного плавника косатки.
- Точное совпадение. В BG3 найдена приправа с названием Whalebone, изображений Orca или Killer Whale в индексе нет.
- Сопоставление с BG3. ALCH_Whalebone_Spiced_Faded.png показывает сосуд. FOOD_Fish_AA_Faded.png изображает рыбу с вертикальным хвостовым плавником. Bulette_Bite_Icon.webp закреплён за акулами.
- Дополнительные источники. У Delapouite изображён кашалот с фонтаном. В SVG Repo есть Orca 232739 с отметкой CC0. Это самостоятельная векторная пиктограмма без светового контура природных форм BG3.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:ALCH_Whalebone_Spiced_Faded.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Bulette_Bite_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:FOOD_Fish_AA_Faded.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Portrait_Bulette_(creature).png>), [svgrepo.com · 7](<https://www.svgrepo.com/svg/232739/orca>), [mod.io · 8](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 9](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 10](<https://game-icons.net/1x1/delapouite/sperm-whale.html>), [github.com · 11](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/sperm-whale.svg>).
- Выбранный файл — [sheet-beast-killer-whale.webp](<../../src/assets/mobile-art/sheet-beast-killer-whale.webp>). SHA-256 `08f3b40833381f3d466769e5a850d746c25c18398f3356bd769a9eb2887ce8ea`.
- PNG перед подготовкой для телефона · SHA-256 `364373a23da3f9694b8bfb2ec0c0e7aaa47c83632f12dddc43c3c2fb50ac7f28`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. A single killer whale, the orca, swimming up toward the upper left in a graceful curved side view. Its blunt rounded head has a small glowing almond-shaped white eye patch and a swept white belly patch, very tall triangular dorsal fin, broad paddle flipper and distinct horizontal pair of flukes with a notch. Keep the dark body transparent except for luminous outline and defining patches. No water, extra splashes, gills, teeth or spray. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Кровопийца · `beast:stirge`

**Новая иллюстрация.** Крылатый кровосос с длинным тонким хоботком и когтистыми лапками.

- Исходный кандидат № 19 — `Insect_Plague_Icon.webp`. Нет длинного хоботка, крыльев летучей мыши и цепких ног кровососа.
- Точное совпадение. В BG3 нет существа Stirge. По словам Wasp и Worm найдены портреты персонажей.
- Сопоставление с BG3. Portrait_Bat_(creature).png уже обозначает гигантскую летучую мышь. У Portrait_Winged_Horror.png и знака мотыльков нет длинного хоботка и цепких ног кровососа.
- Дополнительные источники. У Mistcharter есть фишки Stirge 250 × 250. Подтверждения права включить их в приложение не нашёл. У Swamp Bat из Game-icons.net хоботок отсутствует.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Bat_(creature).png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Portrait_Winged_Horror.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Insect_Plague_Icon.webp>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Flurry_of_Moths_Icon.webp>), [mistchartermaps.com · 7](<https://mistchartermaps.com/products/stirge-tokens>), [mod.io · 8](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 9](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 10](<https://game-icons.net/1x1/delapouite/swamp-bat.html>), [github.com · 11](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/swamp-bat.svg>).
- Выбранный файл — [sheet-beast-stirge.webp](<../../src/assets/mobile-art/sheet-beast-stirge.webp>). SHA-256 `597440d3c4dc5cf27971b7f1d423fb7de1971e9ad2afbb2c61b9444d165e6baf`.
- PNG перед подготовкой для телефона · SHA-256 `4930a1d0121d2859e9151a9bea89f8ee16e241c9ae8c76c6b1bc125706ad5095`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. One stirge, an airborne fantasy bloodsucking creature combining a mosquito body and bat wings, diving diagonally left. Long straight pointed needle proboscis projecting down-left from the insect head, clearly visible in a wide empty gap. Slender tapered segmented abdomen pointing right, paired bent gripping legs beneath, two large batlike leathery wings raised like sails with scalloped edges. Separate the pointed proboscis, limbs and wing tips for clarity. No blood, no victim, no bat ears. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Лев · `beast:lion`

**Новая иллюстрация.** Широкая морда в обрамлении густой гривы отличает льва от тигра.

- Исходный кандидат № 12 — `Aspect_of_the_Beast_Tiger_Icon.webp`. Различимы полосы тигра. Нет гривы и характерного силуэта льва.
- Точное совпадение. Поиск Lion, Lioness и Leonine в BG3 привёл к одежде Lionheart и именам персонажей. Отдельного льва среди зверей нет.
- Сопоставление с BG3. Rage_Tiger_Heart_Icon.webp показывает полосы тигра и уже обозначает его тотем. У Portrait_Panther.png нет гривы, а кошачьи формы уже представлены отдельно.
- Дополнительные источники. В Game-icons.net есть Lion от Lorc. У него плоская геометрическая грива. Guardian Lion из пакета Forgotten Adventures 56 нельзя включить в приложение на общих условиях набора.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Panther.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Rage_Tiger_Heart_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Tiger_Icon.webp>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Displacer_Beast_Shape_Icon.webp>), [forgotten-adventures.net · 7](<https://www.forgotten-adventures.net/product/tokens/creatures/creature-tokens-pack-56/>), [forgotten-adventures.net · 8](<https://www.forgotten-adventures.net/info/>), [mod.io · 9](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 10](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 11](<https://game-icons.net/1x1/lorc/lion.html>), [github.com · 12](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/lorc/lion.svg>).
- Выбранный файл — [sheet-beast-lion.webp](<../../src/assets/mobile-art/sheet-beast-lion.webp>). SHA-256 `a5e3acfeedbcaa2ce9c26cb2de0654b9a6c32dacd013e1dfeb84f15ca1b89296`.
- PNG перед подготовкой для телефона · SHA-256 `fe392c7d54117e0b986c5b3a384386414c98e22e51271febe278126148335bf6`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. A single adult male lion’s head in proud, severe profile facing to the left. The broad rounded muzzle and nose and small rounded ear are framed by a very full majestic pointed mane sweeping back and down in five large flame-like locks, simple angular silhouette tapering below chin. No shoulders, stripes, fangs or crown. Keep the lion recognizably a lion even at 40 pixels, leave negative space between bright strokes. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Летающая змея · `beast:flying-snake`

**Новая иллюстрация.** Изогнутое тело змеи с расправленными крыльями и свободным хвостом.

- Исходный кандидат № 3 — `Portrait_Snake.png`. Портрет обычной змеи без крыльев. Уже обозначает наземную змею.
- Точное совпадение. Отдельного существа Flying Snake, Winged Snake или Couatl в просмотренных файлах нет. У Portrait_Snake.png нет крыльев.
- Сопоставление с BG3. В Black_Fist_Enforcers_Icon.webp различим знак Жентарима. На 40 px видны крылья и остриё, но плохо читается голова змеи. У Fangs_of_the_Fire_Snake_Icon.webp нет крыльев.
- Дополнительные источники. В наборе Forgotten Adventures 56 есть Flying Snake. Условия исключают встраивание таких токенов в программу без отдельного разрешения. Snake Totem от Lorc изображает один змеиный тотем без крыльев.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Black_Fist_Enforcers_Icon.webp>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Fangs_of_the_Fire_Snake_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Snake.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Portrait_Winged_Horror.png>), [bg3.wiki · 7](<https://bg3.wiki/wiki/Black_Fist_Enforcers>), [forgotten-adventures.net · 8](<https://www.forgotten-adventures.net/product/tokens/creatures/creature-tokens-pack-56/>), [forgotten-adventures.net · 9](<https://www.forgotten-adventures.net/info/>), [mod.io · 10](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 11](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 12](<https://game-icons.net/1x1/lorc/snake-totem.html>), [github.com · 13](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/lorc/snake-totem.svg>).
- Выбранный файл — [sheet-beast-flying-snake.webp](<../../src/assets/mobile-art/sheet-beast-flying-snake.webp>). SHA-256 `79fe44db0e133a420f6e740db0758fdaf1c30d9062e606bc40ebf8908709e67d`.
- PNG перед подготовкой для телефона · SHA-256 `2fcbb65205cc0d94be85f8785b42b5a44ef7ddf3455d51d3cd50a2921b312fc6`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. One flying serpent with an S-shaped long snake body trailing down to a tapered tail, distinct small viper head looking left, one pair of broad upward spread feathered wings growing directly from the upper body. Let the head project clearly to the left above the shoulders. No legs, limbs, arms, ears or horns. Thin flowing elegant serpentine anatomy with generous gaps between coils. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Мамонт · `beast:mammoth`

**Новая иллюстрация.** Загнутые бивни, хобот и косматая шерсть выделены светлым контуром.

- Исходный кандидат № 14 — `Tusk_Attack_Icon.webp`. Два коротких клыка. Нет закрученных бивней, хобота и шерсти мамонта.
- Точное совпадение. По Mammoth и Mastodon в проверенном индексе BG3 нет файла.
- Сопоставление с BG3. Portrait_Valeria.png уже используется для слона. У холлифанта нет густой шерсти и загнутых вверх бивней. Tusk_Attack_Icon.webp показывает клыки.
- Дополнительные источники. У Delapouite есть Mammoth, CC BY 3.0. Белая заливка скрывает очертания шерсти, общие с формами BG3 голубые линии отсутствуют.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Valeria.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Tusk_Attack_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Elder_Roth%C3%A9.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Gore_Deep_Roth%C3%A9_Icon.webp>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/mammoth.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/mammoth.svg>).
- Выбранный файл — [sheet-beast-mammoth.webp](<../../src/assets/mobile-art/sheet-beast-mammoth.webp>). SHA-256 `b404197d1a72e020760c16474e9bca7cc5ecdbf2f50b22de6cfb7c48d3443782`.
- PNG перед подготовкой для телефона · SHA-256 `9d79ea02b2b032a563184a6fedc187338279aa5d268d08e582755f0e081199b9`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. One woolly mammoth head and high shoulder in three-quarter profile facing left. Huge arched tusks extending forward, each turning upward in a dramatic sweeping curl. One long trunk dropping between them with the tip curled inward, small furry ear and shaggy domed head. Suggest fur with only three sharp tufts. Silhouette centered with both ivory tusks and trunk fully visible and separated at tiny size, no legs or props. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Морской конёк · `beast:sea-horse`

**Новая иллюстрация.** Длинное рыло и свободный завиток хвоста у малого конька. У гигантского облика крупный гребень.

- Исходный кандидат № 18 — `FOOD_Fish_B_Faded.png`. Обычная рыба с раздвоенным хвостом. Нет изогнутой шеи и свёрнутого хвоста конька.
- Точное совпадение. В списках зверей и файлов BG3 нет Sea Horse, Seahorse или Hippocamp.
- Сопоставление с BG3. FOOD_Fish_B_Faded.png уже используется для пираньи. У FOOD_Fish_C_Faded.png нет короны на голове и свёрнутого хвоста. У головастика нет трубчатого рыла.
- Дополнительные источники. Seahorse от Delapouite под CC BY 3.0 — один белый силуэт. Ни светового контура, ни различимых по размеру вариантов конька в наборе нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:FOOD_Fish_B_Faded.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:FOOD_Fish_C_Faded.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:FOOD_Fish_AA_Faded.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Astral_Tadpole_Faded.png>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/seahorse.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/seahorse.svg>).
- Выбранный файл — [sheet-beast-sea-horse.webp](<../../src/assets/mobile-art/sheet-beast-sea-horse.webp>). SHA-256 `41e6ba7e5ed953b6a012109567cc40bcf620ab3fea2e8dbbe94697cdf225468c`.
- PNG перед подготовкой для телефона · SHA-256 `e390e720762226c8e242f6eff6da9122d652cfb52df73ef87774bf1fab3dfc85`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. A single delicate ordinary seahorse in upright side profile facing the RIGHT edge of the image. Its long tubular snout extends horizontally to the RIGHT. Simple rounded head with a tiny soft crown, small fin, smooth S-shaped neck, slim rounded belly and a long graceful tapering tail curving upwards in one loose open curl. Light and natural with generous translucent negative spaces, few marks, no dorsal spikes, no armour plates, no bubbles or seaweed. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Мул · `beast:mule`

**Новая иллюстрация.** Длинные уши и вытянутая морда мула в списке превращений.

- Исходный кандидат № 15 — `Aspect_of_the_Beast_Stallion_Icon.webp`. У коня короткие уши. Нет признаков мула или вьючной поклажи.
- Точное совпадение. В BG3 не найдено отдельного Mule, Donkey, Hinny или Pack Horse.
- Сопоставление с BG3. Оба варианта иконки Stallion дают вздыбленного коня с короткими ушами. Обычный вариант уже обозначает четыре формы лошадей. У Portrait_Ox.png рога быка.
- Дополнительные источники. Donkey от Skoll, CC BY 3.0, передаёт ослиную голову белым силуэтом. В перечне 4239 SVG Game-icons.net отдельного мула нет.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Ox.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Stallion_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Aspect_of_the_Stallion_Condition_Icon.webp>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Elk_Icon.webp>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/skoll/donkey.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/skoll/donkey.svg>).
- Выбранный файл — [sheet-beast-mule.webp](<../../src/assets/mobile-art/sheet-beast-mule.webp>). SHA-256 `27baf819338d3f60d6e1c64cbba24d800aca1d3bfbf707d220db081cd871da53`.
- PNG перед подготовкой для телефона · SHA-256 `7fdfd7f63b3cdd7e54dd91e4a9a0cc73ac407a4c6aa133bbf83bf03c8867ca46`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. The head and neck of a single sturdy pack mule looking right in profile. Its unmistakable two long erect donkey-like ears splay apart near the top, with an upright short cropped mane down the back of its neck and a strong horse-like long face with a blunt rounded muzzle. Use a few fine decisive angular icy outline marks. No rider, no bridle, no horns, no beard. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Носорог · `beast:rhinoceros`

**Аналог BG3.** Знак разбега ротэ напоминает силуэт атакующего носорога. Рог на рисунке расположен выше носа.

- Исходный кандидат № 17 — `Wild_Shape_Deep_Rothé_Icon.webp`. У быка рога по обеим сторонам лба. Нет крупного рога на носу.
- Точное совпадение. В BG3 нет отдельного изображения Rhinoceros. Unicorn Horn — самостоятельный предмет.
- Сопоставление с BG3. В Charge_Deep_Rothé_Icon.webp голова направлена влево, в профиль выделяется один мощный рог и видна тяжёлая шея. У Wild_Shape_Deep_Rothé_Icon.webp различимы оба боковых рога.
- Дополнительные источники. В Game-icons.net есть Rhinoceros Horn от Delapouite. Для этого движения есть более ранний кандидат из BG3.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Charge_Deep_Roth%C3%A9_Icon.webp>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Wild_Shape_Deep_Roth%C3%A9_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Bulette_(creature).png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Portrait_Hellsboar.png>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/rhinoceros-horn.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/rhinoceros-horn.svg>).
- Выбранный файл — [Charge_Deep_Rothé_Icon.webp](<https://bg3.wiki/wiki/File:Charge_Deep_Roth%C3%A9_Icon.webp>). SHA-256 `317685017db65edb86e68e4394d8fc0c4572f97ae8480a619002d5b439230c35`.

### Плезиозавр · `beast:plesiosaurus`

**Новая иллюстрация.** Маленькая голова, длинная изогнутая шея и ласты плезиозавра.

- Исходный кандидат № 16 — `Wild_Shape_Dilophosaurus_Icon.webp`. Динозавр на двух лапах без ласт и длинной шеи плезиозавра.
- Точное совпадение. По Plesiosaurus, Elasmosaurus и Sea Serpent в BG3 подходящего файла нет.
- Сопоставление с BG3. Portrait_Chult_Alioramus_Colossa.png передаёт голову ящера без длинной шеи, а у Wild_Shape_Dilophosaurus_Icon.webp ноги сухопутного динозавра.
- Дополнительные источники. Plesiosaurus от Delapouite под CC BY 3.0 показан белым силуэтом с прямой линией воды, без детализации световым контуром. В изученных модах BG3 такого облика не нашёл.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Chult_Alioramus_Colossa.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Wild_Shape_Dilophosaurus_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Snake.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Portrait_Dilophosaurus.png>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/plesiosaurus.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/plesiosaurus.svg>).
- Выбранный файл — [sheet-beast-plesiosaurus.webp](<../../src/assets/mobile-art/sheet-beast-plesiosaurus.webp>). SHA-256 `bd8951bbf26b88ab8c7306ac9fdd206935e854d36954aedd37c221009c5171dd`.
- PNG перед подготовкой для телефона · SHA-256 `b83ddabefae0cf963b7ae7e47b91cd77cb48e2440df6a53fd48f1a14c1fc085d`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. One swimming plesiosaurus in full three-quarter side view angled across the square. A small blunt reptile head at the upper left, very long graceful curved neck rising like a swan from a compact rounded body, two broad paired front flippers and two paired hind flippers like large paddles and a short tapered pointed tail projecting right. Entire creature, four flippers, no legs, no shell, no water or waves. Make neck and the gaps between flippers especially clear at tiny scale. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Слон · `beast:elephant`

**Аналог BG3.** Хобот и большие уши на портрете Валерии обозначают тот же вид, что и в списке животных. Это голлифант из BG3.

- Исходный кандидат № 2 — `Tusk_Attack_Icon.webp`. Есть два клыка, но нет хобота, ушей и силуэта слона.
- Точное совпадение. Отдельного слона в списке зверей нет. Валерия принадлежит к холлифантам, это другая форма.
- Сопоставление с BG3. В Portrait_Valeria.png на 40 px отчётливо видны уши, хобот и бивни. Tusk_Attack_Icon.webp показывает только пасть с клыками.
- Дополнительные источники. Выбран более ранний вариант из BG3. У Delapouite есть Elephant, но плоский силуэт теряет детализацию морды.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Valeria.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Tusk_Attack_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Tusk.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Valeria_Model.png>), [bg3.wiki · 7](<https://bg3.wiki/wiki/Valeria>), [mod.io · 8](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 9](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 10](<https://game-icons.net/1x1/delapouite/elephant.html>), [github.com · 11](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/elephant.svg>).
- Выбранный файл — [Portrait_Valeria.png](<https://bg3.wiki/wiki/File:Portrait_Valeria.png>). SHA-256 `cd35071ffdf2b13dfd13032e258a0941da4d001384195af56f9bc0e1c212b678`.

### Трицератопс · `beast:triceratops`

**Новая иллюстрация.** Два длинных рога над глазами, небольшой носовой рог и широкий костяной воротник.

- Исходный кандидат № 20 — `Wild_Shape_Dilophosaurus_Icon.webp`. Двуногий динозавр с гребнями. Нет трёх рогов и костного воротника.
- Точное совпадение. По Triceratops, Ceratops и Styracosaurus в просмотренном индексе BG3 совпадений нет.
- Сопоставление с BG3. У Portrait_Chult_Alioramus_Colossa.png нет воротника и трёх рогов, Portrait_Hellsboar.png явно показывает клыкастого кабана.
- Дополнительные источники. Triceratops Head от Delapouite под CC BY 3.0 — белая заполненная пиктограмма. У проверенных модов форм друида нет готового знака с таким воротником и тремя рогами.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Chult_Alioramus_Colossa.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Portrait_Hellsboar.png>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Wild_Shape_Dilophosaurus_Icon.webp>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Portrait_Deep_Roth%C3%A9.png>), [mod.io · 7](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 8](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 9](<https://game-icons.net/1x1/delapouite/triceratops-head.html>), [github.com · 10](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite/triceratops-head.svg>).
- Выбранный файл — [sheet-beast-triceratops.webp](<../../src/assets/mobile-art/sheet-beast-triceratops.webp>). SHA-256 `6becb6b53b23a53404848eaff4f102b98e1561bdd6237b0e9304ee8d5e98d1c2`.
- PNG перед подготовкой для телефона · SHA-256 `bf7aa8ff93c1a5a49c3e4592741ba4675f7fecc557d13e47ab2749bf681fc67b`.

<details><summary>Исходный запрос для иллюстрации</summary>

~~~text
Create a single original magical Wild Shape action icon for a D&D phone sheet, matching Baldur's Gate 3's ethereal pale icy blue Wild Shape icons. A triceratops dinosaur head in left-facing three quarter view. Emphasize exactly THREE clearly distinguishable horns: two long swept-forward brow horns rising from just above the eyes, their tips visibly separated, plus a single short horn on the front of the nose. Wide, unmistakable scalloped bony neck frill, beaklike snout. Compact angular ceremonial silhouette but real dinosaur anatomy, sparse facial strokes. No additional horns, ears, body, feet or teeth. On fully transparent alpha, no square, no frame. Graphic luminous thin-to-medium beveled strokes of silver-white icy cyan light, vivid core #e5f7ff with a tight desaturated blue halo #70aaca, clear striking contour and 5–10 decisive interior marks defining its anatomy. The rest of the silhouette is dark transparent negative space. Simple bold graceful graphic design, handcrafted and slightly angular, recognizable as a tiny 40 px symbol with clean outlines. 3/4 or profile, centered, fully within square with 7% margins, fills width or height. No text, no pictorial background, no scenery, no letters or numbers, no circles or frame, no badge, no ground, no stars, no 3D fur, no gradients inside, no detailed illustration, no mascot.
~~~

</details>

### Ящерица · `beast:lizard`

**Аналог BG3.** Профиль алиорама с синим гребнем передаёт силуэт ящерицы. У гигантского облика красный гребень.

- Исходный кандидат № 13 — `Aspect_of_the_Beast_Crocodile_Icon.webp`. Длинная пасть и спинные щитки уже обозначают крокодила.
- Точное совпадение. В списке существ BG3 нет обычной ящерицы. Salamander и Portrait_Salamander.png относятся к персонажу.
- Сопоставление с BG3. Portrait_Chult_Alioramus_4.png передаёт вытянутую чешуйчатую голову ящера. У Aspect_of_the_Beast_Crocodile_Icon.webp длинная крокодилья пасть.
- Дополнительные источники. Приоритет отдан BG3. Gecko от Lorc — белая фигура вид сверху, в наборе нет второй версии для гигантской формы.
- Материалы поиска — [bg3.wiki · 1](<https://bg3.wiki/wiki/Wild_Shape>), [bg3.wiki · 2](<https://bg3.wiki/wiki/Beasts>), [bg3.wiki · 3](<https://bg3.wiki/wiki/File:Portrait_Chult_Alioramus_4.png>), [bg3.wiki · 4](<https://bg3.wiki/wiki/File:Aspect_of_the_Beast_Crocodile_Icon.webp>), [bg3.wiki · 5](<https://bg3.wiki/wiki/File:Portrait_Salamander.png>), [bg3.wiki · 6](<https://bg3.wiki/wiki/File:Salamander_Model.png>), [bg3.wiki · 7](<https://bg3.wiki/wiki/File:Find_Familiar_Frog_Icon.webp>), [mod.io · 8](<https://mod.io/g/baldursgate3/m/circle-of-the-claw>), [nexusmods.com · 9](<https://www.nexusmods.com/baldursgate3/mods/1148>), [game-icons.net · 10](<https://game-icons.net/1x1/lorc/gecko.html>), [github.com · 11](<https://github.com/game-icons/icons/blob/82d948812bfe3f269ef8f731dcdb07b08160edc4/lorc/gecko.svg>).
- Выбранный файл — [Portrait_Chult_Alioramus_4.png](<https://bg3.wiki/wiki/File:Portrait_Chult_Alioramus_4.png>). SHA-256 `fc3e91067f248ee51b6f70faefa1e10cbfb6c229d90a02e40b61f04dc8f50214`.
