import { Button } from "@garizs/dnd-ui/Button";
import { Balance } from "@garizs/dnd-ui/Cost";
import { useMemo, useState } from "react";
import type { Character } from "../../rules/character";
import { getPreparation } from "../../rules/spellPreparation";
import { SpellBook } from "./SpellBook";
import { SpellSets } from "./SpellSets";
import type { Hero } from "./SpellView";
import styles from "./Spells.module.css";

/** What is prepared for the day, the same at home and at the table: a ready set, then changes by hand. */
export function RestPreparation({ c, sheet, spells, onChange }: Hero & { spells: Character["spells"]; onChange: (spells: Character["spells"]) => void }) {
  const draft = useMemo(() => ({ ...c, spells }), [c, spells]);
  const [source, chooseSource] = useState("");
  const { sources } = getPreparation(c, sheet, spells);
  const classId = (sources.find(s => s.classId === source) ?? sources[0])?.classId;
  if (!classId) return null;
  return <div className={styles.preparation}>
    {sources.length > 1 && <div className={styles.choices}>
      {sources.map(s => <Button key={s.classId} pressed={classId === s.classId} onClick={() => chooseSource(s.classId)}>
        {s.name} <Balance left={s.count} max={s.limit} /></Button>)}</div>}
    <SpellSets key={"sets:" + classId} c={draft} sheet={sheet} classId={classId} onPick={onChange} />
    <SpellBook key={"book:" + classId} c={draft} sheet={sheet} classId={classId} onChange={onChange} />
  </div>;
}
