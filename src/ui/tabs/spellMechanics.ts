import type { EffectPart, Fact, Price } from "../library/model";
import { formatDice, maximum, minimum } from "../../rules/dice";
import { adept } from "../../rules/spellAction";
import type { Character } from "../../rules/character";
import { abilityShort, type Sheet } from "../../rules/derive";
import { areaShape, castOutcome, durationLabel, labelEffect, rangeLabel } from "../../rules/spellPlan";
import type { SpellEffect, SpellResult } from "../../rules/spellcalc";

/** A calculated instance is a single ray or dart. Its count belongs to presentation,
 * never to the dice expression used for a hit or the shared missile roll. */
const phases: Record<string, string[]> = {
  "ice-knife": ["При попадании", "Взрыв при попадании или промахе"],
  "hunger-of-hadar": ["В начале хода", "В конце хода при провале спасброска"],
  "storm-sphere": ["При создании и в конце хода", "Атака молнией за бонусное действие"],
  "wrath-of-nature": ["Деревья", "Камни"],
  "spirit-shroud": ["Один тип на выбор", "Или", "Или"],
};

function effectPart(r: SpellResult, e: SpellEffect, index: number, card: boolean): EffectPart {
  const fixed = minimum(e.expr) === maximum(e.expr);
  const event = phases[r.spell.id]?.[index];
  const conditional = !!event || e.kind === "rider" ||
    (e.kind === "damage" && castOutcome(r) === "effect") || r.spell.id === "enhance-ability";
  const note = event ?? e.note ?? (r.spell.id === "magic-missile" ? "Автопопадание" :
    r.attack ? "При попадании" : fixed ? undefined :
      minimum(e.expr) + "–" + maximum(e.expr) + (r.save ? " до спасброска" : ""));
  return {
    formula: formatDice(e.expr), type:e.type, additive:e.kind === "rider", note:card ? note : event ?? e.note,
    kind: e.kind === "pool" || e.kind === "hpmax" ? "other" : e.kind === "rider" ? "damage" : e.kind,
    times: e.count > 1 ? e.count : undefined, conditional, label:card || !e.type ? labelEffect(e) : undefined,
  };
}

export function spellMechanics(r: SpellResult, mode:"row"|"card"|"book" = "row", meta?: string) {
  const s = r.spell;
  const parts = r.effects.map((e,i) => effectPart(r,e,i,mode === "card"));
  // Only guaranteed simultaneous damage may share the additive preview.
  const effects = castOutcome(r) === "roll" ? parts : parts.slice(0,1);
  const separate = parts.slice(effects.length);
  const detail: Fact[] = [];
  const more: Fact[] = [];
  const shape = areaShape(s,r.slot);
  if (s.id === "fly") {
    detail.push({kind:"speed",text: mode === "card" ? "Скорость полёта 60 фт" : "Скорость 60 фт"});
    if (mode === "card") detail.push({kind:"target",text:meta === "twinned" ? "Два существа" : r.slot === 3 ? "Одно существо" : "Целей до " + (r.slot - 2)});
  } else if (s.id === "mage-armor" || s.id === "shield") {
    detail.push({kind:"armor",text:s.id === "shield" ? "+5 КД" : "КД 13 + ЛОВ"});
    if (mode === "card") detail.push({kind:"target",text:s.id === "shield" ? "До начала вашего хода" : "Цель без доспеха"});
  } else if (s.id === "web" && mode === "card") {
    detail.push({kind:"note",text:"Опутывание"},{kind:"area",text:"Труднопроходимая местность"});
  }
  if (mode !== "card") {
    const facts = mode === "book" && (effects.length || detail.length) ? more : detail;
    facts.push({kind:"range",text:rangeLabel(s)});
    if (r.attack) facts.push({kind:"attack",bonus:r.attack.value});
    if (r.save && (mode === "book" || r.effects[0]?.kind === "damage"))
      facts.push({kind:"save",ability:abilityShort(r.save.ability),dc:r.save.dc.value});
    if (mode === "book") {
      if (shape) facts.push({kind:"area",text:shape.dimensions[0]});
      if (s.conc) facts.push({kind:"concentration",text:durationLabel(s)});
      if (s.ritual) facts.push({kind:"time",text:"Ритуал"});
    }
    for (const part of separate) {
      more.push({kind:"effects",parts:[part]});
    }
  }
  return {effects, detail, meta:more, separate};
}

export function spellTimePrice(economy: string, text = ""): Price {
  return economy === "action" || economy === "bonus" || economy === "reaction"
    ? { kind:economy, text } : { kind:"time", text };
}

/** Class and feat points intentionally use the same artwork. A split
 * payment names each reserve so that the user can verify both deductions. */
export function pointPrices(c:Character, sheet:Sheet, costs:Record<string,number>, summary = false): Price[] {
  const spent = Object.entries(costs).filter(([,n]) => n > 0);
  return spent.map(([id,n]) => {
    const unit: Price = {kind:"resource",id,n,c,sheet};
    if (!summary || spent.length === 1 && id !== adept) return unit;
    return {kind:"all",prices:[id === adept ? "Адепт" : "Класс",unit]};
  });
}
