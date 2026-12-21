import { SystemSymbol } from "../library/SystemSymbol";
import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { NumericField } from "../library/Fields";
import { useState, type CSSProperties, type ReactNode } from "react";
import { schoolById } from "../../data/catalog";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { abilityShort, type Sheet } from "../../rules/derive";
import { average, hitChance, maximum } from "../../rules/dice";
import { CalcParts } from "../library/Dice";
import { spellEconomy } from "../../rules/acts";
import { spellPointCosts, type SpellDraft, type FeatureCasting } from "../../rules/spellAction";
import { effectiveComponents } from "../../rules/profiles/arcaneSpells";
import { actualSpell, castOutcome, durationLabel, levelLabel, manualSpellStep,
  type SpellPayment } from "../../rules/spellPlan";
import { effectTotal, type SpellResult } from "../../rules/spellcalc";
import type { ListedSpell } from "../../rules/listedSpells";
import { canRitualCast } from "../../rules/spellcasting";
import { AttackBonus, EffectsPreview, Facts, MechanicSummary, SaveDC, type Price } from "../library/Mechanics";
import { pointPrices, spellMechanics, spellTimePrice } from "./spellMechanics";
import { RulesText, srcLabel } from "../common";
import { damageColor } from "../DamageType";
import { SpellGeometry } from "./SpellGeometry";
import styles from "./Spells.module.css";

export type Hero = { c: Character; sheet: Sheet };
export type ReadRequest = {
  id: string; slot?: number; classId?: string; abilityId?: string;
  access?: string; applied?: SpellDraft; feature?: FeatureCasting;
};
export const subheading = (r: SpellResult) => [schoolById[r.spell.school]?.name, r.slot ? levelLabel(r.slot) : "заговор"].filter(Boolean).join(", ");
export const sourceName = (sheet: Sheet, l: ListedSpell) => sheet.casting.find(k => k.classId === l.classId)?.className ?? l.note ?? "Особое заклинание";
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

export function SpellRules({ c, sheet, l, r, table, freeRolls }: Hero & {
  l: ListedSpell; r: SpellResult; table?: boolean; freeRolls?: ReactNode;
}) {
  const [target, setTarget] = useState("");
  const sp = r.spell;
  const ac = Number(target);
  const first = r.effects[0];
  const { effects, separate } = spellMechanics(r,"card");
  const parts = [...effects,...separate];
  const components = sp.comp.map(v => ({ V: "В — слова", S: "С — жесты", M: "М — материалы", В: "В — слова", С: "С — жесты", М: "М — материалы" })[v] ?? v);
  return <Disclosure indicator="chevron" className={styles.expand}>
    {table ? <DisclosureSummary>Описание заклинания</DisclosureSummary> : <DisclosureSummary><SystemSymbol id="system:book" size={18}/>Правила и компоненты</DisclosureSummary>}
    <div className={styles.rules}>
      <div>{sourceName(sheet, l)} · {subheading(r)}{l.note && l.note !== sourceName(sheet,l) && " · " + l.note}</div>
      <div><Facts items={[{kind:"time",text:sp.cast},{kind:"range",text:sp.range},{kind:sp.conc ? "concentration" : "duration",text:durationLabel(sp)}]} /></div>
      <div>{components.join(" · ") || "Без компонентов"}{sp.mat && <><br />{sp.mat}</>}</div>
      {sp.comp.some(v => v === "M" || v === "М") && <p>Фокусировка или мешочек заменяют материалы без цены, которые не расходуются. Материалы с ценой и расходуемые компоненты нужны отдельно.</p>}
      {canRitualCast(l) && <p>Ритуал добавляет 10 минут. Без ячейки, с концентрацией во время накладывания. {l.classId === "wizard" ? "Достаточно записи в книге." : l.ritualOnly ? "Этот источник допускает только ритуал." : l.prepares ? "Заклинание должно быть подготовлено." : "Заклинание должно быть известно."}</p>}
      {r.attack && <p>Атака <AttackBonus bonus={r.attack.value} /> · <CalcParts calc={r.attack} layout="inline" signed/></p>}
      {r.save && <p><SaveDC ability={abilityShort(r.save.ability)} dc={r.save.dc.value} full /> · <CalcParts calc={r.save.dc} layout="inline"/></p>}
      {r.effects.map((e, i) => <div key={i}>
        <EffectsPreview parts={[parts[i]]} />
        <div>В среднем {fmt(average(effectTotal(e)))} · {e.parts.join(" ")}</div>
      </div>)}
      {r.attack && first?.kind === "damage" && <div>
        <label>КД цели <NumericField inputMode="numeric" className={styles.ac} maxLength={2} value={target} onChange={e => setTarget(e.target.value.replace(/\D/g, ""))} placeholder="15" /></label>
        {ac > 0 && <div>Шанс попасть {Math.round(hitChance(r.attack.value, ac) * 100)}%. Ожидаемый урон ≈ {fmt(hitChance(r.attack.value, ac) * average(effectTotal(first)))}</div>}
      </div>}
      {r.notes.map((n, i) => <p key={i}>{n}</p>)}
      <RulesText paras={sp.desc} />
      {sp.higher && <><h4>На больших уровнях</h4><RulesText paras={sp.higher} /></>}
      <p className="faint">{sp.classes.map(x => catalogFor(c).classes[x]?.name).filter(Boolean).join(", ")}{srcLabel(sp.src) && " · " + srcLabel(sp.src)}</p>
      {freeRolls}
    </div>
  </Disclosure>;
}

