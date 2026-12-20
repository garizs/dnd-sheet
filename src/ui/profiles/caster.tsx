import { ApplyButton, Facts, SaveDC } from "../library/Mechanics";
import { Balance } from "../Cost";
import { useState } from "react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { rollDie } from "../../rules/dice";
import { bastionDice, blast, grave, spendBastion } from "../../rules/profiles/caster";
import { Art } from "../Art";

export function BastionChoice({ c, amount, onResult }: {
  c: Character; amount: number; onResult: (count: number, faces: number[], after: number) => void;
}) {
  const [count, choose] = useState(1);
  const dice = bastionDice(c);
  if (!dice || amount < 1) return null;
  return <details>
    <summary><Art art={"feature:" + blast} size={24} /> Бастион закона · <Facts items={{kind:"die",die:8,text:dice+"к8"}} /></summary>
    <p>Сколько костей потратить для защиты от {amount} урона?</p>
    <div role="group" aria-label="Кости бастиона">
      {Array.from({ length: dice }, (_, i) => <button key={i} aria-pressed={count === i + 1} onClick={() => choose(i + 1)} aria-label={i + 1 + "к8"}>
        <Facts items={{kind:"die",die:8,text:i + 1 + "к8"}} /></button>)}
    </div>
    <ApplyButton intent="secondary" aria-label={"Потратить " + count + "к8 и бросить"} disabled={count > dice} onClick={() => {
      const faces = Array.from({ length: count }, () => rollDie(8));
      onResult(count, faces, Math.max(0, amount - faces.reduce((sum, n) => sum + n, 0)));
    }}>Потратить <Facts items={{kind:"die",die:8,text:count + "к8"}} /> и бросить</ApplyButton>
  </details>;
}

export function applyBastion(c: Character, n: number): boolean {
  return n === 0 || n <= bastionDice(c) && spendBastion(c, n);
}

export function canUseGrave(sheet: Sheet, critical: boolean) {
  return !critical && sheet.resources.some(r => r.id === grave && r.used < r.max);
}

export function GraveChoice({ amount, onResolve }: { amount: number; onResolve: (roll: number) => void }) {
  const [radiant, mark] = useState(false);
  const [roll, type] = useState("");
  const dc = 5 + amount;
  const valid = /^-?\d{1,3}$/.test(roll.trim());
  return <>
    <label className="vital-check"><input type="checkbox" checked={radiant} onChange={e => mark(e.target.checked)} />Урон излучением</label>
    {!radiant && <details>
      <summary><Art art={"feature:" + grave} size={24} /> Сила могилы · <Balance left={1} max={1} /></summary>
      <label className="vital-hit-row">Итог · <SaveDC full ability="ХАР" dc={dc} />
        <input aria-label={"Итог спасброска ХАР · Сл " + dc} inputMode="numeric" value={roll} onChange={e => type(e.target.value)} />
      </label>
      {valid && <p role="status">{+roll} против {dc} · {+roll >= dc ? "Успех · остаётся 1 хит, право потрачено" : "Провал · 0 хитов, право остаётся"}</p>}
      <ApplyButton disabled={!valid} onClick={() => onResolve(+roll)}>Применить итог</ApplyButton>
    </details>}
  </>;
}
