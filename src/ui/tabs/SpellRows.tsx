import type { MechanicRowProps } from "../library/Mechanics";
import { visibleFacts, type FactList } from "../library/model";
import { Button, IconButton } from "../library/Button";
import { create } from "zustand";
import { useId, useState } from "react";
import { HelpTrigger } from "../library/Help";
import { SystemSymbol } from "../library/SystemSymbol";
import { catalogFor } from "../../data/personal";
import { abilityShort, type SpellcastingInfo } from "../../rules/derive";
import { computeSpell } from "../../rules/spellcalc";
import { numeral } from "../../rules/spellPlan";
import type { ListedSpell } from "../../rules/listedSpells";
import { listedSpells } from "../../rules/listedSpells";
import { formatMod } from "../../rules/dice";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { PassiveScore } from "../library/StatScore";
import { CalcEquation } from "../library/Dice";
import { SlotPrice } from "../Cost";
import { ApplyButton, MechanicCard, MechanicPrice, MechanicRow, type Price } from "../library/Mechanics";
import { spellMechanics } from "./spellMechanics";
import { ResourceHistory } from "../Resources";
import { rollCheck } from "../roll";
import type { Hero } from "./SpellView";
import styles from "./Spells.module.css";

export const casterLabel = (k:SpellcastingInfo) => k.className + " · " + abilityShort(k.ability);
export const differentCastingStats = (casters:SpellcastingInfo[]) => casters.some(caster =>
  caster.attack.value !== casters[0].attack.value || caster.dc.value !== casters[0].dc.value);

// Short cues for the battle list. The full trigger remains in the spell card.
const triggers: Partial<Record<string, string[]>> = {
  "hellish-rebuke":["Получен урон"],
  shield:["Попадание по вам", "или «Волшебная стрела»"],
  counterspell:["Видите, как накладывают заклинание"],
  "feather-fall":["Падаете вы или другое существо"],
  "absorb-elements":["Получен урон кислотой, холодом, огнём, электричеством или звуком"],
  "soul-cage":["На ваших глазах умирает гуманоид"],
};

export function SpellRow({ c, sheet, l, onTap, onInfo, control, price, combat, status, muted, label, source, hideInfo, reason }: Hero & {
  l: ListedSpell; onTap: () => void; onInfo: () => void; control?: MechanicRowProps["control"]; price?: Price | null;
  combat?: boolean; status?: FactList; source?: string; muted?: boolean; label?: string;
  hideInfo?: boolean; reason?: string|null;
}) {
  const s = l.spell;
  const r = computeSpell(s, c, sheet, { classId: l.classId, slot: l.fixedSlot });
  const { effects, detail, meta } = spellMechanics(r, combat ? "row" : "book");
  const cue = combat && triggers[s.id];
  // Shield's trigger already names the caster. Use that space for both triggers.
  const facts = cue && s.id === "shield" ? detail.filter(f=>typeof f !== "object" || f.kind !== "range") : detail;
  return <MechanicRow kind="spell" art={"spell:" + s.id} title={s.name} label={label} muted={muted}
    whenUnavailable={combat && !hideInfo ? "preview" : "read"}
    source={source} effects={effects} detail={cue ? [...facts,...cue] : facts}
    meta={[...meta,...visibleFacts(typeof status === "string" ? {kind:"note",text:status} : status)]}
    price={price} control={control} onTap={onTap} onInfo={onInfo} hideInfo={hideInfo ?? (!combat && price != null)} reason={reason} />;
}

// A summary choice is shared by the two tabs. It is never a casting right,
// a new source for a spell, or a saved change to the character.
const useSummarySource = create<{byHero:Record<string,string>}>(() => ({byHero:{}}));

