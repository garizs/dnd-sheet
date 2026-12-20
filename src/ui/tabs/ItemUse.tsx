import { useRef, useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { inventoryName } from "../../rules/derive";
import { formatDice, parseDice, rollDie } from "../../rules/dice";
import { gearActionReason, healingPotions, missileLevels, performGearAction, type GearAction } from "../../rules/itemActions";
import { burning, wandId, wandLeft } from "../../rules/itemGear";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { Art, itemArt } from "../Art";
import { Sheet as Modal } from "../common";
import { rollDamage } from "../roll";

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
      const expr = parseDice(action.kind === "potion" ? potion : action.kind === "missiles" ? "1к4 + 1" : "1к6 + 1");
      rollDamage(label, expr, { art, damageType: action.kind === "missiles" ? "force" : undefined,
        verdict: (total: number) => {
          const out = performGearAction(structuredClone(c), uid, action, total, lastD20);
          return out.result ?? out.error ?? "";
        }, onResult: roll => commit(roll.total) });
    }
  }
  if (!potion && !flame && !wand && !manual && !stats?.effect) return null;
  const confirmation = choice?.kind === "potion" ? choice.target === "self" ? "Выпить" : "Дать другому" :
    choice?.kind === "flame" ? lit ? "Погасить" : "Зажечь" : choice?.kind === "dawn" ? "Подтвердить рассвет" : "Выпустить снаряды";
  return <div className="gear-use">
    {potion && <><strong>Лечение · {potion} хитов</strong><div className="gear-buttons">
      <button className="secondary" onClick={() => choose({ kind: "potion", target: "self" })}>Выпить <span className="gear-action">●</span></button>
      <button className="secondary" onClick={() => choose({ kind: "potion", target: "other" })}>Дать другому <span className="gear-action">●</span></button>
    </div></>}
    {flame && <button className="secondary" onClick={() => choose({ kind: "flame", ignite: !lit })}>
      {lit ? "Погасить" : "Зажечь"} <span className="gear-bonus">▲</span>
    </button>}
    {wand && <>
      <strong><Art art={art} size={32} /> Заряды {charges}/7</strong>
      <button className="secondary" data-muted={!charges || !item.equipped || undefined} onClick={() => choose({ kind: "missiles", level: 1 })}>
        <Art art="spell:magic-missile" size={28} /> Волшебная стрела · 1–7 <span className="gear-action">●</span>
      </button>
      <small>Палочка · уровень равен цене. Личные ячейки не расходуются. На последнем заряде бросьте к20, при 1 палочка уничтожается.</small>
      <button onClick={() => choose({ kind: "dawn" })}>Рассвет · +1к6 + 1 заряд</button>
    </>}
    {(manual || stats?.effect) && <div className="item-effect">
      <strong>Уникальный эффект · вручную</strong>
      {stats?.effect && <p>{stats.effect}</p>}
      {manual && <button disabled={blocked} onClick={() => rollDamage("Эффект · " + name, manual, { art })}>Бросить эффект · {formatDice(manual)}</button>}
      {blocked && <p>Сначала настройтесь на предмет.</p>}
    </div>}
    {result && <div role="status">{result}</div>}
    {choice && <Modal open title={confirmation} subtitle={name} art={art} onClose={() => setChoice(undefined)}
      footer={<><button className="secondary" onClick={() => setChoice(undefined)}>Отмена</button>
        {!table?.project && <button className="primary" disabled={!!reason} onClick={use}>{confirmation}</button>}</>}>
      {choice.kind === "potion" && <>● Действие · одно зелье из {item.qty}. Лечение {potion} хитов {choice.target === "self" ? "себе" : "другому существу"}.</>}
      {choice.kind === "missiles" && <>
        <div>Палочка · заряды {charges}/7</div>
        <label>Уровень заклинания<select value={choice.level} onChange={e => choose({ kind: "missiles", level: Number(e.target.value) })}>
          {missileLevels.map((n, i) => <option value={i + 1} key={n} disabled={i + 1 > charges}>{n} · заряды {i + 1}</option>)}
        </select></label>
        <p>● Действие · {choice.level + 2} снарядов по 1к4 + 1 силовым полем. Распределите снаряды между целями.</p>
        {choice.level === charges && <p>Последний заряд · при 1 на к20 палочка уничтожается.</p>}
      </>}
      {choice.kind === "flame" && <p>▲ Бонусное действие · {lit ? "прекратить горение" : "добавить 2к6 огнём при попадании"}.</p>}
      {choice.kind === "dawn" && <p>Наступил новый рассвет? Восстановите 1к6 + 1 заряд, до семи.</p>}
      {reason && <p role="alert">{reason}</p>}
      {table?.project && <p>За столом учёт этого действия ручной. Согласуйте эффект и цену с мастером. Расходник отметьте изменением количества в карточке, а заряды — в заметке.</p>}
    </Modal>}
  </div>;
}
