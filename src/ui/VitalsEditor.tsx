import { ECO_ICON } from "./library/Economy";
import { SystemMessage } from "./library/Notice";
import { Disclosure, DisclosureSummary } from "./library/Disclosure";
import { CheckboxField, NumericField, SelectField } from "./library/Fields";
import { Button, IconButton } from "./library/Button";
import { EquipmentRescue } from "./profiles/equipmentRest";
import { canRescue } from "../rules/profiles/equipmentRest";
import { applyBastion, BastionChoice, canUseGrave, GraveChoice } from "./profiles/caster";
import { bastionDice } from "../rules/profiles/caster";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HelpTrigger } from "./library/Help";
import { SystemSymbol } from "./library/SystemSymbol";
import type { Protection } from "@garizs/dnd-core/combat";
import { damageTypeById } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { derive, type Sheet } from "../rules/derive";
import { damagePreview, incomingDamage, positiveAmount, protection, recordHit, wardAllocation } from "../rules/combat";
import { absorbWard, WARD } from "../rules/resources";
import { ResourceBar } from "./Resources";
import { blockedTurn, dead, effectTime, endSpellEffect, getSpellEffect, healCharacter, replaceTemp } from "../rules/vitals";
import { listedSpells } from "../rules/listedSpells";
import { economyReason, spendEconomy, turnMut } from "../rules/turn";
import { undoChanges } from "../rules/undo";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";
import { ApplyButton, EconomyMark, MechanicCard, MechanicRow } from "./library/Mechanics";
import { DamageType } from "./DamageType";
import { Balance } from "./Cost";
import { revival } from "../rules/combat";
import { STRENGTH } from "../rules/profiles/fighter";
import { UNDYING } from "../rules/profiles/paladin";
import { groupKnown } from "../rules/spellPreparation";
import { battlePrice, spellOffer } from "./tabs/BattleSpells";
import { SpellRow } from "./tabs/SpellRows";
import { SpellRead } from "./tabs/SpellCard";
import { useExplain } from "./common";
import { rollCheck } from "./roll";

type Props = {
  c: Character; sheet: Sheet;
  onSpell?: (id: string) => void; onAct?: (id: string) => void;
  explainSave?: ReturnType<typeof useExplain>["setExplain"];
};
export const damageEvent = "sheet:after-reaction";

export function concentrationCheck(c: Character, dc: number, explainSave?: Props["explainSave"]) {
  const id = c.concentration;
  if (!id) return;
  const sheet = derive(c);
  const effect = getSpellEffect(c, id);
  const name = effect?.featureName ?? catalogFor(c).spells[id]?.name ?? id;
  let failed = false;
  function restore() {
    const { update, chars, notify } = useStore.getState();
    const newer = chars[c.id];
    if (!newer || newer.concentration || blockedTurn(newer) || newer.toggles.rage ||
      newer.vitals?.cast !== c.vitals?.cast || newer.vitals?.elapsed !== c.vitals?.elapsed) {
      notify({ text: "Герой изменился. Восстановить этот эффект уже нельзя." });
      return;
    }
    update(c.id, x => {
      x.concentration = c.concentration;
      x.concentrationSlot = c.concentrationSlot;
      if (effect) {
        const v = x.vitals ??= {};
        v.effects = [...(v.effects ?? []).filter(e => e.id !== id), effect];
        if (effect.condition && !x.conditions.includes(effect.condition)) x.conditions.push(effect.condition);
      }
      if (c.pendingSpell?.spellId === id) x.pendingSpell = c.pendingSpell;
    }, "Концентрация восстановлена · " + name);
    failed = false;
    notify({ text: "Концентрация сохранена · " + name });
  }
  function resolve(total: number) {
    if (failed && total >= dc) { restore(); return; }
    const { chars, update } = useStore.getState();
    const before = chars[c.id];
    if (!id || total >= dc || !before || before.concentration !== id || before.concentrationSlot !== c.concentrationSlot ||
      getSpellEffect(before, id)?.cast !== effect?.cast) return;
    update(c.id, x => endSpellEffect(x, id), "Нарушена концентрация · " + name);
    failed = true;
  }
  rollCheck(`Концентрация · ТЕЛ, Сл ${dc}`, sheet.saves.con.calc, {
    purpose: "concentration", dc,
    context: { character: c, sheet, kind: "save", ability: "con" },
    art: effect?.featureName ? id : "spell:" + id,
    verdict: total => total >= dc ? "Успех · концентрация сохранена" : "Провал · концентрация прервана",
    note: `Сл ${dc} · При провале закончится «${name}»`,
    onInfo: explainSave && (() => explainSave({
      title: "Спасбросок ТЕЛ · Сл " + dc, calc: sheet.saves.con.calc, signed: true,
      note: `Концентрация · ${name}. Для каждого источника урона отдельно сравните итог с 10 или половиной урона с округлением вниз, если она больше. При равенстве концентрация сохраняется.`,
    })),
    onResult: check => resolve(check.total),
    onAdjust: resolve,
    onDismiss: () => {
      if (failed) useStore.getState().notify({
        text: `Концентрация прервана · «${name}»`,
        action: { label: "Отменить", run: restore },
      });
    },
  });
}

