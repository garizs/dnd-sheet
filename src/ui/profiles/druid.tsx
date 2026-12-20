import { DruidChoice, faces } from "./druidChoices";
import { replaceD20 } from "../roll";
import { Art, itemArt } from "../Art";
import type { AfterRollProps } from "./index";

export function AfterRoll({ c, sheet, roll, onBonus }: AfterRollProps) {
  const spirit = c.profiles?.divine?.spirit;
  const spell = roll.spellAfter;
  if (spirit && !spirit.enhanced && spell && !roll.followUp && roll.faces?.length &&
    (roll.damageType === "fire" || catalogFor(c).spells[spell.spellId]?.heal) &&
    sheet.features.some(k => k.feature.id === "wildfire-enhanced-bond") && !roll.applied?.includes("Усиленная связь")) {
    return <button className="secondary" onClick={() => {
      if (useStore.getState().lastRoll?.id !== roll.id) return;
      if (commit(c,sheet,"Усиленная связь","none",{},x => {
        const summoned = divineState(x).spirit;
        if (summoned) summoned.enhanced = true;
      })) onBonus(rollDie(8),"Усиленная связь");
    }}><Art art="feature:wildfire-enhanced-bond" size={28}/> Усиленная связь · +1к8</button>;
  }
  const stars = c.profiles?.divine?.stars;
  if (stars?.type !== "dragon" || !roll.face || roll.face >= 10) return null;
  if (roll.purpose !== "concentration" && !(roll.contextKind === "check" && (roll.ability === "int" || roll.ability === "wis"))) return null;
  return <button className="secondary" onClick={() => replaceD20(roll.id, 10, "Дракон")}>
    <Art art="feature:stars-starry-form" size={28}/>Дракон · заменить {roll.face} на 10
  </button>;
}

