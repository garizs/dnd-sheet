import { Run } from "@garizs/dnd-core/engine/runtime";
import { mods } from "@garizs/dnd-core/engine/sources";
import { selected } from "@garizs/dnd-core/engine/frame";
import { cards, type Card } from "@garizs/dnd-core/engine/forecast";
import { type Price } from "@garizs/dnd-core/engine/world";
import { heroProfile as profileSchema } from "@garizs/dnd-vtt-client/protocol";
import { heroProfile } from "../../src/table/profile";
import { ownFight } from "../../src/table/personalFight";
import { type Character } from "../../src/rules/character";
import { derive, type Calc, type Sheet } from "../../src/rules/derive";
import { formatDice, type DiceExpr } from "../../src/rules/dice";
import { attuneLimit } from "../../src/rules/attune";
import { BEAST, STEEL, SERVANT, companion } from "../../src/rules/companion";
import { listedSpells, type ListedSpell } from "../../src/rules/listedSpells";
import { infusionCharges } from "../../src/rules/profiles/artificer";
import { needsSleep, planRest, projectRest, recoveries, restProblem, slotsCost, spendHitDie, type RestPlan } from "../../src/rules/rest";
import { ABILITIES, type Ability } from "../../src/rules/types";
import { heroEffects } from "../../src/rules/heroEffects";
import type { Tree } from "./compare";
import { damageTypes, latin, measures, names, type Names } from "./names";

const signed = (n: number) => (n < 0 ? "" : "+") + n;
export const calcText = (c: Calc, id: Names) => c.parts.length > 1 || c.parts[0]?.label !== "Базовое значение"
  ? c.value + " = " + c.parts.map(p => id(p.label) + " " + p.value).join(" + ") : String(c.value);
const diceText = (d: DiceExpr) => latin(formatDice(d));
const typed = (d: DiceExpr, type?: string | null) => [diceText(d), damageTypes(type)].filter(Boolean).join(" ");
const joined = (parts: (string | number | false | null | undefined)[], by = "; ") => parts.filter(Boolean).join(by);
/** "1к8 (Длинный меч)", "+4 (СИЛ)", "+3 · Учёный алхимик" */
function partText(part: string, id: Names) {
  const m = part.match(/^([=+−-]?\s*[\dк]+(?:\s*[+−-]\s*\d+)?)\s*(?:\((.+)\)|· (.+))?$/);
  return m ? joined([latin(m[1]), id(m[2] ?? m[3])], " ") : measures(part) || id(part);
}
const why = (parts: string[], id: Names) => parts.length > 1 ? " = " + parts.map(p => partText(p, id)).join(", ") : "";

/** Fields of Sheet written below, or left out on purpose. A new field shows up under "other". */
const covered = new Set<keyof Sheet>(["level", "prof", "scores", "mods", "saves", "deathSave", "skills", "checkBonus", "ac", "acNote",
  "initiative", "speed", "walkBeforeExhaustion", "hpMax", "hpBeforeExhaustion", "passive", "hitDice", "casting", "slots", "pact",
  "racialSpells", "breath", "resources", "attacks", "features", "traits", "profs", "profNames", "items", "attuned", "weight", "critFrom",
  "brutalDice", "dcs", "toggles", "otherSpeeds", "resists", "senses", "feats", "expertise", "effectLanguages",
  "warnings", "spellAttackBonusItems", "spellDcBonusItems", "attacksPerAction",
  // inputs of the cards, the spells and the rolls, visible in their results
  "owners", "spellEffects"]);

