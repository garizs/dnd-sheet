import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { ArcanaState } from "../../rules/profiles/arcana";
import { arcana, bladeSong, knowsFeature, stone } from "../../rules/profiles/caster";
import { availableStone, deflect, endBladeSong, gaze, transpose, useWizardFeature, wizardReason } from "../../rules/profiles/wizard";
import { harvest } from "../../rules/profiles/arcaneSpells";
import { useStore } from "../../state/store";
import type { AfterRollProps } from "../AfterRollAbilities";
import { GameRow } from "../GameRow";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { Sheet as Modal } from "../common";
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
  const title = key === deflect ? "◆ КД " + sheet.ac.value + " → " + (sheet.ac.value + 2) + " на эту атаку" :
    key === bladeSong ? "▲ Начать песнь · 1 применение" : key === transpose ? "● Переместиться" :
    profile?.gaze ? "● Продлить взгляд" : "● Применить взгляд";
  const apply = () => {
    if (why) return;
    let fail: string | null = "Герой недоступен.";
    useStore.getState().update(c.id, x => {
      fail = useWizardFeature(x, sheet, key, { target, success, attack: true });
    }, [card.name, target, key === gaze && (success ? "Успех МДР" : "Скорость 0")].filter(Boolean).join(" · "));
    if (fail) report(fail);
    else onClose();
  };
  return <Modal open onClose={onClose} title={card.name} art={"feature:" + key} footer={
    <button className="primary" disabled={!!why || key === gaze && (!checked || !target.trim() || !!old) ||
      key === transpose && !checked} onClick={apply}>{title}</button>}>
    <div className="aa-form">
      {key === gaze && <>
        <label>Видимая цель в 5 фт<input aria-label="Цель взгляда" maxLength={90} value={target} disabled={!!profile?.gaze} onChange={e => edit(e.target.value)} /></label>
        <label><input type="checkbox" checked={checked} onChange={e => check(e.target.checked)} /> Видит или слышит меня</label>
        {old && <span className="aa-reason">Эта цель недоступна до продолжительного отдыха</span>}
        {!profile?.gaze && <div className={styles.choices}>
          <b>Спасбросок цели МДР · Сл {dc}</b>
          <button aria-pressed={!success} onClick={() => saved(false)}>Провал</button>
          <button aria-pressed={success} onClick={() => saved(true)}>Успех</button>
        </div>}
        {!success && <p>Скорость 0 и недееспособность до конца вашего следующего хода. Полученный целью урон завершает эффект.</p>}
      </>}
      {key === transpose && <label><input type="checkbox" checked={checked} onChange={e => check(e.target.checked)}/> Видимое свободное место в пределах 30 фт либо обмен с согласной Маленькой или Средней целью</label>}
      {key === deflect && <p>После попадания · +2 КД только против этой атаки. До конца следующего хода доступны только заговоры.</p>}
      {key === bladeSong && <p>1 минута · КД {sheet.ac.value} → {sheet.ac.value + Math.max(1, sheet.mods.int)} · скорость +10 фт. Оружие в двух руках завершит песнь.</p>}
      {(why || err) && <p className="aa-reason">{why || err}</p>}
      <button className="ghost" onClick={() => onInfo(card)}>Правило умения</button>
    </div>
  </Modal>;
}

function AfterRoll({ c, sheet, kind, total, onBonus, applied }: AfterRollProps) {
  const [open, show] = useState(false);
  if (kind !== "save" || !knowsFeature(sheet, deflect)) return null;
  const name = "Магическое отражение";
  const reason = wizardReason(c, sheet, deflect);
  return <>
    <GameRow size={32} art={"feature:" + deflect} title={name} detail={reason ?? "При провале · ◆ +4 к спасброску"}
      muted={!!reason} onTap={() => show(!open)} />
    {open && <div className="aa-form">
      <span>До конца следующего хода доступны только заговоры.</span>
      <button disabled={!!reason || applied?.includes(name)} onClick={() => {
        let paid = false;
        useStore.getState().update(c.id, x => { paid = !useWizardFeature(x, sheet, deflect); }, name);
        if (paid) { onBonus(4, name); show(false); }
      }}>Подтвердить провал · {total} + 4 → {total + 4}</button>
    </div>}
  </>;
}

