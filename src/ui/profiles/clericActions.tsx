import { ECO_ICON } from "../library/Economy";
import { SystemMessage } from "../library/Notice";
import { CheckboxField, NumericField, SelectField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState } from "react";
import { channel } from "../../rules/divineSpells";
import { catalogFor } from "../../data/personal";
import { allocation, channelCards, clericLevel, duplicate, emptyPatient, flare, knowledge, life, path, peace, recoverSlot, recovery,
  threshold, turn, twilight, type Patient } from "../../rules/profiles/cleric";
import { divineState, gameTime } from "../../rules/profiles/divineState";
import { healCharacter, markFeatureConcentration, markFeatureEffect } from "../../rules/vitals";
import { ResourceBar } from "../Resources";
import { RecoveryCell, SlotPrice, slotName } from "../Cost";
import { resourceSlotPools, slotKey } from "../../rules/resourcesSlot";
import { crText } from "../../rules/profiles/beast";
import type { ProfileActionProps } from "../abilityProfiles";
import { ActionModal, commit, reason, title } from "./divineAction";


export function TurnUndead(props: ProfileActionProps) {
  const { c, sheet, card, onClose } = props;
  const [targets, change] = useState<{ cr: number; saved: boolean }[]>([]);
  const max = threshold(clericLevel(c));
  const outcomes = targets.map(({ saved, cr }, i) => "Цель " + (i + 1) + " · ПО " + crText(cr) + " · " +
    (saved ? "Успех, без эффекта" : cr <= max ? "Уничтожена" : "Изгнана до минуты"));
  const name = title(card);
  const blocked = reason(c, sheet, "action", { [channel]: 1 });
  return <ActionModal {...props} detail={["Нежить",{kind:"range",text:"30 фт"},card.save && {kind:"save",ability:"МДР",dc:card.save.dc}]} blocked={blocked} button="Применить" actionLabel="Применить за 1 канал" onAccept={() => {
    const report = ["Нежить в 30 фт · МДР против " + card.save?.dc, ...outcomes];
    if (commit(c, sheet, name, "action", { [channel]: 1 }, undefined, report)) onClose();
  }}>
    <p>При провале цель изгнана на 1 минуту или до получения урона. {max >= 0 && "При ПО до " + crText(max) + " включительно уничтожена."}</p>
    {targets.map((t, i) => <div className="divine-stack" key={i}>
      <strong>{outcomes[i]}</strong>
      <div className="divine-line">
        <SelectField aria-label={"ПО цели " + (i + 1)} value={t.cr} onChange={e => change(targets.map((item, j) => i === j ? { ...t, cr: +e.target.value } : item))}>
          {[0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, n) => n + 1)].map(n => <option key={n} value={n}>ПО {crText(n)}</option>)}
        </SelectField>
        <Button onClick={() => change(targets.map((item, j) => i === j ? { ...t, saved: !item.saved } : item))}>{t.saved ? "Успех" : "Провал"}</Button>
        <Button onClick={() => change(targets.filter((_, j) => j !== i))}>Убрать</Button>
      </div>
    </div>)}
    <Button variant="secondary" onClick={() => change([...targets, { cr: 0.5, saved: false }])}>Добавить цель</Button>
    <small>Согласуйте спасброски и ПО каждой цели. Можно применить с ручным учётом результатов.</small>
  </ActionModal>;
}

