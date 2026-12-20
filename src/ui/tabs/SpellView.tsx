import { useState, type CSSProperties, type ReactNode } from "react";
import { IconAlertTriangle, IconBook, IconCube, IconShield, IconWind } from "@tabler/icons-react";
import { dieArt } from "../../data/art";
import { schoolById } from "../../data/catalog";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { abilityShort, type Sheet } from "../../rules/derive";
import { average, formatDice, formatMod, hitChance, minimum, maximum } from "../../rules/dice";
import { spellEconomy } from "../../rules/acts";
import type { SpellDraft } from "../../rules/spellAction";
import { effectiveComponents } from "../../rules/profiles/arcaneSpells";
import { actualSpell, castOutcome, durationLabel, effectNames, formula, labelEffect, levelLabel, manualSpellStep, numeral, paymentName,
  type SpellPayment } from "../../rules/spellPlan";
import { effectTotal, type SpellResult } from "../../rules/spellcalc";
import type { ListedSpell } from "../../rules/listedSpells";
import { canRitualCast } from "../../rules/spellcasting";
import { Art } from "../Art";
import { EcoBadge } from "../Acts";
import { RulesText, srcLabel } from "../common";
import { DamageType, damageColor } from "../DamageType";
import { SpellGeometry } from "./SpellGeometry";
import styles from "./Spells.module.css";

export type Hero = { c: Character; sheet: Sheet };
export type ReadRequest = { id: string; slot?: number; classId?: string; abilityId?: string };
export const subheading = (r: SpellResult) => [schoolById[r.spell.school]?.name, r.slot ? levelLabel(r.slot) : "заговор"].filter(Boolean).join(", ");
export const sourceName = (sheet: Sheet, l: ListedSpell) => sheet.casting.find(k => k.classId === l.classId)?.className ?? l.note ?? "Особое заклинание";
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

export function SpellSummary({ r, meta }: { r: SpellResult; meta?: string }) {
  const e = r.effects[0];
  const s = r.spell;
  if (s.id === "fly") return <div className={styles.power}><IconWind size={34} aria-hidden /><strong>60 фт</strong>
    <div><b>Скорость полёта</b><small>{meta === "twinned" ? "Два существа" : r.slot === 3 ? "Одно существо" : "Целей до " + (r.slot - 2)}</small></div></div>;
  if (s.id === "web") return <div className={styles.power}><IconCube size={34} aria-hidden /><div><b>Опутывание</b><small>Труднопроходимая местность</small></div></div>;
  if (s.id === "shield" || s.id === "mage-armor") return <div className={styles.power}><IconShield size={32} aria-hidden />
    <strong>{s.id === "shield" ? "+5" : "13 + ЛОВ"}</strong><div><b>Класс Доспеха</b>
      <small>{s.id === "shield" ? "До начала вашего хода" : "Цель без доспеха"}</small></div></div>;
  if (!e) return null;
  if (r.effects.length > 1 && castOutcome(r) === "roll") return <>
    {r.effects.map((entry, i) => <SpellSummary key={i} r={{ ...r, effects: [entry] }} />)}
  </>;
  const missile = s.id === "magic-missile";
  const low = minimum(e.expr);
  const high = maximum(e.expr);
  const count = e.count > 1;
  const text = count ? formula(e) : labelEffect(e);
  const note = missile ? "Автопопадание" : r.attack ? "При попадании" : e.note ?? (low === high ? "" : low + "–" + high + (r.save ? " до спасброска" : ""));
  const icon = e.expr.dice.length ? dieArt(e.expr.dice[0].d, e.kind === "heal" ? "healing" : e.type) : "";
  return <div className={styles.power}>
    {icon && <Art art={icon} size={38} />}
    <strong>{count ? e.count + " ×" : formatDice(e.expr)}</strong>
    <div><b>{count ? <>{formatDice(e.expr)} · {labelEffect(e)}</> : text}</b>{note && <small>{note}</small>}</div>
  </div>;
}