function numbers(c: Character, sheet: Sheet, id: Names): Tree {
  const form = c.vitals?.form;
  const guard: Record<string, string[]> = { resist: [], immune: [], vulnerable: [] };
  const game = ownFight(c, sheet);
  for (const { mod, f } of mods(new Run(game.world, {}, true), game.self, "guard")) {
    const row = mod.how === "weak" ? guard.vulnerable : guard[mod.how];
    const types = mod.to;
    if (types === "all") row.push("all");
    else if ("kind" in types) row.push(selected(f, types)?.id ?? types.id);
    else row.push(...types.map(t => t.id));
  }
  const beyond = (rows: [name: string, calc: Calc, ability: Ability, mark: string][]) => Object.fromEntries(rows
    .filter(([, calc, a, mark]) => mark || calc.parts.length !== 1 || calc.value !== sheet.mods[a] || id(calc.parts[0].label) !== a)
    .map(([name, calc, , mark]) => [name, joined([mark, calcText(calc, id)], " · ")]));
  const speeds = Object.entries(sheet.otherSpeeds).sort(([a], [b]) => a < b ? -1 : 1);
  return {
    level: sheet.level, prof: calcText(sheet.prof, id),
    scores: Object.fromEntries(ABILITIES.map(a => [a, `${signed(sheet.mods[a])} · ${calcText(sheet.scores[a], id)}`])),
    // A bare modifier repeats the line above. Only what adds something to it is written.
    saves: beyond(ABILITIES.map(a => [a, sheet.saves[a].calc, a, sheet.saves[a].prof ? "prof" : ""])),
    ...(sheet.deathSave.value && { deathSave: calcText(sheet.deathSave, id) }),
    checks: beyond(ABILITIES.map(a => [a, sheet.checkBonus[a], a, ""])),
    skills: beyond(Object.entries(sheet.skills).map(([k, s]) => [k, s.calc, s.ability, s.prof === "none" ? "" : s.prof])),
    passive: `perception ${sheet.passive.perception.value}, insight ${sheet.passive.insight.value}, investigation ${sheet.passive.investigation.value}`,
    ac: calcText(sheet.ac, id) + (sheet.acNote ? " · shield blocks monk defense" : ""),
    initiative: calcText(sheet.initiative, id),
    speed: calcText(sheet.speed, id),
    walk: sheet.walkBeforeExhaustion,
    ...(speeds.length && { otherSpeeds: speeds.map(([k, n]) => k + " " + n).join(", ") }),
    hpMax: calcText(sheet.hpMax, id),
    hp: joined([`${c.hp.current}/${sheet.hpMax.value}`, c.hp.temp && "temp " + c.hp.temp,
      sheet.hpBeforeExhaustion !== sheet.hpMax.value && "before exhaustion " + sheet.hpBeforeExhaustion], ", "),
    ...(form && { form: `${form.id ?? "custom"} hp ${form.current}/${form.max} ac ${form.ac} for ${form.remaining}s` }),
    hitDice: sheet.hitDice.map(h => `${h.total}d${h.die}` + (h.used ? ` used ${h.used}` : "")).join(", "),
    guard: Object.fromEntries(Object.entries(guard).filter(([, v]) => v.length)),
    ...(sheet.senses.length && { senses: sheet.senses.map(s => senseId(s.name) + " " + s.range).join(", ") }),
    ...(sheet.breath && { breath: `${sheet.breath.save} ${calcText(sheet.breath.dc, id)}; ${latin(sheet.breath.dice)} ${damageTypes(sheet.breath.type)}; ${sheet.breath.area.type} ${sheet.breath.area.size}` }),
    fight: joined([`attacks ${sheet.attacksPerAction}`, sheet.critFrom < 20 && "crit " + sheet.critFrom, sheet.brutalDice && "brutal " + sheet.brutalDice,
      sheet.spellAttackBonusItems && "spell attack items " + sheet.spellAttackBonusItems, sheet.spellDcBonusItems && "spell dc items " + sheet.spellDcBonusItems], ", "),
    gear: `attuned ${sheet.attuned}, weight ${+sheet.weight.total.toFixed(3)}/${sheet.weight.capacity}`,
    ...(sheet.dcs.length && { dcs: unique(sheet.dcs.map(d => [id(d.source), d.calc.value])) }),
    ...(sheet.toggles.length && { toggles: sheet.toggles.map(t => t.id) }),
    features: sheet.features.map(f => f.feature.id),
    traits: sheet.traits.map(t => t.id),
    feats: sheet.feats.map(f => f.id),
    profs: [...sheet.profs].sort(),
    expertise: [...sheet.expertise].sort(),
    languages: [...new Set(sheet.profNames.languages.map(id))].sort(),
    warnings: sheet.warnings.map(w => id(w.text)).sort(),
    ...Object.fromEntries(Object.keys(sheet).filter(k => !covered.has(k as keyof Sheet))
      .map(k => ["other " + k, JSON.stringify(sheet[k as keyof Sheet]) ?? ""])),
  };
}
const senseId = (name: string) => /т[её]мное/i.test(name) ? (/превосход/i.test(name) ? "superior-darkvision" : "darkvision") : /слепое/i.test(name) ? "blindsight"
  : /вибрац/i.test(name) ? "tremorsense" : /истин/i.test(name) ? "truesight" : "sense";