function Preservation(props: ProfileActionProps) {
  const { c, sheet, card, onClose } = props;
  const [draft, edit] = useState([emptyPatient()]);
  const { rows, max, total, blocked } = allocation(c, sheet, draft);
  const problem = reason(c, sheet, "action", { [channel]: 1 }) || blocked;
  const accept = () => {
    const details = rows.filter(r => r.grant).map(r => r.name + " · " + r.current + " → " + (r.current + r.grant) + "/" + r.max);
    if (!problem && commit(c, sheet, title(card), "action", { [channel]: 1 }, x => {
      const self = rows.find(r => r.kind === "self");
      if (self?.grant) healCharacter(x, sheet, self.grant);
    }, details)) onClose();
  };
  return <ActionModal {...props} blocked={problem} onAccept={accept} button="Применить" actionLabel="Применить за 1 канал"
    status={"Распределено " + total + " из " + max} detail={["До "+max+" хитов",{kind:"range",text:"30 фт"}]}>
    <p>Каждой цели можно вернуть хиты до половины максимума. Сверьте хиты союзников и отметьте лечение у получателей.</p>
    {rows.map((row, i) => {
      const p = draft[i];
      const patch = (next: Partial<Patient>) => edit(draft.map((r, n) => i === n ? { ...p, ...next } : r));
      const self = row.kind === "self";
      return <div className="divine-stack divine-row" key={i}>
        <div className="divine-line">
          <SelectField aria-label={"Вид цели " + (i+1)} value={p.kind} onChange={e => patch({kind:e.target.value})}>
            <option value="ally">Союзник</option>
            <option value="self">Себе</option>
            <option value="undead">Нежить</option>
            <option value="construct">Конструкт</option>
          </SelectField>
          {rows.length > 1 && <Button variant="ghost" onClick={() => edit(draft.filter((_, n) => n !== i))}>Убрать</Button>}
        </div>
        {!self && <TextField labelClassName="divine-target" maxLength={60} label={"Цель " + (i+1)} value={p.name} onValueChange={name => patch({ name })}/>}
        <div className="divine-line">
          <label>Сейчас<NumericField aria-label={"Хиты " + (i+1)} inputMode="numeric" value={self ? row.current : p.hp}
            disabled={self} onChange={e => patch({ hp:e.target.value })}/></label>
          <label>Из<NumericField aria-label={"Максимум " + (i+1)} inputMode="numeric" value={self ? row.max : p.max}
            disabled={self} onChange={e => patch({ max:e.target.value })}/></label>
          <label>Прибавка<NumericField aria-label={"Прибавка " + (i+1)} inputMode="numeric" value={p.grant}
            aria-invalid={!!p.grant && !!row.error} onChange={e => patch({ grant:e.target.value })}/></label>
        </div>
        {row.valid && Number.isFinite(row.grant) && <span>{row.current} → {row.current + row.grant}/{row.max} · до +{row.cap}</span>}
        {row.error && p.grant && <SystemMessage as="small" role="alert">{row.error}</SystemMessage>}
      </div>;
    })}
    <Button variant="secondary" disabled={rows.length >= max} onClick={() => edit([...draft, emptyPatient()])}>Добавить цель</Button>
  </ActionModal>;
}

