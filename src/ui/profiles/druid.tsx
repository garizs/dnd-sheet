import { CheckboxField } from "../library/Fields";
import { ECO_ICON } from "../library/Economy";
import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { Button } from "../library/Button";
import { DruidChoice, faces } from "./druidChoices";
import { replaceD20 } from "../roll";
import { itemArt } from "../Art";
import type { AfterRollProps } from "./index";

export function AfterRoll({ c, sheet, roll, onBonus }: AfterRollProps) {
  const spirit = c.profiles?.divine?.spirit;
  const spell = roll.spellAfter;
  if (spirit && !spirit.enhanced && spell && !roll.followUp && roll.faces?.length &&
    (roll.damageType === "fire" || catalogFor(c).spells[spell.spellId]?.heal) &&
    sheet.features.some(k => k.feature.id === "wildfire-enhanced-bond") && !roll.applied?.includes("Усиленная связь")) {
    return <MechanicRow kind="ability" art="feature:wildfire-enhanced-bond" title="Усиленная связь" label="Усиленная связь · +1к8"
      effects={[catalogFor(c).spells[spell.spellId]?.heal ? {formula:"1к8",kind:"heal"} : {formula:"1к8",type:"fire"}]} onTap={() => {
      if (useStore.getState().lastRoll?.id !== roll.id) return;
      if (commit(c,sheet,"Усиленная связь","none",{},x => {
        const summoned = divineState(x).spirit;
        if (summoned) summoned.enhanced = true;
      })) onBonus(rollDie(8),"Усиленная связь");
    }}/>;
  }
  const stars = c.profiles?.divine?.stars;
  if (stars?.type !== "dragon" || !roll.face || roll.face >= 10) return null;
  if (roll.purpose !== "concentration" && !(roll.contextKind === "check" && (roll.ability === "int" || roll.ability === "wis"))) return null;
  return <MechanicRow kind="ability" title="Дракон" art="feature:stars-starry-form#3"
    label={"Дракон · заменить " + roll.face + " на 10"} detail={{kind:"die",die:20,text:"заменить " + roll.face + " на 10"}}
    onTap={() => replaceD20(roll.id, 10, "Дракон")}/>;
}

