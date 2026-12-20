import { dieArt } from "../../data/art";
import type { Calc } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import { Art } from "../Art";
import "./Dice.css";

/** A check's signed modifier is distinct from a base score or a target number. */
export function Modifier({value, signed=true, className}: {value:number; signed?:boolean; className?:string}) {
  return <b data-mechanic="modifier" data-signed={signed} className={className}>{signed ? formatMod(value) : value}</b>;
}

/** A die named in an expression. It has no result, random behaviour or tap action. */
export function Die({die,text,size=18}: {die:number; text?:string; size?:number}) {
  const art = dieArt(die);
  return <span data-fact="die" data-die={die} className="mechanic-die">
    {art && <Art art={art} size={size}/>}{text ?? "к" + die}
  </span>;
}

export function AttackBonus({bonus}: {bonus:number}) {
  return <span className="mechanic-attack" data-fact="attack">
    <Art art="die:D20" size={20}/><span className="mechanic-voice">к20 </span><Modifier value={bonus}/>
  </span>;
}

export function SaveDC({ability,dc,full,brief}: {ability:string; dc:number; full?:boolean; brief?:boolean}) {
  const label = (ability ? "Спасбросок " + ability + " " : "") + "Сложность " + dc;
  return <span data-fact="save" className="mechanic-save" data-save-ability={ability} data-dc={dc}>
    {full ? label : <>
      <span aria-hidden="true">{ability}{!ability ? "Сл " : brief ? " · Сл " : " "}{dc}</span>
      <span className="mechanic-voice">{label}</span>
    </>}
  </span>;
}

type Calculation = { calc:Calc; signed?:boolean };

/** Use the supplied terms without inferring a base score from their labels. */
export function CalcParts({calc,signed=false,layout="rows"}:Calculation & {layout?:"rows"|"inline"|"paragraphs"}) {
  if (layout==="inline") return <>{calc.parts.map(p=>p.label+" "+(signed?formatMod(p.value):p.value)).join(" · ")}</>;
  return <>{calc.parts.map((p,i)=>{
    const value=<Modifier value={p.value} signed={signed || i>0}/>;
    return layout==="paragraphs" ? <p key={i}>{p.label} {value}</p> : <div className="ln" key={i}><span>{p.label}</span>{value}</div>;
  })}</>;
}

export function CalcEquation({calc,signed=false}:Calculation) {
  const terms=calc.parts.map(({value},i)=>!i ? String(value) : (value<0 ? " − " : " + ")+Math.abs(value));
  return <>
    <strong>{terms.length ? terms.join("")+" = " : ""}<Modifier value={calc.value} signed={signed}/></strong>
    {terms.length>0 && <small>{calc.parts.map(p=>p.label).join(" · ")}</small>}
  </>;
}

/** Show the parts supplied by the rules, including overrides and negative contributions. */
export function Breakdown({calc,totalLabel="Итого",signed=false}: {calc:Calc; totalLabel?:string; signed?:boolean}) {
  return <div className="breakdown" data-mechanic="breakdown">
    <CalcParts calc={calc} signed={signed}/>
    <div className="ln sum"><span>{totalLabel}</span><Modifier value={calc.value} signed={signed}/></div>
  </div>;
}
