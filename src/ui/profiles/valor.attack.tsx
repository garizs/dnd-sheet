import { useState } from "react";
import type { AttackProfile } from "../attackProfiles";
import type { AttackInputs } from "../../rules/pendingAttack";
import { VALOR } from "../../rules/resources";
import { spendCombatGift } from "../../rules/resourcesGift";
import { rollDie } from "../../rules/dice";
import { NumberField, validDie } from "./powers";

function CombatDie({inputs,sides}:{inputs:AttackInputs;sides:number}) {
  const [face,setFace]=useState(inputs.valor??"");
  return <div className="power-form">
    <NumberField label={"Грань к"+sides+", если бросили сами"} value={face} max={sides}
      set={n=>{inputs.valor=n;setFace(n);}}/>
    <small>Кость союзника добавится к урону оружия только при попадании.</small>
  </div>;
}

export default {
  classId:"valor-inspiration",
  applies(c) {
    const gift=c.resourceEffects?.ally;
    return !!gift?.valor && gift.expires>(c.vitals?.elapsed??0);
  },
  riders({c,sheet,a,inputs}) {
    const gift=c.resourceEffects?.ally;
    if (!gift?.valor || a.uid==="unarmed") return [];
    return [{
      id:VALOR,label:"Боевое вдохновение",art:"feature:"+VALOR,sub:gift.source,price:{kind:"resource",id:"ally",c,sheet},
      effects:[{kind:"damage",formula:"1к"+gift.die,type:a.damageType}],
      control:<CombatDie inputs={inputs} sides={gift.die}/>,
      apply(draft,damage) {
        if (!validDie(inputs.valor??"",gift.die)) return "Укажите грань от 1 до "+gift.die;
        if (!spendCombatGift(draft,gift,Number(inputs.valor)||rollDie(gift.die),damage)) return "Кость союзника уже использована.";
      },
    }];
  }
} satisfies AttackProfile;
