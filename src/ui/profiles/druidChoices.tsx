import { ECO_ICON } from "../library/Economy";
import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { useState } from "react";
import { useStore } from "../../state/store";
import { markFeatureEffect, healCharacter } from "../../rules/vitals";
import { duration, wild } from "../../rules/profiles/beast";
import { parseDice, formatMod } from "../../rules/dice";
import { ActionModal, actionPrice, commit, reason } from "./divineAction";
import { rollDamage } from "../roll";
import type { ProfileActionProps } from "../abilityProfiles";
import { FeatureSpellCard } from "../tabs/SpellCard";
import { ChoiceTile } from "../library/ChoiceTile";

export const companion = "wild-companion", infection = "spores-fungal-infestation";
export const rebirth = "wildfire-blazing-revival", flame = "wildfire-cauterizing-flames", faces = "moon-thousand-forms";
export const druidChoices = [companion, infection, rebirth, flame, faces];

export function DruidChoice(props: ProfileActionProps) {
  const { c, sheet, card, onClose } = props;
  const [target, set] = useState("");
  const [near, confirm] = useState(false);
  const [self, own] = useState(false);
  const [burn, change] = useState(false);
  const [kind, choose] = useState("");
  const [size, measure] = useState("");
  const key=card.key;
  if (key === faces) return <FeatureSpellCard c={c} sheet={sheet} onClose={onClose}
    sourceKey={key} id="alter-self" classId="druid" ability="wis" cost={0} resource={faces}
    name={card.name+" · без ячейки"}/>;
  const familiar = key === companion;
  const zombie = key === infection;
  const name = self ? c.name : target.trim();
  const cost = { [familiar ? wild : key]: 1 };
  const others = (c.vitals?.features ?? []).filter(e=>e.id.startsWith(infection+"#"));
  const allowedKind = ["Зверь","Гуманоид"].includes(kind);
  const allowedSize = ["Маленький","Средний"].includes(size);
  const blocked = reason(c,sheet,card.economy,cost) ??
    (key === rebirth ? "Выберите при падении хитов до нуля" :
      !name ? "Укажите цель" :
      zombie && (!allowedKind || !allowedSize) ? "Нужен Маленький или Средний зверь или гуманоид" :
      zombie && others.some(e=>e.name.toLowerCase() === ("Зомби · "+name).toLowerCase()) ? "Эта цель уже поднята" :
      !near ? "Подтвердите условие" : null);
  const accept = () => {
    if (blocked) return;
    if (key === flame) {
      rollDamage(card.name, { ...parseDice("2d10"), flat:sheet.mods.wis }, {
        art:"feature:"+key, damageType:burn?"fire":"healing",
        beforeRoll:()=>commit(c,sheet,card.name,"reaction",cost),
        verdict:n=>name+" · "+(burn?"урон огнём ":"лечение ")+Math.max(0,n),
        onResult:r=>{
          if(self&&!burn) useStore.getState().update(c.id,x=>{healCharacter(x,sheet,Math.max(0,r.total));},card.name);
          onClose();
        },
      });
      return;
    }
    if(commit(c,sheet,card.name,card.economy,cost,x=>{
      if(familiar) markFeatureEffect(x,key,"Фамильяр · "+name,duration(x),"Фея");
      if(zombie){
        let index=1;
        while(others.some(e=>e.id===infection+"#"+index))index++;
        markFeatureEffect(x,infection+"#"+index,"Зомби · "+name,3600,"1 хит");
      }
    })) onClose();
  };
  const button = familiar ? `Призвать фею · ${ECO_ICON.action}` : zombie ? `Поднять зомби · ${ECO_ICON.reaction}` :
    (burn ? "Урон огнём" : "Лечение") + " · 2к10 " + formatMod(sheet.mods.wis) + ` · ${ECO_ICON.reaction}`;
  return <ActionModal {...props} blocked={blocked} actionLabel={button} onAccept={accept}
    button={familiar ? "Призвать фею" : zombie ? "Поднять зомби" : burn ? "Нанести урон" : "Лечить"}
    price={actionPrice(c,sheet,card.economy,cost)}
    effects={key===flame ? [{formula:"2к10 "+formatMod(sheet.mods.wis),kind:burn?"damage":"heal",type:burn?"fire":null}] : undefined}>
    <p>{card.summary}</p>
    {key===flame && <>
      <div className="divine-line">
        <ChoiceTile title="Лечение" selected={!burn} onTap={()=>change(false)}/>
        <ChoiceTile title="Огонь" selected={burn} onTap={()=>{ change(true); own(false); }}/>
      </div>
      {!burn && <CheckboxField labelClassName="vital-check" label="Лечить себя" checked={self} onCheckedChange={own}/>}
    </>}
    {!self && <TextField labelClassName="divine-target" maxLength={60} label={familiar?"Вид фамильяра":"Цель"} value={target} onValueChange={set}/>}
    {zombie && <>
      <label>Вид существа<SelectField value={kind} onValueChange={choose}>
        <option value="">Выберите вид</option>{["Зверь","Гуманоид","Другое"].map(k=><option key={k}>{k}</option>)}
      </SelectField></label>
      <label>Размер<SelectField value={size} onValueChange={measure}>
        <option value="">Выберите размер</option>{["Крошечный","Маленький","Средний","Большой и крупнее"].map(k=><option key={k}>{k}</option>)}
      </SelectField></label>
    </>}
    {familiar && <strong>До {duration(c)/3600} ч · без материалов</strong>}
    <CheckboxField labelClassName="vital-check" label={<>{familiar?"Свободное место в 10 фт":zombie?"Существо гибнет в 10 фт":"Вижу, как цель входит в оставшееся пламя"}</>} checked={near} onCheckedChange={confirm}/>
  </ActionModal>;
}
