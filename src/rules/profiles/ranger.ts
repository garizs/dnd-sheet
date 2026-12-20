import { z } from "zod";
import type { Character } from "../character";
import type { Sheet } from "../derive";
import { activeEffects, getSpellEffect, markFeatureConcentration } from "../vitals";
import { economyReason, spendEconomy, turnMut } from "../turn";

const label = z.string().trim().min(1).max(90);
const state = z.object({
  target: label.optional(), wounded: z.boolean().optional(), favored: z.boolean().optional(),
  prey: label.optional(), planar: label.optional(),
  transfer: z.enum(["wait","ready"]).optional(), lastMark: label.optional(),
  first: z.boolean().optional(), veil: z.boolean().optional(), veilManual: z.boolean().optional(),
  fey: z.array(label).max(80).optional(), moved: label.optional(),
  struck:z.array(label).max(4).optional(),
  series:z.object({kind:z.enum(["multiattack-volley","multiattack-whirlwind-attack"]),
    weapon:z.string().min(1).max(180),targets:z.array(label).min(1).max(100)}).strict().optional(),
  beast: z.object({
    name: label, attackName: label, ac: z.number().int().min(1).max(30), max: z.number().int().min(1).max(150),
    bonus: z.number().int().min(-10).max(25), damage: z.string().max(48),
  }).strict().optional(),
  events: z.array(z.string().max(280)).max(40).optional(),
}).strict();
export type RangerState = z.infer<typeof state>;
export const isRangerState = (value: unknown): value is RangerState => state.safeParse(value).success;
export const rangerState = (c: Character): RangerState => (c.profiles ??= {}).ranger ??= {};
export const rangerLevel = (c: Character) => c.classes.find(k=>k.classId==="ranger")?.level ?? 0;
export const rangerSub = (c: Character) => c.classes.find(k=>k.classId==="ranger")?.subclassId;
export const rangerHas = (s: Sheet, key: string) => s.features.some(f=>f.feature.id===key);
export const foeDie = (c: Character) => rangerLevel(c)>=14 ? 8 : rangerLevel(c)>=6 ? 6 : 4;
export const markId = "hunters-mark";
export const preferred = "favored-foe";
export const veil="natures-veil";
export const tireless="deft-explorer-tireless";
export const colossus="hunters-prey-colossus-slayer";
export const swarm="swarmkeeper-gathered-swarm";
export const planar="horizon-walker-planar-warrior";
export const prey="monster-slayer-slayers-prey";
export const dreadful="fey-wanderer-dreadful-strikes";
export const flurry="gloom-stalker-stalkers-flurry";
export const missed="attack:ranger-flurry";
export const distant="horizon-walker-distant-strike";
export const volley="multiattack-volley";
export const whirlwind="multiattack-whirlwind-attack";
export const quickOrder="beast-master-exceptional-training";
export function offerFlurry(c:Character) {
  const once=c.turn?.once;
  return rangerSub(c)==="gloom-stalker"&&rangerLevel(c)>=11&&!c.turn?.outsideTurn&&!!once?.[missed]&&!once[flurry];
}
export function missRangerAttack(c:Character) {
  const attempt=c.pendingAttack;
  if(attempt?.payment.from!=="action"||attempt.uid==="sun-soul-radiant-sun-bolt"||c.turn?.outsideTurn||
    rangerSub(c)!=="gloom-stalker"||rangerLevel(c)<11||c.turn?.once?.[flurry]) return;
  (turnMut(c).once??={})[missed]=1;
}
export function acceptFlurry(c:Character){
  if(!offerFlurry(c)) return false;
  (turnMut(c).once??={})[flurry]=1;
  rangerEvent(c,"Охотничья ярость · ещё одна атака в том же действии");
  return true;
}
export function recordRangerAttack(c:Character,n:number) {
  if(rangerSub(c)!=="horizon-walker"||rangerLevel(c)<11||c.turn?.outsideTurn) return;
  const r=rangerState(c);
  if(n===1)r.struck=[];
  const name=currentTarget(c);
  if(name&&!r.struck?.some(v=>sameTarget(v,name))&&(r.struck?.length??0)<4) (r.struck??=[]).push(name);
}
export function thirdTarget(c:Character) {
  return rangerSub(c)==="horizon-walker"&&rangerLevel(c)>=11&&!c.turn?.outsideTurn&&
    !!c.turn?.attacks&&(c.profiles?.ranger?.struck?.length??0)>=2;
}
export function rangerAttackReason(c:Character,uid:string,n:number,of:number) {
  const r=c.profiles?.ranger;
  const target=currentTarget(c);
  if(thirdTarget(c)&&n===of&&(!target||r?.struck?.some(v=>sameTarget(v,target))))return "Далёкий удар · выберите третью цель.";
  if(!r?.series) return;
  if(r.series.weapon!==uid)return "Используйте выбранное для Мультиатаки оружие.";
  if(!sameTarget(target,r.series.targets[n-1])) return "Очередь цели «"+r.series.targets[n-1]+"».";
}
export function startSeries(c:Character,sheet:Sheet,kind:typeof volley|typeof whirlwind,uid:string,targets:string[]) {
  if(!rangerHas(sheet,kind)||economyReason(c,"action"))return "Для Мультиатаки требуется действие.";
  const weapon=sheet.attacks.find(a=>a.uid===uid);
  if(!weapon||weapon.melee===(kind===volley)) return "Выберите подходящее оружие.";
  if(!targets.length||targets.some(t=>!t.trim()||t.length>90)||targets.length>100) return "Нужно от 1 до 100 имён, до 90 знаков каждое.";
  if(targets.some((v,n)=>targets.some((t,i)=>i<n&&sameTarget(t,v))))return "Каждая цель участвует только один раз.";
  rangerState(c).series={kind,weapon:uid,targets};
  chooseTarget(c,targets[0]);
  rangerEvent(c,(kind===volley?"Залп":"Вихревая атака")+" · "+targets.join(", "));
}
export function nextSeriesTarget(c:Character){
  const series=c.profiles?.ranger?.series;
  const attempt=c.pendingAttack;
  if(!series||attempt?.payment.from!=="action"||series.weapon!==attempt.uid)return;
  const target=series.targets[attempt.payment.n];
  if(target)chooseTarget(c,target);
}
export function removeVeil(c:Character) {
  const r=c.profiles?.ranger;
  if(!r?.veil) return;
  if(!r.veilManual&&!c.vitals?.manual?.includes("invisible")&&!activeEffects(c).some(e=>e.condition==="invisible"))
    c.conditions=c.conditions.filter(k=>k!=="invisible");
  delete r.veil;
  delete r.veilManual;
}
export function spendRanger(c:Character,sheet:Sheet,id:string) {
  const res=sheet.resources.find(v=>v.id===id);
  const action=id===veil?"bonus":"action";
  if(!res||(c.used[id]??0)>=res.max||economyReason(c,action)) return false;
  spendEconomy(turnMut(c),action,res.name);
  c.used[id]=(c.used[id]??0)+1;
  if(id===veil) {
    const st=rangerState(c);
    st.veil=true;
    st.veilManual=c.conditions.includes("invisible");
    if(!st.veilManual) c.conditions.push("invisible");
  }
  rangerEvent(c,res.name+" · осталось "+(res.max-c.used[id])+"/"+res.max);
  return true;
}
export const marks = (c: Character) => getSpellEffect(c,markId)?.targetName;
export const currentFoe = (c: Character) => getSpellEffect(c,"feature:"+preferred)?.targetName;
export const currentTarget = (c: Character) => c.profiles?.ranger?.target ?? marks(c) ?? currentFoe(c) ?? c.profiles?.ranger?.prey;
export const sameTarget = (a?: string,b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
export const canMoveMark = (c: Character) => c.concentration === markId && c.profiles?.ranger?.transfer !== "wait";
export function rangerInitiative(c:Character) {
  if(rangerLevel(c)>=3&&rangerSub(c)==="gloom-stalker") rangerState(c).first=true;
}
export const slayer="foe-slayer";
export const favoredTarget=(c:Character)=>c.profiles?.ranger?.favored||sameTarget(currentTarget(c),currentFoe(c));
export function slayerReady(c:Character) {
  return rangerLevel(c)>=20&&favoredTarget(c)&&!c.turn?.outsideTurn&&!c.turn?.once?.[slayer];
}
export function rangerEvent(c: Character, label: string) {
  const s=rangerState(c);
  s.events=[label.slice(0,280),...(s.events??[])].slice(0,40);
}
export function chooseTarget(c: Character, name: string) {
  const s=rangerState(c);
  if (!sameTarget(name,s.target)) {
    delete s.wounded;
    delete s.favored;
  }
  const target=name.trim().slice(0,90);
  if (!target) delete s.target;
  else s.target=target;
}
export function markFoe(c: Character, sheet: Sheet, target: string) {
  if (!target.trim()) return "Укажите цель отметки.";
  if (!rangerHas(sheet, preferred)) return "Нужна замена Избранного врага.";
  if ((c.used[preferred]??0)>=sheet.prof.value) return "Нет применений. Нужен продолжительный отдых.";
  c.used[preferred]=(c.used[preferred]??0)+1;
  markFeatureConcentration(c,preferred,"Предпочтительный противник",60,target);
  const applied=getSpellEffect(c,"feature:"+preferred);
  if (applied) { applied.targetName=target; applied.target="other"; }
  chooseTarget(c,target);
  delete rangerState(c).transfer;
  rangerEvent(c,`Предпочтительный противник · ${target} · осталось ${sheet.prof.value-c.used[preferred]}`);
}

export function designate(c: Character, kind:"prey"|"planar", target:string, feet:number, visible:boolean) {
  const max=kind==="prey" ? 60 : 30;
  if (rangerSub(c)!==(kind==="prey" ? "monster-slayer" : "horizon-walker") || rangerLevel(c)<3) return "Нет этого умения.";
  if (!target.trim()) return "Назовите цель.";
  if (!visible || !Number.isFinite(feet) || feet<0 || feet>max) return `Нужна видимая цель в пределах ${max} фт.`;
  const why=economyReason(c,"bonus");
  if (why) return why;
  const name=kind==="prey"?"Добыча убийцы":"Планарный воин";
  chooseTarget(c,target);
  rangerState(c)[kind]=target.trim().slice(0,90);
  spendEconomy(turnMut(c),"bonus",name);
  rangerEvent(c,name+" · "+target.trim());
}

export function adjustRanger(c: Character, sheet: Sheet): Sheet {
  if (!rangerLevel(c)) return sheet;
  const extras = sheet.racialSpells.filter(e=>e.resourceId?.startsWith("ranger-primal-awareness:"));
  if (extras.length) {
    sheet.racialSpells = [...sheet.racialSpells, ...extras.map(e=>({
      classId:"ranger", spellId:e.spellId, note:"Изначальная осведомлённость · за ячейку следопыта",
    }))];
  }
  if (rangerSub(c)==="gloom-stalker" && rangerLevel(c)>=3 && c.profiles?.ranger?.first && !c.turn?.outsideTurn) {
    sheet.speed={value:sheet.speed.value+10,parts:[...sheet.speed.parts,{label:"Угроза из засады",value:10}]};
    sheet.walkBeforeExhaustion+=10;
    sheet.attacksPerAction++;
  }
  if(c.turn?.once?.[flurry]&&c.turn.once[missed]&&!c.turn.outsideTurn) sheet.attacksPerAction++;
  if(thirdTarget(c)) sheet.attacksPerAction++;
  const series=c.profiles?.ranger?.series;
  if(series&&!c.turn?.outsideTurn&&rangerHas(sheet,series.kind))sheet.attacksPerAction=series.targets.length;
  return sheet;
}