function unique(rows: [string, string | number][]) {
  const out: Record<string, string | number> = {};
  for (const [k, v] of rows) out[k in out ? k + " #" + Object.keys(out).filter(x => x.startsWith(k)).length : k] = v;
  return out;
}

function resources(sheet: Sheet, id: Names): Tree {
  return unique(sheet.resources.map(r => [r.id, joined([r.unlimited ? "unlimited" : `${r.max - r.used}/${r.max}`, r.die && latin(r.die), r.reset,
    r.note && /< 0|= 0/.test(r.note) && id(r.note)], " ")])) as Tree;
}

/** Only the counters. Named choices and history stay out. */
export function spent(a: Character, b: Character, id: Names): string {
  const out: string[] = [];
  for (const k of new Set([...Object.keys(a.used), ...Object.keys(b.used)])) {
    const n = (b.used[k] ?? 0) - (a.used[k] ?? 0);
    if (n) out.push(k + " " + signed(n));
  }
  b.slotsUsed.forEach((n, i) => { if (n !== (a.slotsUsed[i] ?? 0)) out.push(`slot-${i + 1} ${signed(n - (a.slotsUsed[i] ?? 0))}`); });
  if (a.pactUsed !== b.pactUsed) out.push("pact " + signed(b.pactUsed - a.pactUsed));
  if (a.hp.current !== b.hp.current) out.push("hp " + signed(b.hp.current - a.hp.current));
  if (a.hp.temp !== b.hp.temp) out.push("temp " + signed(b.hp.temp - a.hp.temp));
  if (a.exhaustion !== b.exhaustion) out.push("exhaustion " + signed(b.exhaustion - a.exhaustion));
  const turn = b.personal?.state?.actors.self?.turn;
  if (turn) for (const k of ["action","bonus","reaction"] as const)
    if (turn[k] < (a.personal?.state?.actors.self?.turn[k] ?? 1)) out.push(k);
  if (a.concentration !== b.concentration) out.push("concentration " + (b.concentration ?? "ends"));
  return out.join(", ");
}

function companions(c: Character, sheet: Sheet): Tree {
  const out: Tree = {};
  for (const id of [STEEL, BEAST, SERVANT] as const) {
    const x = companion(c, sheet, id);
    if (x) out[id] = joined([`hp ${x.hp}/${x.max}`, "ac " + x.ac, x.attackBonus != null && signed(x.attackBonus), x.damage && latin(x.damage)], ", ");
  }
  return out;
}

/** Every field of a row which says something else than the sheet, whoever has added it. */
export function differs<T extends object>(name: string, row: T, sheet: { [K in keyof T]?: T[K] | undefined } | undefined): string[] {
  if (!sheet) return [name + " new " + latin(JSON.stringify(row))];
  const text = (v: unknown) => v === undefined ? "nothing" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return ([...new Set([...Object.keys(row), ...Object.keys(sheet)])] as (keyof T & string)[])
    .filter(k => JSON.stringify(row[k]) !== JSON.stringify(sheet[k])).map(k => `${name} ${k} ${latin(text(row[k]))}`);
}

