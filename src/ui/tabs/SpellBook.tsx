import { SystemSymbol } from "../library/SystemSymbol";
import { SystemMessage } from "../library/Notice";
import { SearchField } from "../library/Fields";
import { Button } from "../library/Button";
import { ApplyButton } from "../library/Mechanics";
import { Balance } from "../Cost";
import { useMemo, useState } from "react";
import { RowChoice } from "../library/RowChoice";
import type { Character } from "../../rules/character";
import { spellListKey, type ListedSpell } from "../../rules/listedSpells";
import { getPreparation, groupKnown, bookEntries, togglePreparation } from "../../rules/spellPreparation";
import { levelLabel } from "../../rules/spellPlan";
import { spellSelectionBlocked } from "../../rules/spellselection";
import { canRitualCast } from "../../rules/spellcasting";
import { SpellCard } from "./SpellCard";
import { SpellRow, preparedMark, casterLabel, differentCastingStats } from "./SpellRows";
import type { Hero, ReadRequest } from "./SpellView";
import styles from "./Spells.module.css";

export function RestPreparation({ c, sheet, spells, onChange }: Hero & { spells: Character["spells"]; onChange: (spells: Character["spells"]) => void }) {
  const draft = useMemo(() => ({ ...c, spells }), [c, spells]);
  return <SpellBook c={draft} sheet={sheet} onChange={onChange} />;
}

