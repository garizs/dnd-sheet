import { useMemo, useState } from "react";
import type { Character } from "../../rules/character";
import { derive, type Sheet, type SpellcastingInfo } from "../../rules/derive";
import { abilityShort } from "../../rules/derive";
import type { Spell } from "../../rules/types";
import { catalog, damageTypeById, schoolById } from "../../data/catalog";
import { average, formatDice, formatMod, hitChance } from "../../rules/dice";
import { computeSpell, effectTotal, type SpellEffect } from "../../rules/spellcalc";
import { useStore } from "../../state/store";
import { Hint, Sheet as Modal, RulesText, plural, srcLabel, useExplain, UntranslatedBadge } from "../common";
import { rollCheck, rollDamage } from "../roll";
import { bookLabel } from "./FeaturesTab";
import { DamageType } from "../DamageType";
import { canReplaceCantrip, classGrantedSpellIds, preparesFromList, selectableSpell, spellSelectionBlocked, spellSelectionStatus, subclassSpellAccess } from "../../rules/spellselection";
import styles from "./MagicTab.module.css";
import { subclassSpells, wizardSpellFeature } from "../../rules/featureOptions";
import { canRitualCast, castSpell, spellCastingBlocked, spellSlotSources, type SpellAccess } from "../../rules/spellcasting";
import { undoChanges } from "../../rules/undo";

const LEVEL_NAME = (l: number) => (l === 0 ? "Заговоры" : `${l} уровень`);
const COUNT_FORMS: Record<string, [string, string, string]> = { луч: ["луч", "луча", "лучей"], снаряд: ["снаряд", "снаряда", "снарядов"] };

export interface ListedSpell extends SpellAccess {
  spell: Spell;
  classId: string;
  prepared: boolean;
  always: boolean;
  /** the class prepares spells (cleric, druid, paladin, wizard, artificer); known casters don't */
  prepares?: boolean;
  note?: string;
  fixedSlot?: number;
  resourceId?: string;
}

export const spellListKey = (l: ListedSpell) => `${l.classId}:${l.spell.id}:${l.resourceId ?? ""}`;

/** Every spell the character can cast now: subclass always-prepared, known/prepared, racial and feat spells */
export function listedSpells(c: Character, sheet: Sheet): ListedSpell[] {
    const out: ListedSpell[] = [];
    const seen = new Set<string>();
    // always-prepared subclass spells (domain / circle spells)
    for (const e of c.classes) {
      const sub = e.subclassId ? catalog.subclasses[e.subclassId] : null;
      if (sub?.spellMode === "expanded") continue; // patron lists only widen the class list
      for (const s of subclassSpells(c, e)) {
        const sp = catalog.spells[s.spell];
        const key = `${e.classId}:${sp?.id}`;
        if (sp && e.level >= s.level && !seen.has(key)) {
          seen.add(key);
          out.push({ spell: sp, classId: e.classId, prepared: true, always: true, note: `${sub!.name}: всегда подготовлено` });
        }
      }
    }
    for (const k of c.spells) {
      if (classGrantedSpellIds(c, k.classId).has(k.id)) continue;
      const sp = catalog.spells[k.id];
      const key = `${k.classId}:${sp?.id}`;
      const caster = sheet.casting.find((x) => x.classId === k.classId);
      if (!sp || !caster || sp.level > caster.maxLevel || seen.has(key)) continue;
      seen.add(key);
      // bards, sorcerers, warlocks, rangers know their spells: nothing to prepare, always ready
      const prepares = Boolean(caster.prepared);
      const feature = k.classId === "wizard" && wizardSpellFeature(c, sp);
      const always = Boolean(k.always) || feature === "signature";
      const note = feature === "mastery" ? "Мастерство заклинателя · без ячейки при подготовке" :
        feature === "signature" ? "Фирменное · всегда подготовлено, раз без ячейки до отдыха" : undefined;
      out.push({ spell: sp, classId: k.classId, prepared: k.prepared || always || !prepares, always, prepares, note });
    }
    for (const r of sheet.racialSpells) {
      const sp = catalog.spells[r.spellId];
      const classId = r.classId ?? "race";
      const key = `${classId}:${sp?.id}:${r.resourceId ?? ""}`;
      if (!sp || seen.has(key)) continue;
      seen.add(key);
      const owner = sheet.owners.find((o) => `owner:${o.id}` === classId);
      const ritualOnly = r.ritualOnly || owner?.effects.some((e) => e.k === "spells" && e.uses === "ritual" && e.spells.some((s) => s.spell === sp.id));
      out.push({ spell: sp, classId, prepared: true, always: true, note: r.note, fixedSlot: r.fixedSlot, resourceId: r.resourceId, ritualOnly });
    }
    return out.sort((a, b) => a.spell.level - b.spell.level || a.spell.name.localeCompare(b.spell.name, "ru"));
}

