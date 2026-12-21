import type { Spell } from "./types";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import type { SpellResult, SpellEffect } from "./spellcalc";
import { spellEconomy } from "./acts";
import { spellSlotSources, type SlotSource } from "./spellcasting";
import type { ListedSpell } from "./listedSpells";
import type { SpellDraft } from "./pendingSpell";
import { formatDice } from "./dice";

export const numeral = (level: number) => ["Заговор", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][level] ?? String(level);
export const levelLabel = (level: number) => level ? numeral(level) + " уровень" : "Заговоры";
export const formula = (e: SpellEffect) => e.count > 1 ? e.count + " × (" + formatDice(e.expr) + ")" : formatDice(e.expr);

export const effectNames = {
  damage: "Урон", heal: "Лечение", temp: "Временные хиты", hpmax: "Хиты и максимум хитов",
  pool: "Запас хитов целей", rider: "Доп. урон",
};
export const damageForms: Record<string, string> = {
  acid: "кислотой", bludgeoning: "дробящий", cold: "холодом", fire: "огнём", force: "силовым полем",
  lightning: "электричеством", necrotic: "некротической энергией", piercing: "колющий",
  poison: "ядом", psychic: "психической энергией", radiant: "излучением", slashing: "рубящий", thunder: "звуком",
};
export function labelEffect(e: SpellEffect) {
  const form = e.type && damageForms[e.type];
  if (e.kind === "damage" && form && ["дробящий","колющий","рубящий"].includes(form))
    return form.charAt(0).toUpperCase() + form.slice(1) + " урон";
  return [effectNames[e.kind], form].filter(Boolean).join(" ");
}

export interface SpellPayment extends SlotSource {
  created?: boolean;
  max?: number;
}

export function spellPayments(c: Character, sheet: Sheet, l: ListedSpell, table = false): SpellPayment[] {
  if (l.resourceId || l.ritualOnly || !l.spell.level) return [];
  return spellSlotSources(l.spell, c, sheet, l.classId).flatMap((s): SpellPayment[] => {
    if (s.kind === "mastery" && !l.prepared && !l.always) return [];
    if (s.kind === "pact") return [{ ...s, max: sheet.pact?.count }];
    if (s.kind !== "spellcasting") return [{ ...s, max: s.kind === "signature" ? 1 : undefined }];
    const i = s.level - 1;
    const extra = table ? 0 : c.resourceEffects?.createdSlots?.[i] ?? 0;
    const max = (sheet.slots[i] ?? 0) - extra;
    const choices: SpellPayment[] = [];
    if (max > 0) choices.push({ ...s, max, left: Math.max(0, s.left - extra) });
    if (extra) choices.push({ ...s, id: "created:" + s.level, max: extra, left: extra, created: true });
    return choices;
  });
}

export const paymentName = (s: Pick<SpellPayment, "kind" | "level" | "created">, compact = false) => {
  const prefix = s.created ? "Создана " : s.kind === "pact" ? "Договор " : s.kind === "mastery" ? "Мастерство "
    : s.kind === "signature" ? "Фирменное " : compact ? "" : "Обычная ";
  return prefix + numeral(s.level);
};

export const specialSpellNames = { eyes:"Глаза тьмы", psionic:"Псионическое чародейство" };

/** A resumed roll and its history must describe the payment already made.
 * The final created slot can be gone by now, and the next offer may differ. */
export function castPaymentName(d: SpellDraft, owner?: string, showCantrip = false) {
  const origin = d.repeat ? "Повтор" : d.ritual ? "Ритуал"
    : d.special ? specialSpellNames[d.special] : d.divine === "card" ? "Звёздная карта"
    : d.source === "pact" ? "Договор" : d.source.startsWith("created:") ? "Создана"
    : d.source === "mastery" ? "Мастерство" : d.source.startsWith("signature-spell:") ? "Фирменное" : undefined;
  return [owner === origin ? undefined : owner, d.slot || showCantrip ? numeral(d.slot) : undefined, origin]
    .filter(Boolean).join(" · ");
}