import { useState } from "react";
import { calc } from "@garizs/dnd-core/derive";
import { actsFor, catalogFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { body, druid, duration, moon, wild, type BeastAttack } from "../../rules/profiles/beast";
import { inventoryName } from "../../rules/derive";
import { divineState } from "../../rules/profiles/divineState";
import { formatDice, formatMod, parseDice, rollDie } from "../../rules/dice";
import { effectTime, healCharacter } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { ResourceBar, ResourcePrice } from "../Resources";
import { GameRow } from "../GameRow";
import { Sheet as Modal } from "../common";
import { useActInfo } from "../AbilityInfo";
import { rollCheck, rollDamage } from "../roll";
import { AbilityRow, ActionModal, commit, Confirm, reason, type Owner } from "./divineAction";
import { combatShape, regular, ShapePicker } from "./ShapePicker";
import type { ProfileActionProps } from "../abilityProfiles";

const levels = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
export function MoonHeal({ c, sheet, card, onClose, onInfo }: ProfileActionProps) {
  const [level, set] = useState(1);
  const [bonus, mark] = useState(false);
  const [slot, confirm] = useState(false);
  const [heal, enter] = useState<number>();
  const form = c.vitals?.form;
  const left = (sheet.slots[level - 1] ?? 0) - (c.slotsUsed[level - 1] ?? 0);
  const name = "Боевой дикий облик · лечение";
  const blocked = !form ? "Нужен дикий облик" : form.current === form.max ? "Хиты тела полны" : !bonus ? "Вручную отметьте ▲" : !slot ? "Выберите и отметьте ячейку" : null;
  function run() {
    if (!form || blocked) return;
    if (heal == null) {
      rollDamage(name, parseDice(level + "d8"), { art: "feature:" + card.key, damageType: "healing",
        onResult: r => enter(r.total), onInfo: () => onInfo(card) });
    } else if (commit(c, sheet, name + " · +" + heal, "none", {}, x => healCharacter(x, sheet, heal))) onClose();
  }
  return <ActionModal {...{ card, onClose, onInfo, name, blocked }} onAccept={run}
    button={heal == null ? "Бросить " + level + "к8" : "Внести " + heal + " хитов"}>
    <p>Вручную с мастером. Отметки меняют только выбранный счётчик.</p>
    <strong>{form?.name} · {form?.current}/{form?.max}</strong>
    <button disabled={!form || !!reason(c, sheet, "bonus")} onClick={() => {
      if (commit(c, sheet, name, "bonus", {})) mark(true);
    }}>{bonus ? "▲ Отмечено" : "Отметить только бонусное действие"}</button>
    <div className="divine-line">{sheet.slots.map((max, i) => !!max && <button key={i} aria-pressed={level === i + 1}
      onClick={() => set(i + 1)} disabled={slot || (c.slotsUsed[i] ?? 0) >= max}>{levels[i]}<small> {(max - (c.slotsUsed[i] ?? 0))}/{max}</small></button>)}</div>
    <button disabled={!form || !bonus || slot || !left} onClick={() => {
      if (commit(c, sheet, name + " · " + levels[level - 1], "none", {}, x => {
        x.slotsUsed[level - 1] = (x.slotsUsed[level - 1] ?? 0) + 1;
      })) confirm(true);
    }}>{slot ? "Ячейка " + levels[level - 1] + " отмечена" : "Отметить ячейку " + levels[level - 1] + " · " + left + " → " + (left - 1)}</button>
    {heal != null && form && <b>Хиты тела {form.current} → {Math.min(form.current + heal, form.max)}</b>}
  </ActionModal>;
}

const saveText = (a: BeastAttack) => a.dc ? "Цель бросает " + ({ str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", wis: "МДР" }[a.dc.ability] ?? a.dc.ability) +
  " против " + a.dc.value + (a.dc.prone ? " · при провале сбита с ног" : "") : "";
const damageText = (a: BeastAttack) => a.damage.map(e => formatDice(parseDice(e.dice))).join(" + ");
const attackArt = (a: BeastAttack) => "beastact:" + a.id;
export function BeastActions({ c, sheet, reaction }: Owner & { reaction?: boolean }) {
  const [pack, tactic] = useState(false);
  const [info, explain] = useState<BeastAttack>();
  const [open, edit] = useState<"heal" | "return" | "extend" | "shape">();
  const { showInfo, dialog } = useActInfo(c, sheet);
  const form = c.vitals?.form;
  const b = body(c);
  if (!form) return null;
  const cards = actCards(c, sheet, actsFor(c));
  const heal = cards.find(k => k.id === combatShape + "#1");
  const shape = cards.find(k => k.id === combatShape + "#0") ?? cards.find(k => regular(k.key));
  const close = () => edit(undefined);
  const type = reaction ? "reaction" : "action";
  const attacks = b?.attacks.filter(a => !reaction || !a.ranged && a.bonus != null) ?? [];
  const hunt = !!b?.pack && pack;
  const magical = moon(c) && (druid(c)?.level ?? 0) >= 6;
  const left = sheet.resources.find(r => r.id === wild);
  const extendLabel = left?.unlimited ? "Продлить без ограничений" : "Продлить за 1 использование";
  const cast = c.concentration && catalogFor(c).spells[c.concentration]?.name;
  const damage = (a: BeastAttack, crit: boolean) => {
    const hit = a.damage[0];
    if (!hit) {
      useStore.getState().notify({ text: saveText(a) || "Сверьте исход с мастером" });
      return;
    }
    rollDamage(a.name, parseDice(hit.dice), { damageType: hit.type, art: attackArt(a), crit,
      extraDamage: a.damage.slice(1).map(d => ({ type: d.type, label: a.name, expr: parseDice(d.dice) })),
      note: [saveText(a), magical ? "Магическая атака" : ""].filter(Boolean).join(" · "), onInfo: () => explain(a) });
  };
  const count = (a: BeastAttack) => !reaction && !c.turn?.outsideTurn && c.turn?.once?.["beast:" + a.id] || 0;
  function strike(a: BeastAttack) {
    const pay = () => commit(c, sheet, reaction ? "Атака по возможности · " + a.name : a.name, count(a) ? "none" : type, {}, x => {
      if (a.multi) {
        const t = x.turn ??= {};
        const once = t.once ??= {};
        for (const p of a.multi) {
          const attack = b?.attacks.find(item => item.name === p.name);
          if (attack) once["beast:" + attack.id] = p.n;
        }
      } else if (count(a) && x.turn?.once) x.turn.once["beast:" + a.id]--;
      if (!reaction && a.bonus != null && x.turn) x.turn.attacks = (x.turn.attacks ?? 0) + 1;
    });
    if (a.bonus == null) {
      if (pay() && !a.multi) damage(a, false);
      return;
    }
    rollCheck(a.name, calc([{ label: form!.name, value: a.bonus }]), {
      art: attackArt(a), beforeRoll: pay, onInfo: () => explain(a), context: { character: c, sheet, kind: "attack" },
      advantage: hunt ? "Тактика стаи" : undefined, note: a.reach + " фт · " + damageText(a),
      onHit: { label: damageText(a) || "Эффект", run: crit => damage(a, crit) }, onMiss: () => {},
    });
  }
  return <section className="divine-group divine-body">
    {!reaction && <div className="divine-head"><h2>Дикий облик</h2><ResourceBar c={c} sheet={sheet} id={wild} compact/></div>}
    {attacks.map((a, i) => {
      const blocked = reason(c, sheet, count(a) ? "none" : type);
      return <GameRow key={a.id + i} title={reaction ? "Атака по возможности" : a.name}
        art={attackArt(a)} onInfo={() => explain(a)} onTap={() => strike(a)} muted={!!blocked}
        detail={blocked || (a.multi ? a.multi.map(m => m.name + " ×" + m.n).join(" · ") :
          [reaction ? a.name : "", count(a) ? "Осталось " + count(a) : "", a.reach + " фт", damageText(a) || saveText(a)].filter(Boolean).join(" · "))}
        price={<>{reaction ? "◆" : count(a) ? "" : "●"} {a.bonus != null && "к20 " + formatMod(a.bonus)}</>}/>;
    })}

    {!reaction && !b && <p>Действия облика и перемещение согласуйте с мастером.</p>}
    {!reaction && shape && <>
      <AbilityRow c={c} sheet={sheet} card={shape} name="Вернуться" detail={c.name + " · " + c.hp.current + "/" + sheet.hpMax.value}
        price="▲" disabled={reason(c, sheet, "bonus")} onOpen={() => edit("return")}/>
      {heal && <AbilityRow c={c} sheet={sheet} card={heal} name="Лечение ячейкой" detail="1к8 за уровень ячейки"
        price={<>▲ <span className="divine-slot">■</span> I+</>}
        disabled={reason(c, sheet, "bonus") || (form.current === form.max ? "Хиты тела полны" : null)} onOpen={() => edit("heal")}/>}
      {open === "heal" && heal && <MoonHeal c={c} sheet={sheet} card={heal} onClose={close} onInfo={showInfo}/>}
      {open === "return" && <ActionModal card={shape} onClose={close} onInfo={showInfo} name="Вернуться" blocked={reason(c, sheet, "bonus")}
        button="Вернуться · ▲" onAccept={() => {
          if (commit(c, sheet, "Вернуться", "bonus", {}, x => { if (x.vitals) delete x.vitals.form; })) close();
        }}><p>{form.name} → {c.name} · {c.hp.current}/{sheet.hpMax.value}</p>
        {cast && <p>Концентрация сохраняется · {cast}</p>}
      </ActionModal>}
      <div className="divine-subline">{b?.pack && <Confirm checked={pack} toggle={tactic}>Тактика стаи</Confirm>}
      <details className="divine-small"><summary>Подробнее · {effectTime(form.remaining)}</summary>
        {b?.pack && <small>Тактика стаи действует, если дееспособный союзник в пределах 5 фт от цели.</small>}
        <div className="divine-stack">
          <span>КД {sheet.ac.value} · скорость {sheet.speed.value} фт · ТЕЛ {formatMod(sheet.saves.con.calc.value)}</span>
          {c.inventory.filter(it => it.equipped && it.baseId && catalogFor(c).equipment[it.baseId]?.weapon).map(it =>
            <span key={it.uid}>{inventoryName(it, catalogFor(c))} · Нужны руки</span>)}
          <button className="secondary" disabled={!!reason(c, sheet, "bonus") && !!reason(c, sheet, "action")} onClick={() => edit("shape")}>Сменить облик</button>
          <button disabled={!left?.unlimited && (!left || left.used >= left.max)}
            onClick={() => edit("extend")}>{extendLabel}</button>
        </div>
      </details></div>
      {open === "extend" && <ActionModal card={shape} onClose={close} onInfo={showInfo} name="Продлить облик"
        blocked={reason(c, sheet, "none", { [wild]: 1 })} button={extendLabel} onAccept={() => {
          if (commit(c, sheet, "Продлить · " + form.name, "none", { [wild]: 1 }, x => {
            if (x.vitals?.form) x.vitals.form.remaining += duration(x);
          })) close();
        }}><p>{effectTime(form.remaining)} → {effectTime(form.remaining + duration(c))} · Хиты тела сохраняются.</p></ActionModal>}
      {open === "shape" && <ShapePicker card={shape} c={c} sheet={sheet} onClose={close} onInfo={showInfo}/>}
    </>}
    {info && <Modal open title={info.name} art={attackArt(info)} onClose={() => explain(undefined)}>
      <p>{form.name} · {info.reach} фт {info.bonus != null && "· к20 " + formatMod(info.bonus)} · {damageText(info)}</p>
      <p>{saveText(info)}</p>
      {b?.pack && <p>Тактика стаи. Преимущество, если дееспособный союзник находится в 5 фт от цели.</p>}
      {magical && <p>Атака считается магической при преодолении сопротивления и иммунитета.</p>}
    </Modal>}
    {dialog}
  </section>;
}

export function DruidGroup({ c, sheet }: Owner) {
  const { showInfo, dialog } = useActInfo(c, sheet);
  const [open, edit] = useState(false);
  const [self, alter] = useState(false);
  if (!druid(c) || c.vitals?.form) return null;
  const cards = actCards(c, sheet, actsFor(c));
  const card = cards.find(k => k.id === combatShape + "#0") ?? cards.find(k => regular(k.key));
  if (!card) return null;
  const thousand = cards.find(k => k.key === faces);
  const secondary = moon(c) && !!reason(c, sheet, "bonus");
  const unavailable = reason(c, sheet, secondary ? "action" : card.economy, { [wild]: 1 });
  return <section className="divine-group">
    <div className="divine-head"><h2>Дикий облик</h2><ResourceBar c={c} sheet={sheet} id={wild} compact/></div>
    <AbilityRow c={c} sheet={sheet} card={card} name={secondary ? "Дикий облик" : moon(c) ? "Боевой дикий облик" : "Дикий облик"}
      detail={"До " + effectTime(duration(c))} disabled={unavailable}
      price={sheet.resources.some(r => r.id === wild && r.unlimited)
        ? <>{secondary || !moon(c) ? "●" : "▲"} <Art art="resource:wild-shape" size={18}/></>
        : secondary ? <>● <ResourcePrice c={c} sheet={sheet} id={wild}/></> : undefined}
      onOpen={() => edit(true)} />
    {thousand && <AbilityRow c={c} sheet={sheet} card={thousand}
      detail="Смена обличья · без ячейки" price="●" disabled={reason(c,sheet,"action")} onOpen={() => alter(true)}/>}
    {self && thousand && <DruidChoice c={c} sheet={sheet} card={thousand} onClose={() => alter(false)} onInfo={showInfo}/>}
    {c.inventory.filter(item => c.profiles?.divine?.ground?.includes(item.uid)).map(item => {
      const label = "Подобрать · " + inventoryName(item, catalogFor(c));
      const unavailable = reason(c, sheet, "free");
      return <GameRow key={item.uid} title={label} art={itemArt(item)}
        detail={unavailable || "На земле · надеть можно во «Вещах»"} muted={!!unavailable} onTap={() => {
          commit(c, sheet, label, "free", {}, x => {
            const d = x.profiles?.divine;
            if (d) d.ground = d.ground?.filter(uid => uid !== item.uid);
          }, ["В рюкзаке · не надето"]);
        }} />;
    })}
    {open && <ShapePicker c={c} sheet={sheet} card={card} onClose={() => edit(false)} onInfo={showInfo}/>}
    {dialog}
  </section>;
}
