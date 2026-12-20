import { displayProficiencies } from "./displayProficiencies";
import { hpAfterLevel } from "@garizs/dnd-core/progression";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import { formatDice, formatMod } from "./dice";
import { maneuverDC } from "./profiles/fighter";
import { ABILITIES } from "./types";
import { catalogFor } from "../data/personal";

export const circles = ["Заговоры", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"] as const;
const names = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };

export interface GrowthRow {
  label: string;
  from: string;
  to: string;
  detail?: string;
  resource?: string;
}

export function growthNumbers(c: Character, before: Sheet, next: Sheet) {
  const rows: GrowthRow[] = [];
  const change = (label: string, from: number | string, to: number | string, detail?: string) => {
    if (from !== to) rows.push({ label, from: String(from), to: String(to), detail });
  };
  const hp = hpAfterLevel(c.hp.current, before.hpMax.value, next.hpMax.value);
  change("Хиты", c.hp.current + "/" + before.hpMax.value, hp + "/" + next.hpMax.value,
    c.hp.current === 0 ? "Повышение не поднимает с нуля." : "Сохраняются потерянные хиты.");
  change("Бонус мастерства", formatMod(before.prof.value), formatMod(next.prof.value));
  change("Класс Доспеха", before.ac.value, next.ac.value);
  change("Скорость, фт", before.speed.value, next.speed.value);
  change("Атак за действие", before.attacksPerAction, next.attacksPerAction,
    "Дополнительные атаки входят в одно действие. Два источника Дополнительной атаки не складываются.");
  for (const a of ABILITIES) {
    const score = (s: Sheet) => s.scores[a].value + " (" + formatMod(s.mods[a]) + ")";
    change(names[a], score(before), score(next));
  }
  for (const attack of next.attacks) {
    const old = before.attacks.find(a => a.uid === attack.uid);
    if (!old) continue;
    change(attack.name + " · к атаке", formatMod(old.toHit.value), formatMod(attack.toHit.value));
    change(attack.name + " · урон", formatDice(old.damage), formatDice(attack.damage));
  }
  if (c.classes.some(cl => cl.classId === "fighter" && cl.subclassId === "battle-master")) {
    const hadManeuvers = before.resources.some(r => r.id === "superiority-dice");
    change("Сл приёмов", hadManeuvers ? maneuverDC(c, before) : "—", maneuverDC(c, next));
  }
  for (const s of catalogFor(c).ref.skills) {
    const old = before.skills[s.id], current = next.skills[s.id];
    if (old.prof !== current.prof) change(s.name, formatMod(old.calc.value), formatMod(current.calc.value));
  }
  const visible = displayProficiencies(catalogFor(c), next);
  for (const group of ["weapons", "armor", "languages", "tools"] as const) {
    const list = visible[group].filter(name => !before.profNames[group].includes(name));
    if (list.length) change("Новые владения", "—", list.join(", "));
  }
  for (const caster of next.casting) {
    const old = before.casting.find(x => x.classId === caster.classId);
    if (caster.prepared) change("Лимит подготовки", old?.prepared?.value ?? 0, caster.prepared.value, caster.className);
    if (caster.known != null) change("Известные заклинания", old?.known ?? 0, caster.known, caster.className);
    if (caster.cantrips) change("Заговоры", old?.cantrips ?? 0, caster.cantrips, caster.className);
  }
  return rows;
}

const left = (max: number, used: number) => Math.max(0, max - used) + "/" + max;
export function growthMagic(c: Character, before: Sheet, next: Sheet) {
  const rows: GrowthRow[] = [];
  next.slots.forEach((count, i) => {
    const old = before.slots[i] ?? 0;
    if (old === count) return;
    const used = c.slotsUsed[i] ?? 0;
    rows.push({
      label: "Ячейки " + circles[i + 1], from: String(old), to: String(count),
      detail: "Доступно " + left(old, used) + " → " + left(count, used),
    });
  });
  const old = before.pact, pact = next.pact;
  if (pact && (old?.level !== pact.level || old?.count !== pact.count)) {
    const value = (p: Sheet["pact"]) => p ? circles[p.level] + " × " + p.count : "—";
    rows.push({
      label: "Договор", from: value(old), to: value(pact),
      detail: "Доступно " + left(pact.count, c.pactUsed) + " · Короткий отдых",
    });
  }
  return rows;
}

export function growthResources(before: Sheet, next: Sheet) {
  const rows: GrowthRow[] = [];
  for (const r of next.resources) {
    const old = before.resources.find(x => r.id === x.id);
    if (old && old.max === r.max && old.die === r.die && old.reset === r.reset && old.unlimited === r.unlimited) continue;
    const dieChange = !!old && old.die && r.die && old.die !== r.die;
    const value = (v: typeof old) => !v ? "—" : v.unlimited ? "Без ограничения" : dieChange ? v.die! : left(v.max, v.used);
    const detail = [
      dieChange ? "Осталось " + left(r.max, r.used) : r.die,
      r.unlimited ? null : r.reset === "short" ? "Короткий отдых" : "Продолжительный отдых",
    ].filter(Boolean).join(" · ");
    rows.push({ label: r.name, from: value(old), to: value(r), detail, resource: r.id });
  }
  for (const r of before.resources) if (!next.resources.some(x => x.id === r.id)) {
    rows.push({ label: r.name, from: left(r.max, r.used), to: "—", resource: r.id, detail: "Источник больше не действует." });
  }
  return rows;
}

// Compare the initial build, not a store timestamp. A note typed in another
// view must survive committing a level but cannot invalidate its choices.
export function changedGrowthInputs(original: Character, current: Character) {
  if (current.id !== original.id) return ["Другой герой"];
  const groups: [string, (keyof Character)[]][] = [
    ["Классы и уровни", ["classes"]],
    ["Расчёт хитов", ["hpMethod", "hp", "exhaustion"]],
    ["Раса и характеристики", ["raceId", "subraceId", "raceBonusChoice", "base", "asi"]],
    ["Предыстория и владения", ["backgroundId", "skills", "expertise", "languages", "extraProfs"]],
    ["Выборы умений", ["choices"]],
    ["Магия", ["spells", "slotsUsed", "pactUsed"]],
    ["Снаряжение и запасы", ["inventory", "used", "toggles"]],
  ];
  return groups.filter(([, keys]) => keys.some(k => JSON.stringify(original[k]) !== JSON.stringify(current[k]))).map(([name]) => name);
}
