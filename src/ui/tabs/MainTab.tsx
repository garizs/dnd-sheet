import { displayProficiencies } from "../../rules/displayProficiencies";
import { blockedTurn } from "../../rules/vitals";
import { useId, useRef, useState, type ReactNode } from "react";
import { Info, Languages, Shield, Swords, Wrench } from "lucide-react";
import type { Character } from "../../rules/character";
import { abilityShort, type Calc, type ProfLevel, type Sheet } from "../../rules/derive";
import { ABILITIES, type Ability } from "../../rules/types";
import { catalogFor } from "../../data/personal";
import { formatMod } from "../../rules/dice";
import { Breakdown, Hint, Sheet as Modal, RulesText, usePress } from "../common";
import { Art } from "../Art";
import { rollCheck } from "../roll";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { ConditionsSummary } from "../Effects";
import { ArmorInfo } from "../Vitals";
import { TrackingCheck } from "../profiles/ranger";
import { ToolChecks } from "../profiles/artificer";
import { requestFeature } from "../featureFocus";
import { passiveCheck, questionTarget, skillOrder, type PassiveId } from "./MainTab.model";
import "./MainTab.css";

const FULL: Record<Ability, string> = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };
const SPEEDS: Record<string, string> = { fly: "Полёт", swim: "Плавание", climb: "Лазание", burrow: "Копание" };
const PROF = { none: "Без владения", half: "Половина", prof: "Владение", expert: "Компетентность" };
const PASSIVE = { perception: "Внимательность", insight: "Проницательность", investigation: "Анализ" };
const PASSIVE_IDS = Object.keys(PASSIVE) as PassiveId[];
const proficiencySections = [
  ["languages", "Языки", Languages], ["weapons", "Оружие", Swords],
  ["armor", "Доспехи", Shield], ["tools", "Инструменты", Wrench],
] as const;
type MainProps = {
  c: Character;
  sheet: Sheet;
  onEdit: () => void;
  onFeatures: () => void;
  onMagic: () => void;
};

function InfoButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button className="main-info" aria-label={"Разбор · " + label} onClick={onClick} type="button">
    <Info size={17} aria-hidden />
  </button>;
}

type Press = { label: string; tap: () => void; info: () => void };
function StatTile({ label, value, sub, tap, info, magic }: Press & { value: string; sub?: string; magic?: string }) {
  const press = usePress(tap, info);
  return (
    <button type="button" className={"main-stat" + (magic ? " caster" : "")} {...press}>
      <span className="main-stat-label">{label}</span>
      <b>{value}</b>
      {sub && <span>{sub}</span>}
      {magic && <span className="main-visually-hidden">{magic}</span>}
    </button>
  );
}

function Dot({ prof }: { prof: ProfLevel }) {
  return <span aria-hidden className={"main-dot " + prof} />;
}

function RowRoll({ label, value, tap, info, prof, note }: Press & { value: number; prof: ProfLevel; note?: string }) {
  const press = usePress(tap, info);
  return (
    <div className="main-row">
      <button type="button" className="li tap main-check" {...press}>
        <Dot prof={prof} />
        <span>{label}{note && <small className="main-roll-note">{note}</small>}</span>
        <b>{formatMod(value)}</b>
        <span className="main-visually-hidden">{PROF[prof]}</span>
      </button>
      <InfoButton label={label} onClick={info} />
    </div>
  );
}

function Questions({ c, sheet, onEdit, onFeatures, onMagic }: MainProps) {
  const table = useTable();
  const todo = sheet.warnings.filter(w => w.level === "info");
  if (!todo.length) return null;
  return <details className="main-panel main-questions">
    <summary>Нужно доделать · {todo.length}</summary>
    {todo.map(({ text }, i) => {
      const to = questionTarget(text, sheet);
      return <div key={i}>
        <span>{text}</span>
        {to.type === "magic" ? <button type="button" className="small" onClick={onMagic}>Магия</button>
          : to.type === "feature" ? <button type="button" className="small" onClick={() => {
            requestFeature(to.id);
            onFeatures();
          }}>Умения</button>
            : (c.supplement || table?.project) ? <small>Измените личный лист и снова возьмите героя на игру.</small>
              : <button type="button" className="small" onClick={onEdit}>Редактор</button>}
      </div>;
    })}
  </details>;
}