const slotsText = (max: number[], used: number[]) => max.map((n, i) => `${n - (used[i] ?? 0)}/${n}`).join(" ").replace(/( 0\/0)+$/, "");
function limits(c: Character, sheet: Sheet): Tree {
  const turn = c.personal?.state?.actors.self?.turn;
  return {
    attacks: ((turn?.attacks ?? 0) || (turn?.action !== 0 ? sheet.attacksPerAction : 0)) + " left",
    attune: attuneLimit(c), sleep: needsSleep(sheet) + "h",
    infusions: c.profiles?.artificer?.infusions?.map(i => i.id + " " + (i.charges ?? 0) + "/" + infusionCharges(i.id)),
  };
}

/** Сравниваем каждое поле профиля. Текст остаётся в локальной книге, в слепок
 * идут значения и номера. Номера экземпляров героев не зависят от порядка прогона. */
function serialise(row: object): Tree {
  const out: Tree = {};
  for (const [k,v] of Object.entries(row)) {
    if (v === undefined || ["name", "characterId", "label", "text", "note", "desc", "sourceName", "fromName"].includes(k)) continue;
    if (v && typeof v === "object") out[k] = serialise(v);
    else if (typeof v === "string") out[k] = /[а-яё]/i.test(v) ? measures(v) : v;
    else out[k] = v;
  }
  return out;
}

export const byLevel = (a: ListedSpell,b: ListedSpell) =>
  a.spell.level - b.spell.level || a.spell.id.localeCompare(b.spell.id);
const price = (p: Price) => [p.kind, p.ref, p.level, p.count, p.pact && "pact"].filter(Boolean).join(" ");
function record(c: Card): Tree {
  return { number: c.command.skill, part: c.command.part, level: c.command.slot,
    source: c.command.magic, mode: c.category, cost: c.costs.map(price), aim: serialise(c.aim),
    ...(c.reason && { blocked: true }) };
}
function attackRows(sheet: Sheet, id: Names) {
  return Object.fromEntries(sheet.attacks.map(a => [a.uid, {
    hit: calcText(a.toHit,id), damage: typed(a.damage,a.damageType) + why(a.damageParts,id),
    extra: a.extra.map(d => d.dice + " " + d.type), crit: a.critFrom,
    reach: a.reach, range: a.ranged && [a.ranged.normal,a.ranged.long ?? 0], ability: a.ability,
    proficient: a.proficient, marks: a.marks, magical: a.magical, props: a.props,
  }]));
}

export function readHero(c: Character): Tree {
  const s = derive(c), id = names(c, s);
  const game = ownFight(c, s), { world, self } = game;
  const battle = game.playing ? world : { ...world, state: { ...world.state, clock: { ...world.state.clock, order: [self], current:self } } };
  const options = game.available ? [...cards(battle, self), ...cards(world, self, true).map(card => ({ ...card, id:"outside:" + card.id }))] : [];
  const offered = Object.fromEntries(options.map(k => [k.id, record(k)]));
  const current = world.state.actors[self];
  const blocked: Tree = {};
  for (const card of options) if (card.reason) {
    const group = id(card.reason);
    blocked[group] = [...(blocked[group] as string[] ?? []), card.id];
  }
  const profile = heroProfile(c, s, true);
  const checked = profileSchema.safeParse(profile);
  const spells: Tree = {};
  for (const { classId, spell, prepared, ritualOnly } of listedSpells(c, s).sort(byLevel)) {
    const source = spells[classId] as Tree ?? (spells[classId] = {});
    source[spell.id] = { level: spell.level, prepared, ritualOnly,
      offers: options.filter(k => k.art === spell.id).map(k => k.id) };
  }
  const passives = Object.fromEntries(Object.entries(s.passive).map(([k,n]) => [k, calcText(n,id)]));
  const book = world.book;
  const owned = book.ownedBy(current);
  return prune({
    ...numbers(c, s, id), limits: limits(c, s), resources: resources(s, id), companions: companions(c, s),
    attacks: attackRows(s,id), acts: offered, blocked, owned, passiveChecks: passives,
    conditions: c.conditions, exhaustion: c.exhaustion, effects: heroEffects(c).map(e => [e.key, e.power].join(" ")),
    magic: { spells, slots: slotsText(s.slots,c.slotsUsed), pact: s.pact && serialise(s.pact) },
    supply: serialise(current.stock),
    table: checked.success ? serialise(profile) : { refused: checked.error.issues.map(i => i.path.join(".") + " " + i.code) },
  });
}
export function readStep(c: Character): Tree {
  const sheet = derive(c), id = names(c, sheet);
  return prune({ ...numbers(c, sheet, id), attacks: attackRows(sheet,id), limits: limits(c,sheet),
    resources: resources(sheet,id), companions: companions(c,sheet),
    slots: slotsText(sheet.slots, []), pact: sheet.pact && serialise(sheet.pact),
    spells: sheet.casting.map(k => k.classId + " " + k.cantrips + "/" + (k.known ?? k.prepared?.value ?? 0) + " up to " + k.maxLevel) });
}

