import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { harvestSource, type ArcanaState } from "../../rules/profiles/arcana";
import { arcana, bladeSong, knowsFeature, stone } from "../../rules/profiles/caster";
import { availableStone, deflect, endBladeSong, gaze, transpose, useWizardFeature, wizardReason } from "../../rules/profiles/wizard";
import { harvest } from "../../rules/profiles/arcaneSpells";
import { useStore } from "../../state/store";
import type { AfterRollProps } from "../AfterRollAbilities";
import { ApplyButton, Facts, MechanicCard, MechanicRow, SaveDC, type Fact, type Price } from "../library/Mechanics";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import type { Hero } from "../tabs/SpellView";
import styles from "../tabs/Spells.module.css";

function Action({ c, sheet, card, onInfo, onClose }: ProfileActionProps) {
  const key = card.key;
  const profile = c.profiles?.arcana;
  const [target, edit] = useState(profile?.gaze ?? "");
  const [success, saved] = useState(false);
  const [checked, check] = useState(false);
  const [err, report] = useState("");
  const why = wizardReason(c, sheet, key);
  const dc = sheet.casting.find(r => r.classId === "wizard")?.dc.value;
  const old = !profile?.gaze && profile?.gazeUsed?.some(t => t.toLowerCase() === target.trim().toLowerCase());
  const title = key === deflect ? "КД " + sheet.ac.value + " → " + (sheet.ac.value + 2) + " на эту атаку" :
    key === bladeSong ? "Начать песнь" : key === transpose ? "Переместиться" :
    profile?.gaze ? "Продлить взгляд" : "Применить взгляд";
  const prices: Price[] = [key === deflect ? {kind:"reaction",text:"Реакция"} :
    key === bladeSong ? {kind:"bonus",text:"Бонусное действие"} : {kind:"action",text:"Действие"}];
  if (key === bladeSong || key === transpose) prices.push({kind:"resource",id:key,c,sheet});
  const apply = () => {
    if (why) return;
    let fail: string | null = "Герой недоступен.";
    useStore.getState().update(c.id, x => {
      fail = useWizardFeature(x, sheet, key, { target, success, attack: true });
    }, [card.name, target, key === gaze && (success ? "Успех МДР" : "Скорость 0")].filter(Boolean).join(" · "));
    if (fail) report(fail);
    else onClose();
  };
  return <MechanicCard open kind="ability" mode={why ? "blocked" : "apply"} price={{kind:"all",prices}} onClose={onClose} title={card.name} art={"feature:" + key} footer={
    <ApplyButton disabled={!!why || key === gaze && (!checked || !target.trim() || !!old) ||
      key === transpose && !checked} onClick={apply}>{title}</ApplyButton>}>
    <div className="aa-form">
      {key === gaze && <>
        <label>Видимая цель в 5 фт<TextField aria-label="Цель взгляда" maxLength={90} value={target} disabled={!!profile?.gaze} onValueChange={edit} /></label>
        <label><CheckboxField checked={checked} onCheckedChange={check} /> Видит или слышит меня</label>
        {old && <span className="aa-reason">Эта цель недоступна до продолжительного отдыха</span>}
        {!profile?.gaze && <div className={styles.choices}>
          {dc != null && <SaveDC full ability="МДР" dc={dc} />}
          <Button pressed={!success} onClick={() => saved(false)}>Провал</Button>
          <Button pressed={success} onClick={() => saved(true)}>Успех</Button>
        </div>}
        {!success && <p>Скорость 0 и недееспособность до конца вашего следующего хода. Полученный целью урон завершает эффект.</p>}
      </>}
      {key === transpose && <label><CheckboxField checked={checked} onCheckedChange={check}/> Видимое свободное место в пределах 30 фт либо обмен с согласной Маленькой или Средней целью</label>}
      {key === deflect && <p>После попадания · +2 КД только против этой атаки. До конца следующего хода доступны только заговоры.</p>}
      {key === bladeSong && <p><Facts items={[{kind:"duration",text:"1 минута"},{kind:"armor",text:"КД " + sheet.ac.value + " → " + (sheet.ac.value + Math.max(1, sheet.mods.int))},{kind:"speed",text:"Скорость +10 фт"}]} /> Оружие в двух руках завершит песнь.</p>}
      {(why || err) && <p className="aa-reason">{why || err}</p>}
      <Button variant="ghost" onClick={() => onInfo(card)}>Правило умения</Button>
    </div>
  </MechanicCard>;
}

function AfterRoll({ c, sheet, kind, total, onBonus, applied }: AfterRollProps) {
  const [open, show] = useState(false);
  if (kind !== "save" || !knowsFeature(sheet, deflect)) return null;
  const name = "Магическое отражение";
  const reason = wizardReason(c, sheet, deflect);
  return <>
    <MechanicRow kind="ability" size={32} art={"feature:" + deflect} title={name} reason={reason}
      price={{kind:"reaction",text:""}} effects={[{formula:"+4",kind:"other",label:"к спасброску",conditional:true}]} detail="При провале" onTap={() => show(!open)} />
    {open && <div className="aa-form">
      <span>До конца следующего хода доступны только заговоры.</span>
      <ApplyButton intent="secondary" disabled={!!reason || applied?.includes(name)} onClick={() => {
        let paid = false;
        useStore.getState().update(c.id, x => { paid = !useWizardFeature(x, sheet, deflect); }, name);
        if (paid) { onBonus(4, name); show(false); }
      }}>Подтвердить провал · {total} + 4 → {total + 4}</ApplyButton>
    </div>}
  </>;
}

