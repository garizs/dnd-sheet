import type { Character } from "../character";
import type { Sheet } from "../derive";
import { flat, type DiceExpr } from "../dice";
import { economyReason, markOnce, spendEconomy, turnMut, turnOf } from "../turn";
import { spendResources } from "../resources";
import { advanceTime, healCharacter, replaceTemp } from "../vitals";
import { catalogFor } from "../../data/personal";
import { profile, ownPowers, profileEvent, trained, getLevel, type PatronKind } from "./powers";
import { adjustPact, CHAIN } from "./warlockPact";

export const TOME = "pact-of-the-tome";
export const REPEL = "eldritch-invocation-repelling-blast";
/** Spells cast in a single action. Minions of Chaos instead uses a minute of casting. */
export const pactSpells:Readonly<Record<string,string>> = {
  "eldritch-invocation-mire-the-mind": "slow",
  "eldritch-invocation-thief-of-five-fates": "bane",
  "eldritch-invocation-sign-of-ill-omen": "bestow-curse",
  "eldritch-invocation-bewitching-whispers": "compulsion",
  "eldritch-invocation-dreadful-word": "confusion",
  "eldritch-invocation-sculptor-of-flesh": "polymorph",
};
export const SECRETS = "eldritch-invocation-book-of-ancient-secrets";
export const CURSE = "hexblade-hexblades-curse";
export const WRATH = "genie-genies-vessel";
export const LIMITED = "genie-limited-wish";
export const TENTACLE = "fathomless-tentacle-of-the-deeps";
export const ENTROPIC = "great-old-one-entropic-ward";
export const DEFY = "undying-defy-death";
export const MASTERY = "act:eldritch-master";
export const PRESENCE = "archfey-fey-presence";
export const PATRONS: Record<PatronKind, {name:string; type:string; damage:string}> = {
  dao: { name:"Дао", type:"bludgeoning", damage:"дробящий" },
  djinni: { name:"Джинн", type:"thunder", damage:"звуком" },
  efreeti: { name:"Ифрит", type:"fire", damage:"огнём" },
  marid: { name:"Марид", type:"cold", damage:"холодом" },
};

const same = (left: string, right: string) => !!left.trim() && left.trim().toLowerCase() === right.trim().toLowerCase();
const now = (c: Character) => c.vitals?.elapsed ?? 0;
const pb = (c: Character) => 2 + Math.floor((c.classes.reduce((n, x) => n + x.level, 0) - 1) / 4);

export function isBookBlocked(c: Character, spellId: string, classId: string, ritual: boolean) {
  if (classId !== "warlock" || !profile(c).bookLost) return false;
  const tome = c.choices[TOME]?.includes(spellId) && !c.spells.some(s => s.id === spellId && s.classId === "warlock");
  return !!tome || (ritual && !!c.choices["pact-boon"]?.includes(TOME));
}

export function applyPatronRules(c: Character, sheet: Sheet): Sheet {
  adjustPact(c,sheet);
  const p = profile(c);
  if (p.copied?.length && sheet.features.some(f => f.feature.id === SECRETS)) {
    const catalog = catalogFor(c);
    for (const spellId of p.copied) {
      const s = catalog.spells[spellId];
      if (!s?.ritual || s.level > Math.ceil(getLevel(c,"warlock") / 2) ||
        sheet.racialSpells.some(r => r.spellId === spellId && r.classId === "warlock")) continue;
      sheet.racialSpells.push({spellId, classId:"warlock", ritualOnly:true, note:"Книга древних секретов · только ритуал"});
    }
  }
  if (trained(c, "genie", 6) && p.genie) {
    const type = PATRONS[p.genie].type;
    if (!sheet.resists.includes(type)) sheet.resists.push(type);
  }
  return sheet;
}

/** The component confirmation belongs to the actual cast, never to a second button. */
export function onPactSpell(c:Character,id:string,classId:string) {
  if (id!=="find-familiar" || classId!=="warlock" || !c.choices["pact-boon"]?.includes(CHAIN) ||
    getLevel(c,"warlock")<3) return;
  ownPowers(c).familiar={form:"Выберите форму",choosing:true};
  profileEvent(c,CHAIN,"Поиск фамильяра","Расход подтверждённых материалов на 10 зм");
}

export function onPatronTurn(c: Character) {
  const p = c.profiles?.powers;
  if (!p) return;
  if (p.ward) p.ward.throughOwnTurn = true;
  if (p.fey) p.fey.throughOwnTurn = true;
  if (p.curse && p.curse.expires <= now(c)) delete p.curse;
  if (p.tentacle && p.tentacle.expires <= now(c)) delete p.tentacle;
  if (p.tentacle) delete p.tentacle.slow;
  delete p.defyDeath;
}

export function onPatronTurnEnd(c: Character) {
  const p = c.profiles?.powers;
  if (p?.ward?.throughOwnTurn) delete p.ward;
  if (p?.fey?.throughOwnTurn) delete p.fey;
}

