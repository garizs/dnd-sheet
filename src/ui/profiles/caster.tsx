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
    <summary><Art art={"feature:" + blast} size={24} /> Бастион закона · {dice}к8</summary>
    <p>Сколько костей потратить для защиты от {amount} урона?</p>
    <div role="group" aria-label="Кости бастиона">
      {Array.from({ length: dice }, (_, i) => <button key={i} aria-pressed={count === i + 1} onClick={() => choose(i + 1)}>{i + 1}к8</button>)}
    </div>
    <button className="secondary" disabled={count > dice} onClick={() => {
      const faces = Array.from({ length: count }, () => rollDie(8));
      onResult(count, faces, Math.max(0, amount - faces.reduce((sum, n) => sum + n, 0)));
    }}>Потратить {count}к8 и бросить</button>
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
      <summary><Art art={"feature:" + grave} size={24} /> Сила могилы · 1/1</summary>
      <label className="vital-hit-row">Итог спасброска ХАР · Сл {dc}
        <input inputMode="numeric" value={roll} onChange={e => type(e.target.value)} />
      </label>
      {valid && <p role="status">{+roll} против {dc} · {+roll >= dc ? "Успех · остаётся 1 хит, право потрачено" : "Провал · 0 хитов, право остаётся"}</p>}
      <button className="primary" disabled={!valid} onClick={() => onResolve(+roll)}>Применить итог</button>
    </details>}
  </>;
}
