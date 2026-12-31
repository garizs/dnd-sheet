import { Button, IconButton } from "@garizs/dnd-ui/Button";
import { TextField } from "@garizs/dnd-ui/Fields";
import { ApplyButton, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import type { SpellSetView } from "@garizs/dnd-ui/play";
import { SpellSetCard } from "@garizs/dnd-ui/SpellSetCard";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { useMemo, useState } from "react";
import { catalogFor } from "../../data/personal";
import { newId, type Character } from "../../rules/character";
import type { SpellcastingInfo } from "../../rules/derive";
import { levelLabel } from "../../rules/spellPlan";
import { preparesFromList } from "../../rules/spellselection";
import { applySet, editSet, freeName, matchesSet, preparedNow, type SpellSet } from "../../rules/spellSets";
import { useStore } from "../../state/store";
import { SpellBook } from "./SpellBook";
import type { Hero } from "./SpellView";
import styles from "./Spells.module.css";

/** The hero may have come from a device with more books. */
const nameOf = (c: Character, id: string) => catalogFor(c).spells[id]?.name ?? id + " (нет в каталоге)";
const names = (c: Character, ids: string[]) => ids.map(id => nameOf(c, id)).join(", ");

function viewOf(c: Character, caster: SpellcastingInfo, set: SpellSet): SpellSetView {
  const fit = applySet(c, caster, set);
  const row = (state: SpellSetView["spells"][number]["state"], ids: string[]) => ids.map(id => ({ art: "spell:" + id, name: nameOf(c, id), state }));
  return { key: set.id, name: set.name, goal: set.goal, on: matchesSet(c, caster, set), limit: fit.limit,
    spells: [...row("ready", fit.take), ...row("always", fit.always), ...row("over", fit.over), ...row("missing", fit.missing)] };
}

/** Ready lists of prepared spells, separate for every class. During a rest c carries the draft of the preparation,
 * and a tap puts the set into it. Otherwise a tap opens the set, and today's preparation stays as it is. */
export function SpellSets({ c, sheet, classId, onPick }: Hero & { classId?: string; onPick?: (spells: Character["spells"]) => void }) {
  const write = useStore(s => s.writeSpellSets);
  const [edited, edit] = useState<{ set: SpellSet; fresh: boolean }>();
  const [picked, pick] = useState("");
  const sets = c.spellSets ?? [];
  const casters = sheet.casting.filter(k => k.prepared && (!classId || k.classId === classId));
  if (!casters.length) return null;
  const add = (caster: SpellcastingInfo) => {
    const set: SpellSet = { id: newId(), classId: caster.classId, name: freeName(sets, "Новый набор"), spells: preparedNow(c, caster) };
    // What is prepared is kept with this tap, the name can wait. An empty set is kept only once it has something.
    if (set.spells.length) write(c.id, list => [...list, set]);
    edit({ set, fresh: true });
  };
  const editing = edited && sheet.casting.find(k => k.classId === edited.set.classId);
  return <section className={styles.sets} data-part="spell-sets" aria-label="Наборы заклинаний">
    {casters.map(caster => {
      const own = sets.filter(s => s.classId === caster.classId), last = own.find(s => s.id === picked);
      const { over, missing } = last ? applySet(c, caster, last) : { over: [], missing: [] };
      return <div key={caster.classId}>
        <h3>Наборы{casters.length > 1 && " · " + caster.className}</h3>
        {own.map(set => <SpellSetCard key={set.id} set={viewOf(c, caster, set)} use={onPick ? "prepare" : "open"}
          onTap={() => {
            if (!onPick) return edit({ set, fresh: false });
            onPick(applySet(c, caster, set).spells);
            pick(set.id);
          }} onEdit={onPick && (() => edit({ set, fresh: false }))}/>)}
        {!!(over.length || missing.length) && <SystemMessage role="status" className={styles.setNote}>
          {!!over.length && <p>Не хватило мест: {names(c, over)}.</p>}
          {!!missing.length && <p>Сейчас недоступно: {names(c, missing)}.</p>}
        </SystemMessage>}
        <Button variant="ghost" onClick={() => add(caster)}><SystemSymbol id="system:plus" size={17}/>
          {preparedNow(c, caster).length ? onPick ? "Сохранить выбранное как набор" : "Сохранить подготовку как набор" : "Новый набор"}</Button>
      </div>;
    })}
    {edited && editing && <SetEditor key={edited.set.id} {...{ c, sheet, ...edited }} caster={editing} onClose={() => edit(undefined)}/>}
  </section>;
}

function SetEditor({ c, sheet, caster, set, fresh, onClose }: Hero & {
  caster: SpellcastingInfo; set: SpellSet; fresh: boolean; onClose: () => void;
}) {
  const write = useStore(s => s.writeSpellSets);
  const [fit] = useState(() => applySet(c, caster, set));
  const [spells, change] = useState(fit.spells);
  const [removed, remove] = useState<string[]>([]);
  const [name, rename] = useState(set.name);
  const [goal, aim] = useState(set.goal ?? "");
  const [sure, ask] = useState(false);
  const draft = useMemo(() => ({ ...c, spells }), [c, spells]);
  const chosen = preparedNow(draft, caster), book = catalogFor(c).spells;
  const kept = editSet(set, fit, chosen, removed);
  const result: SpellSet = { id: set.id, classId: set.classId, name: name.trim() || set.name, ...(goal.trim() && { goal: goal.trim() }), spells: kept };
  const save = (next: (list: readonly SpellSet[]) => SpellSet[]) => { write(c.id, next); onClose(); };
  const stored = !!c.spellSets?.some(s => s.id === set.id);
  const aside = (title: string, ids: string[]) => {
    const rows = ids.filter(id => kept.includes(id) && !chosen.includes(id));
    return !!rows.length && <><h3>{title}</h3><div className="game-group">{rows.map(id => {
      const spell = book[id], unread = spell && fit.missing.includes(id) && !preparesFromList(set.classId) && !c.spells.some(s => s.classId === set.classId && s.id === id);
      return <MechanicRow key={id} kind="spell" art={spell ? "spell:" + id : ""} title={spell?.name ?? id}
        meta={[!spell ? "Нет в каталоге" : unread ? "Нет в книге" : levelLabel(spell.level)]}
        control={<IconButton variant="ghost" aria-label={"Убрать из набора. " + (spell?.name ?? id)} onClick={() => remove([...removed, id])}>
          <SystemSymbol id="system:x" size={18}/></IconButton>}/>;
    })}</div></>;
  };
  return <MechanicCard open kind="spell" mode="edit" title={fresh ? "Новый набор" : "Набор"} onClose={onClose}
    footer={<div className={styles.setFoot}>
      <ApplyButton disabled={!kept.length} onClick={() => save(list => stored ? list.map(s => s.id === set.id ? result : s) : [...list, result])}>
        Сохранить · {chosen.length} из {fit.limit}</ApplyButton>
      {stored && <div>
        <Button variant="ghost" disabled={!kept.length} onClick={() => save(list => [...list, { ...result, id: newId(), name: freeName(list, result.name) }])}>
          <SystemSymbol id="system:duplicate" size={17}/>Копия</Button>
        <Button variant="ghost" onClick={() => sure ? save(list => list.filter(s => s.id !== set.id)) : ask(true)}>
          <SystemSymbol id="system:remove" size={17}/>{sure ? "Точно удалить" : "Удалить"}</Button>
      </div>}
    </div>}>
    <div className={styles.setBody}>
      <TextField aria-label="Название набора" value={name} maxLength={40} onValueChange={rename}/>
      <TextField aria-label="Для чего" placeholder="Для чего этот набор" value={goal} maxLength={90} onValueChange={aim}/>
      {aside("Не хватило мест", fit.over)}
      {aside("Сейчас недоступно", fit.missing)}
      {aside("Готово всегда, места не занимает", fit.always)}
    </div>
    <SpellBook c={draft} sheet={sheet} classId={set.classId} use="set" onChange={change}/>
  </MechanicCard>;
}
