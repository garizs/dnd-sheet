# Почему менялся слепок листа

Новые записи сверху. Пишет `npm run snapshot:write`, руками не правится.

## 28 декабря 2026 года

**Причина.** Веха 4. Кости приёмов на листе и за столом, PHB RU с. 72–74, 166, TCE RU с. 41–42. Удары паладина PHB RU с. 85. Разбор в run/report/веха-4-слепок.md.

Лист после `a4aa0245c`, Core `1.1.0-rework.9d7cdd215403`. Изменилось значений: 88, героев: 38.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 8 | `warnings` | `нет → choose:feat:martial-adept:2` |
| 3 | `warnings` | `стало choose:feat:martial-adept:2` |
| 2 | `attacks/flail/always` | `нет → 1d8 radiant` |
| 2 | `attacks/glaive/always` | `нет → 1d8 radiant` |
| 2 | `[уровень 10] attacks/glaive/always` | `нет → null` |
| 2 | `attacks/halberd/always` | `нет → 1d8 radiant` |
| 2 | `attacks/morningstar/always` | `нет → 1d8 radiant` |
| 2 | `attacks/war-pick/always` | `нет → 1d8 radiant` |
| 2 | `attacks/whip/always` | `нет → 1d8 radiant` |
| 2 | `[уровень 10] attacks/whip/always` | `нет → null` |
| 2 | `attacks/sun-blade/always` | `нет → 1d8 radiant` |
| 1 | `[rage in plate] warnings` | `стало choose:feat:martial-adept:2` |

Ещё 58 видов изменений — в самих файлах героев.

## 28 декабря 2026 года

**Причина.** Веха 4, шаг 0. В обликах друида вместо подписей доспехов и свойств сохраняются их ключи. Условия и числа прежние (PHB RU, с. 66–69, 144–145, SRD 5.1, с. 4, VGM RU, с. 119).

Лист после `8a598aeca`, Core `1.1.0-rework.5865cc8ff19d`. Изменилось значений: 16, героев: 15.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 3 | `[form] table/ownMods` | `[{"label":"Покровительство природы","mod":{"conditionImmune":["poisoned"]}},{"label":"Чешуйчатый доспех","mod":{"to":["check"],"skill":["stealth"],"mode":"di…` |
| 2 | `[form] table/ownMods` | `[{"label":"Полулаты","mod":{"to":["check"],"skill":["stealth"],"mode":"disadvantage"}}] → [{"label":"half-plate-armor","mod":{"to":["check"],"skill":["stealt…` |
| 2 | `[form] table/ownMods` | `[{"label":"Чешуйчатый доспех","mod":{"to":["check"],"skill":["stealth"],"mode":"disadvantage"}}] → [{"label":"scale-mail","mod":{"to":["check"],"skill":["ste…` |
| 2 | `[form] table/ownMods` | `[{"label":"Храбрый","mod":{"to":["save"],"versus":["frightened"],"mode":"advantage"}},{"label":"Везучий","mod":{"to":["attack","check","save"],"reroll":[1]}}…` |
| 1 | `[form] table/ownMods` | `[{"label":"Наследие фей","mod":{"to":["save"],"versus":["charmed"],"mode":"advantage"}},{"label":"Стёганый доспех","mod":{"to":["check"],"skill":["stealth"],…` |
| 1 | `[form] table/ownMods` | `[{"label":"Покровительство природы","mod":{"conditionImmune":["poisoned"]}},{"label":"Наследие фей","mod":{"to":["save"],"versus":["charmed"],"mode":"advanta…` |
| 1 | `[form] table/ownMods` | `[{"label":"Покровительство природы","mod":{"conditionImmune":["poisoned"]}},{"label":"Тактика стаи","mod":{"to":["attack"],"mode":"advantage","when":{"pack":…` |
| 1 | `[form] table/ownMods` | `[{"label":"Наследие фей","mod":{"to":["save"],"versus":["charmed"],"mode":"advantage"}},{"label":"Полулаты","mod":{"to":["check"],"skill":["stealth"],"mode":…` |
| 1 | `[form elemental] table/ownMods` | `[{"label":"Наследие фей","mod":{"to":["save"],"versus":["charmed"],"mode":"advantage"}},{"label":"Полулаты","mod":{"to":["check"],"skill":["stealth"],"mode":…` |
| 1 | `[form] table/ownMods` | `[{"label":"Наследие фей","mod":{"to":["save"],"versus":["charmed"],"mode":"advantage"}},{"label":"Чешуйчатый доспех","mod":{"to":["check"],"skill":["stealth"…` |
| 1 | `[form] table/ownMods` | `[{"label":"Тактика стаи","mod":{"to":["attack"],"mode":"advantage","when":{"pack":true}}},{"label":"Стёганый доспех","mod":{"to":["check"],"skill":["stealth"…` |

## 27 декабря 2026 года

**Причина.** Веха 4, 03–10. Характеристика атаки и кости по моменту урона (PHB RU, с. 102, 194, 205, XGE RU, с. 157 и 162, TCE RU, с. 16), замена атаки (XGE RU, с. 20). [Сверка по правилам и страницам](../../../run/report/веха-4-слепок.md).

Лист после `739e8127f`, Core `1.1.0-rework.02be74811d89`. Изменилось значений: 2048, героев: 385.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 196 | `rolls/disadvantage/noisy-armor` | `stealth → нет` |
| 94 | `rolls/disadvantage/scale-mail` | `нет → stealth` |
| 67 | `guard/resist` | `нет → fire` |
| 67 | `table/resistances` | `нет → fire` |
| 32 | `rolls/disadvantage/padded-armor` | `нет → stealth` |
| 31 | `[rage in plate] rolls/disadvantage/plate-armor` | `нет → all attacks, initiative, save str, save dex, check str, check dex, acrobatics, athletics, sleight-of-hand, stealth` |
| 31 | `[rage in plate] rolls/disadvantage/unproficient-armor` | `all attacks, initiative, save str, save dex, check str, check dex, acrobatics, athletics, sleight-of-hand, stealth → нет` |
| 22 | `guard/resist` | `нет → poison` |
| 22 | `table/resistances` | `нет → poison` |
| 20 | `acts/trait:lucky#0` | `none; when check → passive; says 20 1` |
| 20 | `кнопки: trait:lucky#0` | `card 20 1 → нет` |
| 20 | `rolls/disadvantage/plate-armor` | `нет → stealth` |

Ещё 849 видов изменений — в самих файлах героев.

## 26 декабря 2026 года

**Причина.** Веха 4, кусок 05. Стол получает основу и характеристику оружия (Дубинка, PHB RU, с. 224) и сложность позднего спасброска (Луч слабости, с. 236); карточки показывают кости взрыва и урона после

Лист после `1cbc4ada`, Core `1.1.0-rework.b79afde32698`. Изменилось значений: 1292, героев: 430.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 10 | `magic/spells/paladin/crusaders-mantle` | `3 concentration; 1d4 radiant → 3 concentration; rider 1d4 radiant` |
| 9 | `magic/spells/paladin/destructive-wave` | `5; save con half; 5d6 thunder → 5; save con half; 5d6 thunder + 5d6` |
| 8 | `кнопки: feat:second-chance#0` | `было card 1 1/1 +1 20 73, turn.reaction → стало used.second-chance +1, turn.reaction; notice 1/1 0/1` |
| 8 | `magic/spells/ranger/zephyr-strike` | `1 concentration; 1d8 force → 1 concentration; rider 1d8 force` |
| 7 | `magic/blocked/needs-choice` | `нет → paladin:destructive-wave` |
| 6 | `table/spells` | `= → cleric:dispel-magic check 4` |
| 6 | `magic/spells/cleric/spirit-shroud` | `3 concentration; 1d8 radiant + 1d8 necrotic + 1d8 cold; slot 9: 4d8 radiant + 4d8 necrotic + 4d8 cold → 3 concentration; rider 1d8 radiant + rider 1d8 necrot…` |
| 6 | `[everything spent] magic/spells/cleric/spirit-shroud` | `3 concentration; slot 5; 2d8 radiant + 2d8 necrotic + 2d8 cold; slot 9: 4d8 radiant + 4d8 necrotic + 4d8 cold → 3 concentration; slot 5; rider 2d8 radiant + …` |
| 6 | `blocked/~bb85f029` | `нет → arcane-trickster-mage-hand-legerdemain#0` |
| 6 | `blocked/needs-mage-hand` | `arcane-trickster-mage-hand-legerdemain#0 → нет` |
| 6 | `magic/spells/paladin/magic-weapon` | `2 concentration → 2 concentration; rider 1` |
| 6 | `magic/spells/ranger/lightning-arrow` | `3 concentration; save dex half; 4d8 lightning → 3 concentration; save dex half; rider 4d8 lightning + later 2d8 lightning` |

Ещё 920 видов изменений — в самих файлах героев.

## 26 декабря 2026 года

**Причина.** Веха 4. Божественный гнев зилота приходит с яростью (XGE RU с. 16), вид урона гения по роду (TCE RU с. 73), Телекинетический адепт после псионического удара (TCE RU с. 43), Наложение рук лечит и болезнь (PHB RU с. 84), Пронзающий дуговой удар ждёт атаки (XGE RU с. 43)

