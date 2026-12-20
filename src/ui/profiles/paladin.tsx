import { SystemSymbol } from "../library/SystemSymbol";
import { SystemMessage } from "../library/Notice";
import { NumericField, TextField } from "../library/Fields";
import { Button, IconButton } from "../library/Button";
import { useState } from "react";
import { actArt } from "../../rules/abilityList";
import { positiveAmount } from "../../rules/combat";
import { rollDie } from "../../rules/dice";
import { GUIDE, INSPIRE, paladin, profile, WRATH } from "../../rules/profiles/paladin";
import { available, classDC, cost, distributionReason, oathCards } from "../../rules/profiles/paladinActions";
import { economyReason } from "../../rules/turn";
import { endSpellEffect } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { ApplyButton, EffectsPreview, Facts, MechanicRow, SaveDC } from "../library/Mechanics";
import { useActInfo, abilityPrice } from "../AbilityInfo";
import type { AfterRollProps } from "./index";
import { change, confirm, type Hero } from "./paladinActions";

export function Distribution({c}: Pick<Hero,"c">) {
  const pool = c.profiles?.paladin?.inspiring;
  const [grants,setGrants] = useState([{target:"Себе",amount:"",distance:"0"}]);
  if (!pool) return null;
  const rows = grants.map(row=>({
    target:row.target.trim(),amount:positiveAmount(row.amount),distance:row.distance.trim()?Number(row.distance):NaN,
  }));
  const error = distributionReason(rows,pool.total);
  const left = pool.total-rows.reduce((n,r)=>n+r.amount,0);
  const submit = () => {
    if (error) return;
    const text = rows.map(r=>r.target+" +"+r.amount).join(", ");
    change(c,"Временные хиты · "+text,x=>{
      if (profile(x).inspiring?.roll !== pool.roll) return false;
      const self = rows.find(r => r.target.toLowerCase()==="себе");
      if (self && self.amount > x.hp.temp) {
        x.hp.temp = self.amount;
        if (x.vitals) delete x.vitals.tempSeconds;
      }
      delete profile(x).inspiring;
    });
  };
  return <div className="pal-form">
    <h3>Впечатляющий удар</h3>
    <EffectsPreview mode="result" parts={[{kind:"temp",dice:[8,8],total:pool.total,
      formula:pool.first+" + "+pool.second+" + "+(pool.total-pool.first-pool.second)}]}/>
    <Facts items={{kind:"range",text:"До 30 фт"}}/>
    <p>Союзники отмечают временные хиты вручную. Для себя укажите «Себе».</p>
    {grants.map((row,i)=>{
      const edit = (patch: Partial<typeof row>)=>setGrants(grants.map((r,j)=>j===i?{...r,...patch}:r));
      return <div key={i}>
        <label>Получатель {i+1}<TextField value={row.target} maxLength={64} onChange={e=>edit({target:e.target.value})}/></label>
        <div className="row">
          <label>Хиты<NumericField inputMode="numeric" value={row.amount} onChange={e=>edit({amount:e.target.value})}/></label>
          <label>Футы<NumericField inputMode="numeric" value={row.distance} onChange={e=>edit({distance:e.target.value})}/></label>
          {grants.length>1 && <IconButton aria-label={"Удалить получателя "+(i+1)}
            onClick={()=>setGrants(grants.filter((_,j)=>i!==j))}><SystemSymbol id="system:remove"/></IconButton>}
        </div>
      </div>;
    })}
    {error && <SystemMessage as="p" role="status">{error}</SystemMessage>}
    <div className="row">
    <Button type="button" disabled={left<=0 || grants.length>=pool.total}
      onClick={()=>setGrants([...grants,{target:"",amount:"",distance:""}])}>Добавить цель</Button>
    <ApplyButton disabled={!!error} onClick={submit}>Распределить {pool.total-left}</ApplyButton>
    </div>
  </div>;
}

