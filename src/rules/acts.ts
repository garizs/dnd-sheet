import type { Character } from "./character";
import type { Sheet } from "./derive";
import type { Feature } from "./types";
import { catalog as defaultCatalog, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { actKey, defsFor, resolveAct as coreResolveAct, type ActCard, type ActDef, type ActMap, type ActOwner } from "@garizs/dnd-core/acts";
import { CHANNEL, OATH } from "./resourcesBase";
export * from "@garizs/dnd-core/acts";

const CLASS_RU = (cat: Catalog, id: string) => cat.classes[id]?.name ?? id;

/** Resolve the actual payer before resolving availability, price or remaining uses. */
export function resolveAct(def: ActDef, i: number, owner: ActOwner, sheet: Sheet, c: Character) {
  if (def.cost && "res" in def.cost && def.cost.res === OATH && sheet.resources.some(r => r.id === CHANNEL)) {
    def = { ...def, cost: { ...def.cost, res: CHANNEL } };
  }
  const card = coreResolveAct(def, i, owner, sheet, c);
  const breath = sheet.breath;
  if (card?.key === "trait:breath-weapon" && breath) {
    card.area = (breath.area.type === "line" ? "Линия 5 ×" : "Конус") + " " + breath.area.size + " фт";
    card.save = { ability:breath.save, dc:breath.dc.value, effect:"при успехе половина урона" };
    card.stats = [];
    if (breath.type && card.dice) card.dice = { ...card.dice, type:breath.type };
    card.summary = "Каждое существо в области совершает спасбросок. При провале получает полный урон, при успехе половину.";
  }
  return card;
}

/** Every card the character has: class features, racial traits, feats, basic actions */
export function actCards(c: Character, sheet: Sheet, map: ActMap, cat: Catalog = catalogFor(c)): ActCard[] {
  const out: ActCard[] = [];
  const push = (owner: ActOwner) => defsFor(map, owner.key).forEach((d, i) => {
    const card = resolveAct(d, i, owner, sheet, c);
    if (card) out.push(card);
  });
  for (const { feature: f, classId } of sheet.features) push(featureOwner(f, classId, cat));
  for (const t of sheet.traits) push({ key: actKey.trait(t.id), name: t.name, source: "Раса", desc: t.desc, level: 0 });
  for (const f of sheet.feats) push({ key: actKey.feat(f.id), name: f.name, source: "Черта", desc: f.desc, level: 0 });
  for (const b of BASE_ACTIONS) push({ key: actKey.base(b.id), name: b.name, source: "Базовое действие", desc: b.desc, level: -1 });
  return out;
}

export function featureOwner(f: Feature, classId: string, cat: Catalog = defaultCatalog): ActOwner {
  const sub = f.subclass ? cat.subclasses[f.subclass]?.name : null;
  return { key: actKey.feature(f.id), name: f.name, source: `${sub ?? CLASS_RU(cat, classId)} ${f.level}`, classId, desc: f.desc, page: f.src, level: f.level };
}

/** Cards of one feature (the Features tab opens a feature and shows its card on top) */
export function featureCards(f: Feature, classId: string, c: Character, sheet: Sheet, map: ActMap, cat: Catalog = catalogFor(c)): ActCard[] {
  const owner = featureOwner(f, classId, cat);
  return defsFor(map, owner.key).map((d, i) => resolveAct(d, i, owner, sheet, c)).filter((x): x is ActCard => !!x);
}

/** SRD 5.1, с. 93–96. */
export const BASE_ACTIONS: { id: string; name: string; desc: string[] }[] = [
  { id: "dash", name: "Рывок", desc: ["Вы получаете дополнительное перемещение на этот ход, равное вашей скорости с учётом модификаторов."] },
  { id: "disengage", name: "Отход", desc: ["Ваше перемещение до конца этого хода не провоцирует атаки по возможности."] },
  { id: "dodge", name: "Уклонение", desc: ["До начала вашего следующего хода броски атаки по вам, если вы видите атакующего, совершаются с помехой, а спасброски Ловкости вы совершаете с преимуществом. Эффект пропадает, если вы недееспособны или ваша скорость падает до 0."] },
  { id: "help", name: "Помощь", desc: [
    "Существо, которому вы помогаете, совершает с преимуществом следующую проверку характеристики для этой задачи, если оно совершает её до начала вашего следующего хода.",
    "Или помогите союзнику атаковать существо, находящееся в пределах 5 футов от вас. Если союзник атакует его до начала вашего следующего хода, первый бросок атаки по этой цели совершается с преимуществом.",
  ] },
  { id: "hide", name: "Засада", desc: ["Вы совершаете проверку Ловкости (Скрытность), пытаясь спрятаться."] },
  { id: "ready", name: "Подготовка", desc: [
    "Выберите заметное условие и ответ на него: действие или перемещение на расстояние в пределах вашей скорости. Если условие срабатывает до начала вашего следующего хода, вы можете отреагировать сразу после него или проигнорировать его.",
    "Можно подготовить заклинание со временем накладывания 1 действие. Наложите его как обычно, потратив ячейку, если она требуется, и удерживайте его магию концентрацией до высвобождения реакцией. Если концентрация прерывается, заклинание рассеивается без эффекта.",
  ] },
  { id: "search", name: "Поиск", desc: ["Вы ищете что-то: проверка Мудрости (Внимательность) или Интеллекта (Анализ) на усмотрение мастера."] },
  { id: "use-object", name: "Использование предмета", desc: ["Вы взаимодействуете со вторым предметом за ход или используете предмет, требующий действия. Правила активации магических предметов указаны в их описаниях."] },
  { id: "grapple", name: "Захват", desc: [
    "Имея хотя бы одну свободную руку, замените одну атаку действия «Атака» захватом существа в вашей досягаемости. Оно может быть крупнее вас не более чем на одну категорию размера.",
    "Совершите проверку Силы (Атлетика) против проверки Силы (Атлетика) или Ловкости (Акробатика) на выбор цели. При успехе цель схвачена, её скорость равна 0. Вы можете отпустить её без действия.",
    "Чтобы вырваться, цель может действием совершить проверку Силы (Атлетика) или Ловкости (Акробатика) против вашей проверки Силы (Атлетика). Когда вы тащите или несёте схваченное существо, ваша скорость уменьшается вдвое. Если цель меньше вас как минимум на две категории размера, ваша скорость при этом не уменьшается.",
  ] },
  { id: "shove", name: "Толчок", desc: [
    "Замените одну атаку действия «Атака» толчком существа в вашей досягаемости. Оно может быть крупнее вас не более чем на одну категорию размера.",
    "Совершите проверку Силы (Атлетика) против проверки Силы (Атлетика) или Ловкости (Акробатика) на выбор цели. При успехе сбейте её с ног или оттолкните на 5 футов от себя.",
  ] },
  { id: "opportunity-attack", name: "Атака по возможности", desc: [
    "Когда видимое вами враждебное существо покидает вашу досягаемость, вы можете реакцией совершить по нему одну рукопашную атаку прямо перед тем, как оно выйдет из неё.",
    "Отход и телепортация не провоцируют эту атаку. Она также не возникает, если существо перемещают без использования его перемещения, действия или реакции.",
  ] },
];