Лист после `2ea1e8b5`, Core `1.1.0-rework.626643381f2e`. Изменилось значений: 106, героев: 52.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 10 | `table/abilities` | `lay-on-hands#0 cost {"res":"lay-on-hands","n":1,"most":55} → =` |
| 9 | `table/abilities` | `lay-on-hands#0 cost {"res":"lay-on-hands","n":1,"most":25} → =` |
| 9 | `table/abilities` | `lay-on-hands#0 cost {"res":"lay-on-hands","n":1,"most":100} → =` |
| 2 | `table/abilities` | `dreams-balm-of-the-summer-court#0 cost {"res":"dreams-balm-of-the-summer-court","n":1,"most":5} → =` |
| 2 | `attacks/blowgun/riders/psi-warrior-telekinetic-adept#1` | `нет → card` |
| 2 | `acts/psi-warrior-telekinetic-adept#1` | `none; str 15; stats 15; says 10ft; when free → none; hit-weapon; str 15; stats 15; says 10ft; when free` |
| 2 | `blocked/needs-attack` | `стало sun-soul-searing-arc-strike#0` |
| 2 | `table/abilities` | `celestial-healing-light#0 cost {"res":"celestial-healing-light","n":1,"most":2} → =` |
| 1 | `acts/zealot-divine-fury#0` | `none; 1/turn; hit-weapon; damage 1d6+2 necrotic/radiant; stats 1d6+2; when hit → none; damage 1d6+2 radiant; stats 1d6+2; when hit` |
| 1 | `table/other rage` | `{"bonus":2,"attacks":["handaxe","light-hammer","unarmed"],"bear":false} → {"bonus":2,"attacks":["handaxe","light-hammer","unarmed"],"bear":false,"fury":{"dic…` |
| 1 | `[rage in plate] table/other rage` | `{"bonus":0,"attacks":["handaxe","light-hammer","unarmed"],"bear":false} → {"bonus":0,"attacks":["handaxe","light-hammer","unarmed"],"bear":false,"fury":{"dic…` |
| 1 | `[rage necrotic] acts/zealot-divine-fury#0` | `none; 1/turn; hit-weapon; damage 1d6+2 necrotic/radiant; stats 1d6+2; when hit → none; damage 1d6+2 necrotic; stats 1d6+2; when hit` |

Ещё 64 видов изменений — в самих файлах героев.

## 26 декабря 2026 года

**Причина.** Веха 4. Бешенство двумя карточками: вход в ярость и удар со следующего хода (PHB RU с. 49), Боевая магия после заговора (PHB RU с. 75), Гнев природы называет проверку Силы (PHB RU с. 87), числа героев прежние

Лист после `2e0281f9`, Core `1.1.0-rework.6092f29198fb`. Изменилось значений: 49, героев: 18.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 6 | `кнопки: rage#0` | `было used.rage +1, toggles.rage, turn.bonus, vitals.rageSeconds +60; notice 10rnd → стало used.rage +1, toggles.rage, turn.raged, turn.bonus, vitals.rageSeco…` |
| 3 | `acts/frenzy#0` | `bonus → free` |
| 3 | `acts/frenzy#1` | `нет → bonus; +1 attacks` |
| 3 | `blocked/needs-rage` | `нет → frenzy#0, frenzy#1` |
| 3 | `[rage] blocked/entering-rage` | `нет → frenzy#0` |
| 2 | `[rage without an attack] blocked/needs-rage` | `нет → frenzy#0` |
| 2 | `acts/eldritch-knight-war-magic#0` | `bonus → bonus; +1 attacks` |
| 2 | `blocked/~8d7b6a23` | `нет → eldritch-knight-war-magic#0` |
| 2 | `кнопки: eldritch-knight-war-magic#0` | `было turn.bonus → стало card 7 75` |
| 2 | `acts/eldritch-knight-improved-war-magic#0` | `bonus → bonus; +1 attacks` |
| 2 | `blocked/~8d7b6a23` | `нет → eldritch-knight-improved-war-magic#0` |
| 2 | `кнопки: eldritch-knight-improved-war-magic#0` | `было turn.bonus → стало card 18 75` |

Ещё 15 видов изменений — в самих файлах героев.

## 26 декабря 2026 года

**Причина.** Приёмка вехи 4. Общие слова отказов, метка monk только у монаха (PHB RU с. 78), Кулак ци после траты ци (TCE RU с. 48), выбор вида урона и недуга до накладывания (PHB RU с. 218, 237, 265), облик, ускорение и эликсиры доходят до стола эффектами, Песнь клинка даёт Акробатику (TCE RU с. 78), возврат ячейки паладина открывается (TCE RU с. 53), раздача 700 хитов без прибавки к запасу (PHB RU с. 240)

Лист после `2eefb26e`, Core `1.1.0-rework.7e469ad785fc`. Изменилось значений: 2561, героев: 430.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 93 | `table/other intelligence` | `нет → 10` |
| 71 | `table/other intelligence` | `нет → 8` |
| 57 | `table/other intelligence` | `нет → 12` |
| 38 | `table/other intelligence` | `нет → 11` |
| 32 | `table/other intelligence` | `нет → 19` |
| 32 | `table/other intelligence` | `нет → 9` |
| 30 | `table/other intelligence` | `нет → 13` |
| 22 | `table/other intelligence` | `нет → 14` |
| 20 | `кнопки: trait:lucky#0` | `было row 20 1` |
| 19 | `blocked/needs-ki` | `нет → ki-fueled-attack#0` |
| 15 | `table/other intelligence` | `нет → 15` |
| 15 | `table/attacks` | `= → unarmed martial true` |

Ещё 1385 видов изменений — в самих файлах героев.

## 26 декабря 2026 года

**Причина.** 01а, К-4, К-8. Поправки «Отталкивающий заряд» и «Мучительный взрыв» записаны полными номерами воззваний из Core (PHB RU, с. 111). Числа заклинаний прежние.

Лист после `f30b098d`, Core `1.1.0-rework.0924b189ffc3`. Изменилось значений: 6, героев: 6.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `magic/spells/warlock/eldritch-blast` | `0; attack; 3× 1d10 force; ~526a8744 → 0; attack; 3× 1d10 force; eldritch-invocation-repelling-blast` |
| 1 | `magic/spells/warlock/eldritch-blast` | `0; attack; 2× 1d10+3 force = 1d10, +3 agonizing-blast; agonizing-blast → 0; attack; 2× 1d10+3 force = 1d10, +3 agonizing-blast; eldritch-invocation-agonizing…` |
| 1 | `magic/spells/warlock/eldritch-blast` | `0; attack; 4× 1d10 force; ~526a8744 → 0; attack; 4× 1d10 force; eldritch-invocation-repelling-blast` |
| 1 | `magic/spells/warlock/eldritch-blast` | `0; attack; 3× 1d10+4 force = 1d10, +4 agonizing-blast; agonizing-blast → 0; attack; 3× 1d10+4 force = 1d10, +4 agonizing-blast; eldritch-invocation-agonizing…` |
| 1 | `magic/spells/warlock/eldritch-blast` | `0; attack; 2× 1d10 force; ~526a8744 → 0; attack; 2× 1d10 force; eldritch-invocation-repelling-blast` |
| 1 | `magic/spells/warlock/eldritch-blast` | `0; attack; 4× 1d10+5 force = 1d10, +5 agonizing-blast; agonizing-blast → 0; attack; 4× 1d10+5 force = 1d10, +5 agonizing-blast; eldritch-invocation-agonizing…` |

## 26 декабря 2026 года

**Причина.** Веха 4, 01: карточка заклинания считается по записи каталога. Поправки умений числами (PHB RU, с. 60, 102, 111, 115), сроки по ячейке (с. 240, 243, 256, 257, 259, 262), временные хиты «Доспеха Агатиса» (с. 222), вид урона «Духовных стражей» выбирают (с. 224)

Лист после `2c1a7617`, Core `1.1.0-rework.a74a53d1a6ed`. Изменилось значений: 206, героев: 82.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 6 | `magic/spells/cleric/spirit-guardians` | `3 concentration; save wis half; 3d8 radiant; slot 9: save wis half; 9d8 radiant → 3 concentration; save wis half; 3d8; slot 9: save wis half; 9d8` |
| 6 | `[everything spent] magic/spells/cleric/spirit-guardians` | `3 concentration; slot 5; save wis half; 5d8 radiant; slot 9: save wis half; 9d8 radiant → 3 concentration; slot 5; save wis half; 5d8; slot 9: save wis half;…` |
| 5 | `table/spells` | `warlock:eldritch-blast manual true → =` |
| 4 | `table/spells` | `cleric:toll-the-dead manual true, cleric:word-of-radiance manual true → =` |
| 4 | `magic/spells/warlock/hex` | `1 concentration; slot 5; 1d6 necrotic → 1 concentration; slot 5; rider 1d6 necrotic` |
| 4 | `magic/spells/sorcerer/chaos-bolt` | `1; attack; 2d8+1d6; slot 9: attack; 2d8+9d6 → 1; attack; 2d8+1d6; elemental-affinity; slot 9: attack; 2d8+9d6; elemental-affinity` |
| 4 | `[everything spent] magic/spells/sorcerer/chaos-bolt` | `1; slot 5; attack; 2d8+5d6; slot 9: attack; 2d8+9d6 → 1; slot 5; attack; 2d8+5d6; elemental-affinity; slot 9: attack; 2d8+9d6; elemental-affinity` |
| 3 | `table/spells` | `cleric:sacred-flame manual true → =` |
| 3 | `magic/spells/owner:legacy-of-stygia/armor-of-agathys (own use)` | `1 always; uses legacy-of-stygia:armor-of-agathys; 5 cold → 1 always; uses legacy-of-stygia:armor-of-agathys; temp 5 + 5 cold` |
| 3 | `magic/spells/warlock/armor-of-agathys` | `1; 5 cold → 1; temp 5 + 5 cold` |
| 2 | `magic/spells/cleric/regenerate` | `7; heal 56 = 4d8+15, +9 disciple-of-life, =56 supreme-healing; slot 9: heal 58 = 4d8+15, +11 disciple-of-life, =58 supreme-healing → 7; heal 56 = 4d8+15, +9 …` |
| 2 | `magic/spells/cleric/mass-heal` | `9; heal 711 = 700, +11 disciple-of-life, =711 supreme-healing → 9; heal 711 = 700, +11 disciple-of-life, =711 supreme-healing; disciple-of-life, blessed-heal…` |

