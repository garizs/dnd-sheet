import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { usePoints } from "../../rules/abilityUse";
import { hasFeature, monkLevel } from "../../rules/monkActs";
import { markFeatureEffect } from "../../rules/vitals";
import { markOnce,turnMut,turnOf } from "../../rules/turn";
import { ResourcePrice } from "../Resources";
import type { AttackProfile } from "../attackProfiles";

const palm = "quivering-palm";
const harm = "mercy-hand-of-harm";
const freeHarm=(ctx:Pick<import("../attackProfiles").HitContext,"sheet"|"payment"|"a">) =>
  ctx.a.uid==="unarmed" && ctx.payment.from==="pool" && ctx.payment.label==="Шквал ударов" &&
  hasFeature(ctx.sheet,"mercy-flurry-of-healing-and-harm");
export default {
  classId:"monk",
  advantage:({c})=>c.vitals?.features?.some(f=>f.id==="empty-body") ? "Пустое тело · невидимость" : undefined,
  allow:(card,ctx)=>card.key!==palm && !(card.key===harm && freeHarm(ctx)),
  riders:ctx=>{
    const {c,sheet,a,showInfo}=ctx;
    if (freeHarm(ctx)) {
      const card=actCards(c,sheet,actsFor(c)).find(k=>k.key===harm);
      if (!card?.dice) return [];
      const {expr,text}=card.dice;
      const disabled=!!turnOf(c).once?.[harm];
      return [{id:card.id,label:card.name,art:"feature:"+card.id,sub:text+" · в Шквале без затрат ци",disabled,
        reason:disabled?"Уже применено в этом ходу":undefined,onInfo:()=>showInfo?.(card),apply:(x,damage)=>{
          const t=turnMut(x);
          if (t.once?.[harm]) return "Повреждающая рука уже применена в этом ходу";
          markOnce(t,harm);
          damage.extra.push({label:"Некротическая энергия",type:"necrotic",expr});
          damage.note+=" · Повреждающая рука · цель отравлена до конца вашего следующего хода";
        }}];
    }
    if (a.uid!=="unarmed" || !hasFeature(sheet,palm)) return [];
    const card=actCards(c,sheet,actsFor(c)).find(k=>k.id===palm+"#0");
    if (!card?.cost || !("res" in card.cost)) return [];
    const disabled=card.cost.left<3;
    const existing=c.vitals?.features?.find(f=>f.id===palm);
    const {inputs}=ctx;
    return [{
      id:card.id,label:card.name,art:"feature:"+card.id,
      sub:existing ? "Заменить метку · "+existing.detail : "Одна цель · "+monkLevel(c)+" дней",
      price:<ResourcePrice id="ki" n={3}/>, disabled, reason:disabled?"Нужно 3 ци":undefined,
      onInfo:()=>showInfo?.(card),
      control:<label className="aa-inline">Цель Дрожащей ладони
        <input maxLength={48} placeholder="Имя или метка" defaultValue={inputs.palmTarget}
          onChange={e=>{inputs.palmTarget=e.currentTarget.value;}}/>
      </label>,
      apply:(x,damage)=>{
        const target=inputs.palmTarget?.trim();
        if (!target) return "Укажите цель Дрожащей ладони";
        if (!usePoints(x,sheet,"ki",3)) return "Для Дрожащей ладони нужно ещё 3 ци";
        markFeatureEffect(x,palm,card.name,monkLevel(x)*86400,target);
        damage.note+=" · Дрожащая ладонь · "+target+" · "+monkLevel(x)+" дней";
      },
    }];
  },
} satisfies AttackProfile;
