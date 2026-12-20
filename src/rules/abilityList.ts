import { abilityShort, type Sheet } from "./derive";
import { damageTypeById } from "../data/catalog";
import type { Character } from "./character";
import type { ActCard, Economy } from "./acts";
import { actCards } from "./acts";
import { actsFor, catalogFor } from "../data/personal";
import { grantedChoices } from "./featureOptions";

export const timing = {
  action: "Действия", bonus: "Бонусные действия", reaction: "Реакции",
  hit: "При попадании", miss: "После промаха", check: "При проверке", save: "При спасброске",
  attack: "При атаке", damage: "При получении урона", spell: "При накладывании заклинания",
  short: "В конце короткого отдыха", long: "В конце продолжительного отдыха",
  free: "Без затраты действия", passive: "Пассивные умения",
};
export type Timing = keyof typeof timing;
export type AbilityFilter = "all" | "action" | "bonus" | "reaction" | "hit" | "none" | "passive" | "base";
export interface AbilityEntry {
  /** All alternatives of one event. In particular a return throw is inside Deflect Missiles. */
  cards: ActCard[];
  key: string;
  title: string;
  detail: string;
  source: string;
  art: string;
  when: Timing;
  sourceOnly: boolean;
  hideInCombat?: boolean;
}

const specialTiming: Record<string, Timing> = {
  "arcane-recovery": "short", "natural-recovery": "short", "sculpt-spells": "passive",
  "focused-aim": "miss", "soulknife-soul-blades#0":"miss", "soulknife-psionic-power#1": "check",
};

export function actTiming(card: ActCard): Timing {
  if (specialTiming[card.id] || specialTiming[card.key]) return specialTiming[card.id] ?? specialTiming[card.key];
  if (card.economy === "action" || card.economy === "bonus" || card.economy === "reaction" || card.economy === "passive")
    return card.economy;
  if (card.on) return "hit";
  const condition = card.when ?? "";
  if (/промах/.test(condition)) return "miss";
  if (/попали|попадани/.test(condition)) return "hit";
  if (/провер/.test(condition)) return "check";
  if (/спасброс/.test(condition)) return "save";
  if (/получа.*урон|получили.*урон/.test(condition)) return "damage";
  if (/накладыва.*заклинани/.test(condition)) return "spell";
  if (/атак/.test(condition)) return "attack";
  if (/коротк.*отдых/.test(condition)) return "short";
  if (/продолжительн.*отдых/.test(condition)) return "long";
  return "free";
}

const plain: Record<string, string> = {
  "flurry-of-blows": "Два безоружных удара",
  "martial-arts": "Один безоружный удар",
  "step-of-the-wind": "Рывок или Отход",
  "patient-defense": "Уклонение до начала вашего хода",
  "stunning-strike": "Попадание в ближнем бою",
  "monk-unarmored-defense": "КД 10 + ЛОВ + МДР",
  "monk-extra-attack": "Две атаки за действие",
  "ki": "Восстановление после отдыха",
  "spellcasting-wizard": "Заклинания волшебника от Интеллекта",
  "sculpt-spells": "Защита существ в области заклинания",
  "evocation-savant": "Вдвое меньше времени и золота",
  "focused-aim": "+2 к атаке за каждую ци",
  "cutting-words": "Атака, проверка или урон",
  "base:dash": "Дополнительное перемещение",
  "base:disengage": "Выйти из боя без ответных атак",
  "base:dodge": "Атаки по вам с помехой",
  "base:help": "Дать союзнику преимущество",
  "base:search": "Внимательность или Анализ",
  "base:hide": "Проверка Скрытности",
  "base:use-object": "Взаимодействие с предметом",
};

export function actResult(card: ActCard) {
  const first = card.stats[0]?.value;
  if (card.key === "trait:breath-weapon" && card.save) return [
    card.area,card.dice?.text,damageTypeById[card.dice?.type ?? ""]?.name,abilityShort(card.save.ability) + " " + card.save.dc,
  ].filter(Boolean).join(" · ");
  if (plain[card.key]) return plain[card.key];
  if (card.id === "deflect-missiles#0") return "Снизить урон снаряда на " + first;
  if (card.key === "slow-fall") return "Снизить урон от падения на " + first;
  if (card.key === "unarmored-movement-1") return first + " к скорости";
  if (card.key === "arcane-recovery") return "Раз в день, до " + first + " ур. ячеек";
  if (card.key.startsWith("bardic-inspiration-d")) return "Слышит · 60 фт · 10 минут";
  if (card.dice) return [card.dice.text, card.dice.type, card.range].filter(Boolean).join(" · ");
  if (first) return card.stats[0].label + " " + first;
  const firstSentence = card.summary.split(/[.!?] /)[0];
  return [card.when, firstSentence, card.range, card.duration].find(v => v && v.length < 80) || card.source;
}