Ещё 154 видов изменений — в самих файлах героев.

## 26 декабря 2026 года

**Причина.** Н-30, Н-31, Л-5, Л-1. TCE с. 73 и 79: второе заклинание и характеристика черты, вид гения; списки SRD 5.1; бой личного листа

Лист после `a0462eaa`, Core `1.1.0-rework.c2b32a0748d1`. Изменилось значений: 385, героев: 136.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 22 | `кнопки [initiative with nothing left]: die:D20` | `было d20+2 → стало d20+2; fight` |
| 18 | `кнопки [initiative with nothing left]: die:D20` | `было d20+1 → стало d20+1; fight` |
| 13 | `кнопки [initiative with nothing left]: die:D20` | `было d20+0 → стало d20+0; fight` |
| 11 | `кнопки [initiative with nothing left]: die:D20` | `было d20+5 → стало d20+5; fight` |
| 8 | `кнопки [initiative with nothing left]: die:D20` | `было d20+3 → стало d20+3; fight` |
| 7 | `magic/spells/owner:feat:shadow-touched/invisibility` | `нет → 2 always concentration` |
| 7 | `кнопки [form]: die:D20` | `было d20+0 → стало d20+0; fight` |
| 7 | `кнопки [form with two kinds of damage]: die:D20` | `было d20+4 → стало d20+4; fight` |
| 6 | `warnings` | `стало choose:feat:fey-touched:1` |
| 6 | `magic/spells/owner:feat:fey-touched/misty-step` | `нет → 2 always` |
| 6 | `warnings` | `стало choose:feat:shadow-touched:1` |
| 6 | `magic/casting/owner:feat:shadow-touched/ability` | `int → wis` |

Ещё 172 видов изменений — в самих файлах героев.

## 26 декабря 2026 года

**Причина.** В-52, «Мастер большого оружия» только после удара рукопашным оружием, кулак не оружие: PHB 2014 с. 167, 195

Лист после `819e3347`, Core `1.1.0-rework.791c2b33d13d`. Изменилось значений: 16, героев: 11.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 11 | `acts/feat:great-weapon-master#0` | `bonus; hit-melee-weapon; +1 attacks → bonus; hit-held-melee; +1 attacks` |
| 1 | `[уровень 4] attacks/unarmed/riders` | `нет → null` |
| 1 | `кнопки [flurry of blows]: flurry-of-blows#0` | `было card 1 2 15 20 +11 26 +5 +6 +2 0hp, card 1 2 15 20 +11 26 +5 +6 +2 3 28 0hp, card 0hp -5 10, card 1 2 15 20 +13 28 +5 +6 +2 0hp → стало card 1 2 15 20 +…` |
| 1 | `attacks/unarmed/riders/feat:great-weapon-master#0` | `card → нет` |
| 1 | `[уровень 3] attacks/unarmed/riders` | `null → нет` |
| 1 | `[уровень 4] attacks/unarmed/riders/stunning-strike#0` | `null → нет` |

## 25 декабря 2026 года

**Причина.** S-17-Г13. «Неутомимый» бросает и отдаёт стол: карточка уходит в профиль стола, TCE RU, с. 56

Лист после `a4c96e73`, Core `1.1.0-rework.653f0cd2efce`. Изменилось значений: 8, героев: 8.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 8 | `table/abilities` | `deft-explorer-tireless#0 absent → =` |

## 25 декабря 2026 года

**Причина.** S-17-Г13, умение своего случая: SCAG, с. 140; TCE RU, с. 37

Лист после `5ad9320b`, Core `1.1.0-rework.ba82fa2fae4f`. Изменилось значений: 11, героев: 3.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `acts/wildfire-blazing-revival#0` | `none; wildfire-blazing-revival 1; says 0; when free → none; wildfire-blazing-revival 1; heal 78; stats text; says 0; when free` |
| 1 | `[уровень 14] acts/wildfire-blazing-revival#0` | `нет → none; wildfire-blazing-revival 1; heal 55; stats text; says 0; when free` |
| 1 | `[уровень 15] acts/wildfire-blazing-revival#0` | `нет → none; wildfire-blazing-revival 1; heal 60; stats text; says 0; when free` |
| 1 | `[уровень 16] acts/wildfire-blazing-revival#0` | `нет → none; wildfire-blazing-revival 1; heal 63; stats text; says 0; when free` |
| 1 | `[уровень 17] acts/wildfire-blazing-revival#0` | `нет → none; wildfire-blazing-revival 1; heal 65; stats text; says 0; when free` |
| 1 | `[уровень 18] acts/wildfire-blazing-revival#0` | `нет → none; wildfire-blazing-revival 1; heal 70; stats text; says 0; when free` |
| 1 | `[уровень 19] acts/wildfire-blazing-revival#0` | `нет → none; wildfire-blazing-revival 1; heal 73; stats text; says 0; when free` |
| 1 | `acts/undying-defy-death#0` | `none; undying-defy-death 1; stats 1d8+3 1; when save → none; undying-defy-death 1; heal 1d8+3; stats 1d8+3 1; when save` |
| 1 | `кнопки: undying-defy-death#0` | `было card 1 1d8+3 1/1 6 140 1d8 → стало card 1 1d8+3 1d8+3 1/1 6 140 1d8` |
| 1 | `acts/undying-defy-death#0` | `none; undying-defy-death 1; stats 1d8+2 1; when save → none; undying-defy-death 1; heal 1d8+2; stats 1d8+2 1; when save` |
| 1 | `кнопки: undying-defy-death#0` | `было card 1 1d8+2 1/1 6 140 1d8 → стало card 1 1d8+2 1d8+2 1/1 6 140 1d8` |

## 25 декабря 2026 года

**Причина.** Две причины. S-17-Г8: на отдыхе названия закончившегося идут в одном порядке у листа, экрана боя и стола. S-17-Г13: обмен чародея и «Неутомимого» делает своя карточка листа, поэтому кнопки стола у них нет, а «Наложение рук» берёт количество из запаса: PHB RU, с. 101 и 84; TCE RU, с. 56

Лист после `4dff35f4`, Core `1.1.0-rework.77b004b71be8`. Изменилось значений: 567, героев: 430.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 116 | `отдых: long/ended` | `другой порядок: probe, temp` |
| 32 | `отдых: long/ended` | `другой порядок: guidance, probe, temp` |
| 32 | `отдых: short/ended` | `другой порядок: probe, rage` |
| 31 | `отдых: long/ended` | `другой порядок: probe, rage, temp` |
| 28 | `table/abilities` | `= → flexible-casting-creating-spell-slots#0 absent, flexible-casting-converting-spell-slot#0 absent` |
| 20 | `отдых: long/ended` | `другой порядок: resistance, probe, temp` |
| 20 | `отдых: long/ended` | `другой порядок: dancing-lights, probe, temp` |
| 20 | `отдых: long/ended` | `другой порядок: true-strike, probe, temp` |
| 17 | `отдых: long/ended` | `другой порядок: create-bonfire, probe, temp` |
| 13 | `отдых: long/ended` | `другой порядок: friends, probe, temp` |
| 10 | `table/abilities` | `= → lay-on-hands#0 cost {"res":"lay-on-hands","n":1,"most":55}` |
| 9 | `отдых: long/ended` | `другой порядок: darkness, probe, temp` |

Ещё 112 видов изменений — в самих файлах героев.

## 25 декабря 2026 года

**Причина.** Г11. Дальность «касание»: Благословение обманщика, PHB с. 62, Взор двух умов и Создать раба, PHB с. 110, Исцеляющая рука, TCE с. 50

