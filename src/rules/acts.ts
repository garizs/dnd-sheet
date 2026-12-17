// "What it costs and what it does" for every active feature, racial trait, feat and basic action.
//
// The book text stays as it is (shown under «Текст книги»). On top of it every active thing gets a
// small hand-written definition (src/data/acts/*.ts): economy (action / bonus / reaction…), the
// resource it spends, range, trigger, up to three big numbers and one or two plain sentences.
// Numbers are templates — "{8 + prof + mod.wis}" — computed for the character, so the card says
// "Сл 13", not "8 + your proficiency bonus + your Wisdom modifier".
//
// The UI knows nothing about classes: it only draws ActCards built here.

import type { Character } from "./character";
import type { Sheet } from "./derive";
import { evalExpr, type Expr } from "./effects";
import { formatDice, parseDice, type DiceExpr } from "./dice";
import type { Ability, Feature } from "./types";
import { catalog as defaultCatalog, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { requiresManual } from "./manualActs";

export type Economy = "action" | "bonus" | "reaction" | "free" | "none" | "passive";

export const ECONOMY_RU: Record<Economy, string> = {
  action: "Действие",
  bonus: "Бонусное",
  reaction: "Реакция",
  free: "Свободно",
  none: "Без действия",
  passive: "Пассивное",
};

/** When an ability is offered right in the roll after a successful attack */
/** "hit-pool-unarmed": an unarmed strike granted by a used ability (Flurry of Blows) */
export type OnHit = "hit" | "hit-melee" | "hit-weapon" | "hit-melee-weapon" | "hit-unarmed" | "hit-ranged-weapon" | "hit-pool-unarmed";

export interface ActDef {
  /** card title if it differs from the feature's name (or a feature has several cards) */
  name?: string;
  economy: Economy;
  /** a resource the use spends: an id from the sheet's resources ("ki", "rage", "channel-divinity",
   *  "bardic-inspiration", "sorcery-points", "lay-on-hands", an "act:<owner>" made by `uses`, or a
   *  book resource id); `n` may be an expression; `slot` = a spell slot of at least that level */
  cost?: { res: string; n?: Expr; label?: string } | { slot: number; label?: string };
  /** own limited uses ("once per short rest") — becomes a counter named after the card */
  uses?: { max: Expr; reset: "short" | "long" };
  /** at most this many times per turn (Sneak Attack: 1) */
  perTurn?: number;
  range?: string;
  area?: string;
  duration?: string;
  /** trigger or condition, one short line: "после действия Атака", "по вам попала дальнобойная атака" */
  when?: string;
  /** offered in the damage roll after this kind of hit */
  on?: OnHit;
  /** up to three big numbers: { label: "урон", value: "{cs.rogue.sneak_attack.dice_count}к6" } */
  stats?: { label: string; value: string }[];
  /** what "Использовать" rolls */
  dice?: { expr: string; kind: "damage" | "heal" | "temp" | "reduce" | "check"; type?: string; label?: string };
  save?: { ability: Ability; dc: Expr; effect?: string };
  /** one or two plain sentences, own words, nothing that isn't in the rules text; {expr} templates */
  summary: string;
  /** "Использовать" grants this many attacks, rolled from the attack list (Flurry of Blows: 2) */
  attacks?: number;
  /** "Использовать" gives one more action this turn (Action Surge) */
  addsAction?: boolean;
  /** card applies from / up to this class level (owner class; character level for race / feat) */
  min?: number;
  max?: number;
}

export type ActMap = Record<string, ActDef | ActDef[]>;

/** keys: "<feature id>", "trait:<trait id>", "feat:<feat id>", "base:<id>" */
export const actKey = {
  feature: (id: string) => id,
  trait: (id: string) => `trait:${id}`,
  feat: (id: string) => `feat:${id}`,
  base: (id: string) => `base:${id}`,
};

export interface ActCard {
  id: string;
  key: string;
  name: string;
  /** "Монах 2", "Раса", "Черта", "Базовое действие" */
  source: string;
  economy: Economy;
  cost?: { res: string; n: number; label: string; left: number; max: number; unlimited?: boolean } | { slot: number; label: string };
  perTurn?: number;
  range?: string;
  area?: string;
  duration?: string;
  when?: string;
  on?: OnHit;
  stats: { label: string; value: string }[];
  dice?: { expr: DiceExpr; text: string; kind: NonNullable<ActDef["dice"]>["kind"]; type?: string; label: string };
  save?: { ability: Ability; dc: number; effect?: string };
  summary: string;
  attacks?: number;
  addsAction?: boolean;
  /** book text */
  desc: string[];
  page?: string | null;
  /** order inside a section */
  level: number;
}

// ---------------- templates ----------------

/** "{8 + prof + mod.wis}" → "13"; a bad expression shows "?" instead of crashing the sheet */
export function fill(tpl: string, vars: Record<string, number>): string {
  return tpl.replace(/\{([^{}]+)\}/g, (_, e: string) => {
    try {
      const v = evalExpr(e.trim(), vars);
      return String(Math.floor(v));
    } catch {
      return "?";
    }
  })
    .replace(/\+\s*-\s*(\d)/g, "− $1")
    .replace(/\+\s*0(?!\d)(\s*(фт|к|×))?/g, (m, _s, unit) => (unit ? m : ""))
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** dice template → clean dice text: "1к6 + 4", "2к8", "1к10 + 9" */
export function fillDice(tpl: string, vars: Record<string, number>): { expr: DiceExpr; text: string } | null {
  const s = fill(tpl, vars);
  try {
    const expr = parseDice(s);
    return { expr, text: formatDice(expr) };
  } catch {
    return null;
  }
}

/** a stat value: dice get cleaned up, anything else is filled as text */
function fillStat(tpl: string, vars: Record<string, number>): string {
  const s = fill(tpl, vars);
  if (/^[\dк+\s−-]+$/.test(s) && /к/.test(s)) {
    try {
      return formatDice(parseDice(s));
    } catch {
      return s;
    }
  }
  return s;
}

// ---------------- building cards ----------------

export interface ActOwner {
  key: string;
  name: string;
  source: string;
  /** class whose level is `clevel` */
  classId?: string;
  desc: string[];
  page?: string | null;
  level: number;
}

/** vars for one owner: the sheet's vars with clevel = the owner's class level */
export function ownerVars(sheet: Sheet, c: Character, classId?: string): Record<string, number> {
  const clevel = classId ? c.classes.find((e) => e.classId === classId)?.level ?? 0 : sheet.actVars.level;
  return { ...sheet.actVars, clevel };
}

const defsFor = (map: ActMap, key: string): ActDef[] => {
  const d = map[key];
  return d ? (Array.isArray(d) ? d : [d]) : [];
};

export function resolveAct(def: ActDef, i: number, owner: ActOwner, sheet: Sheet, c: Character): ActCard | null {
  const vars = ownerVars(sheet, c, owner.classId);
  if (def.min != null && vars.clevel < def.min) return null;
  if (def.max != null && vars.clevel > def.max) return null;
  let cost: ActCard["cost"];
  if (def.cost && "slot" in def.cost) cost = { slot: def.cost.slot, label: def.cost.label ?? `ячейка ${def.cost.slot}+` };
  else if (def.cost || def.uses) {
    const resId = def.cost && "res" in def.cost ? def.cost.res : usesResourceId(owner.key, i);
    const r = sheet.resources.find((x) => x.id === resId);
    let n = 1;
    if (def.cost && "res" in def.cost && def.cost.n != null) {
      try {
        n = Math.max(0, Math.floor(evalExpr(def.cost.n, vars)));
      } catch {
        n = 1;
      }
    }
    const label = def.cost && "res" in def.cost && def.cost.label ? fill(def.cost.label, vars) : r ? costLabel(r.name, n, resId) : resId;
    cost = { res: resId, n, label, left: r ? r.max - r.used : 0, max: r?.max ?? 0, unlimited: r?.unlimited };
  }
  const dice = def.dice ? fillDice(def.dice.expr, vars) : null;
  let save: ActCard["save"];
  if (def.save) {
    let dc = 0;
    try {
      dc = Math.floor(evalExpr(def.save.dc, vars));
    } catch {
      dc = 0;
    }
    save = { ability: def.save.ability, dc, effect: def.save.effect ? fill(def.save.effect, vars) : undefined };
  }
  const id = `${owner.key}#${i}`;
  return {
    id,
    key: owner.key,
    name: def.name ?? owner.name,
    source: owner.source,
    economy: def.economy,
    cost,
    perTurn: def.perTurn,
    range: def.range ? fill(def.range, vars) : undefined,
    area: def.area ? fill(def.area, vars) : undefined,
    duration: def.duration ? fill(def.duration, vars) : undefined,
    when: def.when ? fill(def.when, vars) : undefined,
    // An imprecise hit filter would offer and roll this effect as part of
    // ordinary weapon damage. The complete condition stays on the card.
    on: requiresManual(id) ? undefined : def.on,
    stats: (def.stats ?? []).slice(0, 3).map((s) => ({ label: fill(s.label, vars), value: fillStat(s.value, vars) })),
    dice: dice && def.dice ? { ...dice, kind: def.dice.kind, type: def.dice.type, label: def.dice.label ? fill(def.dice.label, vars) : def.name ?? owner.name } : undefined,
    save,
    summary: fill(def.summary, vars),
    attacks: def.attacks,
    addsAction: def.addsAction,
    desc: owner.desc,
    page: owner.page,
    level: owner.level,
  };
}

/** "1 ци", "2 ци", "1 заряд: Ярость" */
function costLabel(name: string, n: number, id: string): string {
  if (id === "ki") return `${n} ци`;
  if (id === "sorcery-points") return `${n} ед. чародейства`;
  if (id === "lay-on-hands") return `${n} хитов из запаса`;
  if (id.startsWith("act:")) return n === 1 ? "1 использование" : `${n} использования`;
  return n === 1 ? name : `${n} × ${name}`;
}

/** resource id for a definition's own `uses` */
export const usesResourceId = (ownerKey: string, i: number) => `act:${ownerKey}${i ? `#${i}` : ""}`;

const CLASS_RU = (cat: Catalog, id: string) => cat.classes[id]?.name ?? id;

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

// ---------------- spells by their casting time ----------------

/** "1 бонусное действие" → bonus, "1 реакция, которую вы совершаете, когда…" → reaction with the trigger */
export function spellEconomy(cast: string): { economy: Economy; when?: string } {
  const s = cast.toLowerCase();
  if (s.startsWith("1 бонусное")) return { economy: "bonus" };
  if (s.startsWith("1 реакция")) {
    const m = /реакция,?\s*(?:которую вы совершаете|совершаемая)?\s*(.*)$/i.exec(cast);
    const when = m?.[1]?.replace(/^[\s,]+/, "").trim();
    return { economy: "reaction", when: when ? when.charAt(0).toLowerCase() + when.slice(1) : undefined };
  }
  if (s.startsWith("1 действие")) return { economy: "action" };
  return { economy: "passive" };
}
