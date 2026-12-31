# Знаки урона, костей и состояний

Кость вида урона записана для к6, остальные размеры сборщик берёт из той же серии.

## Виды урона

| ID | Тип | Знак | Подпись | Кость |
|---|---|---|---|---|
| `acid` | кислота | [Acid_Damage_Icon.png](https://bg3.wiki/wiki/File:Acid_Damage_Icon.png) | `#b8e875` / `#397000` | [D6_Acid.png](https://bg3.wiki/wiki/File:D6_Acid.png) |
| `bludgeoning` | дробящий | [Bludgeoning_Damage_Icon.png](https://bg3.wiki/wiki/File:Bludgeoning_Damage_Icon.png) | `#ddbc91` / `#74502b` | [D6_Physical.png](https://bg3.wiki/wiki/File:D6_Physical.png) |
| `cold` | холод | [Cold_Damage_Icon.png](https://bg3.wiki/wiki/File:Cold_Damage_Icon.png) | `#82d5ee` / `#096c88` | [D6_Cold.png](https://bg3.wiki/wiki/File:D6_Cold.png) |
| `fire` | огонь | [Fire_Damage_Icon.png](https://bg3.wiki/wiki/File:Fire_Damage_Icon.png) | `#ffa079` / `#ad350a` | [D6_Fire.png](https://bg3.wiki/wiki/File:D6_Fire.png) |
| `force` | силовое поле | [Force_Damage_Icon.png](https://bg3.wiki/wiki/File:Force_Damage_Icon.png) | `#d0b1ff` / `#7042aa` | [D6_Force.png](https://bg3.wiki/wiki/File:D6_Force.png) |
| `lightning` | электричество | [Lightning_Damage_Icon.png](https://bg3.wiki/wiki/File:Lightning_Damage_Icon.png) | `#f3dc74` / `#775c00` | [D6_Lightning.png](https://bg3.wiki/wiki/File:D6_Lightning.png) |
| `necrotic` | некротическая энергия | [Necrotic_Damage_Icon.png](https://bg3.wiki/wiki/File:Necrotic_Damage_Icon.png) | `#d5b5e5` / `#65506f` | [D6_Necrotic.png](https://bg3.wiki/wiki/File:D6_Necrotic.png) |
| `piercing` | колющий | [Piercing_Damage_Icon.png](https://bg3.wiki/wiki/File:Piercing_Damage_Icon.png) | `#c6c0d7` / `#5d586b` | [D6_Physical.png](https://bg3.wiki/wiki/File:D6_Physical.png) |
| `poison` | яд | [Poison_Damage_Icon.png](https://bg3.wiki/wiki/File:Poison_Damage_Icon.png) | `#8edb9f` / `#31713f` | [D6_Poison.png](https://bg3.wiki/wiki/File:D6_Poison.png) |
| `psychic` | психическая энергия | [Psychic_Damage_Icon.png](https://bg3.wiki/wiki/File:Psychic_Damage_Icon.png) | `#f5a2dc` / `#a23380` | [D6_Psychic.png](https://bg3.wiki/wiki/File:D6_Psychic.png) |
| `radiant` | излучение | [Radiant_Damage_Icon.png](https://bg3.wiki/wiki/File:Radiant_Damage_Icon.png) | `#ffe392` / `#856000` | [D6_Radiant.png](https://bg3.wiki/wiki/File:D6_Radiant.png) |
| `slashing` | рубящий | [Slashing_Damage_Icon.png](https://bg3.wiki/wiki/File:Slashing_Damage_Icon.png) | `#edacb3` / `#8d4149` | [D6_Physical.png](https://bg3.wiki/wiki/File:D6_Physical.png) |
| `thunder` | звук | [Thunder_Damage_Icon.png](https://bg3.wiki/wiki/File:Thunder_Damage_Icon.png) | `#a9c2ff` / `#3d5da1` | [D6_Thunder.png](https://bg3.wiki/wiki/File:D6_Thunder.png) |

Кости лечения: [Healing](https://bg3.wiki/wiki/File:D6_Healing.png).

## Состояния

| ID | Состояние | Рисунок | Что проверить в игре |
|---|---|---|---|
| `blinded` | Ослеплённый | [Blinded_Condition_Icon.webp](https://bg3.wiki/wiki/File:Blinded_Condition_Icon.webp) | Проверка только зрением невозможна. Помеха собственной атаке и преимущество по герою |
| `charmed` | Очарованный | [Charmed_Condition_Icon.webp](https://bg3.wiki/wiki/File:Charmed_Condition_Icon.webp) | Показать, кто очаровал. Запрет враждебного действия привязан к этому существу |
| `deafened` | Оглохший | Аналог · [Silenced_Condition_Icon.webp](https://bg3.wiki/wiki/File:Silenced_Condition_Icon.webp) | Проверка только слухом автоматически провалена. Не запрещать заклинания с голосом |
| `frightened` | Испуганный | [Frightened_Condition_Icon.webp](https://bg3.wiki/wiki/File:Frightened_Condition_Icon.webp) | При видимом источнике страха помеха проверкам и атакам, нельзя добровольно приблизиться |
| `grappled` | Схваченный | [Grappled_Condition_Icon.webp](https://bg3.wiki/wiki/File:Grappled_Condition_Icon.webp) | Скорость 0. Не запрещать из-за захвата все атаки |
| `incapacitated` | Недееспособный | [Incapacitated_Condition_Icon.webp](https://bg3.wiki/wiki/File:Incapacitated_Condition_Icon.webp) | Нет действий и реакций, прекращается концентрация |
| `invisible` | Невидимый | [Invisible_Condition_Icon.webp](https://bg3.wiki/wiki/File:Invisible_Condition_Icon.webp) | Указать источник видимости. Скрытность не считается автоматически успешной |
| `paralyzed` | Парализованный | [Paralysed_Condition_Icon.webp](https://bg3.wiki/wiki/File:Paralysed_Condition_Icon.webp) | Нет действий, автоматический провал спасбросков СИЛ и ЛОВ. Попадание в пределах 5 фт критическое |
| `petrified` | Окаменевший | [Petrified_Condition_Icon.webp](https://bg3.wiki/wiki/File:Petrified_Condition_Icon.webp) | Недееспособность и сопротивление всему урону. Не превращать сопротивление в иммунитет |
| `poisoned` | Отравленный | [Poisoned_Condition_Icon.webp](https://bg3.wiki/wiki/File:Poisoned_Condition_Icon.webp) | Помеха атакам и проверкам, не всем спасброскам |
| `prone` | Сбитый с ног | [Prone_Condition_Icon.webp](https://bg3.wiki/wiki/File:Prone_Condition_Icon.webp) | При атаке по герою различить расстояния до 5 фт и дальше. Для подъёма нужна половина скорости |
| `restrained` | Опутанный | [Restrained_Condition_Icon.webp](https://bg3.wiki/wiki/File:Restrained_Condition_Icon.webp) | Скорость 0, помеха атакам и спасброскам ЛОВ, преимущество атакам по герою |
| `stunned` | Ошеломлённый | [Stunned_Condition_Icon.webp](https://bg3.wiki/wiki/File:Stunned_Condition_Icon.webp) | Недееспособность и провал спасбросков СИЛ и ЛОВ. Нет автоматического крита паралича |
| `unconscious` | Бессознательный | [Unconscious_Condition_Icon.webp](https://bg3.wiki/wiki/File:Unconscious_Condition_Icon.webp) | Отделить отсутствие сознания от 0 хитов. При сне с положительными хитами спасброска от смерти нет |
| `exhaustion` | Истощение | [Exhausted_Condition_Icon.webp](https://bg3.wiki/wiki/File:Exhausted_Condition_Icon.webp) | Показать степень 1–6 и накопленные последствия. При 2 скорость вдвое меньше, при 5 равна 0. Снять степень с пересчётом |