Лист после `3bc3af2`, Core `1.1.0-rework.e915dca694ec`. Изменилось значений: 15, героев: 12.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 5 | `acts/trickery-blessing-of-the-trickster#0` | `action; for 1h → action; range special; for 1h` |
| 3 | `acts/eldritch-invocation-gaze-of-two-minds#0` | `action; for special → action; range special; for special` |
| 1 | `acts/mercy-hand-of-healing#0` | `action; ki 1; heal 1d6+2; stats 1d6+2 → action; ki 1; heal 1d6+2; range special; stats 1d6+2` |
| 1 | `acts/mercy-hand-of-healing#0` | `action; ki 1; heal 1d8+2; stats 1d8+2 → action; ki 1; heal 1d8+2; range special; stats 1d8+2` |
| 1 | `acts/mercy-hand-of-healing#0` | `action; ki 1; heal 1d10+2; stats 1d10+2 → action; ki 1; heal 1d10+2; range special; stats 1d10+2` |
| 1 | `[уровень 4] acts/mercy-hand-of-healing#0` | `action; ki 1; heal 1d4+2; stats 1d4+2 → action; ki 1; heal 1d4+2; range special; stats 1d4+2` |
| 1 | `[уровень 10] acts/mercy-hand-of-healing#0` | `action; ki 1; heal 1d6+2; stats 1d6+2 → action; ki 1; heal 1d6+2; range special; stats 1d6+2` |
| 1 | `[уровень 16] acts/mercy-hand-of-healing#0` | `action; ki 1; heal 1d8+2; stats 1d8+2 → action; ki 1; heal 1d8+2; range special; stats 1d8+2` |
| 1 | `acts/great-old-one-create-thrall#0` | `action → action; range special` |

## 25 декабря 2026 года

**Причина.** Глазами Г9, преимущество на инициативу из Core: разведчик 13 уровня, XGE RU с. 51

Лист после `3bb58f9`, Core `1.1.0-rework.b5ad0d41a2d9`. Изменилось значений: 2, героев: 1.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `rolls/advantage/scout-ambush-master` | `нет → initiative` |
| 1 | `кнопки [initiative with nothing left]: die:D20` | `было card 15 20 +6 21 +5 +1 1 → стало card 15 20 +6 21 +5 +1 5 1` |

## 25 декабря 2026 года

**Причина.** S-17-Г8, запас хранящего предмета и эликсиров лежит в вещи, стол второго счёта не держит, TCE с. 14

Лист после `825a926`, Core `1.1.0-rework.cdcc221e78d5`. Изменилось значений: 25, героев: 11.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 6 | `table/resources` | `= → spell-storing-item absent` |
| 6 | `table/abilities` | `= → artificer-spell-storing-item#0 absent` |
| 4 | `table/resources` | `= → spell-storing-item absent, experimental-elixir absent` |
| 4 | `table/abilities` | `= → artificer-spell-storing-item#0 absent, alchemist-experimental-elixir#0 absent, alchemist-experimental-elixir#1 absent` |
| 1 | `table/resources` | `= → experimental-elixir absent` |
| 1 | `table/abilities` | `= → alchemist-experimental-elixir#0 absent, alchemist-experimental-elixir#1 absent` |
| 1 | `кнопки: artificer-spell-storing-item#0` | `было card 8/8 4/4 6/6 6 15ft 10 2 +1 1d6 100 2d6 13 1 20ft 30ft 60ft 4 15 12 7 1d4 120ft +2 1d4 30 1d4 3 1d4 14 +5ft 1d8 20/60ft, card 15 +2 18 11 10 +1 40 7…` |
| 1 | `кнопки: artificer-spell-storing-item#0` | `было card 12/12 6/6 4/4 8/8 14 6 +1 4 15ft 1d4 10 2 1d6 +2 3, card 12 +2 14 10 +5ft 1d8 20/60ft 1, card 100 2d6 13 1 20ft 30ft 60ft 4 15 12 10 7 1d4 120ft, c…` |
| 1 | `кнопки: artificer-spell-storing-item#0` | `было card 12/12 6/6 8/8 +1 +2 10 14 100 2d6 13 1 20ft 30ft 60ft 4 15 12 7 1d4 120ft 1d4 6 2 1d6 30 1d4 3 15ft 1d4 +5ft 1d8 20/60ft, card 2 1 10, card 2ft 4ft…` |

## 25 декабря 2026 года

**Причина.** Глазами 11. Жрец жизни: прибавка к лечению 2 + круг, лечение себя и кости на максимум идут столу числами, пометки «решает мастер» нет. SRD 5.1, с. 17

Лист после `6d25598`, Core `1.1.0-rework.cdcc221e78d5`. Записаны только герои с доменом жизни, значений: 44, героев: 8. Хранящий предмет и эликсиры изобретателя изменила другая работа, она их и записывает.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 2 | `table/spells` | `было cleric:cure-wounds manual true → стало cleric:cure-wounds healing [{"level":1,"plus":3},{"level":2,"plus":4},{"level":3,"plus":5}]` |
| 2 | `magic/spells/cleric/regenerate` | `7; heal 56 = 4d8+15, +9 disciple-of-life, =56 supreme-healing; manual; slot 9: heal 58 = 4d8+15, +11 disciple-of-life, =58 supreme-healing; manual → 7; heal …` |
| 2 | `magic/spells/cleric/mass-heal` | `9; heal 711 = 700, +11 disciple-of-life, =711 supreme-healing; manual → 9; heal 711 = 700, +11 disciple-of-life, =711 supreme-healing` |

Остальные виды изменений — в самих файлах героев.

## 25 декабря 2026 года

**Причина.** Слова итога зелья «Хиты сейчас: N» (приёмка S-17); на коротком отдыхе нет строк без изменений (приёмка «Кампании»)

Лист после `219a2de`, Core `1.1.0-rework.82b9d9667f25`. Изменилось значений: 5, героев: 2.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `кнопки [elixirs of the morning]: long rest` | `было card 1h 0/3 177/177 8 +4 20/20 6 10 12 4/6 1 choose-17 choose-5 → стало card 1h 177/177 8 +4 20/20 6 10 12 4/6 1 choose-17 choose-5` |
| 1 | `кнопки [bag]: item:potion-of-healing-common` | `было heal 2d4+2 says 0 8 159hp 0; turn.action, no inventory.potion-of-healing-common, card 3 4 +2 8 0 159hp 2d4+2 2d4 2d4 6 2, heal 2d4+2 says 8hp 0; turn.ac…` |
| 1 | `кнопки [bag]: item:potion-of-healing-greater` | `было heal 4d4+4 says 0 16 159hp 0; turn.action, no inventory.potion-of-healing-greater, card 3 4 +4 16 0 159hp 4d4+4 4d4 4d4 12, heal 4d4+4 says 16hp 0; turn…` |
| 1 | `кнопки [bag]: item:potion-of-healing-superior` | `было heal 8d4+8 says 0 32 159hp 0; turn.action, no inventory.potion-of-healing-superior, card 3 4 +8 32 0 159hp 8d4+8 8d4 8d4 24 8, heal 8d4+8 says 32hp 0; t…` |
| 1 | `кнопки [bag]: item:potion-of-healing-supreme` | `было heal 10d4+20 says 0 50 159hp 0; turn.action, no inventory.potion-of-healing-supreme, card 3 4 +20 50 0 159hp 10d4+20 10d4 10d4 30 20, heal 10d4+20 says …` |

## 25 декабря 2026 года

**Причина.** S-17-Г9: панель хитов в листе собрана заново, тронуты только кнопки хитов; S-17-Г8: Сумеречное святилище на себя, TCE с. 35

