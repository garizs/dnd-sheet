// Run after review-classes.mjs. Hashes belong to screenshots inspected in
// person. A new screenshot requires a new reading before updating this table.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { phones, referencePhone } from "./viewports.mjs";

const reviewed = [
  ["artificer", "Руна 39/52, КД 19. Приказ защитнику с КД 15 и 41/41 выше меча 1к8 + 5, +8. В самой строке приказа нет знака цены ▲. До прокрутки видны Щит I+ и Проблеск +4, 4/4. Без концентрации нет строки Усилителя разума, проверка расхода отдельная.", [
    ["equipment/artificer-01/main.png", "1388da957f25cf134c2e92c63095d4fc598c6b13c685eebdb701989f7447f1f4"],
  ]],
  ["barbarian", "Руна 55/55, КД 15, ярость 3/3. Войти в ярость можно за одну единицу. Над секирой 1к12 + 4 и ударом без оружия видна Безрассудная атака. Оба броска с +7, ниже провоцированная атака.", [
    ["gameplay/barbarian-01/before.png", "cb327dfe666ccf05a0113248b2097a735525c3bf47bd91f0e6d8a69e96093f66"],
  ]],
  ["bard", "Тея 29/38. Одна нота из четырёх, к8 и две цены по ноте за разные действия. Рапира +5, Гипнотический узор, ячейка III 1/2 и Злая насмешка 2к4 с МДР 15 видны полностью.", [
    ["resources/RES-01-before.png", "7622c22ec396003fc7cd5f10431445315795e6dacc207854ab86087dd02e9663"],
  ]],
  ["cleric", "Лада 35/45. Два деления канала 2/2, Сохранение жизни до 30 хитов, изгнание МДР 15, реакция, Благословение и ячейки. Священное пламя 2к8 с ЛОВ 15 видно полностью.", [
    ["divine/cleric-22/before.png", "e242fe3a7c1de103a7e796d28c33bd885eb36a3ea81e9a46fb22fe95525f3a1e"],
  ]],
  ["druid", "Веда 23/33 с КД 16 и двумя обликами. У волка 37/37, КД 14, исходные хиты, 1/2, укус, возврат и лечение с причиной отказа. Видны реакция, молния, повтор и ячейки. Запрет заклинаний повторён в карточке Лечащего слова над неактивной кнопкой.", [
    ["divine/druid-01/before.png", "45b0156b181ea478b30f3b70ab1ff8f5d0976ebcdcff3facc9cd9f87c56184ec"],
    ["divine/druid-03/before.png", "79aaf0a62ad5e1ebe6045f659ee6d1c94d6339153940c29ee61cf2fc2dc3ceb3"],
    ["divine/druid-03/blocked.png", "c28e34dedde35ba22ff6b4c6cc60d09b2ddbf70e362f5a5e5bd481cd5ba42f42"],
  ]],
  ["fighter", "Рада 31/44. Превосходство 4/4 к8, меч 1к8 + 6 и +7, варианты Сл 15, Всплеск, Второе дыхание 1к10 + 5 и обе реакции читаются без прокрутки.", [
    ["gameplay/fighter-01/before.png", "ce94a96c75301df1aa6cec24c972da054eb979ff109d1e5f48af9d25ad378461"],
  ]],
  ["monk", "Лев 27/38. Три капли из пяти, две попытки, кинжал и кулак +6, четыре бонусных варианта. Шквал и Боевые искусства приглушены, у бесплатного удара стрелка. До прокрутки виден заголовок реакций, сами строки ниже.", [
    ["martial/monk-01/opening.png", "cd09fd0a19b1316b9bf9c8b4240ac2726017b7d39204305f5a8a371ffd6787f9"],
  ]],
  ["paladin", "Ада 41/52. Канал 1/1, аура +3 в 10 фт, две попытки, обе реакции и Наложение рук 30/30. У Божественного чувства видно только название.", [
    ["gearart/paladin-01-start.png", "a1983d2f957a05f509c149dd464a789667bfadb7851bf27bacb2aa9d97af00bc"],
  ]],
  ["ranger", "Ива 38/44. Двадцать стрел, лук +9, две попытки. Метка на огре, бонус занят. Ячейки I 3/4, II 2/2. Лечение ран 1к8 + 3 с ценой I приглушено после метки.", [
    ["equipment/ranger-01/mark-reload.png", "f48daf9b0b8886aebaf40ce89c760ca26a0fd0714edfe832416b5cd7e7d02813"],
  ]],
  ["rogue", "Ника 38/38. Скрытая атака +3к6 ещё не применена. Меч и кинжал +7, отдельный бросок кинжала, оба бонусных действия и обе реакции видны целиком.", [
    ["martial/rogue-01/start-thief.png", "38e7e7e78f89b05775befb4c19a52ee987acb301865eba3112176055e6c8b821"],
  ]],
  ["sorcerer", "Нара 31/37. Пять единиц, оба направления обмена, получение единиц приглушено. Щит I+, кинжал +5, Паутина и II 2/3. В выбранном фильтре III видны Огненный шар 8к6 и Полёт 60 фт.", [
    ["casters/quick/start.png", "058049f182235a4a5951d9478f6414f9682196d1035c65480a038a4c126f0a11"],
  ]],
  ["warlock", "Рен 28/38. Сглаз на огре, СИЛ, 7 ч 50 мин. Договор III 1/2, Адское возмездие за III с ЛОВ 15 и кинжал +5. У Мистического заряда видны обе атаки по 1к10 + 4, 120 фт и +7.", [
    ["resources/warlock-01-start.png", "20aaf85f4c1bb79b977ac45fe76e513c553f9eb5913b6a518ff77f35609df23e"],
  ]],
  ["wizard", "Мира 21/27, КД 13. Паутина, ячейки и фильтр видны над четырьмя заговорами. У Луча холода 2к8 и +7, у Огненного снаряда 2к10 и +7. Ниже видна Волшебная стрела.", [
    ["casters/wizard/combat.png", "c07689a6f41a22598c0c28f09bbb55331f34d02b187d5f97818aca18ae177aad"],
  ]],
];

