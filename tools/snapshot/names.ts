// The snapshot goes to a public repository, so a caption of the sheet never gets
// there as text. Every label becomes an identifier: of the feature, the item or
// the race that owns the number, or a short word for a rule of the sheet itself.

import { catalogFor } from "../../src/data/personal";
import { backgroundOf } from "../../src/rules/background";
import type { Character } from "../../src/rules/character";
import { inventoryName, type Sheet } from "../../src/rules/derive";
import { damageId } from "@garizs/dnd-ui/damage";
import { no } from "@garizs/dnd-core/refusals";

const ability: Record<string, string> = { СИЛ: "str", ЛОВ: "dex", ТЕЛ: "con", ИНТ: "int", МДР: "wis", ХАР: "cha" };

/** Captions written by the calculator, not taken from the catalogue. */
const words: Record<string, string> = {
  "Базовое значение": "base", "База": "base", "Бонус мастерства": "prof", "Мастерство": "prof", "Задано вручную": "manual", "По описанию": "printed",
  "Минимум 1": "minimum", "Минимум 1 хит за повышение уровня": "minimum",
  "Бонус мастерства (Алмазная душа)": "diamond-soul", "Компетентность (×2 мастерства)": "expertise",
  "Выдающийся атлет (½ мастерства, вверх)": "remarkable-athlete", "Мастер на все руки (½ мастерства)": "jack-of-all-trades",
  "Первобытный чемпион": "primal-champion", "Аура защиты (сам паладин)": "aura-of-protection",
  "Аура стража · мастерство": "watchers-aura-of-the-sentinel", "Священное оружие": "channel-divinity-sacred-weapon",
  "Без доспеха": "unarmored", "Защита без доспехов": "unarmored-defense",
  "Защита без доспехов (варвар)": "barbarian-unarmored-defense", "Защита без доспехов (монах)": "monk-unarmored-defense",
  "Драконья устойчивость": "draconic-resilience", "Боевой стиль: Оборона": "style-defense", "Боевой стиль: Стрельба": "style-archery",
  "Дуэлянт": "style-dueling", "Магия доспеха": "armor-magic", "Магия щита": "shield-magic", "Магическое оружие": "weapon-magic",
  "Бонус оружия": "weapon-bonus", "магия": "weapon-magic", "оружие": "weapon-bonus", "ярость": "rage",
  "Мантия архимага": "robe-of-the-archmagi", "Доспехи мага": "mage-armor", "Ускорение": "haste",
  "Быстрое передвижение": "fast-movement", "Движение без доспехов": "unarmored-movement",
  "Тяжёлый доспех без нужной СИЛ": "armor-too-heavy", "Дварфийская выдержка": "dwarven-toughness",
  "Ловкое парирование": "agile-parry", "Техника пьяницы": "drunken-technique", "Точное прицеливание": "steady-aim",
  "Нет хитов": "zero-hp", "Истощение": "exhaustion", "Состояние": "condition", "Боевые искусства": "martial-arts",
  "Знания веков": "knowledge-of-the-ages", "Всплеск дикости": "wild-surge", "Угроза из засады": "dread-ambusher",
  "Цветение клинков": "blade-flourish", "Оборонительное цветение": "blade-flourish-defensive",
  "Оружие договора · мастерство": "pact-of-the-blade", "Камень преобразования": "transmuters-stone",
  "Душа изобретения": "soul-of-artifice", "Улучшенная фокусировка": "enhanced-arcane-focus", "Улучшенное оружие": "enhanced-weapon",
  "Движимый магией доспех": "arcane-propulsion-armor", "Лазутчик": "infiltrator",
  "Стремительность · эликсир": "elixir-2", "Устойчивость · эликсир": "elixir-3", "Молот грома": "hammer-of-thunderbolts",
  "Мистическая кара": "eldritch-smite", "Проклятие Ведьмовского клинка": "hexblades-curse", "Психические клинки": "psychic-blades",
  "Древние защитники": "ancestral-protectors", "Метка охотника, по отмеченной цели": "hunters-mark",
  "Улучшенная божественная кара, каждое попадание": "every-hit", "Божественный удар, раз в ход": "once-per-turn",
  "пока клинок пылает": "while-burning", "по дракону": "vs-dragon", "по великану": "vs-giant",
  "по исчадию или нежити": "vs-fiend-undead", "по исчадиям и нежити": "vs-fiend-undead", "по нежити": "vs-undead",
  "Ярость": "rage", "Дикий инстинкт": "feral-instinct", "Мощь великана": "giants-might", "Боевой дух": "fighting-spirit",
  "Безрассудная атака": "reckless-attack", "Обет вражды": "vow-of-enmity", "Энтропическая опека": "entropic-ward",
  "Пустое тело · невидимость": "empty-body", "Ликвидация": "assassinate", "Непоколебимая метка": "unwavering-mark",
  "Шлем осведомлённости": "helm-of-awareness", "Бешенство": "frenzy", "Боевая магия": "war-magic",
  "Особая атака по метке": "unwavering-mark", "Внезапный удар": "sudden-strike", "Второй клинок": "second-blade",
  "Действие Атака": "attack", "Удар второй рукой": "off-hand", "Броня бушующего в бою": "battlerager-armor",
  "Персонаж погиб": "dead", "Нет хитов, персонаж без сознания": "zero-hp",
  "Недееспособность исключает действия и реакции": "incapacitated", "Ручной учёт с мастером": "manual",
  "Не хватает ресурса": "empty", "Нет ци": "empty", "Не хватает ци": "empty", "нет ресурса": "no-resource",
  "закончилось — вернётся после отдыха": "empty", "это доступно только в ваш ход": "not-my-turn", "Доступно в свой ход": "not-my-turn",
  "уже было в этом ходу": "used-this-turn", "Уже применено в этом ходу": "used-this-turn", "Уже в этот ход": "used-this-turn",
  "Уже в этот ход.": "used-this-turn", "сначала завершите действие Атака": "needs-attack",
  "Нужна Атака. Сначала завершите действие «Атака».": "needs-attack", "Нужна Атака. Сначала завершите действие «Атака»": "needs-attack",
  "Нужно действие «Атака»": "needs-attack", "Нужна Атака оружием монаха или безоружным ударом": "needs-monk-attack",
  "сначала завершите дополнительные атаки": "attacks-left", "ярость уже активна": "already-raging", "Надет щит": "shield-worn",
  "Надет доспех": "armor-worn", "нет ячеек колдуна": "no-pact-slot", "Нет ячейки договора": "no-pact-slot",
  "Нет ячеек колдуна": "no-pact-slot", "откровение недоступно": "no-revelation", "откровение уже использовано": "used",
  "сначала примите облик": "needs-form", "Воззвание потрачено до долгого отдыха": "used",
  "Не осталось применений и ячеек для повтора": "empty", "Защитник недоступен": "no-defender",
  "безоружный удар": "unarmed", "Временные хиты": "temp",
  "В этом ходу уже было заклинание, отличное от заговора за 1 действие.": "one-spell-per-turn",
  "После заклинания бонусным действием в этом ходу доступен только заговор за 1 действие.": "bonus-spell-cast",
  "Проверьте заклинание, на котором сосредоточен персонаж.": "bad-concentration",
  "Проверьте грань, вдохновение и доступность реакции.": "empty", "Нет вдохновения барда": "empty", "Нужна псионическая кость": "empty",
  "Используйте выбранное для Мультиатаки оружие.": "other-weapon", "Нужно хотя бы 2 единицы класса.": "empty",
  "Нужна хотя бы одна единица чародейства.": "empty", "Использования закончились до отдыха.": "empty", "Нет применений до отдыха.": "empty", "Во время ярости нельзя накладывать заклинания.": "raging",
  "Нет доступной ячейки выбранного источника. Выберите другую оплату или отдохните.": "no-slot", "Нет доступной ячейки.": "no-slot",
  "Требуется ярость": "needs-rage", "Сначала передайте кость союзнику": "needs-gift", "В результате лечения союзника ячейкой": "after-healing",
  "При наложении заклинания на союзника": "on-cast", "Перемещение у действующего эффекта": "at-effect", "После действия Атака": "after-attack",
  "При броске атаки до объявления исхода": "at-roll", "Доступно после броска атаки, до решения о попадании": "at-roll",
  "В облике нельзя накладывать заклинания": "in-form", "В этом облике нельзя накладывать заклинания.": "in-form",
  "В облике недоступны необходимые материальные компоненты.": "no-material", "Нужен дикий облик": "needs-form", "Хиты тела полны": "full",
  "Сначала примените умение": "needs-use", "Откройте Направленный снаряд в Магии": "at-spell",
  "При падении хитов до нуля · нужен дух в 120 фт": "at-zero-hp", "На чужом ходу": "not-my-turn-needed", "Нанесите руну на предмет": "needs-rune",
  "При падении до 0 хитов без мгновенной смерти выберите «Бессмертный страж» до принятия урона": "at-zero-hp",
  "Нужна метка Дрожащей ладони.": "needs-mark", "Сначала используйте Луч сияющего солнца в действии «Атака».": "needs-attack",
  "Сначала наденьте щит": "needs-shield", "Доступно сразу после урона Божественной карой": "after-smite", "Нужен действующий Обет вражды": "needs-vow",
  "Выберите цель Обета и оружие в Бою": "at-attack", "Подтвердите замену концентрации.": "concentration-busy",
  "Укажите неполные хиты у цели атаки.": "needs-wounded-target", "Сначала наложите «Волшебную руку».": "needs-mage-hand",
  "Сначала нанесите урон Скрытой атакой в свой ход.": "needs-sneak-attack", "Запас единиц чародейства полон.": "full",
  "Все ячейки договора доступны": "full", "Кости закончились": "empty", "Снимите щит, средний или тяжёлый доспех.": "armor-worn", "Песнь клинка уже действует.": "active", "Книги теней нет при вас.": "no-book",
};