export function MagicStats({ c, sheet }: Hero) {
  const [open, show] = useState(false);
  const casters = sheet.casting;
  const description = useId();
  const chosen = useSummarySource(s => s.byHero[c.id]);
  const select = (id:string) => {
    if (casters.some(k => k.classId === id)) useSummarySource.setState(s => ({byHero:{...s.byHero,[c.id]:id}}));
  };
  const caster = casters.find(k => k.classId === chosen) ?? casters[0];
  const mixed = differentCastingStats(casters);
  if (!caster) return null;
  const known = listedSpells(c, sheet);
  return <>
    <HelpTrigger className={styles.stats} label="Показатели магии" aria-describedby={description} onInfo={() => show(true)}>
      {mixed && <span className={styles.statsSource}>{casterLabel(caster)}</span>}
      <PassiveScore inline label="Спасбросок цели" value={caster.dc.value} />
      <PassiveScore inline label="Атака магией" value={caster.attack.value} signed />
      <SystemSymbol id="system:info-circle" size={17} />
    </HelpTrigger>
    <span id={description} hidden>{casterLabel(caster)}. Сложность спасброска {caster.dc.value}. Бонус атаки {formatMod(caster.attack.value)}.</span>
    {open && <MechanicCard kind="stat" mode="read" open title="Кто бросает к20?" onClose={() => show(false)} footer={<Button variant="secondary" onClick={() => show(false)}>Готово</Button>}>
      {mixed && <div role="group" aria-label="Источник показателей" className={styles.choices}>
        {casters.map(k => <Button key={k.classId} aria-label={"Сводка · " + casterLabel(k)} pressed={caster.classId === k.classId}
          onClick={() => select(k.classId)}>{casterLabel(k)}</Button>)}
      </div>}
      {casters.map(k => {
        const spells = known.filter(l => l.classId === k.classId).map(l => l.spell);
        const save = spells.find(s => s.id === "fireball") ?? spells.find(s => s.save);
        const atk = spells.find(s => s.id === "fire-bolt") ?? spells.find(s => s.attack);
        return <section className={styles.statsCard} key={k.classId}>
          {casters.length > 1 && <h3>{k.className} · {abilityShort(k.ability)}</h3>}
          <MechanicRow kind="stat" title="Спасбросок цели" art={save ? "spell:" + save.id : "die:D20"}
            detail={save?.save ? {kind:"save",ability:abilityShort(save.save.ability),dc:k.dc.value,full:true} : "Сложность " + k.dc.value} />
          <p>{save?.save ? "Заклинание «" + save.name + "» требует спасброска " + abilityShort(save.save.ability) + ". Цель бросает к20 и прибавляет свой бонус." : "Цель бросает к20 и прибавляет свой бонус спасброска."} При результате {k.dc.value} и выше {save?.save?.success === "half" ? "она получает половину урона." : "спасбросок успешен."}</p>
          <CalcEquation calc={k.dc}/>
          <MechanicRow kind="stat" title="Ваша атака заклинанием" art={atk ? "spell:" + atk.id : "die:D20"}
            detail={{kind:"attack",bonus:k.attack.value}} />
          <p>{atk ? "Для заклинания «" + atk.name + "» к20 бросаете вы." : "Вы бросаете к20 и прибавляете бонус атаки."} Если итог не ниже КД цели, вы попадаете.</p>
          <CalcEquation calc={k.attack} signed/>
          <ApplyButton intent="secondary" onClick={() => rollCheck("Атака заклинанием · " + k.className, k.attack, {
            context: { character: c, sheet, kind: "attack", ability: k.ability }, art: atk && "spell:" + atk.id,
          })}>Свободный бросок атаки</ApplyButton>
        </section>;
      })}
    </MechanicCard>}
  </>;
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
  const control = (i: number, used: number, max: number, level: number) => <div className={styles.slotEdit} key={i}>
    <SlotPrice slot={{source:i < 0 ? "pact" : "spell",level,left:max - used,max}} mode="choice" compact />
    <span><IconButton aria-label={"Потратить · " + (i < 0 ? "Договор" : numeral(level))} disabled={used >= max} onClick={() => change(i, 1)}><SystemSymbol id="system:decrease"/></IconButton>
      <IconButton aria-label={"Вернуть · " + (i < 0 ? "Договор" : numeral(level))} disabled={!used} onClick={() => change(i, -1)}><SystemSymbol id="system:increase"/></IconButton></span>
  </div>;
  if (!ordinary.some(Boolean) && !pact && !extra.some(Boolean)) return null;
  return <>
    <Button className={styles.bank} data-compact={compact} onClick={() => show(true)}>
      {pact && ordinary.some(Boolean) && <b>Общие</b>}
      {ordinary.map((max, i) => max > 0 && <SlotPrice key={i} mode="stock" compact={compact}
        slot={{source:"spell", level:i + 1, max, left:Math.max(0,max - (c.slotsUsed[i] ?? 0))}} />)}
      {extra.map((max, i) => max > 0 && <SlotPrice key={"extra" + i} mode="stock" compact={compact}
        slot={{source:"spell",level:i + 1,created:true,max,left:max}} />)}
      {pact && <span className={styles.pact}><SlotPrice mode="stock" compact={compact}
        slot={{source:"pact",level:pact.level,max:pact.count,left:pact.count - c.pactUsed}} /> · короткий отдых</span>}
      {!compact && <span className={styles.edit}>Изменить остаток</span>}
    </Button>
    {open && <MechanicCard kind="resource" mode="edit" open title="Ячейки" onClose={() => show(false)}>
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
      <p className="faint"><SystemSymbol id="system:moon" size={15}/> {sheet.slots.some(Boolean) && "Продолжительный отдых восстанавливает обычные ячейки."}
        {c.resourceEffects?.createdSlots?.some(Boolean) && " Созданные пропадают."}
        {sheet.pact && " Договор восстанавливается и после короткого отдыха."}</p>
      <ResourceHistory c={c} id="slots" />
    </MechanicCard>}
  </>;
}

export const preparedMark = <MechanicPrice value={{kind:"selected"}} />;
