// Formulas and numbers the snapshot does not notice, each with its reason. An entry
// is found by the file and the beginning of its text, so a moved line stays known.
export const known = [
  { file: "Core dist/derive.js", text: '"2d6"', why: "урон дыхания, если его нет в каталоге: он есть у каждого наследия" },
  { file: "Core dist/resources.js", text: "counter.used", why: "расход бесконечного запаса: лист до него не доходит" },
  // The player chooses the dice himself.
  { file: "src/ui/tabs/ItemEditor.tsx", text: '"1к8"', why: "пример в пустом поле редактора вещи" },
  { file: "src/ui/tabs/ItemEditor.tsx", text: '"1к10"', why: "пример в пустом поле редактора вещи" },
  // Not opened by any scene, the die itself is fixed.
  { file: "Core dist/plan.js", text: "{ dice: dice.n ?", why: "план урона: лист пока бросает урон сам, проверяют тесты Core" },
  // The same die or number is seen in another place of the snapshot or has a test of its own.
  { file: "src/ui/roll.ts", text: "\"к\" + d", why: "подпись костей в окне своих кубиков (переброс, кость эффекта): окно слепок не открывает, проверяет OwnDice.test.tsx" },
  { file: "src/ui/OwnDice.tsx", text: "rollDie(sides)", why: "«Пусть кинет лист» в окне своих костей: окно слепок не открывает, какие кости кинуть, решает план, его проверяет plan.test.js в Core" },
  // A record or a comparison, not a number of the rules.
  { file: "Core dist/dice.js", text: '"d" + sides', why: "запись броска к20 для стола" },
  { file: "Core dist/movement.js", text: "6", why: "урон от падения: лист его не бросает, кости проверяет path.test.js в Core" },
  { file: "Core dist/dice.js", text: "criticalCount(Number(n))", why: "урон по герою за столом, лист его не считает" },
  { file: "Core dist/items.js", text: "parseDice(value)", why: "проверяет, что игрок ввёл не больше двадцати костей" },
  { file: "Core dist/items.js", text: "parseDice(base)", why: "только сравнивает кость оружия с костью монаха, результат сравнения в слепке есть" },
  { file: "Core dist/derive.js", text: "(x.item.stats?.weight", why: "лист считает вес сам, в itemGear" },
  { file: "Core dist/featureOptions.js", text: "c.classes.find(e => e.classId === \"sorcerer\"", why: "уровень сравнивается только с первым" },
];
// Для новых исключений сверяем всю формулу в указанной функции.
// Безымянные места и текст на границе обрезки в sites.mjs требуют номера строки.
export const exact = [
  { file: "Core dist/combat.js", kind: "dice", name: "rollWeaponDamage", text: "parseDice(dice)",
    why: "Урон оружия при критическом ударе варвара за столом. В warrior-strikes.test.js удваиваются 2к6 двуручного меча, прибавка +4 остаётся одна. PHB RU, с. 49, 149, 196." },
  { file: "Core dist/combat.js", kind: "dice", name: "rollWeaponDamage", text: "parseDice(more)",
    why: "Дополнительная кость варвара на столе относится к самому оружию. В warrior-strikes.test.js отдельно проверены пятая к6 у меча и кости холода. PHB RU, с. 49, 196." },
  { file: "Core dist/data/forms.js", kind: "dice", name: "mean", text: "parseDice(dice)",
    why: "Выбор самого сильного удара формы для поля по среднему урону. В forms.test.js у бурого медведя выбраны когти 2к6 + 4. Дома таблица зверей и отдельный выбор формы." },
  { file: "Core dist/data/forms.js", kind: "dice", name: "formView", text: "parseDice(d.dice)",
    why: "Прогноз урона формы на столе. В forms.test.js проверены когти бурого медведя 2к6 + 4. Личный лист читает свой список через профиль зверя." },
  { file: "Core dist/data/forms.js", kind: "text", name: "moonDice", text: "level + \"к8\"",
    why: "Боевой дикий облик, PHB RU, с. 69. Приказ на поле на II круге даёт 2к8, в gm-offer.test.ts 24 хита переходят в 31. Личный лист бросает кости в druid.tsx." },
  { file: "Core dist/influence.js", kind: "dice", name: "replacement", text: "{ dice: [{ n: shot.dice.n, d: shot.dice.d }], flat: shot.dice.plus ?? 0 }",
    why: "В бою на поле «Молниевая стрела» заменяет урон лука на 4к8. В spells-effects.test.ts проверены выстрел и взрыв. PHB RU, с. 240." },
  { file: "Core dist/influence.js", kind: "dice", name: "replacement", text: "parseDice(blow.damage)",
    why: "Плашка оружия получает наложение со стола. В resources.test.ts у посоха до «Дубинки» 1к6, после неё 1к8 + 4. PHB RU, с. 224." },
  { file: "Core dist/influence.js", kind: "dice", name: "replacement", text: "{ dice: [{ n: 1, d: die }], flat: flat - 1 + more }",
    why: "Стол меняет единицу урона без оружия на к6. В active.test.js для «Смены обличья» проверены 1к6 + 3 вместо 4 и отдельная прибавка +1. PHB RU, с. 195, 277." },
  { file: "Core dist/influence.js", kind: "dice", name: "replacement", line: 542, text: "{ dice: dice.map((one, i) => i || !die ? one : { ...one, d: Math.max(one.d, die) }), flat:",
    why: "Получив «Дубинку» со стола, плашка посоха заменяет к6 на к8 и учитывает характеристику заклинателя. В resources.test.ts результат 1к8 + 4 до первого удара. PHB RU, с. 224." },
  { file: "Core dist/rewrite.js", kind: "dice", name: "plus", text: "1",
    why: "Слагаемое из одного числа при повышении круга. Ноль костей. Итог проверяет spell-records.test.ts." },
  { file: "Core dist/rewrite.js", kind: "dice", name: "change", line: 154, text: "1",
    why: "Хиты духа при призыве заданы числом, n=0. Дух зверя при IV круге получает 30 хитов. TCE RU, с. 109, spells-spirits.test.ts." },
  { file: "Core dist/rewrite.js", kind: "dice", name: "change", line: 155, text: "1",
    why: "Целебное касание духа небожителя растёт на единицу за круг, n=0. TCE RU, с. 111. В spells-spirits.test.ts на 3 и 4 получаем 17 хитов на V и 18 на VI с исходных 5." },
  { file: "Core dist/rewrite.js", kind: "dice", name: "valued", text: "1",
    why: "Слагаемое без костей. При нуле костей грань к1 не меняет сумму. Итог проверяет spell-records.test.ts." },
  { file: "Core dist/rewrite.js", kind: "dice", name: "more", text: "1",
    why: "Рост эффекта за круг без добавочных костей. При нуле костей грань к1 не участвует в сумме. Итог проверяет spell-records.test.ts." },
  { file: "src/table/rolls.ts", kind: "dice", name: "matches", text: "{ dice: others, flat: expr.flat }",
    why: "Проверка грани к20 по итогу, присланному столом. Личный лист такого ответа не получает. Проверяет src/table/sheet-rules.test.ts, retained physical d20." },
];
export const sameSite = (k, site) => k.file === site.file && k.kind === site.kind &&
  k.name === (site.name ?? null) && k.text === site.text &&
  (k.line === undefined ? k.name !== null && k.text.length < 90 : Number.isInteger(k.line) && k.line === site.line);
export const isKnown = site => exact.some(k => sameSite(k, site)) ||
  known.some(k => k.file === site.file && site.text.startsWith(k.text));
