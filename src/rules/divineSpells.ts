import { divineState } from "./profiles/divineState";
import { computeSpell } from "./spellcalc";
import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import type { SpellDraft } from "./pendingSpell";
import { spendResources } from "./resources";
import { healCharacter } from "./vitals";

export const MAP_BOLT = "stars-star-map-guiding-bolt";
export const TEMPEST = "tempest-channel-divinity-destructive-wrath";
export const channel = "channel-divinity";

export function hasStarMap(sheet: Sheet, classId: string, spellId: string) {
  return spellId === "guiding-bolt" && classId === "druid" && sheet.features.some(f => f.feature.id === "stars-star-map");
}

export function divineOptions(c: Character, s: Sheet, d: SpellDraft) {
  const spell = catalogFor(c).spells[d.spellId];
  const has = (id: string) => s.features.some(f => f.feature.id === id);
  const healing = !!spell?.heal && !!spell.level && !d.ritual;
  const storm = d.spellId === "call-lightning";
  const card = hasStarMap(s, d.classId, d.spellId);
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

export function supremeHealing(c: Character, sheet: Sheet, d: SpellDraft) {
  const spell = catalogFor(c).spells[d.spellId];
  if (!spell?.heal || !sheet.features.some(f => f.feature.id === "supreme-healing")) return;
  const healing = computeSpell(spell, c, sheet, { classId:d.classId, slot:d.slot }).effects.find(e => e.kind === "heal");
  if (!healing || healing.expr.dice.length) return;
  const [dice, ...bonuses] = healing.parts;
  const text = [dice + " максимум", ...bonuses.filter(s => !s.startsWith("="))
    .map(s => s.replace(/\(Последователь жизни.*\)/, "(Поборник жизни)"))].join(" ");
  return { text, total:healing.expr.flat };
}

export function applyDivineSpell(c: Character, sheet: Sheet, d: SpellDraft) {
  if (d.divine === "card") spendResources(c, sheet, { [MAP_BOLT]: 1 });
  if (d.divine === "wrath") spendResources(c, sheet, { [channel]: 1 });
  if (sheet.features.some(f => f.feature.id === "order-voice-of-authority") && d.slot && d.target === "other" && !d.ritual && !d.ready) {
    const names = [...new Set(d.targets?.map(n => n?.trim()).filter(n => n && n !== c.name))];
    divineState(c).orders = names;
  }
  const { selfHealing, healing } = divineOptions(c, sheet, d);
  const state = c.profiles?.divine;
  if (state?.spirit) delete state.spirit.enhanced;
  if (state && healing && d.slot && !d.ready) {
    if (state.stars?.type === "chalice") state.healing = "chalice";
    else if (state.totem?.type === "Единорог") state.healing = "unicorn";
  }
  if (selfHealing) healCharacter(c, sheet, selfHealing);
  const supreme = supremeHealing(c,sheet,d);
  if (supreme && d.target === "other") {
    divineState(c).last = { name:"Высшее исцеление", lines:[supreme.text + " = " + supreme.total + " · союзнику"] };
  }
}

export function divineMaximum(_c: Character, d: SpellDraft) {
  return d.divine === "wrath";
}
