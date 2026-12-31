import { resourcePrice, stockPrice, resourceArt, poolScale } from "../../rules/resourceView";
import { Balance, RecoveryCell, ResourceScale, SlotChoice, SlotPrice, SlotSquare } from "@garizs/dnd-ui/Cost";
import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blankCharacter } from "../../rules/character";
import { derive, type Resource } from "../../rules/derive";
import { BARD, WARD } from "../../rules/resources";
import { REVELATION } from "../../rules/aasimar";
import { slotName } from "@garizs/dnd-core/slots";
import type { SlotView } from "@garizs/dnd-ui/model";
import { MechanicPrice } from "@garizs/dnd-ui/Mechanics";
import { HeroBalance } from "../Cost";
import { SlotPayment, slotPaymentPrice } from "@garizs/dnd-ui/SlotPayment";
import { EcoBadge, EconomyMark } from "@garizs/dnd-ui/Economy";

function hero(classId:string, level:number) {
  const c = blankCharacter();
  c.classes = [{classId,level,subclassId:null,hpRolls:[]}];
  c.base.cha = 18;
  return c;
}

const visible = (markup: string) => markup.replace(/<[^>]+>/g,"");
const scale = (r: Resource) => render(<ResourceScale {...poolScale(r)} full/>);

describe("Единое представление цены и остатка", () => {
  it("сохраняет владельца общего канала и не добавляет паладина к запасу одиночного жреца", () => {
    const c = hero("cleric",6);
    const id = "channel-divinity";
    for (const paired of [false,true]) {
      if (paired) c.classes.push({classId:"paladin",level:3,subclassId:"devotion",hpRolls:[]});
      const sheet = derive(c);
      const owner = paired ? "Жрец и паладин · общий запас" : "Жрец";
      for (const markup of [
        render(<MechanicPrice value={resourcePrice({id,c,sheet})}/>),
        render(<HeroBalance id={id} c={c} sheet={sheet} left={2} max={2}/>),
      ]) expect(markup).toContain('data-owner="'+owner+'"');
    }
  });
  it("отличает несозданную преграду от истощённой", () => {
    const r: Resource = {id:WARD,name:"Преграда",max:12,used:12,reset:"long"};
    expect(visible(render(<ResourceScale {...poolScale(r)} uncast/>))).toBe("Не создана");
    expect(visible(scale(r))).toBe("0/12");
  });
  it("не меняет смысл знака между краткой меткой и полной ценой", () => {
    for (const kind of ["action","bonus","reaction"] as const) {
      const mark = render(<EconomyMark kind={kind}/>);
      expect(render(<EcoBadge economy={kind}/>)).toBe(mark);
      expect(render(<MechanicPrice value={{kind,text:""}}/>)).toContain(mark);
      expect(render(<EconomyMark kind={kind} spent/>)).toMatch(/потрачен[оа]/);
    }
    for (const economy of ["none","passive","free"] as const)
      expect(render(<EcoBadge economy={economy}/>)).not.toContain("data-spent");
  });
  it("различает ячейки одного уровня и требует свежего остатка при смене источника", () => {
    const spell = {source:"spell",level:2,left:1} as const;
    const created = {...spell,created:true};
    const pact = {...spell,source:"pact"} as const;
    const slots = [spell,created,pact];
    for (const [index,slot] of slots.entries()) {
      const choice = render(<SlotPayment payment={{slots,slot,reason:undefined,select:()=>{}}} preview/>);
      const cost = render(<MechanicPrice value={{kind:"all",prices:[{kind:"action",text:""},slotPaymentPrice(slot)]}}/>);
      const source = 'data-source="'+["ordinary","created","pact"][index]+'"';
      expect(choice.match(/aria-pressed="true"/g)).toHaveLength(1);
      expect(choice.split('aria-pressed="true"')[1].split("</button>")[0]).toContain(source);
      expect(cost).toContain(source);
      expect(cost).toContain('data-price="action"');
    }
  });
  it("сохраняет ноль, отличает отсутствие предела, вычитание и восполнение", () => {
    expect(visible(render(<Balance left={0} max={5}/>))).toBe("0/5");
    expect(visible(render(<Balance left={0} max={0}/>))).toBe("0/0");
    expect(visible(render(<Balance left={0} unlimited/>))).toBe("Без ограничений");
    expect(visible(render(<Balance left={2} delta={-1}/>))).toBe("2 → 1");
    expect(visible(render(<Balance left={2} max={4} delta={2}/>))).toBe("2/4 → 4/4");
    expect(visible(render(<Balance left={-1} max={4} delta={7}/>))).toBe("0/4 → 4/4");
    expect(visible(render(<Balance left={NaN}/>))).toBe("—");
  });

  it("берёт одну и ту же иллюстрацию вдохновения в цене, быстром счётчике и на шкале. Размер кости отдельный", () => {
    const c = hero("bard",5);
    c.used[BARD]=3;
    const sheet = derive(c);
    const resource = sheet.resources.find(r=>r.id===BARD)!;
    const bar = scale(resource);
    const price = render(<MechanicPrice value={resourcePrice({id:BARD,c,sheet})}/>);
    const stock = render(<MechanicPrice value={stockPrice({id:BARD,left:1,max:4,die:8,c,sheet})}/>);
    for (const state of [price,bar,stock]) expect(state).toContain('data-art="resource:bardic-inspiration"');
    expect(price).toContain("1 · "+resource.name);
    expect(bar.match(/res-marker res-spent/g)).toHaveLength(3);
    for (const state of [bar,stock]) {
      expect(state).toContain("к8");
      expect(state).toContain("1/4");
    }
  });

  it("заменяет каплей каждую единицу ци и группирует большой запас пятёрками", () => {
    const c = hero("monk",5);
    c.used.ki=3;
    const sheet = derive(c);
    const resource = sheet.resources.find(r=>r.id==="ki")!;
    const price = render(<MechanicPrice value={resourcePrice({id:"ki",n:2,c,sheet})}/>);
    expect(price).toContain("<svg");
    expect(price).not.toContain("data-art=");
    const bar = scale(resource);
    expect(bar.match(/<svg/g)).toHaveLength(5);
    expect(bar.match(/res-spent/g)).toHaveLength(3);
    const grouped = scale({...resource,max:20});
    expect(grouped.match(/class="res-band"/g)).toHaveLength(4);
    expect(grouped.match(/class="res-available"/g)).toHaveLength(17);
    expect(grouped).toContain("17/20");
  });

  it("показывает реальную долю запаса хитов в обеих плотностях и не дублирует число", () => {
    for (const id of [WARD, "lay-on-hands"]) {
      const full = scale({id,name:id,max:20,used:15,reset:"long"});
      const c=hero(id===WARD?"wizard":"paladin",7);
      const stock = render(<HeroBalance id={id} c={c} sheet={derive(c)} left={5} max={20}/>);
      for (const state of [full,stock]) {
        expect(state).toContain("width:25%");
        expect(state.match(/5\/20/g)).toHaveLength(1);
        expect(state).not.toContain("res-band");
      }
    }
  });

  it("безлимитный Дикий облик не показывает фиктивное 0/0", () => {
    const c=hero("druid",20);
    const sheet=derive(c);
    const r=sheet.resources.find(r=>r.id==="wild-shape")!;
    const price=render(<MechanicPrice value={resourcePrice({c,sheet,id:r.id,n:2})}/>);
    for (const state of [price,scale(r)]) expect(visible(state)).toBe("Без ограничений");
  });

  it("Чувство и Касание имеют свои деления, цена не повторяет число", () => {
    const c=hero("paladin",14);
    c.base.cha=16;
    c.used["divine-sense"]=1;
    c.used["act:cleansing-touch"]=2;
    const sheet=derive(c);
    for (const [id,max,left] of [["divine-sense",4,3],["act:cleansing-touch",3,1]] as const) {
      // Касание 14-го уровня доступно лишь как сохранённая шкала прежней копии.
      const sense=sheet.resources.find(r=>r.id==="divine-sense")!;
      const row=id==="divine-sense"?sense:{...sense,id,name:"Очищающее касание",max,used:max-left};
      const bar=scale(row);
      const price=render(<MechanicPrice value={stockPrice({id,left,max,c,sheet})}/>);
      for (const output of [bar,price]) {
        expect(output.match(/<i[ >]/g)).toHaveLength(max);
        expect(output.match(/class="res-available"/g)).toHaveLength(left);
        expect(visible(output)).toBe(left+"/"+max);
        expect(output).toContain('data-art="resource:'+id+'"');
      }
    }
    c.base.cha=8;
    const empty=derive(c).resources.find(r=>r.id==="divine-sense")!;
    expect(empty.max).toBe(0);
    expect(empty.note).toContain("1 − 1 = 0");
    expect(scale(empty)).not.toContain("res-available");
  });

  it("не рисует чужую вещь или родословную при отсутствии данных", () => {
    const c=hero("fighter",1);
    expect(resourceArt("gear:charges:removed",c)).toBe("");
    const sheet=derive(c);
    expect(render(<MechanicPrice value={resourcePrice({c,sheet,id:REVELATION})}/>)).toContain("Выберите откровение");
    expect(render(<MechanicPrice value={resourcePrice({c,sheet,id:"breath-weapon"})}/>)).toContain("Выберите предка");
    expect(render(<HeroBalance c={c} sheet={sheet} left={1} id="gear:charges:removed"/>)).not.toContain("data-art");
  });
});

