import { SystemSymbol } from "../library/SystemSymbol";
import { SystemMessage } from "../library/Notice";
import { SearchField, SelectField } from "../library/Fields";
import { Button, IconButton } from "../library/Button";
import { SorceryBar, sorceryFirst } from "../profiles/sorcerer.profile";
import { specialSource } from "../../rules/profiles/arcaneSpells";
import { useMemo, useState } from "react";
import { spellCastingBlocked } from "../../rules/spellcasting";
import { listedSpells, spellListKey, type ListedSpell } from "../../rules/listedSpells";
import { groupKnown } from "../../rules/spellPreparation";
import { blockedTurn } from "../../rules/vitals";
import { spellEconomy } from "../../rules/acts";
import { formBlocksMagic, shapeCastingBlocked, availablePoints, adept, sorcery, knownMeta } from "../../rules/spellAction";
import { actualSpell, levelLabel, numeral, spellPayments } from "../../rules/spellPlan";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { type Price } from "../library/Mechanics";
import type { ReactionSet } from "../reactions";
import { SlotPrice } from "../Cost";
import { spellTimePrice } from "./spellMechanics";
import { useTable } from "../../table/bridge";
import { SpellCard, PendingAction, SpellRead } from "./SpellCard";
import { SlotBank, SpellRow, casterLabel, differentCastingStats } from "./SpellRows";
import type { Hero, ReadRequest } from "./SpellView";
import styles from "./Spells.module.css";

export { MagicStats } from "./SpellRows";

export function spellOffer(c: Character, sheet: Sheet, access: ListedSpell) {
  const { spell, classId, resourceId } = access;
  const { economy } = spellEconomy(spell.cast);
  const power = resourceId && sheet.resources.find(x => x.id === resourceId);
  const sources = resourceId || access.ritualOnly || access.fixedSlot ? [] : spellPayments(c, sheet, access);
  const source = sources.find(s => s.left > 0);
  const price = resourceId ? power && power.unlimited ? "без ячейки" : `особое · ${power ? Math.max(0, power.max - power.used) : 0} ост.`
    : !spell.level ? "заговор" : source?.kind === "mastery" ? "мастерство"
    : source?.kind === "signature" ? "фирменное"
    : (source?.kind === "pact" ? "договор " : "ячейка ") + (source?.level ?? spell.level) + " ур.";
  const usePoints = specialSource(c, sheet, classId, spell) && sheet.resources.some(r => r.id === "sorcery-points" && r.max - r.used >= spell.level);
  const ordinary = spellCastingBlocked(c, sheet, access);
  const quick = ordinary && economy === "action" && availablePoints(sheet, sorcery) + availablePoints(sheet, adept) >= 2 &&
    knownMeta(c, sheet, "quickened") && !spellCastingBlocked(c, sheet, { ...access, spell: actualSpell(spell, source?.level ?? spell.level, "quickened") });
  const reason = shapeCastingBlocked(c, sheet, access) ?? (c.profiles?.arcana?.deflection && spell.level ? "До конца следующего хода доступны только заговоры." : null)
    ?? (!quick ? ordinary : null) ??
    (economy === "passive" ? "Долгое наложение доступно вне боя."
      : resourceId ? (!power || (!power.unlimited && power.max <= power.used) ? "Использования закончились до отдыха." : null)
      : spell.level && !source && !usePoints ? "Нет подходящей ячейки." : null);
  const higher = sources.filter(s => s.left > 0 && s.level > spell.level);
  return { access, economy, price, reason, higher, source:source ?? sources[0], usePoints, slot: access.fixedSlot ?? source?.level ?? sources[0]?.level ?? spell.level };
}