/** The refusals shared with the table. A new one there does not compile until it is named here. */
const refusals: Record<keyof typeof no, string> = {
  turn: "not-my-turn", action: "action-spent", bonus: "bonus-spent", reaction: "reaction-spent",
  once: "used-this-turn", start: "turn-started", attack: "needs-attack", strikes: "attacks-left", struck: "attacks-spent", movement: "no-movement",
  rest: "empty", shortRest: "empty", longRest: "empty", slot: "no-slot", out: "empty", today: "empty", recharge: "recharging", legendary: "empty", full: "full", points: "empty",
  rage: "raging", unprepared: "unprepared", cantrip: "bonus-spell-cast", ritual: "ritual-only", noRitual: "not-ritual", cast: "one-spell-per-turn", peace: "in-fight", cantrips: "cantrips-only",
  down: "zero-hp", incapacitated: "incapacitated", dead: "dead", whole: "full-hp", active: "active", inactive: "inactive", nothing: "nothing-to-end", manual: "manual", bright: "too-bright", unprovoked: "unprovoked", loose: "not-held", unmarked: "no-marked-target", helpless: "cannot-strike", spell: "needs-spell", weapon: "no-weapon", item: "no-item",
  unseen: "unseen", unseenPlace: "unseen", wall: "behind-wall", taken: "taken", others: "not-self", unfit: "unfit-target", deadTarget: "dead-target", alive: "target-alive", tooLate: "too-late",
  calm: "needs-rage", entry: "entering-rage", later: "next-turn", offline: "offline", wait: "waiting", stale: "stale", gone: "gone", now: "not-now",
};
for (const [key, id] of Object.entries(refusals)) words[no[key as keyof typeof no]] ??= id;
Object.assign(words, {
  "Нужно откровение": "no-revelation", "Сначала потратьте ци": "needs-ki", "Что снять?": "needs-choice", "Выберите вид урона": "needs-choice",
  "Сначала заговор": "needs-cantrip", "Уже в ярости": "already-raging", "В облике нельзя": "in-form", "В облике нет материалов": "no-material", "Нужен удар монаха": "needs-monk-attack",
  "Прервёт концентрацию": "concentration-busy", "Цель ранена?": "needs-wounded-target", "Только тем же оружием": "other-weapon",
  "Кость ещё у вас": "die-still-held", "После промаха выстрелом": "after-ranged-miss", "Нет волшебной руки": "needs-mage-hand", "Сначала Скрытая атака": "needs-sneak-attack",
  "Книги нет с собой": "no-book", "Мешает доспех или щит": "armor-worn",
});

