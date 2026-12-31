import { useState } from "react";
import { IconButton } from "@garizs/dnd-ui/Button";
import { ApplyButton } from "@garizs/dnd-ui/Mechanics";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { NumericField, SelectField, CheckboxField } from "@garizs/dnd-ui/Fields";
import { damageTypeById } from "../data/catalog";
import { decide } from "../table/personalFight";
import type { Character } from "../rules/character";
import { derive } from "../rules/derive";
import { useStore } from "../state/store";
import { useTable, type TableBridge } from "../table/bridge";

type Correction = Parameters<NonNullable<TableBridge["manual"]>>[0];

export function useHealth(c: Character) {
  const table = useTable();
  const update = useStore(s => s.update), notify = useStore(s => s.notify);
  return async (change: Correction, label: string) => {
    if (table?.seated && !table.ended) {
      if (!table.manual) return notify({ text: "Нет связи" });
      return table.manual(change);
    }
    const result = await update(c.id, x => decide(x, { type: "manual", actor: "self", change }), label);
    const text = result.refusal || result.made;
    if (text) notify({ text });
    return !text;
  };
}

export const healthOf = (c: Character) => ({
  op: "health" as const, current: c.hp.current, max: derive(c).hpMax.value, temp: c.hp.temp,
  success: c.deathSaves.ok, failed: c.deathSaves.fail, stable: !!c.deathSaves.stable,
});
export function VitalsEditor({ c }: { c: Character }) {
  const [amount, set] = useState(""), [type, choose] = useState(""), [critical, mark] = useState(false);
  const correct = useHealth(c);
  const n = Number(amount), ok = Number.isSafeInteger(n) && n > 0;
  const submit = async (op: "heal" | "damage" | "temp") => {
    if (!ok) return;
    const label = { damage: "Урон", heal: "Лечение", temp: "Временные хиты" }[op];
    if (await correct({ op, n, ...op === "damage" && { damageType: type || undefined, critical } }, label)) {
      set(""); mark(false);
    }
  };
  return <div className="vital-editor">
    <div className="vital-editor-top">
      <SelectField value={type} onValueChange={choose} aria-label="Вид урона">
        <option value="">После защиты</option>
        {Object.entries(damageTypeById).map(([key, row]) => <option value={key} key={key}>{row.name}</option>)}
      </SelectField>
      <CheckboxField checked={critical} label="Критическое попадание" onCheckedChange={mark}/>
    </div>
    <div className="vital-entry">
      <NumericField id="vital-amount" inputMode="numeric" aria-label="Хиты" placeholder="0" value={amount}
        onValueChange={set} onKeyDown={e => { if (e.key === "Enter" && !e.repeat) void submit("damage"); }}/>
      <ApplyButton intent="danger" disabled={!ok} onClick={() => void submit("damage")}>Урон</ApplyButton>
      <ApplyButton disabled={!ok} onClick={() => void submit("heal")}>{c.deathSaves.fail >= 3 ? "Оживить" : "Лечение"}</ApplyButton>
      <ApplyButton intent="secondary" disabled={!ok} onClick={() => void submit("temp")}>Временные</ApplyButton>
    </div>
    {amount && !ok && <SystemMessage role="status">Целые хиты · от 1</SystemMessage>}
  </div>;
}
export function ClearTemp({ c }: { c: Character }) {
  const correct = useHealth(c);
  return <IconButton className="vital-clear" aria-label="Убрать временные хиты"
    onClick={() => void correct({ ...healthOf(c), temp: 0 }, "Временные хиты закончились")}>
    <SystemSymbol id="system:x" size={16}/>
  </IconButton>;
}
