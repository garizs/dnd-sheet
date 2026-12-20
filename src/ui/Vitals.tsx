import { SystemSymbol } from "./library/SystemSymbol";
import { Disclosure, DisclosureSummary } from "./library/Disclosure";
import { SystemMessage } from "./library/Notice";
import { CheckboxField, NumericField } from "./library/Fields";
import { Button } from "./library/Button";
import { type ReactNode, useEffect, useState } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { extraTurn } from "../rules/profiles/fighter";
import { deathRoll, isStable, setDeathMark, stabilize, resolveDeathSave } from "../rules/combat";
import { dead, effectTime, getSpellEffect, healCharacter, rageBeyondDeath } from "../rules/vitals";
import { formatMod, rollDie } from "../rules/dice";
import { CalcParts } from "./library/Dice";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";
import { fileForArt } from "../data/art";
import { Art } from "./Art";
import { useExplain } from "./common";
import { ApplyButton, Facts, MechanicCard, MechanicPrice } from "./library/Mechanics";
import { Balance } from "./Cost";
import { formBlocksMagic } from "../rules/spellAction";
import { ConditionsDialog } from "./Effects";
import { RestDialog } from "./Rest";
import { ClearTemp, damageEvent, VitalsEditor } from "./VitalsEditor";
import { rollCheck } from "./roll";
import "./Vitals.css";

interface Base { c: Character; sheet: Sheet }
interface Props extends Base {
  side?: ReactNode;
  onSpell?: (spellId: string) => void;
  onAct?: (key: string) => void;
}

export function requestDamageEditor(id: string, amount: number) {
  window.dispatchEvent(new CustomEvent(damageEvent, { detail: { id, amount } }));
}

export function requestUncannyDodge(id: string) {
  window.dispatchEvent(new CustomEvent(damageEvent, { detail: { id, amount: 0, dodge: true } }));
}

export function ArmorInfo({ c, sheet, onClose }: Base & { onClose: () => void }) {
  const shield = getSpellEffect(c, "shield")?.target === "self";
  const armor = getSpellEffect(c, "mage-armor");
  const mage = armor?.target === "self";
  const art = shield ? "spell:shield" : mage ? "spell:mage-armor" : undefined;
  const [attack, setAttack] = useState("");
  const [critical, setCritical] = useState(false);
  return <MechanicCard kind="stat" mode="read" open onClose={onClose} art={art}
    title={shield ? "Щит" : mage ? "Доспехи мага" : "Защита"}
    subtitle={shield ? "До начала вашего следующего хода" : mage ? effectTime(armor.remaining) : "Расчёт защиты"}
    footer={<Button variant="secondary" onClick={onClose}>Вернуться</Button>}>
    <div className="vital-calc">
      <h3>Класс доспеха <strong>{sheet.ac.value}</strong></h3>
      <CalcParts calc={sheet.ac}/>
    </div>
    {sheet.acNote && <p>{sheet.acNote}</p>}
    {shield && <p>Сравните с новым КД даже ту атаку, на которую ответили «Щитом». «Волшебная стрела» не наносит вам урона.</p>}
    <Disclosure className="vital-attack"><DisclosureSummary>Проверить попадание</DisclosureSummary>
      <label className="vital-hit-row">Итог атаки<NumericField value={attack} inputMode="numeric" onValueChange={setAttack} /></label>
      <label className="vital-check"><CheckboxField checked={critical} onCheckedChange={setCritical} />Натуральная 20</label>
      {(/^\d+$/.test(attack) || critical) && <b>{critical ? "Критическое попадание" : +attack < sheet.ac.value ? "Промах" : "Попадание"}</b>}
      <p>Натуральная 1 всегда означает промах.</p>
    </Disclosure>
  </MechanicCard>;
}