export function onPatronDeathSuccess(c: Character) {
  if (trained(c, "undying", 6) && !c.used[DEFY]) ownPowers(c).defyDeath = true;
}

export function cursed(c: Character, target: string) {
  const curse = profile(c).curse;
  return !!curse && trained(c,"hexblade",1) && curse.expires > now(c) && same(curse.target, target);
}

export function wrathAvailable(c: Character) {
  const p = profile(c);
  return !!p.genie && trained(c,"genie",1) && p.vessel === "held" && !turnOf(c).outsideTurn && !turnOf(c).once?.[WRATH];
}

const canRepel = (c:Character,spellId?:string) => spellId==="eldritch-blast" && getLevel(c,"warlock")>=2 &&
  c.choices["eldritch-invocations"]?.includes(REPEL);

type PatronRider = {
  id:string; label:string; art:string; sub?:string;
  effects?:{kind:"damage";type:string;formula:string}[];
};

export function patronAttack(c: Character, target: string, spellId?:string) {
  const p = profile(c);
  const advantage = p.ward && trained(c,"great-old-one",6) && same(p.ward.target, target) ? "Энтропическая опека" : undefined;
  const critFrom = cursed(c, target) ? 19 : undefined;
  const riders:PatronRider[] = wrathAvailable(c) && p.genie ? [{
    id: WRATH, label: "Гнев гения", art: "feature:" + WRATH + "#2",
    effects: [{kind:"damage",formula:String(pb(c)),type:PATRONS[p.genie].type}],
  }] : [];
  if (canRepel(c,spellId)) riders.push({id:REPEL,label:"Отталкивающий заряд",art:"feature:"+REPEL,
    sub:"До 10 фт по прямой от вас"});
  return { critFrom, advantage, riders };
}

/** An attack, even a miss, consumes the first-attack advantage against the attacker. */
export function patronAttackRolled(c: Character, target: string) {
  if (patronAttack(c,target).advantage) {
    delete ownPowers(c).ward;
    profileEvent(c, ENTROPIC, "Энтропическая опека", "Атака с преимуществом · " + target);
  }
}

export function patronHit(c: Character, target: string, picked: string[], spellId?:string) {
  const out: {label:string;expr:DiceExpr;type?:string}[] = [];
  const boon = pb(c);
  if (cursed(c,target)) out.push({label:"Проклятие Ведьмовского клинка",expr:flat(boon)});
  const kind = profile(c).genie;
  if (picked.includes(WRATH) && wrathAvailable(c) && kind) {
    const element = PATRONS[kind];
    markOnce(turnMut(c), WRATH);
    out.push({label:"Гнев гения · " + element.damage, expr:flat(boon), type:element.type});
    profileEvent(c, WRATH + "#2", "Гнев гения", [target, "+" + boon, element.damage].filter(Boolean).join(" · "));
  }
  if (picked.includes(REPEL) && canRepel(c,spellId))
    profileEvent(c,REPEL,"Отталкивающий заряд",[target,"оттолкнуть до 10 фт по прямой от вас"].filter(Boolean).join(" · "));
  return out;
}

export function recordRitual(c: Character, sheet: Sheet, spellId: string) {
  const s = catalogFor(c).spells[spellId];
  const p = profile(c);
  if (!s?.ritual || !s.level || p.bookLost || !sheet.features.some(f => f.feature.id === SECRETS) ||
      p.copied?.includes(spellId) || c.choices[SECRETS]?.includes(spellId) || c.choices[SECRETS + "#0"]?.includes(spellId) ||
      s.level > Math.ceil(getLevel(c, "warlock") / 2) || c.money.gp < s.level * 50) return false;
  c.money.gp -= s.level * 50;
  (ownPowers(c).copied ??= []).push(spellId);
  advanceTime(c, 7200 * s.level);
  profileEvent(c, SECRETS, "Книга древних секретов", [s.name, s.level * 2 + " ч", "−" + s.level * 50 + " зм"].join(" · "));
  return true;
}

export function patronItem(c: Character, sheet: Sheet, key: typeof TOME | typeof WRATH, action: "replace"|"lose"|"wear"|"store") {
  if (!sheet.features.some(f => f.feature.id === key)) return false;
  const p = ownPowers(c);
  const missing = key === TOME ? p.bookLost : p.vessel === "lost";
  if ((action === "replace") !== !!missing) return false;
  if (action === "replace") advanceTime(c, 3600);
  if (key === TOME) p.bookLost = action === "lose";
  else p.vessel = action === "lose" ? "lost" : action === "wear" ? "held" : undefined;
  const detail = action === "replace" ? "Церемония замены · прошёл 1 ч" :
    action === "lose" ? "Потеря" : action === "wear" ? "В руках" : "В рюкзаке";
  profileEvent(c, key, key === TOME ? "Книга теней" : "Сосуд гения", detail);
  return true;
}

