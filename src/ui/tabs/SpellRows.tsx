import { useState, type ReactNode } from "react";
import { IconArrowsHorizontal, IconCheck, IconHandStop, IconInfoCircle, IconMoon } from "@tabler/icons-react";
import { catalogFor } from "../../data/personal";
import { abilityShort } from "../../rules/derive";
import { computeSpell } from "../../rules/spellcalc";
import { areaShape, castOutcome, damageForms, formula, labelEffect, numeral, rangeLabel } from "../../rules/spellPlan";
import type { ListedSpell } from "../../rules/listedSpells";
import { listedSpells } from "../../rules/listedSpells";
import { formatMod } from "../../rules/dice";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { Art } from "../Art";
import { Sheet as Modal } from "../common";
import { GameRow } from "../GameRow";
import { damageColor } from "../DamageType";
import { ResourceHistory } from "../Resources";
import { rollCheck } from "../roll";
import type { Hero } from "./SpellView";
import styles from "./Spells.module.css";

export function SpellRow({ c, sheet, l, onTap, onInfo, control, price, combat, status, muted, label }: Hero & {
  l: ListedSpell; onTap: () => void; onInfo: () => void; control?: ReactNode; price?: ReactNode;
  combat?: boolean; status?: ReactNode; muted?: boolean; label?: string;
}) {
  const s = l.spell;
  const r = computeSpell(s, c, sheet, { classId: l.classId, slot: l.fixedSlot });
  const shape = areaShape(s, r.slot);
  const e = r.effects[0];
  const direct = r.effects.length > 1 && castOutcome(r) === "roll" ? r.effects : r.effects.slice(0,1);
  const effect = e ? direct.map((part, i) => <b key={i} style={{ color: part.kind === "heal" ? "var(--mobile-positive)" : part.type ? damageColor(part.type) : undefined }}>
    {i > 0 && " + "}{!combat && part.type && <Art art={"damage:" + part.type} size={16} />} {formula(part)}{!combat && " " + (part.kind === "damage" && part.type ? damageForms[part.type] ?? "" : labelEffect(part))}
  </b>) : s.id === "fly" ? <b>Скорость 60 фт</b> : s.id === "shield" ? <b>+5 КД</b> : s.id === "mage-armor" ? <b>КД 13 + ЛОВ</b> : undefined;
  const details = <span className={styles.rowFacts}>
    <span>{s.range === "Касание" ? <IconHandStop size={15} aria-hidden /> : <IconArrowsHorizontal size={15} aria-hidden />}{rangeLabel(s)}</span>
    {combat && r.save && e?.kind === "damage" && <span>{abilityShort(r.save.ability)} {r.save.dc.value}</span>}
    {!combat && shape && <span>{shape.dimensions[0]}</span>}
    {!combat && s.conc && <span><Art art="condition:concentration" size={15} />{s.dur.replace("вплоть ", "").replace(/минут[уы]?/, "мин")}</span>}
    {!combat && s.ritual && <span>Ритуал</span>}
  </span>;
  return <GameRow art={"spell:" + s.id} title={s.name} label={label} muted={muted}
    detail={combat ? <span className={styles.rowFacts}>{effect}{details}</span> : effect ?? details}
    meta={combat && status ? <span className={styles.status}>{status}</span> : !combat && (effect || status) ? <>{effect && details}{status && <span className={styles.status}>{status}</span>}</> : undefined}
    price={price} control={control} onTap={onTap} onInfo={onInfo} />;
}