function Harness(props: ProfileActionProps) {
  const { c, sheet, card, onClose } = props;
  const [cell, select] = useState<{key:string; index:number}>();
  const pools = resourceSlotPools(c,sheet).filter(pool=>!pool.created);
  const chosen = pools.find(pool=>cell && cell.key===slotKey(pool) && cell.index>=pool.left && cell.index<pool.max);
  const levels = ["—", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
  const costs = { [channel]:1, [recovery]:1 };
  const blocked = reason(c, sheet, "bonus", costs) || (!chosen || !recoverSlot(c, sheet, chosen.level,chosen.source) ? "Выберите потраченную ячейку" : null);
  return <ActionModal {...props} blocked={blocked} button="Подтвердить восстановление" actionLabel={`Подтвердить восстановление · ${ECO_ICON.bonus}`} onAccept={() => {
    if (chosen && !blocked && commit(c, sheet, title(card), "bonus", costs, x => {
      if (chosen.source === "pact") x.pactUsed--;
      else x.slotsUsed[chosen.level-1]--;
    }, ["Возвращена ячейка " + slotName(chosen,true) + " · 1 канал и 1 применение"])) onClose();
  }}>
    <p>Коснитесь священного символа. Вручную выберите одну потраченную ячейку до {levels[Math.ceil(sheet.prof.value/2)]}.</p>
    <ResourceBar c={c} sheet={sheet} id={channel}/>
    <ResourceBar c={c} sheet={sheet} id={recovery}/>
    {pools.map(pool => <div key={slotKey(pool)} className="divine-line">
      <SlotPrice mode="cost" slot={pool} compact/>
      {Array.from({length:pool.max},(_,n) => {
        const used = n >= pool.left;
        return <RecoveryCell key={n} slot={pool} index={n} full={!used}
          reason={recoverSlot(c,sheet,pool.level,pool.source)?undefined:"Эту ячейку нельзя восстановить"}
          selected={cell?.key === slotKey(pool) && n === cell.index}
          onSelect={()=>select({key:slotKey(pool),index:n})}/>;
      })}
    </div>)}
  </ActionModal>;
}

export function ClericAction(props: ProfileActionProps) {
  if (props.card.key === turn) return <TurnUndead {...props}/>;
  if (props.card.key === life) return <Preservation {...props}/>;
  if (props.card.key === recovery) return <Harness {...props}/>;
  return <DomainAction {...props}/>;
}

function DomainAction(props: ProfileActionProps) {
  const { c, sheet, card, onClose } = props;
  const { key } = card;
  const [valid, check] = useState(false);
  const [immune, immunity] = useState(false);
  const [skill, select] = useState("");
  const [target, set] = useState("");
  const [granted, allow] = useState(false);
  const name = title(card);
  const costs = { [key === flare ? flare : channel]: 1 };
  const index = catalogFor(c).ref.skills;
  const subject = index.find(s => s.id === skill);
  const old = c.concentration;
  const needs = key !== knowledge;
  const targetName = target.trim();
  const blocked = reason(c, sheet, card.economy, costs) ??
    (needs && !valid ? "Подтвердите условия умения" :
      key === flare && immune ? "Цель невосприимчива к ослеплению" :
      key === knowledge && !subject ? "Выберите навык" :
      key === duplicate && old && !granted ? "Подтвердите смену концентрации" :
      key === path && !targetName ? "Укажите видимую цель" : null);
  const accept = () => {
    if (blocked || !channelCards.includes(key) && key !== flare) return;
    const lines: string[] = [];
    if (commit(c, sheet, name, card.economy, costs, x => {
      const d = divineState(x);
      if (key === knowledge && subject) {
        d.knowledge = subject.id;
        markFeatureEffect(x, key, name, 600, subject.name);
      }
      if (key === duplicate) markFeatureConcentration(x, key, name, 60, "Копия · до 120 фт");
      if (key === path) d.path = { target: targetName };
      if (key === twilight) d.twilight = gameTime(x) + 60;
      if (key === peace) d.balm = [];
      if (key === flare) lines.push("Помеха на бросок атаки · до объявления исхода");
    }, lines)) onClose();
  };
  return <ActionModal {...props} blocked={blocked} onAccept={accept} button={key===flare?"Создать помеху":"Применить"} actionLabel={key===flare?`Создать помеху · ${ECO_ICON.reaction}`:"Применить за 1 канал"}>
    <p>{card.summary}</p>
    {key === knowledge && <label>Навык на 10 минут
      <SelectField value={skill} onValueChange={select}>
        <option value="">Выберите навык</option>
        {index.map(s => {
          const proficient = ["prof","expert"].includes(sheet.skills[s.id].prof);
          return <option key={s.id} value={s.id} disabled={proficient}>{s.name}{proficient ? " · уже есть владение" : ""}</option>;
        })}
      </SelectField>
    </label>}
    {key === duplicate && old && <CheckboxField labelClassName="vital-check" label={<>
      Прервать концентрацию · {catalogFor(c).spells[old]?.name ?? "Прежний эффект"}
    </>} checked={granted} onCheckedChange={allow}/>}
    {key === path && <TextField labelClassName="divine-target" maxLength={60} label="Видимая цель" value={target} onValueChange={set}/>}
    {key === flare && <CheckboxField labelClassName="vital-check" label="Есть иммунитет к ослеплению" checked={immune} onCheckedChange={immunity}/>}
    {needs && <CheckboxField labelClassName="vital-check" label={<>
      {key === duplicate ? "Видимое свободное место в 30 фт" :
       key === path ? "Цель видна в 30 фт" :
       key === flare ? "Видимая атака в 30 фт · исход неизвестен" :
       key === twilight ? "Показываю священный символ" :
       "Двигаюсь до " + sheet.speed.value + " фт без провоцированных атак"}
    </>} checked={valid} onCheckedChange={check}/>}
  </ActionModal>;
}