/** Captions with numbers and names inside. The first match wins. */
const patterns: [RegExp, string | ((m: RegExpMatchArray, id: (text: string) => string) => string)][] = [
  [/^(?:Модификатор )?(СИЛ|ЛОВ|ТЕЛ|ИНТ|МДР|ХАР)$/, m => ability[m[1]]],
  [/^ЛОВ \(не больше \+(\d+)\)$/, "dex"],
  [/^ТЕЛ [+-]?\d+ × (\d+)$/, m => "con×" + m[1]],
  [/^Уровень персонажа \d+$/, "level"],
  [/^Уровень \(.+\)$/, "class-level"],
  [/^½ уровня \(.+\)$/, "half-class-level"],
  [/^Увеличение характеристик \(.+ (\d+)\)$/, m => "asi-" + m[1]],
  [/^(.+) (\d+) \(к(\d+)\)$/, (m, id) => id(m[1]) + "-" + m[2] + "d" + m[3]],
  [/^(.+): на выбор$/, (m, id) => id(m[1]) + "-choice"],
  [/^(.+): значение \d+$/, (m, id) => id(m[1])],
  [/^Истощение 4: /, "exhaustion-4"], [/^Истощение [25]/, "exhaustion"],
  [/^Истощение (\d)\+: помеха/, m => "exhaustion-" + m[1]],
  [/^(.+): (?:помеха|преимущество) (?:атакам|спасброскам|проверкам)/, (m, id) => id(m[1])],
  [/^Нет владения: .+; помеха/, "unproficient-armor"],
  [/^Нет владения: Щит$/, "unproficient-shield"], [/^Нет владения: [^;.]+$/, "unproficient-armor"],
  [/^Не осталось · /, "empty"], [/^Раздайте до \d+ хитов$/, "needs-shares"], [/^Нужно \d+ единиц/, "empty"],
  [/^.+: помеха Скрытности$/, "noisy-armor"],
  [/^Безрассудная атака/, "reckless-attack"],
  [/^Мучительный взрыв/, "agonizing-blast"], [/^Усиленное воплощение/, "empowered-evocation"],
  [/^Родство со стихией/, "elemental-affinity"], [/^Последователь жизни/, "disciple-of-life"],
  [/^Высшее исцеление/, "supreme-healing"],
  [/^Атака (\d+) из (\d+)$/, m => `attack-${m[1]}-of-${m[2]}`],
  [/^Нет (?:применений|зарядов)/, "empty"], [/^Воззвание 0\/1/, "empty"], [/^Нужно \d ци$/, "empty"], [/^1 − \d.* < 0|^1 − 1 = 0/, "charisma-too-low"],
  [/^Всплеск · (.+)$/, (m, id) => "surge-" + id(m[1])],
  [/^Выбрана другая среда/, "other-terrain"], [/^Нет владения: .+ чтобы накладывать заклинания\.$/, "unproficient-armor"],
  // After the own features of a hero: the Path of the Beast has claws of another kind.
  [/^Когти$/, "claws"],
  [/^Гнев гения/, "genies-wrath"], [/^Метка охотника/, "hunters-mark"], [/^Сглаз/, "hex"],
  [/^действие уже потрачено/, "action-spent"], [/^бонусное уже потрачено/, "bonus-spent"], [/^реакция уже потрачена/, "reaction-spent"],
  [/^все атаки действия Атака/, "attacks-spent"], [/^чужой ход/, "not-my-turn"],
  [/^нет ячеек (\d)\+ уровня$/, m => "no-slot-" + m[1]], [/^Нет ячеек? (\d)/, m => "no-slot-" + m[1]],
  // warnings of the sheet
  [/^Настроено \d+ /, "attunement-over"], [/^Вес снаряжения /, "overloaded"], [/^Нет владения доспехом/, "unproficient-armor"],
  [/^Нет владения щитами/, "unproficient-shield"], [/^Для доспеха .+ нужна СИЛ/, "armor-too-heavy"],
  [/^Доспех .+ даёт помеху/, "noisy-armor"], [/^Не удалось посчитать/, "bad-formula"],
  [/^(.+) · .+: выбрано (\d+) из (\d+)\.$/, (m, id) => `choose:${id(m[1])}:${m[2]}/${m[3]}`],
  [/^(.+): осталось выбрать (\d+)\.$/, (m, id) => `choose:${id(m[1])}:${m[2]}`],
  [/^Нужно выбрать: (.+?)(?: \((\d+)\))?\.$/, (m, id) => `choose:${id(m[1])}:${m[2] ?? 1}`],
  [/^Таинственные воззвания: выбрано (\d+) из (\d+)\.$/, m => `choose:eldritch-invocations:${m[1]}/${m[2]}`],
  [/^Увеличение характеристик: .+ (\d+) уровня не распределено\.$/, m => "choose:asi:" + m[1]],
  [/^(.+): на (\d+) уровне выбирается подкласс\.$/, (m, id) => `choose:subclass:${id(m[1])}`],
  [/^(.+): выберите \d+ характеристики/, (m, id) => `choose:${id(m[1])}:abilities`],
  [/^Навыки класса: выбрано (\d+) из (\d+)\.$/, m => `choose:skills:${m[1]}/${m[2]}`],
  [/^.+: заговоров (\d+) из (\d+)\.$/, m => `cantrips:${m[1]}/${m[2]}`],
  [/^.+: известно заклинаний (\d+) из (\d+)\.$/, m => `known:${m[1]}/${m[2]}`],
  [/^В книге заклинаний (\d+) из (\d+)/, m => `book:${m[1]}/${m[2]}`],
  [/^.+: подготовлено заклинаний (\d+) из (\d+)\.$/, m => `prepared:${m[1]}/${m[2]}`],
];

