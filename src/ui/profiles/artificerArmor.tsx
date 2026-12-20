import { CheckboxField, NumericField, SelectField } from "../library/Fields";
import { useState } from "react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import type { Shoot } from "../attackProfiles";
import { weaponArt } from "../tabs/useWeaponAttack";
import { armorMode, artisan, artLevel, field, freeHand, model, perfected, pull } from "../../rules/profiles/artificer";
import { activateGuardian, guardianReason } from "../../rules/profiles/artificerUse";
import { useStore } from "../../state/store";
import { ApplyButton, MechanicCard, MechanicRow, SaveDC, weaponEffects, type Price } from "../library/Mechanics";

type Props={c:Character; sheet:Sheet};
type Power=typeof field|typeof pull;
const name=(power:Power)=>power===field?"Защитное поле":"Притяжение Стража";
const icon=(power:Power)=>"feature:"+(power===field?model:perfected);
const meter=(c:Character,sheet:Sheet,power:Power):Price=>({kind:"stock",compact:true,id:power,c,sheet,left:sheet.prof.value-(c.used[power]??0),max:sheet.prof.value});
const payment=(power:Power):Price=>power===field?{kind:"bonus",text:"Бонусное действие"}:{kind:"reaction",text:"Реакция"};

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
  return <MechanicCard kind="ability" mode={blocked ? "blocked" : "apply"} open title={name(power)} art={icon(power)} onClose={onClose}
    price={{kind:"all",prices:[payment(power),{kind:"resource",id:power,c,sheet}]}} reason={blocked} detail={[{kind:"price",price:meter(c,sheet,power)},"Долгий отдых"]}
    effects={power===field?[{kind:"temp",formula:String(artLevel(c))}]:undefined}
    footer={<ApplyButton intent="primary" aria-label={power===field?"Получить хиты · бонусное действие":"Потратить реакцию"} disabled={!!blocked} onClick={()=>{
      const after=result==="failed"?+distance-Number(move):undefined;
      update(c.id,x=>{activateGuardian(x,sheet,power,after);},name(power));onClose();
    }}>{power===field?"Получить хиты":"Потратить реакцию"}</ApplyButton>}>
    <div className="aa-form">
      {power===field?<><p>Хиты исчезнут при снятии особого доспеха.</p>
        {!!c.hp.temp&&<label><CheckboxField checked={confirm} onCheckedChange={check}/>
          Заменить нынешние {c.hp.temp} временных хитов</label>}</>:<>
        <label>Расстояние до цели, фт<NumericField value={distance} type="number" inputMode="numeric" onChange={e=>{
          range(e.target.value);set(String(Math.min(25,Math.max(0,+e.target.value-5))));
        }}/></label>
        <label><CheckboxField checked={confirm} onCheckedChange={check}/>
          Вижу существо не больше Огромного. Оно заканчивает ход.</label>
        <label><SaveDC ability="СИЛ" dc={8+sheet.prof.value+sheet.mods.int} /><SelectField aria-label={"СИЛ против "+(8+sheet.prof.value+sheet.mods.int)} value={result} onValueChange={answer}>
          <option value="">Выберите исход</option><option value="failed">Провал</option><option value="passed">Успех</option>
        </SelectField></label>
        {result==="failed"&&<><label>Притянуть по прямой в свободное место, до {limit} фт
          <NumericField type="number" inputMode="numeric" value={move} onValueChange={set}/></label>
          <p>{+distance-Number(move)<=5?"В пределах 5 фт · одна рукопашная атака той же реакцией.":"Цель дальше 5 фт."}</p></>}
      </>}
    </div>
  </MechanicCard>;
}

export function ArmorActions({c,sheet,shoot}:Props&{shoot:Shoot}) {
  const [panel,open]=useState<Power>();
  const update=useStore(s=>s.update);
  const s=c.profiles?.artificer;
  const mode=armorMode(c);
  if(mode==="infiltrator"&&s?.shine) return <div className="aa-form">
    <MechanicRow kind="effect" title="Мерцание" art={icon(pull)}
      effects={[{formula:"1к6",type:"lightning",conditional:true,note:"Следующая атака с преимуществом"}]}
      detail="До начала вашего хода цель атакует вас с помехой." />
    {s.shine!=="rolling"&&<>
      <label><CheckboxField checked={s.shine==="selected"} onChange={e=>{
        const selected=e.target.checked;
        update(c.id,x=>{artisan(x).shine=selected?"selected":"pending";},"Цель Мерцания");
      }}/>Атакую подсвеченную цель</label>
      <ApplyButton intent="secondary" onClick={()=>update(c.id,x=>{delete artisan(x).shine;},"Мерцание использовано")}>Союзник уже атаковал цель</ApplyButton>
    </>}
  </div>;
  if(mode!=="guardian")return null;
  const powers:Power[]=c.turn?.outsideTurn?(artLevel(c)>=15?[pull]:[]):[field];
  return <>
    {!freeHand(c)&&<p>Для Громовой перчатки освободите руку.</p>}
    {powers.map(key=><MechanicRow kind="ability" key={key} title={name(key)} art={icon(key)} price={{kind:"resource",id:key,c,sheet}}
      effects={key===field?[{kind:"temp",formula:String(artLevel(c))}]:undefined}
      detail={[{kind:"price",price:payment(key)}, {kind:"price",price:meter(c,sheet,key)}, key===pull&&{kind:"range",text:"Существо в 30 фт"}]}
      reason={guardianReason(c,sheet,key)} onTap={()=>open(key)} onInfo={()=>open(key)}/>)}
    {panel&&<Guardian c={c} sheet={sheet} power={panel} onClose={()=>open(undefined)}/>}
    {!!c.turn?.once?.["armorer-grasp"]&&c.turn?.reaction==="Притяжение Стража"&&sheet.attacks.filter(a=>a.melee).map(a=><MechanicRow kind="weapon" key={a.uid} effects={weaponEffects(a)} price={{kind:"attack",bonus:a.toHit.value}}
      art={weaponArt(c,a)}
      title={"После притяжения · "+a.name}
      detail="В пределах 5 фт · реакция уже оплачена" onTap={()=>shoot(a,"grasp")}/> )}
  </>;
}
