import type { Character } from "../character";
import type { Sheet } from "../derive";

export const clericLevel = (c: Character) => c.classes.find(k => k.classId === "cleric")?.level ?? 0;
export const turn = "channel-divinity-turn-undead";
export const life = "channel-divinity-preserve-life";
export const recovery = "cleric-harness-divine-power";
export const knowledge = "knowledge-channel-divinity-knowledge-of-the-ages";
export const flare = "light-warding-flare";
export const duplicate = "trickery-channel-divinity-invoke-duplicity";
export const path = "grave-channel-divinity-path-to-the-grave";
export const twilight = "twilight-channel-divinity-twilight-sanctuary";
export const peace = "peace-channel-divinity-balm-of-peace";
export const voice = "order-voice-of-authority";
export const war = "war-war-priest";
export function warPriestAttacks(sheet: Sheet) {
  const weapons = sheet.attacks.filter(a => a.uid !== "unarmed");
  return weapons.length ? weapons : sheet.attacks;
}
export const guided = "war-channel-divinity-guided-strike";
export const breaker = "arcana-spell-breaker";
export const channelCards = [life, turn, recovery, knowledge, duplicate, path, twilight, peace];
export const threshold = (n: number) => n >= 17 ? 4 : n >= 14 ? 3 : n >= 11 ? 2 : n >= 8 ? 1 : n >= 5 ? 0.5 : -1;

const number = (s: string) => /^\d+$/.test(s.trim()) && Number.isSafeInteger(+s) ? +s : NaN;
export type Patient = { name: string; kind: string; hp: string; max: string; grant: string };
export const emptyPatient = (): Patient => ({ name: "", kind: "ally", hp: "", max: "", grant: "" });
export function allocation(c: Character, sheet: Sheet, draft: Patient[]) {
  const max = 5 * clericLevel(c);
  const selected = draft.map(p => {
    const own = p.kind === "self";
    const name = own ? c.name : p.name.trim();
    return { name, kind: p.kind, current: own ? c.vitals?.form?.current ?? c.hp.current : number(p.hp),
      max: own ? c.vitals?.form?.max ?? sheet.hpMax.value : number(p.max), grant: p.grant ? number(p.grant) : 0 };
  });
  const total = selected.reduce((n, p) => n + (p.grant || 0), 0);
  const rows = selected.map(p => {
    const cap = Math.max(0, Math.min(max - total + (p.grant || 0), Math.floor(p.max / 2) - p.current)) || 0;
    const valid = Number.isSafeInteger(p.current) && p.current >= 0 && p.max > 0 && p.current <= p.max;
    const duplicate = selected.filter(x => x.name.toLowerCase() === p.name.toLowerCase()).length > 1;
    const error = p.kind !== "ally" && p.kind !== "self" ? "Нежить и конструкты исключены"
      : !p.name ? "Укажите цель" : duplicate ? "Цель уже выбрана" : !valid ? "Проверьте хиты"
      : !Number.isFinite(p.grant) || p.grant > cap ? "Исправьте прибавку · максимум +" + cap : null;
    return { ...p, cap, error, valid };
  });
  return { total, max, rows, blocked: rows.find(r => r.error)?.error ?? (!total ? "Назначьте хотя бы 1 хит" : total > max ? "Недостаточно хитов" : null) };
}

export function recoverSlot(c: Character, sheet: Sheet, level: number, source:"spell"|"pact" = "spell") {
  if (!Number.isInteger(level) || level < 1 || level > Math.ceil(sheet.prof.value / 2)) return false;
  if (source === "pact") return sheet.pact?.level === level && c.pactUsed > 0;
  const i = level - 1;
  return sheet.slots[i] > (c.resourceEffects?.createdSlots?.[i] ?? 0) && (c.slotsUsed[i] ?? 0) > 0;
}