export function battlePrice(c:Character, sheet:Sheet, item:ReturnType<typeof spellOffer>, reaction:boolean, compactFirst=false): Price {
  const {access,economy,source,higher} = item;
  const sp = access.spell;
  const prices: Price[] = [];
  if (access.resourceId) prices.push({ kind:"resource", id:access.resourceId, c, sheet });
  else if (!source?.left && item.usePoints) prices.push({ kind:"resource", id:sorcery, n:sp.level, c, sheet });
  else if (source?.kind === "signature" || source?.kind === "mastery")
    prices.push({kind:"slot",level:item.slot,payment:source});
  else if (sp.level && (reaction || compactFirst && sp.level === 1 || item.slot !== sp.level || source?.kind === "pact" || source?.created))
    prices.push({kind:"slot", level:item.slot, payment:source,
      minimum:reaction && higher.some(s => s.level > item.slot)});
  prices.push(spellTimePrice(economy),{kind:"next"});
  return {kind:"all",prices};
}

export function BattleSpells({ c, sheet, spells, group, openSpell, onClose, reactionSet }: Hero & {
  spells?: ListedSpell[]; group?: "reaction" | "main"; openSpell?: string; onClose?: () => void;
  reactionSet?: ReactionSet;
}) {
  const [draft, open] = useState<{ access: ListedSpell; sourceId?: string } | null>(null);
  const [help, read] = useState<ReadRequest>();
  const [query, search] = useState("");
  const [level, filterLevel] = useState("");
  const [filter, change] = useState("");
  const [tools, toggle] = useState(false);
  const bridge = useTable();
  const all = useMemo(() => spells ?? listedSpells(c, sheet), [c, sheet, spells]);
  const reaction = group === "reaction";
  const index = useMemo(() => groupKnown(all, true).filter(entries=>
    !reactionSet || reactionSet.includes(entries[0].spell.id)
  ).map(entries => {
    const variants = entries.map(l => spellOffer(c, sheet, l));
    const best = variants.find(v => !v.reason) ?? variants[0];
    const k = sheet.casting.find(k => k.classId === best.access.classId);
    const attribution = k && (variants.length > 1 || differentCastingStats(sheet.casting)) ? casterLabel(k) : undefined;
    return { ...best, attribution, reason: blockedTurn(c) ?? best.reason };
  }).filter(o => o.economy !== "passive" && (!group || (o.economy === "reaction") === (group === "reaction"))), [c, sheet, all, group, reactionSet]);
  const levels = [...new Set(index.map(o => o.access.spell.level))];
  const firstClass = c.classes[0]?.classId;
  const offensiveFirst = firstClass === "warlock" || firstClass === "cleric";
  const priority = ({ access: { spell } }: typeof index[number]) =>
    firstClass === "warlock" && spell.id === "eldritch-blast" ? 0 : spell.attack || spell.dmg?.length ? 1 : 2;
  const formReason = formBlocksMagic(c, sheet) && index[0]
    ? shapeCastingBlocked(c, sheet, index[0].access) : null;
  const normalize = (s: string) => s.trim().toLowerCase().replaceAll("ё", "е");
  const visible = index.filter(o => (!level || o.access.spell.level === Number(level)) &&
    (!filter || (filter === "ready" ? !o.reason : o.economy === filter)) &&
    normalize(o.access.spell.name + " " + o.access.spell.en).includes(normalize(query)));
  const external = openSpell && index.find(o => o.access.spell.id === openSpell.replace(/^repeat:/, ""))?.access;
  const active = external || draft?.access;
  // The ranger's first group follows the level filters directly. Keep the level in the row and for screen readers.
  const compactFirst = !reaction && levels[0] === 1 && !levels.includes(0) &&
    sheet.casting.length === 1 && sheet.casting[0].classId === "ranger" && !tools;
  const row = (item: typeof index[number]) => {
    const { access, reason, higher } = item;
    const sp = access.spell;

    return <SpellRow c={c} sheet={sheet} key={sp.id} l={{ ...access, fixedSlot: item.slot }} combat muted={!!reason}
      onTap={() => open({ access })} onInfo={() => read({ id: sp.id, classId: access.classId })}
      price={battlePrice(c,sheet,item,reaction,compactFirst)}
      source={item.attribution} label={[sp.name, item.price, item.attribution, reason].filter(Boolean).join(" · ")}
      status={reason && c.vitals?.form ? reason === formReason && !reaction ? undefined : reason : reason && c.toggles.rage ? "В ярости · магия недоступна" : reason && c.profiles?.arcana?.deflection && sp.level ? "Доступны только заговоры" : tools && higher.length > 0 ? "Усиление" : undefined} />;
  };
  const includePending = !reactionSet?.priority;
  const pending = includePending && c.pendingSpell && (!group || (c.pendingSpell.stage === "ready") === reaction);
  if (!index.length && !pending && !active) return null;
  return <section className={styles.battle} id={reaction ? undefined : "battle-spells"}>
    {includePending && !bridge?.Spell && <PendingAction c={c} sheet={sheet} read={read} reactions={group ? reaction : undefined} />}
    {!index.length ? null : reaction ? <div className="game-group">{visible.map(row)}</div> : <>
      {(!group || !sorceryFirst(c)) && <SorceryBar c={c} sheet={sheet} />}
      <div className={styles.caption}><h2 className="game-heading">Заклинания</h2><SlotBank c={c} sheet={sheet} compact /></div>
      {formReason && <SystemMessage className={styles.reason} role="status">{formReason}</SystemMessage>}
      <div className={styles.filters}>
        <Button pressed={!level} onClick={() => filterLevel("")}>Все</Button>
        {levels.map(l => <Button key={l} pressed={level === String(l)} onClick={() => filterLevel(String(l))}>{l ? numeral(l) : "Заговоры"}</Button>)}
        <IconButton type="button" aria-label="Поиск и доступность" expanded={tools} onClick={() => toggle(!tools)}><SystemSymbol id="system:search" size={16}/></IconButton>
      </div>
      {tools && <div className={styles.filters}>
        <SearchField aria-label="Поиск заклинания" placeholder="Название заклинания" value={query} onChange={e => search(e.currentTarget.value)} />
        <SelectField aria-label="Доступность и действие" value={filter} onChange={e => change(e.currentTarget.value)}>
          <option value="">Все действия</option><option value="ready">Доступные</option>
          <option value="action">Действие</option><option value="bonus">Бонусное</option>
          {!group && <option value="reaction">Реакция</option>}
        </SelectField>
      </div>}
      {!visible.length ? <Button onClick={() => { search(""); filterLevel(""); change(""); }}>Ничего не найдено · Сбросить фильтры</Button>
        : levels.map(l => {
          const rows = visible.filter(o => o.access.spell.level === l);
          if (!rows.length) return null;
          if (offensiveFirst && l === 0) rows.sort((a,b) => priority(a) - priority(b));
          return <section key={l} data-spell-level={l}>
            <h3 className={compactFirst && l === 1 || level === String(l) ? "sr-only" : undefined}>{levelLabel(l)}</h3>
            <div className="game-group">{rows.map(row)}</div>
            {tools && <div className={styles.choices}>{rows.flatMap(o => o.higher.map(s => <Button
              key={spellListKey(o.access) + s.id} disabled={!!o.reason}
              onClick={() => open({ access: o.access, sourceId: s.id })}>
              {o.access.spell.name} · <SlotPrice slot={s} mode="cost" compact />
            </Button>))}</div>}
          </section>;
        })}
    </>}
    {active && <SpellCard key={spellListKey(active)} l={active} initialSourceId={draft?.sourceId}
      repeat={openSpell?.startsWith("repeat:")} c={c} sheet={sheet} onRead={read}
      onClose={() => { open(null); if (external) onClose?.(); }} />}
    {help && <SpellRead c={c} {...help} onClose={() => read(undefined)}
      unavailableReason={index.find(o=>o.access.spell.id===help.id && o.access.classId===help.classId)?.reason}/>}
  </section>;
}
