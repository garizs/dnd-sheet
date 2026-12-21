// Run after review-classes.mjs. Hashes belong to screenshots inspected in
// person. A new screenshot requires a new reading before updating this table.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { phones, referencePhone } from "./viewports.mjs";

const reviewed = [
  ["artificer", "Руна 39/52, КД 19. Под мечом 1к8 + 5 с атакой +8 виден приказ за ▲. У защитника КД 15, 41/41 и Уклонение. В реакциях Проблеск 4/4 и Щит I+. Усилитель разума на доспехе 4/4, цена 1 заряд, причина отказа «Нет концентрации».", [
    ["equipment/artificer-01/main.png", "04ce5dccc8ec1ed12faf3f4d038dc073a77a387feb4096e6826fc3cf972a2c74"],
  ]],
  ["barbarian", "Руна 55/55, КД 15, ярость 3/3. Вход в ярость за единицу. Видны две попытки, Безрассудная атака, секира 1к12 + 4, удар без оружия на 5 и провоцированная атака секирой. У всех трёх бросков +7.", [
    ["gameplay/barbarian-01/before.png", "3838b411fcf536cae99c8991ba2f46fe5bc52bea484001f43fbb16d649748073"],
  ]],
  ["bard", "Тея 29/38, КД 13. Одна нота к8 из четырёх, Вдохновить за ▲ и Острое словцо за ◆. Рапира +5, Гипнотический узор на минуту, III 1/2 и Злая насмешка 2к4 с МДР 15 читаются полностью.", [
    ["resources/RES-01-before.png", "f09ead8798aa8e4cdb298659a972bc94a4d3882660c511ec21741faee80faa76"],
  ]],
  ["cleric", "Лада 35/45, КД 18. Канал 2/2, Сохранение жизни до 30 хитов, Изгнание нежити с МДР 15, реакция, Благословение и ячейки. У Священного пламени видны 2к8 излучением, 60 фт и ЛОВ 15.", [
    ["divine/cleric-22/before.png", "2e0e06d15f5011b6c29a629679f7b385084315012899b09bf89a86c42f6e453e"],
  ]],
  ["druid", "Веда 23/33 с КД 16 и двумя обликами. У волка 37/37, КД 14, исходные хиты и 1/2. Видны укус, возврат за ▲, причина отказа в лечении, реакция, молния, повтор 3к10 и ячейки. Запрет заклинаний виден в Бою и над неактивной кнопкой Лечащего слова.", [
    ["divine/druid-01/before.png", "f395965fd862b6bb9f59b04461b493b8da0230df82a47224a99240565c014d66"],
    ["divine/druid-03/before.png", "56528a35daa1464d83c78def009fec20b3be0d407382512b72fa6b438c2d5c33"],
    ["divine/druid-03/blocked.png", "915058be726ea953d59009c38f224c068a53da8090a24cf6f794707f6ac6ffec"],
  ]],
  ["fighter", "Рада 31/44, КД 18. Превосходство 4/4 к8, меч 1к8 + 6 с атакой +7, варианты Сл 15, Всплеск и Второе дыхание 1к10 + 5. В обеих строках реакций видны название, условие и цена.", [
    ["gameplay/fighter-01/before.png", "08ce29d5e6de5e8d6319b7024c41f9664ecec43ae942feddf05866a1d028ba33"],
  ]],
  ["monk", "Лев 27/38, КД 17. Ци 3/5, две попытки, кинжал и кулак с +6, четыре бонусных варианта. Шквал и Боевые искусства приглушены, у бесплатного удара стрелка. Над навигацией виден заголовок реакций, сами реакции ниже.", [
    ["martial/monk-01/opening.png", "cd09fd0a19b1316b9bf9c8b4240ac2726017b7d39204305f5a8a371ffd6787f9"],
  ]],
  ["paladin", "Ада 41/52, КД 18. Канал 1/1, аура +3 в 10 фт, две попытки, Защита и провоцированная атака. Наложение рук 30/30 видно целиком, у Божественного чувства только название.", [
    ["gearart/paladin-01-start.png", "0c2661cbdbadd655671c6c1cc713bbc8332e2a01914eb4bc2b9a6650e2a4199f"],
  ]],
  ["ranger", "Ива 38/44, КД 16. Двадцать стрел, лук +9 на 150/600 фт и две попытки. Цель метки — огр, бонус занят. Ячейки I 3/4 и II 2/2. Лечение ран 1к8 + 3 с ценой I приглушено.", [
    ["equipment/ranger-01/mark-reload.png", "0d033b4473daa42e0a8cd61c67c6642ea3458365d62c1ece3c8b686852d5df2e"],
  ]],
  ["rogue", "Ника 38/38, КД 16. Скрытая атака +3к6 ещё не применена. Меч и кинжал с +7, отдельное метание кинжала, Хитрое действие, Быстрые руки и обе реакции видны целиком.", [
    ["martial/rogue-01/start-thief.png", "99d5ba622d00ad7605422057cca7217bdc933084643d4d09a90c6dc720df3568"],
  ]],
  ["sorcerer", "Нара 31/37, КД 15. Запас 5/5, создание ячейки доступно, получение единиц приглушено. Щит I+ с условием, кинжал +5, Паутина и II 2/3. В фильтре III видны Огненный шар 8к6 и Полёт 60 фт.", [
    ["casters/quick/start.png", "860a964816c3d7f7d3a45652c62d8d54ff924b23ff972174917c54b21ed826c7"],
  ]],
  ["warlock", "Рен 28/38, КД 13. Адское возмездие 4к10 за Договор III, ЛОВ 15 и условие «Получен урон». Кинжал +5, Сглаз на огре, СИЛ, 7 ч 50 мин, Договор III 1/2. У Мистического заряда видны 2 × (1к10 + 4), 120 фт и +7.", [
    ["resources/warlock-01-start.png", "75e8acabc5ad9463d68bef9842cd403b327c8e98c4513735cc9ea9e53e34c16b"],
  ]],
  ["wizard", "Мира 21/27, КД 13. Паутина, ячейки и фильтр над четырьмя заговорами. У Луча холода 2к8 и +7, у Огненного снаряда 2к10 и +7. Ниже видна Волшебная стрела 3 × (1к4 + 1).", [
    ["casters/wizard/combat.png", "876ce402cfd14b228827a873c8839dc40a75cd97e6e26b24c2627032170d3f37"],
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
