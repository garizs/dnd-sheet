import type { AttackProfile, AttackRider } from "../attackProfiles";
import { SMITE, onlyThirst, pactSmite } from "../../rules/profiles/warlockPact";
import { markOnce, turnMut } from "../../rules/turn";
import { ChainFamiliar } from "./warlockPact";
import { PATRONS, WRATH, CURSE, ENTROPIC, onPatronTurnEnd, patronAttack, patronAttackRolled, patronHit, wrathAvailable } from "../../rules/profiles/warlock";
import { ownPowers, profile } from "../../rules/profiles/powers";
import { useStore } from "../../state/store";
import { MechanicRow } from "../library/Mechanics";
import { dice, flat } from "../../rules/dice";
import { hitEffects } from "../tabs/attackDamage";

export default {
  classId:"warlock",
  Before({c}) {
    const p = profile(c);
    const curse = p.curse && p.curse.expires > (c.vitals?.elapsed ?? 0) ? p.curse.target : "";
    const enemy = p.ward?.target || curse;
    if (!enemy) return null;
    return <div className="power-list">
      <MechanicRow kind="choice" art={"feature:"+(curse?CURSE:ENTROPIC)}
        selected={p.weaponTarget===enemy} muted={!!c.pendingAttack}
        title={p.weaponTarget===enemy ? "Цель · " + enemy + (curse?" · крит 19–20":" · преимущество") : "Атаковать оружием · " + enemy}
        onTap={c.pendingAttack ? undefined : ()=>useStore.getState().update(c.id,x=>{
          if (!x.pendingAttack) ownPowers(x).weaponTarget = p.weaponTarget===enemy?undefined:enemy;
        })}/>
    </div>;
  },
  end:onPatronTurnEnd,
  After: ChainFamiliar,
  allow:k=>![WRATH,CURSE,ENTROPIC,SMITE].includes(k.key),
  weapon({c,a}) {
    const crit = patronAttack(c,profile(c).weaponTarget ?? "").critFrom;
    return crit ? {...a,critFrom:Math.min(a.critFrom ?? 20,crit)} : a;
  },
  advantage:({c})=>patronAttack(c,profile(c).weaponTarget ?? "").advantage,
  attemptReason({c,a,sheet,payment}) {
    if (payment.from==="action" && payment.n>1 && onlyThirst(c,sheet) &&
        (a.uid!==profile(c).blade || !c.turn?.once?.["attack:pact-weapon"]))
      return "Жаждущий клинок даёт вторую атаку только оружием договора.";
  },
  attempt(c,{a,payment,sheet}) {
    patronAttackRolled(c,profile(c).weaponTarget ?? "");
    if (payment.from==="action" && payment.n===1 && onlyThirst(c,sheet))
      markOnce(turnMut(c),profile(c).blade===a.uid ? "attack:pact-weapon" : "attack:other-weapon");
  },
  riders({c,a,sheet}) {
    const genie=profile(c).genie;
    const offers:AttackRider[]=patronAttack(c,profile(c).weaponTarget ?? "").riders.map(r=>({
      ...r,...(genie && r.id === WRATH ? {...hitEffects(flat(sheet.prof.value),PATRONS[genie].type),sub:undefined} : {}),
      apply(x) { if (!wrathAvailable(x)) return "Сверьте ход и наличие сосуда в руках."; },
    }));
    if (sheet.pact && a.uid===profile(c).blade && sheet.features.some(f=>f.feature.id===SMITE)) {
      const reason=c.turn?.once?.[SMITE] ? "Уже в этот ход" : c.pactUsed>=sheet.pact.count ? "Нет ячейки договора" : undefined;
      const level=sheet.pact.level;
      offers.push({id:SMITE,art:"feature:"+SMITE,label:"Мистическая кара",
        ...hitEffects(dice(level+1,8),"force"), price:{kind:"slot",source:"pact",level},
        disabled:!!reason,reason,apply(x,damage) {
          if (x.pactUsed!==c.pactUsed || !pactSmite(x,sheet,a.uid,damage))
            return "Проверьте оружие договора и доступные ячейки.";
        }});
    }
    return offers;
  },
  hit(c,damage,ctx,picked) {
    const target = profile(ctx.c).weaponTarget ?? "";
    if ((profile(c).weaponTarget ?? "") !== target) return "Цель изменилась.";
    damage.extra.push(...patronHit(c,target,picked).map(group=>({...group,type:group.type??damage.type})));
    if (target) delete ownPowers(c).weaponTarget;
  },
  miss(c) { if (c.profiles?.powers) delete c.profiles.powers.weaponTarget; },
} satisfies AttackProfile;
