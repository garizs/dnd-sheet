import { useState } from "react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { rollD20 } from "../../rules/dice";
import { useStore } from "../../state/store";
import type { AfterRollProps } from "../AfterRollAbilities";
import { ApplyButton, MechanicRow, type Price } from "../library/Mechanics";
import { replaceD20 } from "../roll";

export type Hero = { c: Character; sheet: Sheet };

/** Keep a stale or repeated confirmation from spending the hero's next turn. */
export function change(c: Character, label: string, apply: (x: Character) => void) {
  const st = useStore.getState();
  if (st.currentId !== c.id || st.chars[c.id] !== c) return false;
  st.update(c.id, apply, label);
  return true;
}

export function Target({ label = "Цель", value, set }: { label?: string; value: string; set: (v: string) => void }) {
  return <label>{label}<input type="text" maxLength={80} value={value} onChange={e => set(e.target.value)} /></label>;
}

export function Positive({ label, value, set }: { label: string; value: number; set: (v: number) => void }) {
  return <label>{label}<input inputMode="numeric" type="number" min={0} max={9999} value={value || ""}
    onChange={e => set(Math.min(9999, Math.max(0, Math.floor(+e.target.value))))} /></label>;
}
export function Confirmation({ label, checked, set }: { label: string; checked: boolean; set: (v: boolean) => void }) {
  return <label className="row"><input type="checkbox" checked={checked} onChange={e => set(e.target.checked)} />{label}</label>;
}

/** Failed saves are reported by the player. The new face is compulsory, even on a lower result. */
export function SaveAgain({ c, applied, total, label, art, detail, pay, price }: AfterRollProps & {
  label: string; art: string; detail: string; price?: Price; pay: (x: Character) => boolean;
}) {
  const roll = useStore(s => s.lastRoll);
  const physical = useStore(s => s.physicalDice);
  const [declared, setDeclared] = useState(false);
  const [face, setFace] = useState(0);
  if (!roll || applied?.includes(label) || (roll.dc != null && total >= roll.dc)) return null;
  return <div className="aa-form">
    <MechanicRow kind="ability" title={label} art={art} detail={["При провале", detail]} price={price}
      onTap={() => setDeclared(!declared)} selected={declared} />
    {declared && <>
      <p>Спасбросок {total} провален. Новый итог останется, даже если он ниже.</p>
      {physical && <Positive label="Новая грань к20" value={face} set={setFace} />}
      <ApplyButton intent="secondary" disabled={physical && !(face > 0 && face <= 20)} onClick={() => {
        if (useStore.getState().lastRoll?.id !== roll.id) return;
        let paid = false;
        if (change(c, label, x => { paid = pay(x); }) && paid)
          replaceD20(roll.id, physical ? face : rollD20(0, "normal").kept, label);
      }}>Перебросить</ApplyButton>
    </>}
  </div>;
}
