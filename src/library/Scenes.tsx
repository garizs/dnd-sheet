import { resourcePrice, poolScale } from "../rules/resourceView";
import { rollView } from "../ui/rollView";
import { HeroBalance } from "../ui/Cost";
import { SelectField } from "@garizs/dnd-ui/Fields";
import { Button, IconButton } from "@garizs/dnd-ui/Button";
import { useState } from "react";
import type { Resource } from "../rules/derive";
import { RecoveryCell, ResourceScale, SlotPrice } from "@garizs/dnd-ui/Cost";
import { CheckRow, PassiveScore, StatScore } from "@garizs/dnd-ui/StatScore";
import { StatusGroup } from "@garizs/dnd-ui/StatusGroup";
import { ChoiceTile } from "@garizs/dnd-ui/ChoiceTile";
import { FeatureTile } from "@garizs/dnd-ui/FeatureTile";
import { RulesText } from "@garizs/dnd-ui/RulesText";
import type { Awards } from "./cases";
import { damageKinds, family, fire, item, point, rolls, weapons, elder, sorcerer, type Example } from "./cases";
import { RowChoice } from "@garizs/dnd-ui/RowChoice";
import { Geometry } from "@garizs/dnd-ui/Geometry";
import { ApplyButton, EconomyMark, EffectsPreview, MechanicPrice, MechanicRow, MechanicSummary } from "@garizs/dnd-ui/Mechanics";
import { RollHistoryEntry, RollOutcome } from "@garizs/dnd-ui/Outcomes";
import { CardExample, dagger, fireball, flurry, OutcomeExample, Payment, ReadingCard, stun, type Inspect, type Reading } from "./Cards";
import { DamageComparison } from "./DamageComparison";
import { Illustrations } from "./Illustrations";
import { EquipmentExample, DaggerControl, SecondHandExample } from "./Equipment";

const classes: Resource[] = [
  {id:"channel-divinity",name:"Канал божественности",max:2,used:1,reset:"short"},
  {id:"wild-shape",name:"Дикий облик",max:2,used:0,reset:"short"},
  {id:"rage",name:"Ярость",max:3,used:1,reset:"long"},
  {id:"sorcery-points",name:"Единицы чародейства",max:10,used:4,reset:"long"},
];
const ki: Resource = {id:"ki",name:"Ци",max:5,used:2,reset:"short"};
function gauge(r:Resource) {
  return <div key={r.name} className="demo-stock">
    <span>{r.name}</span><ResourceScale {...poolScale(r)} full/>
  </div>;
}