function stoneProperty(key: NonNullable<ArcanaState["stone"]>): Fact {
  const text = availableStone[key];
  if (key === "speed" || key === "darkvision") return {kind:key === "speed" ? "speed" : "range",text};
  return key === "con" ? {kind:"proficiency",text} : {kind:"damageType",type:key,text};
}

function Stone({ c, sheet }: Hero) {
  const [open, show] = useState(false);
  const current = c.profiles?.arcana;
  const [value, select] = useState<NonNullable<ArcanaState["stone"]>>(current?.stone ?? "con");
  const update = useStore(s => s.update);
  return <>
    <MechanicRow kind="ability" art={"feature:" + stone} title="Камень преобразования"
      detail={current?.stone ? [stoneProperty(current.stone),current.stoneHeld ? "при себе" : "у союзника"] : ["Создание",{kind:"time",text:"8 часов"}]} onTap={() => show(true)}/>
    {open && <MechanicCard kind="ability" mode="choose" detail={stoneProperty(value)} price={{kind:"time",text:"8 часов"}} open onClose={() => show(false)} title="Камень преобразования" art={"feature:" + stone}
      footer={<ApplyButton onClick={() => {
        update(c.id, x => { useWizardFeature(x, sheet, stone, { stone: value }); }, "Создан камень · " + availableStone[value]);
        show(false);
      }}>Создать за 8 часов</ApplyButton>}>
      <div className="aa-form"><label>Свойство камня
        <SelectField value={value} onChange={e => select(e.target.value as typeof value)}>
          {Object.entries(availableStone).map(([id,t]) => <option key={id} value={id}>{t}</option>)}
        </SelectField>
      </label>
      {current?.stone && <>
        <span>Новый камень лишит свойств прежний.</span>
        <ApplyButton intent="secondary" onClick={() => {
          update(c.id, x => { arcana(x).stoneHeld = !current.stoneHeld; }, "Камень · " + (current.stoneHeld ? "Передан" : "Получен"));
          show(false);
        }}>{current.stoneHeld ? "Передать союзнику" : "Взять камень"}</ApplyButton>
      </>}
      </div>
    </MechanicCard>}
  </>;
}

function Harvest({ c, sheet }: Hero) {
  const [open, show] = useState(false);
  const [living, choose] = useState(false);
  const last = harvestSource(c);
  const spell = last && catalogFor(c).spells[last.spellId];
  if (!last || !spell) return null;
  const amount = last.slot * (spell.school === "necromancy" ? 3 : 2);
  const reason = wizardReason(c, sheet, harvest);
  const effects = [{kind:"heal" as const,formula:String(amount),conditional:true}];
  return <>
    <MechanicRow kind="ability" art={"feature:" + harvest} title="Мрачная жатва" detail={spell.name} reason={reason} effects={effects} onTap={() => show(true)} />
    {open && <MechanicCard kind="ability" mode={reason ? "blocked" : "apply"} effects={effects} open onClose={() => show(false)} title="Мрачная жатва" art={"feature:" + harvest}
      footer={<ApplyButton disabled={!!reason || !living} onClick={() => {
        useStore.getState().update(c.id, x => { useWizardFeature(x, sheet, harvest, { defeated: living }); }, "Мрачная жатва · " + spell.name);
        show(false);
      }}>Восстановить хиты · {c.hp.current} → {Math.min(c.hp.current + amount, sheet.hpMax.value)}</ApplyButton>}>
      <p>{reason ?? spell.name + " · " + last.slot + " × " + amount / last.slot + " = " + amount}</p>
      <label><CheckboxField checked={living} onCheckedChange={choose}/> Заклинание убило живое существо. Нежить и конструкты исключены.</label>
    </MechanicCard>}
  </>;
}

export default {
  classId: "wizard",
  handles: card => [gaze, transpose, bladeSong, deflect].includes(card.key),
  reason: (card, c, sheet) => wizardReason(c, sheet, card.key),
  row: (entry,c) => entry.key === gaze && c.profiles?.arcana?.gaze ? { detail: "Продлить · " + c.profiles.arcana.gaze } : undefined,
  Action,
  Section({ c, sheet, group }) {
    const a = c.profiles?.arcana;
    if (group === "features" && knowsFeature(sheet, stone)) return <Stone c={c} sheet={sheet}/>;
    if (group !== "action") return null;
    return <>
      {a?.deflection && <p>Магическое отражение · только заговоры до конца {a.deflection === "current" ? "следующего" : "этого"} хода.</p>}
      {a?.aftermath && knowsFeature(sheet, harvest) && <Harvest c={c} sheet={sheet}/>}
      {a?.gaze && <MechanicRow kind="effect" placement="status" art={"feature:" + gaze} title={"Взгляд · " + a.gaze} detail={[{kind:"speed",text:"Скорость 0"},"Недееспособность"]}
        control={<ApplyButton intent="secondary" onClick={() => useStore.getState().update(c.id, x => { delete arcana(x).gaze; }, "Гипнотический взгляд завершён")}>Урон · завершить</ApplyButton>} />}
      {c.toggles.bladesong && <ApplyButton intent="secondary" onClick={() => useStore.getState().update(c.id, endBladeSong, "Песнь клинка завершена")}>Завершить песнь</ApplyButton>}
    </>;
  },
  AfterRoll,
} satisfies AbilityProfile;
