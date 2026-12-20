import { ECO_ICON } from "../library/Economy";
import { CheckboxField, NumericField, SelectField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useId, useState } from "react";
import { fileForArt } from "../../data/art";
import { catalogFor } from "../../data/personal";
import { derive, inventoryName } from "../../rules/derive";
import { positiveAmount } from "../../rules/combat";
import { economyReason } from "../../rules/turn";
import { effectTime } from "../../rules/vitals";
import { beasts, crText, costOfForm, druid, duration, formLimit, moon, movement, takeBody, wild,
  type Beast, type EquipmentMode } from "../../rules/profiles/beast";
import { Art, itemArt } from "../Art";
import { ResourceBar } from "../Resources";
import type { ProfileActionProps } from "../abilityProfiles";
import { MechanicCard, MechanicRow, Facts, EconomyMark } from "../library/Mechanics";
import { ActionModal, actionPrice, commit, reason } from "./divineAction";

export const combatShape = "moon-combat-wild-shape";
export const elemental = "moon-elemental-wild-shape";
export const regular = (key: string) => key.startsWith("wild-shape-cr-");
export const shapeCard = (key: string) => regular(key) || key === combatShape || key === elemental;

const manual: Beast = { name: "", id: "", ac: 0, hp: 0, cr: 0, speeds: {}, hd: "", scores: { str: 10, dex: 10, con: 10 },
  profs: {}, resists: [], immune: [], vulnerable: [], senses: {}, attacks: [] };

