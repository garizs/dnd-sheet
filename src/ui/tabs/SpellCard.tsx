import { ECO_ICON } from "../library/Economy";
import { SystemMessage } from "../library/Notice";
import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { MAP_BOLT } from "../../rules/divineSpells";
import { artificerFocus } from "../../rules/profiles/artificer";
import { ArcaneChoices } from "./ArcaneChoices";
import { clearUnresolvedHarvest } from "../../rules/profiles/arcana";
import { effectiveComponents } from "../../rules/profiles/arcaneSpells";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { actsFor, catalogFor } from "../../data/personal";
import { derive, abilityShort, type SpellcastingInfo } from "../../rules/derive";
import type { Character } from "../../rules/character";
import { ABILITIES, type Spell } from "../../rules/types";
import { emptyBodyProjection, featureSpellAccess, featureCastingSheet, type FeatureCasting, pointsCost, spellPointCosts, knownMeta, metaId, metaAvailable, metaPrice, availablePoints, castLocalSpell, releaseReadiedSpell,
  spellGate, spellPaymentPlan, availableForMeta, moveMark, adept, sorcery, elements, type PendingSpell, type SpellDraft } from "../../rules/spellAction";
import { spellListKey, listedSpells, type ListedSpell } from "../../rules/listedSpells";
import { actualSpell, appliedPayment, castPaymentName, castSeconds, castOutcome, chooseRecipient, damageForms, needsMaterials, numeral,
  type SpellPayment } from "../../rules/spellPlan";
import { canRitualCast, spellCastingBlocked } from "../../rules/spellcasting";
import { actCards, spellEconomy } from "../../rules/acts";
import { computeSpell } from "../../rules/spellcalc";
import { formatDice } from "../../rules/dice";
import { effectTime, endSpellEffect, getSpellEffect } from "../../rules/vitals";
import { undoChanges } from "../../rules/undo";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { UntranslatedBadge } from "../common";
import { AbilityInfo } from "../AbilityInfo";
import { ApplyButton, AttackBonus, EconomyMark, EffectsPreview, MechanicCard, MechanicRow } from "../library/Mechanics";
import { rollCheck } from "../roll";
import { Balance, SlotChoice } from "../Cost";
import { spellMechanics } from "./spellMechanics";
import { SpellPower } from "./SpellPower";
import { SpellView, subheading, sourceName, type Hero, type ReadRequest } from "./SpellView";
import { DivineChoices } from "./DivineSpells";
import { spellForDraft, manualEffect, resolveSpell } from "./spellRoll";
import styles from "./Spells.module.css";

type Read = (data: ReadRequest) => void;
type SpellCardProps = Hero & {
  l: ListedSpell; feature?: FeatureCasting; initialSourceId?: string; onClose: () => void; repeat?: boolean;
  mode?: "book" | "cast" | "read"; slot?: number; applied?: SpellDraft; footer?: ReactNode; onRead?: Read;
  unavailableReason?: string | null;
};

export function FeatureSpellCard({ c, sheet, onClose, onRead, ...feature }: Hero & FeatureCasting & { onClose: () => void; onRead?: Read }) {
  const l = featureSpellAccess(c, feature);
  if (!l) return null;
  return <SpellCard c={c} sheet={featureCastingSheet(sheet, feature)} feature={feature} l={l} onClose={onClose} onRead={onRead} />;
}

function previewAccess(c: Character, id: string, classId?: string): ListedSpell | undefined {
  const spell = catalogFor(c).spells[id];
  if (!spell) return;
  return { classId: classId ?? spell.classes[0], spell, prepared: true, always: false };
}