export function SpellBook({ c, sheet, onChange, onRead }: Hero & { onChange?: (spells: Character["spells"]) => void; onRead?: (r: ReadRequest) => void }) {
  const preparing = !!onChange;
  const list = useMemo(() => bookEntries(c, sheet, preparing), [c, sheet, preparing]);
  const [source, chooseSource] = useState("");
  const [open, show] = useState<Record<number, boolean>>(() => ({ [list.at(-1)?.spell.level ?? 0]: true }));
  const [name, search] = useState("");
  const [chosenOnly, showChosen] = useState(false);
  const [rituals, setRituals] = useState(false);
  const [detail, inspect] = useState<{ l: ListedSpell; help: boolean }>();
  const [error, setError] = useState("");
  const counters = getPreparation(c, sheet, c.spells);
  const active = source || counters.sources[0]?.classId;
  const entries = list.filter(l => !preparing || l.classId === active);
  const levels = [...new Set(entries.map(l => l.spell.level))];
  const visible = entries.filter(l => (!chosenOnly || l.prepared || l.always) && (!rituals || canRitualCast(l)) &&
    (l.spell.name + " " + l.spell.en).toLowerCase().replaceAll("ё", "е").includes(name.toLowerCase().trim().replaceAll("ё", "е")));
  const groups = groupKnown(visible);
  const wizard = sheet.casting.some(k => k.classId === "wizard");
  const switchPrep = (l: ListedSpell) => {
    const caster = sheet.casting.find(k => k.classId === l.classId);
    if (!onChange || !caster) return;
    const next = togglePreparation(c, caster, l);
    if (!next) {
      setError(spellSelectionBlocked(c, caster, l.spell, undefined, true) ?? "Освободите место в подготовке.");
      return;
    }
    setError("");
    onChange(next);
    inspect(undefined);
  };
  const canToggle = (l: ListedSpell) => preparing && !!l.spell.level && !l.always && l.prepares;
  const controls = (l: ListedSpell) => canToggle(l)
    ? <RowChoice mode="prepare" title={l.spell.name} selected={!!l.prepared} onTap={() => switchPrep(l)}/>
    : undefined;
  const cell = (group: ListedSpell[]) => {
    const l = group.find(l => !l.ritualOnly && (l.prepared || l.always)) ?? group.find(l => l.ritualOnly) ?? group[0];
    const owner = sheet.casting.find(k => k.classId === l.classId);
    const source = owner && (differentCastingStats(sheet.casting) || group.length > 1) ? casterLabel(owner) : undefined;
    const status = group.length > 1 ? group.filter(g => g !== l).map(g => {
      const other = sheet.casting.find(k => k.classId === g.classId);
      return other && other !== owner ? "Также " + casterLabel(other) : g.note;
    }).filter(Boolean).join(" · ") :
      l.note ?? (l.prepares && l.spell.level && !l.prepared ? (wizard && l.classId === "wizard" ? "В книге · не подготовлено" : "Не подготовлено") : undefined);
    return <SpellRow key={l.spell.id} c={c} sheet={sheet} l={l} control={controls(l)} source={source} status={status}
      price={canToggle(l) ? null : l.always ? (l.ritualOnly ? "Ритуал" : "Всегда") :
        l.prepared && l.prepares && !!l.spell.level ? {kind:"selected"} : l.spell.level && !l.prepares ? "Известно" : null}
      onTap={() => { setError(""); inspect({ l, help: false }); }} onInfo={() => { setError(""); inspect({ l, help: true }); }} />;
  };
  if (!list.length) return null;
  return <div className={styles.book}>
    {preparing && counters.sources.length > 1 && <div className={styles.choices}>
      {counters.sources.map(s => <Button key={s.classId} pressed={active === s.classId} onClick={() => chooseSource(s.classId)}>
        {s.name} <Balance left={s.count} max={s.limit} /></Button>)}</div>}
    {(preparing || entries.length > 24) && <SearchField placeholder="Название на русском или английском" aria-label="Поиск в книге" value={name} onValueChange={search} />}
    {preparing && <Button type="button" variant="secondary" pressed={chosenOnly} onClick={() => showChosen(!chosenOnly)}>Только подготовленные</Button>}
    {error && <SystemMessage role="alert" className={styles.reason}>{error}</SystemMessage>}
    {levels.map(lv => {
      const subset = groups.filter(g => g[0].spell.level === lv);
      if (!subset.length) return null;
      const expanded = !!name || chosenOnly || rituals || !!open[lv];
      const count = subset.filter(g => g.some(a => a.prepares && a.prepared && !a.always)).length;
      const known = subset.some(g => g.some(a => a.prepares));
      const onlyBook = wizard && subset.every(g => g.every(a => a.classId === "wizard"));
      return <section key={lv} data-spell-level={lv}>
        <Button type="button" expanded={expanded} className={styles.level} onClick={() => show({ ...open, [lv]: !expanded })}>
          <b>{levelLabel(lv)}</b><span>{subset.length} {!lv ? "изучено" : known ? onlyBook ? "в книге" : "в списке" : "известно"}</span>
          {lv > 0 && known && <span>{preparedMark} {count}</span>}{expanded ? <SystemSymbol id="system:chevron-up" size={16}/> : <SystemSymbol id="system:chevron-down" size={16}/>}
        </Button>
        {expanded && <div className="game-group">{subset.map(cell)}</div>}
      </section>;
    })}
    {!groups.length && <Button onClick={() => { search(""); setRituals(false); showChosen(false); }}>Сбросить фильтры</Button>}
    {!preparing && <div className={styles.line}>{list.some(canRitualCast) && <Button variant="ghost" className="small" pressed={rituals}
      onClick={() => setRituals(!rituals)}>Ритуалы</Button>}
      {!!counters.limit && <small>{preparedMark} Подготовлено</small>}</div>}
    {detail && <SpellCard key={spellListKey(detail.l)} c={c} sheet={sheet} l={detail.l} mode={detail.help || preparing ? "read" : "book"}
      onRead={onRead} onClose={() => { inspect(undefined); setError(""); }}
      footer={!detail.help && canToggle(detail.l) && <>
        {error && <SystemMessage role="alert" className={styles.reason}>{error}</SystemMessage>}
        <ApplyButton onClick={() => switchPrep(detail.l)}>{detail.l.prepared ? "Снять с подготовки" : "Подготовить"}</ApplyButton>
      </> || undefined} />}
  </div>;
}
