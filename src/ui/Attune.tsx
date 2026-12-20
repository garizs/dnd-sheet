import { useState } from "react";
import { catalogFor } from "../data/personal";
import { infused, holder, needsLink, ownLinks } from "../rules/profiles/artificer";
import { applyAttune, attuneLimit, attuneReason, linkedItems, type AttuneChoice } from "../rules/attune";
import type { Character, InvItem } from "../rules/character";
import { inventoryName, type Sheet } from "../rules/derive";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";
import { Art, itemArt } from "./Art";
import { Sheet as Modal } from "./common";
import "./Attune.css";

const choiceFor = (i: InvItem): AttuneChoice => ({ uid: i.uid, mode: i.attuned ? "end-attunement" : "attune" });

type RestProps = {
  c: Character; sheet: Sheet; choice: AttuneChoice | null;
  onChange: (choice: AttuneChoice | null) => void;
};

export function RestAttune({ c, sheet, choice, onChange }: RestProps) {
  const options = sheet.items.filter(x => x.magic?.attune);
  const infusions=infused(c).filter(i=>!holder(c,i.uid)&&needsLink(c,i.id));
  if (!options.length && !choice && !infusions.length) return null;
  const cat = catalogFor(c);
  const reason = choice && attuneReason(c, choice);
  return <details className="gear-attune" open={choice ? true : undefined}>
    <summary>Настройка · {sheet.attuned}/{attuneLimit(c)}</summary>
    <p>Выберите один предмет. Сохраняйте контакт с ним до конца отдыха. Изучение свойств требует отдельного отдыха.</p>
    {infusions.map(i=>{
      const item=c.inventory.find(x=>x.uid===i.uid);
      if (!item) return null;
      const selected=choice?.infusion===i.id;
      const next:AttuneChoice={uid:i.uid,infusion:i.id,mode:i.linked?"end-attunement":"attune"};
      return <button className="bond-choice" key={i.id} aria-pressed={selected}
        onClick={()=>onChange(selected?null:next)}>
        <Art art={itemArt(item)} size={36}/><span>{inventoryName(item,cat)} · {cat.features[i.id]?.name}
          <small>{i.linked?"Прекратить связь":"Настроить инфузию"}</small>
          <small className="bond-issue">{attuneReason(c,next)}</small>
        </span>{selected&&<b>✓</b>}
      </button>;
    })}
    {options.map(({ item, magic }) => {
      const selected = choice?.uid === item.uid;
      const blocked = attuneReason(c, choiceFor(item));
      return <button key={item.uid} className="bond-choice" aria-pressed={selected}
        onClick={() => onChange(selected ? null : choiceFor(item))}>
        <Art art={itemArt(item)} size={36} />
        <span>{inventoryName(item, cat)}{item.qty > 1 && ` ×${item.qty}`}
          <small>{item.attuned ? "Прекратить связь" : "Настроить один предмет"}</small>
          {selected && magic && <small>{magic.desc[0]}</small>}
          {blocked && <small className="bond-issue">{blocked}</small>}
        </span>
        {selected && <b>✓</b>}
      </button>;
    })}
    {reason && <p role="alert">{reason}</p>}
    {choice && <button className="secondary" onClick={() => onChange(null)}>Отдых без настройки</button>}
  </details>;
}

export function AttuneDialog({ c, item, onClose, onItem, onRest }: {
  c: Character; item?: InvItem; onClose: () => void; onItem: (uid: string) => void;
  onRest: (choice: AttuneChoice) => void;
}) {
  const [manual, setManual] = useState(false);
  const [error, setError] = useState("");
  const table = useTable();
  const update = useStore(s => s.update);
  const cat = catalogFor(c);
  const linked = linkedItems(c);
  const limit = attuneLimit(c);
  const choice = item && choiceFor(item);
  const magic = item?.magicId && cat.magicItems[item.magicId];
  const reason = table?.fighting ? "Настройку можно изменить после боя за столом." : choice && attuneReason(c, choice);
  const end = item?.attuned;
  function confirm() {
    if (!choice || reason) return;
    let issue: string | undefined;
    update(c.id, x => { issue = applyAttune(x, choice); });
    if (issue) setError(issue);
    else onClose();
  }
  return <Modal open title={item ? end ? "Прекратить связь" : "Настроить предмет" : "Настройка"}
    onClose={onClose} className="gear-attune"
    footer={choice && !reason ? <div className="bond-actions">
      {manual ? <>
        <button className="secondary" onClick={() => setManual(false)}>Отмена</button>
        <button className="primary" onClick={confirm}>{end ? "Подтвердить прекращение" : "Подтвердить настройку"}</button>
      </> : <>
        {!table?.project && <button className="primary" onClick={() => onRest(choice)}>Короткий отдых</button>}
        <button className="secondary" onClick={() => setManual(true)}>Уже сделано за столом</button>
      </>}
    </div> : undefined}>
    {item && <div className="bond-choice">
      <Art art={itemArt(item)} size={44} />
      <span>{inventoryName(item, cat)}{item.qty > 1 && " · один экземпляр"}{magic && <small>{magic.desc[0]}</small>}</span>
    </div>}
    {manual ? <p>Отметить уже состоявшееся изменение связи? Хиты и другие ресурсы героя останутся без изменений.</p> :
      item ? <p>{end ? "Чтобы добровольно прекратить связь, посвятите предмету ещё один короткий отдых. Проклятый предмет удерживает связь." :
        "Сохраняйте контакт с предметом весь короткий отдых. Изучить его свойства и настроиться за один отдых нельзя."}</p> :
        <p>Некоторые магические предметы дают свои свойства только после установления связи с героем. Для этого нужен короткий отдых с предметом.</p>}
    <p>Занято мест {linked.length+ownLinks(c).length}/{limit}. Вещь можно надеть и без настройки. Снятие вещи само по себе обычно сохраняет связь.</p>
    {ownLinks(c).map(i=><button key={i.id} className="bond-choice" onClick={()=>onItem(i.uid)}>
      <Art art={"feature:"+i.id} size={40}/><span>{cat.features[i.id]?.name}</span>
    </button>)}
    {reason && <p className="bond-issue" role="alert">{reason}</p>}
    {error && <p role="alert">{error}</p>}
    {linked.filter(i => i.uid !== item?.uid).map(i => <button key={i.uid} className="bond-choice" onClick={() => onItem(i.uid)}>
      <Art art={itemArt(i)} size={40} /><span>{inventoryName(i, cat)}</span>
    </button>)}
    {item && <details><summary>Смена владельца и потеря связи</summary>
      <p>Передача вещи не переносит настройку. Связь прекращается при потере требования, смерти, настройке другим существом или удалении вещи более чем на 100 фт хотя бы на 24 часа.</p>
    </details>}
  </Modal>;
}
