import { useMemo, useState } from "react";
import { IconChevronRight, IconSearch } from "@tabler/icons-react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { spellCastingBlocked, spellSlotSources } from "../../rules/spellcasting";
import { listedSpells, spellListKey, type ListedSpell } from "../../rules/listedSpells";
import { spellEconomy, ECONOMY_RU } from "../../rules/acts";
import { EcoBadge } from "../Acts";
import { SlotBalances } from "./CombatLayout";
import { SpellCard } from "./MagicTab";

type Hero = { c: Character; sheet: Sheet };

// Keep the book, pact and limited-use versions of a spell separate.
// The actual source remains selectable in the sheet's normal spell card.
export function spellOffer(c: Character, sheet: Sheet, access: ListedSpell) {
  const { spell, classId, resourceId } = access;
  const { economy } = spellEconomy(spell.cast);
  const power = resourceId && sheet.resources.find(x => x.id === resourceId);
  const sources = resourceId ? [] : spellSlotSources(spell, c, sheet, classId);
  const source = sources.find(s => s.left > 0);
  const price = resourceId ? power && power.unlimited ? "без ячейки" : `особое · ${power ? Math.max(0, power.max - power.used) : 0} ост.`
    : !spell.level ? "заговор" : source?.kind === "mastery" ? "мастерство"
    : source?.kind === "signature" ? "фирменное"
    : (source?.kind === "pact" ? "договор " : "ячейка ") + (source?.level ?? spell.level) + " ур.";
  const reason = spellCastingBlocked(c, sheet, access) ??
    (economy === "passive" ? "Долгое наложение доступно вне боя."
      : resourceId ? (!power || (!power.unlimited && power.max <= power.used) ? "Использования закончились до отдыха." : null)
      : spell.level && !source ? "Нет подходящей ячейки." : null);
  return { access, economy, price, reason };
}

type Offer = ReturnType<typeof spellOffer>;

function Choice({ offer, sheet, open }: { offer: Offer; sheet: Sheet; open: () => void }) {
  const { access, economy, price, reason } = offer;
  const { spell, classId } = access;
  const source = sheet.casting.find(s => s.classId === classId)?.className ?? access.note ?? "Особое умение";
  return <button type="button" data-spell={spell.id} className="battle-spell" onClick={open}
    data-available={!reason} aria-haspopup="dialog">
    <EcoBadge economy={economy} small />
    <span>
      <strong>{spell.name}</strong>
      <span className="spell-price">{economy === "bonus" ? "Бонусное действие" : ECONOMY_RU[economy]} · {price}</span>
      <small>{source} · {spell.range}{spell.aoe && " · " + spell.aoe.name + " " + spell.aoe.size + " фт"}{spell.conc && " · концентрация"}</small>
      {reason && <span className="act-why">{reason}</span>}
    </span>
    <IconChevronRight size={18} aria-hidden />
  </button>;
}

export function BattleSpells({ c, sheet }: Hero) {
  const [spell, open] = useState<ListedSpell | null>(null);
  const [query, search] = useState("");
  const [level, filterLevel] = useState("");
  const [filter, change] = useState("");
  const index = useMemo(() => listedSpells(c, sheet)
    .filter(l => l.prepared || l.always || l.spell.level === 0)
    .map(l => spellOffer(c, sheet, l))
    .sort((a, b) => a.access.spell.level - b.access.spell.level || a.access.spell.name.localeCompare(b.access.spell.name, "ru")), [c, sheet]);
  const many = index.length > 5;
  const levels = [...new Set(index.map(o => o.access.spell.level))];
  const normalize = (s: string) => s.trim().toLowerCase().replaceAll("ё", "е");
  const visible = index.filter(o => (!many || (!level || o.access.spell.level === Number(level)) &&
    (!filter || (filter === "ready" ? !o.reason : o.economy === filter)) &&
    normalize(o.access.spell.name).includes(normalize(query))));
  return <>
    <div className="spell-filters">
      <div className="combat-slots"><SlotBalances c={c} sheet={sheet} /></div>
      {many && <>
        <label><IconSearch size={18} aria-hidden />
          <input type="search" aria-label="Поиск заклинания" placeholder="Название заклинания" value={query}
            onChange={e => search(e.currentTarget.value)} />
        </label>
        <select aria-label="Доступность и действие" value={filter} onChange={e => change(e.currentTarget.value)}>
          <option value="">Все действия</option>
          <option value="ready">Доступные</option>
          <option value="action">Действие</option>
          <option value="bonus">Бонусное</option>
          <option value="reaction">Реакция</option>
        </select>
        <select aria-label="Уровень заклинания" value={level} onChange={e => filterLevel(e.currentTarget.value)}>
          <option value="">Все уровни</option>
          {levels.map(l => <option key={l} value={l}>{l ? l + " уровень" : "Заговоры"}</option>)}
        </select>
      </>}
    </div>
    {!index.length ? <p>Нет подготовленных заклинаний и заговоров.</p>
      : !visible.length ? <button onClick={() => { search(""); filterLevel(""); change(""); }}>Ничего не найдено · Сбросить фильтры</button>
      : visible.map(offer => <Choice key={spellListKey(offer.access)} sheet={sheet} offer={offer} open={() => open(offer.access)} />)}
    {spell && <SpellCard key={spellListKey(spell)} l={spell} c={c} sheet={sheet} onClose={() => open(null)} />}
  </>;
}
