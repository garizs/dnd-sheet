import { useMemo, type ReactNode } from "react";
import { MechanicCard } from "@garizs/dnd-ui/Mechanics";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { RulesText, srcLabel } from "../common";
import { catalogFor } from "../../data/personal";
import { derive, type SpellcastingInfo } from "../../rules/derive";
import type { Character } from "../../rules/character";
import type { Spell } from "../../rules/types";
import { listedSpells, type ListedSpell } from "../../rules/listedSpells";
import { isOutside } from "../../rules/ownCards";
import { useFighting } from "../../table/bridge";
import { Outside } from "../Outside";
import { spellSummary } from "./spellMechanics";
import type { Hero, ReadRequest } from "./SpellView";
import styles from "./Spells.module.css";

interface ReadProps {
  c: Character;
  onClose(): void;
  footer?: ReactNode;
  unavailableReason?: string | null;
}

export function SpellRead({ c, id, classId, ...props }: ReadRequest & ReadProps) {
  const sheet = useMemo(() => derive(c), [c]);
  const spell = catalogFor(c).spells[id];
  if (!spell) return null;
  const l = listedSpells(c, sheet).find(x => x.spell.id === id && (!classId || classId === x.classId))
    ?? { spell, classId: classId ?? spell.classes[0] ?? "", prepared: false, always: false };
  return <SpellCard {...props} c={c} sheet={sheet} l={l} mode="read"/>;
}

export function SpellPreview({ c, spell, caster }: { c: Character; spell: Spell; caster: SpellcastingInfo; arcanum?: boolean; ritualOnly?: boolean }) {
  const summary = spellSummary(spell, derive(c), caster.classId);
  return <><strong>{spell.name}</strong><p>{[...summary.meta, ...summary.detail].join(" · ")}</p><RulesText paras={spell.desc}/></>;
}

export function SpellCard({ c, sheet, l, mode, footer, onClose, unavailableReason }: Hero & ReadProps & {
  l: ListedSpell; mode?: "book" | "read"; onRead?: (r: ReadRequest) => void;
}) {
  const fighting = useFighting(c);
  const { spell, classId } = l;
  const available = !fighting && mode === "book" && (l.prepared || l.always) && isOutside("spell", spell.id);
  const summary = spellSummary(spell, sheet, classId);
  return <MechanicCard kind="spell" mode={available ? "apply" : "read"} open title={spell.name} art={"spell:" + spell.id}
    subtitle={[spell.level ? spell.level + " ур." : "Заговор", spell.cast].join(" · ")}
    className={styles.card} onClose={onClose} detail={[...summary.detail, ...summary.meta]}
    footer={available ? <Outside c={c} sheet={sheet} kind="spell" id={spell.id} source={classId} close={onClose}/> : footer}>
    {unavailableReason && <SystemMessage role="status">{unavailableReason}</SystemMessage>}
    <p>{[spell.comp.join(", "), spell.mat].filter(Boolean).join(" · ")}</p>
    <RulesText paras={spell.desc}/>
    {spell.higher && <><h4>На больших уровнях</h4><RulesText paras={spell.higher}/></>}
    {spell.src && <small>{srcLabel(spell.src)}</small>}
  </MechanicCard>;
}