const root = "test-results/mobile/";
const hash = value => createHash("sha256").update(value).digest("hex");
const data = path => JSON.parse(readFileSync(root + path, "utf8"));
const review = data("review/classes.json");
assert.deepEqual(review.issues, []);
assert.equal(review.classes, 13);
assert.equal(review.scenarios, 271);
assert.equal(review.subclasses, 108);
assert.equal(data("spellart/subclasses.json").entry, review.entry);
assert(review.entry);
const source = ["observations.json", "review/observations.json"].find(path =>
  existsSync(root + path) && hash(readFileSync(root + path)) === review.digest);
assert(source, "Нужен исходный журнал для текущего обзора классов");
const { integration, rows } = data(source);
assert.deepEqual(integration.phones, phones);
assert.equal(integration.textScale, 100);
assert.deepEqual(reviewed.map(([id]) => id).sort(), Object.keys(review.reports).sort());
const frames = reviewed.map(([id, note, samples]) => {
  const spec = "docs/mobile/classes/" + id + ".md";
  const report = review.reports[id];
  assert.equal(hash(readFileSync(spec, "utf8").replace(/\r/g, "")), report.docHash, spec);
  const files = samples.map(([path, sha256]) => {
    const checks = report.checks.filter(c => c.references.includes(path));
    assert(checks.length && rows.some(row => checks.some(c => c.id === row.id)
      && row.observations.some(o => o.evidence.includes(path))), "Нет связи с наблюдением " + path);
    const bytes = readFileSync(root + path);
    assert.equal(hash(bytes), sha256, "Заново сопоставьте кадр с описанием класса " + path);
    const size = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
    assert.deepEqual(size, [referencePhone.width, referencePhone.height], path);
    const geometry = data("geometry/samples/" + path + ".json");
    assert.equal(geometry.file, path);
    assert.equal(geometry.sha256, sha256, path);
    assert.equal(geometry.bundle, review.entry, path);
    assert.deepEqual([geometry.width, geometry.height], size, path);
    assert.equal(geometry.font, 16, path);
    assert.deepEqual(geometry.issues, [], path);
    return { path, size, sha256 };
  });
  return {id, spec, note, files};
});
const count = new Set(frames.flatMap(f => f.files.map(p => p.path))).size;
assert.equal(count, 15);
const result = {
  scope: "Ручная сверка первых экранов на одном опорном телефоне. Кадры подтверждают видимые состояния. Расход, ограничения и действия сверяются отдельно в classes.json.",
  entry: review.entry,
  frames,
};
const body = JSON.stringify(result, null, 2) + "\n";
writeFileSync(root + "review/class-frames.json", body);
console.log({ classes: frames.length, frames: count, entry: review.entry, observations: review.digest, sha256: hash(body) });
