import { useState } from "react";
import { IconArrowsHorizontal, IconFocus2, IconHandStop, IconUser } from "@tabler/icons-react";
import { actualSpell, areaShape, durationLabel, rangeLabel } from "../../rules/spellPlan";
import type { SpellResult } from "../../rules/spellcalc";
import { AttackBonus, Facts } from "../library/Mechanics";
import styles from "./Spells.module.css";

import { Geometry } from "../library/Geometry";

export function SpellGeometry({ r, meta }: { r: SpellResult; meta?: string }) {
  const [ring, setRing] = useState(false);
  const s = actualSpell(r.spell, r.slot, meta);
  const area = areaShape(s, r.slot, ring);
  const self = s.range === "На себя";
  const touch = s.range === "Касание";
  const Sign = touch ? IconHandStop : self ? IconUser : r.attack ? IconFocus2 : IconArrowsHorizontal;
  const heading = area?.name ?? (touch || self ? s.range : r.attack ? (s.attack === "melee" ? "Рукопашная атака" : "Дальняя атака") : "Дистанция");
  return <>
    {s.id === "wall-of-fire" && <div className={styles.choices}>
      <button aria-pressed={!ring} onClick={() => setRing(false)}>Стена</button>
      <button aria-pressed={ring} onClick={() => setRing(true)}>Кольцо</button>
    </div>}
    <Geometry type={area?.type} origin={self} title={heading}
      target={<Sign size={42} stroke={1.75} aria-hidden />}>
        {area?.dimensions.map(d => <Facts key={d} items={{kind:"area",text:d}} />)}
        {touch && s.id === "fly" && <Facts items={{kind:"target",text:"Согласная цель"}} />}
        {touch && s.id === "light" && <Facts items={{kind:"target",text:"Один предмет"}} />}
        {self && area && <Facts items={{kind:"target",text:"От вас"}} />}
        {!self && !touch && <Facts items={{kind:"range",text:(area ? "Дистанция " : "") + rangeLabel(s)}} />}
        {r.attack && <span><AttackBonus bonus={r.attack.value} /> к попаданию</span>}
        {s.conc && <Facts items={{kind:"concentration",text:"Концентрация"}} />}
        <Facts items={{kind:"duration",text:durationLabel(s)}} />
    </Geometry>
  </>;
}
