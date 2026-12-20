import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { SystemMessage } from "../library/Notice";
import { CheckboxField, NumericField } from "../library/Fields";
import { Button } from "../library/Button";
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
  return <Disclosure>
    <DisclosureSummary><Art art={"feature:" + blast} size={24} /> Бастион закона · <Facts items={{kind:"die",die:8,text:dice+"к8"}} /></DisclosureSummary>
    <p>Сколько костей потратить для защиты от {amount} урона?</p>
    <div role="group" aria-label="Кости бастиона">
      {Array.from({ length: dice }, (_, i) => <Button key={i} pressed={count === i + 1} onClick={() => choose(i + 1)} aria-label={i + 1 + "к8"}>
        <Facts items={{kind:"die",die:8,text:i + 1 + "к8"}} /></Button>)}
    </div>
    <ApplyButton intent="secondary" aria-label={"Потратить " + count + "к8 и бросить"} disabled={count > dice} onClick={() => {
      const faces = Array.from({ length: count }, () => rollDie(8));
      onResult(count, faces, Math.max(0, amount - faces.reduce((sum, n) => sum + n, 0)));
    }}>Потратить <Facts items={{kind:"die",die:8,text:count + "к8"}} /> и бросить</ApplyButton>
  </Disclosure>;
}

export function applyBastion(c: Character, n: number): boolean {
  return n === 0 || n <= bastionDice(c) && spendBastion(c, n);
}

export function canUseGrave(sheet: Sheet, critical: boolean) {
  return !critical && sheet.resources.some(r => r.id === grave && r.used < r.max);
}

export function GraveChoice({ c, sheet, amount, onResolve }: { c: Character; sheet: Sheet; amount: number; onResolve: (roll: number) => void }) {
  const [radiant, mark] = useState(false);
  const [roll, type] = useState("");
  const dc = 5 + amount;
  const valid = /^-?\d{1,3}$/.test(roll.trim());
  return <>
    <label className="vital-check"><CheckboxField checked={radiant} onCheckedChange={mark} />Урон излучением</label>
    {!radiant && <Disclosure>
      <DisclosureSummary><Art art={"feature:" + grave} size={24} /> Сила могилы · <Balance compact id={grave} c={c} sheet={sheet} left={1} max={1} /></DisclosureSummary>
      <label className="vital-hit-row">Итог · <SaveDC full ability="ХАР" dc={dc} />
        <NumericField aria-label={"Итог спасброска ХАР · Сл " + dc} inputMode="numeric" value={roll} onValueChange={type} />
      </label>
      {valid && <SystemMessage as="p" role="status">{+roll} против {dc} · {+roll >= dc ? "Успех · остаётся 1 хит, право потрачено" : "Провал · 0 хитов, право остаётся"}</SystemMessage>}
      <ApplyButton disabled={!valid} onClick={() => onResolve(+roll)}>Применить итог</ApplyButton>
    </Disclosure>}
  </>;
}
