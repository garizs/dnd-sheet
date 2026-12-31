import { no } from "@garizs/dnd-core/refusals";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { SearchField, SelectField } from "@garizs/dnd-ui/Fields";
import { Button, IconButton } from "@garizs/dnd-ui/Button";
import { useMemo, useState } from "react";
import { RowChoice } from "@garizs/dnd-ui/RowChoice";
import type { Character } from "../../rules/character";
import { derive, type SpellcastingInfo } from "../../rules/derive";
import type { Spell } from "../../rules/types";
import { catalogFor } from "../../data/personal";
import { useStore } from "../../state/store";
import { Balance } from "@garizs/dnd-ui/Cost";
import { ApplyButton, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { RestDialog } from "../Rest";
import { affinities, divineLevel, divineMagic, divineSpell } from "../../rules/featureOptions";
import { canReplaceCantrip, classGrantedSpellIds, preparesFromList, selectableSpell, spellSelectionBlocked, spellSelectionStatus, subclassSpellAccess } from "../../rules/spellselection";
import { levelLabel, numeral } from "../../rules/spellPlan";
import { getPreparation } from "../../rules/spellPreparation";
import { endHold } from "../endHold";
import { bardSecrets } from "../../rules/profiles/bard";
import { listedSpells, type ListedSpell } from "../../rules/listedSpells";
import { SpellCard, SpellRead } from "./SpellCard";
import { OriginSpellExchange } from "./SpellOrigins";
import { SpellBook } from "./SpellBook";
import { SpellSets } from "./SpellSets";
import { MagicStats, SlotBank, SpellRow } from "./SpellRows";
import { useFighting } from "../../table/bridge";
import type { Hero, ReadRequest } from "./SpellView";
import styles from "./Spells.module.css";

export { SpellCard, SpellPreview, SpellRead } from "./SpellCard";
export { RestPreparation } from "./RestPreparation";
export { listedSpells, spellListKey, type ListedSpell } from "../../rules/listedSpells";

export function MagicTab({ c, sheet }: Hero) {
  const [browse, setBrowse] = useState<SpellcastingInfo>();
  const [rest, setRest] = useState<"short" | "long" | null>(null);
  const [info, read] = useState<ReadRequest>();
  const fighting = useFighting(c);
  const prep = getPreparation(c, sheet, c.spells);
  const casters = sheet.casting.filter(k => !k.classId.startsWith("owner:") && k.classId !== "race");
  const mixedPrep = !!prep.limit && casters.length > 1;
  const known = listedSpells(c, sheet);
  const concentration = c.concentration && catalogFor(c).spells[c.concentration];
  const wizard = casters.some(k => k.classId === "wizard");
  const hasSlots = !!sheet.pact || sheet.slots.some(Boolean);
  const recovery = sheet.resources.find(r => r.id === "arcane-recovery");
  if (!known.length && !sheet.casting.length) return <div className="empty">Нет доступных заклинаний.</div>;
  return <section className={styles.magic}>
    <div className={styles.caption}>
      <h2 className="game-heading">{mixedPrep ? "Заклинания" : wizard ? "Книга заклинаний" : prep.limit ? "Подготовка заклинаний" : "Известные заклинания"}</h2>
      {!!prep.limit && !mixedPrep && <span className={styles.total}><Balance left={prep.count} max={prep.limit} /></span>}
    </div>
    {!!prep.limit && <div className={styles.line}><small>Подготовлено без заговоров</small>
      {!fighting && <Button variant="ghost" onClick={() => setRest("long")}><SystemSymbol id="system:moon" size={16}/> Подготовка</Button>}</div>}
    {(!prep.limit || mixedPrep) && casters.map(k => {
      const status = spellSelectionStatus(c, k);
      const secrets = k.classId === "bard" ? bardSecrets(c,sheet) : undefined;
      return <div className={styles.line} key={k.classId}><b>{k.className}</b>
        {!!status.cantrips.limit && <span>Заговоры <Balance left={status.cantrips.count} max={status.cantrips.limit ?? undefined} /></span>}
        {status.prepared && <span>Подготовлено <Balance left={status.prepared.count} max={status.prepared.limit ?? undefined} /></span>}
        {status.known && <span>Известно <Balance left={status.known.count + (secrets?.known ?? 0)} max={status.known.limit + (secrets?.places ?? 0)} /></span>}
        {!!secrets?.bonus && <span>+ {secrets.bonus} {secrets.bonus === 1 ? "дополнительная тайна" : "дополнительные тайны"}</span>}</div>;
    })}
    <SpellSets c={c} sheet={sheet} />
    <SpellBook c={c} sheet={sheet} onRead={read} />
    <div className={styles.caption}><h2 className="game-heading">{hasSlots ? "Ячейки" : "Показатели"}</h2>
      <MagicStats c={c} sheet={sheet} /></div>
    <SlotBank c={c} sheet={sheet} />
    {hasSlots && !fighting && <div className="game-group"><MechanicRow kind="resource" art={recovery ? "resource:arcane-recovery" : sheet.pact ? "resource:pact-magic" : "resource:spell-slot"}
      title={recovery ? "Короткий отдых и восстановление" : "Короткий отдых"} size={32}
      detail={recovery && recovery.used >= recovery.max ? no.longRest : undefined} onTap={() => setRest("short")} /></div>}
    {concentration && <div className="game-group"><MechanicRow kind="effect" placement="status" art={"spell:" + concentration.id} title={"Концентрация: " + concentration.name}
      onTap={() => read({ id: concentration.id, slot: c.concentrationSlot })}
      control={<IconButton variant="ghost" aria-label="Прервать концентрацию" onClick={() => endHold(c, concentration.id, "Завершено · " + concentration.name)}><SystemSymbol id="system:x" size={18}/></IconButton>} /></div>}
    {casters.map(k => <Button key={k.classId} variant="secondary" onClick={() => setBrowse(k)}>
      <SystemSymbol id="system:plus" size={17}/> Добавить заклинания{casters.length > 1 && " · " + k.className}</Button>)}
    {info && <SpellRead {...info} c={c} onClose={() => read(undefined)} />}
    {browse && <SpellBrowser c={c} caster={browse} onClose={() => setBrowse(undefined)} />}
    <RestDialog c={c} sheet={sheet} kind={rest} prepare={rest === "long"} onClose={() => setRest(null)} />
  </section>;
}

export function SpellBrowser({ caster, c, onClose, onEdit, before, onDone }: {
  caster: SpellcastingInfo; c: Character; onClose: () => void; before?: Character;
  onDone?: () => void; onEdit?: (mutate: (draft: Character) => void) => void;
}) {
  const catalog = catalogFor(c);
  const update = useStore((s) => s.update);
  const [q, setQ] = useState("");
  const [lvl, setLvl] = useState<number | "all">("all");
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const classId = caster.classId;
  const previewSheet = useMemo(() => derive(c), [c]);
  const access = subclassSpellAccess(c, classId);
  const granted = classGrantedSpellIds(c, classId);
  const status = spellSelectionStatus(c, caster, before);
  const mine = new Map(c.spells.filter((s) => s.classId === classId).map((s) => [s.id, s]));
  const selected = (s: Spell) => access.always.has(s.id) || granted.has(s.id) || Boolean(mine.get(s.id) && (s.level === 0 || !preparesFromList(classId) || mine.get(s.id)?.prepared));
  const oldMine = before?.spells.filter(s => s.classId === classId) ?? [];
  const prior = new Set(oldMine.map(s => s.id));
  const [replacement, replace] = useState<{ from: string; to?: string } | undefined>(() => {
    // Replacing in place preserves the pair on returning from the level summary.
    const old = status.known && oldMine.find(s => catalog.spells[s.id]?.level && !mine.has(s.id));
    if (!old) return;
    const newMine = [...mine.keys()].filter(id => catalog.spells[id]?.level);
    const i = oldMine.filter(s => catalog.spells[s.id]?.level).indexOf(old);
    const to = newMine[i];
    return { from: old.id, to: to && !prior.has(to) ? to : newMine.find(id => !prior.has(id)) };
  });
  const hideCantrips = before && oldMine.filter(s => catalog.spells[s.id]?.level === 0 && !access.always.has(s.id)).length >= status.cantrips.limit && !canReplaceCantrip(c, classId);
  const bookStart = oldMine.filter(s => catalog.spells[s.id]?.level).length;
  const oldBook = !!before && classId === "wizard" && !!bookStart;
  const normalized = (s: string) => s.trim().toLowerCase().replaceAll("ё", "е");
  const query = normalized(q);
  const list = catalog.spellList
    .filter(s => !(oldBook && prior.has(s.id) && s.level) && !(hideCantrips && !s.level))
    .filter((s) => selectableSpell(s, c, caster) || mine.has(s.id) || granted.has(s.id))
    .filter((s) => lvl === "all" || s.level === lvl)
    .filter(s => !query || (" " + normalized(s.name) + " " + normalized(s.en || "")).includes(" " + query))
    .filter((s) => filter === "all" || filter === "selected" && selected(s) || filter === "healing" && Boolean(s.heal) || filter === "damage" && Boolean(s.dmg?.length) || filter === "ritual" && s.ritual || filter === "concentration" && s.conc)
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, "ru"));
  const edit = onEdit ?? ((mutate: (x: Character) => void) => update(c.id, mutate));
  const divine = classId === "sorcerer" && divineLevel(c) > 0;
  const bonus = divine && catalog.spellList.filter(s => divineSpell(c, s))
    .sort((a, b) => Number(!!affinities[b.id]) - Number(!!affinities[a.id]) || a.level - b.level || a.name.localeCompare(b.name, "ru"));
  const toggle = (s: Spell, prepare = false) => {
    if (before && status.known && s.level && !prepare && !access.always.has(s.id) && !granted.has(s.id)) {
      if (prior.has(s.id) && mine.has(s.id)) {
        if (replacement?.to) { setMessage("За уровень доступна одна замена."); return; }
        replace({ from: s.id }); setOpenId(null); setMessage(""); setQ(""); return;
      }
      if (replacement && !replacement.to && !mine.has(s.id)) {
        const removed = { ...c, spells: c.spells.filter(t => t.classId !== classId || t.id !== replacement.from) };
        const blocked = spellSelectionBlocked(removed, caster, s, before);
        if (blocked) { setMessage(blocked); return; }
        edit(x => { x.spells = x.spells.map(a => a.classId === classId && a.id === replacement.from ? { ...a, id: s.id, prepared: true } : a); });
        replace({ ...replacement, to: s.id }); setOpenId(null); setMessage(""); return;
      }
      if (s.id === replacement?.to) { cancelReplacement(); setOpenId(null); return; }
    }
    const reason = spellSelectionBlocked(c, caster, s, before, prepare);
    if (reason) { setMessage(reason); return; }
    setMessage("");
    setOpenId(null);
    edit((x) => {
      if (spellSelectionBlocked(x, caster, s, before, prepare)) return;
      const i = x.spells.findIndex((y) => y.id === s.id && y.classId === classId);
      if (prepare && i >= 0) x.spells[i].prepared = !x.spells[i].prepared;
      else if (i >= 0 && preparesFromList(classId) && s.level > 0) x.spells[i].prepared = !x.spells[i].prepared;
      else if (i >= 0) x.spells.splice(i, 1);
      else x.spells.push({ id: s.id, classId, prepared: s.level === 0 || classId !== "wizard" });
    });
  };
  function cancelReplacement() {
    if (replacement?.to) edit(x => {
      const previous = oldMine.find(s => s.id === replacement.from);
      if (previous) x.spells = x.spells.map(s => s.classId === classId && s.id === replacement.to ? { ...previous } : s);
    });
    replace(undefined); setMessage("");
  }
  const levels = Array.from({ length: caster.maxLevel + 1 }, (_, n) => n)
    .filter(n => n > 0 || caster.cantrips > 0 && !hideCantrips);
  const open = openId && catalog.spells[openId];
  const asEntry = (s: Spell): ListedSpell => ({ spell: s, classId, prepared: !!mine.get(s.id)?.prepared, always: access.always.has(s.id) || granted.has(s.id) });
  const show = (s: Spell, help = false) => { setMessage(""); setReading(help); setOpenId(s.id); };
  const counter = (name: string, v: { count: number; limit: number | null } | null) => v && <span>{name} <Balance left={v.count} max={v.limit ?? undefined} /></span>;
  const independent = c.created && !before && !onEdit;
  const skipPrep = independent && preparesFromList(classId);
  const locked = (s: Spell) => !!(skipPrep && s.level || independent && selected(s));
  const reason = (s: Spell) => locked(s) ? "Измените выбор на отдыхе или при повышении уровня." :
    replacement && !replacement.to && !selected(s) && s.level ? null : spellSelectionBlocked(c, caster, s, before);
  const picking = (s: Spell) => {
    if (locked(s)) { setMessage(reason(s) ?? ""); return; }
    toggle(s);
  };
  const detail = open && asEntry(open);
  // The counters say what is still to be taken. Everything else that holds the button has to be said beside it.
  const wanting = [status.cantrips, status.known, status.book].some(v => v?.limit != null && v.count < v.limit);
  const held = message || (onDone && !wanting && status.issues.join(" "));
  return <MechanicCard kind="spell" mode="choose" open onClose={onClose} title={"Заклинания · " + caster.className} className={styles.browser}
    subtitle={before && [c.name, caster.className + " " + (before.classes.find(k => k.classId === classId)?.level ?? 0) + "\u00a0→\u00a0" + c.classes.find(k => k.classId === classId)?.level].filter(Boolean).join(" · ")}
    footer={<div className={styles.footer}>{held && <SystemMessage role="alert" className={styles.reason}>{held}</SystemMessage>}
      {onDone ? <div className={styles.line}><Button onClick={onClose}>Назад</Button>
        <Button variant="primary" disabled={!status.ready || !!replacement && !replacement.to} onClick={onDone}>К итогам</Button></div>
        : <Button variant="secondary" onClick={onClose}>Готово</Button>}</div>}>
    <SystemMessage liveOnly className={styles.counters} aria-live="polite">
      {oldBook && status.book?.limit != null && <b>Выбрано {status.book.count - bookStart} из {status.book.limit - bookStart}</b>}
      {caster.cantrips > 0 && counter("Заговоры", status.cantrips)}
      {counter("Известно", status.known)}{counter("Подготовлено", status.prepared)}{counter("В книге", status.book)}
    </SystemMessage>
    {replacement && <div className={styles.line}><b>{catalog.spells[replacement.from].name} → {replacement.to ? catalog.spells[replacement.to].name : "Выберите замену"}</b>
      <Button onClick={cancelReplacement}>Отменить замену</Button></div>}
    <p className={styles.condition}>{[preparesFromList(classId) ? "Подготовка меняется на долгом отдыхе" :
      classId === "wizard" ? "Новые попадут в книгу, подготовка на долгом отдыхе" :
      before && status.known ? "Можно заменить одно известное" : "Всегда готовы",
      divine && "Заклинания жреца от Харизмы",
    ].filter(Boolean).join(" · ")}</p>
    {before && classId === "sorcerer" && <OriginSpellExchange c={c} before={before} edit={edit} />}
    {bonus && <label className={styles.extra}>Божественная магия · сверх лимита
          <SelectField aria-label="Божественная магия" value={c.choices[divineMagic]?.[0] ?? ""}
            onChange={event => {
              const id = event.target.value;
              edit(x => { x.choices[divineMagic] = id ? [id] : []; });
              setMessage("");
            }}>
            <option value="">Выберите заклинание жреца</option>
            {bonus.map(s => <option key={s.id} value={s.id} disabled={mine.has(s.id)}>
              {affinities[s.id] ?? s.level + " ур."} · {s.name}{mine.has(s.id) && " (уже известно)"}
            </option>)}
          </SelectField>
        </label>}

    <SearchField className={styles.search} aria-label="Поиск заклинаний" placeholder="По-русски или по-английски" value={q} onValueChange={setQ} />
    <div className={styles.filters}>
      <Button pressed={lvl === "all"} onClick={() => setLvl("all")}>Все</Button>
      {levels.map(n => <Button key={n} pressed={lvl === n} onClick={() => setLvl(n)}>{n ? numeral(n) : "Заговоры"}</Button>)}
      <SelectField aria-label="Фильтр заклинаний" value={filter} onValueChange={setFilter}>
        <option value="all">Весь список</option><option value="selected">Выбранные</option><option value="healing">Лечение</option>
        <option value="damage">Урон</option><option value="ritual">Ритуалы</option><option value="concentration">Концентрация</option>
      </SelectField>
    </div>
    {!list.length && <Button onClick={() => { setLvl("all"); setQ(""); setFilter("all"); }}>Ничего не найдено · Сбросить фильтры</Button>}
    {levels.map(n => {
      const group = list.filter(s => s.level === n);
      if (!group.length) return null;
      return <section key={n}>
        <h3>{levelLabel(n)}</h3>
        <div className="game-group">{group.map(s => {
          const checked = selected(s);
          const grantedNow = access.always.has(s.id) || granted.has(s.id);
          const blocked = reason(s);
          return <SpellRow c={c} sheet={previewSheet} key={s.id} l={asEntry(s)} onTap={() => show(s)} onInfo={() => show(s, true)}
            status={access.expanded.has(s.id) ? "Расширенный список · занимает место известного" :
              grantedNow ? "Всегда · " + (access.name ?? "умение") : undefined}
            price={grantedNow ? "Всегда" : null} control={grantedNow ? undefined :
              <RowChoice mode="choose" title={s.name} selected={checked} onTap={()=>picking(s)} reason={blocked}/>} />;
        })}</div>
      </section>;
    })}
    {open && detail && <SpellCard c={c} sheet={previewSheet} l={detail} mode="read" onClose={() => { setOpenId(null); setMessage(""); }}
      footer={reading ? undefined : <>
        {(reason(open) || message) && <SystemMessage as="p" role="status" className={styles.reason}>{message || reason(open)}</SystemMessage>}
        <ApplyButton disabled={!!reason(open)} onClick={() => picking(open)}>
          {selected(open) ? before && status.known && prior.has(open.id) ? "Заменить" : "Убрать" :
            replacement && !replacement.to ? catalog.spells[replacement.from].name + " → " + open.name :
            classId === "wizard" && open.level ? "Добавить в книгу" : "Выбрать"}</ApplyButton>
        {!independent && !before && classId === "wizard" && !!open.level && mine.has(open.id) &&
          <ApplyButton intent="secondary" onClick={() => toggle(open, true)}>{mine.get(open.id)?.prepared ? "Снять с подготовки" : "Подготовить из книги"}</ApplyButton>}
      </>} />}
  </MechanicCard>;
}