export function SpellRules({ c, sheet, l, r, table, freeRolls }: Hero & {
  l: ListedSpell; r: SpellResult; table?: boolean; freeRolls?: ReactNode;
}) {
  const [target, setTarget] = useState("");
  const sp = r.spell;
  const ac = Number(target);
  const first = r.effects[0];
  const components = sp.comp.map(v => ({ V: "В — слова", S: "С — жесты", M: "М — материалы", В: "В — слова", С: "С — жесты", М: "М — материалы" })[v] ?? v);
  return <details className={styles.expand}>
    {table ? <summary>Описание заклинания</summary> : <summary><IconBook size={18} aria-hidden />Правила и компоненты</summary>}
    <div className={styles.rules}>
      <div>{sourceName(sheet, l)} · {subheading(r)}{l.note && " · " + l.note}</div>
      <div>{sp.cast} · {sp.range} · {sp.conc && "Концентрация, "}{durationLabel(sp)}</div>
      <div>{components.join(" · ") || "Без компонентов"}{sp.mat && <><br />{sp.mat}</>}</div>
      {sp.comp.some(v => v === "M" || v === "М") && <p>Фокусировка или мешочек заменяют материалы без цены, которые не расходуются. Материалы с ценой и расходуемые компоненты нужны отдельно.</p>}
      {canRitualCast(l) && <p>Ритуал добавляет 10 минут. Без ячейки, с концентрацией во время накладывания. {l.classId === "wizard" ? "Достаточно записи в книге." : l.ritualOnly ? "Этот источник допускает только ритуал." : l.prepares ? "Заклинание должно быть подготовлено." : "Заклинание должно быть известно."}</p>}
      {r.attack && <p>Атака {formatMod(r.attack.value)} · {r.attack.parts.map(p => p.label + " " + formatMod(p.value)).join(" · ")}</p>}
      {r.save && <p>Сложность {r.save.dc.value} · {r.save.dc.parts.map(p => p.label + " " + p.value).join(" · ")}</p>}
      {r.effects.map((e, i) => <div key={i}>
        <b>{effectNames[e.kind]} {formula(e)}</b> {e.type && <DamageType type={e.type} />}
        <div>В среднем {fmt(average(effectTotal(e)))} · {e.parts.join(" ")}{e.note && " · " + e.note}</div>
      </div>)}
      {r.attack && first?.kind === "damage" && <div>
        <label>КД цели <input inputMode="numeric" className={styles.ac} maxLength={2} value={target} onChange={e => setTarget(e.target.value.replace(/\D/g, ""))} placeholder="15" /></label>
        {ac > 0 && <div>Шанс попасть {Math.round(hitChance(r.attack.value, ac) * 100)}%. Ожидаемый урон ≈ {fmt(hitChance(r.attack.value, ac) * average(effectTotal(first)))}</div>}
      </div>}
      {r.notes.map((n, i) => <p key={i}>{n}</p>)}
      <RulesText paras={sp.desc} />
      {sp.higher && <><h4>На больших уровнях</h4><RulesText paras={sp.higher} /></>}
      <p className="faint">{sp.classes.map(x => catalogFor(c).classes[x]?.name).filter(Boolean).join(", ")}{srcLabel(sp.src) && " · " + srcLabel(sp.src)}</p>
      {freeRolls}
    </div>
  </details>;
}

