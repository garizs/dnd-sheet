import { z } from "zod";
import { fitsFileJson } from "../state/fileJson";
import { formatDice, formatMod, parseDice } from "../rules/dice";
import { conditionById, damageTypeById } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character, InvItem } from "../rules/character";
import { abilityShort, derive, inventoryName } from "../rules/derive";
import { saveTransfer, useStore } from "../state/store";
import { heroProfile } from "./profile";
import { projectResources } from "./resources";
import { applyPossessions, possessions, restoreNotes, sharedPossessions, withSharedItems } from "./possessions";

// Mirrors the closed-session contract in dnd-vtt. No imported key is used to
// look up a setter. Apply only known resource IDs and the fields below.
export const transferId = z.string().regex(/^[A-Za-z0-9_-]{6,128}$/);
const id = z.string().max(128).regex(/^[a-zA-Z0-9_-]+(?:[.:#][a-zA-Z0-9_-]+)*$/)
  .refine(k => k.split(/[.:#]/).every(s => s !== "prototype" && !Object.hasOwn(Object.prototype, s)));
const count = z.int().min(0).max(9999);
const slot = count.max(99);
const mark = count.max(3);
const flags = ["grappled", "restrained", "paralyzed", "stunned", "unconscious", "petrified", "prone"] as const;
const values = z.strictObject({
  hp: z.strictObject({ current: count, temp: count, max: count.min(1) }).refine(h => h.current <= h.max),
  deathSaves: z.strictObject({ ok: mark, fail: mark, stable: z.boolean().optional() })
    .refine(s => !(s.fail === 3 && (s.ok === 3 || s.stable))).optional(),
  inspiration: z.boolean(),
  exhaustion: count.max(6).optional(), // PHB 2014 p. 291
  slotsUsed: z.array(slot).length(9),
  pactUsed: slot,
  resources: z.array(z.strictObject({ id, used: count })).max(128)
    .refine(list => new Set(list.map(r => r.id)).size === list.length),
  conditions: z.array(z.enum(flags)).max(flags.length).refine(list => new Set(list).size === list.length),
  concentration: z.strictObject({ id, slot: slot.max(9) }).nullable(),
  ...possessions.shape,
});

export const departure = z.strictObject({
  origin: z.literal("home"), transferId, exportedAt: z.int(), base: values, applied: z.boolean(),
});
const result = values.extend({
  kind: z.literal("dnd-result"), version: z.literal(1),
  characterId: id, transferId, name: z.string().min(1).max(32),
}).refine(r => r.hp.current ? !r.deathSaves : !r.concentration);

type Values = z.infer<typeof values>;
export function baseline(c: Character): Values {
  const p = heroProfile(withSharedItems(c));
  return {
    hp: p.hp, deathSaves: p.deathSaves, inspiration: !!p.inspiration, exhaustion: c.exhaustion,
    slotsUsed: p.slots.used, pactUsed: p.pact?.used ?? 0,
    conditions: flags.filter(k => c.conditions.includes(k)),
    resources: p.resources.map(({ id, used }) => ({ id, used })),
    concentration: p.concentration,
    ...sharedPossessions(c),
  };
}

// Adapt the downloaded counters for the same validator and projections as live
// play. Caps, resource availability and item choices still come from the sheet.
function project(c: Character, r: Values): Character {
  const mismatch = "Лимиты героя и итога расходятся. Сверьте класс, уровень и ресурсы с мастером.";
  const equipped = structuredClone(withSharedItems(c));
  applyPossessions(equipped, r);
  const p = heroProfile(equipped);
  const resources = new Map(r.resources.map(x => [x.id, x.used]));
  if (resources.size !== p.resources.length || (!p.pact && r.pactUsed) ||
      p.slots.max.some((max, i) => r.slotsUsed[i] > max)) throw new Error(mismatch);
  return projectResources(equipped, {
    characterId: c.id, self: c.id, turn: null, concentration: r.concentration, exhaustion: r.exhaustion,
    deathSaves: r.hp.current ? undefined : r.deathSaves ?? { ok: 0, fail: 0 },
    resources: p.resources.map(x => {
      const used = resources.get(x.id);
      if (used === undefined) throw new Error(mismatch);
      return { ...x, used };
    }),
    pact: p.pact && { ...p.pact, used: r.pactUsed },
    token: {
      kind: "hero", id: c.id, health: r.hp, inspiration: r.inspiration,
      slots: { levels: p.slots.max.flatMap((max, i) => max ? [{ level: i + 1, max, current: max - r.slotsUsed[i] }] : []) },
      actions: { action: null, bonus: false, reaction: false, prone: r.conditions.includes("prone") },
      movement: { conditions: Object.fromEntries(r.conditions.filter(k => k !== "prone").map(k => [k, true])) },
    },
  });
}

export type Selection = Record<number, "home" | "table">;

interface Change {
  label: string;
  base: string;
  home: string;
  table: string;
  conflict: boolean;
  apply: (c: Character) => void;
}

function hpText(v: Values) {
  const { hp, deathSaves } = v;
  return hp.current + " / " + hp.max + (v.exhaustion ? " · истощение " + v.exhaustion : "") + (hp.current === 0
    ? " · успехов " + (deathSaves?.ok ?? 0) + ", провалов " + (deathSaves?.fail ?? 0) + (deathSaves?.stable ? " · стабилен" : "")
    : "");
}
const yes = (v: boolean) => v ? "Да" : "Нет";
const currency = { gp: "Золотые", sp: "Серебряные", cp: "Медные", pp: "Платиновые", ep: "Электрумовые" };
function itemText(item?: InvItem) {
  if (!item) return "Нет";
  const s = item.stats;
  const type = (id: string) => damageTypeById[id]?.name ?? id;
  const mechanics = s && [
    s.magical != null && (s.magical ? "магическое" : "немагическое"),
    s.attackBonus != null && "атака " + formatMod(s.attackBonus),
    s.damageBonus != null && "урон " + formatMod(s.damageBonus),
    s.dice && formatDice(parseDice(s.dice)), s.twoHanded && "двумя руками " + formatDice(parseDice(s.twoHanded)),
    s.damageType && type(s.damageType), s.ability && abilityShort(s.ability),
    ...s.extraDamage?.map(p => "+" + formatDice(parseDice(p.dice)) + " " + type(p.type)) ?? [],
    s.ac != null && "КД " + s.ac, s.acBonus != null && "КД " + formatMod(s.acBonus),
    ...Object.entries(s.abilityBonuses ?? {}).map(([id, value]) => id.toUpperCase() + " " + formatMod(value)),
  ].filter(Boolean).join(" · ");
  return [inventoryName(item) + " × " + item.qty, item.equipped && "надето", item.attuned && "настроено",
    item.offHand && "вторая рука", item.twoHanded && "двумя руками",
    mechanics, item.custom?.weight && item.custom.weight + " фнт", item.custom?.desc].filter(Boolean).join(" · ");
}

// Three-way merge by authoritative field. Edits made at home survive unless
// the player explicitly chooses a different table value for the very same field.
function differences(c: Character, base: Values, remote: Values): Change[] {
  const changes: Change[] = [];
  const focus = (v: Values["concentration"]) => v
    ? (catalogFor(c).spells[v.id]?.name ?? "Неизвестное заклинание") + " · " + v.slot
    : "Нет";
  const home = baseline(c);
  const target = project(c, remote);
  const sheet = derive(target);
  function field<T>(label: string, read: (v: Values) => T, format: (v: T) => string, apply: Change["apply"]) {
    const b = read(base), h = read(home), t = read(remote);
    if (JSON.stringify(b) === JSON.stringify(t) || JSON.stringify(h) === JSON.stringify(t)) return;
    changes.push({ label, base: format(b), home: format(h), table: format(t),
      conflict: JSON.stringify(b) !== JSON.stringify(h), apply });
  }

  field("Хиты", hpText, String, x => {
    x.exhaustion = target.exhaustion;
    x.hp.current = target.hp.current;
    x.hp.maxOverride = target.hp.maxOverride;
    x.deathSaves = target.deathSaves;
  });
  field("Временные хиты", v => v.hp.temp, String, x => { x.hp.temp = target.hp.temp; });
  field("Вдохновение", v => v.inspiration, yes, x => { x.inspiration = target.inspiration; });
  for (const i of remote.slotsUsed.keys()) {
    field("Ячейки " + (i + 1) + " круга · потрачено", v => v.slotsUsed[i], String,
      x => { x.slotsUsed[i] = target.slotsUsed[i]; });
  }
  field("Ячейки договора · потрачено", v => v.pactUsed, String, x => { x.pactUsed = target.pactUsed; });
  for (const resource of sheet.resources) {
    field(resource.name + " · потрачено", v => v.resources.find(r => r.id === resource.id)?.used,
      n => n === undefined ? "—" : String(n), x => { x.used[resource.id] = target.used[resource.id]; });
  }
  for (const k of flags) {
    field(conditionById[k].name, v => v.conditions.includes(k), yes, x => {
      x.conditions = x.conditions.filter(id => id !== k);
      if (target.conditions.includes(k)) x.conditions.push(k);
    });
  }
  field("Концентрация", v => v.concentration, focus, x => {
    x.concentration = target.concentration;
    if (target.concentrationSlot === undefined) delete x.concentrationSlot;
    else x.concentrationSlot = target.concentrationSlot;
  });
  field("Опыт", v => v.xp, String, x => { x.xp = remote.xp; });
  for (const key of Object.keys(currency) as (keyof typeof currency)[]) {
    field(currency[key] + " монеты", v => v.money[key], String, x => { x.money[key] = remote.money[key]; });
  }
  for (const uid of new Set([...base.inventory, ...remote.inventory].map(i => i.uid))) {
    // Merge items independently. A home-only acquisition never appeared in the
    // departure snapshot and is not removed just because it is absent here.
    const read = (v: Values) => v.inventory.find(i => i.uid === uid);
    const item = read(remote);
    field(item ? "Снаряжение" : "Предмет убран", read, itemText, x => {
      const index = x.inventory.findIndex(i => i.uid === uid);
      if (index < 0) {
        if (item) x.inventory.push(structuredClone(item));
        return;
      }
      const old = x.inventory[index];
      if (item) x.inventory[index] = restoreNotes(structuredClone(item), old, !read(base)?.stats && !item.stats);
      else {
        if (old.notes) x.notes = [x.notes, inventoryName(old) + " — " + old.notes].filter(Boolean).join("\n");
        x.inventory.splice(index, 1);
      }
    });
  }
  return changes;
}

export const resultSize = 256 * 1024;
export function previewResult(text: string, selectedId?: string) {
  let raw: unknown;
  if (text.length > resultSize && !fitsFileJson(text, resultSize)) throw new Error("Слишком большой файл итогов.");
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Не удалось прочитать файл итогов."); }
  const parsed = result.safeParse(raw);
  if (!parsed.success) throw new Error("Нужен файл итогов, сохранённый после завершения сессии.");
  const r = parsed.data;
  const { chars, transfers } = useStore.getState();
  const hero = chars[r.characterId];
  if (!hero || hero.transferId || (selectedId && hero.id !== selectedId)) {
    throw new Error("Откройте исходного героя в том же личном листе, из которого взяли его на игру.");
  }
  const record = transfers?.[hero.id];
  const previous = departure.safeParse(record);
  if (!previous.success || previous.data.transferId !== r.transferId) {
    throw new Error("Итог устарел или относится к другому экспорту. Герой не изменён.");
  }
  if (previous.data.applied) throw new Error("Этот итог уже применён. Повторно ничего не списано.");
  r.exhaustion ??= previous.data.base.exhaustion;
  const changes = differences(hero, previous.data.base, r);

  return {
    hero, changes, exportedAt: previous.data.exportedAt,
    apply: (selection: Selection = {}) => {
      const state = useStore.getState();
      if (state.chars[hero.id] !== hero || state.transfers?.[hero.id] !== record) {
        throw new Error("Герой изменился после сверки. Загрузите итог заново.");
      }
      const next = structuredClone(hero);
      changes.forEach((change, index) => {
        if (change.conflict && !selection[index]) throw new Error("Выберите, какие значения сохранить.");
        if (!change.conflict || selection[index] === "table") change.apply(next);
      });
      next.updatedAt = Date.now();
      heroProfile(withSharedItems(next));
      saveTransfer(next, { ...previous.data, applied: true }, true);
    },
  };
}