export function SpellRead({ c, id, classId, slot, onClose, footer, abilityId, unavailableReason, access, applied, feature }: ReadRequest &
  Pick<SpellCardProps,"c"|"onClose"|"footer"|"unavailableReason">) {
  const sheet = useMemo(() => derive(c), [c]);
  if (abilityId) {
    const cards = actCards(c, sheet, actsFor(c)).filter(a => a.id === abilityId || a.key === abilityId);
    if (cards.length) return <AbilityInfo c={c} sheet={sheet} cards={cards} onClose={onClose} />;
  }
  const key = applied?.access ?? access;
  const l = feature ? featureSpellAccess(c, feature) : listedSpells(c, sheet).find(l => key
    ? spellListKey(l) === key : l.spell.id === id && (!classId || l.classId === classId)) ?? previewAccess(c, id, classId);
  if (!l) return null;
  return <SpellCard c={c} sheet={feature ? featureCastingSheet(sheet, feature) : sheet} l={l} slot={applied?.slot ?? slot}
    feature={feature} applied={applied} repeat={applied?.repeat} mode="read" onClose={onClose} footer={footer}
    unavailableReason={applied ? undefined : unavailableReason} />;
}

export function SpellPreview({ c, spell, caster, arcanum = false, ritualOnly = false }: {
  c: Character; spell: Spell; caster: SpellcastingInfo; arcanum?: boolean; ritualOnly?: boolean;
}) {
  const sheet = useMemo(() => derive(c), [c]);
  const l = { classId: caster.classId, spell, prepared: true, always: arcanum, ritualOnly,
    resourceId: arcanum ? "arcanum" : undefined, note: arcanum ? "Таинственный арканум · раз за продолжительный отдых" : undefined };
  const [level, select] = useState(spell.level);
  const r = computeSpell(spell, c, sheet, { classId: caster.classId, slot: level });
  return <><SpellView c={c} sheet={sheet} l={l} r={r} />
    {!arcanum && !ritualOnly && r.slotOptions.length > 1 && <label>Уровень ячейки для расчёта <SelectField value={level} onChange={e => select(Number(e.target.value))}>
      {r.slotOptions.map(n => <option key={n} value={n}>{numeral(n)}</option>)}</SelectField></label>}</>;
}

function SpellCost({ sources, selected, choose }: { sources: SpellPayment[]; selected?: string; choose: (id: string) => void }) {
  const compact = sources.every(s => s.kind === "spellcasting" && !s.created);
  return <div className={styles.cost} data-mixed={!compact || undefined}>
    <small>{compact ? "Ячейка" : "Оплата"}</small>
    {sources.map(s => <SlotChoice key={s.id} slot={s} announce="capacity" compact={compact}
      selected={selected === s.id} onSelect={()=>choose(s.id)}/>)}
  </div>;
}

const metaOptions = ["quickened", "twinned", "careful", "heightened", "subtle", "distant", "extended", "transmuted"];