Лист после `530a954`, Core `1.1.0-rework.82b9d9667f25`. Изменилось значений: 124, героев: 113.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 16 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 137 134 3 2` |
| 9 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 143 140 3 2` |
| 8 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 157 154 3 2` |
| 8 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 117 114 3 2` |
| 7 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 177 174 3 2` |
| 5 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 119 116 3 2` |
| 5 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 135 132 3 2` |
| 4 | `кнопки [last hit points]: hits` | `стало hp.current -3, profiles.warrior.damaged, card 245 242 3 2` |
| 4 | `кнопки [raging, last hit points]: hits` | `стало hp.current +245, deathSaves.fail +2, card 245 0 3 0/0 0/2 2` |
| 4 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 123 120 3 2` |
| 4 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 164 161 3 2` |
| 4 | `кнопки [last hit points]: hits` | `стало hp.current -3, card 115 112 3 2` |

Ещё 26 видов изменений — в самих файлах героев.

## 25 декабря 2026 года

**Причина.** S-17-01: «С эффектами» называет КД и скорость прибавкой к своим, а не полным числом (стол часть эффектов считает сам); запись догоняет уже сданную правку, правила не менялись

Лист после `baa41f8`, Core `1.1.0-rework.af9d6804a4ea`. Изменилось значений: 22, героев: 17.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 3 | `[elixir 2] table/labels` | `было 40 → стало 10` |
| 2 | `[elixir 3] table/labels` | `было 15 → стало 1` |
| 2 | `[flourish] table/labels` | `было 23 → стало 5` |
| 2 | `[first turn] table/labels` | `было 40 3 → стало 10 3` |
| 1 | `[elixir 3] table/labels` | `было 19 → стало 1` |
| 1 | `[elixir 2] table/labels` | `было 45 → стало 10` |
| 1 | `[elixir 2] table/labels` | `было 35 → стало 10` |
| 1 | `[elixir 3] table/labels` | `было 18 → стало 1` |
| 1 | `[flourish] table/labels` | `было 22 → стало 5` |
| 1 | `[forge armor] table/labels` | `было 17 → стало 1` |
| 1 | `[forge armor] table/labels` | `было 20 → стало 1` |
| 1 | `[toggle awakened-astral-self] table/labels` | `было 19 → стало 2` |

Ещё 5 видов изменений — в самих файлах героев.

## 24 декабря 2026 года

**Причина.** C-05. Карточка «Луча сияющего солнца» помечена заменой одной атаки действия «Атака»: XGE RU, с. 43. Та же пометка у захвата и толчка, PHB, с. 195. Числа прежние

Лист после `f3a1255`, Core `1.1.0-rework.22721cffa2b5`. Изменилось значений: 10, героев: 3.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d6+4 radiant; range 30ft; stats +7, 1d6+4; shows 1× 1d6+4 radiant → action; damage 1d6+4 radiant; for an attack; range 30ft; stats +7, 1d6+4;…` |
| 1 | `acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d8+4 radiant; range 30ft; stats +8, 1d8+4; shows 1× 1d8+4 radiant → action; damage 1d8+4 radiant; for an attack; range 30ft; stats +8, 1d8+4;…` |
| 1 | `acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d10+5 radiant; range 30ft; stats +12, 1d10+5; shows 1× 1d10+5 radiant → action; damage 1d10+5 radiant; for an attack; range 30ft; stats +12, …` |
| 1 | `[уровень 4] acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d4+3 radiant; range 30ft; stats +6, 1d4+3; shows 1× 1d4+3 radiant → action; damage 1d4+3 radiant; for an attack; range 30ft; stats +6, 1d4+3;…` |
| 1 | `[уровень 7] acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d6+3 radiant; range 30ft; stats +7, 1d6+3; shows 1× 1d6+3 radiant → action; damage 1d6+3 radiant; for an attack; range 30ft; stats +7, 1d6+3;…` |
| 1 | `[уровень 8] acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d6+4 radiant; range 30ft; stats +8, 1d6+4; shows 1× 1d6+4 radiant → action; damage 1d6+4 radiant; for an attack; range 30ft; stats +8, 1d6+4;…` |
| 1 | `[уровень 10] acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d6+4 radiant; range 30ft; stats +9, 1d6+4; shows 1× 1d6+4 radiant → action; damage 1d6+4 radiant; for an attack; range 30ft; stats +9, 1d6+4;…` |
| 1 | `[уровень 12] acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d8+4 radiant; range 30ft; stats +9, 1d8+4; shows 1× 1d8+4 radiant → action; damage 1d8+4 radiant; for an attack; range 30ft; stats +9, 1d8+4;…` |
| 1 | `[уровень 15] acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d8+4 radiant; range 30ft; stats +10, 1d8+4; shows 1× 1d8+4 radiant → action; damage 1d8+4 radiant; for an attack; range 30ft; stats +10, 1d8+…` |
| 1 | `[уровень 16] acts/sun-soul-radiant-sun-bolt#0` | `action; damage 1d8+5 radiant; range 30ft; stats +11, 1d8+5; shows 1× 1d8+5 radiant → action; damage 1d8+5 radiant; for an attack; range 30ft; stats +11, 1d8+…` |

## 24 декабря 2026 года

**Причина.** S-13, E-10, кусок отдых-05б: у заклинаний SRD в каталоге появилось поле added, классы, которым заклинание даёт другая книга. Числа героев прежние

Лист после `6675396`, Core `1.1.0-rework.ba331cc9e95a`. Изменилось значений: 110, героев: 0.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `spells/acid-splash` | `action; range 60ft; for instant; VS; level 0, school conjuration, classes sorcerer/wizard/artificer, subclasses lore, dmg type acid, char(1 1d6, 5 2d6, 11 3d…` |
| 1 | `spells/aid` | `action; range 30ft; for 8h; VSM; level 2, school abjuration, classes cleric/paladin/artificer/bard/ranger, subclasses lore, heal(2 5, 3 10, 4 15, 5 20, 6 25,…` |
| 1 | `spells/alarm` | `passive; 60; range 30ft; for 8h; VSM; level 1, school abjuration, ritual, classes ranger/wizard/artificer, subclasses lore, aoe(type cube, size 20) → passive…` |
| 1 | `spells/alter-self` | `action; range self; for 1h; VS; level 2, school transmutation, conc, classes sorcerer/wizard/artificer, subclasses lore → action; range self; for 1h; VS; lev…` |
| 1 | `spells/animate-objects` | `action; range 120ft; for 1min; VS; level 5, school transmutation, conc, classes bard/sorcerer/wizard/artificer → action; range 120ft; for 1min; VS; level 5, …` |
| 1 | `spells/antipathy-sympathy` | `passive; 3600; range 60ft; for 10day; VSM; level 8, school enchantment, classes druid/wizard/bard, save(ability wis, success other), aoe(type cube, size 200)…` |
| 1 | `spells/arcane-eye` | `action; range 30ft; for 1h; VSM; level 4, school divination, conc, classes cleric/wizard/artificer → action; range 30ft; for 1h; VSM; level 4, school divinat…` |
| 1 | `spells/arcane-hand` | `action; range 120ft; for 1min; VSM; level 5, school evocation, conc, classes wizard/artificer/sorcerer, attack melee, dmg type force, slot(5 4d8, 6 6d8, 7 8d…` |
| 1 | `spells/arcane-lock` | `action; range touch; for instant; VSM; mat 25; level 2, school abjuration, classes wizard/artificer, subclasses lore → action; range touch; for instant; VSM;…` |
| 1 | `spells/augury` | `passive; 60; range self; for instant; VSM; mat 25; level 2, school divination, ritual, classes cleric/druid/wizard, subclasses lore → passive; 60; range self…` |
| 1 | `spells/blink` | `action; range self; for 1min; VS; level 3, school transmutation, classes sorcerer/wizard/artificer, subclasses lore → action; range self; for 1min; VS; level…` |
| 1 | `spells/blur` | `action; range self; for 1min; V; level 2, school illusion, conc, classes sorcerer/wizard/artificer, subclasses lore/land → action; range self; for 1min; V; l…` |

Ещё 98 видов изменений — в самих файлах героев.

## 24 декабря 2026 года

**Причина.** S-13, E-10. Лист называет столу места подготовки заклинаний. В зверином облике — без облика, как и остальные числа для стола: камень Иоун слился с телом, поэтому на листе 8, а столу 9

Лист после `bf300c4`, Core `1.1.0-rework.697544f18c88`. Изменилось значений: 1, героев: 1.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `[form] table/prepared` | `нет → druid max 9` |

## 24 декабря 2026 года

**Причина.** S-03а, S-08, S-11. Наложения списком, касание у наложения рук и «Очищающего касания», PHB. Столу известны прибавка к спасброску от смерти и ярость Фанатика при нуле хитов, XGE RU, с. 16. Новые экраны: эликсиры и знамение на рассвете, «Родство со стихией»

Лист после `b3246af`, Core `1.1.0-rework.f462fd219b0d`. Изменилось значений: 2044, героев: 376.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 32 | `[rage at zero hit points] table/effects` | `нет → prone` |
| 32 | `acts/lay-on-hands#1` | `action; lay-on-hands 5; says 5hp; price lay-on-hands → action; lay-on-hands 5; range special; says 5hp; price lay-on-hands` |
| 31 | `[wrathful smite] table/effects` | `нет → wrathful-smite power 1 10 rounds, concentration wrathful-smite power 1 10 rounds` |
| 31 | `[wrathful smite] table/labels` | `wrathful-smite 1 → нет` |
| 27 | `[form] table/bare` | `нет → absent` |
| 22 | `[blinded] table/effects` | `нет → blinded` |
| 22 | `[blinded] table/labels` | `- → нет` |
| 22 | `[charmed] table/effects` | `нет → charmed` |
| 22 | `[charmed] table/labels` | `- → нет` |
| 22 | `[deafened] table/effects` | `нет → deafened` |
| 22 | `[deafened] table/labels` | `- → нет` |
| 22 | `[frightened] table/effects` | `нет → frightened` |

Ещё 295 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** C-05, XGE RU, с. 16, PHB RU, с. 290. Фанатик падает, когда ярость кончилась на нуле

Лист после `c117395`, Core `1.1.0-rework.231dcc14becc`. Изменилось значений: 1, героев: 1.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `кнопки [rage at zero hit points]: screen` | `было toggles.rage false, profiles.warrior.ended, turn.bonus, no vitals.rageSeconds → стало conditions:prone, toggles.rage false, vitals.manual:prone, profile…` |

## 23 декабря 2026 года

**Причина.** C-05, PHB RU, с. 197 и 290. Упавший лежит и после лечения

