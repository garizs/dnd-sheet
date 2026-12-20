import { SystemSymbol } from "./library/SystemSymbol";
import { SystemMessage } from "./library/Notice";
import { Disclosure, DisclosureSummary } from "./library/Disclosure";
import { CheckboxField, NumericField, SelectField } from "./library/Fields";
import { Button } from "./library/Button";
import { EquipmentRest } from "./profiles/equipmentRest";
import { rollEquipmentPlan } from "../rules/profiles/equipmentRest";
import { duration, wild } from "../rules/profiles/beast";
import { spendResources } from "../rules/resources";
import { divineState } from "../rules/profiles/divineState";
import { forgeItems } from "../rules/profiles/divineState";
import { useEffect, useRef, useState } from "react";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import { derive, type Sheet } from "../rules/derive";
import { formatMod, rollDie } from "../rules/dice";
import type { AttuneChoice } from "../rules/attune";
import {
  hitDieRoll, keepsBody, needsSleep, newGameDay, planRest, restingBody, projectRest, recoveries, restProblem, reviewDraft,
  slotsCost, spendHitDie, type RestPlan,
} from "../rules/rest";
import { getPreparation } from "../rules/spellPreparation";
import { activeEffects, advanceTime, effectTime } from "../rules/vitals";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";
import { Balance } from "./Cost";
import { RestAttune } from "./Attune";
import { MechanicCard, ApplyButton, EffectsPreview, Die, Facts, MechanicPrice } from "./library/Mechanics";
import { ChooseSlots, LongDice, RestChanges, ShortDice } from "./RestChoices";
import { RestPreparation } from "./tabs/SpellBook";
import "./Rest.css";

interface Props {
  c: Character; sheet: Sheet;
  kind: "short" | "long" | null;
  attune?: AttuneChoice | null;
  prepare?: boolean;
  onClose: () => void;
}
interface Result {
  before: Character;
  ended: string[];
  rolls: NonNullable<ReturnType<typeof spendDie>>[];
}
export function RestDialog(props: Props) {
  if (!props.kind) return null;
  return <RestContent key={props.c.id} {...props} />;
}

function spendDie(x: Character, die: number, song?: number) {
  const sheet = derive(x);
  const face = rollDie(die);
  const extra = song ? rollDie(song) : 0;
  const healed = spendHitDie(x, sheet, die, face, extra);
  if (healed == null) return;
  const label = "Кость Хитов · к" + die;
  const dice = `к${die} · ${face} ${formatMod(sheet.mods.con)} ТЕЛ` + (song ? ` + Песнь отдыха к${song} · ${extra}` : "");
  const faces = [{ d: die, v: face }, ...(song ? [{ d: song, v: extra }] : [])];
  const parts = [{ label: "к" + die, value: face }, { label: "ТЕЛ", value: sheet.mods.con }, ...(song ? [{ label: "Песнь отдыха", value: extra }] : [])];
  const formula = "к" + die + " " + formatMod(sheet.mods.con) + (song ? " + к" + song : "");
  const roll = hitDieRoll(face, sheet.mods.con, extra);
  const note = [roll.raw < 0 && "Кость Хитов даёт 0", roll.raw < 0 && extra && "Песнь отдыха +" + extra,
    roll.healing > healed && "Достигнут максимум хитов", "Восстановлено хитов · " + healed].filter(Boolean).join(" · ");
  return { label, dice, total:roll.total, faces, parts, effectKind:"heal" as const, formula, note };
}