function PassiveDetails({ c, sheet, id }: { c: Character; sheet: Sheet; id: PassiveId }) {
  const [adv, setAdv] = useState(false);
  const [dis, setDis] = useState(false);
  const { result, cancelled, reasons } = passiveCheck(c, sheet, id, adv, dis);
  return <>
    <div aria-live="polite"><Breakdown calc={result} /></div>
    {reasons.map(r => <p key={r}>{r}</p>)}
    <p className="faint">Уточните обстоятельства у Мастера. Расчёт действует только в этом окне и не меняет следующий бросок к20.</p>
    <div className="main-circumstances">
      <label><input type="checkbox" checked={adv} onChange={e => setAdv(e.target.checked)} /> Преимущество +5</label>
      <label><input type="checkbox" checked={dis} onChange={e => setDis(e.target.checked)} /> Помеха −5</label>
    </div>
    {cancelled && <p>Преимущество и помеха отменяют друг друга.</p>}
  </>;
}

type Explanation = { title: string; body: ReactNode };

export function MainTab(props: MainProps) {
  const { c, sheet } = props;
  const table = useTable();
  const skills = catalogFor(c).ref.skills;
  const visible = displayProficiencies(catalogFor(c), sheet);
  const seenTap = useStore(s => s.seenHints["tap-roll"]);
  const [details, setDetails] = useState<Explanation>();
  const [abilityMenu, setAbilityMenu] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [visibleDanger, setVisibleDanger] = useState(false);
  const dangerSense = sheet.features.some(({feature}) => feature.id === "danger-sense");
  const dangerBlock = dangerSense && (blockedTurn(c) || (c.conditions.includes("blinded") ? "Ослепление" :
    c.conditions.includes("deafened") ? "Глухота" : null));
  const advantage = (a: Ability) => a === "str" && sheet.rageDamage ? "Преимущество · Ярость" : undefined;
  const [strong, setStrong] = useState(true);
  // Freeze order for this visit. Live equipment/effect updates still refresh the numbers.
  const [order] = useState(() => skillOrder(sheet));
  const skillsTitle = useRef<HTMLHeadingElement>(null);
  const passiveTitle = useRef<HTMLHeadingElement>(null);
  const profTitle = useRef<HTMLHeadingElement>(null);
  const skillNames = useId();
  const legend = (["prof", "half", "expert"] as const).filter(p => skills.some(s => sheet.skills[s.id]?.prof === p));
  const sources = (a: Ability) => sheet.casting.filter(k => k.ability === a).map(k => k.className).join(", ");
  const statDetails = (a: Ability) => setDetails({
    title: FULL[a],
    body: <>
      <Breakdown calc={sheet.scores[a]} totalLabel="Значение" />
      <p>Модификатор {formatMod(sheet.mods[a])}. Из значения вычесть 10, разделить на 2 и округлить вниз.</p>
      {sources(a) && <p>Характеристика магии · {sources(a)}</p>}
      <Breakdown calc={sheet.checkBonus[a]} signed totalLabel="Проверка" />
      {advantage(a) && <p>{advantage(a)}</p>}
    </>,
  });
  const explain = (title: string, value: Calc, signed = false, note?: ReactNode) => setDetails({
    title, body: <><Breakdown calc={value} signed />{note}</>,
  });
  const initiativeInfo = () => explain("Инициатива", sheet.initiative, true);
  const initiative = table?.focusInitiative ?? (() => rollCheck("Инициатива", sheet.initiative, {
    initiative: true,
    context: { character: c, sheet, kind: "check", ability: "dex" }, onInfo: initiativeInfo,
  }));
  const monk = c.classes.find(k => k.classId === "monk")?.level ?? 0;
  const [armor, setArmor] = useState(false);
  const armorInfo = () => setArmor(true);
  const otherSpeeds = Object.entries(sheet.otherSpeeds).map(([key, n]) => (SPEEDS[key] ?? key) + " " + n + " фт").join(" · ");
  const speedInfo = () => explain("Скорость · фт", sheet.speed, false, <>
    {otherSpeeds && <p>{otherSpeeds}</p>}
    {monk >= 9 && <p>В свой ход можно двигаться по вертикальным поверхностям и жидкости, не падая во время движения.</p>}
  </>);
  const proficiencyInfo = () => explain("Бонус мастерства", sheet.prof, true);
  const jump = (target: HTMLElement | null) => {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  };
  return (
    <div className="main-tab">
      <Hint id="tap-roll">Тап бросает, удержание объясняет. Нажмите на характеристику, спасбросок или навык, чтобы бросить к20 со всеми бонусами.</Hint>
      {seenTap && <Hint id="roll-mode">Режим следующего к20 меняется вверху. Преимущество и помеха отменяют друг друга. После броска режим сбрасывается.</Hint>}
      <Questions {...props} />
      <nav className="main-jump" aria-label="Разделы листа">
        <button type="button" onClick={() => jump(skillsTitle.current)}>Навыки</button>
        <button type="button" onClick={() => jump(passiveTitle.current)}>Пассивные</button>
        <button type="button" onClick={() => jump(profTitle.current)}>Владения и языки</button>
      </nav>

      <div className="main-overview">
        <StatTile label="КД" value={String(sheet.ac.value)} tap={armorInfo} info={armorInfo} />
        <div className="main-initiative">
          <StatTile label="Инициатива" value={formatMod(sheet.initiative.value)} tap={initiative} info={initiativeInfo} />
          <InfoButton label="Инициатива" onClick={initiativeInfo} />
        </div>
        <StatTile label="Скорость" value={String(sheet.speed.value)} tap={speedInfo} info={speedInfo} />
        <StatTile label="Мастерство" value={formatMod(sheet.prof.value)} tap={proficiencyInfo} info={proficiencyInfo} />
      </div>
      {otherSpeeds && <button className="secondary main-extra-speeds" onClick={speedInfo}>{otherSpeeds}</button>}
      <ConditionsSummary c={c} sheet={sheet} />
      {armor && <ArmorInfo c={c} sheet={sheet} onClose={() => setArmor(false)} />}
      {sheet.warnings.filter(w => w.level === "warn").map((w, i) => <div key={i} className="warn-box">{w.text}</div>)}

      <section className="main-panel">
        <div className="main-head">
          <h2>Характеристики</h2>
          <InfoButton label="Характеристики" onClick={() => setAbilityMenu(true)} />
        </div>
        <div className="main-abilities">
          {ABILITIES.map(a => <StatTile key={a} label={abilityShort(a)}
            value={formatMod(sheet.mods[a])} sub={String(sheet.scores[a].value)}
            magic={sources(a) ? "Магия · " + sources(a) : undefined}
            tap={() => rollCheck("Проверка: " + FULL[a], sheet.checkBonus[a], {
              context: { character: c, sheet, kind: "check", ability: a }, onInfo: () => statDetails(a),
            })} info={() => statDetails(a)} />)}
        </div>
        {advantage("str") && <div className="main-roll-note">СИЛ · {advantage("str")}</div>}
      </section>

      <section className="main-panel">
        <h2>Спасброски</h2>
        {ABILITIES.map(a => {
          const save = sheet.saves[a];
          const title = "Спасбросок: " + FULL[a];
          const danger = a === "dex" && dangerSense;
          const info = () => explain(title, save.calc, true, <>
            {advantage(a) && <p>{advantage(a)}</p>}
            {danger && <p>Чувство опасности даёт преимущество против видимого эффекта. Ослепление, глухота или недееспособность исключают его.</p>}
          </>);
          const row = <RowRoll key={a} prof={save.prof ? "prof" : "none"} label={FULL[a]} value={save.calc.value} note={advantage(a)}
            tap={() => rollCheck(title, save.calc, {
              context: { character: c, sheet, kind: "save", ability: a }, onInfo: info,
              advantage: danger && visibleDanger && !dangerBlock ? "Чувство опасности" : undefined,
              onResult: danger ? () => setVisibleDanger(false) : undefined,
            })} info={info} />;
          if (!danger) return row;
          return <div key={a}>{row}
            <label className="main-danger-sense">
              <input type="checkbox" disabled={!!dangerBlock} checked={visibleDanger && !dangerBlock}
                onChange={e => setVisibleDanger(e.target.checked)} />
              <Art art="feature:danger-sense" size={24} />
              <span>Вижу угрозу<small>Чувство опасности · {dangerBlock || "преимущество на спасбросок ЛОВ"}</small></span>
            </label>
          </div>;
        })}
        <p className="main-help">Спасброски от смерти — на вкладке «Бой»</p>
      </section>

      <section className="main-panel" aria-labelledby={skillNames}>
        <div className="main-head">
          <h2 ref={skillsTitle} id={skillNames} tabIndex={-1}>Навыки</h2>
          <select aria-label="Порядок навыков" value={strong ? "strong" : "sheet"} onChange={e => setStrong(e.target.value === "strong")}>
            <option value="strong">Сильные первыми</option>
            <option value="sheet">Как в листе</option>
          </select>
        </div>
        {legend.length > 0 && <div className="main-legend">{legend.map(p => <span key={p}><Dot prof={p} />{PROF[p]}</span>)}</div>}
        {(strong ? order : ABILITIES).map(a => {
          const group = skills.filter(s => sheet.skills[s.id]?.ability === a).sort((x, y) => x.name.localeCompare(y.name, "ru"));
          return group.length ? <div className="main-skill-group" key={a}>
            <h3>{FULL[a]}</h3>
            {a === "dex" && sheet.warnings.filter(w => w.level === "note").map(w => <p key={w.text} className="tip">{w.text}</p>)}
            {group.map(s => {
              const sk = sheet.skills[s.id];
              const info = () => explain(s.name, sk.calc, true, <RulesText paras={s.desc} />);
              return <RowRoll key={s.id} prof={sk.prof} label={s.name} value={sk.calc.value} info={info} note={advantage(a)}
                tap={() => s.id === "survival" && c.classes.some(k => k.classId === "ranger")
                  ? setTracking(true)
                  : rollCheck(s.name + " (" + abilityShort(a) + ")", sk.calc, {
                  context: { character: c, sheet, kind: "check", ability: a, skillId: s.id }, onInfo: info,
                })} />;
            })}
          </div> : null;
        })}
      </section>

      <section className="main-panel">
        <h2 ref={passiveTitle} tabIndex={-1}>Пассивные значения</h2>
        {PASSIVE_IDS.map(id => (
          <button type="button" className="main-passive" key={id} onClick={() => setDetails({
            title: "Пассивная проверка · " + PASSIVE[id], body: <PassiveDetails id={id} c={c} sheet={sheet} />,
          })}>
            <span>{PASSIVE[id]}</span>
            <b>{passiveCheck(c, sheet, id).result.value}</b>
          </button>
        ))}
        {sheet.senses.map(s => <div className="main-sense" key={s.name}><span>{s.name}</span><b>{s.range} фт</b></div>)}
        <p className="main-help">10 + бонус проверки. Мастер сравнивает с ним Сл, когда вы не бросаете кубы.</p>
      </section>

      <section className="main-panel">
        <h2 ref={profTitle} tabIndex={-1}>Владения и языки</h2>
        {proficiencySections.map(([id, name, Icon]) => {
          const items = visible[id];
          return <section key={id} className="main-proficiencies">
            <Icon size={18} aria-hidden />
            <h3>{name}</h3>
            {items.length ? <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul> : <span>Нет</span>}
            {id === "tools" && <ToolChecks c={c} sheet={sheet} />}
            {id === "languages" && monk >= 13 && <p className="main-help">Вы понимаете все устные языки. Любое существо, понимающее хотя бы один язык, понимает вашу речь.</p>}
          </section>;
        })}
      </section>

      {tracking && <TrackingCheck c={c} sheet={sheet} onClose={() => setTracking(false)} />}
      <Modal open={abilityMenu} onClose={() => setAbilityMenu(false)} title="Расчёт характеристик">
        {ABILITIES.map(a => <button key={a} type="button" className="main-passive" onClick={() => statDetails(a)}>
          <span>{FULL[a]}</span><b>{formatMod(sheet.mods[a])}</b>
        </button>)}
      </Modal>
      <Modal open={!!details} onClose={() => setDetails(undefined)} title={details?.title}>
        {details?.body}
      </Modal>
    </div>
  );
}

export { calc } from "../../rules/derive";
