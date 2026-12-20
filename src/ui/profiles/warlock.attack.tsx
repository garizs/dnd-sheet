import type { AttackProfile } from "../attackProfiles";
import { WRATH, CURSE, ENTROPIC, onPatronTurnEnd, patronAttack, patronAttackRolled, patronHit, wrathAvailable } from "../../rules/profiles/warlock";
import { ownPowers, profile } from "../../rules/profiles/powers";
import { useStore } from "../../state/store";
import { Art } from "../Art";

export default {
  classId:"warlock",
  Before({c}) {
    const p = profile(c);
    const curse = p.curse && p.curse.expires > (c.vitals?.elapsed ?? 0) ? p.curse.target : "";
    const enemy = p.ward?.target || curse;
    if (!enemy) return null;
    return <div className="power-list">
      <button className="secondary" aria-pressed={p.weaponTarget===enemy} disabled={!!c.pendingAttack}
        onClick={()=>useStore.getState().update(c.id,x=>{
          if (!x.pendingAttack) ownPowers(x).weaponTarget = p.weaponTarget===enemy?undefined:enemy;
        })}>
        <Art art={"feature:"+(curse?CURSE:ENTROPIC)} size={22}/>
        {p.weaponTarget===enemy ? "Цель · " + enemy + (curse?" · крит 19–20":" · преимущество") : "Атаковать оружием · " + enemy}
      </button>
    </div>;
  },
  end:onPatronTurnEnd,
  allow:k=>![WRATH,CURSE,ENTROPIC].includes(k.key),
  weapon({c,a}) {
    const crit = patronAttack(c,profile(c).weaponTarget ?? "").critFrom;
    return crit ? {...a,critFrom:Math.min(a.critFrom ?? 20,crit)} : a;
  },
  advantage:({c})=>patronAttack(c,profile(c).weaponTarget ?? "").advantage,
  attempt(c) { patronAttackRolled(c,profile(c).weaponTarget ?? ""); },
  riders({c}) {
    return patronAttack(c,profile(c).weaponTarget ?? "").riders.map(r=>({
      ...r,apply(x) { if (!wrathAvailable(x)) return "Сверьте ход и наличие сосуда в руках."; },
    }));
  },
  hit(c,damage,ctx,picked) {
    const target = profile(ctx.c).weaponTarget ?? "";
    if ((profile(c).weaponTarget ?? "") !== target) return "Цель изменилась.";
    damage.extra.push(...patronHit(c,target,picked).map(group=>({...group,type:group.type??damage.type})));
    if (target) delete ownPowers(c).weaponTarget;
  },
  miss(c) { if (c.profiles?.powers) delete c.profiles.powers.weaponTarget; },
} satisfies AttackProfile;