function RestContent({ c, sheet, kind, attune, onClose, prepare }: Props) {
  const [d, set] = useState<RestPlan>(() => ({ ...planRest(c, sheet, kind ?? "short"), attune, prepare: prepare && kind === "long" ? c.spells : undefined }));
  const [result, show] = useState<Result>();
  const [review, warn] = useState("");
  const [time, timePanel] = useState(false);
  const [interrupted, interrupt] = useState(false);
  const [elapsed, setElapsed] = useState("60");
  const [extend, renew] = useState(false);
  const [newDay, changeDay] = useState(false);
  const original = useRef(c);
  const committed = useRef(false);
  const table = useTable();
  const onTable = !!table?.project;
  const update = useStore(s => s.update);
  const long = d.kind === "long";
  const title = long ? "Продолжительный отдых" : "Короткий отдых";
  const prep = getPreparation(c, sheet, d.prepare ?? c.spells);
  const unknown = activeEffects(c).some(e => e.remaining === undefined);
  const { next, ended, active, equipmentIssue } = projectRest(c, sheet, d);
  const forge = long && sheet.features.some(f => f.feature.id === "forge-blessing-of-the-forge");
  const blessing = forge && forgeItems(c).find(it => it.uid === d.forge);
  const blocked = onTable ? "Отдых подтверждает мастер. Стол передаст новые остатки, локальный возврат отключён."
    : restProblem(c, sheet, d) ?? equipmentIssue ?? (unknown && d.unknownEnds === undefined && !d.sleep ? "Сверьте неизвестный срок эффекта с мастером" : null);
  const after = derive(next);
  const bodyAfter = restingBody(c,sheet,d.kind,d.minutes,d.sleep);
  const available = recoveries(c, sheet);
  const monk = sheet.resources.some(r => r.id === "ki");
  const sleep = needsSleep(sheet);
  const label = long ? d.prepare ? "Завершить отдых и подготовить" : "Завершить продолжительный отдых"
    : d.firstDie ? "Завершить отдых и потратить к" + d.firstDie :
      slotsCost(d.slots) ? "Завершить отдых и восстановить" : "Завершить короткий отдых";

  useEffect(() => {
    if (original.current === c || committed.current) return;
    const old = original.current;
    original.current = c;
    if (old.updatedAt === c.updatedAt && old.hp.current === c.hp.current && JSON.stringify(old.slotsUsed) === JSON.stringify(c.slotsUsed)) return;
    const corrected = reviewDraft(c, sheet, d);
    if (JSON.stringify(old.spells) !== JSON.stringify(c.spells)) delete corrected.prepare;
    warn("Изменились условия отдыха. Сохранены доступные отметки. Сверьте выбор ещё раз.");
    set(corrected);
  }, [c, d, sheet]);

  function finish() {
    if (committed.current || blocked) return;
    if (review) { warn(""); return; }
    const now = useStore.getState().chars[c.id];
    if (now !== c || restProblem(now, derive(now), d)) {
      warn("Изменились условия отдыха. Сверьте остатки ещё раз.");
      return;
    }
    if (long && d.equipment?.bottles) {
      const final = projectRest(c, sheet, { ...d, equipment: rollEquipmentPlan(d.equipment) });
      if (final.equipmentIssue) { warn(final.equipmentIssue); return; }
      Object.assign(next, final.next);
    }
    if (long && sheet.features.some(f => f.feature.id === "stars-cosmic-omen")) divineState(next).omen = rollDie(6);
    committed.current = true;
    const rolled = !long && d.firstDie ? spendDie(next, d.firstDie, d.song) : undefined;
    update(c.id, x => {
      Object.assign(x, next);
      // Object.assign alone retains keys removed from the draft.
      delete x.turn;
      delete x.ready;
      delete x.pendingAttack;
      if (!next.pendingSpell) delete x.pendingSpell;
      if (!next.concentration) delete x.concentrationSlot;
    }, title);
    if (rolled) useStore.getState().pushRoll(rolled);
    show({ before: c, ended, rolls: rolled ? [rolled] : [] });
  }
  function another(die: number) {
    if (!result || c !== useStore.getState().chars[c.id]) return;
    const x = structuredClone(c);
    const rolled = spendDie(x, die, !result.rolls.length ? d.song : undefined);
    if (!rolled) return;
    update(c.id, cur => Object.assign(cur, x), rolled.label);
    useStore.getState().pushRoll(rolled);
    show({ ...result, rolls: [...result.rolls, rolled] });
  }

  if (result) return <MechanicCard open kind="resource" mode="result" title={title} onClose={onClose} className="rest-modal"
    footer={<Button variant="primary" onClick={onClose}>Готово</Button>}>
    <h3>Восстановлено</h3>
    <RestChanges c={result.before} sheet={derive(result.before)} next={c} after={sheet} long={long} final />
    {!long && <div className="rest-hp">
      {c.vitals?.form && result.before.vitals?.form && <div className="rest-between">
        <Facts items={[c.vitals.form.name,{kind:"duration",text:effectTime(c.vitals.form.remaining)}]}/>
        <Balance left={result.before.vitals.form.current} max={c.vitals.form.max} delta={c.vitals.form.current-result.before.vitals.form.current}/>
      </div>}
      <div className="rest-between"><span>{c.vitals?.form ? c.name : "Хиты"}</span>
        <Balance left={result.before.hp.current} max={sheet.hpMax.value} delta={c.vitals?.form ? undefined : c.hp.current-result.before.hp.current}/>
      </div>
    </div>}
    {result.rolls.map((line,i) => <div className="rest-roll" key={i}>
      <EffectsPreview mode="result" parts={[{kind:"heal", label:"Бросок", formula:line.formula,total:line.total,note:line.dice+" · "+line.note}]}/>
    </div>)}
    {d.attune && !long && <p>{d.attune.mode === "attune" ? "Предмет настроен" : "Настройка прекращена"}</p>}
    {long && c.profiles?.divine?.omen && <p>Космическое знамение · {c.profiles.divine.omen} · {c.profiles.divine.omen % 2 ? "Горе" : "Благо"}</p>}
    {blessing && <p>Благословение кузницы · {blessing.name} · {blessing.bonus}</p>}
    {long && d.prepare && <p>Подготовлено {prep.count}/{prep.limit} · {prep.minutes} мин</p>}
    {long && sheet.hitDice.map(h => <p key={h.die}>Кости Хитов <Die die={h.die}/> · <Balance left={h.total-h.used} max={h.total}/></p>)}
    {result.ended.length > 0 && <><h3>Завершилось</h3><p>{result.ended.join(" · ")}</p></>}
    {!long && !!c.hp.current && (c.vitals?.form ? c.vitals.form.current < c.vitals.form.max : c.hp.current < sheet.hpMax.value) &&
      sheet.hitDice.filter(h => h.used < h.total).map(h => <ApplyButton intent="secondary" key={h.die} className="rest-die" onClick={() => another(h.die)}>
        {result.rolls.length ? "Ещё кость" : "Восстановить хиты"}
        <EffectsPreview parts={[{kind:"heal",formula:"к" + h.die + " " + formatMod(sheet.mods.con)}]}/>
        <strong><Balance left={h.total-h.used} max={h.total}/></strong>
      </ApplyButton>)}
  </MechanicCard>;

  const switchMode = (mode: RestPlan["kind"]) => {
    if (mode !== d.kind) {
      set(planRest(c, sheet, mode));
      warn("");
    }
  };
  const edit = (fields: Partial<RestPlan>) => {
    const draft = { ...d, ...fields };
    if (keepsBody(c,d.kind,d.minutes,d.sleep) !== keepsBody(c,draft.kind,draft.minutes,draft.sleep)) {
      // A die belongs to the body that will spend it, even if both pools use the same size.
      delete draft.firstDie;
    }
    set(draft);
  };
  const elapsedValid = /^\d+$/.test(elapsed) && Number.isSafeInteger(+elapsed * 60) && (+elapsed > 0 || newDay);
  const form = c.vitals?.form;
  const expires = elapsedValid && form && +elapsed * 60 >= form.remaining;
  const extensions = expires ? 1 + Math.floor((+elapsed * 60 - form.remaining) / Math.max(1,duration(c))) : 0;
  const payable = duration(c) && sheet.resources.some(r => r.id === wild && (r.unlimited || r.max - r.used >= extensions));
  const advance = () => {
    if (onTable || !elapsedValid || c !== useStore.getState().chars[c.id]) return;
    update(c.id, x => {
      if (x.vitals?.form && expires && extend && payable && spendResources(x,sheet,{ [wild]:extensions })) {
        x.vitals.form.remaining += extensions * duration(x);
      }
      advanceTime(x, +elapsed * 60);
      if (newDay) newGameDay(x);
    }, interrupted ? "Отдых прерван" : "Игровое время");
    onClose();
  };

  return <MechanicCard open kind="resource" mode="choose" title="Отдых" onClose={onClose} className="rest-modal"
    footer={<div className="vital-stack">
      {long && d.prepare && <div className="rest-between"><b>Подготовлено {prep.count}/{prep.limit}</b><span>{prep.minutes} мин</span></div>}
      {(blocked || review) && <SystemMessage as="small" role="alert">{blocked || review}</SystemMessage>}
      <ApplyButton disabled={!!blocked} onClick={finish}>{review ? "Подтвердить пересмотр" : label}</ApplyButton>
    </div>}>
    <div className="rest-modes">
      <Button pressed={!long} onClick={() => switchMode("short")}><SystemSymbol id="system:coffee" size={17}/>Короткий</Button>
      <Button pressed={long} onClick={() => switchMode("long")}><SystemSymbol id="system:moon" size={17}/>Продолжительный</Button>
    </div>
    <p>{long ? sleep === 4 ? "Транс от 4 часов. Не чаще одного раза за 24 часа." : "От 8 часов. Не чаще одного раза за 24 часа."
      : "От 1 часа." + (available.some(r => !r.used) ? " Чтобы вернуть ячейки, выберите их перед завершением отдыха." : "")}</p>
    {!!ended.length && <p className="rest-warning"><SystemSymbol id="system:hourglass" size={18}/>За время отдыха закончится «{ended.join("», «")}».</p>}
    {active.map(e => <p key={e.id} className="rest-note">{e.featureName ?? catalogFor(c).spells[e.id]?.name ?? e.id} · останется {effectTime(e.remaining)}</p>)}
    {unknown && !d.sleep && <label className="rest-between">Решение мастера
      <SelectField value={d.unknownEnds === undefined ? "" : String(d.unknownEnds)} onChange={e => edit({ unknownEnds: e.target.value === "true" })}>
        <option value="" disabled>Срок</option><option value="true">Истечёт</option><option value="false">Сохранится</option>
      </SelectField></label>}
    {!long && <ChooseSlots c={c} sheet={sheet} d={d} set={set} />}
    {monk && <label className="rest-between">Медитация, мин
      <NumericField type="number" min={0} max={d.minutes} inputMode="numeric" value={d.meditation} onChange={e => edit({ meditation: Number(e.target.value) })} />
    </label>}
    {long && <>
      <label className="rest-check"><CheckboxField checked={d.fed} onChange={e => edit({ fed: e.target.checked })} />Были еда и питьё</label>
      {prep.sources.length > 0 && <div className="rest-book">
        <Button className="rest-die" expanded={!!d.prepare} onClick={() => edit({ prepare: d.prepare ? undefined : c.spells })}>
          <SystemSymbol id="system:book" size={19}/>Подготовка<strong>{prep.count}/{prep.limit} · {prep.minutes} мин</strong>
        </Button>
        {d.prepare && <RestPreparation c={c} sheet={sheet} spells={d.prepare} onChange={prepare => edit({ prepare })} />}
      </div>}
      <LongDice c={c} sheet={bodyAfter} d={d} set={set}/>
    </>}
    <EquipmentRest c={c} sheet={sheet} kind={d.kind} plan={d.equipment} setPlan={equipment => edit({ equipment })} />
    {forge && <div className="vital-stack">
      <SelectField label="Благословение кузницы" id="forge-item" value={d.forge ?? ""} onValueChange={forge => edit({ forge })}
        help={<>До смерти жреца или конца следующего продолжительного отдыха. КД {sheet.ac.value} → {after.ac.value}</>}>
        <option value="">Без благословения</option>
        {forgeItems(c).map(it => <option key={it.uid} value={it.uid} disabled={it.magical}>
          {it.name} · {it.magical ? "Магическая вещь" : it.bonus}
        </option>)}
      </SelectField>
    </div>}
    <RestChanges c={c} sheet={sheet} next={next} after={after} long={long}/>
    {!long && <>
      <ShortDice c={next} sheet={after} d={d} set={set} />
      <RestAttune c={c} sheet={sheet} choice={d.attune ?? null} onChange={attune => edit({ attune })} />
    </>}
    <Disclosure className="rest-clock">
      <DisclosureSummary><SystemSymbol id="system:clock" size={17}/>Игровое время · {effectTime(d.minutes * 60)}</DisclosureSummary>
      <label className="rest-between">Отдых, мин<NumericField type="number" min={0} value={d.minutes} onChange={e => edit({ minutes: Number(e.target.value) })} /></label>
      <label className="rest-between">{sleep === 4 ? "Транс" : "Сон"}, мин<NumericField type="number" min={0} value={d.sleep} onChange={e => edit({ sleep: Number(e.target.value) })} /></label>
      {!onTable && <div className="vital-stack">
        <Button variant="secondary" onClick={() => { interrupt(false); timePanel(true); }}>Учесть время без отдыха</Button>
        <Button variant="secondary" onClick={() => { interrupt(true); timePanel(true); }}>Отдых прерван</Button>
      </div>}
    </Disclosure>
    {time && <MechanicCard open kind="effect" mode="edit" title={interrupted ? "Отдых прерван" : "Игровое время"} onClose={() => timePanel(false)} className="rest-modal"
      footer={<ApplyButton disabled={!elapsedValid} onClick={advance}>Учесть время без отдыха</ApplyButton>}>
      <p>{interrupted ? "После срыва отдых нужно начать заново. " : ""}Учитывается только прошедшее время. Запасы и хиты не вернутся.</p>
      <label className="rest-between">Прошло минут<NumericField inputMode="numeric" value={elapsed} onValueChange={setElapsed} /></label>
      {expires && (payable ? <label className="rest-check"><CheckboxField checked={extend} onCheckedChange={renew} />
        Продлить облик «{form.name}» <MechanicPrice value={{kind:"resource",id:wild,n:extensions,c,sheet}}/>
      </label> : <p>«{form.name}» закончится. Для продления не хватает применений.</p>)}
      <label className="rest-check"><CheckboxField checked={newDay} onCheckedChange={changeDay} />Мастер подтвердил новый игровой день</label>
    </MechanicCard>}
  </MechanicCard>;
}
