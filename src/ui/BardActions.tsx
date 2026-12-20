import { SystemMessage } from "./library/Notice";
import { CheckboxField, NumericField, SelectField, TextField } from "./library/Fields";
import { Button } from "./library/Button";
import { useState } from "react";
import { applyBardInspiration, applyCuttingWords, BARD, INFECTIOUS } from "../rules/resources";
import { formatMod, rollDie } from "../rules/dice";
import { trained } from "../rules/profiles/powers";
import { validDie } from "./profiles/powers";
import { actArt } from "../rules/abilityList";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { ActCard } from "../rules/acts";
import { useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { ApplyButton, Facts, MechanicCard, SaveDC } from "./library/Mechanics";
import { abilityReason } from "./AbilityInfo";
import { Balance } from "./Cost";

interface Props { c:Character; sheet: Sheet; card: ActCard; onClose:()=>void; onInfo:(card: ActCard)=>void }
const triggers = {attack:"Атака",check:"Проверка",damage:"Урон",save:"Спасбросок"};
type Trigger = keyof typeof triggers;

export function BardAction({ c,sheet,card,onClose,onInfo }:Props) {
  const [name,setName] = useState("");
  const [range,setRange] = useState("");
  const [hears,setHears] = useState(false);
  const [excluded,setExcluded] = useState(false);
  const [seen,setSeen] = useState(false);
  const [trigger,setTrigger] = useState<Trigger>("attack");
  const [initial,setInitial] = useState("");
  const [rolled,setRolled] = useState("");
  const [done,setDone] = useState<{face:number}>();
  const [message,setMessage] = useState("");
  const [mote,setMote] = useState(false);
  const [successBy,setSuccessBy] = useState("");
  const [success,setSuccess] = useState(false);
  const infectious = card.key === INFECTIOUS;
  const previous = c.resourceEffects?.granted?.filter(g=>g.expires>(c.vitals?.elapsed??0)) ?? [];
  const words = card.key === "cutting-words";
  const stock = sheet.resources.find(r => r.id === (infectious ? INFECTIOUS : BARD));
  const die = Number(sheet.resources.find(r => r.id === BARD)?.die?.slice(1));
  const reason = abilityReason(card,c,sheet);
  const inRange = /^\d+$/.test(range) && Number(range) <= 60;
  const heard = hears && inRange;
  const recipient = name.trim();
  const own = recipient.toLowerCase() === c.name.trim().toLowerCase();
  const hasGift = c.resourceEffects?.granted?.some(g => g.expires > (c.vitals?.elapsed ?? 0) &&
    g.target.toLowerCase() === recipient.toLowerCase());
  const locked = reason || (range && !inRange && "Нужна цель в пределах 60 фт") || (excluded &&
    (words ? "Иммунитет к очарованию" : "У союзника уже есть кость")) ||
    (words ? trigger === "save" && "Не действует на спасброски"
      : own && "Нужен другой получатель" || hasGift && "У союзника уже есть кость");
  const eligible = heard && !locked && !done && (!infectious || (success && !!successBy)) &&
    (words ? seen && /^-?\d+$/.test(initial) && validDie(rolled,die) : recipient.length > 0);
  const confirm = () => {
    if (!eligible || tableActs()) return;
    let ok = false;
    const face = words ? Number(rolled) || rollDie(die) : 0;
    useStore.getState().update(c.id,x => {
      ok = words ? applyCuttingWords(x,sheet,trigger,face) :
        applyBardInspiration(x,sheet,recipient,{mote,successBy:infectious?successBy:undefined});
    }, words ? card.name + " · " + initial + " − " + face + " = " + (Number(initial) - face) :
      infectious ? card.name+" · "+successBy+" → "+recipient : "Вдохновить · " + recipient + (mote?" · частица потенциала":""));
    if (ok) setDone({face});
    else setMessage("Проверьте цель, время и остаток вдохновения.");
  };
  return <MechanicCard kind="ability" mode={done ? "result" : reason ? "blocked" : "apply"} open art={actArt(card,c,sheet)} title={words || infectious ? card.name : "Вдохновить"}
    subtitle={words ? "Реакция до объявления исхода" : infectious ? "Реакция · 10 минут" : "Бонусное действие · 10 минут"} onClose={onClose}
    footer={done ? <ApplyButton intent="secondary" onClick={onClose}>Готово</ApplyButton> :
      <ApplyButton disabled={!eligible} onClick={confirm} price={{kind:"resource",c,sheet,id:infectious?INFECTIOUS:BARD}}>
        {words ? "Вычесть к" + die : "Передать к" + die}
      </ApplyButton>}>
    <div className="aa-form">
      <div className="aa-line">
        <b>Вдохновение барда · <Facts items={{kind:"die",die}}/></b>
        {stock && <Balance left={stock.max-stock.used} max={stock.max} id={stock.id} c={c} sheet={sheet}/>}
        <Button variant="ghost" className="small" onClick={()=>onInfo(card)}>Правило</Button>
      </div>
      {done ? (words ? <>
        <SystemMessage className="aa-result" role="status">
          <strong>{Number(initial)-done.face}</strong>
          <div><b>{triggers[trigger]}</b><span>{initial} − {done.face} = {Number(initial)-done.face}</span></div>
        </SystemMessage>
        <p>Реакция и одна кость вдохновения потрачены.</p>
      </> : <>
        <SystemMessage as="b" role="status">{recipient} получает <Facts items={{kind:"die",die}}/> на <Facts items={{kind:"duration",text:"10 минут"}}/>.</SystemMessage>
        {trained(c, "college-of-eloquence", 6) && <b>Безотказное вдохновение · при провале кость остаётся до прежнего срока.</b>}
        {trained(c,"valor",3) && <b>Боевое вдохновение · вместо добавки к к20 можно увеличить урон оружия или КД против одной атаки за реакцию.</b>}
        {mote && <b>Частица потенциала · <SaveDC ability="ТЕЛ" dc={8+sheet.mods.cha+sheet.prof.value} brief/> · ХАР {formatMod(sheet.mods.cha)}</b>}
        <div>Союзник добавляет кость к атаке, проверке или спасброску после к20, до объявления исхода.</div>
        <div className="aa-note">{infectious ? "Потрачены реакция и применение Заразительного вдохновения." :
          "Бонусное действие и одна кость потрачены."} Получатель отмечает кость у себя.</div>
      </>) : <>
        {infectious && <>
          <label>Кто использовал кость<SelectField value={successBy} onValueChange={setSuccessBy}>
            <option value="">Выберите союзника</option>
            {previous.map(g=><option key={g.target} value={g.target}>{g.target} · к{g.die}</option>)}
          </SelectField></label>
          <label><CheckboxField checked={success} onCheckedChange={setSuccess}/>
            Союзник в пределах 60 фт преуспел в броске с моей костью</label>
        </>}
        {words ? <>
          <label>Бросок
            <SelectField value={trigger} onChange={e=>setTrigger(e.target.value as Trigger)}>
              {Object.entries(triggers).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
            </SelectField>
          </label>
          <label>Итог до вычитания<NumericField value={initial} inputMode="numeric" maxLength={5} onValueChange={setInitial}/></label>
          <label>Грань к{die}, если бросили сами<NumericField value={rolled} inputMode="numeric" maxLength={2} placeholder="Бросить автоматически" onValueChange={setRolled}/></label>
        </> : <label>Союзник<TextField value={name} maxLength={60} autoComplete="off" onValueChange={setName}/></label>}
        <label>Расстояние, фт<NumericField value={range} placeholder="До 60" inputMode="numeric" maxLength={4} onValueChange={setRange}/></label>
        {words && <label><CheckboxField checked={seen} onCheckedChange={setSeen}/>Я вижу цель</label>}
        <label><CheckboxField checked={hears} onCheckedChange={setHears}/>Цель меня слышит</label>
        <label><CheckboxField checked={excluded} onCheckedChange={setExcluded}/>
          {words ? "Иммунитет к очарованию" : "Уже есть кость вдохновения"}</label>
        {!words && trained(c,"college-of-creation",3) && <label><CheckboxField checked={mote}
          onCheckedChange={setMote}/>Создать частицу потенциала · без доплаты</label>}
        {(message || locked) && <SystemMessage as="span" className="aa-reason" role="status">{message || locked}</SystemMessage>}
      </>}
    </div>
  </MechanicCard>;
}
