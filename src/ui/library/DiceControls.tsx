import { SystemMessage } from "./Notice";
import { useId } from "react";
import type { DieFace } from "../../state/store";
import type { RollMode } from "../../rules/dice";
import { Button } from "./Button";
import { TextField } from "./Fields";
import { symbolText } from "./symbolRegistry";
import { Die } from "./Dice";
import { ApplyButton } from "./Mechanics";

type ModeProps = { mode: RollMode; special?: "inspiration" | {face:number} };
const modes = [
  {mode:"normal",label:"Обычно",short:"к20 обычно"},
  {mode:"advantage",label:"С преимуществом",short:symbolText("system:advantage")+" Преимущество"},
  {mode:"disadvantage",label:"С помехой",short:symbolText("system:disadvantage")+" Помеха"},
] as const;

export function RollModeButton({mode,special,physical,onOpen}:ModeProps & {physical:boolean;onOpen:()=>void}) {
  const label = special === "inspiration" ? "к20 · От мастера" :
    special ? "Знамение · " + special.face : modes.find(item=>item.mode===mode)!.short;
  return <Button className={"small mode-btn " + mode} data-mechanic="roll-mode"
    aria-label={physical ? "к20 вручную · " + label : label} aria-haspopup="dialog" onClick={onOpen}>
    {physical ? "к20 вручную" : label}
  </Button>;
}

/** Selecting even the current mode dismisses the choice and cancels a pending special source. */
export function RollModePicker({mode,special,onSelect}: ModeProps & {onSelect:(mode:RollMode)=>void}) {
  return <div role="group" aria-label="Следующий к20" className="mode-selection" data-mechanic="roll-modes">
    {modes.map(item=><Button key={item.mode} pressed={!special && mode===item.mode} onClick={()=>onSelect(item.mode)}>
      {item.label}
    </Button>)}
  </div>;
}

const trayDice = [4,6,8,10,12,20,100] as const;
type QuickDie = (typeof trayDice)[number];
type RollHandler = (formula:string)=>void;

export function RollDieButton({die,count=1,onRoll}: {die:QuickDie; count?:number; onRoll:RollHandler}) {
  const label = (count === 1 ? "" : String(count)) + "к" + die;
  return <Button data-mechanic="roll-die" data-sides={die} aria-label={label}
    onClick={()=>onRoll(count+"d"+die)}>
    <Die die={die} text={label} size={18}/>
  </Button>;
}

export function DiePicker({onRoll}:{onRoll:RollHandler}) {
  return <div className="grid4" role="group" aria-label="Быстрый бросок" data-mechanic="die-picker">
    {trayDice.map(d=><RollDieButton key={d} die={d} onRoll={onRoll}/>)}
    <RollDieButton die={6} count={4} onRoll={onRoll}/>
  </div>;
}

/** The owner parses the expression and performs the roll through its normal pipeline. */
export function FormulaRoll({value,error,onChange,onRoll}:{
  value:string; error:string|null; onChange:(text:string)=>void; onRoll:RollHandler;
}) {
  const errorId=useId();
  return <>
    <div className="row dice-formula" data-mechanic="formula-roll">
      <TextField value={value} aria-label="Формула броска" aria-invalid={!!error} aria-describedby={error?errorId:undefined}
        placeholder="2к6 + 3" onValueChange={onChange}
        onKeyDown={e=>{
          if (e.key!=="Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (!e.repeat) onRoll(value);
        }}/>
      <ApplyButton onClick={()=>onRoll(value)}>Бросить</ApplyButton>
    </div>
    {error && <SystemMessage id={errorId} className="bad-box" role="alert" style={{marginTop:8}}>{error}</SystemMessage>}
  </>;
}

/** A stored face is chosen by index and is never rerolled by this button. */
export function FaceButton({face,index,selected,spent,disabled,compact,onTap}:{
  face:DieFace; index:number; selected:boolean; spent?:boolean; disabled?:boolean; compact?:boolean; onTap:()=>void;
}) {
  const state = spent ? " · потрачено" : selected ? " · выбрано" : "";
  const props = {"data-face":face.v,"data-die":face.d,"aria-pressed":selected,disabled:!!spent || disabled,onClick:onTap};
  return compact ? <Button {...props} aria-label={"Кость " + (index+1) + " · к" + face.d + " · грань " + face.v}>{face.v}</Button>
    : <ApplyButton intent="secondary" {...props}>№{index+1} · {face.v}{state}</ApplyButton>;
}

/** Identify dice by position, so two identical faces can be selected independently. */
export function FacePicker({faces,selected,limit,onChange}:{
  faces:DieFace[]; selected:number[]; limit:number; onChange:(next:number[])=>void;
}) {
  return <div className="die-face-picker" data-mechanic="face-picker" role="group" aria-label="Кости для переброса">
    {faces.map((face,index)=>{
      const chosen=selected.includes(index);
      return <FaceButton key={index} compact face={face} index={index} selected={chosen} disabled={!chosen && selected.length >= limit}
        onTap={()=>onChange(chosen?selected.filter(i=>i!==index):[...selected,index])}/>;
    })}
  </div>;
}