function Metamagic({ c, sheet, spell, draft, change }: Hero & { spell: Spell; draft: SpellDraft; change: (patch: Partial<SpellDraft>) => void }) {
  const known = metaOptions.filter(k => knownMeta(c, sheet, k));
  if (!known.length) return null;
  const points = availablePoints(sheet, sorcery);
  const { remaining, bonus, total, fromFeat:allocate } = availableForMeta(sheet, draft);
  const classCost = spellPointCosts(draft)[sorcery] ?? 0;
  const price = draft.meta ? metaPrice(draft.meta, draft.slot) : 0;
  return <section className={styles.meta}>
    <div className={styles.line}><b>Метамагия</b><span>Класс <Balance compact id={sorcery} c={c} sheet={sheet} left={points} delta={price > 0 ? -classCost : undefined}/>{bonus > 0 && <> · Адепт <Balance compact id={adept} c={c} sheet={sheet} left={bonus} delta={price > 0 ? -(draft.adept ?? 0) : undefined}/></>}</span></div>
    <div>{known.map(k => {
      const n = metaPrice(k, draft.slot);
      const active = draft.meta === k;
      const allowed = metaAvailable(spell, draft.slot, k);
      const fromFeat = active ? draft.adept ?? 0 : allocate(n);
      const label = catalogFor(c).features[metaId(k)]?.name.replace(/^Метамагия: /, "").replace(/ заклинание$/, "");
      const reason = !active && !allowed ? "Не подходит" : !active && n > total ? "Не хватает единиц" : undefined;
      return <SpellPower key={k} c={c} sheet={sheet} id={metaId(k)} selected={active} reason={reason}
        name={label ?? "Метамагия"} costs={pointsCost(n,fromFeat)}
        onClick={() => change({ meta: active ? undefined : k, adept: active ? 0 : fromFeat, element: undefined, protected: undefined, resist: undefined })} />;
    })}</div>
    {!!price && bonus > 0 && <label>Источник единиц <SelectField value={draft.adept ?? 0} onChange={e => change({ adept: +e.target.value })}>
      {Array.from({ length: price + 1 }, (_, i) => <option key={i} value={i} disabled={i > bonus || price - i > remaining}>
        Класс {price - i} · Адепт {i}</option>)}</SelectField></label>}
    {draft.meta === "transmuted" && <SelectField aria-label="Тип урона" value={draft.element ?? ""} onChange={e => change({ element: e.target.value, resist: undefined })}>
      <option value="">Выберите тип урона</option>
      {elements.filter(x => !spell.dmg?.some(e => e.type === x)).map(x => <option key={x} value={x}>{damageForms[x]}</option>)}
    </SelectField>}
    {draft.meta && <p className="faint">{catalogFor(c).features[metaId(draft.meta)]?.desc[0]}</p>}
  </section>;
}

function commit(c: Character, l: ListedSpell, d: SpellDraft, onRead?: Read, pending?: PendingSpell, feature?: FeatureCasting) {
  const store = useStore.getState();
  const before = store.chars[c.id];
  if (!before) return "Герой больше не выбран.";
  let error: string | null = "Герой недоступен.";
  const cost = castPaymentName(d, sourceName(derive(c), l), true);
  const label = [l.spell.name, d.book && "Пробуждённая книга", d.overchannel && "Перегрузка", d.tempest && "Бурная магия · " + d.tempest + " фт", d.resist && "Родство со стихией", d.artificerFocus && "Фокусировка изобретателя", d.sculpt?.join(", "), cost, d.meta && catalogFor(c).features[metaId(d.meta)]?.name,
    d.targets?.filter(Boolean).join(", ") || (d.target === "self" ? "На себя" : ""), d.hexAbility && "Помеха к проверкам " + abilityShort(d.hexAbility)].filter(Boolean).join(" · ");
  store.update(c.id, x => {
    error = pending?.stage === "ready" ? releaseReadiedSpell(x, pending) : castLocalSpell(x, d, !!pending, feature);
  }, label);
  if (error) return error;
  const after = useStore.getState().chars[c.id];
  const held = !pending && (d.ready || castSeconds(l.spell, d.ritual && !d.book, d.extendedCast));
  const notice = held ? d.ready ? "Подготовлено" : "Наложение начато" : d.ritual ? "Ритуал завершён"
    : d.spellId === "produce-flame" && d.repeat ? d.throwFlame ? "Атака" : "Развеяно" : d.repeat ? "Повтор" : "Наложено";
  store.notify({ text: notice + " · " + l.spell.name, action: { label: "Отменить", run: () =>
    store.update(c.id, x => undoChanges(x, before, after), "Отменено · " + label) } });
  if (!held) resolveSpell(after, d, onRead, undefined, feature);
  return null;
}