function DeathPanel({ c, sheet }: Base) {
  const update = useStore(s => s.update);
  const table = useTable();
  const fallen = dead(c);
  const stable = isStable(c);
  const raging = rageBeyondDeath(c);
  const rolled = c.vitals?.deathRolled && !table?.project;
  const roll = () => {
    let face = 0;
    const verdict = (total: number) => face === 1 ? "Два провала" : face === 20 ? "Возвращён 1 хит" : total >= 10 ? "Успех" : "Провал";
    const resolve = (total: number, adjusted = false) => {
      if (!face) return;
      update(c.id, x => {
        if (table?.project) resolveDeathSave(x, face, total);
        else {
          // A bonus changes the result of the same d20 without adding a second save.
          if (adjusted && x.vitals?.deathRolled && x.hp.current === 0) {
            x.deathSaves = { ...c.deathSaves };
            delete x.vitals.deathRolled;
          }
          deathRoll(x, face, total);
        }
      }, `${verdict(total)} · к20 = ${face} · итого ${total}`);
    };
    rollCheck("Спасбросок от смерти", sheet.deathSave, {
      purpose: "death",
      context: { character: c, sheet, kind: "save" },
      art: "die:D20",
      note: "От 10 — успех. Натуральная 1 даёт два провала, 20 возвращает 1 хит.",
      describe: verdict,
      onAdjust: total => resolve(total, true),
      onResult: result => {
        face = result.kept;
        resolve(result.total);
        useStore.setState(s => s.lastRoll ? { lastRoll: { ...s.lastRoll, verdict: verdict(result.total) },
          history: s.history.map(h => h.id === s.lastRoll!.id ? { ...h, verdict: verdict(result.total) } : h) } : {});
      },
    });
  };
  const state = fallen ? "Погиб" : extraTurn(c) ? "В сознании · Стойкость перед смертью" : stable ? "Стабилен" : raging ?
    c.deathSaves.fail >= 3 ? "Смерть отложена до конца ярости" : "В сознании · Ярость" : "Без сознания";
  const seconds = c.vitals?.stableSeconds;
  return <div className="vital-death">
    <SystemMessage as="b" role="status">{state}</SystemMessage>
    {(["ok", "fail"] as const).map(key => {
      const label = key === "ok" ? "Успехи" : "Провалы";
      const value = c.deathSaves[key];
      return <div key={key} className={"vital-marks " + key}>
        <span>{label}</span>
        {[1, 2, 3].map(i => <Button key={i} aria-label={label + " · " + i} pressed={value >= i} disabled={c.exhaustion === 6}
          onClick={() => update(c.id, x => setDeathMark(x, key, value === i ? i - 1 : i), "Исправление · " + label)}>
          <span />
        </Button>)}
      </div>;
    })}
    {!fallen && <div className="vital-stack">
      <ApplyButton aria-label="Спасбросок от смерти к20" price={{kind:"die",die:20}} onClick={roll} disabled={stable || rolled || c.deathSaves.fail >= 3}>
        Спасбросок от смерти
      </ApplyButton>
      {rolled && !stable && <small>Следующая проверка в начале вашего хода</small>}
      {!stable && <ApplyButton intent="secondary" disabled={c.deathSaves.fail >= 3}
        onClick={() => update(c.id, stabilize, "Стабилизация")}>Стабилизировать</ApplyButton>}
      {stable && !table?.project && (seconds === undefined ?
        <ApplyButton intent="secondary" aria-label="Когда вернётся 1 хит · к4 ч" price={{kind:"die",die:4,text:"к4 ч"}} onClick={() => {
          const face = rollDie(4);
          update(c.id, x => { (x.vitals ??= {}).stableSeconds = face * 3600; }, "Стабилизация");
          useStore.getState().pushRoll({ label: "До возвращения 1 хита · часов", dice: "к4", total: face, faces: [{ d: 4, v: face }], parts: [{ label: "к4", value: face }] });
        }}>Когда вернётся 1 хит</ApplyButton> :
        <ApplyButton intent="secondary" disabled={!!seconds} onClick={() => update(c.id, x => { healCharacter(x, sheet, 1); }, "Возвращён 1 хит")}>
          {seconds ? "До восстановления · " + effectTime(seconds) : "Подтвердить возвращение 1 хита"}
        </ApplyButton>)}
    </div>}
  </div>;
}