export function SpellView({ c, sheet, l, r, source, meta, ritual, repeat, table, freeRolls, warning, feature, draft, children }: Hero & {
  l: ListedSpell; r: SpellResult; source?: SpellPayment; meta?: string; ritual?: boolean; repeat?: boolean; table?: boolean;
  freeRolls?: ReactNode; warning?: string; feature?: FeatureCasting; draft?: SpellDraft; children?: ReactNode;
}) {
  const normal = actualSpell(l.spell, r.slot, meta);
  const s = draft ? effectiveComponents(normal, draft) : normal;
  const eco = spellEconomy(s.cast);
  const e = r.effects[0];
  const { effects, detail, separate } = spellMechanics(r,"card",meta);
  const time = (eco.economy === "reaction" ? "1 реакция" : draft?.extendedCast ? "8 часов" : s.cast)
    + (ritual && !draft?.book ? " + 10 мин" : "");
  const prices: Price[] = [spellTimePrice(ritual ? "passive" : eco.economy,time)];
  if (draft?.special) prices.push({kind:"free",text:"Без ячейки"});
  else if (repeat) prices.push({kind:"free",text:"Действующий эффект"});
  else if (ritual || l.ritualOnly) prices.push({kind:"free",text:"Ритуал · без ячейки"});
  else if (l.resourceId) {
    const power = sheet.resources.find(res => res.id === l.resourceId);
    const namedSource = sheet.casting.length > 1 && sheet.casting.some(k => k.classId === l.classId && k.className === l.note);
    if (l.note && !namedSource) prices.push(l.note);
    if (feature?.cost === 0) prices.push({kind:"free",text:"Без траты"});
    else if (power) {
      prices.push({kind:"resource",id:l.resourceId,n:feature?.cost ?? 1,c,sheet});
      if (!power.unlimited) {
        prices.push({kind:"stock",compact:true,id:power.id,c,sheet,left:Math.max(0,power.max - power.used),max:power.max});
        prices.push(power.id.includes("mystic-arcanum") ? "до продолжительного отдыха" :
          power.reset === "short" ? "короткий отдых" : "долгий отдых");
      }
    } else if (!l.note) prices.push("Особое применение");
    if (feature?.pact) {
      prices.push({kind:"slot",source:"pact",level:r.slot});
      if (sheet.pact) prices.push({kind:"stock",left:sheet.pact.count - c.pactUsed,max:sheet.pact.count});
    }
  } else if (!s.level) prices.push({kind:"free",text:"Без ячейки"});
  else prices.push({kind:"slot",level:r.slot,compact:false,payment:source?.level === r.slot ? source : undefined});
  if (draft) prices.push(...pointPrices(c,sheet,spellPointCosts(draft)));
  const save = r.save;
  const half = save?.success === "half" || (s.level === 0 && !!e && sheet.features.some(f => f.feature.id === "potent-cantrip"));
  const note: Record<string, string> = {
    "produce-flame": draft?.throwFlame
      ? "Метните пламя в существо в пределах 30 фт. Оно погаснет и при промахе."
      : repeat ? "Пламя погаснет без атаки и урона."
      : "Яркий свет на 10 фт, затем ещё 10 фт тусклого света. Можно метнуть пламя сразу или за действие в один из следующих ходов.",
    "fog-cloud": "Сфера непроглядна. Ветер умеренной или большей силы рассеивает туман.",
    web: "Цель делает спасбросок, если начинает ход в паутине или входит в неё в свой ход. При провале она опутана.",
    "acid-splash": "Одно или два существа. Между двумя целями до 5 фт.",
    "magic-missile": "Распределите стрелы по видимым целям. «Щит» блокирует их.",
    "fire-bolt": "Дальнобойная атака по существу или предмету. Поджигает горючий предмет, который никто не носит и не держит.",
    "ice-knife": "Даже при промахе осколок взрывается. Цель и все в 5 фт от неё проходят спасбросок ЛОВ. При провале они получают урон холодом.",
    "spiritual-weapon": repeat ? "Переместите оружие до 20 фт и атакуйте в пределах 5 фт. Без новой ячейки." : "Атака уже входит в наложение. В следующие ходы можно перемещать оружие и атаковать снова.",
    sleep: "Начните с наименьших текущих хитов подходящих целей.",
    alarm: "Отметьте область, дверь или окно.",
    hex: "Урон возникает при попадании по отмеченной цели. Выберите характеристику с помехой для проверок.",
    "hunters-mark": "Урон возникает при попадании оружием по отмеченной цели.",
  };
  const special = note[s.id];
  const dismiss = repeat && s.id === "produce-flame" && !draft?.throwFlame;
  const manual = manualSpellStep(r);
  const colored = e?.kind === "heal" ? "var(--mobile-positive)" : e?.type ? damageColor(e.type) : "var(--mobile-damage-cold)";
  const sculpt = s.school === "evocation" && save && sheet.features.some(f => f.feature.id === "sculpt-spells");
  return <div className={styles.view} data-type={e?.type ?? undefined} style={{ "--spell-ink": colored } as CSSProperties}>
    <MechanicSummary price={{kind:"all", prices}} effects={dismiss ? [] : effects} detail={dismiss ? undefined : detail} />
    {!dismiss && separate.map((part,i) => <EffectsPreview key={i} mode="card" parts={[part]} />)}
    {eco.when && <p className={styles.condition}>{eco.when}</p>}
    {draft?.overchannel && e && <b>Перегрузка · максимум {r.effects.reduce((sum, e) => sum + maximum(e.expr), 0)}{e.count > 1 && " за попадание"}</b>}
    {!dismiss && <SpellGeometry r={r} meta={meta} />}
    {save && <SaveDC full ability={abilityShort(save.ability)} dc={save.dc.value} />}
    {(special || save || castOutcome(r) === "effect" && s.id !== "fly" && !eco.when) && <p className={styles.condition}>
      {special ?? (save && (half ? "При успехе — половина урона." : save.success === "none" ? "При успехе — без эффекта." : undefined))
        ?? (s.desc[0]?.split(/(?<=\.) /)[0] || "Уточните эффект за столом.")}
    </p>}
    {manual && !special && <p className={styles.condition}>{manual}</p>}
    {warning && <div className={styles.warn}><SystemSymbol id="system:alert-triangle" size={18}/>{warning}</div>}
    {children}
    {sculpt && !draft && <Disclosure indicator="chevron" className={styles.expand}><DisclosureSummary><SystemSymbol id="system:shield" size={17}/>Построение заклинаний</DisclosureSummary>
      <p>Выберите до {1 + r.slot} видимых существ, кроме себя. Они автоматически преуспеют в спасброске и не получат урона, если при успехе полагалась половина.</p>
    </Disclosure>}
    <SpellRules c={c} sheet={sheet} l={l} r={{ ...r, spell: s }} table={table} freeRolls={freeRolls} />
  </div>;
}