function Stocks({id}:{id:string}) {
  const [picked,toggle]=useState(false);
  const [restore,mark]=useState<string>();
  if(id==="classes") return <div className="game-group">{classes.map(gauge)}</div>;
  if(id==="economy") return <div className="game-group">
    {(["action","bonus","reaction"] as const).map((kind,i)=><div key={kind} className="demo-stock">
      <MechanicPrice value={{kind,text:["Действие","Бонус","Реакция"][i]}}/>
      <span><EconomyMark kind={kind} spent/> {i===2?"Потрачена":"Потрачено"}</span>
    </div>)}
  </div>;
  if(id==="ki") return <>
    <div className="game-group">
      {gauge({...ki,max:20,used:9})}
      <MechanicRow kind="ability" art="feature:patient-defense" title="Терпеливая оборона"
        detail="Уклонение" price={point}/>
      <MechanicRow kind="ability" art="feature:flurry-of-blows" title="Шквал ударов"
        effects={flurry.effects} price={point}/>
    </div>
    <div className="demo-stock">После траты <HeroBalance {...elder} id="ki" left={11} max={20} delta={-1}/></div>
  </>;
  if(id==="stocks") return <div className="game-group">
    {gauge({...ki,name:"Все деления",used:0})}{gauge(ki)}{gauge({...ki,name:"Пусто",used:5})}
    {gauge({...classes[1],name:"Дикий облик · архидруид",unlimited:true})}
  </div>;
  if(id==="pools") return <div className="game-group">
    {gauge({id:"lay-on-hands",name:"Наложение рук",max:35,used:13,reset:"long"})}
    {gauge({id:"abjuration-arcane-ward",name:"Магическое ограждение",max:24,used:5,reset:"long"})}
  </div>;
  if(id==="inspiration")return <div className="game-group">
    {gauge({id:"bardic-inspiration",name:"Вдохновение барда",die:"к8",max:4,used:3,reset:"short"})}
    <MechanicRow kind="resource" art="resource:bardic-inspiration" title="Кость союзника" source="Лира · до 10 минут"
      expanded={picked} onTap={()=>toggle(!picked)} price={{kind:"die",die:8}}
      detail={picked?"К проверке, атаке или спасброску. Расходует полученную кость.":undefined}/>
    <MechanicRow kind="resource" art="resource:inspiration" title="От мастера" detail="Преимущество на к20"/>
  </div>;
  if(id==="slots")return <>
    <div className="demo-stack">
      <SlotPrice mode="stock" slot={{source:"spell",level:2,left:2,max:3}}/>
      <SlotPrice mode="stock" slot={{source:"spell",level:2,created:true,left:1,max:1}}/>
      <SlotPrice mode="stock" slot={{source:"pact",level:2,left:1,max:2}}/>
      <SlotPrice mode="stock" slot={{source:"pact",level:3,left:0,max:2}}/>
    </div>
    <h3>Восстановить одну ячейку</h3>
    {(["spell","pact"] as const).map(source=><div className="demo-stock" key={source}>
      <SlotPrice slot={{source,level:2}} mode="cost"/>
      <span className="demo-cells">{(source==="spell"?[0,1,2]:[0,1]).map((index,_,cells)=>
        <RecoveryCell key={index} slot={{source,level:2}} index={index} full={index<cells.length-1}
          selected={restore===source} onSelect={()=>mark(restore===source?undefined:source)}/>)}</span>
    </div>)}
    <p>{restore?"Выбрана "+(restore==="pact"?"ячейка Договора":"обычная ячейка")+" II. Повторное касание снимает выбор.":"Коснитесь пустого квадрата. Заполненные ячейки уже доступны."}</p>
  </>;
  if(id==="gifts")return <div className="demo-stack">
    <SlotPrice slot={{kind:"mastery",id:"spell-mastery",level:1,left:Infinity}} mode="choice"/>
    <SlotPrice slot={{kind:"signature",id:"signature-spell:fireball",level:3,left:1,max:1}} mode="choice"/>
    <SlotPrice slot={{kind:"signature",id:"signature-spell:fly",level:3,left:0,max:1}} mode="choice"/>
    <SlotPrice slot={{source:"spell",level:3,left:1,max:2}} mode="stock"/>
  </div>;
  if(id==="reset")return <div className="game-group">
    <MechanicRow kind="resource" title="Договор II" art="resource:pact-magic" source="Короткий отдых"
      price={{kind:"stock",left:1,max:2,delta:1}}/>
    <MechanicRow kind="resource" title="Обычные II" art="resource:spell-slot" source="Долгий отдых"
      price={{kind:"stock",left:2,max:3,delta:0}}/>
    <MechanicRow kind="resource" title="Ярость" art="resource:rage" source="Долгий отдых"
      price={{kind:"stock",left:0,max:3,delta:0}}/>
  </div>;
  return <div className="game-group">
    <MechanicRow kind="spell" art="spell:shield" title="Щит" detail={{kind:"armor",text:"+5 КД"}}
      price={{kind:"all",prices:[{kind:"reaction",text:""},{kind:"slot",level:1}]}}/>
    <MechanicRow kind="ability" art="feature:metamagic-quickened-spell" title="Ускоренное заклинание"
      price={resourcePrice({id:"sorcery-points",n:2,...sorcerer})}/>
    <MechanicRow kind="ability" art="feature:divine-smite" title="Божественная кара"
      price={{kind:"slot",level:1,minimum:true}} detail="После попадания"/>
    <MechanicRow kind="item" art="item:potion-of-healing" title="Зелье лечения"
      effects={[{kind:"heal",formula:"2к4 + 2"}]} price={{kind:"quantity",text:"× 2"}}/>
  </div>;
}

