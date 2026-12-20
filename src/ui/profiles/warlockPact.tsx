import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { type Character } from "../../rules/character";
import { derive, type Sheet } from "../../rules/derive";
import { BLADE, CHAIN, TALISMAN, PROTECT, createPactBlade, giveAttack, talismanBonus } from "../../rules/profiles/warlockPact";
import { profile, ownPowers, profileEvent } from "../../rules/profiles/powers";
import { formatDice, parseDice, rollDie } from "../../rules/dice";
import { economyReason } from "../../rules/turn";
import { useStore } from "../../state/store";
import type { AfterRollProps } from "./index";
import type { ProfileActionProps } from "../abilityProfiles";
import { NumberField, PowerForm, usePowerChange, validDie } from "./powers";
import { Balance } from "../Cost";
import { ApplyButton, MechanicRow } from "../library/Mechanics";

type Hero = {c:Character;sheet:Sheet};
export function CreateBlade(props:ProfileActionProps) {
  const {c,sheet}=props;
  const {apply,result,error}=usePowerChange(c);
  const [weapon,pick]=useState("");
  const [free,setFree]=useState(false);
  const options=catalogFor(c).equipmentList.filter(e=>e.weapon?.range==="melee").sort((a,b)=>a.name.localeCompare(b.name,"ru"));
  const current=sheet.items.find(i=>i.item.uid===profile(c).blade);
  const why=economyReason(c,"action") || ((c.pendingAttack || c.pendingSpell) && "Сначала завершите начатое действие");
  return <PowerForm {...props} enabled={!!weapon && free && !why} label="Создать оружие" result={result}
    note={error || why || undefined} confirm={()=>apply("Оружие договора",x=>{
      const name=createPactBlade(x,weapon,free);
      if (name) return name+" · оружие договора. Атака доступна после восстановления действия.";
    })}>
    <label>Оружие договора<SelectField value={weapon} onValueChange={pick}>
      <option value="">Выберите оружие</option>
      {options.map(o=><option key={o.id} value={o.id}>{o.name}{o.weapon?.dice && " · "+formatDice(parseDice(o.weapon.dice))}</option>)}
    </SelectField></label>
    {current && <span>Прежнее оружие договора исчезнет · {current.base?.name}.</span>}
    <label><CheckboxField checked={free} onCheckedChange={setFree}/>Рука свободна</label>
    <small>Вы владеете этим оружием. Оно считается магическим для преодоления сопротивления и иммунитета.</small>
  </PowerForm>;
}

export function PactGear({c,sheet}:Hero) {
  const [name,setName]=useState("");
  const p=profile(c);
  const blade=sheet.items.find(i=>i.item.uid===p.blade);
  const talisman=sheet.features.some(f=>f.feature.id===TALISMAN);
  if (!blade && !talisman) return null;
  return <div className="power-list">
    {blade && <MechanicRow kind="item" art={"feature:"+BLADE} title={blade.base?.name ?? "Оружие договора"}
      detail={"Оружие договора · "+(blade.item.equipped?"в руках":"в снаряжении")}/>}
    {talisman && <Disclosure className="power-events"><DisclosureSummary>Талисман · {p.talismanHolder ?? "на мне"}</DisclosureSummary>
      <div className="power-form">
        <span>Носитель может прибавить к4 к проваленной проверке характеристики.</span>
        {!p.talismanHolder && <TextField maxLength={100} autoComplete="off" label="Кому передать" value={name} onValueChange={setName}/>}
        <ApplyButton intent="secondary" disabled={!p.talismanHolder && (!name.trim() || name.trim()===c.name.trim())}
          onClick={()=>useStore.getState().update(c.id,x=>{
            const next=ownPowers(x);
            if (next.talismanHolder!==p.talismanHolder) return;
            if (p.talismanHolder) delete next.talismanHolder;
            else next.talismanHolder=name.trim();
            profileEvent(x,TALISMAN,"Носитель талисмана",next.talismanHolder??c.name);
          })}>{p.talismanHolder?"Надеть на себя":"Передать"}</ApplyButton>
      </div>
    </Disclosure>}
  </div>;
}