/** Texts nobody has named yet. The program lists them after a run. */
export const unknown = new Map<string, string>();
function hash(text: string) {
  let n = 0x811c9dc5;
  for (const ch of text) n = Math.imul(n ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return "~" + n.toString(16).padStart(8, "0");
}

export type Names = (text: string | undefined | null) => string;

/** The hero's own owners come first: a feature and a spell may share one name. */
export function names(c: Character, sheet: Sheet): Names {
  const cat = catalogFor(c);
  const own = new Map<string, string>();
  const put = (name: string | undefined, id: string) => { if (name && !own.has(name)) own.set(name, id); };
  for (const o of sheet.owners) put(o.name, o.id);
  for (const { feature } of sheet.features) put(feature.name, feature.id);
  for (const t of sheet.traits) put(t.name, "trait:" + t.id);
  for (const f of sheet.feats) put(f.name, "feat:" + f.id);
  for (const item of [...sheet.items.map(x => x.item), ...c.inventory]) put(inventoryName(item, cat), item.magicId ?? item.baseId ?? item.uid);
  for (const { base } of sheet.items) if (base) put(base.name, base.id);
  put(cat.races[c.raceId]?.name, c.raceId);
  if (c.subraceId) put(cat.subraces[c.subraceId]?.name, c.subraceId);
  put(backgroundOf(c, cat)?.name, c.backgroundId ?? "custom-background");
  for (const e of c.classes) {
    put(cat.classes[e.classId]?.name, e.classId);
    if (e.subclassId) put(cat.subclasses[e.subclassId]?.name, e.subclassId);
  }
  if (c.vitals?.form) put(c.vitals.form.name, "form:" + (c.vitals.form.id ?? "custom"));
  for (const x of cat.ref.conditions) put(x.name, x.id);
  for (const s of cat.spellList) put(s.name, s.id);
  for (const r of sheet.resources) put(r.name, r.id);
  for (const l of cat.ref.languages) put(l.name, l.id);
  for (const m of cat.magicItemList) put(m.name, m.id);
  const id: Names = text => {
    const key = text?.trim();
    if (!key) return "";
    if (/^[\x20-\x7e]+$/.test(key)) return key;
    if (Object.hasOwn(words, key)) return words[key];
    const mine = own.get(key);
    if (mine) return mine;
    for (const [re, to] of patterns) {
      const m = key.match(re);
      if (m) return typeof to === "string" ? to : to(m, id);
    }
    // "Feature: note" and "Feature · detail" belong to the feature in front.
    const head = key.match(/^(.+?)(?:: | · |, | \()/)?.[1];
    if (head && head !== key) {
      const found = Object.hasOwn(words, head) ? words[head] : own.get(head);
      if (found) return found;
    }
    const type = damageId(key);
    if (type && key.length < 30) return type;
    const code = hash(key);
    unknown.set(code, key);
    return code;
  };
  return id;
}

const units: [RegExp, string][] = [
  [/^фт|^фут/, "ft"], [/^мин/, "min"], [/^час|^ч\b/, "h"], [/^раунд/, "rnd"], [/^ход/, "turn"], [/^д[еня]/, "day"], [/^хит/, "hp"], [/^%/, "%"],
];

/** Only the numbers of a sentence: "Конус 15 фт, 1 минута" becomes "15ft 1min". */
export function measures(text: string | undefined): string {
  if (!text) return "";
  const plain = text.replace(/−/g, "-");
  return [...plain.matchAll(/(\d+)к(\d+)(?:\s*([+-])\s*(\d+))?|[+-]?\d+(?:[.,/]\d+)*/g)].map(m => {
    if (m[2]) return m[1] + "d" + m[2] + (m[4] ? m[3] + m[4] : "");
    const after = plain.slice(m.index + m[0].length).trimStart();
    return m[0] + (units.find(([re]) => re.test(after))?.[1] ?? "");
  }).join(" ");
}

/** "огнём, холодом или электричеством" becomes "fire/cold/lightning". */
export function damageTypes(text: string | null | undefined): string {
  if (!text) return "";
  if (/того же вида/.test(text)) return "same-as-weapon";
  return damageId(text) ?? text.split(/, | или /).map(part => damageId(part) ?? hash(part)).join("/");
}

/** "2к6 + 3" in the notation of the snapshot. */
export const latin = (formula: string) => formula.replace(/к/g, "d").replace(/−/g, "-").replace(/\s+/g, "");
