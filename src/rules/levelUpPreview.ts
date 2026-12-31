import { displayProficiencies } from "./displayProficiencies";
import { hpAfterLevel } from "@garizs/dnd-core/progression";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import { formatDice, formatMod } from "./dice";
import { ABILITIES } from "./types";
import { catalogFor } from "../data/personal";

export const circles = ["Заговоры", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"] as const;
const names = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };

interface SlotState {
  source: "spell" | "pact";
  level: number;
  max: number;
  left: number;
}

export interface GrowthRow {
  label: string;
  from: string;
  to: string;
  detail?: string;
  resource?: string;
  // Keep the printable diff for summaries. Renderers never parse it to infer a source or damage type.
  slot?: {before?: SlotState; after: SlotState; created?: number};
  stock?: {before?: Sheet["resources"][number]; after?: Sheet["resources"][number]};
  caster?: string;
  feature?: string;
  die?: {before: number; after: number};
  attack?: {uid?: string; before?: number; after: number};
  damage?: {uid: string; before?: string | null; after?: string | null};
}

export function growthNumbers(c: Character, before: Sheet, next: Sheet) {
  const rows: GrowthRow[] = [];
  const change = (label: string, from: number | string, to: number | string, detail?: string, data?: Partial<GrowthRow>) => {
    if (from !== to) rows.push({ label, from: String(from), to: String(to), detail, ...data });
  };
  const hp = hpAfterLevel(c.hp.current, before.hpMax.value, next.hpMax.value);
  change("Хиты", c.hp.current + "/" + before.hpMax.value, hp + "/" + next.hpMax.value,
    c.hp.current === 0 ? "Повышение не поднимает с нуля" : c.hp.current < before.hpMax.value ? "Потерянные хиты остаются" : undefined);
  change("Бонус мастерства", formatMod(before.prof.value), formatMod(next.prof.value));
  change("Класс Доспеха", before.ac.value, next.ac.value);
  change("Скорость, фт", before.speed.value, next.speed.value);
  change("Атак за действие", before.attacksPerAction, next.attacksPerAction,
    "Одним действием «Атака»");
  for (const a of ABILITIES) {
    const score = (s: Sheet) => s.scores[a].value + " (" + formatMod(s.mods[a]) + ")";
    change(names[a], score(before), score(next));
  }
  for (const attack of next.attacks) {
    const old = before.attacks.find(a => a.uid === attack.uid);
    if (!old) continue;
    change(attack.name + " · к атаке", formatMod(old.toHit.value), formatMod(attack.toHit.value), undefined,
      {attack:{uid:attack.uid,before:old.toHit.value,after:attack.toHit.value}});
    change(attack.name + " · урон", formatDice(old.damage), formatDice(attack.damage), undefined,
      {damage:{uid:attack.uid,before:old.damageType,after:attack.damageType}});
  }
  if (c.classes.some(cl => cl.classId === "fighter" && cl.subclassId === "battle-master")) {
    const hadManeuvers = before.resources.some(r => r.id === "superiority-dice");
    change("Сл приёмов", hadManeuvers ? before.maneuverDc : "—", next.maneuverDc);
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
  // The actual calculated contribution already takes loss of consciousness into account.
  const auraBonus = (s:Sheet)=>s.saves.con.calc.parts.find(p=>p.label==="Аура защиты (сам паладин)")?.value;
  const aura = (s:Sheet,id:string)=>s.features.some(f=>f.feature.id===id);
  if (aura(next,"aura-of-protection")) {
    change("Аура защиты",formatMod(auraBonus(before) ?? 0),formatMod(auraBonus(next) ?? 0),
      "К спасброскам, пока паладин в сознании.",{feature:"aura-of-protection"});
    for (const [feature,label] of [["aura-of-protection","Радиус защиты"],["glory-aura-of-alacrity","Радиус рвения"]]) {
      if (!aura(next,feature)) continue;
      const feet = (s:Sheet)=>!aura(s,feature)?"—":(feature==="aura-of-protection"
        ? (aura(s,"aura-improvements") ? 30 : 10) : (aura(s,"aura-improvements") ? 10 : 5))+" фт";
      change(label,feet(before),feet(next),undefined,{feature});
    }
  }
  for (const caster of next.casting) {
    const old = before.casting.find(x => x.classId === caster.classId);
    const origin = {caster:caster.classId};
    change("Сл заклинаний",old?.dc.value ?? "—",caster.dc.value,caster.className,origin);
    change("Атака заклинанием",old ? formatMod(old.attack.value) : "—",formatMod(caster.attack.value),caster.className,
      {...origin,attack:{before:old?.attack.value,after:caster.attack.value}});
    if (caster.prepared) change("Лимит подготовки", old?.prepared?.value ?? 0, caster.prepared.value, caster.className, origin);
    if (caster.known != null) change("Известные заклинания", old?.known ?? 0, caster.known, caster.className, origin);
    if (caster.cantrips) change("Заговоры", old?.cantrips ?? 0, caster.cantrips, caster.className, origin);
  }
  return rows;
}

const left = (max: number, used: number) => Math.max(0, max - used) + "/" + max;
export function growthMagic(c: Character, before: Sheet, next: Sheet) {
  const rows: GrowthRow[] = [];
  next.slots.forEach((total, i) => {
    const created = c.resourceEffects?.createdSlots?.[i] ?? 0;
    const count = Math.max(0, total-created);
    const old = Math.max(0,(before.slots[i] ?? 0)-created);
    if (old === count) return;
    const used = c.slotsUsed[i] ?? 0;
    const stock = (max:number):SlotState => ({source:"spell",level:i+1,max,left:Math.max(0,max-used)});
    rows.push({
      slot:{before:stock(old),after:stock(count),created},
      label: "Ячейки " + circles[i + 1], from: String(old), to: String(count),
      detail: "Доступно " + left(old, used) + " → " + left(count, used),
    });
  });
  const old = before.pact, pact = next.pact;
  if (pact && (old?.level !== pact.level || old?.count !== pact.count)) {
    const value = (p: Sheet["pact"]) => p ? circles[p.level] + " × " + p.count : "—";
    const stock = (p:NonNullable<Sheet["pact"]>):SlotState =>
      ({source:"pact",level:p.level,max:p.count,left:Math.max(0,p.count-c.pactUsed)});
    rows.push({
      slot:{before:old ? stock(old) : undefined, after:stock(pact)},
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
      r.unlimited ? null : r.reset === "short" ? "Короткий отдых" : "Долгий отдых",
    ].filter(Boolean).join(" · ");
    const oldSides = Number(old?.die?.slice(1)), sides = Number(r.die?.slice(1));
    const die = dieChange && oldSides > 0 && sides > 0 ? {before:oldSides,after:sides} : undefined;
    rows.push({ label: r.name, from: value(old), to: value(r), detail, resource: r.id, die, stock:{before:old,after:r} });
  }
  for (const r of before.resources) if (!next.resources.some(x => x.id === r.id)) {
    rows.push({ label: r.name, from: left(r.max, r.used), to: "—", resource: r.id, stock:{before:r}, detail: "Источник больше не действует." });
  }
  return rows;
}

// Compare the initial build, not a store timestamp. A note typed in another
// view must survive committing a level but cannot invalidate its choices.
// live: at the table these change by themselves in a fight and are no reason to stop choosing.
const LIVE = new Set<keyof Character>(["exhaustion", "slotsUsed", "pactUsed", "used", "toggles", "inventory", "resourceEffects"]);
export function changedGrowthInputs(original: Character, current: Character, live = false) {
  if (current.id !== original.id) return ["Другой герой"];
  const groups: [string, (keyof Character)[]][] = [
    ["Классы и уровни", ["classes"]],
    ["Расчёт хитов", ["hpMethod", "hp", "exhaustion"]],
    ["Раса и характеристики", ["raceId", "subraceId", "raceBonusChoice", "base", "asi"]],
    ["Предыстория и владения", ["backgroundId", "skills", "expertise", "languages", "extraProfs"]],
    ["Выборы умений", ["choices"]],
    ["Магия", ["spells", "slotsUsed", "pactUsed", "resourceEffects"]],
    ["Снаряжение и запасы", ["inventory", "used", "toggles"]],
  ];
  const value = (c: Character, key: keyof Character) => JSON.stringify(live && key === "hp" ? c.hp.maxOverride : c[key]);
  return groups.filter(([, keys]) => keys.some(k => !(live && LIVE.has(k)) && value(original, k) !== value(current, k))).map(([name]) => name);
}