Лист после `0f2d195`, Core `1.1.0-rework.231dcc14becc`. Изменилось значений: 235, героев: 151.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 102 | `кнопки [last hit points]: hits` | `было hp.current -2, toggles.rage false → стало hp.current -2, conditions:prone, toggles.rage false, vitals.manual:prone` |
| 32 | `[rage at zero hit points] conditions` | `нет → prone` |
| 32 | `[rage at zero hit points] rolls/disadvantage/prone` | `нет → all attacks` |
| 22 | `[zero hit points] conditions` | `нет → prone` |
| 22 | `[zero hit points] rolls/disadvantage/prone` | `нет → all attacks` |
| 9 | `кнопки [last hit points]: hits` | `было hp.current -2, toggles.rage false, profiles.warrior.damaged → стало hp.current -2, conditions:prone, toggles.rage false, profiles.warrior.damaged, vital…` |
| 8 | `кнопки [raging, last hit points]: hits` | `было hp.current -2, toggles.rage false, profiles.warrior.damaged, profiles.warrior.ended, no vitals.rageSeconds → стало hp.current -2, conditions:prone, togg…` |
| 1 | `кнопки [rage at zero hit points]: condition:prone` | `нет → row 0ft, card 0ft 0/245 0 +1 4 -1 +2 13 +10ft 6 16 60ft 2, no conditions:prone, no vitals.manual:prone, card 0 1 2 3 4 5 6, vitals.active.received:guid…` |
| 1 | `кнопки [rage at zero hit points]: condition:prone` | `нет → row 0ft, card 0ft 0/241 0 +1 4 -1 +2 13 +10ft 6 16 60ft 2, no conditions:prone, no vitals.manual:prone, card 0 1 2 3 4 5 6, vitals.active.received:guid…` |
| 1 | `кнопки [rage at zero hit points]: condition:prone` | `нет → row 0ft, card 0ft 0/245 0 +1 4 -1 +2 13 +10ft 6 16 60ft 2, no conditions:prone, no vitals.manual:prone, card 0 1 2 3 4 5 6, vitals.active.received:guid…` |
| 1 | `кнопки [rage at zero hit points]: condition:prone` | `нет → row 0ft, card 0ft 0/241 0 +1 4 -1 +2 13 +10ft 6 16 60ft 2, no conditions:prone, no vitals.manual:prone, card 0 1 2 3 4 5 6, vitals.active.received:guid…` |
| 1 | `кнопки [rage at zero hit points]: condition:prone` | `нет → row 0ft, card 0ft 0/245 0 +1 4 -1 +2 13 +10ft 6 16 60ft 2, no conditions:prone, no vitals.manual:prone, card 0 1 2 3 4 5 6, vitals.active.received:guid…` |

Ещё 3 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** C-08. Печатные страницы вместо страниц PDF, урон, спасброски и рост за круг у 29 заклинаний по книгам

Лист после `24cac13`, Core `1.1.0-rework.4df7ee81941d`. Изменилось значений: 1441, героев: 334.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 11 | `magic/spells/cleric/forbiddance` | `6 ritual → 6 ritual; 5d10` |
| 11 | `magic/spells/cleric/temple-of-the-gods` | `7 → 7; save cha other` |
| 11 | `magic/spells/cleric/holy-aura` | `8 concentration → 8 concentration; save con other` |
| 10 | `кнопки [rage]: feature:rage` | `было card 1 +2 1min 3/3 49 2 3 4 6 5 12 17 → стало card 1 +2 1min 3/3 48 2 3 4 6 5 12 17` |
| 9 | `кнопки [rage]: feature:rage` | `было card 1 +3 1min 4/4 49 +2 2 3 4 6 5 12 17 → стало card 1 +3 1min 4/4 48 +2 2 3 4 6 5 12 17` |
| 8 | `кнопки [rage]: feature:rage` | `было card +4 1min 1 49 +2 2 3 4 6 5 12 17 → стало card +4 1min 1 48 +2 2 3 4 6 5 12 17` |
| 8 | `кнопки [rage, next turn]: feature:rage` | `было card +4 1min 1 49 +2 2 3 4 6 5 12 17 → стало card +4 1min 1 48 +2 2 3 4 6 5 12 17` |
| 8 | `кнопки [rage without an attack]: feature:rage` | `было card +4 1min 1 49 +2 2 3 4 6 5 12 17 → стало card +4 1min 1 48 +2 2 3 4 6 5 12 17` |
| 8 | `кнопки [rage in plate]: feature:rage` | `было card +4 1min 1 49 +2 2 3 4 6 5 12 17 → стало card +4 1min 1 48 +2 2 3 4 6 5 12 17` |
| 8 | `кнопки [rage reckless]: feature:rage` | `было card +4 1min 1 49 +2 2 3 4 6 5 12 17 → стало card +4 1min 1 48 +2 2 3 4 6 5 12 17` |
| 8 | `кнопки [critical hit]: feature:rage` | `было card +4 1min 1 49 +2 2 3 4 6 5 12 17 → стало card +4 1min 1 48 +2 2 3 4 6 5 12 17` |
| 8 | `magic/spells/ranger/conjure-barrage` | `3; save dex half → 3; save dex half; 3d8` |

Ещё 1053 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** C-04 и C-03, PHB RU, с. 290-292, 285 и 218. Ослеплённый, лежащий и опутанный бьют с помехой, невидимый с преимуществом, опутанный с помехой спасает ЛОВ, беспомощный проваливает СИЛ и ЛОВ без броска, «Ускорение» даёт преимущество на ЛОВ. В окне состояний новые кнопки «Наложили другие»

Лист после `7f41d0c`, Core `1.1.0-rework.717874deae3e`. Изменилось значений: 257, героев: 46.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 22 | `[blinded] rolls/disadvantage/blinded` | `нет → all attacks` |
| 22 | `[invisible] rolls/advantage/invisible` | `нет → all attacks` |
| 22 | `[paralyzed] rolls/fails without a roll` | `нет → save str, save dex` |
| 22 | `[petrified] rolls/fails without a roll` | `нет → save str, save dex` |
| 22 | `[prone] rolls/disadvantage/prone` | `нет → all attacks` |
| 22 | `[restrained] rolls/disadvantage/restrained` | `нет → all attacks, save dex` |
| 22 | `[stunned] rolls/fails without a roll` | `нет → save str, save dex` |
| 22 | `[unconscious] rolls/fails without a roll` | `нет → save str, save dex` |
| 22 | `[haste] rolls/advantage/haste` | `нет → save dex` |
| 22 | `[greater-invisibility] rolls/advantage/invisible` | `нет → all attacks` |
| 15 | `[empty body] rolls/advantage/invisible` | `нет → all attacks` |
| 8 | `[natures veil] rolls/advantage/invisible` | `нет → all attacks` |

Ещё 14 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** B-04, B-05. Временные бонусы, ход, состояния и ноль хитов не входят в профиль стола. Истощение делит всю скорость, PHB, с. 291

Лист после `36153bf`, Core `1.1.0-rework.dc550ae9ed16`. Изменилось значений: 2052, героев: 257.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 31 | `[wrathful smite] table/labels` | `нет → wrathful-smite 1` |
| 24 | `[rage at zero hit points] table/speed` | `0 → 40` |
| 22 | `[blinded] table/labels` | `нет → -` |
| 22 | `[charmed] table/labels` | `нет → -` |
| 22 | `[deafened] table/labels` | `нет → -` |
| 22 | `[frightened] table/labels` | `нет → -` |
| 22 | `[incapacitated] table/labels` | `нет → -` |
| 22 | `[invisible] table/labels` | `нет → -` |
| 22 | `[poisoned] table/labels` | `нет → -` |
| 22 | `[bless] table/labels` | `нет → bless 1` |
| 22 | `[fly] table/labels` | `нет → fly 60 10` |
| 22 | `[greater-invisibility] table/labels` | `нет → greater-invisibility 1, -` |

Ещё 727 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** Z-02. В слепок добавлены нажатия кнопок и таблицы каталога. Расчёт листа не менялся

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Изменилось значений: 65, героев: 31.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 31 | `[wrathful smite]` | ` нет → появилось` |
| 1 | `кнопки [wrathful smite]: greataxe` | `нет → row 20 +6 1d12+3 5ft 1d12+3, d20+6; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +6 21 +2 +3 +1 2d…` |
| 1 | `кнопки [wrathful smite]: blowgun` | `нет → row 20 +8 6 25/100ft +3, d20+8; inventory.ammunition-3.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, c…` |
| 1 | `кнопки [wrathful smite]: greatsword` | `нет → row 20 +9 2d6+5 5ft 2d6+5, d20+9; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +9 24 +2 +4 +3 1 2 …` |
| 1 | `кнопки [wrathful smite]: crossbow-hand` | `нет → row 20 +6 1d6+2 30/120ft 1d6+2, d20+6; inventory.crossbow-bolt.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weap…` |
| 1 | `кнопки [wrathful smite]: halberd` | `нет → row +3 20 +14 1d10+8 10ft 1d10+8, d20+14; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card +3 15 20 +14 29 +…` |
| 1 | `кнопки [wrathful smite]: crossbow-heavy` | `нет → row 20 +9 1d10+3 100/400ft +1 1d10+3, d20+9; inventory.ammunition-1.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack…` |
| 1 | `кнопки [wrathful smite]: whip` | `нет → row +1 20 +7 1d4+4 10ft 1d4+4, d20+7; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card +1 15 20 +7 22 +3 1 2…` |
| 1 | `кнопки [wrathful smite]: flail` | `нет → row +2 20 +10 1d8+6 1d8 5ft 1d8+6 1d8, d20+10; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card +2 15 20 +10…` |
| 1 | `кнопки [wrathful smite]: glaive` | `нет → row +3 20 +14 1d10+8 1d8 10ft 1d10+8 1d8, d20+14; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card +3 15 20 …` |
| 1 | `кнопки [wrathful smite]: greataxe` | `нет → row 20 +7 1d12+4 5ft 1d12+4, d20+7; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +7 22 +3 +1 1 2 3…` |
| 1 | `кнопки [wrathful smite]: halberd` | `нет → row 20 +8 1d10+4 1d8 10ft 1d10+4 1d8, d20+8; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +8 23 +4…` |

