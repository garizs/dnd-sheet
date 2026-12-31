import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DiceRow, RolledDie } from "@garizs/dnd-ui/RolledDice";
import { AttackBonus, Breakdown, CalcEquation, CalcParts, Die, Modifier, SaveDC } from "@garizs/dnd-ui/Dice";
import { DiePicker, FaceButton, FacePicker, FormulaRoll, RollModeButton, RollModePicker } from "@garizs/dnd-ui/DiceControls";
import { CheckRow, PassiveScore, StatScore } from "@garizs/dnd-ui/StatScore";

const noop=()=>{};
const parts=[{label:"Основа",value:8},{label:"ИНТ",value:4},{label:"Штраф",value:-1}];
const calc={value:11,parts};

describe("notation and checks",()=>{
  it("uses the actual roll modifiers and keeps a score and the save target unsigned",()=>{
    expect(html(<Modifier value={0}/>)).toContain(">+0</b>");
    expect(html(<AttackBonus bonus={-2}/>)).toContain(">−2</b>");
    expect(html(<StatScore label="ИНТ" value={4} base={18} signed/>)).toContain(">+4</b><span>18</span>");
    expect(html(<PassiveScore label="Восприятие" value={11} inline/>)).toContain(">11</b>");
    const check=html(<CheckRow label="История" value={7} prof="prof" onTap={noop} onInfo={noop}/>);
    expect(check).toContain(">+7</b>");
    expect(check).toContain('data-prof="prof"');
    expect(check.match(/<button /g)).toHaveLength(2);
    expect(html(<SaveDC dc={15} ability="ЛОВ" full/>)).toContain("Спасбросок ЛОВ Сложность 15");
    expect(html(<SaveDC dc={15} ability="" brief/>)).toContain("Сл 15");
  });

  it("keeps negative parts and supplied totals, including overrides and a missing breakdown",()=>{
    const breakdown=html(<Breakdown calc={calc}/>);
    for(const value of ["8","+4","−1","11"])expect(breakdown).toContain(">"+value+"</b>");
    expect(html(<CalcParts calc={calc} signed layout="inline"/>)).toBe("Основа +8 · ИНТ +4 · Штраф −1");
    expect(html(<CalcEquation calc={calc}/>)).toContain("8 + 4 − 1 = ");
    const onlyTotal=html(<CalcEquation calc={{parts:[],value:7}} signed/>);
    expect(onlyTotal).toContain(">+7</b>");
    expect(onlyTotal).not.toContain(" = ");
    expect(html(<Breakdown calc={{...calc,value:15}}/>)).toContain(">15</b>");
  });

  it("distinguishes the icon in a formula, a roll action, and a landed face",()=>{
    const notation=html(<Die die={6} text="2к6"/>);
    expect(notation).toContain('data-art="die:D6_Physical"');
    expect(notation).not.toContain("<button");
    expect(html(<Die die={100}/>)).not.toContain("data-art");
    const onRoll=vi.fn();
    const picker=html(<DiePicker onRoll={onRoll}/>);
    expect(picker.match(/data-mechanic="roll-die"/g)).toHaveLength(8);
    for(const label of ["к4","к6","к8","к10","к12","к20","к100","4к6"])expect(picker).toContain('aria-label="'+label+'"');
    expect(onRoll).not.toHaveBeenCalled();
    const percent=html(<RolledDie face={{d:100,v:100,negative:true}}/>);
    expect(percent).toContain('aria-label="к100: −100"');
    expect(percent).not.toContain("<button");
  });
});

describe("roll input",()=>{
  it("preselects no mode when the next d20 comes from another source",()=>{
    expect(html(<RollModePicker mode="normal" special="inspiration" onSelect={noop}/>)).not.toContain('aria-pressed="true"');
    const view=html(<RollModePicker mode="advantage" onSelect={noop}/>);
    expect(view.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html(<RollModeButton mode="normal" special={{face:17}} physical onOpen={noop}/>)).toContain("к20 вручную · Знамение · 17");
  });
  it("links the error to the input and keeps the attempted formula",()=>{
    const view=html(<FormulaRoll value="101к6" error="Лимит" onChange={noop} onRoll={noop}/>);
    expect(view).toContain('value="101к6"');
    expect(view).toContain('aria-invalid="true"');
    const id=view.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(view).toContain('id="'+id+'"');
    expect(view).toContain('role="alert"');
  });
  it("distinguishes equal rolls by their position and disables only unavailable choices",()=>{
    const faces=[{d:6,v:4},{d:6,v:4}];
    const view=html(<FacePicker faces={faces} selected={[1]} limit={1} onChange={noop}/>);
    expect(view.match(/ disabled=""/g)).toHaveLength(1);
    expect(view.match(/aria-pressed="true"/g)).toHaveLength(1);
    for(const index of [1,2])expect(view).toContain('Кость '+index+' · к6 · грань 4');
    const spent=html(<FaceButton index={0} face={{d:20,v:11}} selected={false} spent onTap={noop}/>);
    expect(spent).toContain(' disabled=""');
    expect(spent).toContain("№1 · 11 · потрачено");
  });
});

describe("resolution",()=>{
  it("holds back the critical result while rolling and ignores the dropped 20",()=>{
    const faces=[{d:20,v:20,dropped:true},{d:20,v:1}];
    const rolling=html(<DiceRow faces={faces} animate fumble/>);
    expect(rolling).toContain('data-state="rolling"');
    expect(rolling).not.toContain("data-face=");
    expect(rolling).not.toContain("Промах");
    const landed=html(<DiceRow faces={faces} animate={false} fumble/>);
    expect(landed).toContain('aria-description="Не учитывается"');
    expect(landed.match(/aria-description="Промах"/g)).toHaveLength(1);
    expect(html(<DiceRow faces={[{d:20,v:20}]} animate={false} crit/>)).toContain('aria-description="Критическое попадание"');
  });
  it("counts extra dice without altering their values or labelling damage as a critical attack",()=>{
    const faces=Array.from({length:15},()=>({d:10,v:10}));
    const row=html(<DiceRow faces={faces} animate={false} crit/>);
    expect(row.match(/data-mechanic="rolled-die"/g)).toHaveLength(12);
    expect(row).toContain(">+3</span>");
    expect(row).not.toContain("Критическое попадание");
    expect(faces).toHaveLength(15);
  });
});