export function MagicTab({ c, sheet }: { c: Character; sheet: Sheet }) {
  const update = useStore((s) => s.update);
  const upd = (f: (x: Character) => void) => update(c.id, f);
  const { setExplain, node } = useExplain();
  const [open, setOpen] = useState<ListedSpell | null>(null);
  const [browse, setBrowse] = useState<SpellcastingInfo | null>(null);

  const isGranted = (id: string) => id === "race" || id.startsWith("owner:");
  const classCasters = sheet.casting.filter((k) => !isGranted(k.classId));
  const listed = useMemo(() => listedSpells(c, sheet), [c, sheet]);

  if (!sheet.casting.length) {
    return (
      <div className="empty">
        <h2 style={{ marginBottom: 6 }}>Нет заклинаний</h2>
        Ваш класс пока не накладывает заклинания. У паладина и следопыта они появляются со 2 уровня.
      </div>
    );
  }

  const byLevel = new Map<number, ListedSpell[]>();
  for (const l of listed) byLevel.set(l.spell.level, [...(byLevel.get(l.spell.level) ?? []), l]);

  return (
    <>
      <Hint id="magic">Нажмите на заклинание: урон, лечение, Сл и атака уже посчитаны от ваших характеристик. Выберите ячейку, и числа пересчитаются.</Hint>

      {sheet.casting.map((k) => {
        // a race/feat caster with nothing granted yet (high-elf cantrip not picked) is just noise
        if (isGranted(k.classId) && !listed.some((l) => l.classId === k.classId)) return null;
        const mine = listed.filter((l) => l.classId === k.classId && !l.always);
        const cantrips = mine.filter((l) => l.spell.level === 0).length;
        const leveled = mine.filter((l) => l.spell.level > 0);
        const prepared = leveled.filter((l) => l.prepared).length;
        return (
          <div className="card" key={k.classId}>
            <div className="head">
              <h2>{k.className}</h2>
              <span className="pill accent">{abilityShort(k.ability)}</span>
            </div>
            <div className="grid2">
              <div className="stat" onClick={() => setExplain({ title: "Сл спасброска от заклинаний", calc: k.dc })}>
                <div className="lb">Сл спасброска</div>
                <div className="vl">{k.dc.value}</div>
              </div>
              <div className="stat" onClick={() => rollCheck(`Атака заклинанием (${k.className})`, k.attack, { context: { character: c, sheet, kind: "attack", ability: k.ability } })} onContextMenu={(e) => { e.preventDefault(); setExplain({ title: "Бонус атаки заклинанием", calc: k.attack, signed: true }); }}>
                <div className="lb">Атака</div>
                <div className="vl">{formatMod(k.attack.value)}</div>
              </div>
            </div>
            {!isGranted(k.classId) && (
              <div className="row wrap" style={{ marginTop: 8, gap: 6 }}>
                {k.cantrips > 0 && <span className={`pill ${cantrips > k.cantrips ? "bad" : cantrips === k.cantrips ? "good" : ""}`}>Заговоры {cantrips}/{k.cantrips}</span>}
                {k.prepared && <span className={`pill ${prepared > k.prepared.value ? "bad" : prepared === k.prepared.value ? "good" : ""}`} onClick={() => setExplain({ title: "Сколько можно подготовить", calc: k.prepared! })}>Подготовлено {prepared}/{k.prepared.value}</span>}
                {k.known != null && <span className={`pill ${leveled.length > k.known ? "bad" : leveled.length === k.known ? "good" : ""}`}>Известно {leveled.length}/{k.known}</span>}
                {k.classId === "wizard" && <span className="pill">В книге заклинаний: {spellSelectionStatus(c, k).book?.count}</span>}
                <span className="grow" />
                <button className="small" onClick={() => setBrowse(k)}>+ Заклинания</button>
              </div>
            )}
            {isGranted(k.classId) && <div className="faint" style={{ marginTop: 6 }}>{k.classId === "race" ? "Расовая магия" : "Заклинания от умения, расы или черты"}</div>}
          </div>
        );
      })}

      {c.concentration && catalog.spells[c.concentration] && (
        <div className="info-box row">
          <span className="grow">Концентрация: <b>{catalog.spells[c.concentration].name}</b></span>
          <button className="small" onClick={() => upd((x) => (x.concentration = null))}>Прервать</button>
        </div>
      )}

      {(sheet.slots.some((n) => n > 0) || sheet.pact) && (
        <div className="card">
          <h2>Ячейки</h2>
          <div className="list">
            {sheet.slots.map((n, i) =>
              n > 0 ? (
                <div className="li" key={i}>
                  <span style={{ width: 70 }}>{i + 1} уровень</span>
                  <div className="slots grow">
                    {Array.from({ length: n }, (_, j) => (
                      <button
                        key={j}
                        className={`slot${j < (c.slotsUsed[i] ?? 0) ? " used" : ""}`}
                        aria-label={`Ячейка ${i + 1} уровня`}
                        onClick={() => upd((x) => (x.slotsUsed[i] = j < (x.slotsUsed[i] ?? 0) ? j : j + 1))}
                      />
                    ))}
                  </div>
                  <span className="faint">{n - (c.slotsUsed[i] ?? 0)}/{n}</span>
                </div>
              ) : null,
            )}
            {sheet.pact && (
              <div className="li">
                <span style={{ width: 70 }}>Договор</span>
                <div className="slots grow">
                  {Array.from({ length: sheet.pact.count }, (_, j) => (
                    <button key={j} className={`slot${j < c.pactUsed ? " used" : ""}`} onClick={() => upd((x) => (x.pactUsed = j < x.pactUsed ? j : j + 1))} />
                  ))}
                </div>
                <span className="faint">{sheet.pact.level} ур. · короткий отдых</span>
              </div>
            )}
          </div>
          <div className="faint" style={{ marginTop: 4 }}>Нажмите на ячейку, чтобы отметить её потраченной. Продолжительный отдых возвращает все.</div>
        </div>
      )}

      {listed.length === 0 && <div className="empty">Добавьте заклинания кнопкой «+ Заклинания».</div>}
      {[...byLevel.entries()].map(([lv, items]) => (
        <div className="card" key={lv}>
          <h2>{LEVEL_NAME(lv)}</h2>
          <div className="list">
            {items.map((l) => {
              const r = computeSpell(l.spell, c, sheet, { classId: l.classId, slot: l.fixedSlot });
              const main = r.effects[0];
              return (
                <div className="li tap" key={spellListKey(l)} onClick={() => setOpen(l)}>
                  {l.spell.level > 0 && !l.always && l.prepares && (
                    <input
                      type="checkbox"
                      title="Подготовлено"
                      checked={l.prepared}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => upd((x) => { const caster = sheet.casting.find((y) => y.classId === l.classId); const reason = caster ? spellSelectionBlocked(x, caster, l.spell, undefined, true) : null; if (reason) { useStore.getState().notify({ text: reason }); return; } const s = x.spells.find((y) => y.id === l.spell.id && y.classId === l.classId); if (s) s.prepared = e.target.checked; })}
                    />
                  )}
                  <span className="grow">
                    <b style={{ opacity: l.prepared || l.spell.level === 0 ? 1 : 0.55 }}>{l.spell.name}</b>{" "}
                    {l.spell.conc && (c.concentration === l.spell.id ? <span className="pill accent">концентрация</span> : <span className="pill" title="Концентрация">К</span>)}{" "}
                    {l.spell.ritual && <span className="pill" title="Ритуал">Р</span>}
                    <div className="faint">
                      {sheet.casting.find((k) => k.classId === l.classId)?.className ?? l.classId} · {l.spell.cast} · {l.spell.range}
                      {r.save && ` · спас ${abilityShort(r.save.ability)} Сл ${r.save.dc.value}`}
                      {r.attack && ` · атака ${formatMod(r.attack.value)}`}
                      {l.note && ` · ${l.note}`}
                    </div>
                  </span>
                  {main && <span className="val" style={{ fontSize: 13 }}>{effectShort(main)}</span>}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {open && <SpellCard key={spellListKey(open)} l={listed.find((l) => spellListKey(l) === spellListKey(open)) ?? open} c={c} sheet={sheet} onClose={() => setOpen(null)} />}
      {browse && <SpellBrowser caster={browse} c={c} onClose={() => setBrowse(null)} />}
      {classCasters.length === 0 && null}
      {node}
    </>
  );
}

function effectShort(e: SpellEffect) {
  const one = formatDice(e.expr);
  return e.count > 1 ? `${e.count}×${one}` : one;
}

const KIND_RU: Record<string, string> = {
  damage: "Урон", heal: "Лечение", temp: "Временные хиты", hpmax: "Максимум хитов", pool: "Хиты существ", rider: "Доп. урон",
};

export function SpellCard({ l, c, sheet, onClose }: { l: ListedSpell; c: Character; sheet: Sheet; onClose: () => void }) {
  const update = useStore((s) => s.update);
  const [sourceId, setSourceId] = useState<string | undefined>();
  const [targetAc, setTargetAc] = useState("");
  const sp = l.spell;
  const sources = spellSlotSources(sp, c, sheet, l.classId);
  const source = sources.find((s) => s.id === sourceId) ?? sources.find((s) => s.left > 0) ?? sources[0];
  const r = computeSpell(sp, c, sheet, { classId: l.classId, slot: l.fixedSlot ?? source?.level });
  // racial / feat spells "once per long rest" are tracked as a resource
  const res = l.resourceId ? sheet.resources.find((x) => x.id === l.resourceId) : undefined;
  const resLeft = res ? (res.unlimited ? Infinity : res.max - res.used) : Infinity;
  const blocked = spellCastingBlocked(c, sheet, l);
  const hasResource = l.resourceId ? resLeft > 0 : sp.level === 0 || Boolean(source && source.left > 0);
  const canCast = hasResource && !blocked;
  const ritualAvailable = canRitualCast(l);
  const ritualBlocked = spellCastingBlocked(c, sheet, l, true);
  const ac = Number(targetAc) || 0;
  // Eldritch Blast, Scorching Ray: every beam / ray is its own attack roll, a crit doubles only that beam
  const beams = r.attack && r.effects[0]?.kind === "damage" && r.effects[0].count > 1 ? r.effects[0].count : 1;

  const cast = (ritual = false) => {
    let reason: string | null = null;
    let before: Character | undefined;
    let after: Character | undefined;
    update(c.id, (x) => {
      before = structuredClone(x);
      const live = listedSpells(x, sheet).find((s) => spellListKey(s) === spellListKey(l));
      reason = live ? castSpell(x, sheet, live, source?.id, ritual) : "Этот источник заклинания больше недоступен.";
      after = structuredClone(x);
    });
    if (reason) useStore.getState().notify({ text: `${sp.name}: ${reason}` });
    else {
      useStore.getState().notify({ text: `${sp.name}${ritual ? ": ритуал завершён" : ": наложено"}`, action: { label: "Отменить", run: () => update(c.id, (x) => { if (before && after) undoChanges(x, before, after); }) } });
      onClose();
    }
  };

  const rollEffect = (e: SpellEffect, crit = false, oneBeam = false) => {
    const total = oneBeam ? e.expr : effectTotal(e);
    rollDamage(`${KIND_RU[e.kind]}: ${sp.name}${oneBeam ? " (один луч)" : ""}${e.type ? ` (${damageTypeById[e.type]?.name ?? ""})` : ""}`, total, {
      crit,
      damageType: e.type ?? undefined,
      note: [
        oneBeam ? `${formatDice(e.expr)}; атака и урон — отдельно для каждого из ${e.count}` : e.count > 1 ? `${e.count} × (${formatDice(e.expr)})` : formatDice(e.expr),
        e.note,
      ].filter(Boolean).join(" · "),
    });
  };

  return (
    <Modal open onClose={onClose} title={<>{sp.name} <UntranslatedBadge tr={sp.tr} /></>}>
      <div className="faint" style={{ marginBottom: 8 }}>
        {sp.level === 0 ? "Заговор" : `${sp.level} уровень`}, {schoolById[sp.school]?.name?.toLowerCase()}
        {sp.ritual && " (ритуал)"} · {sp.cast} · {sp.range} · {sp.comp.join(", ")}
        {sp.mat ? ` (${sp.mat})` : ""} · {sp.conc ? `Концентрация, ${sp.dur}` : sp.dur}
        {sp.aoe && ` · ${sp.aoe.name} ${sp.aoe.size} фт`}
      </div>

      <div className="faint" style={{ marginBottom: 10 }}>Источник: {sheet.casting.find((k) => k.classId === l.classId)?.className ?? l.classId}{l.note ? ` · ${l.note}` : ""}</div>
      {sp.level > 0 && !l.resourceId && !l.ritualOnly && sources.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <div className="faint" style={{ marginBottom: 6 }}>Источник заклинания</div>
          {sources.map((s) => (
            <label key={s.id} className="row" style={{ minHeight: 44, gap: 8, padding: "6px 4px" }}>
              <input type="radio" name={`slot-${spellListKey(l)}`} checked={s.id === source?.id} onChange={() => setSourceId(s.id)} />
              <span className="grow">{{ pact: "Договор", spellcasting: "Обычная", mastery: "Мастерство", signature: "Фирменное" }[s.kind]} · {s.level} уровень</span>
              <span className={`pill${s.left ? "" : " bad"}`}>{s.kind === "mastery" ? "Без ячейки" : `Осталось ${s.left}`}</span>
            </label>
          ))}
        </div>
      )}

      <div className="grid2" style={{ marginBottom: 10 }}>
        {r.save && (
          <div className="stat">
            <div className="lb">Спасбросок {abilityShort(r.save.ability)}</div>
            <div className="vl">Сл {r.save.dc.value}</div>
            <div className="sub">{r.save.success === "half" ? "успех — половина" : r.save.success === "none" ? "успех — без эффекта" : "см. описание"}</div>
          </div>
        )}
        {r.attack && (
          <div className="stat" onClick={() => rollCheck(`Атака: ${sp.name}${beams > 1 ? " (один луч)" : ""}`, r.attack!, { context: { character: c, sheet, kind: "attack", ability: r.ability ?? undefined }, onHit: r.effects[0] ? { label: "Урон", run: (crit) => rollEffect(r.effects[0], crit, beams > 1) } : undefined })}>
            <div className="lb">Атака заклинанием</div>
            <div className="vl">{formatMod(r.attack.value)}</div>
            <div className="sub">{beams > 1 ? `${beams} атаки — по одной на каждый луч` : "нажмите, чтобы бросить"}</div>
          </div>
        )}
        {r.effects.map((e, i) => (
          <div className="stat hl" key={i} onClick={() => rollEffect(e)}>
            <div className="lb">{KIND_RU[e.kind]} {e.type && <DamageType type={e.type} />}</div>
            <div className="vl">{e.count > 1 ? `${e.count} × ${formatDice(e.expr)}` : formatDice(e.expr)}</div>
            <div className="sub">
              {e.count > 1 && `${e.count} ${plural(e.count, COUNT_FORMS[e.countLabel ?? "луч"] ?? ["раз", "раза", "раз"])}, `}
              в среднем {fmt(average(effectTotal(e)))}
            </div>
          </div>
        ))}
      </div>

      {r.effects.length > 0 && (
        <div className="breakdown" style={{ marginBottom: 10 }}>
          {r.effects.map((e, i) => (
            <div className="ln" key={i}>
              <span>{KIND_RU[e.kind]}{e.note ? ` (${e.note})` : ""}</span>
              <b>{e.parts.join(" ")}</b>
            </div>
          ))}
          {r.cite && <div className="faint" style={{ marginTop: 4 }}>Правило по тексту SRD: «{r.cite}»</div>}
        </div>
      )}

      {r.attack && r.effects[0]?.kind === "damage" && (
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="faint">КД цели</span>
          <input inputMode="numeric" style={{ width: 70 }} value={targetAc} onChange={(e) => setTargetAc(e.target.value.replace(/\D/g, ""))} placeholder="15" />
          {ac > 0 && (
            <span className="faint">
              шанс попасть {Math.round(hitChance(r.attack.value, ac) * 100)}%, ожидаемый урон ≈ {fmt(hitChance(r.attack.value, ac) * average(effectTotal(r.effects[0])))}
            </span>
          )}
        </div>
      )}

      {r.notes.map((n, i) => (
        <div className="info-box" key={i} style={{ marginBottom: 6 }}>{n}</div>
      ))}

      {!l.ritualOnly && <button className="primary" style={{ width: "100%", minHeight: 44, marginBottom: 6 }} disabled={!canCast} onClick={() => cast()}>
        {l.resourceId ? "Наложить — особое использование" : sp.level === 0 ? "Наложить заговор" : source?.kind === "mastery" || source?.kind === "signature" ? `Наложить без ячейки · ${r.slot} ур.` : `Наложить · ${source?.kind === "pact" ? "договор" : "ячейка"} ${r.slot} ур.`}
        {sp.conc ? " · концентрация" : ""}
      </button>}
      {!l.ritualOnly && (blocked || !hasResource) && <div className="faint" role="status" style={{ marginBottom: 12 }}>{[blocked, !hasResource ? l.resourceId ? "Использования закончились до отдыха." : "Нет доступной ячейки выбранного источника." : null].filter(Boolean).join(" ")}</div>}
      {ritualAvailable && <>
        <button style={{ width: "100%", minHeight: 44, marginBottom: 6 }} disabled={Boolean(ritualBlocked)} onClick={() => cast(true)}>Завершить ритуал · без ячейки</button>
        <div className="faint" style={{ marginBottom: 12 }}>{ritualBlocked ?? `Ритуал: ${sp.cast} + 10 минут, на ${sp.level} уровне. Нажмите после полного времени накладывания; всё это время нужна концентрация.`}</div>
      </>}

      <RulesText paras={sp.desc} />
      {sp.higher && (
        <>
          <h4 style={{ margin: "8px 0 4px" }}>На больших уровнях</h4>
          <RulesText paras={sp.higher} />
        </>
      )}
      <div className="faint">
        Классы: {sp.classes.map((x) => catalog.classes[x]?.name).join(", ")}
        {srcLabel(sp.src) && ` · ${srcLabel(sp.src)}`}
        {` · ${sp.en}`}
      </div>
    </Modal>
  );
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** Read-only spell explanation: never rolls, spends a slot, changes concentration or edits a draft. */
export function SpellPreview({ c, spell: sp, caster, arcanum = false, ritualOnly = false }: { c: Character; spell: Spell; caster: SpellcastingInfo; arcanum?: boolean; ritualOnly?: boolean }) {
  const sheet = useMemo(() => derive(c), [c]);
  const [selectedSlot, setSlot] = useState<number>();
  const r = computeSpell(sp, c, sheet, { classId: caster.classId, slot: arcanum || ritualOnly ? sp.level : selectedSlot });
  const slot = r.slot;
  const ritual = !arcanum && sp.ritual && (ritualOnly || ["bard", "cleric", "druid", "wizard", "artificer"].includes(caster.classId) ||
    (caster.classId === "warlock" && sp.id === "find-familiar" && c.choices["pact-boon"]?.includes("pact-of-the-chain")));
  const components = sp.comp.map((v) => ({ V: "В — слова", S: "С — жесты", M: "М — материалы", В: "В — слова", С: "С — жесты", М: "М — материалы" })[v] ?? v);
  return <div className={styles.preview}>
    <dl className={styles.facts}>
      <div><dt>Накладывание</dt><dd>{sp.cast}</dd></div>
      <div><dt>Дистанция</dt><dd>{sp.range}{sp.aoe && ` · ${sp.aoe.name} ${sp.aoe.size} фт`}</dd></div>
      <div><dt>Длительность</dt><dd>{sp.conc && "Концентрация, "}{sp.dur}</dd></div>
      <div><dt>Расход</dt><dd>{ritualOnly ? "Только ритуал, без ячейки" : arcanum ? "Таинственный арканум · раз за продолжительный отдых, без ячейки" : sp.level === 0 ? "Без ячейки" : `Ячейка ${slot} уровня`}{sp.conc && " · концентрация"}</dd></div>
      <div><dt>Компоненты</dt><dd>{components.join(" · ")}{sp.mat && <><br />{sp.mat}</>}</dd></div>
    </dl>
    {sp.comp.some((x) => x === "M" || x === "М") && <p className="faint">Фокусировка или мешочек заменяет материалы без цены, которые не расходуются. Материалы с ценой и расходуемые компоненты нужны отдельно.</p>}
    {ritual && <p className="faint">Ритуал: +10 минут без ячейки, с концентрацией во время накладывания. {caster.classId === "wizard" ? "Достаточно записи в книге, подготовка не нужна." : caster.prepared ? "Заклинание должно быть подготовлено." : "Заклинание должно быть известно."}</p>}
    {!arcanum && !ritualOnly && r.slotOptions.length > 1 && <label className={styles.slot}>Посчитать на ячейке <select aria-label="Уровень ячейки для расчёта" value={slot} onChange={(e) => setSlot(Number(e.target.value))}>{r.slotOptions.map((lv) => <option key={lv} value={lv}>{lv} ур.</option>)}</select></label>}
    <div className={styles.effects}>
      {r.attack && <span>Атака {formatMod(r.attack.value)}</span>}
      {r.save && <span>Спасбросок {abilityShort(r.save.ability)} · Сл {r.save.dc.value}{r.save.success === "half" ? " · успех: половина" : r.save.success === "none" ? " · успех: без эффекта" : ""}</span>}
      {r.effects.map((e, i) => <span key={i}><b>{KIND_RU[e.kind]}: {effectShort(e)}</b> {e.type && <DamageType type={e.type} />} · в среднем {fmt(average(effectTotal(e)))}{e.note && ` · ${e.note}`}</span>)}
    </div>
    <RulesText paras={sp.desc} />
    {sp.higher && <><h4>На больших уровнях</h4><RulesText paras={sp.higher} /></>}
    {r.notes.map((n, i) => <p className="faint" key={i}>{n}</p>)}
    <p className="faint">{schoolById[sp.school]?.name} · {sp.en}{srcLabel(sp.src) && ` · ${srcLabel(sp.src)}`}</p>
  </div>;
}

export function SpellBrowser({ caster, c, onClose, onEdit, before }: {
  caster: SpellcastingInfo; c: Character; onClose: () => void; before?: Character;
  onEdit?: (mutate: (draft: Character) => void) => void;
}) {
  const update = useStore((s) => s.update);
  const [q, setQ] = useState("");
  const [lvl, setLvl] = useState<number | "all">("all");
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const classId = caster.classId;
  const previewSheet = useMemo(() => derive(c), [c]);
  const access = subclassSpellAccess(c, classId);
  const granted = classGrantedSpellIds(c, classId);
  const status = spellSelectionStatus(c, caster, before);
  const mine = new Map(c.spells.filter((s) => s.classId === classId).map((s) => [s.id, s]));
  const selected = (s: Spell) => access.always.has(s.id) || granted.has(s.id) || Boolean(mine.get(s.id) && (s.level === 0 || !preparesFromList(classId) || mine.get(s.id)?.prepared));
  const list = catalog.spellList
    .filter((s) => selectableSpell(s, c, caster) || mine.has(s.id) || granted.has(s.id))
    .filter((s) => lvl === "all" || s.level === lvl)
    .filter((s) => !q || `${s.name} ${s.en}`.toLowerCase().includes(q.trim().toLowerCase()))
    .filter((s) => filter === "all" || filter === "selected" && selected(s) || filter === "healing" && Boolean(s.heal) || filter === "damage" && Boolean(s.dmg?.length) || filter === "ritual" && s.ritual || filter === "concentration" && s.conc)
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, "ru"));
  const edit = onEdit ?? ((mutate: (x: Character) => void) => update(c.id, mutate));
  const toggle = (s: Spell, prepare = false) => {
    const reason = spellSelectionBlocked(c, caster, s, before, prepare);
    if (reason) { setMessage(reason); return; }
    setMessage("");
    edit((x) => {
      if (spellSelectionBlocked(x, caster, s, before, prepare)) return;
      const i = x.spells.findIndex((y) => y.id === s.id && y.classId === classId);
      if (prepare && i >= 0) x.spells[i].prepared = !x.spells[i].prepared;
      else if (i >= 0 && preparesFromList(classId) && s.level > 0) x.spells[i].prepared = !x.spells[i].prepared;
      else if (i >= 0) x.spells.splice(i, 1);
      else x.spells.push({ id: s.id, classId, prepared: s.level === 0 || classId !== "wizard" });
    });
  };
  const levels = Array.from({ length: caster.maxLevel + 1 }, (_, i) => i).filter((i) => i > 0 || caster.cantrips > 0);
  const count = (label: string, value: { count: number; limit: number | null } | null) => value && <span className={`pill${value.limit != null && value.count > value.limit ? " bad" : ""}`}>{label} {value.count}{value.limit != null && `/${value.limit}`}</span>;
  return <Modal open onClose={onClose} title={`Заклинания: ${caster.className}`}>
    <div className={styles.browser}>
      <div className={styles.controls}>
        <div className={styles.counters} aria-live="polite">
          {caster.cantrips > 0 && count("Заговоры", status.cantrips)}
          {count("Известно", status.known)}{count("Подготовлено", status.prepared)}{count("В книге", status.book)}
        </div>
        <p className={styles.explanation}>{preparesFromList(classId)
          ? "Заклинания класса уже доступны. Выберите дневную подготовку после продолжительного отдыха. Заговоры изучаются отдельно."
          : classId === "wizard"
            ? "Сначала добавьте заклинания в книгу, затем подготовьте нужные. Заговоры известны отдельно и не занимают место подготовки."
            : "Известные заклинания и заговоры всегда готовы. Ячейки — отдельный запас для накладывания."}
          {access.always.size > 0 && " Заклинания подкласса всегда подготовлены сверх лимита."}
          {access.expanded.size > 0 && " Расширенный список даёт варианты выбора: такие заклинания нужно изучить."}
          {before && caster.cantrips > 0 && (canReplaceCantrip(c, classId) ? " Можно заменить один заговор." : " Изученные заговоры сохраняются.")}
          {before && status.known && " Можно заменить одно известное заклинание за уровень класса."}
          {before && status.book && " Уже записанные заклинания остаются в книге."}
        </p>
        <input className={styles.search} aria-label="Поиск заклинаний" placeholder="Название на русском или английском" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className={styles.filters}>
          <label>Уровень<select aria-label="Уровень заклинаний" value={lvl} onChange={(e) => setLvl(e.target.value === "all" ? "all" : Number(e.target.value))}><option value="all">Все уровни</option>{levels.map((i) => <option key={i} value={i}>{i === 0 ? "Заговоры" : `${i} уровень`}</option>)}</select></label>
          <label>Показать<select aria-label="Фильтр заклинаний" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">Весь список</option><option value="selected">Выбранные</option><option value="healing">Лечение</option><option value="damage">Урон</option><option value="ritual">Ритуалы</option><option value="concentration">Концентрация</option></select></label>
        </div>
        {message && <p role="status" className="bad-box">{message}</p>}
      </div>
      <p className="faint">Найдено: {list.length}. Нажмите на название для описания и расхода.</p>
      <div className={styles.list}>
        {list.map((s) => {
          const always = access.always.has(s.id);
          const signature = classId === "wizard" && wizardSpellFeature(c, s) === "signature";
          const special = previewSheet.racialSpells.find((g) => g.classId === classId && g.spellId === s.id);
          const checked = selected(s);
          const known = mine.get(s.id);
          const block = spellSelectionBlocked(c, caster, s, before);
          const r = computeSpell(s, c, previewSheet, { classId });
          return <article key={s.id} className={styles.spell} data-spell-id={s.id}>
            <div className={styles.spellHead}>
              <button className={styles.spellTitle} aria-expanded={openId === s.id} onClick={() => setOpenId(openId === s.id ? null : s.id)}><b>{s.name}</b><small>{s.level === 0 ? "Заговор" : `${s.level} ур.`} · {s.cast} · {s.range}{s.conc && " · концентрация"}{s.ritual && " · ритуал"}</small>
                {r.effects.length > 0 && <small>{r.effects.map((e, i) => <span key={i}>{i > 0 && " · "}{KIND_RU[e.kind]} {effectShort(e)} {e.type && <DamageType type={e.type} />}</span>)}</small>}
              </button>
              <button className={`${styles.choose}${checked ? ` ${styles.chosen}` : ""}`} aria-label={`${checked ? "Убрать" : "Выбрать"}: ${s.name}`} aria-pressed={checked} disabled={Boolean(block)} title={block ?? undefined} onClick={() => toggle(s)}>{always ? "Всегда" : granted.has(s.id) ? "Умение" : checked ? "✓" : "+"}</button>
            </div>
            {always && <p className={styles.note}>{access.name}: всегда подготовлено, вне лимита.</p>}
            {granted.has(s.id) && <p className={styles.note}>Предоставлено умением класса, вне этого выбора.</p>}
            {access.expanded.has(s.id) && <p className={styles.note}>Расширенный список: {access.name}. Занимает место известного.</p>}
            {s.source && s.source !== "srd" && s.source !== "phb" && <p className={styles.note}>{bookLabel(s.source)}</p>}
            {signature && <p className={styles.note}>Фирменное заклинание всегда подготовлено, вне лимита.</p>}
            {classId === "wizard" && !signature && s.level > 0 && known && <button className={styles.prepare} aria-pressed={known.prepared} disabled={Boolean(spellSelectionBlocked(c, caster, s, before, true))} onClick={() => toggle(s, true)}>{known.prepared ? "✓ Подготовлено" : "Подготовить из книги"}</button>}
            {openId === s.id && <>{block && !always && <p className="faint">{block}</p>}<SpellPreview c={c} spell={s} caster={caster} arcanum={!!special?.resourceId} ritualOnly={special?.ritualOnly} /></>}
          </article>;
        })}
        {list.length === 0 && <p className="faint">Нет заклинаний по этим условиям. Измените поиск или фильтры.</p>}
      </div>
      <button className={styles.done} onClick={onClose}>Готово</button>
    </div>
  </Modal>;
}
