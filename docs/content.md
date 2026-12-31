# Данные и перевод

Весь каталог листа собирает `npm run data` из файлов репозитория. Здесь написано, где что лежит и как добавить своё.

| Откуда | Что это |
| --- | --- |
| `sources/srd/en` | SRD 5.1 на английском из [5e-database](https://github.com/5e-bits/5e-database), коммит в `sources/srd/COMMIT.txt` |
| `sources/slices` | Тот же текст, нарезанный для перевода |
| `data/ru/parts` | Русский перевод SRD |
| `data/srd-errata.json`, `data/srd-patches.json` | Опечатки базы и исправления по Книге игрока. Причина исправления — в `_why` |
| `data/books/<книга>` | Книги сверх SRD: пересказ своими словами и числа |
| `data/guide` | Короткие советы новичку при создании героя |
| `src/data/gen` | Результат. В Git не лежит, руками не править |

После правки данных `npm run dev`, `npm test` и `npm run build` пересоберут каталог сами.

Описание и числа роста живут здесь. То, что умение делает в бою, записано в Core: [как добавить умение](https://github.com/garizs/dnd-core/blob/master/docs/rules.md).

## Общие правила

1. **Ничего не выдумывать.** Каждое число, куб, уровень и срок — как в книге, со страницей. Сомневаетесь в правиле — опишите его словами и не кодируйте.
2. **Не копировать книги.** Репозиторий и сайт публичные. Из книг не из SRD — пересказ своими словами. Если рядом лежат тексты книг, проверка падает на 10 совпавших словах подряд.
3. **Названия** — официальные русские, в обычном регистре: «Огненный шар». `en` — официальное английское имя, по нему тоже ищут.
4. **`id`** — английское название через дефис: `battle-master`. Он не меняется: по нему герой находит умение в сохранении. Повторять id нельзя, даже в разных книгах.
5. **Страница печатная.** Это номер на самой странице. Если он взят из текста PDF, отнимите сдвиг книги из `src/data/book-pages.json`.

Коды книг: `phb` Книга игрока, `dmg` Руководство мастера, `xge` Занатар, `tce` Таша, `scag` Побережье Мечей, `eepc` Стихийное зло, `vgm` Воло, `mtf` Морденкайнен, `mpmm` Чудовища Мультивселенной, `ua` тестовые материалы.

## Проверки

```sh
python3 -I tools/check_book_data.py data/books/tce/feats.json   # формат, ссылки, выражения; --all — всё
python3 -I tools/check_guide.py data/guide/classes.json         # советы новичку
python3 -I tools/check_translation.py --all                     # числа перевода против английского
node tools/check-pages.mjs <папка с текстами книг>              # страницы
node --test tools/test-srd-export.mjs                           # в открытый каталог попало только SRD
```

Тексты книг держат на своём компьютере, в `sources/books-text`: в Git они не попадают. Без них проверка книг предупредит, что страницу сверить не с чем, и проверит остальное.

После новых умений, черт или народов обновите таблицу роста в соседнем Core: `node tools/hero-data.mjs`.

## Запись из книги

Файл `data/books/<книга>/<тема>.json` — объект с любыми из массивов `classes`, `subclasses`, `features`, `spells`, `classSpells`, `races`, `subraces`, `traits`, `backgrounds`, `feats`. `desc` — краткий пересказ всех правил, обычно 1–4 абзаца. Кубы в тексте пишут по-русски, `2к6`, в полях `dmg`, `heal`, `die` — по-английски, `2d6`.

### Подкласс

```json
{
  "subclasses": [{
    "id": "valor", "class": "bard", "name": "Коллегия доблести", "en": "College of Valor",
    "flavor": "Коллегия бардов", "page": 55,
    "desc": ["Скальды, воспевающие героев. Получают доспехи и оружие и сражаются наравне с воинами."],
    "spells": [], "spellMode": "always",
    "features": [
      { "id": "valor-bonus-proficiencies", "level": 3, "name": "Дополнительные владения", "en": "Bonus Proficiencies", "page": 55,
        "desc": ["Вы владеете средними доспехами, щитами и воинским оружием."],
        "effects": [{ "k": "prof", "ids": ["medium-armor", "shields", "martial-weapons"] }] },
      { "id": "valor-combat-inspiration", "level": 3, "name": "Боевое вдохновение", "en": "Combat Inspiration", "page": 55,
        "desc": ["Существо с вашей костью вдохновения может добавить её к броску урона оружием. Либо, когда его атакуют, оно реакцией бросает кость и прибавляет результат к КД против этой атаки — после броска атаки, но до того, как станет известно, попала ли она."] },
      { "id": "valor-extra-attack", "level": 6, "name": "Дополнительная атака", "en": "Extra Attack", "page": 55,
        "desc": ["Действием «Атака» вы совершаете две атаки вместо одной."] },
      { "id": "valor-battle-magic", "level": 14, "name": "Боевая магия", "en": "Battle Magic", "page": 55,
        "desc": ["Когда вы действием накладываете заклинание барда, вы можете бонусным действием совершить одну атаку оружием."] }
    ]
  }]
}
```

- `class`: `barbarian bard cleric druid fighter monk paladin ranger rogue sorcerer warlock wizard`.
- `flavor`: название типа подкласса (Путь дикости, Божественный домен, Воинский архетип...).
- `spells`: заклинания домена/клятвы/круга/покровителя: `{"spell": "<id>", "level": <уровень КЛАССА, с которого доступно>}`.
  `spellMode`: `"always"` — всегда подготовлены (домены, клятвы, круги); `"expanded"` — добавляются в список
  класса (расширенный список покровителя колдуна). id заклинания — из SRD (`src/data/gen/spells.json`)
  или из книжных файлов. Если заклинания ещё нет нигде — его нужно добавить в `spells` своей книги.
- В `features` — все умения подкласса по уровням, включая «повышение» умений на высоких уровнях.
- Подкласс-заклинатель (Мистический рыцарь, Мистический ловкач) добавляет поле `casting` с таблицей из книги
  по уровню КЛАССА (только уровни, где значение меняется, не нужны все 20):
  ```json
  "casting": { "ability": "int", "list": "wizard",
    "cantrips": {"3": 2, "10": 3},
    "known": {"3": 3, "4": 4, "7": 5},
    "slots": {"3": [2], "4": [3], "7": [4, 2], "10": [4, 3], "13": [4, 3, 2]} }
  ```
  `slots` — количество ячеек 1, 2, 3... уровней. Ограничения по школам опиши текстом в умении.

### Класс целиком (изобретатель)

Файл `data/books/<книга>/class-<id>.json`:

```json
{ "classes": [{
  "id": "artificer", "name": "Изобретатель", "en": "Artificer", "page": 9, "hitDie": 8,
  "saves": ["con", "int"],
  "profs": ["light-armor", "medium-armor", "shields", "simple-weapons", "thieves-tools", "tinkers-tools"],
  "skillChoice": {"n": 2, "from": ["arcana", "history", "..."]},
  "multiclass": [{"ability": "int", "min": 13}], "multiProfs": ["light-armor", "..."], "multiSkill": 0,
  "casting": {"ability": "int", "level": 1, "progression": "halfUp", "prepared": "half"},
  "desc": ["кратко своими словами"],
  "levels": [
    {"level": 1, "prof": 2, "features": ["artificer-magical-tinkering", "artificer-spellcasting"],
     "spell": {"cantrips": 2, "slots": [2]}, "cs": {"infusions_known": 0, "infused_items": 0}},
    "... все 20 уровней ..."
  ],
  "features": [ {"id": "artificer-magical-tinkering", "level": 1, "name": "...", "en": "...", "page": 10, "desc": ["..."], "effects": []} ]
}]}
```

- `levels` — все 20 уровней таблицы класса из книги; `features` в уровне — id умений этого уровня (включая
  «Увеличение характеристик»: используй общий id `ability-score-improvement-<класс>-<уровень>` и опиши в `features`).
- `spell.slots` — ячейки 1, 2, 3... уровней по таблице; `cantrips` — известные заговоры.
- `casting.progression`: `full` / `half` (паладин) / `halfUp` (половина с округлением вверх); `prepared`:
  `level` / `half` / `halfUp` / null — сколько заклинаний готовится (модификатор + уровень или половина уровня).
- Классовые счётчики — в `cs`; ресурсы умений — эффектом `resource`.
- Подклассы класса — обычные `subclasses` с `"class": "<id класса>"` (можно в том же файле).
- Выбор вариантов (инфузии) — умение с `choice` (`n` по уровням класса) и варианты-умения с `addTo`.

### Необязательные умения класса (Таша)

Обычное умение в `features` с `class`, `level` и `"optional": true` — игрок включает его сам.

### Умения-опции (приёмы, воззвания, боевые стили, метамагия)

```json
{ "features": [
  { "id": "maneuver-trip-attack", "class": "fighter", "subclass": "battle-master", "level": 3,
    "name": "Атака с опрокидыванием", "en": "Trip Attack", "page": 74,
    "desc": ["..."], "addTo": ["battle-master-maneuvers"] }
]}
```

`addTo` — id умения, в выбор которого добавить этот вариант. Существующие в SRD: `eldritch-invocations`
(воззвания), `fighter-fighting-style`, `paladin-fighting-style`, `ranger-fighting-style`,
`additional-fighting-style`, `metamagic-1`/`metamagic-2`/`metamagic-3`, `pact-boon`.
Умение, у которого есть выбор, объявляет его так:
`"choice": {"kind": "feature", "n": {"3": 3, "7": 5, "10": 7, "15": 9}, "options": []}` —
`n` число или таблица «уровень класса → сколько выбрано всего».

### Заклинание

```json
{ "spells": [{
  "id": "hex", "name": "Сглаз", "en": "Hex", "page": 271, "level": 1, "school": "enchantment",
  "cast": "1 бонусное действие", "range": "90 футов", "dur": "вплоть до 1 часа", "conc": true, "ritual": false,
  "comp": ["В", "С", "М"], "mat": "окаменевший глаз тритона",
  "classes": ["warlock"], "attack": null, "save": null,
  "dmg": [{ "type": "necrotic", "slot": null, "char": null }],
  "desc": ["..."], "higher": ["..."]
}]}
```

- `school`: abjuration conjuration divination enchantment evocation illusion necromancy transmutation.
- `cast`: «1 действие», «1 бонусное действие», «1 реакция, ...», «1 минута» ...; `range`: «60 футов», «На себя», «Касание»,
  «На себя (конус 15 футов)»; `dur`: «Мгновенная», «1 минута», «вплоть до 1 минуты» (если концентрация — `conc: true`).
- `attack`: `"melee"` | `"ranged"` | null. `save`: `{"ability": "dex", "success": "half" | "none" | "other"}` | null.
  `other` — спасбросок не при накладывании или успех описан словами. `"dc": 15` — только если в книге напечатано своё число.
- `dmg`: список видов урона. `slot` — таблица «уровень ячейки → кубы» для ВСЕХ ячеек от уровня заклинания до 9
  (`{"1": "1d6", "2": "2d6", ...}`), `char` — для заговоров «уровень персонажа → кубы» (`{"1": "1d8", "5": "2d8", "11": "3d8", "17": "4d8"}`).
  Если урон добавляется к атаке оружием (Сглаз, клинки-заговоры) — всё равно укажи кубы; модификатор характеристики,
  если он прибавляется, пиши `"1d8 + MOD"`. Вид урона на выбор — `"type": null`. Кому и когда достаётся урон,
  если не сразу цели, — короткая подпись `"note": "Второму существу"`. Урон существа из заклинания призыва
  и урон самому заклинателю сюда не пишутся: `dmg: null`, правило в тексте.
- `heal`: `{"1": "1d4 + MOD", ...}` по ячейкам, или null.
- `aoe`: `{"type": "sphere|cube|cone|line|cylinder", "size": <футы, радиус/сторона/длина>}` или null.

### Раса, подраса, особенности

```json
{
  "races": [{ "id": "aasimar", "name": "Аасимар", "en": "Aasimar", "page": 104, "speed": 30, "size": "Средний",
              "bonuses": {"cha": 2}, "languages": ["common", "celestial"], "traits": ["aasimar-darkvision", "healing-hands"],
              "desc": ["кратко своими словами"] }],
  "subraces": [{ "id": "wood-elf", "race": "elf", "name": "Лесной эльф", "en": "Wood Elf", "page": 24,
                 "bonuses": {"wis": 1}, "speed": 35, "traits": ["mask-of-the-wild", "elf-weapon-training"] }],
  "traits": [{ "id": "healing-hands", "name": "Исцеляющие руки", "en": "Healing Hands", "page": 105,
               "desc": ["..."], "effects": [{"k": "resource", "id": "healing-hands", "name": "Исцеляющие руки", "max": 1, "reset": "long", "note": "хиты = ваш уровень"}] }]
}
```

Подраса может относиться к расе из SRD (`elf`, `dwarf`, `halfling`, `gnome`, `human`...). Особенности,
которые уже есть в SRD (`darkvision`, `fey-ancestry`, `trance`, `elf-weapon-training`...), — используй их id, не дублируй.
`languages` — id языков из `src/data/gen/ref.json` (`common`, `elvish`, `celestial`...); выбор языка — эффектом `languageChoice`.

### Предыстория

```json
{ "backgrounds": [{ "id": "criminal", "name": "Преступник", "en": "Criminal", "page": 130,
   "profs": ["skill-deception", "skill-stealth", "thieves-tools"],
   "effects": [{"k": "toolChoice", "n": 1, "from": ["dice-set", "playing-card-set"]}],
   "equipment": [{"id": "crowbar", "qty": 1}], "gold": 15,
   "feature": {"name": "Криминальные связи", "desc": ["..."]}, "desc": ["кратко"] }]}
```

### Черта

```json
{ "feats": [{ "id": "resilient", "name": "Устойчивый", "en": "Resilient", "page": 170, "prereqText": null,
   "desc": ["..."],
   "effects": [{"k": "abilityChoice", "n": 1, "value": 1, "saveProf": true}] }]}
```

`prereq` — `[{"ability": "str", "min": 13}]` если требование по характеристике, иначе `prereqText` строкой.

### Эффекты

Кодируй эффект, только если правило полностью и однозначно ложится на один из типов ниже.
Всё остальное — текстом. `when` — эффект действует, только пока включён переключатель (`toggle`).

Выражения: числа или строки над `prof`, `level` (уровень персонажа), `clevel` (уровень класса, которому
принадлежит умение), `mod.str` … `mod.cha`, `score.str` …, `slot` (уровень ячейки, только для заклинаний);
операторы `+ - * /`, сравнения `>= > <= <` (дают 1 или 0), функции `max min floor ceil`.
Пример: `"max(1, mod.cha)"`, `"floor(clevel / 2)"`, `"2 + (clevel >= 7) + (clevel >= 15)"`.

| k | поля | что делает |
|---|---|---|
| `prof` | `ids` | владения: `light-armor medium-armor heavy-armor shields simple-weapons martial-weapons`, конкретное оружие (`longswords`), инструменты (`thieves-tools`, `herbalism-kit`...), навыки `skill-<id>`, спасброски `saving-throw-<str..cha>`. id — из `src/data/gen/ref.json` → `proficiencies` |
| `skillChoice` | `n`, `from?` | выбрать навыки (id навыков без `skill-`: `stealth`) |
| `expertiseChoice` | `n`, `from?` | компетентность в навыках |
| `toolChoice` | `n`, `from?` | владение инструментами на выбор |
| `languageChoice` | `n` | языки на выбор |
| `ability` | `ability`, `value`, `max?` | +к характеристике (max по умолчанию 20) |
| `abilityChoice` | `n`, `value`, `from?`, `saveProf?` | +value к n характеристикам на выбор |
| `saveProf` | `abilities` | владение спасбросками |
| `ac` | `value`, `armor?` (`any` / `none` / `armored`) | бонус к КД |
| `acBase` | `base`, `abilities`, `shield`, `label` | формула КД без доспеха: base + модификаторы `abilities`; `shield` — можно ли со щитом |
| `speed` | `value`, `mode?` (`walk` `fly` `swim` `climb` `burrow`), `set?`, `armor?` (`any` `none` `notHeavy`) | +к скорости или задать скорость (`set: true`) |
| `hp` | `perLevel?`, `flat?` | хиты: perLevel × уровень (уровень класса для умений класса) + flat |
| `save` | `value`, `abilities?` | бонус к спасброскам |
| `check` | `value`, `abilities?`, `skills?` | бонус к проверкам |
| `initiative` | `value` | бонус к инициативе |
| `spellDc` / `spellAttack` | `value`, `classId?` | бонус к Сл / атаке заклинаниями |
| `cantripDamage` | `value`, `classId?` | + к урону заговоров (Мощное колдовство) |
| `spellDamage` | `value`, `classId?`, `school?`, `spells?`, `damageType?`, `note?` | + к одному броску урона подходящих заклинаний |
| `healBonus` | `value`, `minLevel?`, `once?` | + к лечению заклинаниями (можно `slot`). Каждой вылеченной цели, а с `once: true` один раз, первой цели |
| `weaponAttack` / `weaponDamage` | `value`, `range?` | + к атаке / урону оружием |
| `weaponExtra` | `dice`, `type`, `note`, `range?` | доп. кубы урона оружием (описание условия в note) |
| `attackAbility` | `ability`, `note` | атаки оружием могут использовать эту характеристику |
| `critFrom` | `value` | крит на `value`–20 |
| `resource` | `id`, `name`, `max`, `reset` (`short`/`long`), `die?`, `note?` | счётчик (кости превосходства, использования умения). `die`: `"d8"` или `{"3": "d8", "10": "d10"}` по уровню класса |
| `toggle` | `id`, `name` | переключатель состояния (Песнь клинка и т.п.) |
| `featChoice` | `n` | выбрать черту (вариант человека) |
| `dc` | `name`, `value` | Сл умения, например `{"k": "dc", "name": "Приёмы", "value": "8 + prof + max(mod.str, mod.dex)"}` |
| `resist` | `types` | сопротивление типам урона (`fire`...) |
| `sense` | `name`, `range` | тёмное зрение и т.п. |
| `spells` | `spells: [{spell, level?}]`, `ability?`, `note?`, `uses?` | заклинания от расы/черты/умения: `level` — уровень персонажа, с которого доступно; `uses` для заклинаний 1+ уровня: `"longRest"` (раз в долгий отдых без ячейки, по умолчанию), `"ritual"` (только как ритуал), `"slots"` (обычно, тратя ячейки) |
| `spellChoice` | `n`, `level`, `list?`, `schools?`, `ability?`, `note?` | выбрать `n` заклинаний этого уровня из списка класса `list` или нужных школ |

`resource` заводит счётчик в листе. Цену умения, срок, спасбросок и всё, что происходит за столом, эффектом не пишут: это запись в Core.

## Советы новичку

Для того, кто не читал книг. Простой язык: «бьёт оружием в ближнем бою и держит удар». Факты — из книги, роль и сложность — честная оценка, в листе она подписана как совет. Все `id` — из каталога. Словарь `glossary.md` — строки вида `- **Хиты** — запас здоровья…`: сборщик читает именно этот вид.

### Классы, `classes.json`
```json
{
  "fighter": {
    "tagline": "Мастер оружия и доспехов: надёжен в любом бою",
    "about": ["2–3 коротких предложения: что персонаж делает в игре, чем силён, что сложно"],
    "roles": ["урон", "защита"],
    "difficulty": 1,
    "primary": ["str", "con"],
    "quickBuild": {
      "abilities": ["str", "con", "dex", "wis", "cha", "int"],
      "background": "soldier",
      "spells": [],
      "note": "Вариант: ЛОВ вместо СИЛ для стрелка",
      "page": 72
    }
  }
}
```
- `tagline` ≤ 80 символов; `about` 1–3 элемента, каждый ≤ 260 символов.
- `roles` из: урон, защита, поддержка, лечение, контроль, разведка, универсал (1–3 шт.).
- `difficulty`: 1 — просто для новичка, 2 — средне, 3 — много решений во время игры.
- `primary`: основные характеристики класса (из таблицы классов книги).
- `quickBuild` — из раздела «Быстрое создание» класса в книге: `abilities` — порядок от самой
  высокой к самой низкой (все 6, сначала то, что книга советует сделать самым высоким, потом второе,
  остальные — разумно: ТЕЛ обычно третьей); `background` — id советуемой предыстории (если её нет в
  нашем каталоге — ближайшая по смыслу, в `note` напиши какая советуется); `spells` — id советуемых
  заговоров/заклинаний 1 уровня, если книга их называет; `page` — страница совета.

### Подклассы, `subclasses-a.json` и `subclasses-b.json`
```json
{ "battle-master": { "tagline": "Тактик с приёмами: подсечки, обезоруживание, команды", "about": ["1–2 предложения"], "roles": ["урон", "контроль"], "difficulty": 2 } }
```

### Народы и подвиды, `races.json`
```json
{
  "elf": { "tagline": "Изящные долгожители с острыми чувствами", "about": ["1–2 предложения"],
           "age": { "adult": 100, "max": 750 },
           "body": { "baseIn": 54, "heightDice": "2d10", "baseLb": 90, "weightDice": "1d4" } },
  "wood-elf": { "tagline": "Быстрые и скрытные лесные эльфы", "about": ["..."],
                "body": { "baseIn": 54, "heightDice": "2d10", "baseLb": 100, "weightDice": "1d4" } }
}
```
- `age`: возраст взросления и предел жизни (числа из описания расы).
- `body`: таблица «Случайный рост и вес» (Книга игрока, глава «Персонализация», и аналоги в других книгах):
  базовый рост в дюймах (4'8" = 56), куб модификатора роста, базовый вес в фунтах, куб модификатора веса
  (`null`, если в таблице «1»). Рост = baseIn + heightDice; вес = baseLb + heightDice × weightDice.
  Если таблицы для расы нет ни в одной книге — поля `body` нет.
- Подраса без своих чисел наследует расу — `age`/`body` у неё не пиши.

### Предыстории, `backgrounds.json`
```json
{ "soldier": { "tagline": "Прошёл войну и знает армейскую жизнь", "about": ["1 предложение: что даёт в игре"] } }
```

## Перевод SRD

- Переводится английский SRD. Из русских книг берут только официальные названия и термины.
- Вход — `sources/slices/<часть>.json`, выход — `data/ru/parts/<часть>.<номер>.json` с тем же `id` и теми же полями. Служебные поля с подчёркиванием не копируют.
- Число и порядок абзацев те же. Разметку, таблицы и списки сохраняют.
- `"_src": "phb:225"` — где нашлось название. Не нашлось — `null` и `"_name_check": "не найдено в книгах"`.
- Числа не меняют: футы остаются футами, `three` — «три», `3` — «3». `1d8` — `1к8`, `3rd level` — «3 уровня». Поправили правило по Книге игрока — добавьте `"_book_fix": ["desc"]`, и числа этого поля не будут сверяться с английскими.
- Обращение «вы», сухо и точно. Ничего не добавлять и не выкидывать.

### Термины

| EN | RU |
|---|---|
| Strength / Dexterity / Constitution / Intelligence / Wisdom / Charisma | Сила / Ловкость / Телосложение / Интеллект / Мудрость / Харизма |
| STR DEX CON INT WIS CHA | СИЛ ЛОВ ТЕЛ ИНТ МДР ХАР |
| ability score / modifier | значение характеристики / модификатор |
| ability check / saving throw | проверка характеристики / спасбросок |
| death saving throw | спасбросок от смерти |
| attack roll | бросок атаки |
| Armor Class (AC) | Класс Доспеха (КД) |
| hit points / temporary hit points | хиты / временные хиты |
| Hit Dice / Hit Die | Кости Хитов / Кость Хитов |
| proficiency bonus / proficient | бонус мастерства / владеть, владение |
| skill | навык |
| advantage / disadvantage | преимущество / помеха |
| DC (Difficulty Class) | Сл (Сложность) |
| spell save DC | Сл спасброска от ваших заклинаний |
| spell attack | атака заклинанием; ranged/melee spell attack = дальнобойная/рукопашная атака заклинанием |
| spellcasting ability | базовая характеристика (заклинаний) |
| cast a spell / casting time | накладывать заклинание / время накладывания |
| cantrip | заговор |
| spell slot / slot level | ячейка заклинаний / уровень ячейки |
| Nth-level spell | заклинание N уровня (НЕ «круг») |
| at higher levels | на больших уровнях |
| ritual | ритуал |
| concentration | концентрация |
| components V, S, M | компоненты В, С, М |
| range / duration | дистанция / длительность |
| Self / Touch | на себя / касание |
| instantaneous | мгновенная |
| action / bonus action / reaction | действие / бонусное действие / реакция |
| short rest / long rest | короткий отдых / долгий отдых |
| class feature | умение (класса) |
| racial trait | особенность (расы) |
| feat | черта |
| background | предыстория |
| subclass / archetype | подкласс / архетип |
| speed / walking speed | скорость / скорость ходьбы |
| initiative | инициатива |
| creature / target | существо / цель |
| saving throw succeeds/fails | спасбросок успешен / провален; «половина урона при успехе» |
| damage types: acid, bludgeoning, cold, fire, force, lightning, necrotic, piercing, poison, psychic, radiant, slashing, thunder | кислота, дробящий, холод, огонь, силовое поле, электричество, некротическая энергия, колющий, яд, психическая энергия, излучение, рубящий, звук («урон огнём», «урон холодом», «колющий урон») |
| conditions: blinded, charmed, deafened, exhaustion, frightened, grappled, incapacitated, invisible, paralyzed, petrified, poisoned, prone, restrained, stunned, unconscious | ослеплённый, очарованный, оглохший, истощение, испуганный, схваченный, недееспособный, невидимый, парализованный, окаменевший, отравленный, сбитый с ног, опутанный, ошеломлённый, бессознательный |
| undead / construct / fiend / celestial / fey / elemental / beast / humanoid | нежить / конструкт / исчадие / небожитель / фея / элементаль / зверь / гуманоид |
| GM / DM | Мастер |
| magic item / attunement / requires attunement | магический предмет / настройка / требует настройки |
| rarity: common, uncommon, rare, very rare, legendary, artifact | обычный, необычный, редкий, очень редкий, легендарный, артефакт |
| weapon properties: ammunition, finesse, heavy, light, loading, reach, special, thrown, two-handed, versatile | боеприпас, фехтовальное, тяжёлое, лёгкое, перезарядка, досягаемость, особое, метательное, двуручное, универсальное |
| simple / martial weapon | простое / воинское оружие |
| light / medium / heavy armor, shield | лёгкий / средний / тяжёлый доспех, щит |
| gp sp cp ep pp | зм см мм эм пм |
| feet / foot | футов / фут |