function Measures({id,read}: {id:string;read:Inspect}) {
  const [result,show]=useState("");
  const check=(label:string,n:number)=>show(label+" · 11 + "+n+" = "+(11+n));
  const explain=(title:string,detail:string)=>read({kind:"stat",title,detail});
  let content;
  if(id==="scores")content=<div className="demo-grid">
    {([["СИЛ",12,1],["ЛОВ",16,3],["ТЕЛ",14,2],["ИНТ",10,0],["МДР",18,4],["ХАР",8,-1]] as const)
      .map(([label,base,value])=><StatScore key={label} label={label} signed base={base} value={value}
        onTap={()=>show(label+" · 11 "+(value<0?"−":"+")+" "+Math.abs(value)+" = "+(11+value))}
        onInfo={()=>explain(label,"Значение "+base+" · модификатор "+value)}/>)}
  </div>;
  else if(id==="checks")content=<div className="game-group">
    {(["none","half","prof","expert"] as const).map((prof,i)=>{
      const value=[3,4,6,9][i],note=["Без владения","Половина мастерства","Владение","Компетентность"][i];
      return <CheckRow key={prof} label="Акробатика" value={value} note={note} prof={prof}
        onTap={()=>check("Акробатика",value)} onInfo={()=>explain("Акробатика",note+" · ЛОВ +3, мастерство +"+(value-3))}/>;
    })}
  </div>;
  else if(id==="passive") content=<div className="demo-grid">
    <PassiveScore label="Внимание" value={17} onTap={()=>explain("Внимание","10 + 4 МДР + 3 мастерство")}/>
    <PassiveScore label="Проницательность" value={14} onTap={()=>explain("Проницательность","10 + 4 МДР")}/>
    <PassiveScore label="Анализ" value={10} onTap={()=>explain("Анализ","10 + 0 ИНТ")}/>
  </div>;
  else content=<div className="game-group">
    <MechanicRow kind="stat" art="badge:wizard" title="Волшебник" detail="ИНТ +4 · Сл 16" price={{kind:"attack",bonus:8}}
      onInfo={()=>explain("Волшебник","Сложность 8 + 4 + 4 = 16. Атака 4 + 4 = +8.")}/>
    <MechanicRow kind="stat" art="badge:bard" title="Бард" detail="ХАР +2 · Сл 14" price={{kind:"attack",bonus:6}}
      onInfo={()=>explain("Бард","Сложность 8 + 2 + 4 = 14. Атака 2 + 4 = +6.")}/>
  </div>;
  return <>{content}{result && <p role="status">{result}</p>}</>;
}

function EffectExamples({id,read}:{id:string;read:Inspect}) {
  const [active,activate]=useState(true);
  if(id==="geometry")return <>
    {[
      ["sphere","Сфера","Радиус 20 фт"],["cube","Куб","Ребро 20 фт"],["cone","Конус","Длина 15 фт"],
      ["line","Линия","Длина 100 фт"],["cylinder","Цилиндр","Радиус 5 фт · высота 40 фт"],
      ["wall","Стена","Длина 60 фт · высота 20 фт"],["ring","Кольцо","Диаметр 20 фт · высота 20 фт"],
      ["square","Квадрат","Сторона 10 фт"],["circle","Круг","Радиус 10 фт"],
    ].map(([type,title,size])=><Geometry key={type} type={type} origin={type==="cone"||type==="line"} title={title}>
      <span>{size}</span></Geometry>)}
  </>;
  if(id==="types")return <EffectsPreview mode="card" parts={damageKinds.map(type=>({formula:"1к6",type}))}/>;
  if(id==="comparison")return <DamageComparison/>;
  if(id==="auras")return <>
    <StatusGroup title="Ауры" label="Ауры · паладин" states={["protection","devotion"].map((key,i)=>({
      art:"feature:aura-of-"+key,title:i?"Аура преданности":"Аура защиты",reason:active?null:"Нет сознания"}))}
      detail={[active?"+3 к спасброскам":{kind:"reason",text:"Нет сознания"},{kind:"area",text:"10 фт"}]}
      onTap={()=>read({kind:"effect",title:"Ауры",detail:["Аура защиты","Аура преданности",active?"Действуют в пределах 10 фт":"Нет сознания"]})}/>
    <Button type="button" onClick={()=>activate(!active)}>{active?"Потерять сознание":"Прийти в сознание"}</Button>
  </>;
  if(id==="added")return <div className="game-group">
    <MechanicRow kind="ability" art="feature:sneak-attack" title="Скрытая атака" selected={active}
      effects={[{formula:"3к6",type:active?"piercing":undefined,conditional:!active,additive:true}]}
      detail={active?"Попадание кинжалом":"При подходящем попадании"} onTap={()=>activate(!active)}/>
    <MechanicRow kind="weapon" art="item:dagger" title="Кинжал" effects={active?weapons.slice(0,1).concat([{formula:"3к6",type:"piercing"}]):weapons.slice(0,1)}/>
  </div>;
  if(id==="series")return <div className="game-group">
    <MechanicRow kind="spell" art="spell:eldritch-blast" title="Мистический заряд"
      effects={[{formula:"1к10 + 4",times:2,type:"force"}]} price={{kind:"attack",bonus:7}} detail="Бросок для каждого луча"/>
    <MechanicRow kind="spell" art="spell:magic-missile" title="Волшебная стрела"
      effects={[{formula:"1к4 + 1",times:4,type:"force"}]} price={{kind:"slot",level:2}} detail="Один бросок на четыре стрелы"/>
  </div>;
  if(id==="vital")return <>
    <MechanicSummary effects={[{kind:"heal",formula:"1к8 + 3"}]} source="Лечение ран"/>
    <MechanicSummary effects={[{kind:"temp",formula:"1к8 + 3"}]} source="Неутомимый"/>
  </>;
  return <div className="game-group">
    {active ? <MechanicRow kind="effect" art="spell:hex" title="Сглаз"
      detail={[{kind:"concentration",text:"Концентрация · 7 ч 50 мин"},{kind:"target",text:"Огр · СИЛ"}]}
      onTap={()=>read({kind:"effect",title:"Сглаз",art:"spell:hex",detail:["Огр · СИЛ","Помеха к проверкам Силы"]})}
      control={<IconButton variant="ghost" onClick={()=>activate(false)} aria-label="Прервать концентрацию">×</IconButton>}/>
      : <p role="status">Концентрация завершена</p>}
    <MechanicRow kind="effect" art="condition:poisoned" title="Отравлен" detail="Помеха на атаки и проверки"/>
  </div>;
}

