import { rage } from "@garizs/dnd-core/skills/heroes/barbarian";
import { isExhaustion } from "@garizs/dnd-core/data/states";
import { fileForArt } from "@garizs/dnd-ui/drawings";
import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import { heroEffects, unmarked } from "./heroEffects";
import { effectTime } from "./vitals";

export const clean = (s: string, max: number) => s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").trim().slice(0, max).trim();
export const facts = (...rows: (string | false | null | undefined)[]) => rows.filter(Boolean).join(" · ");
export const passingToggles = (c: Character) => Object.keys(c.toggles).filter(id => c.toggles[id] && !id.startsWith("gear:"));

export interface SwitchedOn { name: string; detail?: string; art?: string; mark?: true }
/** The drawing of the feature. After «#» may stand the name of a target, and a name never gets into a drawing. */
const drawingOf = (id: string) => "feature:" + id.split("#")[0];

/** What is switched on now and counted only by the sheet: another shape, features with a clock of their own, switches,
 * a die from a bard. The phone lists it next to the effects of the table. `mark`: the hero himself is another one
 * meanwhile. A feature with a clock may as well lie on somebody else, so it has none. */
export function switchedOn(c: Character, { toggles, owners, traits }: Pick<Sheet, "toggles" | "owners" | "traits">): SwitchedOn[] {
  const cat = catalogFor(c), rows: SwitchedOn[] = [];
  const add = (name: string, detail = "", art?: string, mark = !!art) => {
    const title = clean(name, 120), old = rows.find(row => row.name === title);
    if (old && mark) Object.assign(old, { art, mark });
    if (!title || old) return;
    const text = clean(detail, 400);
    rows.push({ name: title, ...(text && { detail: text }), ...(art && { art }), ...(mark && { mark }) });
  };
  const left = (seconds?: number) => !!seconds && "осталось " + effectTime(seconds);
  for (const f of c.vitals?.features ?? []) if (f.remaining) add(f.name, facts(f.detail, left(f.remaining)), drawingOf(f.id), false);
  const form = c.vitals?.form;
  if (form) add(form.name, facts("облик", `КД ${form.ac}`, `хиты ${form.current} из ${form.max}`, left(form.remaining)),
    form.id && fileForArt("beast:" + form.id) ? "beast:" + form.id : "resource:wild-shape");
  // These states keep their own clock. The names come from the catalogue.
  const { forge, stars, symbiosis, twilight, totem } = c.profiles?.divine ?? {};
  const giant = c.profiles?.warrior?.giant;
  const now = c.vitals?.elapsed ?? 0;
  const timed = (id: string, until: number, detail?: string) => {
    if (until > now) add(cat.features[id]?.name ?? id, facts(detail, left(until - now)), drawingOf(id));
  };
  if (forge) {
    const base = c.inventory.find(i => i.uid === forge)?.baseId;
    add(cat.features["forge-blessing-of-the-forge"]?.name ?? "Благословение", facts(base && cat.equipment[base]?.name));
  }
  if (stars) timed("stars-starry-form", stars.expires, { dragon: "Дракон", archer: "Лучник", chalice: "Чаша" }[stars.type]);
  if (symbiosis) timed("spores-symbiotic-entity", symbiosis);
  if (twilight) timed("twilight-channel-divinity-twilight-sanctuary", twilight);
  if (totem) timed("shepherd-spirit-totem", totem.expires, totem.type);
  if (giant) timed("rune-knight-giants-might", now + giant * 6);
  const revelation = c.turn?.revelation;
  if (revelation) add(cat.traits[revelation.form]?.name ?? revelation.form, left(revelation.rounds * 6) || "", drawingOf("trait:" + revelation.form));
  for (const id of passingToggles(c)) {
    const toggle = toggles.find(t => t.id === id), owner = owners.find(o => o.effects.some(e => e.k === "toggle" && e.id === id));
    if (toggle && owner && id !== rage.id) add(toggle.name, "", drawingOf((traits.some(t => t.id === owner.id) ? "trait:" : "") + owner.id));
  }
  const gift = c.resourceEffects?.ally;
  if (gift && gift.expires > now) add("Кость вдохновения к" + gift.die, facts(gift.source, left(gift.expires - now)), drawingOf("bardic-inspiration-d" + gift.die), false);
  return rows.slice(0, 48);
}

/** Names of everything on the hero that a rest may end, whoever has cast it. others: his own spells on others too. */
function namesOn(c: Character, sheet: Sheet, others: boolean): Set<string> {
  const acting = heroEffects({ ...c, conditions: unmarked(c) }).filter(e => !isExhaustion(e) && (others || e.on === c.id));
  return new Set([
    ...acting.map(e => e.name), ...switchedOn(c, sheet).map(row => row.name),
    ...(c.toggles[rage.id] ? [rage.name] : []), ...(c.hp.temp ? ["Временные хиты"] : []),
  ]);
}
/** What has ended between the two, each name once. The table counts the same for its summary, see gainsOf in
 * packages/server/src/rest.ts. */
export function endedNames(before: Character, after: Character, sheet: Sheet, others = true): string[] {
  const active = namesOn(after, sheet, others);
  return [...namesOn(before, sheet, others)].filter(name => !active.has(name));
}
