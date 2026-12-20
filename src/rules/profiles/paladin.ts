import { incapacitates } from "@garizs/dnd-core/character";
import { calc, type Sheet } from "@garizs/dnd-core/derive";
import type { Character } from "../character";

/** Named choices belong to this hero. The corresponding duration or concentration
 * lives in vitals, so advancing time, resting or breaking concentration wins. */
export interface PaladinState {
  weapon?: string;
  enemy?: string;
  targetSelected?: boolean;
  restrained?: string;
  frightened?: string;
  wrathCast?: number;
  wrathRoll?: string;
  guidedRoll?: string;
  smiteRoll?: string;
  inspiring?: { roll: string; total: number; first: number; second: number };
  exempt?: { afterRest: number; targets: string[] };
  events?: { at: number; text: string }[];
}

const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const text = (v: unknown) => typeof v === "string" && v.length <= 2048;
export function validPaladinState(x: unknown): x is PaladinState {
  return object(x) && Object.entries(x).every(([k,v]) => {
    if (["weapon", "enemy", "restrained", "frightened", "guidedRoll", "smiteRoll", "wrathRoll"].includes(k)) return text(v);
    if (k === "wrathCast") return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
    if (k === "targetSelected") return typeof v === "boolean";
    if (k === "exempt") return object(v) && Object.keys(v).every(k=>k==="afterRest" || k==="targets") &&
      Number.isSafeInteger(v.afterRest) && Array.isArray(v.targets) && v.targets.length<=100 &&
      v.targets.every(target=>typeof target==="string" && !!target.trim() && target.length<=80);
    if (k === "inspiring") return object(v) && Object.keys(v).every(k=>["roll","first","second","total"].includes(k)) &&
      text(v.roll) && typeof v.total === "number"
      && Number.isInteger(v.total) && v.total >= 3 && v.total <= 36
      && [v.first,v.second].every(d=>typeof d === "number" && Number.isInteger(d) && d>=1 && d<=8);
    if (k === "events") return Array.isArray(v) && v.length <= 30 &&
      v.every(e => object(e) && Object.keys(e).every(k=>k==="at" || k==="text") && Number.isFinite(e.at) && text(e.text));
    return false;
  });
}

export const paladin = (c: Character) => c.classes.find(cls => cls.classId === "paladin");
export const conscious = (c: Character) => c.hp.current > 0 && !c.conditions.includes("unconscious");
export const capable = (c: Character) => conscious(c) && !c.conditions.some(incapacitates);
export const active = (c: Character, id: string) => c.vitals?.features?.find(effect => effect.id === id);
export const SACRED = "channel-divinity-sacred-weapon";
export const VOW = "vengeance-vow-of-enmity";
export const SENTINEL = "watchers-aura-of-the-sentinel";
export const WRATH = "wrathful-smite";
export const ROOTS = "ancients-natures-wrath";
export const NIMBUS = "holy-nimbus";
export const INSPIRE = "glory-channel-divinity-inspiring-smite";
export const GUIDE = "conquest-channel-divinity#1";
export const UNDYING = "ancients-undying-sentinel";
export const CONQUEROR = "conquest-invincible-conqueror";
export const SOUL = "vengeance-soul-of-vengeance";
export const EMISSARY = "redemption-emissary-of-redemption";
export const DEFENSE = "glory-glorious-defense";
const gifts: Record<string,string> = {
  "ancients-elder-champion":"ancients","vengeance-avenging-angel":"vengeance","glory-living-legend":"glory",
  "watchers-mortal-bulwark":"watchers","treachery-icon":"treachery",[CONQUEROR]:"conquest",
  [NIMBUS]:"devotion","crown-exalted-champion":"crown",
};

export function paladinImmunity(c: Character,id:string):string | undefined {
  const cls = paladin(c);
  if (!cls || !conscious(c)) return;
  if (id==="frightened" && cls.level>=10) return "Аура отваги";
  if (id==="charmed" && cls.subclassId==="devotion" && cls.level>=7) return "Аура преданности";
}
export function conqueror(c: Character) {
  const cls=paladin(c);
  return cls?.level===20 && cls.subclassId==="conquest" && !!active(c,CONQUEROR);
}