function AwardList({entry}:{entry:Awards}) {
  const [index,setIndex]=useState(0);
  const [reading,show]=useState("");
  const chapter=entry.levels[index];
  return <>
    <label className="demo-chapter">Уровень класса
      <SelectField value={index} onChange={e=>{show("");setIndex(Number(e.target.value));}}>
        {entry.levels.map((item,i)=><option value={i} key={item.level}>{item.level}</option>)}
      </SelectField>
    </label>
    {[
      {name:"По таблице уровня",rows:chapter.features},
      {name:"Варианты и справка",rows:chapter.variants.filter(f=>!f.optional)},
      {name:"Дополнительные правила",rows:chapter.variants.filter(f=>f.optional)},
    ].map(section=>section.rows.length>0 && <section className="demo-chapter-body" key={section.name}>
      <h3>{section.name}</h3>
      <div className="game-group">
        {section.rows.map(f=>{
          const open=reading===f.id;
          return <div key={f.id} data-award={f.id}>
            <MechanicRow kind="feature" title={f.name} art={"feature:"+f.id} expanded={open}
              detail={"parentName" in f && typeof f.parentName==="string"?f.parentName:undefined}
              price={open?"Скрыть":"Текст"} onTap={()=>show(open?"":f.id)}/>
            {open && <RulesText paras={f.desc}/>}
          </div>;
        })}
      </div>
    </section>)}
  </>;
}
function Identity({id,read}:{id:string;read:Inspect}) {
  const c=family.find(f=>f.id===id)!;
  return <div className="game-group">
    {[c,...c.children].map(sub=><MechanicRow kind="class" title={sub.name} art={"badge:"+sub.id} key={sub.id}
      detail={sub.id===id?"Основной класс":"С "+sub.levels[0].level+"-го уровня"} price={{kind:"next"}}
      onTap={()=>read({kind:"class",title:sub.name,art:"badge:"+sub.id,subtitle:sub.id===id?"Класс":c.name,
        children:<AwardList entry={sub}/>})}/>)}
  </div>;
}

type SectionProps = {id:string;read:Inspect;outcome:(id:string)=>void};