function beforeHit(c: Character, next: Character, summary?: string) {
  const form = c.vitals?.form;
  return <>
    {summary && <>{summary} · </>}
    {!!(c.hp.temp || next.hp.temp) && <>Врем. <Balance left={c.hp.temp} delta={next.hp.temp-c.hp.temp}/> · </>}
    {form && <>{form.name} <Balance left={form.current} delta={(next.vitals?.form?.current ?? 0)-form.current}/> · </>}
    {form ? c.name : "Хиты"} <Balance left={c.hp.current} delta={next.hp.current-c.hp.current}/>
  </>;
}

function ByType({ c, sheet, onDone, onClose, onDampen, dampen }: Pick<Props, "c" | "sheet"> & {
  dampen: boolean; onDampen: (enabled: boolean) => void;
  onDone: (amount: number, summary: string, absorbed: number) => void; onClose: () => void;
}) {
  const [entries, set] = useState<Record<string, string[]>>({});
  const [flags, setFlags] = useState<Record<string, Protection>>({});
  const [first, setFirst] = useState("");
  const parts = Object.entries(entries).flatMap(([type, values]) => values.filter(v => v.trim()).map(v => ({ type, amount: positiveAmount(v) })));
  const valid = parts.length > 0 && parts.every(p => p.amount > 0);
  const ward = wardAllocation(c, sheet, parts, first);
  const elemental = ["acid", "cold", "fire", "lightning", "thunder"];
  const nature = sheet.features.some(r => r.feature.id === "nature-dampen-elements");
  const applicable = nature && parts.some(p => elemental.includes(p.type)) && !economyReason(c, "reaction");
  const appliedFlags = { ...flags };
  if (dampen && applicable) for (const id of elemental) appliedFlags[id] = { ...flags[id], resistant: true };
  const { amounts, total } = incomingDamage(c, sheet, ward.after, appliedFlags);
  const preview = damagePreview(c, sheet, total);
  const summary = [ward.absorbed ? "Преграда −" + ward.absorbed : "",
    ...amounts.map(p => `${damageTypeById[p.type]?.name} ${p.raw} → ${p.amount}`)].filter(Boolean).join(" · ");
  return <MechanicCard kind="action" mode="edit" open title="Урон по типам" onClose={onClose}
    subtitle="Один источник до сопротивления"
    footer={<div className="vital-stack">
      {nature && <label className="vital-check"><CheckboxField checked={dampen} disabled={!applicable && !dampen}
        onCheckedChange={onDampen} /><EconomyMark kind="reaction"/> Сдерживание стихий</label>}
      {valid && <SystemMessage as="span" role="status">{summary} · Врем. <Balance left={c.hp.temp} delta={preview.result.temp-c.hp.temp}/> ·{" "}
        {preview.shape && c.vitals?.form && <>{c.vitals.form.name} <Balance left={c.vitals.form.current} delta={preview.shape.current-c.vitals.form.current}/> ·{" "}
          {preview.overflow>0 && <>Остаток урона {preview.overflow} · </>}</>}
        {preview.shape ? c.name : "Хиты"} <Balance left={preview.base.current} delta={preview.result.current-preview.base.current}/>
      </SystemMessage>}
      {!!ward.available && ward.kinds.length > 1 && <label className="vital-hit-row">Сначала поглотить
        <SelectField value={first} onValueChange={setFirst}>
          <option value="">Уточнить порядок</option>
          {ward.kinds.map(key => <option key={key} value={key}>{damageTypeById[key].name}</option>)}
        </SelectField>
      </label>}
      <ApplyButton disabled={!valid || ward.choose || (dampen && !applicable) || !Number.isSafeInteger(total)}
        onClick={() => onDone(total, summary, ward.absorbed)}>{valid && !total ? ward.absorbed ? "Принять на преграду" : "Урона нет" : "Принять урон · " + total}</ApplyButton>
    </div>}>
    <p>Сложите части одного попадания. Для нескольких типов согласуйте распределение снижения с мастером.</p>
    {Object.entries(damageTypeById).map(([id, info]) => {
      const applied = amounts.find(x => x.type === id);
      const values = entries[id] ?? [""];
      const { flags: auto, sources } = protection(c, sheet, id);
      return <div className="vital-type" key={id}>
        {values.map((v, i) => <div key={i} className="vital-hit-row">
          <span className="vital-hit-name">
            {i ? <small>Часть {i + 1}</small> : <><DamageType type={id}/>
              {sources.length > 0 && <small>{sources.join(" · ")}</small>}
              {applied && <b><Balance left={applied.raw} delta={applied.amount-applied.raw}/></b>}</>}
          </span>
          <NumericField inputMode="numeric" aria-label={info.name + (i ? " " + (i + 1) : "")} value={v}
            aria-invalid={!!v && !positiveAmount(v)}
            onChange={e => set({ ...entries, [id]: values.map((n, k) => k === i ? e.target.value : n) })} />
          {i ? <IconButton aria-label={"Убрать часть " + (i + 1) + " · " + info.name} variant="ghost" onClick={() => set({ ...entries, [id]: values.filter((_, k) => i !== k) })}><SystemSymbol id="system:x" size={17}/></IconButton>
            : <IconButton aria-label={"Ещё часть · " + info.name} variant="ghost" onClick={() => set({ ...entries, [id]: [...values, ""] })}><SystemSymbol id="system:plus" size={17}/></IconButton>}
        </div>)}
        {(applied || !!flags[id]) && <div className="vital-resists">
          {(["resistant", "vulnerable", "immune"] as const).map((key, i) => <label key={key}>
            <CheckboxField disabled={!!auto[key]} checked={!!(auto[key] || flags[id]?.[key])}
              onChange={e => setFlags({ ...flags, [id]: { ...flags[id], [key]: e.target.checked } })} />
            {["Сопротивление", "Уязвимость", "Иммунитет"][i]}
          </label>)}
        </div>}
      </div>;
    })}
  </MechanicCard>;
}