export function actArt(card: ActCard, c: Character, sheet: Sheet, ranged = false) {
  const option = c.choices[card.key] ?? c.choices[card.key.replace(/^(trait|feat):/, "")];
  if (option?.length && ["feat:magic-initiate", "feat:elemental-adept"].includes(card.key))
    return "feature:" + card.key + "/" + option[0];
  if (card.key === "sneak-attack") return ranged ? "feature:sneak-attack/ranged" : "feature:sneak-attack/melee";
  if (card.key === "trait:breath-weapon" && sheet.breath?.type)
    return "feature:trait:breath-weapon/" + sheet.breath.type + "/" + sheet.breath.area.type;
  return "feature:" + card.id;
}

const customOrder = ["flurry-of-blows", "martial-arts", "patient-defense", "step-of-the-wind",
  "monk-unarmored-defense", "unarmored-movement-1", "monk-extra-attack", "ki"];
const order = (key: string) => {
  const n = customOrder.indexOf(key);
  return n < 0 ? customOrder.length : n;
};

/** Keep the original ids even if some alternatives are locked by level or choice. */
export function abilityList(c: Character, sheet: Sheet, cards = actCards(c, sheet, actsFor(c))) {
  const entries: AbilityEntry[] = [];
  const owners = new Map(sheet.features.map(({ feature: f }) => [f.id, f]));
  const picks = new Set(sheet.features.flatMap(({feature: f}) =>
    f.choice?.kind === "feature" || f.invocations ? c.choices[f.id] ?? [] : []));
  const source = (key: string) => {
    if (key.startsWith("base:")) return "base";
    if (key.startsWith("feat:")) return "feat";
    if (key.startsWith("trait:")) {
      const sub = c.subraceId && catalogFor(c).subraces[c.subraceId];
      return sub && sub.traits.includes(key.slice(6)) ? "subrace" : "race";
    }
    const owner = owners.get(key);
    return owner?.subclass || owner?.class || sheet.features.find(x => x.feature.id === key)?.classId || "";
  };
  const keyed = new Map<string, ActCard[]>();
  for (const card of cards) {
    const list = keyed.get(card.key) ?? [];
    list.push(card);
    keyed.set(card.key, list);
  }
  for (const [key, list] of keyed) {
    const combine = key === "deflect-missiles" || key === "open-hand-technique";
    for (const card of combine ? list.slice(0, 1) : list) {
      const palm = key === "open-hand-technique";
      entries.push({
        key, cards: combine ? list : [card], source: source(key), sourceOnly: false, when: actTiming(card),
        title: palm ? "Техники открытой ладони" : card.key.startsWith("bardic-inspiration-d") ? "Вдохновить" : card.name,
        art: palm ? "badge:open-hand" : actArt(card, c, sheet),
        detail: palm ? "Попадание ударом «Шквала»" : actResult(card),
      });
    }
  }
  // Some book entries only describe an unlock, progression, or an unmarked rule.
  // Their source must remain accessible even if the core supplies no ActCard.
  function owner(key: string, title: string, detail: string, sourceOnly = false) {
    if (keyed.has(key)) return;
    entries.push({ key, cards: [], title, detail, source: source(key), sourceOnly, art: "feature:" + key, when: "passive" });
  }
  const cat = catalogFor(c);
  for (const {feature: f, classId} of sheet.features) {
    if (/improvement-\d$|ability-score-improvement/.test(f.id) || /feature$/i.test(f.en)) continue;
    const choice = picks.has(f.id) && !f.choice && !f.effects?.length && !grantedChoices(f).length;
    const progression = /^(monastic-tradition|arcane-tradition|bard-college|.*-starting-tools|bardic-inspiration-d\d+)$/.test(f.id);
    owner(f.id, f.id === "spellcasting-wizard" ? "Использование заклинаний" : f.name, plain[f.id] ?? (cat.classes[classId]?.name + " · " + f.level + " ур."), choice || progression);
  }
  for (const trait of sheet.traits) if (!trait.parent) owner("trait:" + trait.id, trait.name, "Расовая особенность");
  for (const feat of sheet.feats) owner("feat:" + feat.id, feat.name, "Черта");
  // Reading progression in class order matters for passives with no activation; put
  // the resource rules last so that combat results stay together.
  return entries.sort((a,b) => {
    const t = Object.keys(timing).indexOf(a.when) - Object.keys(timing).indexOf(b.when);
    if (t) return t;
    if (a.when === "passive") return Number(a.key === "ki") - Number(b.key === "ki") ||
      [...owners.keys()].indexOf(a.key) - [...owners.keys()].indexOf(b.key);
    return order(a.key) - order(b.key);
  });
}

export function abilityMatches(row: AbilityEntry, filter: AbilityFilter, source = "") {
  if (source && row.source !== source) return false;
  if (filter === "base") return row.source === "base";
  if (!source && (row.source === "base" || row.sourceOnly)) return false;
  if (filter === "none") return row.when !== "passive" &&
    row.cards.some(k => k.economy === "none" || k.economy === "free");
  return filter === "all" || filter === row.when;
}

export function economySymbol(e: Economy) {
  return ({action: "●", bonus: "▲", reaction: "◆", none: "", passive: "", free: ""})[e];
}
