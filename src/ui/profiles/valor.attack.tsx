import { useState } from "react";
import type { AttackProfile } from "../attackProfiles";
import { VALOR } from "../../rules/resources";
import { spendCombatGift } from "../../rules/resourcesGift";
import { rollDie } from "../../rules/dice";
import { NumberField, validDie } from "./powers";

function CombatDie({value,sides}:{value:{face:string};sides:number}) {
  const [face,setFace]=useState(value.face);
  return <div className="power-form">
    <NumberField label={"Грань к"+sides+", если бросили сами"} value={face} max={sides}
      set={n=>{value.face=n;setFace(n);}}/>
    <small>Кость союзника добавится к урону оружия только при попадании.</small>
  </div>;
}

export default {
  classId:"valor-inspiration",
  applies(c) {
    const gift=c.resourceEffects?.ally;
    return !!gift?.valor && gift.expires>(c.vitals?.elapsed??0);
  },
  riders({c,a}) {
    const gift=c.resourceEffects?.ally;
    if (!gift?.valor || a.uid==="unarmed") return [];
    const value={face:""};
    return [{
      id:VALOR,label:"Боевое вдохновение",art:"feature:"+VALOR,sub:gift.source+" · к"+gift.die+" к урону",
      control:<CombatDie value={value} sides={gift.die}/>,
      apply(draft,damage) {
        if (!validDie(value.face,gift.die)) return "Укажите грань от 1 до "+gift.die;
        if (!spendCombatGift(draft,gift,Number(value.face)||rollDie(gift.die),damage)) return "Кость союзника уже использована.";
      },
    }];
  }
} satisfies AttackProfile;