export type PatronAction =
  | {key:typeof CURSE; target:string; distance:number}
  | {key:typeof ENTROPIC; target:string; missed:boolean}
  | {key:typeof PRESENCE; target:string; fear:boolean; failed:boolean}
  | {key:typeof LIMITED; spellId:string; face:number}
  | {key:typeof TENTACLE; point:string; distance:number; move:boolean}
  | {key:typeof DEFY; face:number}
  | {key:typeof MASTERY};

const validTarget = (s:string) => !!s.trim() && s.length <= 100;
const within = (n:number, max:number) => Number.isInteger(n) && n >= 0 && n <= max;
export function patronAction(c: Character, sheet: Sheet, choice: PatronAction): string | undefined {
  const id = choice.key;
  const p = profile(c);
  const resource = sheet.resources.find(r => r.id === id);
  if (id === DEFY) {
    if (!p.defyDeath || !trained(c,"undying",6) || choice.face < 1 || !within(choice.face,8) ||
        !spendResources(c, sheet, { [DEFY]:1 })) return;
    delete p.defyDeath;
    const hp = healCharacter(c, sheet, Math.max(1, choice.face + sheet.mods.con));
    const detail = "к8 = " + choice.face + " · +" + hp + " хитов";
    profileEvent(c, DEFY, "Отринув смерть", detail);
    return detail;
  }
  const economy = id === ENTROPIC ? "reaction" : [TENTACLE,CURSE].includes(id) ? "bonus" : "action";
  if (economyReason(c, economy)) return;
  let label = resource?.name ?? "";
  let detail = "";
  if (id === LIMITED) {
    const spell = catalogFor(c).spells[choice.spellId];
    if (p.wishRests || p.vessel !== "held" || !trained(c,"genie",14) || !spell || spell.level > 6 || !/^1 действие$/i.test(spell.cast) ||
        !within(choice.face,4) || !choice.face) return;
    ownPowers(c).wishRests = choice.face;
    label = "Ограниченное желание";
    detail = spell.name + " · к4 = " + choice.face + " · продолжительных отдыхов до возврата " + choice.face;
  } else if (id === CURSE) {
    if (!validTarget(choice.target) || !within(choice.distance,30) || !spendResources(c,sheet,{[id]:1})) return;
    ownPowers(c).curse = {target:choice.target.trim(), expires:now(c)+60};
    detail = choice.target.trim() + " · 1 мин · крит 19–20 · +" + pb(c) + " к урону";
  } else if (id === ENTROPIC) {
    if (!validTarget(choice.target) || !spendResources(c,sheet,{[id]:1})) return;
    if (choice.missed) ownPowers(c).ward = {target:choice.target.trim(), throughOwnTurn:false};
    detail = choice.target.trim() + " · помеха атаке · " + (choice.missed ? "промах, преимущество следующей атаки" : "попадание");
  } else if (id === PRESENCE) {
    if (!validTarget(choice.target) || !spendResources(c,sheet,{[id]:1})) return;
    if (choice.failed) ownPowers(c).fey = {target:choice.target.trim(), fear:choice.fear, throughOwnTurn:false};
    detail = choice.target.trim() + " · МДР · " + (choice.failed ? (choice.fear ? "испуг" : "очарование") : "успех, без эффекта");
  } else if (id === TENTACLE) {
    if (!validTarget(choice.point) || !within(choice.distance, choice.move ? 30 : 60)) return;
    if (choice.move) {
      if (!p.tentacle || p.tentacle.expires <= now(c)) return;
      p.tentacle.point = choice.point.trim();
    } else {
      if (!spendResources(c,sheet,{[id]:1})) return;
      ownPowers(c).tentacle = {point:choice.point.trim(),expires:now(c)+60};
    }
    detail = choice.point.trim() + " · " + (choice.move ? "перемещение" : "призыв на 1 мин");
  } else if (id === MASTERY) {
    if (!sheet.pact || !c.pactUsed || !trainedClass(c,20) || !spendResources(c,sheet,{[id]:1})) return;
    c.pactUsed = 0;
    advanceTime(c, 60);
    detail = "Прошла 1 мин · Договор " + sheet.pact.count + "/" + sheet.pact.count;
  }
  spendEconomy(turnMut(c), economy, label);
  profileEvent(c, id === MASTERY ? "eldritch-master" : id, label, detail);
  return detail;
}

function trainedClass(c: Character, n: number) {
  return getLevel(c, "warlock") >= n;
}

export function blessing(c: Character, sheet: Sheet, mine: boolean) {
  if (!mine || !trained(c, "fiend",1)) return false;
  const next = Math.max(1, getLevel(c,"warlock") + sheet.mods.cha);
  const old = c.hp.temp;
  replaceTemp(c,next);
  profileEvent(c, "dark-ones-blessing", "Благословение Темнейшего", old + " → " + next + " временных хитов");
  return true;
}