export function appliedPayment(d: SpellDraft, sources: SpellPayment[]): SpellPayment | undefined {
  if (!d.source || d.special || d.divine === "card" || d.repeat || d.ritual) return;
  const paid = sources.find(p => p.id === d.source && p.level === d.slot);
  if (paid) return paid;
  // A temporary slot ceases to exist when spent. Never substitute an ordinary one.
  if (d.source === "created:" + d.slot)
    return { id:d.source, level:d.slot, kind:"spellcasting", created:true, left:0 };
}

export function actualSpell(spell: Spell, slot: number, meta?: string): Spell {
  let { conc, dur, range, cast } = spell;
  if (spell.id === "bestow-curse" && slot >= 4) {
    conc = slot < 5;
    dur = slot === 4 ? "до 10 минут" : slot < 7 ? "8 часов" : slot < 9 ? "24 часа" : "До рассеивания";
  }
  if (["hex", "hunters-mark"].includes(spell.id) && slot >= 3) dur = slot >= 5 ? "до 24 часов" : "до 8 часов";
  if (meta === "quickened") cast = "1 бонусное действие";
  if (meta === "distant") range = range === "Касание" ? "30 футов" : range.replace(/^(\d+)(?= фут)/, value => String(Number(value) * 2));
  if (meta === "extended") dur = dur.replace(/(\d+)\s*(минут[а-я]*|час[а-я]*)/u, (_, number, unit) => unit.startsWith("час")
    ? Math.min(24, +number * 2) + " ч" : Math.min(1440, +number * 2) + " мин");
  return { ...spell, cast, range, dur, conc };
}

export function castSeconds(spell: Spell, ritual?: boolean, extendedCast?: boolean) {
  if (spell.id === "plant-growth" && extendedCast) return 8 * 3600;
  const base = spellEconomy(spell.cast).economy === "passive" ? parseInt(spell.cast) * (/час/.test(spell.cast) ? 3600 : 60) : 0;
  return (base || 0) + (ritual ? 600 : 0);
}

export function needsMaterials(s: Spell, classId: string) {
  return classId === "artificer" || !!s.mat && /ценой|стоимост|поглощ|расходу|\d\s*(?:[зсмп]м|золот|серебр)/i.test(s.mat);
}

export function areaShape(s: Spell, slot: number, ring = false) {
  if (s.id === "wall-of-fire") return { type: ring ? "ring" : "wall", name: ring ? "Кольцо" : "Стена",
    dimensions: [ring ? "Диаметр до 20 фт" : "Длина до 60 фт", "Высота 20 фт", "Толщина 1 фт"] };
  if (!s.aoe) return;
  let size = s.aoe.size;
  const extra = Math.max(slot - s.level, 0);
  if (s.id === "fog-cloud") size += 20 * extra;
  if (["confusion", "creation", "create-or-destroy-water"].includes(s.id)) size += 5 * extra;
  if (s.aoe.name.includes("квадрат")) return { type: "square", name: "Квадрат", dimensions: ["Сторона " + size + " фт"] };
  if (s.aoe.name.includes("круг")) return { type: "circle", name: "Круг", dimensions: ["Радиус " + size + " фт"] };
  const { type } = s.aoe;
  const ft = size + " фт";
  if (type === "cube") return { type, name: "Куб", dimensions: [(s.id === "alarm" ? "Ребро до " : "Ребро ") + ft] };
  if (type === "sphere") return { type, name: "Сфера", dimensions: ["Радиус " + ft] };
  if (type === "cone") return { type, name: "Конус", dimensions: ["Длина " + ft] };
  if (type === "line") {
    const widths: Record<string, number> = { "gust-of-wind": 10, "lightning-bolt": 5, sunbeam: 5, "tashas-caustic-brew": 5, "aganazzars-scorcher": 5, "investiture-of-flame": 5 };
    return { type, name: "Линия", dimensions: ["Длина " + ft, ...(widths[s.id] ? ["Ширина " + widths[s.id] + " фт"] : [])] };
  }
  if (type === "cylinder") {
    const heights: Record<string, number> = { "flame-strike": 40, "ice-storm": 40, "magic-circle": 20, moonbeam: 40,
      "reverse-gravity": 100, "sleet-storm": 20, "conjure-volley": 20, maelstrom: 5, dawn: 40, whirlwind: 30 };
    const h = heights[s.id];
    return { type, name: "Цилиндр", dimensions: ["Радиус " + ft, ...(h ? [(s.id === "maelstrom" ? "Глубина " : "Высота ") + h + " фт"] : [])] };
  }
}