export function TalismanGift({c,sheet,roll,onBonus}:AfterRollProps) {
  const [failed,fail]=useState(false);
  const [face,change]=useState("");
  const save=roll.contextKind==="save";
  const id=save?PROTECT:TALISMAN;
  const pool=sheet.resources.find(r=>r.id===id);
  const label=save?"Защита талисмана":"Договор талисмана";
  if (!pool || profile(c).talismanHolder || roll.applied?.includes(label)) return null;
  return <Disclosure className="power-events">
    <DisclosureSummary>{label} · <Balance compact id={pool.id} c={c} sheet={sheet} die={4} left={pool.max-pool.used} max={pool.max}/></DisclosureSummary>
    <div className="power-form">
      <label><CheckboxField checked={failed} onCheckedChange={fail}/>
        {save?"Спасбросок провален":"Проверка провалена"}</label>
      <NumberField label="Грань к4, если бросили сами" max={4} value={face} set={change}/>
      <ApplyButton intent="secondary" price={{kind:"resource",id,c,sheet}} disabled={!failed || pool.max<=pool.used || !validDie(face,4)} onClick={()=>{
        const state=useStore.getState();
        if (state.lastRoll?.id!==roll.id || state.lastRoll.applied?.includes(label)) return;
        let ok=false;
        const n=Number(face)||rollDie(4);
        state.update(c.id,x=>{ok=talismanBonus(x,sheet,id,save?"save":"check",failed,n);},label+" · +"+n);
        if (ok) onBonus(n,label);
      }}>
        {face?"Добавить "+face:"Бросить и добавить к4"}</ApplyButton>
    </div>
  </Disclosure>;
}

const forms=["Бес","Псевдодракон","Квазит","Спрайт","Ворон","Кот","Краб","Крыса","Ласка","Летучая мышь","Лягушка",
  "Морской конёк","Осьминог","Паук","Рыба","Сова","Ядовитая змея","Ястреб","Ящерица"];
export function ChainFamiliar({c,sheet}:Hero) {
  const [form,set]=useState("");
  const pet=profile(c).familiar;
  if (!pet || !sheet.features.some(f=>f.feature.id===CHAIN)) return null;
  const available=giveAttack(structuredClone(c),sheet);
  return <div className="power-form">
    <MechanicRow kind="companion" art={"feature:"+CHAIN} size={26} title={"Фамильяр · "+pet.form}/>
    {pet.choosing ? <>
      <label>Форма фамильяра<SelectField value={form} onValueChange={set}>
        <option value="">Выберите форму</option>{forms.map(s=><option key={s}>{s}</option>)}
      </SelectField></label>
      <small>При накладывании израсходованы материалы на 10 зм. Монеты повторно не списываются.</small>
      <ApplyButton intent="secondary" disabled={!form} onClick={()=>useStore.getState().update(c.id,x=>{
        const live=profile(x).familiar;
        if (!live?.choosing || !forms.includes(form)) return;
        live.form=form;
        delete live.choosing;
        profileEvent(x,CHAIN,"Форма фамильяра",form);
      })}>Подтвердить форму</ApplyButton>
    </> : <>
      <ApplyButton intent="secondary" price={{kind:"reaction",text:"Реакция фамильяра"}} disabled={!available} onClick={()=>useStore.getState().update(c.id,x=>{
        giveAttack(x,derive(x));
      },"Атака фамильяра")}>Уступить одну атаку</ApplyButton>
      {pet.reacted ? <>
        <small>Реакция фамильяра потрачена. Его бросок и урон определите по форме.</small>
        <ApplyButton intent="secondary" onClick={()=>useStore.getState().update(c.id,x=>{
          const live=profile(x).familiar;
          if (live) delete live.reacted;
        })}>Начался ход фамильяра · вернуть реакцию</ApplyButton>
      </> : !available && <small>Нужна свободная атака в действии «Атака».</small>}
    </>}
  </div>;
}
