import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import type { SpellDraft } from "./pendingSpell";
import { spendResources } from "./resources";
import { healCharacter } from "./vitals";

export const MAP_BOLT = "stars-star-map-guiding-bolt";
export const TEMPEST = "tempest-channel-divinity-destructive-wrath";
export const channel = "channel-divinity";

export function divineOptions(c: Character, s: Sheet, d: SpellDraft) {
  const spell = catalogFor(c).spells[d.spellId];
  const has = (id: string) => s.features.some(f => f.feature.id === id);
  const healing = !!spell?.heal && !!spell.level && !d.ritual;
  const storm = d.spellId === "call-lightning";
  const card = d.spellId === "guiding-bolt" && d.classId === "druid" && has("stars-star-map");
  const wrath = has(TEMPEST) && spell?.dmg?.some(m => ["thunder", "lightning"].includes(d.element ?? m.type ?? ""));
  const selfHealing = healing && has("blessed-healer") && d.target === "other" ? 2 + d.slot : 0;
  return { healing, selfHealing, wrath, card, storm };
}

export function divineGate(c: Character, sheet: Sheet, d: SpellDraft): string | null {
  if (!d.divine && !d.storm) return null;
  const options = divineOptions(c, sheet, d);
  const left = (id: string) => sheet.resources.some(r => r.id === id && r.max > r.used);
  if (d.storm && !options.storm) return "Уточните погоду для «Призыва молнии».";
  if (d.divine === "card" && !(options.card && d.slot === 1 && left(MAP_BOLT))) return "Для этого применения нужна Звёздная карта с оставшимся зарядом.";
  if (d.divine === "wrath" && !(options.wrath && left(channel))) return "Нужен Божественный канал и урон звуком или электричеством.";
  return null;
}

export function applyDivineSpell(c: Character, sheet: Sheet, d: SpellDraft) {
  if (d.divine === "card") spendResources(c, sheet, { [MAP_BOLT]: 1 });
  if (d.divine === "wrath") spendResources(c, sheet, { [channel]: 1 });
  const { selfHealing } = divineOptions(c, sheet, d);
  if (selfHealing) healCharacter(c, sheet, selfHealing);
}

export function divineMaximum(_c: Character, d: SpellDraft) {
  return d.divine === "wrath";
}
