import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { unbinds } from "@garizs/dnd-core/items";
import { useState } from "react";
import { catalogFor } from "../data/personal";
import { infused, holder, needsLink, ownLinks } from "../rules/profiles/artificer";
import { applyAttune, attuneLimit, attuneReason, linkedItems, type AttuneChoice } from "../rules/attune";
import type { Character, InvItem } from "../rules/character";
import { inventoryName, type Sheet } from "../rules/derive";
import { useEdit } from "./useEdit";
import { useFighting, useTable } from "../table/bridge";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { ApplyButton, ConfirmButtons, MechanicCard, MechanicPrice, MechanicRow } from "@garizs/dnd-ui/Mechanics";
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
  return <Disclosure className="gear-attune" open={choice ? true : undefined}>
    <DisclosureSummary>Настройка · <MechanicPrice value={{kind:"stock", left:sheet.attuned, max:attuneLimit(c)}} /></DisclosureSummary>
    <p>Выберите один предмет. Сохраняйте контакт с ним до конца отдыха. Изучение свойств требует отдельного отдыха.</p>
    {infusions.map(i=>{
      const item=c.inventory.find(x=>x.uid===i.uid);
      if (!item) return null;
      const selected=choice?.infusion===i.id;
      const next:AttuneChoice={uid:i.uid,infusion:i.id,mode:i.linked?"end-attunement":"attune"};
      const blocked = attuneReason(c,next);
      return <MechanicRow kind="choice" className="bond-choice" key={i.id} selected={selected}
        art={itemArt(item)} size={36} title={inventoryName(item,cat) + " · " + cat.features[i.id]?.name}
        detail={i.linked ? "Прекратить связь" : "Настроить инфузию"} reason={blocked} disabled={!!blocked && !selected}
        price={selected && {kind:"selected"}} onTap={()=>onChange(selected ? null : next)} />;
    })}
    {options.map(({ item, magic }) => {
      const selected = !choice?.infusion && choice?.uid === item.uid;
      const blocked = attuneReason(c, choiceFor(item));
      return <MechanicRow kind="choice" className="bond-choice" key={item.uid} selected={selected}
        art={itemArt(item)} size={36} title={inventoryName(item,cat)+(item.qty>1 ? ` ×${item.qty}` : "")}
        detail={[item.attuned ? "Прекратить связь" : "Настроить один предмет", selected && magic && magic.desc[0]]}
        reason={blocked} disabled={!!blocked && !selected} price={selected && {kind:"selected"}} onTap={()=>onChange(selected ? null : choiceFor(item))} />;
    })}
    {reason && <SystemMessage as="p" role="alert">{reason}</SystemMessage>}
    {choice && <ApplyButton intent="secondary" onClick={() => onChange(null)}>Отдых без настройки</ApplyButton>}
  </Disclosure>;
}

export function AttuneDialog({ c, item, onClose, onItem, onRest }: {
  c: Character; item?: InvItem; onClose: () => void; onItem: (uid: string) => void;
  onRest: (choice: AttuneChoice) => void;
}) {
  const [manual, setManual] = useState(false);
  const [error, setError] = useState("");
  const table = useTable(), fighting = useFighting(c);
  const { pending, edit } = useEdit(c.id);
  const cat = catalogFor(c);
  const linked = linkedItems(c);
  const limit = attuneLimit(c);
  const choice = item && choiceFor(item);
  const magic = item?.magicId && cat.magicItems[item.magicId];
  const permit = table?.seated && item ? unbinds(c.vitals?.active, c.id, item) : undefined;
  const reason = fighting && !permit ? "Настройка меняется за короткий отдых, в бою его нет." : choice && attuneReason(c, choice, permit?.uid);
  const end = item?.attuned;
  function confirm() {
    if (!choice || reason) return;
    setError("");
    edit(x => applyAttune(x, choice, permit?.uid), undefined, issue => issue ? setError(issue) : onClose());
  }
  return <MechanicCard kind="item" mode={reason ? "blocked" : manual || permit ? "apply" : item ? "choose" : "read"}
    reason={reason} open title={item ? end ? "Прекратить связь" : "Настроить предмет" : "Настройка"}
    onClose={onClose} className="gear-attune"
    footer={choice && !reason ? <div className="bond-actions">
      {manual || permit ? <ConfirmButtons disabled={pending} onCancel={permit ? onClose : () => setManual(false)} onConfirm={confirm}>
        {end ? "Подтвердить прекращение" : "Подтвердить настройку"}
      </ConfirmButtons> : <>
        {(!table?.seated || table.Rest) && <ApplyButton onClick={() => onRest(choice)}>Короткий отдых</ApplyButton>}
        <ApplyButton intent="secondary" onClick={() => setManual(true)}>Уже сделано за столом</ApplyButton>
      </>}
    </div> : undefined}>
    {item && <MechanicRow kind="item" art={itemArt(item)} size={44} title={inventoryName(item,cat)}
      detail={[item.qty > 1 && "Один экземпляр", magic && magic.desc[0]]} />}
    {permit ? <p>{permit.name}</p> : manual ? <p>Отметить уже состоявшееся изменение связи? Хиты и другие ресурсы героя останутся без изменений.</p> :
      item ? <p>{end ? "Чтобы добровольно прекратить связь, посвятите предмету ещё один короткий отдых. Проклятый предмет удерживает связь." :
        "Сохраняйте контакт с предметом весь короткий отдых. Изучить его свойства и настроиться за один отдых нельзя."}</p> :
        <p>Некоторые магические предметы дают свои свойства только после установления связи с героем. Для этого нужен короткий отдых с предметом.</p>}
    <p>Занято мест <MechanicPrice value={{kind:"stock",left:linked.length+ownLinks(c).length,max:limit}} />. Экипировка и настройка независимы. Если убрать вещь в рюкзак, связь обычно сохраняется.</p>
    {ownLinks(c).map(i=><MechanicRow kind="item" key={i.id} className="bond-choice"
      art={"feature:"+i.id} title={cat.features[i.id]?.name} onTap={()=>onItem(i.uid)} />)}
    {error && <SystemMessage as="p" role="alert">{error}</SystemMessage>}
    {linked.filter(i => i.uid !== item?.uid).map(i => <MechanicRow kind="item" key={i.uid} className="bond-choice"
      art={itemArt(i)} title={inventoryName(i,cat)} onTap={() => onItem(i.uid)} />)}
    {item && <Disclosure><DisclosureSummary>Смена владельца и потеря связи</DisclosureSummary>
      <p>Передача вещи не переносит настройку. Связь прекращается при потере требования, смерти, настройке другим существом или удалении вещи более чем на 100 фт хотя бы на 24 часа.</p>
    </Disclosure>}
  </MechanicCard>;
}
