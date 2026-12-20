import { useState } from "react";
import { channel } from "../../rules/divineSpells";
import type { Character } from "../../rules/character";
import { crText } from "../../rules/profiles/beast";
import type { ProfileActionProps } from "../abilityProfiles";
import { ActionModal, commit, reason, title } from "./divineAction";

export const turn = "channel-divinity-turn-undead";
export const clericLevel = (c: Character) => c.classes.find(k => k.classId === "cleric")?.level ?? 0;
export const threshold = (n: number) => n >= 17 ? 4 : n >= 14 ? 3 : n >= 11 ? 2 : n >= 8 ? 1 : n >= 5 ? 0.5 : -1;

export function TurnUndead(props: ProfileActionProps) {
  const { c, sheet, card, onClose } = props;
  const [targets, change] = useState<{ cr: number; saved: boolean }[]>([]);
  const max = threshold(clericLevel(c));
  const outcomes = targets.map(({ saved, cr }, i) => "Цель " + (i + 1) + " · ПО " + crText(cr) + " · " +
    (saved ? "Успех, без эффекта" : cr <= max ? "Уничтожена" : "Изгнана до минуты"));
  const name = title(card);
  const blocked = reason(c, sheet, "action", { [channel]: 1 });
  return <ActionModal {...props} blocked={blocked} button="Применить за 1 канал" onAccept={() => {
    const report = ["Нежить в 30 фт · МДР против " + card.save?.dc, ...outcomes];
    if (commit(c, sheet, name, "action", { [channel]: 1 }, undefined, report)) onClose();
  }}>
    <strong>Нежить в 30 фт · МДР против {card.save?.dc}</strong>
    <p>При провале цель изгнана на 1 минуту или до получения урона. {max >= 0 && "При ПО до " + crText(max) + " включительно уничтожена."}</p>
    {targets.map((t, i) => <div className="divine-stack" key={i}>
      <strong>{outcomes[i]}</strong>
      <div className="divine-line">
        <select aria-label={"ПО цели " + (i + 1)} value={t.cr} onChange={e => change(targets.map((item, j) => i === j ? { ...t, cr: +e.target.value } : item))}>
          {[0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, n) => n + 1)].map(n => <option key={n} value={n}>ПО {crText(n)}</option>)}
        </select>
        <button onClick={() => change(targets.map((item, j) => i === j ? { ...t, saved: !item.saved } : item))}>{t.saved ? "Успех" : "Провал"}</button>
        <button onClick={() => change(targets.filter((_, j) => j !== i))}>Убрать</button>
      </div>
    </div>)}
    <button className="secondary" onClick={() => change([...targets, { cr: 0.5, saved: false }])}>Добавить цель</button>
    <small>Согласуйте спасброски и ПО каждой цели. Можно применить с ручным учётом результатов.</small>
  </ActionModal>;
}