function prune(tree: Tree): Tree {
  return Object.fromEntries(Object.entries(tree).flatMap(([k, v]): [string, Tree[string]][] => {
    if (v === undefined || v === "" || Array.isArray(v) && !v.length) return [];
    if (typeof v !== "object" || v === null || Array.isArray(v)) return [[k, v]];
    const next = prune(v as Tree);
    return Object.keys(next).length ? [[k, next]] : [];
  }));
}

/** Everything is spent, then the hero rests. */
export function readRests(tired: Character): Tree {
  const sheet = derive(tired);
  const id = names(tired, sheet);
  const after = (plan: RestPlan, kind: "short" | "long"): Tree => {
    const problem = restProblem(tired, sheet, plan);
    if (problem) return { refused: id(problem) };
    const { next, ended, equipmentIssue } = projectRest(tired, sheet, plan);
    const now = derive(next);
    const healed = structuredClone(next);
    const die = now.hitDice.find(h => h.total > h.used)?.die;
    const hd = kind === "short" && die ? spendHitDie(healed, now, die, die) : undefined;
    return prune({
      time: next.vitals?.elapsed ? next.vitals.elapsed / 60 + "min" : "",
      hp: `${next.hp.current}/${now.hpMax.value}` + (next.hp.temp ? " temp " + next.hp.temp : ""),
      exhaustion: next.exhaustion, conditions: next.conditions,
      hitDice: now.hitDice.map(h => `${h.total - h.used}/${h.total} d${h.die}`).join(", "),
      ...(hd !== undefined && { hitDie: `d${die} = ${die} heals ${hd}` }),
      ...(now.slots.some(Boolean) && { slots: slotsText(now.slots, next.slotsUsed) }),
      ...(now.pact && { pact: `${now.pact.count - next.pactUsed}/${now.pact.count}` }),
      left: Object.fromEntries(now.resources.filter(r => !r.unlimited && r.used).map(r => [r.id, `${r.max - r.used}/${r.max}`])),
      ended: ended.map(id), concentration: next.concentration ?? "", issue: equipmentIssue ? id(equipmentIssue) : "",
    });
  };
  const short = planRest(tired, sheet, "short");
  // Take back as many slots as the chosen recovery allows, the highest first.
  const source = recoveries(tired, sheet).find(r => !r.used);
  if (source) {
    short.source = source.id;
    for (let i = 4; i >= 0; i--) while (short.slots[i] < (tired.slotsUsed[i] ?? 0) && slotsCost(short.slots) + i + 1 <= source.limit) short.slots[i]++;
  }
  return prune({ spent: spent({ ...tired, used: {}, slotsUsed: [], pactUsed: 0 }, tired, id), short: after(short, "short"), long: after(planRest(tired, sheet, "long"), "long") });
}