export function PendingAction({ c, sheet, read, reactions }: Hero & { read: Read; reactions?: boolean }) {
  const p = c.pendingSpell;
  const [error, setError] = useState("");
  const [confirmed, confirm] = useState(false);
  if (!p || (reactions !== undefined && reactions !== (p.stage === "ready"))) return null;
  const assumed = p.access === "monk:astral-projection:ki" ? emptyBodyProjection : undefined;
  const l = assumed ? featureSpellAccess(c, assumed) : listedSpells(c, sheet).find(l => spellListKey(l) === p.access);
  const holding = p.stage === "ready" || p.stage === "casting";
  const casting = p.stage === "casting";
  const cancel = () => useStore.getState().update(c.id, x => {
    clearUnresolvedHarvest(x);
    if (holding) endSpellEffect(x, p.spellId);
    delete x.pendingSpell;
  });
  const accept = () => {
    if (!l) return;
    if (!holding) resolveSpell(c, p, read, p);
    else setError(commit(c, l, p, read, p, assumed) ?? "");
  };
  return <div className={styles.pending}>
    <MechanicRow kind="spell" art={"spell:" + p.spellId} title={l?.spell.name ?? "Источник больше недоступен"}
      detail={p.ready} onTap={() => read({ id:p.spellId, classId:p.classId, slot:p.slot, applied:p, feature:assumed })} />
    {casting && l && <label><CheckboxField checked={confirmed} onCheckedChange={confirm} />
      Прошло {effectTime(castSeconds(l.spell, p.ritual && !p.book, p.extendedCast))}. Сохранялась концентрация, каждый ход потрачено действие.</label>}
    {p.outcomes.map((t, i) => <span key={i}>{t}</span>)}
    <ApplyButton aria-label={p.stage === "ready" ? `${ECO_ICON.reaction} Выпустить по событию` : undefined} disabled={!l || casting && !confirmed} onClick={accept}>
      {casting ? p.ritual ? "Завершить ритуал" : "Завершить наложение" : p.stage === "ready" ? <><EconomyMark kind="reaction" /> Выпустить по событию</> : p.stage === "attack" && ["scorching-ray", "eldritch-blast"].includes(p.spellId) ? "Продолжить с луча " + p.number : "Продолжить · " + p.number}
    </ApplyButton>
    <ApplyButton intent="secondary" onClick={cancel}>{holding ? "Прервать" : "Завершить серию"}</ApplyButton>
    {error && <SystemMessage as="p" role="alert">{error}</SystemMessage>}
  </div>;
}