export function SpellView({ c, sheet, l, r, source, meta, ritual, repeat, table, freeRolls, warning, price, draft, children }: Hero & {
  l: ListedSpell; r: SpellResult; source?: SpellPayment; meta?: string; ritual?: boolean; repeat?: boolean; table?: boolean;
  freeRolls?: ReactNode; warning?: string; price?: ReactNode; draft?: SpellDraft; children?: ReactNode;
}) {
  const normal = actualSpell(l.spell, r.slot, meta);
  const s = draft ? effectiveComponents(normal, draft) : normal;
  const eco = spellEconomy(s.cast);
  const e = r.effects[0];
  const cost = draft?.special ? "За " + r.slot + " ед. · без ячейки" : repeat ? "Действующий эффект" : ritual || l.ritualOnly ? "Ритуал · без ячейки" :
    l.resourceId ? l.note ?? "Особое применение" : !s.level ? "Без ячейки" :
    source && (source.kind !== "spellcasting" || source.created) ? paymentName(source) : "Ячейка " + numeral(r.slot);
  const save = r.save;
  const half = save?.success === "half" || (s.level === 0 && !!e && sheet.features.some(f => f.feature.id === "potent-cantrip"));
  const note: Record<string, string> = {
    "fog-cloud": "Сфера непроглядна. Ветер умеренной или большей силы рассеивает туман.",
    web: "Цель делает спасбросок, если начинает ход в паутине или входит в неё в свой ход. При провале она опутана.",
    "acid-splash": "Одно или два существа. Между двумя целями до 5 фт.",
    "magic-missile": "Распределите стрелы по видимым целям. «Щит» блокирует их.",
    "fire-bolt": "Дальнобойная атака по существу или предмету. Поджигает горючий предмет, который никто не носит и не держит.",
    "ice-knife": "Даже при промахе осколок взрывается. Цель и все в 5 фт от неё проходят проверку ЛОВ. При провале — " + (r.effects[1] ? formula(r.effects[1]) : "") + " холодом.",
    "spiritual-weapon": repeat ? "Переместите оружие до 20 фт и атакуйте в пределах 5 фт. Без новой ячейки." : "Атака уже входит в наложение. В следующие ходы можно перемещать оружие и атаковать снова.",
    sleep: "Начните с наименьших текущих хитов подходящих целей.",
    alarm: "Отметьте область, дверь или окно.",
    hex: "Урон возникает при попадании по отмеченной цели. Выберите характеристику с помехой для проверок.",
    "hunters-mark": "Урон возникает при попадании оружием по отмеченной цели.",
  };
  const special = note[s.id];
  const manual = manualSpellStep(r);
  const colored = e?.kind === "heal" ? "var(--mobile-positive)" : e?.type ? damageColor(e.type) : "var(--mobile-damage-cold)";
  const sculpt = s.school === "evocation" && save && sheet.features.some(f => f.feature.id === "sculpt-spells");
  return <div className={styles.view} data-type={e?.type ?? undefined} style={{ "--spell-ink": colored } as CSSProperties}>
    <div className={styles.price}>
      <span>{eco.economy !== "passive" && <EcoBadge economy={eco.economy} small />}{eco.economy === "reaction" ? "1 реакция" : s.cast}{ritual && !draft?.book && " + 10 мин"}</span>
      <span>{!draft?.special && (source?.kind === "pact" ? <Art art="resource:pact-magic" size={18} /> :
        !!s.level && !ritual && !l.resourceId && !l.ritualOnly && !repeat && <i className={styles.square} />)}{cost}</span>{price}
    </div>
    {eco.when && <p className={styles.condition}>{eco.when}</p>}
    <SpellSummary r={r} meta={meta} />
    {draft?.overchannel && e && <b>Перегрузка · максимум {r.effects.reduce((sum, e) => sum + maximum(e.expr), 0)}{e.count > 1 && " за попадание"}</b>}
    <SpellGeometry r={r} meta={meta} />
    {save && <div className={styles.save}>
      <span><IconShield size={17} aria-hidden />Спасбросок {abilityShort(save.ability)}</span>
      <b>Сложность {save.dc.value}</b>
    </div>}
    {(special || save || castOutcome(r) === "effect" && s.id !== "fly" && !eco.when) && <p className={styles.condition}>
      {special ?? (save && (half ? "При успехе — половина урона." : save.success === "none" ? "При успехе — без эффекта." : undefined))
        ?? (s.desc[0]?.split(/(?<=\.) /)[0] || "Уточните эффект за столом.")}
    </p>}
    {manual && !special && <p className={styles.condition}>{manual}</p>}
    {warning && <div className={styles.warn}><IconAlertTriangle size={18} aria-hidden />{warning}</div>}
    {children}
    {sculpt && !draft && <details className={styles.expand}><summary><IconShield size={17} aria-hidden />Построение заклинаний</summary>
      <p>Выберите до {1 + r.slot} видимых существ, кроме себя. Они автоматически преуспеют в спасброске и не получат урона, если при успехе полагалась половина.</p>
    </details>}
    <SpellRules c={c} sheet={sheet} l={l} r={{ ...r, spell: s }} table={table} freeRolls={freeRolls} />
  </div>;
}