export function Vitals({ c, sheet, side, onSpell, onAct }: Props) {
  const [open, view] = useState<"conditions" | "armor" | "rest">();
  const [editor, setEditor] = useState(false);
  const [incoming, setIncoming] = useState<{ amount: number; dodge?: boolean }>();
  const { setExplain, node } = useExplain();
  const table = useTable();
  const initiative = () => {
    if (table?.focusInitiative) table.focusInitiative();
    else rollCheck("Инициатива", sheet.initiative, { initiative: true, context: { character: c, sheet, kind: "check", ability: "dex" } });
  };
  const explainInitiative = () => setExplain({ title: "Инициатива", calc: sheet.initiative, signed: true });
  useEffect(() => {
    const listener = (evt: Event) => {
      const detail = (evt as CustomEvent<{ id: string; amount: number }>).detail;
      if (detail.id !== c.id) return;
      setIncoming(detail);
      setEditor(true);
    };
    window.addEventListener(damageEvent, listener);
    return () => window.removeEventListener(damageEvent, listener);
  }, [c.id]);
  const form = c.vitals?.form;
  const max = form?.max ?? sheet.hpMax.value;
  const hp = Math.min(form?.current ?? c.hp.current, max);
  const affected = !!(getSpellEffect(c, "shield") || getSpellEffect(c, "mage-armor")?.target === "self");
  const close = () => view(undefined);
  return <>
    <div className="vital-actions">
      <Button className="vital-initiative" onClick={initiative} onLongPress={explainInitiative}>
        {table?.focusInitiative ? "К инициативе" : "Инициатива"}<b><MechanicPrice value={{kind:"die",die:20,text:"к20 "+formatMod(sheet.initiative.value)}}/></b>
      </Button>
      <Button onClick={() => view("conditions")}>Состояния</Button>
      <Button onClick={() => view("rest")}>Отдых</Button>
    </div>
    <div className="vital-panel" id="combat-hp" tabIndex={-1}>
      <div className="vital-overview">
        <div className="vital-health">
          <Button className="vital-hp" aria-label={`Хиты ${hp} из ${max}`} expanded={editor}
            onClick={() => { setIncoming(undefined); setEditor(!editor); }}>
            <SystemSymbol id="system:heart" size={17}/><Balance left={hp} max={max}/>
          </Button>
          <Button className="vital-ac" data-magic={affected} aria-label={"КД " + sheet.ac.value} onClick={() => view("armor")}>
            <SystemSymbol id="system:shield" size={16}/>КД {sheet.ac.value} <SystemSymbol id="system:chevron-down" size={14}/>
          </Button>
          <span className="vital-bar" aria-hidden><i style={{ width: Math.max(0, Math.min(100, max ? 100 * hp / max : 0)) + "%" }} /></span>
        </div>
        {form ? <div className="vital-side vital-beast">
          {form.id && fileForArt("beast:" + form.id) && <Art art={"beast:" + form.id} size={42} />}
          <span><strong>{form.name}</strong><small><Facts items={{kind:"duration",text:"До "+effectTime(form.remaining)}}/></small>
          <small>{c.name} <Balance left={c.hp.current} max={sheet.hpMax.value}/></small>
          {formBlocksMagic(c,sheet) && <small className="vital-form-blocked">Заклинания недоступны</small>}</span>
        </div> : side && <div className="vital-side">{side}</div>}
      </div>
      {c.hp.temp > 0 && <div className="vital-extra">
        {c.hp.temp > 0 && <><span>+{c.hp.temp} врем.{c.vitals?.tempSeconds ? " · " + effectTime(c.vitals.tempSeconds) : ""}</span><ClearTemp c={c} /></>}
      </div>}
      {!hp && <DeathPanel c={c} sheet={sheet} />}
      {editor && <VitalsEditor c={c} sheet={sheet} incoming={incoming} onSpell={onSpell} onAct={onAct} explainSave={setExplain} />}
    </div>
    {open === "armor" && <ArmorInfo c={c} sheet={sheet} onClose={close} />}
    {open === "conditions" && <ConditionsDialog c={c} sheet={sheet} onClose={close} />}
    <RestDialog c={c} sheet={sheet} kind={open === "rest" ? "short" : null} onClose={close} />
    {node}
  </>;
}
