import { useState } from "react";
import { rollDie } from "../../rules/dice";
import { applyRollDie } from "../../state/adjustRoll";
import type { RollResult } from "../../state/store";
import { NumericField } from "../library/Fields";
import { MechanicRow } from "../library/Mechanics";

/** These bonuses add one optional die only after a spell result is known. */
export function DivineDie({ roll, title, art, type, label, beforeApply }: {
  roll: RollResult; title: string; art: string; type: "healing" | "fire" | "radiant";
  label: string; beforeApply: () => boolean;
}) {
  const [face, enter] = useState("");
  const manual = !roll.faces?.length;
  const invalid = manual && !/^[1-8]$/.test(face);
  return <>
    {manual && <NumericField label={title + " · грань к8"} labelClassName="divine-target"
      min={1} max={8} maxLength={1} value={face} onValueChange={enter}
      error={face && invalid ? "Нужна грань от 1 до 8" : undefined}
      help="Введите грань, только если она ещё не включена в итог."/>}
    <MechanicRow kind="ability" art={art} title={title} label={label}
      effects={[type === "healing" ? {formula:"1к8",kind:"heal"} : {formula:"1к8",type}]}
      detail={type === "radiant" ? "Одной цели" : undefined} disabled={invalid}
      onTap={() => {
        if (!invalid) applyRollDie(roll.id, manual ? Number(face) : rollDie(8), title, {d:8,type}, beforeApply);
      }}/>
  </>;
}
