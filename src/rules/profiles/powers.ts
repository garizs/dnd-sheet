import type { Character } from "../character";

export type PatronKind = "dao" | "djinni" | "efreeti" | "marid";
export interface ProfileState {
  /** The counters themselves are in Character.used and are never duplicated here. */
  creation?: { name: string; cost: number; expires: number };
  flourish?: number;
  unsettled?: { target: string; face: number };
  battleMagic?: boolean;
  bookLost?: boolean;
  copied?: string[];
  blade?: string;
  familiar?: { form: string; reacted?: boolean; choosing?: boolean };
  talismanHolder?: string;
  genie?: PatronKind;
  vessel?: "held" | "lost";
  wishRests?: number;
  curse?: { target: string; expires: number };
  weaponTarget?: string;
  ward?: { target: string; throughOwnTurn: boolean };
  defyDeath?: boolean;
  tentacle?: { point: string; expires: number; slow?: string };
  fey?: { target: string; fear: boolean; throughOwnTurn: boolean };
  /** Each activation has an outcome even if it costs no tracked resource. */
  events?: { at: number; title: string; detail: string; key: string }[];
}

export const profile = (c: Character): ProfileState => c.profiles?.powers ?? {};
export const ownPowers = (c: Character): ProfileState => ((c.profiles ??= {}).powers ??= {});
export function profileEvent(c: Character, key: string, title: string, detail: string) {
  const p = ownPowers(c);
  p.events = [{at: Date.now(), key, title, detail}, ...(p.events ?? []).slice(0, 49)];
}

function obj(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
const text = (v: unknown, length = 160): v is string =>
  typeof v === "string" && !!v.trim() && v.length <= length;
const count = (v: unknown, upper = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= upper;

export function normalizeProfileState(raw: unknown): ProfileState | undefined {
  if (!obj(raw)) return;
  const p: ProfileState = {};
  for (const key of ["bookLost", "battleMagic", "defyDeath"] as const) if (raw[key] === true) p[key] = true;
  if (raw.vessel === "held" || raw.vessel === "lost") p.vessel = raw.vessel;
  if (text(raw.weaponTarget,100)) p.weaponTarget = raw.weaponTarget;
  if (text(raw.blade,120)) p.blade = raw.blade;
  if (text(raw.talismanHolder,100)) p.talismanHolder = raw.talismanHolder;
  if (obj(raw.familiar) && text(raw.familiar.form,60))
    p.familiar = {form:raw.familiar.form, reacted:raw.familiar.reacted===true, choosing:raw.familiar.choosing===true};
  if (raw.genie === "dao" || raw.genie === "djinni" || raw.genie === "efreeti" || raw.genie === "marid") p.genie = raw.genie;
  if (count(raw.wishRests, 4) && raw.wishRests) p.wishRests = raw.wishRests;
  if (count(raw.flourish, 12) && raw.flourish) p.flourish = raw.flourish;
  const {ward, fey, creation, curse, tentacle, unsettled} = raw;
  if (obj(ward) && text(ward.target)) p.ward = {target: ward.target, throughOwnTurn: ward.throughOwnTurn === true};
  if (obj(fey) && text(fey.target)) p.fey = {target: fey.target, fear: fey.fear === true, throughOwnTurn: fey.throughOwnTurn === true};
  if (obj(creation) && text(creation.name) && count(creation.cost) && count(creation.expires))
    p.creation = {name: creation.name, cost: creation.cost, expires: creation.expires};
  if (obj(curse) && text(curse.target) && count(curse.expires)) p.curse = {target: curse.target, expires: curse.expires};
  if (obj(tentacle) && text(tentacle.point) && count(tentacle.expires))
    p.tentacle = {point: tentacle.point, expires: tentacle.expires, slow: text(tentacle.slow) ? tentacle.slow : undefined};
  if (obj(unsettled) && text(unsettled.target) && count(unsettled.face, 12) && unsettled.face)
    p.unsettled = {target: unsettled.target, face: unsettled.face};
  if (Array.isArray(raw.copied)) p.copied = raw.copied.filter((x): x is string => text(x) && /^[a-z0-9-]+$/.test(x)).slice(0, 256);
  if (Array.isArray(raw.events)) p.events = raw.events.slice(0,50).flatMap(e =>
    obj(e) && count(e.at) && text(e.key) && text(e.title) && text(e.detail, 1200) ?
      [{at:e.at,key:e.key,title:e.title,detail:e.detail}] : []);
  return Object.keys(p).length ? p : undefined;
}

export const getLevel = (c: Character, id: string) => c.classes.find(x => x.classId === id)?.level ?? 0;
export const trained = (c: Character, subclass: string, level: number) =>
  c.classes.some(x => x.subclassId === subclass && x.level >= level);

export function afterPowersRest(c: Character, kind: "short" | "long") {
  const p = c.profiles?.powers;
  if (!p) return;
  delete p.unsettled;
  delete p.flourish;
  delete p.battleMagic;
  delete p.ward;
  delete p.defyDeath;
  delete p.fey;
  delete p.curse;
  delete p.weaponTarget;
  delete p.tentacle;
  if (p.familiar) delete p.familiar.reacted;
  if (p.wishRests && kind === "long") {
    p.wishRests--;
    profileEvent(c, "genie-limited-wish", "Ограниченное желание",
      p.wishRests ? "Осталось продолжительных отдыхов · " + p.wishRests : "Снова доступно");
  }
}