function Paths({id,read,outcome}:SectionProps) {
  const [ready,set]=useState(false);
  const [paid,pay]=useState(false);
  if(id==="payment")return <Payment/>;
  if(id==="equipment")return <EquipmentExample/>;
  if(id==="illustrations")return <Illustrations/>;
  if(id==="offhand")return <SecondHandExample/>;
  if(id==="blade")return <>
    <h3>Рюкзак</h3>
    <div className="game-group">
      <MechanicRow kind="item" title="Психический кинжал" art="item:dagger" effects={item} detail="Основа · кинжал"
        onTap={()=>read({...dagger,kind:"item",subtitle:"Рюкзак",effects:item,detail:"Фехтовальное · метательное",
          children:<p>При атаке Льва Боевые искусства повышают кость с к4 до к6, а Ловкость добавляет 3.</p>})}
        onInfo={()=>read(dagger)}/>
    </div>
    <h3>Бой</h3>
    <div className="game-group">
      <MechanicRow kind="weapon" title="Психический кинжал" art="item:dagger" effects={weapons}
        price={{kind:"attack",bonus:6}} onTap={()=>outcome("hit")} onInfo={()=>read(dagger)}/>
    </div>
  </>;
  if(id==="cast")return <>
    <h3>Подготовка на отдыхе</h3>
    <div className="game-group">
      <MechanicRow kind="spell" art="spell:fireball" title="Огненный шар" effects={fire}
        detail={fireball.detail} onTap={()=>read(fireball)} onInfo={()=>read(fireball)}
        price={paid?{kind:"selected"}:undefined} hideInfo
        control={!paid?<RowChoice mode="prepare" title="Огненный шар" selected={ready} onTap={()=>set(!ready)}/>:undefined}/>
    </div>
    {ready && <><h3>Бой</h3><CardExample id="apply" read={read} outcome={outcome} onUse={()=>pay(true)}/></>}
  </>;
  return <>
    <div className="game-group">{gauge({...ki,used:paid?3:2})}</div>
    <ApplyButton intent="secondary" aria-pressed={ready} disabled={paid} onClick={()=>set(!ready)}>
      {ready?"Отменить действие «Атака»":"Совершить действие «Атака»"}
    </ApplyButton>
    {ready ? <CardExample id="confirm" outcome={outcome} read={read} onUse={()=>pay(true)}/> :
      <MechanicRow kind="ability" art="feature:flurry-of-blows" title="Шквал ударов" effects={flurry.effects}
        reason="Сначала совершите действие «Атака»" price={point}
        onInfo={()=>read({...flurry,reason:"Сначала совершите действие «Атака»"})}/>}
  </>;
}

function Rows({id,read}:SectionProps) {
  const [picked,pick]=useState(-1);
  const [ended,end]=useState(false);
  const on=picked===0, toggle=()=>pick(on?-1:0);
  if(id==="benefits")return <div className="aa-passive-grid">
    {[
      ["feature:monk-extra-attack","Дополнительная атака","Две атаки"],
      ["feature:unarmored-movement-1","Движение без доспехов","Скорость +10 фт"],
      ["feature:monk-unarmored-defense","Защита без доспехов","Надет доспех"],
      ["feature:fighting-style-defense","Боевой стиль","Защита"],
    ].map(([art,title,detail],i)=><FeatureTile key={art} id={art.slice(8)} title={title} art={art}
      detail={detail} reason={i===2?detail:undefined} remaining={i===3?1:0}
      onInfo={()=>read({kind:"feature",title,art,detail})}/>)}
  </div>;
  if(id==="learn")return <div className="game-group">
    <MechanicRow kind="spell" art="spell:fireball" title="Огненный шар" effects={fire} detail={fireball.detail}
      onTap={()=>read(fireball)} onInfo={()=>read(fireball)}
      control={<RowChoice title="Огненный шар" mode="choose" selected={on} onTap={toggle}/>}/>
  </div>;
  if(id==="technique")return <div className="roll-techniques">
    {["Сбить с ног","Оттолкнуть","Без реакций"].map((title,i)=>{
      const art="feature:open-hand-technique#"+i;
      const detail=i===2?"До конца следующего хода монаха":{kind:"save" as const,ability:i===0?"ЛОВ":"СИЛ",dc:14};
      return <ChoiceTile key={i} selected={picked===i} art={art} title={title} detail={i===2?"Без броска":detail}
        onTap={()=>pick(picked===i?-1:i)} onInfo={()=>read({kind:"ability",art,title,detail,source:"Шквал ударов",
          children:<p>{["При провале цель падает ничком.","При провале цель отталкивается на 15 фт.","Цель не может совершать реакции."][i]}</p>})}/>;
    })}
  </div>;
  if(id==="select")return <div className="game-group">
    <MechanicRow kind="ability" art="feature:stunning-strike" title="Ошеломляющий удар"
      selected={on} onTap={toggle} onInfo={()=>read(stun)} price={point} detail={stun.detail}/>
  </div>;
  if(id==="denied")return <>
    <div className="game-group">{gauge({...ki,used:5})}
      <MechanicRow kind="ability" art="feature:stunning-strike" title="Ошеломляющий удар" price={point}
        reason="Ци закончилась" onInfo={()=>read({...stun,reason:"Ци закончилась"})}/>
    </div>
    <ApplyButton price={point} reason="Нужна хотя бы одна ци">Применить</ApplyButton>
  </>;
  if(id==="isolated")return <div className="game-group">
    <div className="gear-entry">
      <MechanicRow kind="weapon" className="li item-line" art="item:dagger" title="Психический кинжал" effects={item}
        onTap={()=>read({...dagger,effects:item,children:undefined})} control={<DaggerControl equipped={on} onToggle={toggle}/>}/>
    </div>
    {!ended && <MechanicRow kind="effect" art="spell:web" title="Паутина"
      detail={{kind:"concentration",text:"Концентрация · 1 ч"}}
      onTap={()=>read({kind:"spell",title:"Паутина",art:"spell:web",detail:["Концентрация","До 1 часа"]})}
      control={<IconButton type="button" aria-label="Прервать концентрацию" variant="ghost" onClick={()=>end(true)}>×</IconButton>}/>}
  </div>;
  if(id==="pending")return <div className="game-group">
    <MechanicRow kind="item" title="Находка из сундука" art={on?"item:dagger":""} detail={on?"Основа · кинжал":"Основа ещё не задана"}
      effects={on?item.slice(0,1):undefined} price={{kind:"choose",text:on?"Убрать основу":"Это кинжал"}} onTap={toggle}/>
  </div>;
  if(id==="search")return <>
    <div className="game-group">
      <MechanicRow kind="item" title={on?"Зуб дракона":"Психический кинжал"} titleMatches={on?[]:[[12,18]]}
        art="item:dagger" detail={{kind:"match",text:"Кинжал из сундука у реки",matches:[[0,6]]}}
        onTap={()=>read({...dagger,title:on?"Зуб дракона":dagger.title})}/>
    </div>
    <Button type="button" onClick={toggle}>{on?"Вернуть прежнее имя":"Переименовать"}</Button>
  </>;
  const data:Reading={...dagger,title:"Кинжал хранителя подземных библиотек Серебряной крепости",
    effects:[...weapons,...["cold","fire","lightning","radiant"].map(type=>({formula:"1к4",type,additive:true}))],
    children:undefined};
  return <div className="game-group">
    <MechanicRow kind="weapon" title={String(data.title)} art="item:dagger" detail="Личный предмет"
      effects={data.effects} price={{kind:"attack",bonus:6}} onTap={()=>read(data)} onInfo={()=>read(data)}/>
  </div>;
}

