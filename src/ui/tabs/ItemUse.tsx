import { SystemMessage } from "../library/Notice";
import { SelectField } from "../library/Fields";
import { useRef, useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { inventoryName } from "../../rules/derive";
import { formatDice, parseDice, rollDie } from "../../rules/dice";
import { gearActionReason, healingPotions, missileLevels, performGearAction, type GearAction } from "../../rules/itemActions";
import { burning, wandId, wandLeft } from "../../rules/itemGear";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { itemArt } from "../Art";
import { ApplyButton, ConfirmButtons, EffectsPreview, MechanicCard, MechanicPrice, MechanicRow, type EffectPart, type Price } from "../library/Mechanics";
import { rollDamage } from "../roll";
import { manualEffect, potionEffects, wandStock } from "./ItemVisual";

const missileFormula="1к4 + 1";
const dawnFormula="1к6 + 1";
const missiles=(level:number):EffectPart[]=>[{formula:missileFormula, type:"force", times:level+2}];

export function ItemUse({ c, item }: { c: Character; item: InvItem }) {
  const cat = catalogFor(c);
  const update = useStore(s => s.update);
  const table = useTable();
  const [choice, setChoice] = useState<GearAction>();
  const [result, setResult] = useState("");
  const busy = useRef(false);
  const { uid, stats } = item;
  const id = item.magicId ?? "";
  const magic = cat.magicItems[id];
  const name = inventoryName(item, cat);
  const art = itemArt(item);
  const potion = healingPotions[id];
  const flame = id === "flame-tongue";
  const wand = id === wandId;
  const charges = wandLeft(c, uid);
  const manual = stats?.effectDice && parseDice(stats.effectDice);
  const blocked = !!magic?.attune && !item.attuned;
  const lit = burning(c, item);
  const reason = choice && gearActionReason(c, item, choice);
  const choose = (action: GearAction) => { setChoice(action); setResult(""); };
  function use() {
    if (!choice || reason || busy.current || table?.project) return;
    busy.current = true;
    const action = choice;
    const lastD20 = action.kind === "missiles" && action.level === charges ? rollDie(20) : undefined;
    const label = action.kind === "missiles" ? `Волшебная стрела · Палочка · ${missileLevels[action.level - 1]}` :
      action.kind === "dawn" ? "Рассвет · Палочка" : action.kind === "flame" ? (lit ? "Погасить меч" : "Зажечь меч") : name;
    function commit(total: number) {
      let message = "";
      update(c.id, x => {
        const out = performGearAction(x, uid, action, total, lastD20);
        message = out.error ?? out.result ?? "";
      }, label);
      setResult(message);
      setChoice(undefined);
      busy.current = false;
    }
    if (action.kind === "flame") commit(0);
    else {
      const expr = parseDice(action.kind === "potion" ? potion : action.kind === "missiles" ? missileFormula : dawnFormula);
      rollDamage(label, expr, { art, effectKind: action.kind === "potion" ? "heal" : action.kind === "dawn" ? "other" : "damage", damageType: action.kind === "missiles" ? "force" : undefined,
        verdict: (total: number) => {
          const out = performGearAction(structuredClone(c), uid, action, total, lastD20);
          return out.result ?? out.error ?? "";
        }, onResult: roll => commit(roll.total) });
    }
  }
  if (!potion && !flame && !wand && !manual && !stats?.effect) return null;
  const confirmation = choice?.kind === "potion" ? choice.target === "self" ? "Выпить" : "Дать другому" :
    choice?.kind === "flame" ? lit ? "Погасить" : "Зажечь" : choice?.kind === "dawn" ? "Подтвердить рассвет" : "Выпустить снаряды";
  const action: Price = {kind:"action", text:"Действие"};
  const bonus: Price = {kind:"bonus", text:"Бонусное действие"};
  const payment: Price | undefined = choice?.kind === "potion"
    ? {kind:"all", prices:[action,{kind:"quantity",text:"1 зелье"}]}
    : choice?.kind === "missiles" ? {kind:"all", prices:[action,{kind:"quantity",text:`Заряды · ${choice.level}`}]}
    : choice?.kind === "flame" ? bonus : undefined;
  const firstShot:GearAction={kind:"missiles",level:1};
  const firstReason=wand ? gearActionReason(c,item,firstShot) : undefined;
  const openWand=()=>choose(firstShot);
  const heal = potionEffects(potion);
  const dawn: EffectPart[] = [{kind:"other", formula:dawnFormula, label:"Заряды"}];
  const effects: EffectPart[] | undefined = choice?.kind === "potion" ? heal :
    choice?.kind === "missiles" ? missiles(choice.level) :
    choice?.kind === "dawn" ? dawn :
    choice?.kind === "flame" && !lit ? [{formula:"2к6", type:"fire", conditional:true, note:"При попадании"}] : undefined;
  return <div className="gear-use">
    {potion && <><EffectsPreview mode="card" parts={heal} /><div className="gear-buttons">
      <ApplyButton intent="secondary" price={action} aria-label="Выпить · действие" onClick={() => choose({ kind: "potion", target: "self" })}>Выпить</ApplyButton>
      <ApplyButton intent="secondary" price={action} aria-label="Дать другому · действие" onClick={() => choose({ kind: "potion", target: "other" })}>Дать другому</ApplyButton>
    </div></>}
    {flame && <ApplyButton intent="secondary" price={bonus} aria-label={(lit ? "Погасить" : "Зажечь")+" · бонусное действие"}
      onClick={() => choose({ kind: "flame", ignite: !lit })}>{lit ? "Погасить" : "Зажечь"}</ApplyButton>}
    {wand && <>
      <MechanicRow kind="resource" art={art} size={32} title="Заряды" price={wandStock(charges)} />
      <MechanicRow kind="spell" title="Волшебная стрела" art="spell:magic-missile" price={action}
        effects={missiles(1)} reason={firstReason} detail="За 1 заряд · до 7 зарядов"
        hideInfo onTap={openWand} onInfo={openWand} />
      <small>Палочка · уровень равен цене. Личные ячейки не расходуются. На последнем заряде бросьте к20, при 1 палочка уничтожается.</small>
      <MechanicRow kind="resource" title="Рассвет" art={art} effects={dawn}
        reason={gearActionReason(c,item,{kind:"dawn"})} onTap={() => choose({ kind: "dawn" })} />
    </>}
    {(manual || stats?.effect) && <div className="item-effect">
      <strong>Уникальный эффект · вручную</strong>
      {stats?.effect && <p>{stats.effect}</p>}
      {manual && <MechanicRow kind="roll" art={art} title="Бросить эффект" label={"Бросить эффект · " + formatDice(manual)}
        effects={[manualEffect(manual)]} reason={blocked ? "Сначала настройтесь на предмет." : undefined}
        onTap={blocked ? undefined : () => rollDamage("Эффект · " + name, manual, { art, effectKind:"other" })} />}
    </div>}
    {result && <SystemMessage role="status">{result}</SystemMessage>}
    {choice && <MechanicCard kind="item" mode={reason ? "blocked" : "apply"} open title={confirmation}
      subtitle={name} art={art} reason={reason} price={payment} effects={effects} onClose={() => setChoice(undefined)}
      footer={table?.project ? <ApplyButton intent="secondary" onClick={() => setChoice(undefined)}>Отмена</ApplyButton> :
        <ConfirmButtons onCancel={() => setChoice(undefined)} disabled={!!reason} onConfirm={use}>
          {confirmation}
        </ConfirmButtons>}>
      {choice.kind === "potion" && <div>Лечение {choice.target === "self" ? "себе" : "другому существу"}. Зелья <MechanicPrice value={{kind:"stock",left:item.qty,delta:reason?undefined:-1}}/></div>}
      {choice.kind === "missiles" && <>
        <div>Палочка · заряды <MechanicPrice value={wandStock(charges,reason ? undefined : choice.level)} /></div>
        <label>Уровень заклинания<SelectField value={choice.level} onChange={e => choose({ kind: "missiles", level: Number(e.target.value) })}>
          {missileLevels.map((n, i) => <option value={i + 1} key={n} disabled={i + 1 > charges}>{n} · заряды {i + 1}</option>)}
        </SelectField></label>
        <p>Распределите снаряды между целями.</p>
        {choice.level === charges && <p>Последний заряд · при 1 на к20 палочка уничтожается.</p>}
      </>}
      {choice.kind === "flame" && lit && <p>Прекратить горение.</p>}
      {choice.kind === "dawn" && <p>Наступил новый рассвет? Восстановите заряды, до семи.</p>}
      {table?.project && <p>За столом учёт этого действия ручной. Согласуйте эффект и цену с мастером. Расходник отметьте изменением количества в карточке, а заряды — в заметке.</p>}
    </MechanicCard>}
  </div>;
}