export function ShapePicker(props: ProfileActionProps) {
  const { c, sheet, onClose, card } = props;
  const [search, find] = useState("");
  const [chosen, select] = useState<Beast>();
  const [seen, mark] = useState(false);
  const [economy, time] = useState<"action" | "bonus">(
    moon(c) && !regular(card.key) && !economyReason(c, "bonus") ? "bonus" : "action");
  const [modes, equip] = useState<Record<string, EquipmentMode>>({});
  const equipmentHint = useId();
  const known = c.profiles?.divine?.wildSeen ?? [];
  const label = card.key === combatShape ? "Боевой дикий облик" : "Дикий облик";
  const unlimited = sheet.resources.some(r => r.id === wild && r.unlimited);
  const options = beasts.filter(b => (!b.elemental || moon(c) && (druid(c)?.level ?? 0) >= 10) &&
      b.name.toLocaleLowerCase("ru").replaceAll("ё", "е").includes(search.toLocaleLowerCase("ru").trim().replaceAll("ё", "е")))
    .sort((a, b) => Number(known.includes(b.id)) - Number(known.includes(a.id))
      || Number(!!b.elemental) - Number(!!a.elemental) || a.name.localeCompare(b.name, "ru"));
  const back = () => { select(undefined); mark(false); };
  return <>
    <MechanicCard kind="ability" mode="choose" open title={label} art={"feature:" + card.key} onClose={onClose} className="divine-modal"
      footer={<Button variant="secondary" onClick={() => select({ ...manual })}>Вручную с мастером</Button>}>
      <div className="divine-stack">
        <div className="divine-head">
          <Facts items={{kind:"duration",text:"До "+effectTime(duration(c))}}/>
          <ResourceBar c={c} sheet={sheet} id={wild} compact/>
        </div>
        <TextField aria-label="Поиск облика" placeholder="Найти зверя" value={search} onValueChange={find}/>
        {!options.length && <p>Такого облика нет в списке. Можно ввести параметры вручную.</p>}
        {options.map(b => {
          const needs = costOfForm(b);
          const why = formLimit(c, b) || reason(c, sheet, "none", { [wild]: needs }) || (!known.includes(b.id) && !b.elemental ? "Не видели" : null);
          return <div key={b.id} data-shape={b.id}>
            <MechanicRow kind="choice" title={b.name} art={"beast:"+b.id}
              detail={["ПО "+crText(b.cr),b.hp+" хитов",{kind:"armor",text:"КД "+b.ac},{kind:"speed",text:movement(b)}]}
              price={!unlimited && {kind:"resource",id:wild,n:needs,c,sheet}} reason={why}
              onTap={() => { select(b); mark(!!b.elemental || known.includes(b.id)); }}/>
          </div>;
        })}
      </div>
    </MechanicCard>
    {chosen && (() => {
      const cost = costOfForm(chosen);
      const manual = !chosen.id;
      const equipped = c.inventory.filter(item => item.equipped);
      // Worn equipment and active spells can change the final AC. Preview the same
      // transformation on a separate character without touching any spent resources.
      const preview = structuredClone(c);
      takeBody(preview, chosen, modes);
      const projected = manual ? undefined : derive(preview);
      const blocked = formLimit(c, chosen) || reason(c, sheet, economy, { [wild]: cost }) ||
        (manual && (!chosen.name.trim() || !chosen.ac || !chosen.hp) ? "Укажите имя, КД и хиты" : "") ||
        (!seen ? "Подтвердите встречу и параметры облика" : null);
      const accept = () => {
        if (!blocked && commit(c, sheet, label + " · " + chosen.name.trim(), economy, { [wild]: cost },
          x => takeBody(x, { ...chosen, name: chosen.name.trim() }, modes))) onClose();
      };
      return <ActionModal {...props} bare onClose={back} name={manual ? "Вручную с мастером" : chosen.name}
        button={chosen.id === "dire-wolf" ? "Стать волком" : "Принять облик"}
        actionLabel={(chosen.id === "dire-wolf" ? "Стать волком" : "Принять облик")+" · "+(economy==="bonus"?ECO_ICON.bonus:ECO_ICON.action)+" · "+(unlimited?"Без ограничений":cost)}
        price={actionPrice(c,sheet,economy,{[wild]:cost})}
        onAccept={accept} blocked={blocked}>
        {manual ? <>
          <TextField labelClassName="divine-target" maxLength={60} label="Название" value={chosen.name} onValueChange={name => select({ ...chosen, name })}/>
          <div className="divine-line">
            <label>КД<NumericField inputMode="numeric" value={chosen.ac || ""} onChange={e => select({ ...chosen, ac: positiveAmount(e.target.value) })}/></label>
            <label>Хиты<NumericField inputMode="numeric" value={chosen.hp || ""} onChange={e => select({ ...chosen, hp: positiveAmount(e.target.value) })}/></label>
            <label>ТЕЛ<NumericField type="number" value={chosen.scores.con || ""} onChange={e => select({ ...chosen, scores: { ...chosen.scores, con: positiveAmount(e.target.value) } })}/></label>
          </div>
          <p>Уточните вид, ПО, ограничения и действия у мастера. Вручную учитываются КД, хиты и ТЕЛ. Атаки и перемещение отмечайте отдельно.</p>
        </> : <div className="divine-center">
          {fileForArt("beast:" + chosen.id) && <Art art={"beast:" + chosen.id} size={88}/>}
          <Facts items={[{kind:"armor",text:"КД "+sheet.ac.value+" → "+projected?.ac.value},
            "Хиты тела",{kind:"price",price:{kind:"stock",left:chosen.hp,max:chosen.hp}}]}/>
          <Facts items={{kind:"speed",text:movement(chosen)}}/>
          <Facts items={["СИЛ "+chosen.scores.str,"ЛОВ "+chosen.scores.dex,"ТЕЛ "+chosen.scores.con]}/>
          <Facts items={[{kind:"die",die:Number(chosen.hd.split("d")[1]),text:chosen.hd.replace("d", "к")},{kind:"duration",text:"до "+effectTime(duration(c))}]}/>
        </div>}
        {!chosen.elemental && <CheckboxField labelClassName="vital-check" label="Видели зверя · согласовано с мастером" checked={seen} onCheckedChange={mark}/>}
        <div className="divine-line">
          <Button disabled={!!economyReason(c, "action")} pressed={economy === "action"} onClick={() => time("action")}><EconomyMark kind="action"/> Действие</Button>
          {moon(c) && <Button disabled={!!economyReason(c, "bonus")} pressed={economy === "bonus"} onClick={() => time("bonus")}><EconomyMark kind="bonus"/> Бонус</Button>}
        </div>
        {equipped.map(it => <label key={it.uid}>
          <span className="divine-line"><Art art={itemArt(it)} size={25}/>{inventoryName(it, catalogFor(c))}</span>
          <SelectField aria-describedby={equipmentHint} value={modes[it.uid] ?? "merged"}
            onChange={e => equip({ ...modes, [it.uid]: e.target.value as EquipmentMode })}>
            <option value="merged">Слить</option>
            <option value="ground">Оставить</option>
            <option value="worn">Носить</option>
          </SelectField>
        </label>)}
        {equipped.length > 0 && <small id={equipmentHint}>
          Носить вещи в облике можно с разрешения мастера. Слитые с обликом вещи временно теряют свойства.
          Оставленные на земле придётся подобрать и надеть.
        </small>}
      </ActionModal>;
    })()}
  </>;
}