function Stone({ c, sheet }: Hero) {
  const [open, show] = useState(false);
  const current = c.profiles?.arcana;
  const [value, select] = useState<NonNullable<ArcanaState["stone"]>>(current?.stone ?? "con");
  const update = useStore(s => s.update);
  return <>
    <GameRow art={"feature:" + stone} title="Камень преобразования"
      detail={current?.stone ? availableStone[current.stone] + (current.stoneHeld ? " · при себе" : " · у союзника") : "Создание · 8 часов"} onTap={() => show(true)}/>
    {open && <Modal open onClose={() => show(false)} title="Камень преобразования" art={"feature:" + stone}
      footer={<button className="primary" onClick={() => {
        update(c.id, x => { useWizardFeature(x, sheet, stone, { stone: value }); }, "Создан камень · " + availableStone[value]);
        show(false);
      }}>Создать за 8 часов</button>}>
      <div className="aa-form"><label>Свойство камня
        <select value={value} onChange={e => select(e.target.value as typeof value)}>
          {Object.entries(availableStone).map(([id,t]) => <option key={id} value={id}>{t}</option>)}
        </select>
      </label>
      {current?.stone && <>
        <span>Новый камень лишит свойств прежний.</span>
        <button className="secondary" onClick={() => {
          update(c.id, x => { arcana(x).stoneHeld = !current.stoneHeld; }, "Камень · " + (current.stoneHeld ? "Передан" : "Получен"));
          show(false);
        }}>{current.stoneHeld ? "Передать союзнику" : "Взять камень"}</button>
      </>}
      </div>
    </Modal>}
  </>;
}

function Harvest({ c, sheet }: Hero) {
  const [open, show] = useState(false);
  const [living, choose] = useState(false);
  const last = c.profiles?.arcana?.aftermath;
  const spell = last && catalogFor(c).spells[last.spellId];
  if (!last || !spell) return null;
  const amount = last.slot * (spell.school === "necromancy" ? 3 : 2);
  const reason = wizardReason(c, sheet, harvest);
  return <>
    <GameRow art={"feature:" + harvest} title="Мрачная жатва" detail={reason || spell.name + " · лечение " + amount} muted={!!reason} onTap={() => show(true)} />
    {open && <Modal open onClose={() => show(false)} title="Мрачная жатва" art={"feature:" + harvest}
      footer={<button className="primary" disabled={!!reason || !living} onClick={() => {
        useStore.getState().update(c.id, x => { useWizardFeature(x, sheet, harvest, { defeated: living }); }, "Мрачная жатва · " + spell.name);
        show(false);
      }}>Восстановить хиты · {c.hp.current} → {Math.min(c.hp.current + amount, sheet.hpMax.value)}</button>}>
      <p>{reason ?? spell.name + " · " + last.slot + " × " + amount / last.slot + " = " + amount}</p>
      <label><input type="checkbox" checked={living} onChange={e => choose(e.target.checked)}/> Заклинание убило живое существо. Нежить и конструкты исключены.</label>
    </Modal>}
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
      {a?.gaze && <GameRow art={"feature:" + gaze} title={"Взгляд · " + a.gaze} detail="Скорость 0 · недееспособность"
        control={<button onClick={() => useStore.getState().update(c.id, x => { delete arcana(x).gaze; }, "Гипнотический взгляд завершён")}>Урон · завершить</button>} />}
      {c.toggles.bladesong && <button className="ghost" onClick={() => useStore.getState().update(c.id, endBladeSong, "Песнь клинка завершена")}>Завершить песнь</button>}
    </>;
  },
  AfterRoll,
} satisfies AbilityProfile;