export const profile = (c: Character) => ((c.profiles ??= {}).paladin ??= {});
export function note(c: Character, value: string) {
  const state = profile(c);
  state.events = [{at: Date.now(), text: value.slice(0,2048)}, ...(state.events ?? [])].slice(0,30);
}
export function finish(c: Character, key: string) {
  if (c.vitals?.features?.some(f=>f.id===key)) c.vitals.features = c.vitals.features.filter(f => f.id !== key);
}
export function markExempt(c: Character,target: string) {
  const name=target.trim();
  const cls=paladin(c);
  if (!name || name.length>80 || cls?.subclassId!=="redemption" || cls.level!==20) return false;
  const afterRest=c.vitals?.lastLongRest ?? -1;
  const prior=c.profiles?.paladin?.exempt;
  const targets=prior?.afterRest===afterRest ? prior.targets : [];
  if (targets.length>=100 || targets.some(t=>t.toLowerCase()===name.toLowerCase())) return false;
  profile(c).exempt={afterRest,targets:[...targets,name]};
  return true;
}
export function expirePaladin(c: Character) {
  const state = c.profiles?.paladin;
  if (!state) return;
  const cls = paladin(c);
  const oath = cls && cls.level >= 3 ? cls.subclassId : null;
  if (state.weapon && (oath !== "devotion" || !active(c,SACRED) || !conscious(c)
      || !c.inventory.some(item => item.uid === state.weapon && item.qty > 0))) {
    delete state.weapon;
    finish(c,SACRED);
  }
  if (oath !== "ancients" || !active(c,ROOTS)) {
    delete state.restrained;
    finish(c,ROOTS);
  }
  if (oath !== "vengeance" || !active(c,VOW)) {
    delete state.enemy;
    delete state.targetSelected;
    finish(c,VOW);
  }
  for (const [id,owner] of Object.entries(gifts)) {
    if (oath!==owner || cls?.level!==20) finish(c,id);
  }
  if (oath !== "crown" || !capable(c)) finish(c,"crown-exalted-champion");
  if (oath!=="redemption" || cls?.level!==20 || state.exempt?.afterRest!==(c.vitals?.lastLongRest ?? -1))
    delete state.exempt;
  if (oath!=="glory") {
    delete state.inspiring;
    delete state.smiteRoll;
  }
  const cast = c.vitals?.effects?.find(e => e.id === WRATH)?.cast ?? 0;
  if (c.concentration !== WRATH || state.wrathCast !== cast) {
    delete state.wrathCast;
    delete state.wrathRoll;
    delete state.frightened;
  }
}

export function applyPaladin(sheet: Sheet, c: Character): Sheet {
  const cls = paladin(c);
  if (!cls) return sheet;
  // The core already grants both bonuses using the book entries. Suppress each
  // separately: being incapacitated is stricter than being unconscious.
  if (cls.level >= 6 && !conscious(c)) {
    for (const save of Object.values(sheet.saves)) {
      save.calc = calc(save.calc.parts.filter(p => p.label !== "Аура защиты (сам паладин)"));
    }
  }
  if (cls.subclassId === "watchers" && cls.level >= 7) {
    sheet.initiative = calc(sheet.initiative.parts.flatMap(p => p.label !== "Аура стража" ? [p]
      : capable(c) ? [{ ...p, label: "Аура стража · мастерство" }] : []));
  }
  if (cls.subclassId === "devotion" && cls.level >= 3 && conscious(c) && active(c,SACRED)) {
    const weapon = c.profiles?.paladin?.weapon;
    const attack = sheet.attacks.find(a => a.uid === weapon && a.uid !== "unarmed");
    if (attack) {
      attack.toHit = calc([...attack.toHit.parts, { label: "Священное оружие", value: Math.max(1, sheet.mods.cha) }]);
      attack.magical = true;
    }
  }
  if (conqueror(c)) {
    sheet.attacksPerAction++;
    for (const attack of sheet.attacks) {
      if (attack.melee && attack.uid!=="unarmed") attack.critFrom=Math.min(19,attack.critFrom);
    }
  }
  return sheet;
}