Ещё 23 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** черновая запись для настройки

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Изменилось значений: 657, героев: 288.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 15 | `кнопки [wounded form]: beastact:multiattack` | `row 2, turn.action, turn.once.beast:fist +2 → нет` |
| 15 | `кнопки [wounded form]: beastact:fist` | `row 1d6+3 5ft 20 +5, d20+5; turn.action, turn.attacks +1, card 15 20 +5 5ft 1d6+3 1d6+3, 1d6+3 bludgeoning, card 5 6 +3 8 1d6+3 1d6 1d6 3, row 1d6+3 20 +5, d…` |
| 15 | `кнопки [wounded form]: beastact:rock` | `row 1d6+3 25ft 20 +5, d20+5; turn.action, turn.attacks +1, card 15 20 +5 25ft 1d6+3 1d6+3, 1d6+3 bludgeoning, card 5 6 +3 8 1d6+3 1d6 1d6 3 → нет` |
| 12 | `кнопки [initiative with nothing left]: die:D20` | `нет → row 20 +1, d20+1, card 15 20 +1 16` |
| 12 | `кнопки [initiative with nothing left]: die:D20` | `нет → row 20 +0, d20+0, card 15 20 +0` |
| 12 | `кнопки [initiative with nothing left]: die:D20` | `нет → row 20 +2, d20+2, card 15 20 +2 17` |
| 10 | `кнопки: dart` | `row 20 +5 1d4+2 20/60ft 1d4+2, d20+5; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +5 +2 +3, 1d4+2 pierc…` |
| 9 | `кнопки [wounded form]: die:D20` | `row 20 +2, d20+2, card 15 20 +2 17 → нет` |
| 6 | `кнопки: dart` | `row 20 +4 1d4+1 20/60ft 1d4+1, d20+4; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +4 19 +1 +3, 1d4+1 pi…` |
| 5 | `кнопки [critical hit]: dart` | `row 20 +7 1d4+1 20/60ft 1d4+1, d20+7; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 20 +7 27 +1 +6, 2d4+1 pierc…` |
| 5 | `кнопки [initiative with nothing left]: die:D20` | `нет → row 20 +5, d20+5; used.ki -4, card 15 20 +5` |
| 4 | `кнопки: dart` | `row 20 +9 1d4+3 20/60ft 1d4+3, d20+9; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +9 24 +3 +6, 1d4+3 pi…` |

Ещё 458 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** черновая запись для настройки

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Изменилось значений: 65, героев: 34.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 2 | `кнопки [wounded form]: moon-combat-wild-shape#1` | `было vitals.form.current +6 → стало heal 3d8, card 6 8 18 3d8 3d8 3d8` |
| 2 | `кнопки: great-old-one-entropic-ward#0` | `было card 1 0/1 6 111` |
| 1 | `кнопки: artillerist-eldritch-cannon#0` | `другой порядок: row 5ft, card 0/1 1/1 2d8 13 5ft choose-3, used.eldritch-cannon +1, profiles.artificer.cannons.00000000-0000-4000-8000-000000000001.uid 00000…` |
| 1 | `кнопки: artillerist-eldritch-cannon#0` | `другой порядок: row 5ft, card 0/1 1/1 3d8 16 5ft choose-3, used.eldritch-cannon +1, profiles.artificer.cannons.00000000-0000-4000-8000-000000000001.uid 00000…` |
| 1 | `кнопки: spell:jump` | `было slotsUsed.2 +1, concentration jump, turn.action, concentrationSlot +3` |
| 1 | `кнопки: artillerist-eldritch-cannon#0` | `было d20+10; turn.bonus, card 15 20 +10 25 +6 +4, card 1/2 0/1 18 100/100hp 60min 3d8 5ft 20 +10 120ft 10ft +2 3d8 20ft 4 3 2 1 choose-3` |
| 1 | `кнопки: spell:tashas-caustic-brew` | `было 1d8+4d4 acid note 1d8+4 4, card 6 8 3 4 18 1d8+4 1d8+4 1d8 4d4 1d8 4d4 12` |
| 1 | `кнопки [everything spent]: artillerist-eldritch-cannon#0` | `другой порядок: row 5ft, card 0/2 0/1 3d8 18 5ft 1 0 choose-3, slotsUsed.4 +1, profiles.artificer.cannons.00000000-0000-4000-8000-000000000001.uid 00000000-0…` |
| 1 | `кнопки [cannon fire]: artillerist-eldritch-cannon#0` | `другой порядок: row 100hp, card 2/2 1/1 1 2 18 100/100hp 60min 15ft 3d8 10ft +2 3d8 20ft choose-2, 3d8 fire says 9 note 15ft; turn.bonus, turn.once.artilleri…` |
| 1 | `кнопки [cannon force]: artillerist-eldritch-cannon#0` | `другой порядок: row 100hp, card 2/2 1/1 1 2 18 100/100hp 60min 3d8 5ft 20 +10 120ft 10ft +2 3d8 20ft choose-2, d20+10; turn.bonus, turn.once.artillerist:cann…` |
| 1 | `кнопки [cannon protect]: artillerist-eldritch-cannon#0` | `другой порядок: row 100hp, card 2/2 1/1 1 2 18 100/100hp 60min 10ft 1d8+4 +2 3d8 20ft choose-2, temp 1d8+4 says 10ft 10; hp.temp +10, turn.bonus, turn.once.a…` |
| 1 | `кнопки: spell:greater-invisibility` | `было slotsUsed.5 +1, concentration greater-invisibility, concentrationSlot +6, turn.action, effects.greater-invisibility.id greater-invisibility, effects.gre…` |

Ещё 51 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** черновая запись для настройки

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Изменилось значений: 179, героев: 104.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 9 | `кнопки [empty body]: condition:invisible` | `было no conditions:blinded, no vitals.manual:blinded, no conditions:deafened, no vitals.manual:deafened → стало conditions:frightened, vitals.manual:frighten…` |
| 4 | `кнопки [raging, last hit points]: hits` | `стало card 245 2 1 3` |
| 4 | `кнопки [natures veil]: condition:invisible` | `было conditions:invisible, vitals.manual:invisible, no conditions:blinded, no vitals.manual:blinded → стало conditions:charmed, vitals.manual:charmed, condit…` |
| 4 | `кнопки [blast at a hexed target]: spell:eldritch-blast` | `другой порядок: row 2 1d10 120ft 20 +6, card 1day 2 1d10 120ft 20 +6 1 +3 1d10 11 1d10 1d10 5 17 240 1d10 1d10, d20+6, card 15 20 +6 21 +3, 1d10 force note 1…` |
| 3 | `кнопки [raging, last hit points]: hits` | `стало card 241 2 1 3` |
| 3 | `кнопки [blast at a hexed target]: spell:eldritch-blast` | `было card 2/3 2 1 8 10 5 6 13 1d10 1d6 1d10 1d6, card 3/3 3 1 13 2 15 20 +8 23 +4 1d6, card 2/3 2 1 13 8 10 1d10 1d10 1d10, card 3/3 3 1 2 13 15 20 +8 23 +4 …` |
| 2 | `кнопки [elixirs]: alchemist-experimental-elixir#1` | `стало temp 2d6+3 says 13; hp.temp +13, no profiles.artificer.reagents.bonus, card 5 6 +3 13 2d6+3 2d6 2d6 10 3, card 2d4+3 2d6+3 1, card 1d4 1min 2d6+3 1, ca…` |
| 2 | `кнопки [last hit points]: hits` | `стало hp.current -1, turn.reaction, no profiles.artificer.infusions.crystal, hp.current -1, turn.reaction, no profiles.artificer.infusions.signet-ring, hp.cu…` |
| 2 | `кнопки [wounded form]: moon-combat-wild-shape#1` | `было heal 1d8 ~91c8b0bd, heal 2d8 ~91c8b0bd, heal 3d8 ~91c8b0bd, card 6 8 18 3d8 3d8 3d8 → стало heal 1d8, vitals.form.current +6, heal 2d8` |
| 2 | `кнопки: discipline-eternal-mountain-defense#0` | `другой порядок: row 17 5, card 6 5 1h, card 1day 5 20/20 1h 100 233, used.ki +5, concentration stoneskin, turn.action, concentrationSlot +4, effects.stoneski…` |
| 2 | `кнопки: discipline-flames-of-the-phoenix#0` | `другой порядок: row 4, card 6 4 5 8d6 150ft 16 20ft, card 6 4 5 9d6 150ft 16 20ft, card 6 4 5 10d6 150ft 16 20ft, card 1day 4 20/20 8d6 8 48 20ft 150ft 16 6 …` |
| 2 | `кнопки: discipline-gong-of-the-summit#0` | `другой порядок: row 3, card 6 3 4 5 3d8 60ft 16 10ft, card 6 3 4 5 4d8 60ft 16 10ft, card 6 3 4 5 5d8 60ft 16 10ft, card 6 3 4 5 6d8 60ft 16 10ft, card 1day …` |