export function MagicStats({ c, sheet }: Hero) {
  const [open, show] = useState(false);
  const casters = sheet.casting;
  const caster = casters[0];
  if (!caster) return null;
  const known = listedSpells(c, sheet);
  return <>
    <button className={styles.stats} aria-label="Показатели магии" onClick={() => show(true)}>
      <span>Спасбросок цели</span><b>{caster.dc.value}</b><span>Атака магией</span><b>{formatMod(caster.attack.value)}</b><IconInfoCircle size={17} aria-hidden />
    </button>
    {open && <Modal open title="Кто бросает к20?" onClose={() => show(false)} footer={<button className="secondary" onClick={() => show(false)}>Готово</button>}>
      {casters.map(k => {
        const spells = known.filter(l => l.classId === k.classId).map(l => l.spell);
        const save = spells.find(s => s.id === "fireball") ?? spells.find(s => s.save);
        const atk = spells.find(s => s.id === "fire-bolt") ?? spells.find(s => s.attack);
        return <section className={styles.statsCard} key={k.classId}>
          {casters.length > 1 && <h3>{k.className} · {abilityShort(k.ability)}</h3>}
          <div>{save && <Art art={"spell:" + save.id} />}<span>Спасбросок цели<b>Сложность {k.dc.value}</b></span></div>
          <p>{save?.save ? "Заклинание «" + save.name + "» требует спасброска " + abilityShort(save.save.ability) + ". Цель бросает к20 и прибавляет свой бонус." : "Цель бросает к20 и прибавляет свой бонус спасброска."} При результате {k.dc.value} и выше {save?.save?.success === "half" ? "она получает половину урона." : "спасбросок успешен."}</p>
          <strong>{k.dc.parts.map(p => p.value).join(" + ")} = {k.dc.value}</strong>
          <small>{k.dc.parts.map(p => p.label).join(" · ")}</small>
          <div>{atk && <Art art={"spell:" + atk.id} />}<span>Ваша атака заклинанием<b>к20 {formatMod(k.attack.value)}</b></span></div>
          <p>{atk ? "Для заклинания «" + atk.name + "» к20 бросаете вы." : "Вы бросаете к20 и прибавляете бонус атаки."} Если итог не ниже КД цели, вы попадаете.</p>
          <strong>{k.attack.parts.map(p => p.value).join(" + ")} = {formatMod(k.attack.value)}</strong>
          <small>{k.attack.parts.map(p => p.label).join(" · ")}</small>
          <button className="secondary" onClick={() => rollCheck("Атака заклинанием · " + k.className, k.attack, {
            context: { character: c, sheet, kind: "attack", ability: k.ability }, art: atk && "spell:" + atk.id,
          })}>Свободный бросок атаки</button>
        </section>;
      })}
    </Modal>}
  </>;
}

function Squares({ level, used, max, pact = false }: { level: number; used: number; max: number; pact?: boolean }) {
  const left = Math.max(0, max - used);
  return <span className={styles.squares} aria-label={pact ? undefined : "Ячейки " + numeral(level) + " " + left + "/" + max}>
    {numeral(level)}{Array.from({ length: max }, (_, i) => <i key={i} className={styles.square} data-empty={i >= left || undefined} data-pact={pact || undefined} />)}
  </span>;
}