export function VitalsEditor({ c, sheet, onSpell, onAct, incoming, explainSave }: Props & { incoming?: { amount: number; dodge?: boolean } }) {
  const [amount, setAmount] = useState("");
  const [critical, crit] = useState(false);
  const [error, invalid] = useState("");
  const [decision, decide] = useState<{ n: number; summary?: string; absorbed: number }>();
  const [bastion, setBastion] = useState<{ n: number; summary?: string; absorbed: number }>();
  const [wardFirst, setWardFirst] = useState(false);
  const [replace, askReplace] = useState<number>();
  const [minutes, setMinutes] = useState("");
  const [typed, setTyped] = useState(false);
  const [dodge, setDodge] = useState(false);
  const [dampen, setDampen] = useState(false);
  const [visible, confirmVisible] = useState(false);
  const [result, show] = useState<ReactNode>("");
  const input = useRef<HTMLInputElement>(null);
  const { setExplain, node } = useExplain();
  const table = useTable();
  const update = useStore(s => s.update);
  const max = sheet.hpMax.value;
  const n = positiveAmount(amount);
  const form = c.vitals?.form;
  const trial = decision && damagePreview(c, sheet, decision.n);

  const onTable = !!table?.project;
  const committing = useRef(false);
  const [submitted, setSubmitted] = useState<Character["hp"]>();
  const waiting = onTable && submitted && submitted.current === c.hp.current && submitted.temp === c.hp.temp;

  useEffect(() => {
    if (incoming) {
      setDodge(!!incoming.dodge);
      setAmount(incoming.amount ? String(incoming.amount) : "");
      input.current?.focus();
    }
  }, [incoming]);
  useEffect(() => { if (!waiting) setSubmitted(undefined); }, [waiting]);

  function apply(label: string, mut: (x: Character) => void, summary?: string, source = c) {
    const now = useStore.getState().chars[c.id];
    if ((!onTable && source !== now) || committing.current || waiting) return;
    committing.current = true;
    let next: Character | undefined;
    update(c.id, x => {
      const v = x.vitals;
      const beforeV = onTable && v ? structuredClone(v) : undefined;
      mut(x);
      if (onTable) {
        if (beforeV) x.vitals = beforeV;
        else delete x.vitals;
      }
      next = x;
    }, label);
    if (onTable) setSubmitted(c.hp);
    if (next) show(onTable ? "Сверьте результат со столом" : beforeHit(c, next, summary));
    setAmount("");
    invalid("");
    setMinutes("");
    crit(false);
    askReplace(undefined);
    decide(undefined);
    setBastion(undefined);
    setDodge(false);
    setDampen(false);
    confirmVisible(false);
    queueMicrotask(() => { committing.current = false; });
  }

  function damage(value: number, summary?: string, rescue?: Parameters<typeof recordHit>[4], absorbed = 0, bastionResolved = false, source = c) {
    if (!onTable && !bastionResolved && !rescue && bastionDice(c) && value > 0) {
      setBastion({ n: value, summary, absorbed });
      return;
    }
    const hit = damagePreview(c, sheet, value);
    const save = hit.base.current && !hit.result.current && !hit.instant && (canUseGrave(sheet, critical) || !dodge && !dampen && canRescue(c, sheet));
    if ((hit.orc || hit.sentinel || hit.dc || hit.rekindle || (hit.samurai && !dodge && !dampen) || save) && !rescue && !onTable) {
      decide({ n: value, summary, absorbed });
      return;
    }
    const report = form && hit.overflow ? [summary, "Остаток урона " + hit.overflow].filter(Boolean).join(" · ") : summary;
    let dc: number | undefined;
    const reaction = dodge ? "Невероятное уклонение" : dampen ? "Сдерживание стихий" : "";
    if (reaction && economyReason(source, "reaction")) { invalid("Реакция уже потрачена"); return; }
    const graveLabel = rescue?.graveRoll != null ? " · Сила могилы " + rescue.graveRoll + " против " + (value + 5) : "";
    apply(["Урон", value, reaction || undefined, summary].filter(s => s != null).join(" · ") + graveLabel, x => {
      if (absorbed && absorbWard(x, sheet, absorbed)) return;
      if (reaction) spendEconomy(turnMut(x), "reaction", reaction);
      dc = recordHit(x, sheet, value, critical, rescue);
    }, (report ?? "") + graveLabel, source);
    setWardFirst(false);
    const after = useStore.getState().chars[c.id];
    if (reaction && !onTable && source !== after) {
      useStore.getState().notify({ text: reaction + " · " + value + " урона", action: {
        label: "Отменить",
        run: () => update(c.id, x => undoChanges(x, source, after), "Отмена · " + reaction),
      } });
    }
    if (dc && !onTable) concentrationCheck(after, dc, explainSave);
  }

  function submit(action: "damage" | "heal" | "temp") {
    if (!n) {
      invalid("Введите положительное целое число");
      input.current?.focus();
      return;
    }
    if (action === "damage" && dodge) {
      if (!visible) { invalid("Подтвердите попадание видимого нападающего"); return; }
      damage(Math.floor(n / 2), "Невероятное уклонение · " + n + " → " + Math.floor(n / 2));
    } else if (action === "damage" && wardFirst) {
      const ward = wardAllocation(c, sheet, [{ type: "final", amount: n }]);
      damage(n - ward.absorbed, "Преграда −" + ward.absorbed, undefined, ward.absorbed);
    } else if (action === "damage") damage(n);
    else if (action === "heal") apply("Лечение", x => { healCharacter(x, sheet, n); });
    else if (minutes && !positiveAmount(minutes)) invalid("Проверьте срок временных хитов");
    else if (c.hp.temp) askReplace(n);
    else newTemp(n);
  }
  function newTemp(n: number) {
    apply("Временные хиты", x => replaceTemp(x, n, Number(minutes) * 60));
  }
  const [readSpell, read] = useState<{id:string;classId?:string}>();
  const reactions = !dead(c) && groupKnown(listedSpells(c, sheet).filter(l => ["shield", "absorb-elements"].includes(l.spell.id)), true);
  const actReactions = sheet.features.filter(f => ["deflect-missiles", "slow-fall", "uncanny-dodge", "superior-hunters-defense-uncanny-dodge"].includes(f.feature.id));
  const reactionBlocked = economyReason(c, "reaction");
  return <div className="vital-editor">
    {form && <strong>{form.name} · Хиты героя <Balance left={c.hp.current} max={max}/></strong>}
    {!onTable && !dead(c) && <div className="vital-defenses">
      {reactions && onSpell && reactions.map(group => {
        const alternatives = group.map(l=>spellOffer(c,sheet,l));
        const item = alternatives.find(offer=>!offer.reason) ?? alternatives[0];
        const {access:l} = item;
        return <SpellRow c={c} sheet={sheet} key={l.spell.id} l={{...l,fixedSlot:item.slot}} combat hideInfo
          price={battlePrice(c,sheet,item,true)} reason={reactionBlocked || item.reason}
          onInfo={()=>read({id:l.spell.id,classId:l.classId})} onTap={() => onSpell(l.spell.id)}/>;
      })}
      {readSpell && <SpellRead c={c} id={readSpell.id} classId={readSpell.classId} onClose={()=>read(undefined)}/>}
      {onAct && actReactions.map(({ feature: f }) => <MechanicRow kind="ability" key={f.id}
        art={"feature:"+f.id} title={f.name} price={{kind:"reaction",text:""}} reason={reactionBlocked} disabled={!!reactionBlocked}
        selected={f.id.endsWith("uncanny-dodge") ? dodge : undefined} onTap={() => f.id.endsWith("uncanny-dodge") ? setDodge(!dodge) : onAct(f.id)}/>)}
    </div>}
    {getSpellEffect(c, "shield") && <p>КД {sheet.ac.value} уже действует для этого попадания. Если это промах или «Волшебная стрела», урона нет. Натуральная 20 всё равно попадает.</p>}
    <div className="vital-editor-top">
      <label htmlFor="vital-amount">{dodge ? "До уклонения" : wardFirst ? "Урон до преграды" : "Итог после защиты"}</label>
      <Button variant="ghost" disabled={dead(c) || !!waiting || dodge} onClick={() => setTyped(true)}>По типам <SystemSymbol id="system:chevron-right" size={16}/></Button>
    </div>
    {dodge && <>
      <label className="vital-check"><CheckboxField checked onChange={() => setDodge(false)} />Уклонение · половина</label>
      <label className="vital-check"><CheckboxField checked={visible} onCheckedChange={confirmVisible} />Видимая атака попала</label>
    </>}
    {!dodge && c.resourceEffects?.ward && <div>
      <ResourceBar c={c} sheet={sheet} id={WARD} />
      <label className="vital-check"><CheckboxField checked={wardFirst} onCheckedChange={setWardFirst} />Сначала принять на преграду</label>
      {wardFirst && <small>Для учёта сопротивлений используйте «По типам».</small>}
    </div>}
    <div className="vital-entry">
      <NumericField id="vital-amount" ref={input} inputMode="numeric" placeholder="0" value={amount} aria-invalid={!!error}
        onChange={e => { invalid(""); setAmount(e.target.value); }}
        onKeyDown={e => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (!e.repeat && !dead(c) && !waiting) submit("damage");
        }} />
      <ApplyButton intent="danger" disabled={dead(c) || !!waiting || dodge && (!visible || !!reactionBlocked)}
        onClick={() => submit("damage")}>{dodge ? "Применить " + Math.floor(n / 2) + " урона" : "Урон"}</ApplyButton>
      <ApplyButton intent="secondary" disabled={dead(c) || !!waiting} onClick={() => submit("heal")}>Лечение</ApplyButton>
      <ApplyButton intent="secondary" disabled={dead(c) || !!waiting} onClick={() => submit("temp")}>Врем.</ApplyButton>
    </div>
    {(!c.hp.current || canUseGrave(sheet, false)) && !dead(c) && <label className="vital-check"><CheckboxField checked={critical} onCheckedChange={crit} />Критическое попадание</label>}
    {error && <SystemMessage as="span" role="alert">{error}</SystemMessage>}
    <div className="vital-editor-top">
      <ApplyButton intent="secondary" disabled={dead(c) || !!waiting} onClick={() => apply("Полное лечение", x => { healCharacter(x, sheet, form?.max ?? max); })}>Полностью</ApplyButton>
      <HelpTrigger variant="ghost" onInfo={() => setExplain({ title: "Максимум хитов", calc: sheet.hpMax })}>{form ? "Максимум героя" : "Максимум"} {max} <SystemSymbol id="system:info-circle" size={17} /></HelpTrigger>
    </div>
    {!onTable && <Disclosure><DisclosureSummary>Срок временных хитов</DisclosureSummary>
      <label className="vital-hit-row">Особый срок, минут<NumericField inputMode="numeric" value={minutes} onValueChange={setMinutes} /></label>
      <small>Без особого срока действуют до продолжительного отдыха.</small>
    </Disclosure>}
    {waiting ? <SystemMessage as="p" role="status">Ожидаем ответ стола. При отказе сверьте хиты с мастером.</SystemMessage> : result && <SystemMessage as="p" role="status">{result}</SystemMessage>}
    {typed && <ByType c={c} sheet={sheet} dampen={dampen} onDampen={setDampen} onClose={() => { setTyped(false); setDampen(false); }} onDone={(value, summary, absorbed) => {
      setTyped(false);
      if (value || absorbed || dampen) damage(value, summary, undefined, absorbed);
      else { setAmount(""); show(summary + " · Хиты без изменений"); }
    }} />}
    {replace && <TempChoice c={c} amount={replace} seconds={Number(minutes) * 60} onClose={() => askReplace(undefined)}
      onChoose={yes => { if (yes) newTemp(replace); else { askReplace(undefined); setAmount(""); } }} />}
    {bastion && <MechanicCard kind="ability" mode="choose" open title="Защита от урона" onClose={() => { setBastion(undefined); setDampen(false); }}>
      <BastionChoice c={c} amount={bastion.n} onResult={(count, faces, after) => {
        if (c !== useStore.getState().chars[c.id]) return;
        const summary = [bastion.summary, "Бастион закона · " + faces.join(" + ") + " · урон " + bastion.n + " → " + after].filter(Boolean).join(" · ");
        // Spending the dice is final once rolled, even if another defense follows.
        update(c.id, x => { applyBastion(x, count); }, summary);
        setBastion(undefined);
        const next = useStore.getState().chars[c.id];
        if (next) damage(after, summary, undefined, bastion.absorbed, true, next);
      }} />
      <ApplyButton intent="secondary" onClick={() => {
        setBastion(undefined);
        damage(bastion.n, bastion.summary, undefined, bastion.absorbed, true);
      }}>Без бастиона · получить {bastion.n}</ApplyButton>
    </MechanicCard>}
    {decision && trial && <MechanicCard kind="action" mode="choose" open title="Хиты упадут до нуля" onClose={() => { decide(undefined); setDampen(false); }}>
      <p>{c.hp.current} → 0 · Урон {decision.n}</p>
      <div className="vital-stack">
        {!trial.instant && trial.base.current > 0 && !dodge && !dampen && canRescue(c, sheet) &&
          <EquipmentRescue c={c} sheet={sheet} onChoose={sacrifice => damage(decision.n, decision.summary, { sacrifice }, decision.absorbed)} />}
        {!trial.instant && trial.base.current > 0 && canUseGrave(sheet, critical) &&
          <GraveChoice c={c} sheet={sheet} amount={decision.n} onResolve={graveRoll => damage(decision.n, decision.summary, { graveRoll }, decision.absorbed)} />}
        {trial.samurai && !dodge && !dampen && <>
          <p>Потратьте реакцию и одно применение до продолжительного отдыха. Начнётся целый дополнительный ход.
            Если к его концу останется 0 хитов, вы потеряете сознание. При трёх провалах смерть наступает сразу.</p>
          <MechanicRow kind="ability" title="Стойкость перед смертью" label={`${ECO_ICON.reaction} Стойкость перед смертью`} art={"feature:"+STRENGTH}
            price={{kind:"all",prices:[{kind:"reaction",text:""},{kind:"resource",id:STRENGTH,c,sheet}]}}
            onTap={() => damage(decision.n,"Стойкость перед смертью",{samurai:true},decision.absorbed)}/>
        </>}
        {trial.rekindle && <>
          <p>Если дух в пределах 120 фт, после потери сознания вы встаёте с половиной хитов. Дух исчезает, концентрация прерывается.</p>
          <MechanicRow kind="ability" title="Огненное возрождение" label={"Огненное возрождение · "+Math.floor(max/2)+"/"+max}
            art={"feature:"+revival} effects={[{kind:"heal",formula:String(Math.floor(max/2))}]}
            price={{kind:"resource",id:revival,c,sheet}} onTap={() => damage(decision.n,"Огненное возрождение",{rekindle:true},decision.absorbed)}/>
        </>}
        {trial.sentinel && <MechanicRow kind="ability" title="Бессмертный страж" label="Бессмертный страж · оставить 1 хит"
          art={"feature:"+UNDYING} price={{kind:"resource",id:UNDYING,c,sheet}} detail="Оставить 1 хит"
          onTap={() => damage(decision.n,"Бессмертный страж",{sentinel:true},decision.absorbed)}/>}
        {trial.orc && <MechanicRow kind="ability" title="Непоколебимая стойкость" label="Непоколебимая стойкость · оставить 1 хит"
          art="feature:trait:relentless-endurance" price={{kind:"resource",id:"relentless-endurance",c,sheet}} detail="Оставить 1 хит"
          onTap={() => damage(decision.n,decision.summary,{endurance:true},decision.absorbed)}/>}
        {trial.dc && <MechanicRow kind="ability" art="feature:relentless-rage" title="Непреклонная ярость"
          label={"Непреклонная ярость · ТЕЛ, Сл "+trial.dc} detail={{kind:"save",ability:"ТЕЛ",dc:trial.dc}} onTap={() => {
          const dc = trial.dc!;
          rollCheck("Непреклонная ярость · ТЕЛ, Сл " + dc, sheet.saves.con.calc, {
            art: "feature:relentless-rage",
            verdict: total => total >= dc ? "Остаётся 1 хит" : "Хиты упали до нуля",
            context: { character: c, sheet, kind: "save", ability: "con" },
            onResult: result => damage(decision.n, decision.summary, { relentlessRoll: result.total }, decision.absorbed),
          });
        }}/>}
        <ApplyButton intent="secondary" onClick={() => damage(decision.n, decision.summary, {}, decision.absorbed)}>Принять урон</ApplyButton>
      </div>
    </MechanicCard>}
    {!!c.vitals?.events?.length && <Disclosure className="vital-history">
      <DisclosureSummary>История хитов и состояний</DisclosureSummary>
      <ol>{c.vitals.events.map((e, i) => <li key={i}><b>{e.label}</b><span>{e.changes.join(" · ")}</span></li>)}</ol>
    </Disclosure>}
    {node}
  </div>;
}

