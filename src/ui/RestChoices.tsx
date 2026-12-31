import { no } from "@garizs/dnd-core/refusals";
import { stockPrice, resourceArt } from "../rules/resourceView";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { Counter, SelectField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { useState } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { formatMod } from "../rules/dice";
import { recoveryRule } from "@garizs/dnd-core/data/restActs";
import { recoveredSlot } from "@garizs/dnd-core/rest";
import { diceCount, diceLimit, recoveries, slotsCost, type RestPlan } from "../rules/rest";
import { Art } from "@garizs/dnd-ui/Art";
import { Balance, RecoveryCell, SlotPrice } from "@garizs/dnd-ui/Cost";
import { MechanicRow, EffectsPreview, Die } from "@garizs/dnd-ui/Mechanics";

export const levels = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
interface Props { c: Character; sheet: Sheet; d: RestPlan; set: (d: RestPlan) => void }

export function ChooseSlots({ c, sheet, d, set, table }: Props & { table?: boolean }) {
  const [checked, select] = useState<number[][]>([]);
  const options = recoveries(c, sheet);
  const source = options.find(r => r.id === d.source);
  if (!source) return null;
  const total = slotsCost(d.slots);
  const day = recoveryRule(source.id)?.perDay;
  const left = source.limit - total;
  function toggle(i: number, j: number, selected: number[]) {
    const slots = d.slots.slice();
    const next = selected.includes(j) ? selected.filter(n => n !== j) : [...selected, j];
    slots[i] = next.length;
    const updated = checked.slice();
    updated[i] = next;
    select(updated);
    set({ ...d, slots });
  }
  return <div className="rest-recover">
    {options.length > 1 && <div className="rest-modes">
      {options.map(opt => <Button key={opt.id} onClick={() => { select([]); set({ ...d, source: opt.id, slots: d.slots.map(() => 0) }); }}
        pressed={source.id === opt.id}>{opt.name}</Button>)}
    </div>}
    <div className="rest-header">
      <Art art={"feature:" + source.id.replace(/^act:/, "")} size={46} />
      <div><h3>{source.name}</h3><small>{day ? "Раз в день" : "Раз до долгого отдыха"} в конце короткого отдыха</small></div>
    </div>
    {source.used ? <p>{day && !table ? no.today : no.longRest}</p> : <>
      <div className="rest-between"><b>Сумма уровней</b><b>{total} из {source.limit}</b></div>
      <div className="rest-meter">{Array.from({ length: source.limit }, (_, i) => <i key={i} data-paid={i < total}/>)}</div>
      {sheet.slots.slice(0, recoveredSlot).map((max, i) => {
        const available = max - (c.resourceEffects?.createdSlots?.[i] ?? 0);
        if (available <= 0) return null;
        const spent = c.slotsUsed[i] ?? 0;
        const selected = (checked[i] ?? []).filter(j => j < spent).slice(0, d.slots[i]);
        for (let j = 0; selected.length < d.slots[i] && j < spent; j++) if (!selected.includes(j)) selected.push(j);
        return <div className="rest-slots" key={i}>
          <b>{levels[i]} уровень</b>
          <div>
            {Array.from({ length: available }, (_, j) => {
              const full = j >= spent;
              const paid = selected.includes(j);
              const over = !paid && i + 1 > left;
              return <RecoveryCell key={j} slot={{source:"spell",level:i+1}} index={j} full={full}
                selected={paid} reason={over ? "Не хватает уровней" : undefined} onSelect={()=>toggle(i,j,selected)}/>;
            })}
          </div>
        </div>;
      })}
      <p className="rest-note">{left ? "Выбирайте пустые ячейки. Осталось уровней — " + left + "." : "Достигнут предел. Для замены снимите одну отметку."}</p>
    </>}
    <Disclosure>
      <DisclosureSummary><SystemSymbol id="system:info-circle" size={17}/>Как считается предел</DisclosureSummary>
      <p>Половина уровня {day ? "волшебника" : "друида"} с округлением вверх. Каждая потраченная ячейка I–V стоит столько, каков её уровень. Даже одна отметка расходует применение целиком.</p>
    </Disclosure>
  </div>;
}

export function ShortDice({ c, sheet, d, set }: Props) {
  const bard = sheet.songDie ?? 0;
  return <Disclosure className="rest-healing">
    <DisclosureSummary><SystemSymbol id="system:heart" size={17}/>Восстановить хиты{d.firstDie && <> · <Die die={d.firstDie}/></>}</DisclosureSummary>
    <p>{c.vitals?.form ? <>{c.vitals.form.name} · <Balance left={c.vitals.form.current} max={c.vitals.form.max}/></>
      : <Balance left={c.hp.current} max={sheet.hpMax.value}/>} · Бросок после завершения отдыха. Каждая кость расходуется отдельно.</p>
    {sheet.hitDice.map(h => <Button key={h.die} className="rest-die" disabled={!c.hp.current || h.total <= h.used}
      pressed={d.firstDie === h.die} onClick={() => set({ ...d, firstDie: d.firstDie === h.die ? undefined : h.die })}>
      <EffectsPreview parts={[{kind:"heal", formula:"к" + h.die + " " + formatMod(sheet.mods.con) + " ТЕЛ"}]}/>
      <strong><Balance left={h.total-h.used} max={h.total}/></strong>
    </Button>)}
    <label className="rest-between">Песнь отдыха
      <SelectField value={d.song ?? 0} onChange={e => set({ ...d, song: Number(e.target.value) })}>
        <option value={0}>Нет</option>
        {[6, 8, 10, 12].map(n => <option key={n} value={n}>к{n} · {bard === n ? "вы или союзник" : "союзник"}</option>)}
      </SelectField>
    </label>
    {d.song ? <small>Если вы слышали выступление, один раз при первой Кости Хитов прибавьте к{d.song}.</small> : null}
  </Disclosure>;
}

export function LongDice({ sheet, d, set }: Props) {
  const used = sheet.hitDice.filter(h => h.used);
  if (!used.length) return null;
  const left = diceLimit(sheet) - diceCount(d);
  return <div className="rest-regain">
    <div className="rest-between"><h3>Кости Хитов</h3><b>{diceCount(d)} из {diceLimit(sheet)}</b></div>
    {used.map(h => {
      const n = d.regain[h.die] ?? 0;
      const now = h.total - h.used;
      return <div key={h.die} className="rest-between">
        <div className="rest-dice-title">
          <div><b><Die die={h.die} size={30}/></b><small><Balance left={now} max={h.total} delta={n}/></small></div>
        </div>
        <Counter label={"Восстановить к" + h.die} value={n} max={Math.min(h.used, n + left)} onChange={v => set({ ...d, regain: { ...d.regain, [h.die]: v } })} />
      </div>;
    })}
    <Disclosure>
      <DisclosureSummary><SystemSymbol id="system:info-circle" size={17}/>Как считается предел</DisclosureSummary>
      <p>Половина уровня героя с округлением вниз, минимум одна кость. Общий для всех классов.</p>
    </Disclosure>
  </div>;
}

export function RestChanges({ c, sheet, next, after, long, final = false }: {
  c: Character; sheet: Sheet; next: Character; after: Sheet; long: boolean; final?: boolean;
}) {
  const changes = sheet.resources.filter(r => r.used && !r.unlimited);
  const rows = changes.flatMap(r => {
    const to = after.resources.find(row => row.id === r.id);
    const rule = recoveryRule(r.id);
    if (!to || (!long && rule?.perDay) || ((final || !long) && to.used >= r.used)) return [];
    const when = rule?.perDay ? "Со сменой игрового дня" : rule?.meditation ? `Медитация от ${rule.meditation} минут` :
      r.reset === "long" ? "Долгий отдых" : "Короткий отдых";
    return [{id:r.id, name:r.name, die:r.die?.replace("d","к"), when, left:r.max-r.used, max:r.max, next:to.max-to.used}];
  });
  const slots = sheet.slots.flatMap((max, i) => {
    const real = max - (c.resourceEffects?.createdSlots?.[i] ?? 0);
    if (!real || !c.slotsUsed[i] || (!long && next.slotsUsed[i] === c.slotsUsed[i])) return [];
    return [{level:i+1, left:real-c.slotsUsed[i], max:real, delta:c.slotsUsed[i]-next.slotsUsed[i]}];
  });
  return <div className="rest-changes">
    {long && <div className="rest-between"><b>Хиты</b><strong>{c.hp.current}/{sheet.hpMax.value} → {next.hp.current}/{after.hpMax.value}</strong></div>}
    {!!c.exhaustion && long && <div className="rest-between"><span>Истощение</span><strong>{c.exhaustion} → {next.exhaustion}</strong></div>}
    {sheet.pact && c.pactUsed > 0 && <div className="rest-counter">
      <div><SlotPrice mode="cost" slot={{source:"pact",level:sheet.pact.level}}/><small>Короткий отдых</small></div>
      <strong><Balance left={sheet.pact.count-c.pactUsed} max={sheet.pact.count} delta={c.pactUsed-next.pactUsed}/></strong>
    </div>}
    {rows.map(r => <MechanicRow key={r.id} kind="resource" className="rest-counter"
      art={resourceArt(r.id,c,sheet)} size={32} title={r.name} detail={r.when}
      price={stockPrice({compact:true, id:r.id, c, sheet, left:r.left, max:r.max, delta:r.next-r.left, die:r.die})}/>)}
    {slots.length > 0 && (long || final || !recoveries(c, sheet).length) &&
      <div className="rest-counter">
        <div><b>Обычные ячейки</b>
          {slots.map(slot=><small className="rest-recovered" key={slot.level}>
            <SlotPrice slot={{source:"spell",level:slot.level}} mode="cost" compact/>
            <Balance {...slot}/>
          </small>)}
        </div>
      </div>}
  </div>;
}