export function rangeLabel(s: Spell) {
  return s.range.replace(/фут(?:ов|а)?/g, "фт");
}

export function durationLabel(s: Spell) {
  return s.dur.replace(/^вплоть до/i, "До").replace(/^до /, "До ").replace(/^Мгновенная$/, "Мгновенно");
}

export const chooseRecipient = (s: Spell) =>
  !!s.heal && s.range !== "На себя" || ["fly", "mage-armor", "invisibility", "greater-invisibility", "bless", "haste", "guidance",
    "enhance-ability", "shield-of-faith", "protection-from-evil-and-good", "longstrider", "jump", "darkvision", "barkskin", "polymorph", "freedom-of-movement"].includes(s.id);

// A formula in the catalogue is not evidence that damage happens at the moment of casting.
const delayedAttack = new Set(["faithful-hound", "flame-blade", "booming-blade", "green-flame-blade", "magic-stone", "storm-sphere",
  "wrath-of-nature", "wall-of-light", "crown-of-stars", "blade-of-disaster", "arcane-hand", "produce-flame"]);
const immediate = new Set(["call-lightning", "sleep", "false-life", "magic-missile", "heat-metal", "insect-plague", "sunbeam",
  "wall-of-fire", "wall-of-ice", "wall-of-thorns", "wind-wall", "mind-sliver", "tashas-mind-whip", "mind-spike",
  "immolation", "enervation", "dawn", "wall-of-light", "mental-prison", "life-transference", "regenerate"]);

export function castOutcome(r: SpellResult) {
  const s = r.spell;
  const e = r.effects[0];
  if (r.attack && (!delayedAttack.has(s.id) || s.id === "produce-flame" && r.throwFlame)) return "attack";
  if (!e || e.kind === "rider" || !e.expr.dice.length) return "effect";
  if (immediate.has(s.id)) return "roll";
  if (["prismatic-spray", "dimension-door", "vitriolic-sphere", "negative-energy-flood"].includes(s.id)) return "effect";
  return (/мгновенн/i.test(s.dur) && (e.kind === "heal" || !!s.save)) ? "roll" : "effect";
}

/** A non-numerical rule or delayed effect is not permission to roll or modify another character. */
export function manualSpellStep(r: SpellResult): string | undefined {
  const s = r.spell;
  const kind = castOutcome(r);
  const hint: Record<string, string> = {
    "ray-of-enfeeblement": "При попадании цель вручную уменьшает вдвое урон от атак оружием с СИЛ. В конце своего хода она проходит спасбросок ТЕЛ.",
    contagion: "При попадании выберите болезнь. Цель отслеживает спасброски ТЕЛ в конце своих ходов.",
    "plane-shift": "Атака нужна для изгнания несогласной цели. При попадании она делает спасбросок ХАР. Для перехода с согласными союзниками используйте описание.",
    "chaos-bolt": "Выберите одну из двух граней к8 для типа урона. При совпадении выберите новую цель в 30 фт. Ещё одна атака и урон — в правилах, без новой ячейки.",
    "flame-strike": "При усилении назначьте дополнительные к6 огню или излучению.",
    "heroes-feast": "После часа пира бросьте 2к10. Каждый участник отмечает прирост текущих и максимальных хитов.",
    "vitriolic-sphere": "Цель делает спасбросок ЛОВ. Сверьте урон сейчас и в конце следующего хода по описанию.",
    "dispel-magic": "Для каждого эффекта выше выбранной ячейки выполните проверку базовой характеристики против Сл 10 + уровень эффекта.",
  };
  if (hint[s.id]) return hint[s.id];
  if (s.id === "produce-flame" && !r.throwFlame)
    return "Пламя остаётся в руке до 10 минут. Его можно метнуть при наложении или за действие в один из следующих ходов.";
  if (kind === "effect" && r.effects.some(e => e.expr.dice.length))
    return "Когда выполнится условие из описания, бросьте кости в разделе «Правила и компоненты». Цель отмечает результат.";
  if (!r.effects.length && !["shield", "mage-armor", "fly", "alarm", "counterspell"].includes(s.id))
    return s.save ? "Цель делает спасбросок в указанный в описании момент и отмечает результат." :
      "Выберите цель или область по описанию и отметьте результат вручную.";
}