import { useState } from "react";
import { calc } from "@garizs/dnd-core/derive";
import { actsFor, catalogFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { body, druid, duration, moon, wild, type BeastAttack } from "../../rules/profiles/beast";
import { inventoryName, abilityShort } from "../../rules/derive";
import { divineState } from "../../rules/profiles/divineState";
import { formatDice, formatMod, parseDice, rollDie } from "../../rules/dice";
import { effectTime, healCharacter } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { ResourceBar } from "../Resources";
import { Balance, SlotChoice, SlotPrice, slotName } from "../Cost";
import { resourceSlotPools, slotKey } from "../../rules/resourcesSlot";
import { ApplyButton, MechanicCard, MechanicRow, Facts, type Price, type EffectPart, type FactList } from "../library/Mechanics";
import { useActInfo } from "../AbilityInfo";
import { rollCheck, rollDamage } from "../roll";
import { DivineAction, ActionModal, commit, reason, type Owner } from "./divineAction";
import { combatShape, regular, ShapePicker } from "./ShapePicker";
import type { ProfileActionProps } from "../abilityProfiles";

export function moonHealing({c,sheet}:Owner) {
  const form=c.vitals?.form;
  const slots=resourceSlotPools(c,sheet).filter(s=>s.left>0);
  const one=slots.length===1 ? slots[0] : undefined;
  const price:Price={kind:"all",prices:[{kind:"bonus",text:""},{kind:"slot",level:one?.level ?? 1,payment:one,minimum:!one}]};
  const blocked= !form ? "Нужен дикий облик" : reason(c,sheet,"bonus") || (form.current===form.max
    ? "Хиты тела полны" : !slots.length ? "Нет доступной ячейки" : null);
  return {price,blocked};
}
export function MoonHeal({ c, sheet, card, onClose, onInfo }: ProfileActionProps) {
  const pools = resourceSlotPools(c, sheet);
  const [key, choose] = useState<string>();
  const [bonus, mark] = useState(false);
  const [paid, confirm] = useState<(typeof pools)[number]>();
  const [heal, enter] = useState<number>();
  const form = c.vitals?.form;
  const slot = paid ?? pools.find(s => key ? slotKey(s) === key : s.left > 0);
  const level = slot?.level ?? 1;
  const name = "Боевой дикий облик · лечение";
  const blocked = !form ? "Нужен дикий облик" : form.current === form.max ? "Хиты тела полны" :
    !slot?.left ? "Нет доступной ячейки" : !bonus ? "Вручную отметьте бонусное действие" : !paid ? "Выберите и отметьте ячейку" : null;
  function run() {
    if (!form || blocked) return;
    if (heal == null) {
      rollDamage(name, parseDice(level + "d8"), { art: "feature:" + card.id, damageType: "healing",
        onResult: r => enter(r.total), onInfo: () => onInfo(card) });
    } else if (commit(c, sheet, name + " · +" + heal, "none", {}, x => healCharacter(x, sheet, heal))) onClose();
  }
  return <ActionModal {...{ c, sheet, card, onClose, onInfo, name, blocked }} onAccept={run} price={null}
    effects={[{kind:"heal",formula:level+"к8",total:heal}]}
    actionLabel={heal == null ? "Бросить " + level + "к8" : undefined}
    button={heal == null ? "Бросить лечение" : "Внести " + heal + " хитов"}>
    <p>Вручную с мастером. Отметки меняют только выбранный счётчик.</p>
    <strong>{form?.name} · {form && <Balance left={form.current} max={form.max}/>}</strong>
    <ApplyButton intent="secondary" disabled={!form || form.current === form.max || !slot?.left || !!reason(c, sheet, "bonus")} aria-label="Отметить только бонусное действие" price={bonus ? {kind:"selected"} : {kind:"bonus",text:""}} onClick={() => {
      if (commit(c, sheet, name, "bonus", {})) mark(true);
    }}>{bonus ? "Отмечено" : "Отметить только бонусное действие"}</ApplyButton>
    <div className="divine-slots">{pools.map(s => <SlotChoice key={slotKey(s)} slot={s} compact
      selected={!!slot && slotKey(slot) === slotKey(s)} disabled={!!paid} onSelect={()=>choose(slotKey(s))}/>)}</div>
    {slot && <ApplyButton intent="secondary" disabled={!form || !bonus || !!paid || !slot.left}
      aria-label={(paid ? "Ячейка отмечена " : "Отметить ячейку ") + slotName(slot,true)} onClick={() => {
        if (commit(c, sheet, name + " · " + slotName(slot), "none", {}, undefined, undefined, slot)) confirm(slot);
      }}>{paid ? "Ячейка отмечена" : "Отметить ячейку"} <SlotPrice mode={paid ? "cost" : "preview"} compact slot={slot}/></ApplyButton>}
    {heal != null && form && <b>Хиты тела <Balance left={form.current} max={form.max} delta={heal}/></b>}
  </ActionModal>;
}

const saveText = (a: BeastAttack) => a.dc ? "Цель бросает " + abilityShort(a.dc.ability) +
  " против " + a.dc.value + (a.dc.prone ? " · при провале сбита с ног" : "") : "";
const damageText = (a: BeastAttack) => a.damage.map(e => formatDice(parseDice(e.dice))).join(" + ");
const attackEffects = (a: BeastAttack):EffectPart[] => a.damage.map(d=>({formula:formatDice(parseDice(d.dice)),type:d.type}));
const attackDetails = (a: BeastAttack):FactList => [
  {kind:"range",text:a.reach+" фт"},
  a.dc && {kind:"save",ability:abilityShort(a.dc.ability),dc:a.dc.value},
  a.dc?.prone && "При провале цель сбита с ног",
];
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
  const healing = moonHealing({c,sheet});
  const shape = cards.find(k => k.id === combatShape + "#0") ?? cards.find(k => regular(k.key));
  const close = () => edit(undefined);
  const type = reaction ? "reaction" : "action";
  const attacks = b?.attacks.filter(a => !reaction || !a.ranged && a.bonus != null) ?? [];
  const hunt = !!b?.pack && pack;
  const magical = moon(c) && (druid(c)?.level ?? 0) >= 6;
  const left = sheet.resources.find(r => r.id === wild);
  const extendLabel = left?.unlimited ? "Продлить без ограничений" : "Продлить за 1 использование";
  function attackPrice(a: BeastAttack):Price {
    const prices:Price[]=[];
    if (!count(a)) prices.push({kind:type,text:""});
    if (a.bonus != null) prices.push({kind:"attack",bonus:a.bonus});
    return {kind:"all",prices};
  }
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
    {!reaction && <div className="divine-head"><h2>Дикий облик</h2><ResourceBar c={c} sheet={sheet} id={wild} compact hideName/></div>}
    <div className="game-group divine-body-controls">
    {attacks.map((a, i) => {
      const blocked = reason(c, sheet, count(a) ? "none" : type);
      return <MechanicRow kind="weapon" placement="status" size={34} key={a.id + i} title={reaction ? "Атака по возможности" : a.name}
        art={attackArt(a)} onInfo={() => explain(a)} onTap={() => strike(a)} reason={blocked} effects={attackEffects(a)}
        detail={a.multi ? a.multi.map(m => m.name + " ×" + m.n) :
          [reaction && a.name, count(a)>0 && "Осталось " + count(a), !reaction && { kind:"range",text:a.reach + " фт" },
            a.bonus==null && a.dc && {kind:"save",ability:abilityShort(a.dc.ability),dc:a.dc.value}]}
        price={attackPrice(a)}/>;
    })}

    {!reaction && !b && <p>Действия облика и перемещение согласуйте с мастером.</p>}
    {!reaction && shape && <>
      <DivineAction compact c={c} sheet={sheet} card={shape} name="Вернуться" detail={[c.name,{kind:"price",price:{kind:"stock",left:c.hp.current,max:sheet.hpMax.value}}]}
        price={{kind:"bonus",text:""}} disabled={reason(c, sheet, "bonus")} onOpen={() => edit("return")}/>
      {heal && <DivineAction compact c={c} sheet={sheet} card={heal} name="Лечение ячейкой" effects={[{kind:"heal",formula:"1к8"}]} detail="за уровень"
        price={healing.price} disabled={healing.blocked} onOpen={() => edit("heal")}/>}
    </>}
    </div>
    {!reaction && shape && <>
      {open === "heal" && heal && <MoonHeal c={c} sheet={sheet} card={heal} onClose={close} onInfo={showInfo}/>}
      {open === "return" && <ActionModal c={c} sheet={sheet} card={shape} onClose={close} onInfo={showInfo} name="Вернуться" blocked={reason(c, sheet, "bonus")}
        button="Вернуться" actionLabel={`Вернуться · ${ECO_ICON.bonus}`} price={{kind:"bonus",text:""}} onAccept={() => {
          if (commit(c, sheet, "Вернуться", "bonus", {}, x => { if (x.vitals) delete x.vitals.form; })) close();
        }}><p>{form.name} → {c.name} · <Balance left={c.hp.current} max={sheet.hpMax.value}/></p>
        {cast && <p>Концентрация сохраняется · {cast}</p>}
      </ActionModal>}
      <div className="divine-subline">{b?.pack && <CheckboxField labelClassName="vital-check" label="Тактика стаи" checked={pack} onCheckedChange={tactic}/>}
      <Disclosure className="divine-small"><DisclosureSummary>Подробнее · {effectTime(form.remaining)}</DisclosureSummary>
        {b?.pack && <small>Тактика стаи действует, если дееспособный союзник в пределах 5 фт от цели.</small>}
        <div className="divine-stack">
          <Facts items={[{kind:"armor",text:"КД "+sheet.ac.value},{kind:"speed",text:"Скорость "+sheet.speed.value+" фт"},"ТЕЛ "+formatMod(sheet.saves.con.calc.value)]}/>
          {c.inventory.filter(it => it.equipped && it.baseId && catalogFor(c).equipment[it.baseId]?.weapon).map(it =>
            <span key={it.uid}>{inventoryName(it, catalogFor(c))} · Нужны руки</span>)}
          <Button variant="secondary" disabled={!!reason(c, sheet, "bonus") && !!reason(c, sheet, "action")} onClick={() => edit("shape")}>Сменить облик</Button>
          <ApplyButton intent="secondary" disabled={!left?.unlimited && (!left || left.used >= left.max)}
            onClick={() => edit("extend")} aria-label={extendLabel} price={{kind:"resource",id:wild,c,sheet}}>Продлить</ApplyButton>
        </div>
      </Disclosure></div>
      {open === "extend" && <ActionModal c={c} sheet={sheet} card={shape} onClose={close} onInfo={showInfo} name="Продлить облик"
        blocked={reason(c, sheet, "none", { [wild]: 1 })} button="Продлить" actionLabel={extendLabel} price={{kind:"resource",id:wild,c,sheet}} onAccept={() => {
          if (commit(c, sheet, "Продлить · " + form.name, "none", { [wild]: 1 }, x => {
            if (x.vitals?.form) x.vitals.form.remaining += duration(x);
          })) close();
        }}><p>{effectTime(form.remaining)} → {effectTime(form.remaining + duration(c))} · Хиты тела сохраняются.</p></ActionModal>}
      {open === "shape" && <ShapePicker card={shape} c={c} sheet={sheet} onClose={close} onInfo={showInfo}/>}
    </>}
    {info && <MechanicCard kind="weapon" mode="read" open title={info.name} art={attackArt(info)} onClose={() => explain(undefined)}
      effects={attackEffects(info)} price={attackPrice(info)} detail={attackDetails(info)} source={form.name}>
      {b?.pack && <p>Тактика стаи. Преимущество, если дееспособный союзник находится в 5 фт от цели.</p>}
      {magical && <p>Атака считается магической при преодолении сопротивления и иммунитета.</p>}
    </MechanicCard>}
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
    <div className="divine-head"><h2>Дикий облик</h2><ResourceBar c={c} sheet={sheet} id={wild} compact hideName/></div>
    <DivineAction c={c} sheet={sheet} card={card} name={secondary ? "Дикий облик" : moon(c) ? "Боевой дикий облик" : "Дикий облик"}
      detail={"До " + effectTime(duration(c))} disabled={unavailable}
      price={{kind:"all",prices:[{kind:secondary || !moon(c) ? "action" : "bonus",text:""},{kind:"resource",id:wild,c,sheet}]}}
      onOpen={() => edit(true)} />
    {thousand && <DivineAction c={c} sheet={sheet} card={thousand}
      disabled={reason(c,sheet,"action")} onOpen={() => alter(true)}/>}
    {self && thousand && <DruidChoice c={c} sheet={sheet} card={thousand} onClose={() => alter(false)} onInfo={showInfo}/>}
    {c.inventory.filter(item => c.profiles?.divine?.ground?.includes(item.uid)).map(item => {
      const label = "Подобрать · " + inventoryName(item, catalogFor(c));
      const unavailable = reason(c, sheet, "free");
      return <MechanicRow kind="item" key={item.uid} title={label} art={itemArt(item)}
        detail="На земле · надеть можно во «Вещах»" reason={unavailable} price={{kind:"free"}} onTap={() => {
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
