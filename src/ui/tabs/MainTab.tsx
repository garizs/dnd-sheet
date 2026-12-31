import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { CheckboxField, SelectField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { displayProficiencies } from "../../rules/displayProficiencies";
import { blockedTurn } from "../../rules/vitals";
import { useId, useRef, useState, type ReactNode } from "react";
import { checkSources } from "@garizs/dnd-core/engine/heroRead";
import type { Character } from "../../rules/character";
import { abilityShort, type Calc, type Sheet } from "../../rules/derive";
import { ABILITIES, type Ability } from "../../rules/types";
import { catalogFor } from "../../data/personal";
import { formatMod } from "../../rules/dice";
import { Facts, MechanicCard } from "@garizs/dnd-ui/Mechanics";
import { SectionNav } from "@garizs/dnd-ui/Navigation";
import { Breakdown, Hint, RulesText } from "../common";
import { InfoButton, CheckRow, PassiveScore, ProficiencyMark, StatScore } from "@garizs/dnd-ui/StatScore";
import { russian } from "@garizs/dnd-ui/labels";
import { Art } from "@garizs/dnd-ui/Art";
import { rollCheck } from "../roll";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { CallRest } from "../Rest";
import { ConditionsSummary } from "../Effects";
import { ArmorInfo } from "../Vitals";
import { TrackingCheck } from "../profiles/ranger";
import { ToolChecks } from "../profiles/artificer";
import { requestFeature } from "../featureFocus";
import { passiveCheck, questionTarget, skillOrder, type PassiveId } from "./MainTab.model";
import "./MainTab.css";

const FULL: Record<Ability, string> = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };
const SPEEDS: Record<string, string> = { fly: "Полёт", swim: "Плавание", climb: "Лазание", burrow: "Копание" };
const PASSIVE = { perception: "Внимательность", insight: "Проницательность", investigation: "Анализ" };
const PASSIVE_IDS = Object.keys(PASSIVE) as PassiveId[];
const proficiencySections = [
  ["languages", "Языки", "system:lucide-languages"], ["weapons", "Оружие", "system:lucide-swords"],
  ["armor", "Доспехи", "system:lucide-shield"], ["tools", "Инструменты", "system:lucide-wrench"],
] as const;
type MainProps = {
  c: Character;
  sheet: Sheet;
  onEdit: () => void;
  onFeatures: () => void;
  onMagic: () => void;
};

function Questions({ sheet, onEdit, onFeatures, onMagic }: MainProps) {
  const todo = sheet.warnings.filter(w => w.level === "info");
  if (!todo.length) return null;
  return <Disclosure className="main-panel main-questions">
    <DisclosureSummary>Нужно доделать · {todo.length}</DisclosureSummary>
    {todo.map(({ text }, i) => {
      const to = questionTarget(text, sheet);
      return <div key={i}>
        <span>{text}</span>
        {to.type === "magic" ? <Button type="button" className="small" onClick={onMagic}>Магия</Button>
          : to.type === "feature" ? <Button type="button" className="small" onClick={() => {
            requestFeature(to.id);
            onFeatures();
          }}>Умения</Button>
            : <Button type="button" className="small" onClick={onEdit}>Редактор</Button>}
      </div>;
    })}
  </Disclosure>;
}