export function SlotBank({ c, sheet, compact = false }: Hero & { compact?: boolean }) {
  const [open, show] = useState(false);
  const bridge = useTable();
  const pact = sheet.pact;
  const extra = bridge?.Spell ? [] : c.resourceEffects?.createdSlots ?? [];
  const ordinary = sheet.slots.map((max, i) => max - (extra[i] ?? 0));
  const conventional = sheet.casting.filter(k => k.list && !k.pact);
  const entries = conventional.map(k => {
    const catalog = catalogFor(c);
    const level = c.classes.find(entry => entry.classId === k.classId)?.level ?? 0;
    const progression = catalog.classes[k.classId]?.casting?.progression;
    const third = ["fighter", "rogue"].includes(k.classId);
    const half = progression === "half" || ["paladin", "ranger"].includes(k.classId);
    const value = third ? Math.floor(level / 3) : half ? Math.floor(level / 2) : progression === "halfUp" ? Math.ceil(level / 2) : level;
    const how = third ? "треть вниз" : half ? "половина вниз" : progression === "halfUp" ? "половина вверх" : "";
    return { level, value, how, ...k };
  });
  const maxStudy = Math.max(0, ...entries.map(e => e.maxLevel));
  const change = (i: number, n: number) => useStore.getState().update(c.id, x => {
    if (i < 0) x.pactUsed = Math.max(0, Math.min(pact?.count ?? 0, x.pactUsed + n));
    else x.slotsUsed[i] = Math.max(0, Math.min(ordinary[i], (x.slotsUsed[i] ?? 0) + n));
  }, "Ручная правка ячеек");
  const control = (i: number, used: number, max: number, level: number) => <div className={styles.line} key={i}>
    <b>{i < 0 ? "Договор " : ""}{numeral(level)} · {max - used}/{max}</b>
    <span><button aria-label={"Потратить · " + (i < 0 ? "Договор" : numeral(level))} disabled={used >= max} onClick={() => change(i, 1)}>−</button>
      <button aria-label={"Вернуть · " + (i < 0 ? "Договор" : numeral(level))} disabled={!used} onClick={() => change(i, -1)}>+</button></span>
  </div>;
  if (!ordinary.some(Boolean) && !pact && !extra.some(Boolean)) return null;
  return <>
    <button className={styles.bank} data-compact={compact} onClick={() => show(true)}>
      {pact && ordinary.some(Boolean) && <b>Общие</b>}
      {ordinary.map((max, i) => max > 0 && <Squares key={i} level={i + 1} used={c.slotsUsed[i] ?? 0} max={max} />)}
      {extra.map((max, i) => max > 0 && <span key={"extra" + i}>Создана <Squares level={i + 1} used={0} max={max} /></span>)}
      {pact && <span className={styles.pact}><Art art="resource:pact-magic" size={21} />Договор
        <Squares level={pact.level} max={pact.count} used={c.pactUsed} pact /> {pact.count - c.pactUsed}/{pact.count} · короткий отдых</span>}
      {!compact && <span className={styles.edit}>Изменить остаток</span>}
    </button>
    {open && <Modal open title="Ячейки" onClose={() => show(false)}>
      {entries.length > 1 && <div className={styles.rules}>
        <b>Общие ячейки · уровень заклинателя {entries.map(e => e.value).join(" + ")} = {entries.reduce((sum, e) => sum + e.value, 0)}</b>
        {entries.map(e => <div key={e.classId}>{e.className} {e.level}{e.how && " · " + e.how} → {e.value}. Для изучения до {numeral(e.maxLevel)}</div>)}
      </div>}
      {entries.length === 1 && <p>{entries[0].className} {entries[0].level} · ячейки по таблице класса. Для изучения до {numeral(entries[0].maxLevel)}.</p>}
      {pact && <p>Договор · {numeral(pact.level)}. Отдельные ячейки колдуна не увеличивают уровень заклинателя.</p>}
      {ordinary.map((n, i) => n > 0 && i + 1 > maxStudy && <p key={i}>{numeral(i + 1)} · Для усиления</p>)}
      <p>Ручной учёт без наложения заклинания.</p>
      {ordinary.map((n, i) => n > 0 && control(i, c.slotsUsed[i] ?? 0, n, i + 1))}
      {pact && control(-1, c.pactUsed, pact.count, pact.level)}
      <p className="faint"><IconMoon size={15} aria-hidden /> {sheet.slots.some(Boolean) && "Продолжительный отдых восстанавливает обычные ячейки."}
        {c.resourceEffects?.createdSlots?.some(Boolean) && " Созданные пропадают."}
        {sheet.pact && " Договор восстанавливается и после короткого отдыха."}</p>
      <ResourceHistory c={c} id="slots" />
    </Modal>}
  </>;
}

export const preparedMark = <IconCheck color="var(--mobile-positive)" size={19} aria-label="Подготовлено" />;
