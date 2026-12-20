import { useState } from "react";
import { parseDice } from "../../rules/dice";
import type { SpellEffect } from "../../rules/vitals";
import { rollDamage } from "../roll";
import { Sheet as Modal } from "../common";
import { GameRow } from "../GameRow";
import { SpellRead } from "../tabs/SpellCard";
import { commit, Confirm, reason, type Owner } from "./divineAction";

export function LightningAgain({ c, sheet, effect }: Owner & { effect: SpellEffect }) {
  const [read, show] = useState(false);
  const [open, set] = useState(false);
  const [valid, choose] = useState(false);
  const dice = Math.max(effect.slot, 3) + Number(!!effect.storm);
  const dc = sheet.casting.find(k => k.classId === (effect.classId ?? "druid"))?.dc.value ?? 8 + sheet.prof.value + sheet.mods.wis;
  const detail = "ЛОВ против " + dc + " · при успехе половина";
  const blocked = reason(c, sheet, "action");
  const art = "spell:call-lightning";
  return <>
    <div className="game-group">
      <GameRow title="Ударить снова" detail={blocked || "ЛОВ " + dc + " · половина"} price={"● " + dice + "к10"} art={art}
        muted={!!blocked} onTap={() => { choose(false); set(true); }} onInfo={() => show(true)}/>
    </div>
    {open && <Modal open title="Ударить снова" art={art} onClose={() => set(false)}
      footer={<button className="primary" disabled={!valid || !!blocked} onClick={() => {
        rollDamage("Призыв молнии · повтор", parseDice(dice + "d10"), {
          beforeRoll: () => commit(c, sheet, "Ударить снова", "action", {}),
          onResult: () => set(false), onInfo: () => show(true), art, damageType: "lightning",
          note: detail, verdict: total => "При успехе " + Math.floor(total / 2),
        });
      }}>Ударить снова · {dice}к10</button>}>
      <p>Выберите видимую точку под тучей. ЛОВ против {dc} у каждой цели в 5 фт от неё.</p>
      <Confirm checked={valid} toggle={choose}>Точка под тучей выбрана</Confirm>
      {blocked && <small>{blocked}</small>}
    </Modal>}
    {read && <SpellRead c={c} id={effect.id} slot={effect.slot} classId={effect.classId} onClose={() => show(false)}/>}
  </>;
}