function Results({id,outcome}:SectionProps) {
  const [busy,animate]=useState(true);
  if(id==="rolling")return <>
    <RollOutcome key={String(busy)} roll={rollView(rolls.mixed)} animate={false} landed={!busy} land={()=>{}}/>
    <div className="demo-stack">
      <ApplyButton pending={busy} price={point} onClick={()=>animate(true)}>Следующий приём</ApplyButton>
      <Button type="button" onClick={()=>animate(!busy)}>{busy?"Показать итог":"Сбросить"}</Button>
    </div>
  </>;
  if(id==="history")return <div className="list dice-history">
    {["Обычная","Созданная","Договор"].map(name=>
      <RollHistoryEntry key={name} roll={{...rolls.healing,subtitle:"Бард · II · "+name}}/>)}
  </div>;
  const key=id==="nested"?"hit":id;
  return <>
    <div className="list dice-history"><RollHistoryEntry roll={rolls[key]}/></div>
    <Button type="button" data-open-card variant="secondary" onClick={()=>outcome(id)}>
      {id==="advantage"?"С преимуществом":id==="nested"?"Открыть попадание":"Посмотреть результат"}
    </Button>
    {id==="advantage" && <Button type="button" data-open-card variant="secondary" onClick={()=>outcome("disadvantage")}>С помехой</Button>}
  </>;
}

export function Scene({entry}:{entry:Example}) {
  const [reading,read]=useState<Reading>();
  const [result,outcome]=useState("");
  const {section,id}=entry,props={id,read,outcome};
  let example;
  switch(section) {
    case "path": example=<Paths {...props}/>; break;
    case "row": example=<Rows {...props}/>; break;
    case "source": example=<Stocks id={id}/>; break;
    case "check": example=<Measures {...props}/>; break;
    case "identity": example=<Identity {...props}/>; break;
    case "effect": example=<EffectExamples {...props}/>; break;
    case "card": example=id==="nested"?<Results {...props}/>:<CardExample {...props}/>;break;
    case "result": example=<Results {...props}/>; break;
  }
  return <>
    <section className="demo-stage" data-example={id} aria-label={entry.title}>{example}</section>
    {result && <OutcomeExample key={result} id={result} close={()=>outcome("")} read={read}/>}
    <ReadingCard info={reading} close={()=>read(undefined)}/>
  </>;
}