function PassiveDetails({ c, sheet, id }: { c: Character; sheet: Sheet; id: PassiveId }) {
  const [adv, setAdv] = useState(false);
  const [dis, setDis] = useState(false);
  const { result, cancelled, reasons } = passiveCheck(c, sheet, id, adv, dis);
  return <>
    <SystemMessage liveOnly aria-live="polite"><Breakdown calc={result} /></SystemMessage>
    {reasons.map(r => <p key={r}>{r}</p>)}
    <p className="faint">Уточните обстоятельства у Мастера. Расчёт действует только в этом окне и не меняет следующий бросок к20.</p>
    <div className="main-circumstances">
      <label><CheckboxField checked={adv} onCheckedChange={setAdv} /> Преимущество +5</label>
      <label><CheckboxField checked={dis} onCheckedChange={setDis} /> Помеха −5</label>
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
  const advantage = (a: Ability) => checkSources({ sheet, kind: "check", ability: a }).adv.join(" · ") || undefined;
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
  return (
    <div className="main-tab">
      <Questions {...props} />
      <SectionNav className="main-jump" label="Разделы листа" items={[
        {id:"skills", label:"Навыки", target:skillsTitle},
        {id:"passive", label:"Пассивные", target:passiveTitle},
        {id:"proficiency", label:"Владения и языки", target:profTitle},
      ]}/>

      <div className="main-overview">
        <StatScore label="КД" value={sheet.ac.value} onTap={armorInfo} onInfo={armorInfo} />
        <div className="main-initiative">
          <StatScore label="Инициатива" value={sheet.initiative.value} signed onTap={initiative} onInfo={initiativeInfo} />
          <InfoButton label="Инициатива" onClick={initiativeInfo} />
        </div>
        <StatScore label="Скорость" value={sheet.speed.value} onTap={speedInfo} onInfo={speedInfo} />
        <StatScore label="Мастерство" value={sheet.prof.value} signed onTap={proficiencyInfo} onInfo={proficiencyInfo} />
      </div>
      {otherSpeeds && <Button variant="secondary" className="main-extra-speeds" onClick={speedInfo}><Facts items={{kind:"speed",text:otherSpeeds}}/></Button>}
      <CallRest c={c} sheet={sheet} className="main-rest"/>
      <ConditionsSummary c={c} sheet={sheet} />
      {armor && <ArmorInfo c={c} sheet={sheet} onClose={() => setArmor(false)} />}
      {sheet.warnings.filter(w => w.level === "warn").map((w, i) => <div key={i} className="warn-box">{w.text}</div>)}

      <section className="main-panel">
        <div className="main-head">
          <h2>Характеристики</h2>
          <InfoButton label="Характеристики" onClick={() => setAbilityMenu(true)} />
        </div>
        <div className="main-abilities">
          {ABILITIES.map(a => <StatScore key={a} label={abilityShort(a)}
            value={sheet.mods[a]} signed base={sheet.scores[a].value}
            source={sources(a)}
            onTap={() => rollCheck("Проверка: " + FULL[a], sheet.checkBonus[a], {
              context: { character: c, sheet, kind: "check", ability: a }, onInfo: () => statDetails(a),
            })} onInfo={() => statDetails(a)} />)}
        </div>
        {advantage("str") && <div className="main-roll-note">СИЛ · {advantage("str")}</div>}
      </section>

      <Hint id="tap-roll">Касание бросает к20 с бонусами. Удержание показывает расчёт.</Hint>
      {seenTap && <Hint id="roll-mode">Режим к20 вверху действует на один бросок. Преимущество и помеха отменяют друг друга.</Hint>}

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
          const row = <CheckRow key={a} prof={save.prof ? "prof" : "none"} label={FULL[a]} value={save.calc.value} note={advantage(a)}
            onTap={() => rollCheck(title, save.calc, {
              context: { character: c, sheet, kind: "save", ability: a }, onInfo: info,
              advantage: danger && visibleDanger && !dangerBlock ? "Чувство опасности" : undefined,
              onResult: danger ? () => setVisibleDanger(false) : undefined,
            })} onInfo={info} />;
          if (!danger) return row;
          return <div key={a}>{row}
            <label className="main-danger-sense">
              <CheckboxField disabled={!!dangerBlock} checked={visibleDanger && !dangerBlock}
                onCheckedChange={setVisibleDanger} />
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
          <SelectField aria-label="Порядок навыков" value={strong ? "strong" : "sheet"} onChange={e => setStrong(e.target.value === "strong")}>
            <option value="strong">Сильные первыми</option>
            <option value="sheet">Как в листе</option>
          </SelectField>
        </div>
        {legend.length > 0 && <div className="main-legend">{legend.map(p => <span key={p}><ProficiencyMark prof={p} />{russian.proficiency[p]}</span>)}</div>}
        {(strong ? order : ABILITIES).map(a => {
          const group = skills.filter(s => sheet.skills[s.id]?.ability === a).sort((x, y) => x.name.localeCompare(y.name, "ru"));
          return group.length ? <div className="main-skill-group" key={a}>
            <h3>{FULL[a]}</h3>
            {a === "dex" && sheet.warnings.filter(w => w.level === "note").map(w => <p key={w.text} className="tip">{w.text}</p>)}
            {group.map(s => {
              const sk = sheet.skills[s.id];
              const info = () => explain(s.name, sk.calc, true, <RulesText paras={s.desc} />);
              return <CheckRow key={s.id} prof={sk.prof} label={s.name} value={sk.calc.value} onInfo={info} note={advantage(a)}
                onTap={() => s.id === "survival" && c.classes.some(k => k.classId === "ranger")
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
          <PassiveScore key={id} label={PASSIVE[id]} value={passiveCheck(c, sheet, id).result.value} onTap={() => setDetails({
            title: "Пассивная проверка · " + PASSIVE[id], body: <PassiveDetails id={id} c={c} sheet={sheet} />,
          })} />
        ))}
        {sheet.senses.map(s => <div className="main-sense" key={s.name}><span>{s.name}</span><Facts items={{kind:"range",text:s.range+" фт"}}/></div>)}
        <p className="main-help">10 + бонус проверки. Мастер сравнивает с ним Сл, когда вы не бросаете кубы.</p>
      </section>

      <section className="main-panel">
        <h2 ref={profTitle} tabIndex={-1}>Владения и языки</h2>
        {proficiencySections.map(([id, name, iconId]) => {
          const items = visible[id];
          return <section key={id} className="main-proficiencies">
            <SystemSymbol id={iconId} size={18}/>
            <h3>{name}</h3>
            {items.length ? <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul> : <span>Нет</span>}
            {id === "tools" && <ToolChecks c={c} sheet={sheet} />}
            {id === "languages" && monk >= 13 && <p className="main-help">Вы понимаете все устные языки. Любое существо, понимающее хотя бы один язык, понимает вашу речь.</p>}
          </section>;
        })}
      </section>

      {tracking && <TrackingCheck c={c} sheet={sheet} onClose={() => setTracking(false)} />}
      <MechanicCard kind="stat" mode="choose" open={abilityMenu} onClose={() => setAbilityMenu(false)} title="Расчёт характеристик">
        {ABILITIES.map(a => <PassiveScore key={a} label={FULL[a]} value={sheet.mods[a]} signed onTap={() => statDetails(a)} />)}
      </MechanicCard>
      <MechanicCard kind="stat" mode="read" open={!!details} onClose={() => setDetails(undefined)} title={details?.title}>
        {details?.body}
      </MechanicCard>
    </div>
  );
}

export { calc } from "../../rules/derive";
