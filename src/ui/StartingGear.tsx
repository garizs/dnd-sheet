import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { FieldGroup, RadioField, SelectField } from "@garizs/dnd-ui/Fields";
import { useEffect, useState } from "react";
import { catalogFor } from "../data/personal";
import { backgroundOf } from "../rules/background";
import type { Character } from "../rules/character";
import { inventoryName, type Sheet } from "../rules/derive";
import { gearItem } from "../rules/itemGear";
import type { StartItem } from "../rules/types";
import { Art } from "@garizs/dnd-ui/Art";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { ApplyButton, MechanicPrice, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import "./StartingGear.css";

type GearStepProps = {
  c: Character; sheet: Sheet; initialGold: number; packed?: boolean;
  upd: (fn: (draft: Character) => void) => void;
  takeRef: { current: (() => void) | null };
  onReset?: () => void;
  onReady?: (ready: boolean) => void;
};

export function GearStep({ c, sheet, initialGold, packed, upd, takeRef, onReset, onReady }: GearStepProps) {
  const cat = catalogFor(c);
  const cls = cat.classes[c.classes[0]?.classId];
  const bg = backgroundOf(c, cat);
  const sets = cls?.startOptions ?? [];
  const [picks, setPicks] = useState<number[]>(() => sets.map(() => 0));
  const [choices, setChoices] = useState<Record<string, string>>({});
  const has = !!c.startingGear || (packed && c.inventory.length > 0);
  const trained = (id: string) => {
    const eq = cat.equipment[id];
    const profs = sheet.profs;
    if (eq?.weapon) return profs.has(`${eq.weapon.cat}-weapons`) || profs.has(`${id}s`) || profs.has(id);
    if (eq?.armor) return eq.armor.cat === "shield" ? profs.has("shields") : profs.has(`${eq.armor.cat}-armor`) || profs.has("all-armor");
    return true;
  };
  const options = (id: string) => (cat.ref.categoryItems[id] ?? []).filter(key => cat.equipment[key]);
  const picked = (id: string, category: string) => {
    const list = options(category);
    return list.includes(choices[id]) ? choices[id] : list.find(trained) ?? list[0];
  };
  const label = (it: StartItem) => {
    if (it.category === undefined) return (cat.equipment[it.id]?.name ?? it.id) + (it.qty > 1 ? ` ×${it.qty}` : "");
    return (it.n > 1 ? `${it.n} × ` : "") + (cat.ref.categories[it.category] ?? it.category) + " на выбор";
  };

  const given = [...(cls?.startEquip ?? []), ...(bg?.equipment ?? [])];
  const add = [...given];
  const missing: string[] = [];
  sets.forEach((set, row) => {
    const opt = set.options[picks[row]] ?? set.options[0];
    if (!opt) missing.push(`Выбор ${row + 1}`);
    opt?.forEach((it, col) => {
      if (it.category === undefined) add.push(it);
      else for (let n = 0; n < it.n; n++) {
        const id = picked(`${row}:${col}:${n}`, it.category);
        if (id) add.push({ id, qty: 1 });
        else missing.push(label(it));
      }
    });
  });
  for (const it of add) if (!cat.equipment[it.id]) missing.push(it.id);
  const ready = !!has || (!!cls && !missing.length);
  useEffect(() => { onReady?.(ready); }, [ready, onReady]);
  takeRef.current = !ready || has ? null : () => upd(x => {
    if (x.startingGear || (packed && x.inventory.length)) return;
    const items = add.flatMap(({ id, qty }) => {
      const eq = cat.equipment[id];
      if (!packed && eq.contents?.length) return eq.contents.map(p => gearItem(p.id, null, p.qty * qty));
      return [gearItem(id, null, qty)];
    });
    const trainedItems = items.filter(i => trained(i.baseId!));
    const armor = (id: string) => cat.equipment[id]?.armor;
    const best = trainedItems.filter(i => armor(i.baseId!) && armor(i.baseId!)!.cat !== "shield")
      .sort((a, b) => armor(b.baseId!)!.base - armor(a.baseId!)!.base)[0];
    if (best && !x.inventory.some(i => i.equipped && armor(i.baseId!) && armor(i.baseId!)!.cat !== "shield")) best.equipped = true;
    const shield = trainedItems.find(i => i.baseId === "shield");
    if (shield && !x.inventory.some(i => i.equipped && i.baseId === "shield")) shield.equipped = true;
    for (const w of trainedItems.filter(i => cat.equipment[i.baseId!]?.weapon).slice(0, 2)) w.equipped = true;
    x.inventory.push(...items);
    x.money.gp += bg?.gold ?? 0;
    x.startingGear = x.created || packed ? { uids: [], gp: 0 } :
      { uids: items.map(i => i.uid), gp: x.money.gp - initialGold };
  });

  if (has) return <div className="gear-start">
    <p>Снаряжение уже получено. Управлять им можно во вкладке «Вещи».</p>
    {onReset && <ApplyButton intent="secondary" onClick={onReset}>Выбрать заново</ApplyButton>}
    <div className="game-group">{c.inventory.map(it => <MechanicRow kind="item" key={it.uid}
      art={itemArt(it)} size={36} title={inventoryName(it,cat) + (it.qty > 1 ? ` ×${it.qty}` : "")}
      detail={it.equipped && {kind:"positive",text:"Надето"}} />)}</div>
  </div>;

  return <div className="gear-start">
    {sets.map((set, row) => <FieldGroup className="game-group" key={row} legend={<>Выбор {row + 1}</>}>
      {set.options.map((opt, col) => <div key={col}>
        <label className="gear-given">
          <RadioField name={`gear-${row}`} checked={(picks[row] ?? 0) === col}
            onChange={() => setPicks(p => sets.map((_, i) => i === row ? col : p[i] ?? 0))} />
          <span>{opt.map(label).join(" + ")}</span>
          {opt[0]?.id && <Art art={`item:${opt[0].id}`} size={36} />}
        </label>
        {(picks[row] ?? 0) === col && opt.map((it, i) => it.category &&
          Array.from({ length: it.n }, (_, n) => {
            const key = `${row}:${i}:${n}`;
            const category = it.category!;
            const current = picked(key, category);
            return <div className="gear-given" key={key}>
              {current && <Art art={`item:${current}`} size={32} />}
              <SelectField aria-label={`${label(it)} · ${n + 1}`} value={current ?? ""}
                onChange={e => setChoices({ ...choices, [key]: e.target.value })}>
                {options(category).map(id => <option value={id} key={id}>{cat.equipment[id]?.name}{trained(id) ? "" : " (нет владения)"}</option>)}
              </SelectField>
            </div>;
          }))}
      </div>)}
    </FieldGroup>)}
    <h3>Также получите</h3>
    <div className="game-group">{given.map((it,i)=><MechanicRow kind="item" key={i}
      art={`item:${it.id}`} size={34} title={label(it)} />)}
      {!!bg?.gold && <div className="gear-given"><MechanicPrice value={{kind:"money",text:`${bg.gold} зм`}} /><span>{bg.name}</span></div>}
    </div>
    <p className="faint">Подходящие доспех и оружие будут надеты. {packed ? "Набор можно распаковать из карточки." : "Содержимое наборов попадёт в рюкзак отдельными вещами."}</p>
    {!ready && <SystemMessage as="p" role="alert">Не хватает вариантов выбора. {missing.join(", ")}</SystemMessage>}
  </div>;
}