export function SpellCard({ c, sheet, l: initial, feature, applied, initialSourceId, onClose, onRead, repeat, mode = "cast", slot, footer, unavailableReason }: SpellCardProps) {
  const bridge = useTable();
  const TableSpell = bridge?.Spell;
  const table = !!TableSpell;
  const [screen, setScreen] = useState(mode);
  const entries = useMemo(() => listedSpells(c, sheet).filter(l => l.spell.id === initial.spell.id), [c, sheet, initial.spell.id]);
  const [flame] = useState(() => repeat && initial.spell.id === "produce-flame" ? getSpellEffect(c, initial.spell.id) : undefined);
  const [key, setKey] = useState(() => spellListKey(flame ? entries.find(e=>e.classId === flame.classId) ?? initial : initial));
  const live = feature ? initial : entries.find(l => spellListKey(l) === key);
  const l = live ?? initial;
  const sp = l.spell;
  const caster = sheet.casting.find(k => k.classId === l.classId);
  const plan = spellPaymentPlan(c, sheet, l, table);
  const { sources } = plan;
  const [payment, setPayment] = useState(() => applied?.source ?? initialSourceId ?? plan.source?.id ?? "");
  const [patch, changePatch] = useState<Partial<SpellDraft>>(() => applied ?? (flame
    ? { throwFlame:true, target:"other", flameCast:flame.cast, element:flame.flameType }
    : live && !feature && !repeat && !initialSourceId && slot === undefined ? { special:plan.special, divine:plan.divine } : {}));
  const patchDraft = (next: Partial<SpellDraft>) => changePatch(previous => ({ ...previous, ...next }));
  const [error, setError] = useState("");
  const busy = useRef(false);
  const source = applied ? appliedPayment(applied, sources) : sources.find(s => s.id === payment);
  const ritual = !table && !!patch.ritual;
  const effect = repeat && getSpellEffect(c, sp.id);
  const level = patch.special ? sp.level : patch.divine === "card" ? 1 : effect ? effect.slot : slot ?? l.fixedSlot ?? (ritual || l.ritualOnly ? sp.level : source?.level ?? sp.level);
  const usingSlot = !repeat && !ritual && !patch.special && patch.divine !== "card";
  const d: SpellDraft = applied ?? { hexAbility: sp.id === "hex" ? "str" : undefined, target: sp.range === "На себя" ? "self" : "other", ...patch, spellId: sp.id, classId: l.classId, access: key, source: usingSlot ? payment : "",
    slot: level, repeat };
  const r = spellForDraft(sp, c, sheet, d);
  const focusChoice = artificerFocus(c,r,d);
  const s = effectiveComponents(actualSpell(sp, level, d.meta), d);
  const gate = spellGate(c, sheet, l, d, false, table, feature);
  const canRitual = canRitualCast(l);
  const unavailable = !live && mode !== "read" && (!l.prepares || l.prepared) ? "Источник больше недоступен. Обновите список." : null;
  const blocked = unavailable ?? gate;
  const casting = screen === "cast";
  const read = screen === "read";
  const duration = castSeconds(s, ritual && !d.book, d.extendedCast);
  const priorSpell = c.concentration && catalogFor(c).spells[c.concentration];
  const old = c.concentration && (priorSpell ? priorSpell.name : getSpellEffect(c, c.concentration)?.featureName ?? "Действующий эффект");
  const replacing = casting && !repeat && old && (s.conc || !!d.ready || duration > 0);
  const outcome = castOutcome(r);
  const castLabel = repeat && sp.id === "produce-flame" ? d.throwFlame ? "Метнуть пламя · к20" : "Развеять пламя" :
    repeat ? "Атаковать снова · к20" : d.ready !== undefined ? "Подготовить «" + sp.name + "»" :
    duration ? (ritual ? "Начать ритуал" : "Начать наложение") + " · " + effectTime(duration) :
    outcome === "attack" ? "Наложить и бросить к20" : outcome === "roll" ? "Наложить и бросить " + r.effects.map(e => formatDice(e.expr)).join(" + ")
    : "Наложить «" + sp.name + "»";
  const select = (entry: ListedSpell) => {
    const next = spellPaymentPlan(c, sheet, entry, table);
    setKey(spellListKey(entry));
    setPayment(next.source?.id ?? "");
    changePatch(slot === undefined ? { special:next.special, divine:next.divine } : {});
    setError("");
  };
  const apply = () => {
    if (blocked || busy.current || table) return;
    busy.current = true;
    const message = commit(c, l, d, onRead, undefined, feature);
    if (message) { setError(message); busy.current = false; return; }
    onClose();
  };
  const controls = usingSlot && !applied && !l.ritualOnly && sources.length > 1 && (!read || slot === undefined) &&
    <SpellCost selected={payment} sources={sources} choose={id => { setPayment(id); setError(""); patchDraft({resist:undefined}); }} />;
  const prep = !!(sp.level && l.prepares && !l.prepared && !l.always);
  const targetCount = d.meta === "twinned" ? 2 : sp.id === "fly" ? level - 2 : ["bless", "bane"].includes(sp.id) ? level + 2 : r.effects[0]?.count ?? 1;
  const explicitTargets = targetCount > 1 || !!r.attack && c.classes.some(k => k.classId === "warlock") || sp.id === "hex" || sp.id === "hunters-mark";
  const { effects, separate } = spellMechanics(r);
  const parts = [...effects,...separate];
  const freeRolls = !read && !table && <div className={styles.choices}>
    {r.attack && <ApplyButton intent="secondary" onClick={() => rollCheck(sp.name, r.attack!, { art: "spell:" + sp.id, context: { character: c, sheet, kind: "attack", ability: caster?.ability },
      onHit: r.effects[0] ? { label: "Урон", run: crit => rollCheckDamage(crit) } : undefined })}>Свободная атака <AttackBonus bonus={r.attack.value} /></ApplyButton>}
    {r.effects.map((e, i) => <ApplyButton intent="secondary" key={i} onClick={() => manualEffect(r, e)} aria-label={"Бросить " + formatDice(e.expr)}>Бросить <EffectsPreview parts={[{...parts[i],times:undefined,note:undefined}]} /></ApplyButton>)}
  </div>;
  function rollCheckDamage(crit: boolean) {
    manualEffect(r, r.effects[0], crit);
  }
  const mixed = sheet.casting.length > 1;
  const choice = <>
    {mixed && casting && !d.special && d.divine !== "card" && !ritual && !repeat && source?.max && source.left > 0 && <small>
      Останется <Balance left={source.left - 1} max={source.max} /> · {source.kind === "pact" || source.kind === "signature" ? "короткий отдых" :
        source.created ? source.left === 1 ? "после траты исчезнет" : "до долгого отдыха" : "долгий отдых"}
    </small>}
    {!table && controls}
    {!read && !casting && <>
      {prep && <p className="faint">Не подготовлено. Измените список на продолжительном отдыхе.</p>}
      {!l.ritualOnly && !prep && <ApplyButton onClick={() => setScreen("cast")}>К применению</ApplyButton>}
      {canRitual && <ApplyButton intent="secondary" onClick={() => { patchDraft({ ritual: !table, special:undefined }); setScreen("cast"); }}>Ритуал · без ячейки</ApplyButton>}
    </>}
    {casting && !TableSpell && <>
      {(blocked || error) && <SystemMessage role="status" className={styles.reason}>{error || blocked}</SystemMessage>}
      <ApplyButton disabled={!!blocked} onClick={apply}>{castLabel}</ApplyButton>
    </>}
    {read && (footer ?? <Button variant="secondary" onClick={onClose}>Закрыть</Button>)}
  </>;
  const alternatives = feature || applied ? [] : entries.filter(e => mode === "book" || !e.ritualOnly && (!e.spell.level || e.prepared || e.always));
  const readReason = read && !applied
    ? unavailableReason ?? (live && !slot && (c.vitals?.form || !needsMaterials(sp, l.classId)) ? blocked : null)
    : null;
  return <MechanicCard kind="spell" mode={readReason || casting && (blocked || error) ? "blocked" : read ? "read" : !casting ? "choose" : "apply"} open title={<>{sp.name} <UntranslatedBadge tr={sp.tr} /></>} label={sp.name} subtitle={mixed && caster ? caster.className + " · " + abilityShort(caster.ability) + " · " + numeral(level) : subheading(r)} art={"spell:" + sp.id}
    className={styles.card} onClose={onClose} footer={casting && TableSpell ? undefined : <div className={styles.footer}>{choice}</div>}>
    {alternatives.length > 1 && !repeat && <div className={styles.choices}>{alternatives.map(a => {
      const k = sheet.casting.find(k => k.classId === a.classId);
      return <Button key={spellListKey(a)} pressed={spellListKey(a) === key} onClick={() => select(a)}>
        {sourceName(sheet, a)}{k && " · " + abilityShort(k.ability)}{a.ritualOnly ? " · Только ритуал" : a.resourceId ? " · Особое" : ""}
      </Button>;
    })}</div>}
    {readReason && <div className={styles.reason}>{readReason}</div>}
    <SpellView c={c} sheet={sheet} draft={(casting || applied || d.special) && !feature ? d : undefined}
      l={d.divine === "card" ? { ...l, resourceId: MAP_BOLT, note: "Карта · без ячейки" } : l} r={r} source={source} ritual={ritual} meta={d.meta} repeat={repeat} table={table} freeRolls={freeRolls}
      warning={replacing && old ? "Прервёт концентрацию на " + (priorSpell ? "заклинании «" : "эффекте «") + old + "»." : undefined}
      feature={feature}>
      {casting && !table && <>
        {!feature && <ArcaneChoices c={c} sheet={sheet} draft={d} patch={patchDraft} />}
        <DivineChoices c={c} sheet={sheet} draft={d} patch={patchDraft} />
        {sp.id === "chromatic-orb" && <label>Тип урона
          <SelectField value={d.element ?? ""} onChange={e => patchDraft({element:e.target.value, resist:undefined})}>
            <option value="">Выберите тип урона</option>
            {elements.map(t => <option key={t} value={t}>{damageForms[t]}</option>)}
          </SelectField>
        </label>}
        {sp.id === "steel-wind-strike" && <label>Видимых целей
          <SelectField value={d.attackCount ?? 1} onChange={e => patchDraft({attackCount:Number(e.target.value)})}>
            {[1,2,3,4,5].map(n => <option key={n}>{n}</option>)}
          </SelectField>
        </label>}
        {sp.id === "toll-the-dead" && <label className={styles.line}>
          <CheckboxField checked={!!d.wounded} onChange={e => patchDraft({wounded:e.target.checked})} />
          У цели неполные хиты · к12 вместо к8
        </label>}
        {chooseRecipient(sp) && <div className={styles.choices}>
          <Button pressed={d.target === "self"} onClick={() => patchDraft({ target: "self" })}>На себя</Button>
          <Button pressed={d.target === "other"} onClick={() => patchDraft({ target: "other" })}>На союзника</Button>
        </div>}
        {sp.id === "produce-flame" && <div role="group" aria-label="Что сделать с пламенем" className={styles.choices}>
          <Button pressed={!d.throwFlame} onClick={() => patchDraft({throwFlame:false,target:"self",targets:undefined})}>
            {repeat ? "Развеять" : "Оставить в руке"}
          </Button>
          <Button pressed={!!d.throwFlame} onClick={() => patchDraft({throwFlame:true,target:"other"})}>
            {repeat ? "Метнуть" : "Метнуть сразу"}
          </Button>
        </div>}
        {explicitTargets && (sp.id !== "produce-flame" || d.throwFlame) && <Disclosure indicator="chevron" className={styles.expand} open={d.meta === "twinned" || sp.id === "hex" || sp.id === "hunters-mark"}>
          <DisclosureSummary>Цели · {targetCount}</DisclosureSummary>
          {Array.from({ length: targetCount }, (_, i) => <label className={styles.line} key={i}>Цель {i + 1}
            <TextField maxLength={64} value={d.targets?.[i] ?? ""} placeholder="Имя или метка" onChange={e => {
              const targets = [...(d.targets ?? [])]; targets[i] = e.target.value; patchDraft({ targets });
            }} /></label>)}
        </Disclosure>}
        {sp.id === "hex" && <div>
          <b>Помеха к проверкам характеристики</b>
          <div role="group" aria-label="Характеристика Сглаза" className={styles.choices}>{ABILITIES.map(a =>
            <Button type="button" key={a} pressed={a === d.hexAbility} onClick={() => patchDraft({hexAbility:a})}>
              {abilityShort(a)}
            </Button>)}</div>
          <small>Спасброски и атаки цели не меняются.</small>
        </div>}
        {sp.id === "counterspell" && <label className={styles.line}>Уровень чужого заклинания
          <SelectField value={d.triggerLevel ?? ""} onChange={e => patchDraft({ triggerLevel: e.target.value === "" ? undefined : +e.target.value })}>
            <option value="">Уточнить</option>{Array.from({ length: 10 }, (_, n) => <option key={n} value={n}>{numeral(n)}</option>)}
          </SelectField>{d.triggerLevel != null && (level >= d.triggerLevel ? "Прерывает автоматически" : "Проверка · Сл " + (10 + d.triggerLevel))}
        </label>}
        {sp.id === "plant-growth" && <div className={styles.choices}>
          <Button pressed={!d.extendedCast} onClick={() => patchDraft({ extendedCast: false })}>Действие</Button>
          <Button pressed={!!d.extendedCast} onClick={() => patchDraft({ extendedCast: true })}>8 часов</Button>
        </div>}
        {focusChoice && <label className={styles.line}>
          <CheckboxField checked={!!d.artificerFocus} onChange={e => patchDraft({artificerFocus:e.target.checked})} />
          {focusChoice}
        </label>}
        {needsMaterials(s, d.artificerFocus || feature?.sourceKey === "alchemist-chemical-mastery" ? "" : l.classId) && <label className={styles.warn}>
          <CheckboxField checked={!!d.confirmed} onChange={e => patchDraft({ confirmed: e.target.checked })} />
          <span>{l.classId === "artificer" && "Фокусировка изобретателя. "}{sp.id === "revivify" ? "Алмазы на 300 зм · расходуются. Цель умерла не более минуты назад." : s.mat && <>{s.mat}<br /></>} Подтверждаю компоненты и цель за столом.</span>
        </label>}
        {duration > 0 && <p className={styles.condition}>Время {effectTime(duration)}. До завершения нужны концентрация и действие каждый ход. {feature ? "Срыв не расходует ресурс умения." : "Срыв не расходует ячейку."}</p>}
      </>}
    </SpellView>
    {casting && !table && !feature && !repeat && !duration && <>
      {spellEconomy(s.cast).economy === "action" && <Disclosure indicator="chevron" className={styles.expand}>
        <DisclosureSummary>Подготовить действие</DisclosureSummary>
        <label className={styles.line}>Выпустить по событию
          <CheckboxField checked={d.ready !== undefined} onChange={e => patchDraft({ ready: e.target.checked ? "" : undefined })} />
        </label>
        {d.ready !== undefined && <><TextField aria-label="Событие" maxLength={128} value={d.ready} placeholder="Когда появится враг" onChange={e => patchDraft({ ready: e.target.value })} />
          <p>Оплата сейчас, концентрация до события. Выпуск за реакцию до начала следующего хода.</p></>}
      </Disclosure>}
      <Metamagic c={c} sheet={sheet} spell={sp} draft={d} change={patchDraft} />
    </>}
    {casting && TableSpell && <>{controls}<TableSpell c={c} sheet={sheet} access={l} source={source} result={r} blocked={blocked}
      ritual={canRitual ? { result: computeSpell(sp, c, sheet, { classId: l.classId, slot: sp.level }), blocked: spellCastingBlocked(c, sheet, l, true) } : null}
      onClose={onClose} /></>}
  </MechanicCard>;
}