Ещё 133 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** черновая запись для настройки

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Изменилось значений: 876, героев: 263.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 17 | `кнопки [rage]: screen` | `нет → toggles.rage false, profiles.warrior.ended, turn.bonus, no vitals.rageSeconds` |
| 10 | `кнопки [rage]: feature:rage` | `нет → row 10rnd +2, card 1 +2 1min 3/3 49 2 3 4 6 5 12 17` |
| 10 | `кнопки: dart` | `нет → row 20 +5 1d4+2 20/60ft 1d4+2, d20+5; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +5 +2 +3, 1d4+2…` |
| 8 | `кнопки [rage]: feature:rage` | `нет → row 10rnd +3, card 1 +3 1min 4/4 49 +2 2 3 4 6 5 12 17` |
| 6 | `кнопки: dart` | `нет → row 20 +4 1d4+1 20/60ft 1d4+1, d20+4; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +4 19 +1 +3, 1d…` |
| 5 | `кнопки [rage]: unarmed` | `нет → row 20 +7 7 5ft, d20+7; profiles.warrior.first, profiles.warrior.attacked, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:…` |
| 4 | `кнопки: crossbow-light` | `нет → row 20 +6 1d8+4 80/320ft +3 1d8+4, d20+6; inventory.ammunition-3.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:we…` |
| 3 | `кнопки [rage]: unarmed` | `нет → row 20 +5 5 5ft, d20+5; profiles.warrior.first, profiles.warrior.attacked, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:…` |
| 3 | `кнопки: quarterstaff` | `нет → row +2 20 +5 1d6+1 5ft 1d6+1, d20+5; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, turn.once.attack:monk +1, c…` |
| 3 | `кнопки: dart` | `нет → row 20 +3 1d4 20/60ft 1d4, d20+3; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 15 20 +3 18 +0, 1d4 pierc…` |
| 3 | `кнопки: sling` | `нет → row 20 +8 1d4+4 30/120ft +2 1d4+4, d20+8; inventory.ammunition-2.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:we…` |
| 3 | `кнопки [hexblade curse]: screen` | `нет → no turn.bonus` |

Ещё 743 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** черновая запись для настройки

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Изменилось значений: 5095, героев: 430.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 420 | `limits/attune` | `нет → 3` |
| 367 | `limits/sleep` | `нет → 6h` |
| 296 | `[cast highest] limits/attacks` | `нет → 0 left` |
| 279 | `[cast concentration] limits/attacks` | `нет → 0 left` |
| 253 | `limits/attacks` | `нет → 1 left` |
| 253 | `[attacked] limits/attacks` | `нет → 0 left` |
| 142 | `limits/attacks` | `нет → 2 left` |
| 142 | `[attacked] limits/attacks` | `нет → 1 left` |
| 63 | `limits/sleep` | `нет → 4h` |
| 44 | `[уровень 4] limits/attacks` | `нет → 1 left` |
| 37 | `[flurry of blows] limits/attacks` | `нет → 0 left` |
| 34 | `[intervention answered] limits/attacks` | `нет → 0 left` |

Ещё 1869 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** черновая запись для настройки

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Новых героев: 6. Изменилось значений: 228, героев: 2.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 1 | `кнопки: spell:beacon-of-hope` | `row 30ft, card 1day 30ft 1min 238 1/2, slotsUsed.2 +1, concentration beacon-of-hope, concentrationSlot +3, turn.action, effects.beacon-of-hope.id beacon-of-h…` |
| 1 | `герой: raceId` | `genasi → gnome` |
| 1 | `герой: backgroundId` | `soldier → acolyte` |
| 1 | `герой: classes` | `было [object Object] → стало [object Object]` |
| 1 | `герой: asi/cleric:4/featId` | `piercer → fade-away` |
| 1 | `герой: asi/cleric:12/featId` | `poisoner → squat-nimbleness` |
| 1 | `герой: asi/cleric:19/featId` | `polearm-master → telekinetic` |
| 1 | `герой: skills` | `было insight → стало history` |
| 1 | `герой: languages` | `нет → draconic, dwarvish` |
| 1 | `герой: choices/feat:fade-away#0` | `нет → int` |
| 1 | `герой: choices/feat:squat-nimbleness#0` | `нет → dex` |
| 1 | `герой: choices/feat:squat-nimbleness#2` | `нет → acrobatics` |

Ещё 216 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** черновая запись для настройки

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Изменилось значений: 319, героев: 123.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 8 | `кнопки [critical hit]: feature:rage` | `нет → row 10rnd +4, card +4 1min 1 49 +2 2 3 4 6 5 12 17` |
| 8 | `кнопки [critical hit]: screen` | `нет → toggles.rage false, profiles.warrior.ended, turn.bonus, no vitals.rageSeconds` |
| 5 | `кнопки [critical hit]: dart` | `нет → row 1d4+1 20/60ft 20 +7, d20+7; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 20 +7 27 +1 +6, 2d4+1 pierc…` |
| 4 | `кнопки [critical hit]: dart` | `нет → row 1d4+3 20/60ft 20 +9, d20+9; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 20 +9 29 +3 +6, 2d4+3 pierc…` |
| 2 | `кнопки [critical hit]: unarmed` | `нет → row 10 20 +11, d20+11; profiles.warrior.first, profiles.warrior.attacked, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:u…` |
| 2 | `кнопки [critical hit]: dart` | `нет → row 1d4+4 20/60ft 20 +10, d20+10; turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1, card 20 +10 30 +4 +6, 2d4+4 pi…` |
| 2 | `кнопки [critical hit]: sling` | `нет → row 1d4+6 30/120ft +3 20 20 +12, d20+12; inventory.ammunition-3.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:wea…` |
| 2 | `кнопки [critical hit]: crossbow-heavy` | `нет → row 1d10+3 100/400ft +1 20 20 +9, d20+9; inventory.ammunition-1.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:wea…` |
| 2 | `кнопки [critical hit]: sling` | `нет → row 1d4+2 30/120ft +1 20 20 +8, d20+8; inventory.ammunition-1.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapo…` |
| 2 | `кнопки [hexblade curse]: feature:hexblade-hexblades-curse` | `стало row 19 20 1min, row 1min 19 20 +6` |
| 2 | `кнопки [critical hit]: blowgun` | `нет → row 1 25/100ft 20 20 +6, d20+6; inventory.blowgun-needle.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:weapon +1,…` |
| 2 | `кнопки [critical hit]: crossbow-heavy` | `нет → row 1d10+2 100/400ft +2 20 20 +8, d20+8; inventory.ammunition-2.qty -1, turn.action, turn.attacks +1, turn.once.attack:attempt +1, turn.once.attack:wea…` |

Ещё 272 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** черновая запись для настройки

Лист после `f1816d0`, Core `1.1.0-rework.983c54adb272`. Новых героев: 13. Изменилось значений: 17643, героев: 411.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 151 | `table/level` | `нет → 20` |
| 111 | `table/level` | `нет → 5` |
| 111 | `table/level` | `нет → 11` |
| 57 | `[уровень 1] hitDice` | `нет → 1d8` |
| 57 | `[уровень 2] hitDice` | `нет → 2d8` |
| 57 | `[уровень 3] hitDice` | `нет → 3d8` |
| 57 | `[уровень 4] hitDice` | `нет → 4d8` |
| 57 | `[уровень 5] hitDice` | `нет → 5d8` |
| 57 | `[уровень 6] hitDice` | `нет → 6d8` |
| 57 | `[уровень 7] hitDice` | `нет → 7d8` |
| 57 | `[уровень 8] hitDice` | `нет → 8d8` |
| 57 | `[уровень 9] hitDice` | `нет → 9d8` |

Ещё 8177 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** Z-04. Схваченный, опутанный, парализованный, ошеломлённый, окаменевший и бессознательный герой передаёт столу собственную скорость, движение останавливает сам стол: PHB, с. 290-292. Раньше профиль с нулём не проходил проверку, и герой отключался

Лист после `6d98b49`, Core `1.1.0-rework.1a4640079528`. Изменилось значений: 276, героев: 22.

| Героев | Где | Было → стало |
| ---: | --- | --- |
| 22 | `[grappled] table/schema` | `refused: profile custom → ok` |
| 22 | `[paralyzed] table/schema` | `refused: profile custom → ok` |
| 22 | `[petrified] table/schema` | `refused: profile custom → ok` |
| 22 | `[restrained] table/schema` | `refused: profile custom → ok` |
| 22 | `[stunned] table/schema` | `refused: profile custom → ok` |
| 22 | `[unconscious] table/schema` | `refused: profile custom → ok` |
| 13 | `[grappled] table/speed` | `0 → 30` |
| 13 | `[paralyzed] table/speed` | `0 → 30` |
| 13 | `[petrified] table/speed` | `0 → 30` |
| 13 | `[restrained] table/speed` | `0 → 30` |
| 13 | `[stunned] table/speed` | `0 → 30` |
| 13 | `[unconscious] table/speed` | `0 → 30` |

Ещё 42 видов изменений — в самих файлах героев.

## 23 декабря 2026 года

**Причина.** Z-02. Первая запись: нынешний расчёт листа 6adf220 на Core 521b16b, до переделки.

Лист после `5e6a3f8`, Core `521b16b`. Новых героев: 411.