describe("Ячейки и особые источники одного уровня", () => {
  const spell:SlotView={source:"spell",level:2,left:2,max:3};
  const pact:SlotView={source:"pact",level:2,left:1,max:2};
  const created:SlotView={...spell,created:true,left:1,max:1};
  it("показывает источник и точный остаток даже при недоступной оплате", () => {
    for(const slot of [spell,created,pact]){
      const empty={...slot,left:0};
      const html=render(<SlotChoice slot={empty} selected={false} announce="capacity" onSelect={()=>{}}/>);
      expect(html).toContain('aria-label="'+slotName(slot)+' 0/'+slot.max+'"');
      expect(html).toContain('aria-pressed="false"');
      expect(html).toContain("disabled");
      expect(html.replace(/<\/?button\b[^>]*>/g,"")).toBe(render(<SlotPrice slot={empty} mode="choice"/>));
    }
  });
  it("при выборе не списывает ячейку и отличает прогноз обмена от текущего остатка", () => {
    const selected=render(<SlotChoice slot={created} selected preview onSelect={()=>{}}/>);
    expect(selected).toContain('aria-pressed="true"');
    expect(selected.replace(/<\/?button\b[^>]*>/g,"")).toBe(render(<SlotPrice slot={created} mode="preview"/>));
    expect(visible(selected)).toContain("1/1 → 0/1");
    expect(created.left).toBe(1);
  });
  it("не назначает остаток или ограничение безлимитному мастерству", () => {
    const html=render(<SlotChoice slot={{kind:"mastery",id:"mastery",level:2,left:Infinity}}
      selected announce="capacity" onSelect={()=>{}}/>);
    expect(html).toContain('aria-label="Мастерство II"');
    expect(html).not.toMatch(/Infinity|disabled|NaN/);
  });
  it("у полной ячейки нет галочки, у выбранной остаются тип и номер", () => {
    for(const slot of [spell,pact]){
      const cell=(full:boolean,selected:boolean)=>render(<RecoveryCell slot={slot} index={1}
        full={full} selected={selected} onSelect={()=>{}}/>);
      const all=cell(true,true),empty=cell(false,false),active=cell(false,true);
      expect(all).toContain("disabled");expect(all).not.toContain("<svg");
      expect(all).toContain('aria-pressed="false"');
      expect(empty).toContain('data-empty="true"');expect(empty).not.toContain("<svg");
      expect(active).toContain("<svg");expect(active).toContain('aria-pressed="true"');
      expect(active).toContain('aria-label="'+slotName(slot,true)+' · ячейка 2"');
      expect(active.includes('data-pact="true"')).toBe(slot===pact);
    }
  });
  it("для общей, созданной и договора однозначно показывает источник, название и остаток", () => {
    for (const [slot,source,name,id] of [
      [spell,"ordinary","Обычная II","slot:2"],
      [pact,"pact","Договор II","pact"],
      [created,"created","Создана II","created:2"],
    ] as const) {
      expect(slotName(slot)).toBe(name);
      for (const mode of ["choice","stock","preview","cost"] as const) {
        const html=render(<SlotPrice mode={mode} slot={slot}/>);
        expect(html).toContain('data-source="'+source+'"');
        expect(html).toContain('data-resource="'+id+'"');
        expect(html).toContain('data-level="2"');
        expect(html).toContain('data-mode="'+mode+'"');
        if (mode!=="stock") expect(html).toContain(name);
        if (mode==="cost") expect(html).not.toContain("res-balance");
        if (mode==="preview") expect(html).toContain(slot.left+"/"+slot.max+" → "+(slot.left!-1)+"/"+slot.max);
      }
    }
  });
  it("сохраняет одинарную и двойную границу, занятые ячейки и точное доступное имя", () => {
    const row = render(<SlotPrice slot={spell} mode="stock" compact/>);
    const other = render(<SlotPrice slot={pact} mode="stock"/>);
    expect(row.match(/class="slot-square"/g)).toHaveLength(3);
    expect(row.match(/data-empty="true"/g)).toHaveLength(1);
    expect(row).toContain('aria-label="Ячейки II 2/3"');
    expect(row).not.toContain("data-pact");
    expect(other.match(/data-pact="true"/g)).toHaveLength(2);
    expect(other).toContain('data-art="resource:pact-magic"');
    expect(other).toContain("1/2");
    expect(other).toContain(render(<SlotSquare empty pact/>));
  });
  it("мастерство без бесконечного счётчика и личное применение фирменного заклинания без обычной ячейки", () => {
    const mastery = render(<SlotPrice mode="choice" slot={{kind:"mastery",id:"mastery",level:2,left:Infinity}}/>);
    const signature = render(<SlotPrice mode="choice" slot={{kind:"signature",id:"signature-spell:fireball",level:3,left:0,max:1}}/>);
    expect(visible(mastery)).toBe("Мастерство II");
    expect(mastery).toContain('data-art="feature:spell-mastery"');
    expect(signature).toContain("Фирменное III");
    expect(signature).toContain("0/1");
    expect(signature).toContain('data-art="resource:signature-spell:fireball"');
    expect(signature).not.toContain("resource:spell-slot");
    const paid=render(<MechanicPrice value={{kind:"slot",level:3,
      payment:{kind:"signature",id:"signature-spell:fireball",level:3,left:1,max:1}}}/>);
    expect(paid).toContain('data-source="signature"');
    expect(paid).toContain('data-art="resource:signature-spell:fireball"');
    expect(visible(paid)).toBe("Фирменное III");
  });
  it("оплата канала и особого применения одновременно, требование минимального круга", () => {
    const c=hero("cleric",6);
    const sheet=derive(c);
    const two=render(<MechanicPrice value={{kind:"all",prices:[
      resourcePrice({id:"channel-divinity",c,sheet}),
      resourcePrice({id:"cleric-harness-divine-power",c,sheet}),
    ]}}/>);
    expect(two.match(/class="res-price"/g)).toHaveLength(2);
    expect(two).toContain('data-resource="channel-divinity"');
    expect(two).toContain('data-resource="cleric-harness-divine-power"');
    const minimum=render(<MechanicPrice value={{kind:"slot",level:2,minimum:true}}/>);
    expect(minimum).toContain("II+");
    const pactCost=render(<MechanicPrice value={{kind:"slot",source:"pact",level:2}}/>);
    expect(pactCost).toContain("Договор II");
  });
});