export function ClearTemp({ c }: { c: Character }) {
  const update = useStore(s => s.update);
  const table = useTable();
  return <IconButton className="vital-clear" aria-label="Убрать временные хиты" onClick={() => update(c.id, x => {
    if (table?.project) x.hp.temp = 0;
    else replaceTemp(x, 0);
  }, "Временные хиты закончились")}><SystemSymbol id="system:x" size={16}/></IconButton>;
}

export function TempChoice({ c, amount, seconds, onClose, onChoose }: {
  c: Character; amount: number; seconds?: number; onClose: () => void; onChoose: (replace: boolean) => void;
}) {
  const format = (sec?: number) => sec ? effectTime(sec) : "До продолжительного отдыха";
  return <MechanicCard kind="effect" mode="choose" open title="Временные хиты" onClose={onClose}>
    <p>Действует только один источник.</p>
    <div className="vital-stack">
      <ApplyButton intent="secondary" onClick={() => onChoose(false)}>
        Оставить {c.hp.temp}<small>{format(c.vitals?.tempSeconds)}</small>
      </ApplyButton>
      <ApplyButton onClick={() => onChoose(true)}>
        Заменить на {amount}<small>{format(seconds)}</small>
      </ApplyButton>
    </div>
  </MechanicCard>;
}
