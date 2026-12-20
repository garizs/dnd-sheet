import { calc, type Sheet } from "@garizs/dnd-core/derive";
import { speedAfterExhaustion } from "@garizs/dnd-core/character";
import type { Character } from "../character";
import type { ArcanaState } from "./arcana";

export const arcana = (c: Character): ArcanaState => (c.profiles ??= {}).arcana ??= {};
export const knowsFeature = (sheet: Sheet, id: string) => sheet.features.some(f => f.feature.id === id);
export const bladeSong = "bladesinging-bladesong";
export const awakened = "scribes-awakened-spellbook";
export const stone = "transmutation-transmuters-stone";
export const blast = "clockwork-soul-bastion-of-law";
export const grave = "shadow-magic-strength-of-the-grave";

export const bladeBlocked = (sheet: Sheet) =>
  sheet.items.some(({ item, base }) => item.equipped && base?.armor && base.armor.cat !== "light");

export function applyCasterEffects(c: Character, sheet: Sheet): Sheet {
  if (knowsFeature(sheet, awakened) && !sheet.resources.some(r => r.id === awakened))
    sheet.resources.push({ id: awakened, name: "Пробуждённая книга заклинаний", used: c.used[awakened] ?? 0, max: 1, reset: "long" });
  const a = c.profiles?.arcana;
  const element = c.vitals?.features?.find(f => f.id.startsWith("draconic-resistance:"))?.id.split(":")[1];
  if (element && !sheet.resists.includes(element)) sheet.resists = sheet.resists.concat(element);
  if (!a?.stone || !a.stoneHeld || !knowsFeature(sheet, stone)) return sheet;
  const label = "Камень преобразования";
  if (a.stone === "con") {
    const { con } = sheet.saves;
    if (!con.prof) sheet.saves.con = { prof: true, calc: calc([...con.calc.parts, { label, value: sheet.prof.value }]) };
  } else if (a.stone === "speed") {
    if (sheet.speed.value && sheet.weight.total <= sheet.weight.capacity) {
      sheet.speed = calc([...sheet.speed.parts, { label, value: speedAfterExhaustion(10, c.exhaustion) }]);
      sheet.actVars.walk = sheet.speed.value;
    }
  } else if (a.stone === "darkvision") {
    const name = "Тёмное зрение";
    const range = Math.max(60, sheet.senses.find(s => s.name === name)?.range ?? 0);
    sheet.senses = [...sheet.senses.filter(s => s.name !== name), { name, range }];
  } else if (!sheet.resists.includes(a.stone)) sheet.resists = sheet.resists.concat(a.stone);
  return sheet;
}

export function onCasterRest(c: Character, _sheet: Sheet, kind: "short" | "long") {
  const a = c.profiles?.arcana;
  if (c.toggles.bladesong) delete c.toggles.bladesong;
  if (!a) return;
  delete a.deflection;
  delete a.wildSpell;
  delete a.gaze;
  delete a.aftermath;
  if (kind === "long") {
    delete a.gazeUsed;
    delete a.bastion;
    delete a.overloads;
  }
}

export function bastionDice(c: Character): number {
  const ward = c.profiles?.arcana?.bastion;
  return ward?.target === "self" ? ward.dice : 0;
}

export function spendBastion(c: Character, count: number) {
  const a = c.profiles?.arcana;
  if (!a?.bastion || !Number.isInteger(count) || count < 1 || count > a.bastion.dice) return false;
  a.bastion.dice -= count;
  if (!a.bastion.dice) delete a.bastion;
  return true;
}