export function MoveMark({ c, id }: { c: Character; id: "hex" | "hunters-mark" }) {
  const [target, setTarget] = useState("");
  const [defeated, setDefeated] = useState(false);
  const [error, setError] = useState("");
  const attribute = id === "hex" && getSpellEffect(c, id)?.hexAbility;
  return <>{attribute && <p>Помеха к проверкам {abilityShort(attribute)}. При переносе характеристика сохраняется.</p>}
  <Disclosure indicator="chevron" className={styles.expand}>
    <DisclosureSummary><EconomyMark kind="bonus" /> Перенести отметку</DisclosureSummary>
    <label><CheckboxField checked={defeated} onCheckedChange={setDefeated} />У прежней цели 0 хитов, наступил следующий ход</label>
    <TextField aria-label="Новая цель" value={target} placeholder="Новая цель" maxLength={64} onValueChange={setTarget} />
    <ApplyButton disabled={!defeated || !target.trim()} onClick={() => useStore.getState().update(c.id, x => {
      const reason = moveMark(x, id, target, defeated);
      setError(reason ?? "");
      if (!reason) { setTarget(""); setDefeated(false); }
    }, "Перенести отметку")}>Перенести без ячейки</ApplyButton>
    {error && <SystemMessage as="p" role="alert">{error}</SystemMessage>}
  </Disclosure></>;
}
