import { ECO_ICON } from "../library/Economy";
import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { useState } from "react";
import { useStore } from "../../state/store";
import { duplicate, path, peace, twilight, voice, clericLevel } from "../../rules/profiles/cleric";
import { divineState, gameTime } from "../../rules/profiles/divineState";
import { add, dice, flat, formatDice } from "../../rules/dice";
import { effectTime, getSpellEffect, replaceTemp, setManualCondition } from "../../rules/vitals";
import { conditionById } from "../../data/catalog";
const conditionsById = (id:string) => conditionById[id]?.name ?? id;
import { rollDamage } from "../roll";
import { ApplyButton, EconomyMark, EffectsPreview, MechanicRow, MechanicCard, type EffectPart } from "../library/Mechanics";
import { RulesText } from "../common";
import { TempChoice } from "../VitalsEditor";
import { catalogFor } from "../../data/personal";
import { commit, reason, type Owner } from "./divineAction";

export function ClericStatus({ c, sheet }: Owner) {
  const [open, edit] = useState("");
  const [read, show] = useState("");
  const [valid, check] = useState(false);
  const [own, myself] = useState(true);
  const [name, set] = useState("");
  const [target, choose] = useState("");
  const [temp, ask] = useState<number>();
  const d = c.profiles?.divine;
  const copy = getSpellEffect(c, "feature:" + duplicate);
  if (!d && !copy) return null;
  const close = () => { edit(""); check(false); set(""); choose(""); ask(undefined); myself(true); };
  const symbol = (id: string) => "feature:" + id;
  const description = (id: string) => catalogFor(c).features[id];
  const level = clericLevel(c);
  const balmRoll = add(dice(2,6),flat(sheet.mods.wis));
  const temporaryRoll = add(dice(1,6),flat(level));
  const balm: EffectPart[] = [{kind:"heal",formula:formatDice(balmRoll)}];
  const temporary: EffectPart[] = [{kind:"temp",formula:formatDice(temporaryRoll)}];
  const inside = own ? c.name : name.trim();
  const twilightDone = d?.twilightTurn?.includes(inside);
  const applyTwilight = (replace: boolean, condition?: string) => {
    const title = "Сумеречное святилище";
    const lines = [inside + " · " + (condition ? "Снято состояние «" + conditionsById(condition) + "»" :
      replace ? "Временные хиты " + temp : "Прежние временные хиты сохранены")];
    if (commit(c, sheet, title, "none", {}, x => {
      if (own) {
        if (condition) setManualCondition(x, condition, false);
        else if (replace && temp) replaceTemp(x, temp);
      }
      (divineState(x).twilightTurn ??= []).push(inside);
    }, lines)) close();
  };
  const title = (id: string) => description(id)?.name.replace(/^Божественный канал:\s*/i,"") ?? "";
  return <>
    {!!(copy || d?.path || d?.twilight || d?.balm || d?.orders) && <div className="game-group">
      {copy && <MechanicRow kind="effect" title="Переместить копию" art={symbol(duplicate)}
        detail={[{kind:"range",text:"До 30 фт"},"Не дальше 120 фт от вас"]} price={{kind:"bonus",text:""}}
        reason={reason(c, sheet, "bonus")} onTap={() => edit(duplicate)} onInfo={() => show(duplicate)}/>}
      {d?.path && <MechanicRow kind="effect" title={title(path)} art={symbol(path)} detail={[{kind:"target",text:d.path.target},"первое попадание"]}
        onTap={() => edit(path)} onInfo={() => show(path)}/>}
      {d?.twilight && <MechanicRow kind="effect" title={title(twilight)} detail={["В конце хода",{kind:"range",text:"30 фт"},{kind:"duration",text:effectTime(d.twilight - gameTime(c))}]}
        art={symbol(twilight)} onTap={() => edit(twilight)} onInfo={() => show(twilight)}/>}
      {d?.balm && <MechanicRow kind="effect" title={title(peace)} effects={balm} detail={["Цель в 5 фт","получили " + d.balm.length]}
        art={symbol(peace)} onTap={() => edit(peace)} onInfo={() => show(peace)}/>}
      {d?.orders && <MechanicRow kind="effect" title={title(voice)} art={symbol(voice)} detail="Один союзник · его реакция"
        onTap={() => edit(voice)} onInfo={() => show(voice)}/>}
    </div>}
    {open && <MechanicCard kind="effect" mode="apply" effects={open===peace?balm:undefined} open title={title(open)} art={symbol(open)} onClose={close} onInfo={() => show(open)}>
      <div className="divine-stack">
        {open === duplicate && <>
          <CheckboxField labelClassName="vital-check" label="Видимое место в 30 фт, до 120 фт от меня" checked={valid} onCheckedChange={check}/>
          <ApplyButton aria-label={`Переместить копию · ${ECO_ICON.bonus}`} price={{kind:"bonus",text:""}} disabled={!valid || !!reason(c,sheet,"bonus")} onClick={() => {
            if (commit(c, sheet, "Переместить копию", "bonus", {})) close();
          }}>Переместить копию</ApplyButton>
        </>}
        {open === path && d?.path && <>
          <p>{d.path.target} · до конца {d.path.nextTurn ? "этого" : "следующего"} хода жреца</p>
          <ApplyButton onClick={() => {
            if (commit(c, sheet, title(path), "none", {}, x => { delete divineState(x).path; },
              [d.path!.target + " · уязвимость ко всему урону этой атаки"])) close();
          }}>Первое попадание</ApplyButton>
          <ApplyButton intent="secondary" onClick={close}>Промах · сохранить метку</ApplyButton>
        </>}
        {open === voice && d?.orders && <>
          {d.orders.length ? <label>Союзник<SelectField value={name} onValueChange={set}>
            <option value="">Выберите союзника</option>
            {d.orders.map(n => <option key={n}>{n}</option>)}
          </SelectField></label> : <TextField labelClassName="divine-target" maxLength={60} label="Союзник под действием заклинания" value={name} onValueChange={set}/>}
          <TextField labelClassName="divine-target" maxLength={60} label="Видимая жрецу цель атаки" value={target} onValueChange={choose}/>
          <CheckboxField labelClassName="vital-check" label={<>Союзник может потратить <EconomyMark kind="reaction"/></>} checked={valid} onCheckedChange={check}/>
          <ApplyButton disabled={!name.trim() || !target.trim() || !valid} onClick={() => {
            if (commit(c, sheet, title(voice), "none", {}, x => { delete divineState(x).orders; },
              [name.trim() + " · атака оружием за свою реакцию по цели «" + target.trim() + "»"])) close();
          }}>Отметить атаку союзника</ApplyButton>
          <ApplyButton intent="secondary" onClick={() => { useStore.getState().update(c.id,x => { delete divineState(x).orders; }); close(); }}>Отказаться от атаки</ApplyButton>
        </>}
        {open === peace && d?.balm && <>
          <TextField labelClassName="divine-target" maxLength={60} label="Цель в 5 фт" value={name} onValueChange={set}/>
          {!!d.balm.length && <p>Уже получили лечение · {d.balm.join(", ")}</p>}
          <ApplyButton aria-label="Бросить 2к6 + МДР" disabled={!name.trim() || d.balm.some(n => n.toLowerCase() === name.trim().toLowerCase())}
            onClick={() => rollDamage(title(peace), balmRoll, {
              art:symbol(peace), damageType:"healing", onInfo:() => show(peace),
              verdict:n => name.trim() + " · восстановить " + Math.max(n,1),
              onResult:r => {
                const restored = Math.max(1,r.total);
                commit(c, sheet, title(peace), "none", {}, x => { divineState(x).balm?.push(name.trim()); },
                  [name.trim() + " · вручную восстановить " + restored]);
                set("");
              },
            })}>Бросить лечение</ApplyButton>
          <ApplyButton intent="secondary" onClick={() => { useStore.getState().update(c.id,x => { delete divineState(x).balm; }); close(); }}>Завершить движение</ApplyButton>
        </>}
        {open === twilight && d?.twilight && <>
          <CheckboxField labelClassName="vital-check" label="Конец хода в пределах 30 фт" checked={valid} onCheckedChange={check}/>
          <CheckboxField labelClassName="vital-check" label="На себя" checked={own} onCheckedChange={myself}/>
          {!own && <TextField labelClassName="divine-target" maxLength={60} label="Получатель" value={name} onValueChange={set}/>}
          {twilightDone && <small>Уже выбран эффект в этот ход.</small>}
          <ApplyButton aria-label={"Временные хиты · "+temporary[0].formula} disabled={!inside || !valid || twilightDone || !!temp}
            onClick={() => rollDamage(title(twilight), temporaryRoll, {
              art:symbol(twilight), effectKind:"temp", onResult:r => ask(r.total), onInfo:() => show(twilight),
              verdict: total => total + " временных хитов",
            })}><EffectsPreview parts={temporary}/></ApplyButton>
          {["charmed","frightened"].map(id => <ApplyButton intent="secondary" key={id} disabled={!inside || !valid || twilightDone || !!temp ||
            own && !c.conditions.includes(id)} onClick={() => applyTwilight(false,id)}>Снять · {conditionsById(id)}</ApplyButton>)}
          {temp != null && (!own || !c.hp.temp) && <ApplyButton intent="secondary" onClick={() => applyTwilight(true)}>Выдать {temp} временных хитов</ApplyButton>}
          {temp != null && own && c.hp.temp > 0 && <TempChoice c={c} amount={temp} onClose={close} onChoose={applyTwilight}/>}
        </>}
      </div>
    </MechanicCard>}
    {read && <MechanicCard kind="effect" mode="read" open title={title(read)} art={symbol(read)} onClose={() => show("")}>
      <RulesText paras={description(read)?.desc}/>
    </MechanicCard>}
  </>;
}