function Inspire({c,sheet,roll}: AfterRollProps) {
  const physical = useStore(s=>s.physicalDice);
  const [first,setFirst] = useState("");
  const [second,setSecond] = useState("");
  const info = useActInfo(c,sheet);
  const state = c.profiles?.paladin;
  if (state?.inspiring?.roll===roll.id) return <Distribution c={c}/>;
  if (state?.smiteRoll!==roll.id) return null;
  const card = oathCards(c,sheet).find(a=>a.key===INSPIRE);
  if (!card) return null;
  const reason = economyReason(c,"bonus") || (cost(card)?.left ? "" : "Нет применений Канала");
  const invalid = physical && [first,second].some(x=>positiveAmount(x)<1 || positiveAmount(x)>8);
  const level = paladin(c)!.level;
  const apply = () => {
    if (reason || invalid) return;
    const a = physical?Number(first):rollDie(8), b = physical?Number(second):rollDie(8);
    const total = level+a+b;
    confirm({c,sheet},card,"Впечатляющий удар · "+a+" + "+b+" + "+level+" = "+total,x=>{
      delete profile(x).smiteRoll;
      profile(x).inspiring = {roll:roll.id,total,first:a,second:b};
    });
  };
  return <>
    {physical && !reason && <div className="row">
      <label>Первый к8<NumericField inputMode="numeric" value={first} onValueChange={setFirst}/></label>
      <label>Второй к8<NumericField inputMode="numeric" value={second} onValueChange={setSecond}/></label>
    </div>}
    <MechanicRow kind="ability" art={actArt(card,c,sheet)} title="Впечатляющий удар"
      onTap={apply} onInfo={()=>info.showInfo(card)} price={abilityPrice(card,c,sheet)}
      effects={[{kind:"temp",formula:"2к8 + "+level}]}
      detail={{kind:"price",price:{kind:"bonus",text:"Бонусное действие"}}}
      reason={reason || (invalid ? "Нужны две грани от 1 до 8" : "")}/>
    {info.dialog}
  </>;
}

export function WrathResult({c,sheet}: Hero) {
  const [name,setName] = useState("");
  if (c.concentration!==WRATH || !c.profiles?.paladin?.wrathRoll) return null;
  const dc = classDC(sheet);
  const save = (success: boolean) => {
    change(c,"Гневная кара · МДР Сл "+dc+" · "+(success ? "успех" : "испуг"),x=>{
      delete profile(x).wrathRoll;
      if (success) endSpellEffect(x,WRATH);
      else profile(x).frightened=name.trim() || "Цель удара";
    });
  };
  return <div className="pal-form">
    <h3>Гневная кара · <SaveDC brief ability="МДР" dc={dc}/></h3>
    <label>Имя цели, если известно<TextField maxLength={80} value={name} onValueChange={setName}/></label>
    <div className="row">
      <ApplyButton intent="secondary" onClick={()=>save(false)}>Провал · испуг</ApplyButton>
      <ApplyButton intent="secondary" onClick={()=>save(true)}>Успех · завершить</ApplyButton>
    </div>
  </div>;
}

export function AfterRoll(props: AfterRollProps) {
  const {c,sheet,roll,onBonus} = props;
  const info = useActInfo(c,sheet);
  const state = c.profiles?.paladin;
  const oath = paladin(c)?.subclassId;
  if (oath==="conquest" && roll.contextKind==="attack" && roll.followUp &&
    state?.guidedRoll!==roll.id && !roll.applied?.includes("Направленный удар")) {
    const card = oathCards(c,sheet).find(a=>a.id===GUIDE);
    if (!card) return null;
    const ready = !!available(sheet,cost(card)!.res);
    const apply = () => {
      if (!ready || useStore.getState().lastRoll?.id!==roll.id) return;
      if (confirm({c,sheet},card,"Направленный удар · "+roll.total+" → "+(roll.total+10),
        x=>{profile(x).guidedRoll=roll.id;})) onBonus(10,card.name);
    };
    return <>
      <MechanicRow kind="ability" art={actArt(card,c,sheet)} title={card.name}
        detail={ready && {kind:"check",text:"Атака "+roll.total+" → "+(roll.total+10)}} reason={ready ? null : "Канал потрачен"}
        price={abilityPrice(card,c,sheet)} onTap={apply} onInfo={()=>info.showInfo(card)}/>
      {info.dialog}
    </>;
  }
  return <>
    {state?.wrathRoll===roll.id && <WrathResult c={c} sheet={sheet}/>}
    {oath==="glory" && <Inspire {...props}/>}
  </>;
}
