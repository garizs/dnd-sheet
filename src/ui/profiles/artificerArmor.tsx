import { useState } from "react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import type { Shoot } from "../attackProfiles";
import { weaponArt } from "../tabs/useWeaponAttack";
import { armorMode, artisan, artLevel, field, freeHand, model, perfected, pull } from "../../rules/profiles/artificer";
import { activateGuardian, guardianReason } from "../../rules/profiles/artificerUse";
import { useStore } from "../../state/store";
import { GameRow } from "../GameRow";
import { Sheet as Modal } from "../common";

type Props={c:Character; sheet:Sheet};
type Power=typeof field|typeof pull;
const name=(power:Power)=>power===field?"Защитное поле":"Притяжение Стража";
const icon=(power:Power)=>"feature:"+(power===field?model:perfected);
const meter=(c:Character,sheet:Sheet,power:Power)=>(sheet.prof.value-(c.used[power]??0))+"/"+sheet.prof.value;

export function Guardian({c,sheet,power,onClose}:Props&{power:Power;onClose:()=>void}){
  const [distance,range]=useState("");
  const [result,answer]=useState("");
  const [move,set]=useState("0");
  const [confirm,check]=useState(false);
  const update=useStore(s=>s.update);
  const limit=Math.min(Math.max(0,+distance-5),25);
  const blocked=guardianReason(c,sheet,power)||(power===field?
    c.hp.temp&&!confirm?"Выберите замену временных хитов.":null:
    !distance||+distance<0||+distance>30||!confirm?"Нужна видимая цель в пределах 30 фт.":!result?"Укажите исход спасброска.":
    result==="failed"&&(!move||+move<0||+move>limit)?"Проверьте расстояние перемещения.":null);
  return <Modal open title={name(power)} subtitle={meter(c,sheet,power)+" · долгий отдых"} art={icon(power)} onClose={onClose}
    footer={<button className="primary" disabled={!!blocked} onClick={()=>{
      const after=result==="failed"?+distance-Number(move):undefined;
      update(c.id,x=>{activateGuardian(x,sheet,power,after);},name(power));onClose();
    }}>{power===field?"Получить хиты · бонусное действие":"Потратить реакцию"}</button>}>
    <div className="aa-form">
      {power===field?<><p>{artLevel(c)} временных хитов. Они исчезнут при снятии особого доспеха.</p>
        {!!c.hp.temp&&<label><input type="checkbox" checked={confirm} onChange={e=>check(e.target.checked)}/>
          Заменить нынешние {c.hp.temp} временных хитов</label>}</>:<>
        <label>Расстояние до цели, фт<input value={distance} type="number" inputMode="numeric" onChange={e=>{
          range(e.target.value);set(String(Math.min(25,Math.max(0,+e.target.value-5))));
        }}/></label>
        <label><input type="checkbox" checked={confirm} onChange={e=>check(e.target.checked)}/>
          Вижу существо не больше Огромного. Оно заканчивает ход.</label>
        <label>СИЛ против {8+sheet.prof.value+sheet.mods.int}<select value={result} onChange={e=>answer(e.target.value)}>
          <option value="">Выберите исход</option><option value="failed">Провал</option><option value="passed">Успех</option>
        </select></label>
        {result==="failed"&&<><label>Притянуть по прямой в свободное место, до {limit} фт
          <input type="number" inputMode="numeric" value={move} onChange={e=>set(e.target.value)}/></label>
          <p>{+distance-Number(move)<=5?"В пределах 5 фт · одна рукопашная атака той же реакцией.":"Цель дальше 5 фт."}</p></>}
      </>}
      {blocked&&<p>{blocked}</p>}
    </div>
  </Modal>;
}

export function ArmorActions({c,sheet,shoot}:Props&{shoot:Shoot}) {
  const [panel,open]=useState<Power>();
  const update=useStore(s=>s.update);
  const s=c.profiles?.artificer;
  const mode=armorMode(c);
  if(mode==="infiltrator"&&s?.shine) return <div className="aa-form">
    <p>Мерцание · до начала вашего хода цель атакует вас с помехой. Следующая атака по ней с преимуществом и +1к6 электричеством.</p>
    {s.shine!=="rolling"&&<>
      <label><input type="checkbox" checked={s.shine==="selected"} onChange={e=>{
        const selected=e.target.checked;
        update(c.id,x=>{artisan(x).shine=selected?"selected":"pending";},"Цель Мерцания");
      }}/>Атакую подсвеченную цель</label>
      <button onClick={()=>update(c.id,x=>{delete artisan(x).shine;},"Мерцание использовано")}>Союзник уже атаковал цель</button>
    </>}
  </div>;
  if(mode!=="guardian")return null;
  const powers:Power[]=c.turn?.outsideTurn?(artLevel(c)>=15?[pull]:[]):[field];
  return <>
    {!freeHand(c)&&<p>Для Громовой перчатки освободите руку.</p>}
    {powers.map(key=><GameRow key={key} title={name(key)} art={icon(key)} price={meter(c,sheet,key)}
      detail={guardianReason(c,sheet,key)??(key===field?artLevel(c)+" временных хитов · бонусное действие":"Реакция · существо в 30 фт")}
      muted={!!guardianReason(c,sheet,key)} onTap={()=>open(key)} onInfo={()=>open(key)}/>)}
    {panel&&<Guardian c={c} sheet={sheet} power={panel} onClose={()=>open(undefined)}/>}
    {!!c.turn?.once?.["armorer-grasp"]&&c.turn?.reaction==="Притяжение Стража"&&sheet.attacks.filter(a=>a.melee).map(a=><GameRow key={a.uid}
      art={weaponArt(c,a)}
      title={"После притяжения · "+a.name}
      detail="В пределах 5 фт · реакция уже оплачена" onTap={()=>shoot(a,"grasp")}/> )}
  </>;
}
