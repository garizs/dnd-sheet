import { heroLevelLimit } from "@garizs/dnd-core/progression";
import { symbolText, SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { CheckboxField, Counter, FileField, SearchField, SelectField, TextAreaField, TextField } from "@garizs/dnd-ui/Fields";
import { Button, IconButton, Segmented } from "@garizs/dnd-ui/Button";
import { useSubclassAccess } from "./SubclassAccess";
import { FeatureChoices, spellChoice } from "./FeatureChoices";
import { AASIMAR, REVELATION } from "../rules/aasimar";
import { AasimarOptions, defaultBonuses, RevelationPicker } from "./Aasimar";
import { featureCount, grantedChoices, pickedGrants } from "../rules/featureOptions";
import { fillChoices, languageBudget, suggestedSpells, takeSpells } from "../rules/quickBuild";
import { BackgroundActions } from "./CustomBackground";
import { backgroundOf, customOf } from "../rules/background";
// Step-by-step character creation for people who have never played.
// One decision per screen, cards with plain-language summaries, a "what you get"
// sheet for every option, and a one-tap "recommended" path from the books' Quick Build.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GearStep } from "./StartingGear";
import "./Wizard.css";
import { STANDARD_ARRAY, type Character } from "../rules/character";
import { derive, type Sheet } from "../rules/derive";
import { ABILITIES, type Ability, type CharClass, type Race } from "../rules/types";
import { catalog } from "../data/catalog";
import { DIFFICULTY_RU, guide } from "../data/guide";
import { formatMod, parseDice, rollExpr } from "../rules/dice";
import { CHOICE_KINDS, choiceKey } from "../rules/effects";
import { defaultSubrace, staleChoices } from "../rules/choices";
import { useStore } from "../state/store";
import { RulesText, srcLabel } from "./common";
import { Avatar, imageToPortrait } from "./Avatar";
import { HeroName } from "./HeroName";
import { ApplyButton, Facts, MechanicCard, MechanicRow, type Fact } from "@garizs/dnd-ui/Mechanics";
import { weaponEffects } from "../rules/weaponDamage";
import { ProficiencyMark, StatScore } from "@garizs/dnd-ui/StatScore";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { abilityImprovements } from "../rules/levelUp";
import { spellSelectionStatus } from "../rules/spellselection";
import { AsiEditor, subclassLevel } from "./Editor";
import { bookLabel, EffectChoices } from "./tabs/FeaturesTab";
import { SpellBrowser, SpellRead } from "./tabs/MagicTab";
import { PointBuy, useAbilityMethod } from "./PointBuy";
import { isStandardArray, pointBuyState, type AbilityMethod } from "../rules/pointbuy";

const SHORT: Record<Ability, string> = { str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", int: "ИНТ", wis: "МДР", cha: "ХАР" };
const FULL: Record<Ability, string> = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };
/** what each ability is for, in one line (plain-language summary of the PHB chapter on abilities) */
const ABILITY_WHAT: Record<Ability, string> = {
  str: "Рукопашные атаки Силой, Атлетика, переноска груза",
  dex: "Лёгкое и дальнобойное оружие, КД в лёгком доспехе, скрытность, инициатива",
  con: "Хиты на каждом уровне и стойкость к ядам, усталости, сбитой концентрации",
  int: "Знания, расследование, магия волшебника и изобретателя",
  wis: "Внимательность, чутьё, магия жреца, друида и следопыта",
  cha: "Убеждение, обман, магия барда, чародея, колдуна и паладина",
};
const ALIGN_WHAT: Record<string, string> = {
  "lawful-good": "Поступает правильно и по правилам",
  "neutral-good": "Помогает другим, как может",
  "chaotic-good": "Добро важнее законов",
  "lawful-neutral": "Закон, традиция или кодекс превыше всего",
  neutral: "Держится в стороне от крайностей",
  "chaotic-neutral": "Ценит свободу и свои прихоти",
  "lawful-evil": "Берёт своё, но в рамках порядка",
  "neutral-evil": "Делает, что хочет, без жалости",
  "chaotic-evil": "Жестокость и произвол",
};

type StepId = "class" | "subclass" | "race" | "subrace" | "abilities" | "background" | "skills" | "choices" | "spells" | "gear" | "look" | "done";

export function Wizard({ c, onDone, onAdvanced, onExit }: { c: Character; onDone: () => void; onAdvanced: () => void; onExit: () => void }) {
  const update = useStore((s) => s.update);
  const upd = (f: (x: Character) => void) => update(c.id, f);
  const sheet = useMemo(() => derive(c), [c]);
  const abilityMethod = useAbilityMethod(c, upd);
  const [stepIdx, setStepIdx] = useState(0);
  const [glossary, setGlossary] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const gearTake = useRef<(() => void) | null>(null);
  const [gearReady, setGearReady] = useState(false);
  const legacyGear = !c.startingGear && c.inventory.length > 0;
  const resetGear = () => upd(x => {
    if (x.created || !x.startingGear) return;
    const issued = new Set(x.startingGear.uids);
    x.inventory = x.inventory.filter(item => !issued.has(item.uid));
    x.money.gp = Math.max(0, x.money.gp - x.startingGear.gp);
    delete x.startingGear;
  });
  const skillAuto = useRef<(() => void) | null>(null);

  const e0 = c.classes[0];
  const cls = catalog.classes[e0.classId];
  const race = catalog.races[c.raceId];
  const level = e0.level;

  const pendingChoices = countPending(c, sheet);
  const unfinished = pendingChoices > 0 || sheet.warnings.some((w) => w.level === "info");
  // once the "special choices" step has appeared it stays, so finishing the last pick doesn't yank the screen away
  const choicesKey = [e0.classId, level, e0.subclassId, c.raceId, c.subraceId, c.backgroundId].join("/");
  const [choicesFor, setChoicesFor] = useState("");
  if (pendingChoices > 0 && choicesFor !== choicesKey) setChoicesFor(choicesKey);
  const hadChoices = choicesFor === choicesKey;
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const steps: { id: StepId; title: string; lead: string }[] = [
    { id: "class", title: "Кем вы хотите играть?", lead: "Класс — это профессия героя: как он сражается и чем полезен команде." },
    ...(level >= subclassLevel(e0.classId) ? [{ id: "subclass" as StepId, title: "Специализация", lead: `На ${subclassLevel(e0.classId)} уровне класс выбирает направление: ${catalog.subclasses[cls.subclasses[0]]?.flavor?.toLowerCase() ?? "подкласс"}.` }] : []),
    { id: "race", title: "Раса", lead: "Народ, к которому принадлежит герой. Даёт прибавки к характеристикам и врождённые способности." },
    ...(race?.subraces.length ? [{ id: "subrace" as StepId, title: `${race.name}: разновидность`, lead: "Уточните, к какой ветви народа принадлежит герой." }] : []),
    { id: "abilities", title: "Характеристики", lead: "Шесть чисел, от которых зависят проверки характеристик, спасброски и многие атаки. Проще всего расставить их по совету для вашего класса." },
    { id: "background", title: "Предыстория", lead: "Кем герой был до приключений. Даёт навыки и полезную особенность." },
    { id: "skills", title: "Навыки", lead: "В чём герой особенно хорош. К броску такого навыка прибавляется бонус мастерства." },
    ...(pendingChoices > 0 || hadChoices ? [{ id: "choices" as StepId, title: "Особые выборы", lead: "Раса, класс или предыстория предлагают выбрать ещё кое-что." }] : []),
    ...(sheet.casting.some((caster) => caster.classId === cls.id) ? [{ id: "spells" as StepId, title: "Заклинания", lead: "Можно взять рекомендованные — потом их легко поменять." }] : []),
    { id: "gear", title: "Снаряжение", lead: "Стартовый набор класса и предыстории. Его можно дополнить позже." },
    { id: "look", title: "Внешность и имя", lead: "Всё на этом шаге необязательно, но помогает вжиться в роль." },
    { id: "done", title: unfinished ? "Осталось выбрать" : "Готово!", lead: `Проверьте итог. Всё можно поменять потом в меню ${symbolText("system:menu-text")} → Редактировать.` },
  ];
  const idx = Math.min(stepIdx, steps.length - 1);
  const step = steps[idx];
  const go = (d: number) => {
    setStepIdx(Math.max(0, Math.min(steps.length - 1, idx + d)));
    top.current?.scrollIntoView({ block: "start" });
    window.scrollTo(0, 0);
  };
  const next = () => {
    if (step.id === "subclass" && !e0.subclassId) upd((x) => { x.classes[0].subclassId = cls.subclasses[0]; });
    if (step.id === "skills") skillAuto.current?.();
    if (step.id === "choices" && pendingChoices) upd((x) => fillChoices(x, sheet));
    if (step.id === "spells" && !c.spells.some(s => s.classId === cls.id)) {
      setSuggestions(suggestedSpells(c, sheet));
      upd(x => takeSpells(x, sheet));
    }
    go(1);
  };
  const finish = () => {
    const stale = staleChoices(c, sheet); // picks of a subrace / class tried and dropped on the way
    upd((x) => {
      for (const s of stale) delete x.choices[s.key];
      if (x.created) return;
      if (x.startingGear || legacyGear) x.startingGear = { uids: [], gp: 0 };
      x.created = true;
      x.hp.current = sheet.hpMax.value;
      if (!x.name.trim() || x.name === "Новый персонаж") x.name = `${race?.name ?? ""} ${cls.name}`.trim();
    });
    onDone();
  };

  return (
    <div className="wiz" ref={top}>
      <div className="topbar" style={{ flexDirection: "column", alignItems: "stretch" }}>
        <div className="row">
          <IconButton variant="ghost" className="small" onClick={onExit} aria-label="Выйти из мастера"><SystemSymbol id="system:close"/></IconButton>
          <div className="title">
            <b>Новый персонаж</b>
            <span>Шаг {idx + 1} из {steps.length}</span>
          </div>
          <Button variant="ghost" className="small" onClick={() => setGlossary(true)}>Словарь</Button>
        </div>
        <div className="wiz-progress"><div style={{ width: `${((idx + 1) / steps.length) * 100}%` }} /></div>
      </div>
      <div className="content">
        <div>
          <h1 className="wiz-step-title">{step.title}</h1>
          <p className="wiz-lead">{step.lead}</p>
          {step.id === "subclass" && !e0.subclassId && <div className="info-box">По умолчанию выбрано «{catalog.subclasses[cls.subclasses[0]]?.name}». Нажмите «Далее» или выберите другой вариант.</div>}
          {step.id === "choices" && pendingChoices > 0 && <div className="info-box">Осталось выбрать · {pendingChoices}. «Далее» дополнит доступные варианты по совету. Оставшиеся вопросы появятся в итогах.</div>}
        </div>
        {step.id === "class" && <ClassStep c={c} upd={upd} />}
        {step.id === "subclass" && <SubclassStep c={c} upd={upd} />}
        {step.id === "race" && <RaceStep c={c} upd={upd} />}
        {step.id === "subrace" && <SubraceStep c={c} upd={upd} />}
        {step.id === "abilities" && <AbilityStep c={c} upd={upd} sheet={sheet} {...abilityMethod} />}
        {step.id === "background" && <BackgroundStep c={c} upd={upd} />}
        {step.id === "skills" && <SkillStep c={c} upd={upd} sheet={sheet} autoRef={skillAuto} />}
        {step.id === "choices" && <ChoicesStep c={c} upd={upd} sheet={sheet} />}
        {step.id === "spells" && <SpellStep c={c} upd={upd} sheet={sheet} onRecommend={setSuggestions} />}
        {step.id === "gear" && <GearStep
          c={legacyGear ? { ...c, startingGear: { uids: [], gp: 0 } } : c}
          upd={upd} sheet={sheet} takeRef={gearTake} initialGold={c.money.gp}
          onReset={legacyGear ? undefined : resetGear} onReady={setGearReady} />}
        {step.id === "look" && <LookStep c={c} upd={upd} />}
        {step.id === "done" && <>
          {unfinished && <div className="info-box">
            Можно вернуться к выбору сейчас или дополнить лист позже.
            <div className="chips" style={{ marginTop: 8 }}>
              {steps.map((s, i) => ["background", "skills", "choices", "spells", "abilities"].includes(s.id) &&
                <Button key={s.id} className="small" onClick={() => go(i - idx)}>{s.title}</Button>)}
            </div>
          </div>}
          {suggestions.some(id => c.spells.some(s => s.id === id)) &&
            <p className="info-box">По совету · {suggestions.filter(id => c.spells.some(s => s.id === id)).map(id => catalog.spells[id]?.name).join(", ")}</p>}
          <SummaryStep c={c} sheet={sheet} />
        </>}
        {idx === 0 && (
          <Button variant="ghost" className="small" style={{ alignSelf: "center" }} onClick={onAdvanced}>
            Я знаю правила — открыть обычный редактор
          </Button>
        )}
      </div>
      <div className="wiz-footer">
        <div className="inner">
          {idx > 0 && <Button onClick={() => go(-1)}>Назад</Button>}
          <div className="preview">
            <span>{cls.name} {level}</span> · {race?.name} · <span>хиты {sheet.hpMax.value}</span> · <span>КД {sheet.ac.value}</span>
          </div>
          {step.id === "done" ? (
            <ApplyButton onClick={finish}>Начать играть</ApplyButton>
          ) : step.id === "gear" && !legacyGear && !c.startingGear ? (
            <>
              <Button variant="ghost" className="small" onClick={() => go(1)}>Без вещей</Button>
              <ApplyButton disabled={!gearReady} onClick={() => {
                if (!gearTake.current) return;
                gearTake.current();
                gearTake.current = null;
                go(1);
              }}>Взять и дальше</ApplyButton>
            </>

          ) : (
            <Button variant="primary" onClick={next} disabled={step.id === "abilities" && abilityMethod.method === "pointbuy" && !pointBuyState(c.base).valid}>Далее</Button>
          )}
        </div>
      </div>
      <MechanicCard kind="reference" mode="read" open={glossary} onClose={() => setGlossary(false)} title="Словарь">
        {guide.glossary.length ? (
          <div className="list">
            {guide.glossary.map((g) => (
              <div className="li" key={g.term} style={{ display: "block" }}>
                <b>{g.term}</b> — <span className="muted">{g.text}</span>
              </div>
            ))}
          </div>
        ) : <div className="faint">Словарь пока пуст.</div>}
      </MechanicCard>
    </div>
  );
}

type StepProps = { c: Character; upd: (f: (x: Character) => void) => void; sheet?: Sheet };

/** How many choices (features with options, effect choices, trait options) are still open */
function countPending(c: Character, sheet: Sheet): number {
  let n = 0;
  for (const { key } of abilityImprovements(c)) {
    const pick = c.asi[key];
    if (!pick || (pick.kind === "feat" ? !catalog.feats[pick.featId] : Object.values(pick.abilities).reduce((a, b) => a + b, 0) !== 2)) n++;
  }
  for (const { feature, classId } of sheet.features) {
    for (const g of grantedChoices(feature)) n += g.count - pickedGrants(c, g).length;
    if (feature.choice || feature.invocations) {
      const need = featureCount(feature, c.classes.find((e) => e.classId === classId)?.level ?? 1);
      n += Math.max(0, need - (c.choices[feature.id] ?? []).length);
    }
  }
  for (const o of sheet.owners)
    o.effects.forEach((e, i) => {
      if (o.id !== "scout-survivalist" && CHOICE_KINDS.has(e.k)) n += Math.max(0, (e as { n: number }).n - (c.choices[choiceKey(o.id, i)] ?? []).length);
    });
  for (const t of sheet.traits) if ((t.options || t.spellOptions || t.profChoice) && !(c.choices[t.id] ?? []).length) n++;
  n += Math.max(0, languageBudget(c, sheet) - c.languages.length);
  return n;
}

// ---------- shared card ----------
function Choice({ on, art, name, tagline, chips, onPick, onInfo, badge }: {
  on:boolean; art:string; name:string; tagline?:string; chips?:Fact[];
  badge?:Fact; onPick:()=>void; onInfo?:()=>void;
}) {
  return <MechanicRow kind={art.startsWith("badge:")?"class":"choice"} className={on ? "choice on" : "choice"} art={art}
    title={name} detail={tagline} selected={on} label={name} price={on && {kind:"selected"}}
    meta={[badge,...(chips??[])]}
    onTap={onPick} onInfo={onInfo} infoLabel={"Подробнее: " + name} />;
}
const suggested = (text:string):Fact=>({kind:"positive",text});
const primary = (text:string):Fact=>({kind:"check",text});
const source = (text:string):Fact=>({kind:"source",text});

// ---------- class ----------
function classTimeline(k: CharClass) {
  const subLv = subclassLevel(k.id);
  const flavor = catalog.subclasses[k.subclasses[0]]?.flavor ?? "подкласс";
  // levels at which any subclass of this class gains features
  const subLevels = new Set(k.subclasses.flatMap((s) => catalog.subclasses[s]?.levels.map((l) => l.level) ?? []));
  let prevSpellLevel = 0;
  return k.levels.map((l) => {
    const names = l.features
      .map((f) => catalog.features[f])
      .filter((f) => f && !f.parent)
      .map((f) => (/ability-score-improvement/.test(f!.id) ? "Характеристики или черта" : f!.name))
      // pointers like "Path feature" and the subclass name itself are replaced by the markers below
      .filter((n) => !/^Умение /.test(n) && n.toLowerCase() !== flavor.toLowerCase());
    if (l.level === subLv) names.unshift(`Выбор: ${flavor.toLowerCase()}`);
    else if (subLevels.has(l.level) && l.level > subLv) names.push(`умение: ${flavor.toLowerCase()}`);
    const spellLevel = l.spell ? l.spell.slots.reduce((m, n, i) => (n > 0 ? i + 1 : m), 0) : 0;
    if (spellLevel > prevSpellLevel && l.level > 1) names.push(`заклинания ${spellLevel} уровня`);
    prevSpellLevel = Math.max(prevSpellLevel, spellLevel);
    return { level: l.level, text: [...new Set(names)].join(" · ") || "больше хитов", sub: l.level === subLv };
  });
}

function ClassInfo({ k, onPick, picked }: { k: CharClass; onPick: () => void; picked: boolean }) {
  const g = guide.classes[k.id];
  const tl = classTimeline(k);
  return (
    <>
      {g?.about && <RulesText paras={g.about} />}
      <Facts items={[
        g?.difficulty && "Сложность · "+DIFFICULTY_RU[g.difficulty],
        g?.primary && {kind:"check",text:"Главное · "+g.primary.map(a=>SHORT[a]).join(", ")},
        {kind:"die",die:k.hitDie,text:"Кость Хитов к"+k.hitDie},k.casting && "Заклинатель",
      ]}/>
      {g?.roles?.length ? <div className="faint">Совет: роль в команде — {g.roles.join(", ")}.</div> : null}
      <h3 style={{ margin: "12px 0 4px" }}>Уровни · 1–{heroLevelLimit}</h3>
      <div className="timeline">
        {tl.filter(l => l.level <= heroLevelLimit).map((l) => (
          <div key={l.level} className={`lvl${l.sub ? " sub" : ""}`}><b>{l.level}</b><span>{l.text || "—"}</span></div>
        ))}
      </div>
      <ApplyButton style={{ width: "100%", marginTop: 12 }} onClick={onPick}>{picked ? "Выбрано" : `Выбрать: ${k.name}`}</ApplyButton>
    </>
  );
}

function ClassStep({ c, upd }: StepProps) {
  const [info, setInfo] = useState<CharClass | null>(null);
  const e0 = c.classes[0];
  const pick = (id: string) =>
    upd((x) => {
      if (x.classes[0].classId === id) return;
      // keep a background the player chose; otherwise follow the new class's book recommendation
      const prevRec = guide.classes[x.classes[0].classId]?.quickBuild?.background;
      if (!customOf(x) && (!x.backgroundId || x.backgroundId === prevRec)) x.backgroundId = guide.classes[id]?.quickBuild?.background ?? x.backgroundId;
      x.classes = [{ classId: id, subclassId: null, level: x.classes[0].level, hpRolls: [] }];
      x.spells = [];
      x.asi = {};
      x.skills = [];
      x.expertise = [];
      x.choices = Object.fromEntries(Object.entries(x.choices).filter(([k]) => !catalog.features[k.split("#")[0]] && !k.startsWith("optional:")));
    });
  const list = [...catalog.classList].sort((a, b) => (guide.classes[a.id]?.difficulty ?? 2) - (guide.classes[b.id]?.difficulty ?? 2) || a.name.localeCompare(b.name, "ru"));
  return (
    <>
      <div className="card row">
        <span className="grow">
          Уровень персонажа
          <div className="faint">Первая игра — оставьте 1. Мастер скажет, если нужно выше.</div>
        </span>
        <Counter label="Уровень героя" value={e0.level} min={1} max={heroLevelLimit} onChange={(v) => upd((x) => (x.classes[0].level = v))} />
      </div>
      {list.map((k) => {
        const g = guide.classes[k.id];
        return (
          <Choice
            key={k.id}
            on={e0.classId === k.id}
            art={"badge:" + k.id}
            name={k.name}
            tagline={g?.tagline}
            badge={g?.difficulty === 1 ? suggested("для новичка") : undefined}
            chips={[
              {kind:"die",die:k.hitDie},
              ...(g?.primary ? [primary(g.primary.map((a) => SHORT[a]).join(" / "))] : []),
              ...(g?.roles ?? []).slice(0, 2),
              ...(k.source && k.source !== "srd" && k.source !== "phb" ? [source(bookLabel(k.source))] : []),
            ]}
            onPick={() => pick(k.id)}
            onInfo={() => setInfo(k)}
          />
        );
      })}
      {info && (
        <MechanicCard kind="class" mode="choose" open onClose={()=>setInfo(null)} title={info.name} art={"badge:" + info.id}>
          <ClassInfo k={info} picked={e0.classId === info.id} onPick={() => { pick(info.id); setInfo(null); }} />
        </MechanicCard>
      )}
    </>
  );
}

function SubclassStep({ c, upd }: StepProps) {
  const [info, setInfo] = useState<string | null>(null);
  const e0 = c.classes[0];
  const k = catalog.classes[e0.classId];
  const pick = (id: string) => upd((x) => (x.classes[0].subclassId = id));
  const accessTo = useSubclassAccess();
  const subs = accessTo.visible(k.subclasses, e0.subclassId).map((s) => catalog.subclasses[s]).filter(Boolean);
  return (
    <>
      {accessTo.approval(k.subclasses, e0.subclassId)}
      {subs.map((s) => {
        const g = guide.subclasses[s.id];
        return (
          <Choice
            key={s.id}
            on={(e0.subclassId ?? k.subclasses[0]) === s.id}
            art={"badge:" + s.id}
            name={s.name}
            tagline={g?.tagline}
            chips={[...(g?.roles ?? []).slice(0, 2), source(bookLabel(s.source))]}
            badge={g?.difficulty === 1 ? suggested("просто") : undefined}
            onPick={() => pick(s.id)}
            onInfo={() => setInfo(s.id)}
          />
        );
      })}
      {info && (() => {
        const s = catalog.subclasses[info];
        const g = guide.subclasses[info];
        return (
          <MechanicCard kind="class" mode="choose" open onClose={()=>setInfo(null)} title={s.name} art={"badge:" + s.id}>
            {g?.about ? <RulesText paras={g.about} /> : <RulesText paras={s.desc} />}
            <h3 style={{ margin: "12px 0 4px" }}>Умения по уровням</h3>
            <div className="timeline">
              {s.levels.map((l) => (
                <div key={l.level} className="lvl">
                  <b>{l.level}</b>
                  <span>{l.features.map((f) => catalog.features[f]?.name).filter(Boolean).join(" · ")}</span>
                </div>
              ))}
            </div>
            <div className="faint" style={{ marginTop: 6 }}>{srcLabel(s.src as string | undefined)}</div>
            <ApplyButton style={{ width: "100%", marginTop: 12 }} onClick={() => { pick(info); setInfo(null); }}>Выбрать</ApplyButton>
          </MechanicCard>
        );
      })()}
    </>
  );
}

// ---------- race ----------
function raceFacts(r: Race | null, bonuses: Partial<Record<Ability, number>>, traitIds: string[], speed: number) {
  const chips: Fact[] = Object.entries(bonuses).filter(([, v]) => v).map(([a, v]) => primary(`${SHORT[a as Ability]} +${v}`));
  if (r?.bonusChoice) chips.push(primary(`+${r.bonusChoice.bonus} к ${r.bonusChoice.n} на выбор`));
  if (r?.id === AASIMAR) chips.push(primary("+2 и +1 или три по +1"));
  chips.push({kind:"speed",text:speed+" фт"});
  const traits = traitIds.map((t) => catalog.traits[t]).filter(Boolean);
  if (traits.some((t) => /darkvision/.test(t.id) || t.effects?.some((e) => e.k === "sense"))) chips.push("Тёмное зрение");
  for (const t of traits) for (const e of t.effects ?? []) if (e.k === "speed" && e.mode && e.mode !== "walk") chips.push({kind:"speed",text:e.mode === "fly" ? "Полёт" : e.mode === "swim" ? "Плавание" : "Лазание"});
  return chips;
}

/** races whose bonuses hit the class's main abilities */
function fitsClass(bonuses: Partial<Record<Ability, number>>, classId: string, choice?: Race["bonusChoice"]) {
  const primary = guide.classes[classId]?.primary ?? [];
  return Boolean(choice) || primary.some((a) => (bonuses[a] ?? 0) > 0);
}

function TraitList({ ids }: { ids: string[] }) {
  return (
    <div className="list">
      {ids.map((id) => catalog.traits[id]).filter(Boolean).map((t) => (
        <Disclosure key={t.id} className="li" style={{ display: "block" }}>
          <DisclosureSummary><b>{t.name}</b>{t.effects?.length ? <Facts items={{kind:"positive",text:"Учтено в листе"}}/> : null}</DisclosureSummary>
          <RulesText paras={t.desc} />
        </Disclosure>
      ))}
    </div>
  );
}

function RaceStep({ c, upd }: StepProps) {
  const [info, setInfo] = useState<Race | null>(null);
  const classId = c.classes[0].classId;
  const pick = (id: string) =>
    upd((x) => {
      if (x.raceId === id) return;
      x.raceId = id;
      x.subraceId = defaultSubrace(id); // the subrace step shows the choice right after
      x.raceBonusChoice = id === AASIMAR ? defaultBonuses(classId) : [];
      if (x.turn) delete x.turn.revelation;
    });
  const list = [...catalog.raceList].sort((a, b) => Number(b.source === "srd" || b.source === "phb") - Number(a.source === "srd" || a.source === "phb") || a.name.localeCompare(b.name, "ru"));
  return (
    <>
      <div className="faint">Отметка «подходит» — раса даёт прибавку к главной характеристике вашего класса. Это не обязательно: играть можно кем угодно.</div>
      {list.map((r) => {
        const g = guide.races[r.id];
        return (
          <Choice
            key={r.id}
            on={c.raceId === r.id}
            art={"race:" + r.id}
            name={r.name}
            tagline={g?.tagline}
            badge={r.id === AASIMAR || fitsClass(r.bonuses, classId, r.bonusChoice) ? suggested("подходит") : undefined}
            chips={[...raceFacts(r, r.bonuses, r.traits, r.speed), ...(r.subraces.length ? [`${r.subraces.length} разновидн.`] : []), ...(r.source && r.source !== "srd" && r.source !== "phb" ? [source(bookLabel(r.source))] : [])]}
            onPick={() => pick(r.id)}
            onInfo={() => setInfo(r)}
          />
        );
      })}
      {info && (
        <MechanicCard kind="choice" mode="choose" open onClose={()=>setInfo(null)} title={info.name} art={"race:" + info.id}>
          {guide.races[info.id]?.about && <RulesText paras={guide.races[info.id].about} />}
          <Facts items={raceFacts(info, info.bonuses, info.traits, info.speed)}/>
          <TraitList ids={info.traits} />
          {info.subraces.length > 0 && <div className="faint" style={{ marginTop: 6 }}>Разновидность выберете на следующем шаге.</div>}
          <ApplyButton style={{ width: "100%", marginTop: 12 }} onClick={() => { pick(info.id); setInfo(null); }}>Выбрать: {info.name}</ApplyButton>
        </MechanicCard>
      )}
    </>
  );
}

function SubraceStep({ c, upd }: StepProps) {
  const [info, setInfo] = useState<string | null>(null);
  const race = catalog.races[c.raceId];
  const classId = c.classes[0].classId;
  const hasDefault = race.subraces.some((s) => catalog.subraces[s]?.source === "srd");
  const options = [...(hasDefault ? [] : [null]), ...race.subraces];
  const bonusesOf = (sid: string | null) => {
    const s = sid ? catalog.subraces[sid] : null;
    return { ...(s?.replaceBonuses ? {} : race.bonuses), ...(s?.bonuses ?? {}) } as Partial<Record<Ability, number>>;
  };
  const traitsOf = (sid: string | null) => {
    const s = sid ? catalog.subraces[sid] : null;
    const removed = new Set(s?.removeTraits ?? []);
    return [...race.traits.filter((t) => !removed.has(t)), ...(s?.traits ?? [])];
  };
  return (
    <>
      {options.map((sid) => {
        const s = sid ? catalog.subraces[sid] : null;
        const g = sid ? guide.races[sid] : guide.races[race.id];
        const b = bonusesOf(sid);
        const extra = s ? s.traits.map((t) => catalog.traits[t]?.name).filter(Boolean) : [];
        return (
          <Choice
            key={sid ?? "base"}
            on={c.subraceId === sid}
            art={"race:" + (sid ?? race.id)}
            name={s?.name ?? `Обычный: ${race.name.toLowerCase()}`}
            tagline={g?.tagline}
            badge={fitsClass(b, classId) ? suggested("подходит") : undefined}
            chips={[
              ...raceFacts(s?.replaceBonuses ? null : race, b, traitsOf(sid), s?.speed ?? race.speed),
              ...extra.slice(0, 2).filter((n):n is string=>!!n),
              ...(s?.source && s.source !== "srd" && s.source !== "phb" ? [source(bookLabel(s.source))] : []),
            ]}
            onPick={() => upd((x) => { x.subraceId = sid; x.raceBonusChoice = []; })}
            onInfo={() => setInfo(sid ?? "__base")}
          />
        );
      })}
      {info && (() => {
        const sid = info === "__base" ? null : info;
        const s = sid ? catalog.subraces[sid] : null;
        return (
          <MechanicCard kind="choice" mode="choose" open onClose={()=>setInfo(null)} title={s?.name ?? race.name} art={"race:" + (s?.id ?? race.id)}>
            {(sid ? guide.races[sid] : guide.races[race.id])?.about && <RulesText paras={(sid ? guide.races[sid] : guide.races[race.id])!.about} />}
            {s?.desc && <RulesText paras={s.desc} />}
            <Facts items={raceFacts(null, bonusesOf(sid), traitsOf(sid), s?.speed ?? race.speed)}/>
            <TraitList ids={traitsOf(sid)} />
            <ApplyButton style={{ width: "100%", marginTop: 12 }} onClick={() => { upd((x) => { x.subraceId = sid; x.raceBonusChoice = []; }); setInfo(null); }}>Выбрать</ApplyButton>
          </MechanicCard>
        );
      })()}
    </>
  );
}

// ---------- abilities ----------
/** Quick Build order from the guide, or primary abilities then CON */
function recommendedOrder(classId: string): Ability[] {
  const qb = guide.classes[classId]?.quickBuild?.abilities;
  if (qb?.length === 6) return qb;
  const primary = guide.classes[classId]?.primary ?? [];
  return [...new Set<Ability>([...primary, "con", "dex", "wis", "str", "cha", "int"])];
}

function AbilityStep({ c, upd, sheet, method, changeMethod }: StepProps & { sheet: Sheet; method: AbilityMethod; changeMethod: (method: AbilityMethod) => void }) {
  const classId = c.classes[0].classId;
  const order = recommendedOrder(classId);
  const race = catalog.races[c.raceId];
  const isStd = isStandardArray(c.base);
  const applyRecommended = () => upd((x) => order.forEach((a, i) => (x.base[a] = STANDARD_ARRAY[i])));
  // untouched scores (all 10) get the recommended spread right away, so "Далее" never leaves a weak hero
  useEffect(() => {
    if (method === "standard" && ABILITIES.every((a) => c.base[a] === 10)) applyRecommended();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const swap = (a: Ability, v: number) =>
    upd((x) => {
      const other = ABILITIES.find((b) => b !== a && x.base[b] === v);
      if (other) x.base[other] = x.base[a];
      x.base[a] = v;
    });
  const note = guide.classes[classId]?.quickBuild?.note;
  return (
    <>
      <Segmented label="Способ определения характеристик" className="ability-methods" layout="separate"
        value={method === "pointbuy" ? "pointbuy" : "standard"} onChange={changeMethod}
        options={[{value:"standard", label:"Стандартный набор"}, {value:"pointbuy", label:"Покупка за 27 очков"}]}/>
      {method === "pointbuy" ? <div className="card"><PointBuy c={c} upd={upd} sheet={sheet} hints={ABILITY_WHAT} /></div> : <>
      <Button className={isStd ? "" : "primary"} onClick={applyRecommended}>
        {isStd ? "Расставить заново по совету" : "Расставить по совету для класса"}
      </Button>
      <div className="faint">
        {isStd ? "Стандартный набор: 15, 14, 13, 12, 10, 8. Выбор занятого значения меняет две характеристики местами." : "Текущие значения сохранены. Чтобы применить стандартный набор 15, 14, 13, 12, 10, 8, нажмите «Расставить по совету для класса»."}
        {note ? ` Совет книги: ${note}` : ""}
      </div>
      <div className="card">
        {ABILITIES.map((a) => {
          const final = sheet.scores[a].value;
          const bonus = final - c.base[a];
          return (
            <div className="ability-row" key={a}>
              <span>
                <b>{FULL[a]}</b> {order.indexOf(a) < 2 && <Facts items={{kind:"positive",text:"важно"}}/>}
                <div className="tip">{ABILITY_WHAT[a]}{bonus ? " · бонус "+formatMod(bonus) : ""}</div>
              </span>
              <SelectField value={c.base[a]} aria-label={FULL[a]} onChange={(e) => swap(a, Number(e.target.value))}>
                {[...new Set([c.base[a], ...STANDARD_ARRAY])].map((v) => <option key={v} value={v}>{v}</option>)}
              </SelectField>
              <StatScore label="Итог" value={sheet.mods[a]} base={final} signed
                source={sheet.casting.filter(v=>v.ability===a).map(v=>v.className).join(", ")}/>
            </div>
          );
        })}
      </div>
      </>}
      {race?.id === AASIMAR && <AasimarOptions c={c} upd={upd} />}
      {race?.bonusChoice && !catalog.subraces[c.subraceId ?? ""]?.replaceBonuses && (
        <div className="card">
          <b>{race.name}: ещё +{race.bonusChoice.bonus} к {race.bonusChoice.n} характеристикам</b>
          <div className="chips" style={{ marginTop: 6 }}>
            {race.bonusChoice.from.map((a) => (
              <Button key={a} pressed={c.raceBonusChoice.includes(a)} className={`chip${c.raceBonusChoice.includes(a) ? " on" : ""}`} onClick={() => upd((x) => {
                x.raceBonusChoice = x.raceBonusChoice.includes(a) ? x.raceBonusChoice.filter((y) => y !== a) : [...x.raceBonusChoice, a].slice(-race.bonusChoice!.n);
              })}>{SHORT[a]}</Button>
            ))}
          </div>
          <div className="tip" style={{ marginTop: 4 }}>Совет: возьмите {order.filter((a) => race.bonusChoice!.from.includes(a)).slice(0, race.bonusChoice.n).map((a) => SHORT[a]).join(" и ")}.</div>
        </div>
      )}
      <div className="faint">Модификатор — то, что прибавляется к броску. Бросок кубов и ручной ввод доступны в обычном редакторе.</div>
    </>
  );
}

// ---------- background ----------
function BackgroundStep({ c, upd }: StepProps) {
  const [info, setInfo] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const recommended = guide.classes[c.classes[0].classId]?.quickBuild?.background;
  const list = Object.values(catalog.backgrounds).sort((a, b) => Number(b.id === recommended) - Number(a.id === recommended) || a.name.localeCompare(b.name, "ru"));
  const skillName = (p: string) => catalog.ref.skills.find((s) => `skill-${s.id}` === p)?.name;
  return (
    <>
      <BackgroundActions c={c} upd={upd} />
      <SearchField aria-label="Поиск предыстории" placeholder="Название, навык или книга" value={query} onValueChange={setQuery} />
      {list.filter((b) => [b.name, b.en, bookLabel(b.source), ...b.profs.map(skillName)].join(" ").toLowerCase().includes(query.trim().toLowerCase())).map((b) => (
        <Choice
          key={b.id}
          on={c.backgroundId === b.id}
          art={"background:" + b.id}
          name={b.name}
          tagline={guide.backgrounds[b.id]?.tagline}
          badge={b.id === recommended ? suggested("совет книги") : undefined}
          chips={[...b.profs.filter((p) => p.startsWith("skill-")).map((p) => primary(skillName(p) ?? p)), ...(b.source !== "srd" && b.source !== "phb" ? [source(bookLabel(b.source))] : [])]}
          onPick={() => { upd((x) => (x.backgroundId = b.id)); window.scrollTo(0, 0); }}
          onInfo={() => setInfo(b.id)}
        />
      ))}
      {info && (() => {
        const b = catalog.backgrounds[info];
        return (
          <MechanicCard kind="choice" mode="choose" open onClose={()=>setInfo(null)} title={b.name} art={"background:" + b.id}>
            {guide.backgrounds[info]?.about && <RulesText paras={guide.backgrounds[info].about} />}
            <Facts items={b.profs.map((p) => ({kind:"proficiency" as const,text:catalog.ref.proficiencies[p]?.name ?? p}))}/>
            <h3 style={{ margin: "10px 0 4px" }}>{b.feature.name}</h3>
            <RulesText paras={b.feature.desc} />
            <ApplyButton style={{ width: "100%", marginTop: 12 }} onClick={() => { upd((x) => (x.backgroundId = info)); setInfo(null); window.scrollTo(0, 0); }}>Выбрать</ApplyButton>
          </MechanicCard>
        );
      })()}
    </>
  );
}

// ---------- skills ----------
function SkillStep({ c, upd, sheet, autoRef }: StepProps & { sheet: Sheet; autoRef: { current: (() => void) | null } }) {
  const k = catalog.classes[c.classes[0].classId];
  const race = catalog.races[c.raceId];
  const bg = backgroundOf(c);
  const fixed = new Set(
    [...(bg?.profs ?? []), ...(race?.profs ?? []), ...sheet.traits.flatMap((t) => t.profs)].filter((p) => p.startsWith("skill-")).map((p) => p.slice(6)),
  );
  const from = k.skillChoice?.from ?? [];
  const n = (k.skillChoice?.n ?? 0) + (race?.profChoice?.n ?? 0);
  const mine = c.skills.filter((s) => !fixed.has(s));
  // recommend class skills that use the character's best abilities
  const best = [...ABILITIES].sort((a, b) => sheet.mods[b] - sheet.mods[a]).slice(0, 2);
  const skills = catalog.ref.skills.filter((s) => from.includes(s.id) || race?.profChoice);
  const toggle = (id: string) =>
    upd((x) => {
      x.skills = x.skills.includes(id) ? x.skills.filter((s) => s !== id) : [...x.skills, id];
    });
  const auto = () =>
    upd((x) => {
      // keep what the player already ticked, top up with skills of the best abilities
      const kept = x.skills.filter((s) => !fixed.has(s));
      const pool = skills.filter((s) => !fixed.has(s.id) && !kept.includes(s.id)).sort((a, b) => sheet.mods[b.ability] - sheet.mods[a.ability]);
      x.skills = [...kept, ...pool.map((s) => s.id)].slice(0, n);
    });
  // leaving the step with free picks: fill them with the best-fitting skills (changeable later)
  autoRef.current = () => { if (mine.length < n) auto(); };
  return (
    <>
      <div className="row">
        <span className={`pill ${mine.length === n ? "good" : "warn"}`}>Выбрано {mine.length} из {n}</span>
        <span className="grow" />
        <Button className="small" onClick={auto}>Выбрать за меня</Button>
      </div>
      {fixed.size > 0 && <div className="faint">Уже есть от предыстории и расы: {[...fixed].map((s) => catalog.ref.skills.find((x) => x.id === s)?.name).join(", ")}.</div>}
      <div className="list card">
        {skills.map((s) => {
          const has = fixed.has(s.id) || c.skills.includes(s.id);
          return (
            <label key={s.id} className="li" style={{ margin: 0, color: "var(--text)", fontSize: 15 }}>
              <CheckboxField checked={has} disabled={fixed.has(s.id) || (!has && mine.length >= n)} onChange={() => toggle(s.id)} />
              <ProficiencyMark prof={sheet.skills[s.id].prof}/>
              <span className="grow">
                {s.name} <Facts items={[{kind:"check",text:SHORT[s.ability]+" "+formatMod(sheet.skills[s.id].calc.value)},
                  best.includes(s.ability) && !has && {kind:"positive",text:"совет"}]}/>
                <div className="tip">{(s.desc?.[0] ?? "").split(". ")[0].replace(/\.+$/, "")}.</div>
              </span>
            </label>
          );
        })}
      </div>
    </>
  );
}

// ---------- special choices ----------
function ChoicesStep({ c, upd, sheet }: StepProps & { sheet: Sheet }) {
  const blocks: ReactNode[] = [];
  for (const { key, label } of abilityImprovements(c)) {
    blocks.push(<div className="card" key={key}>
      <h2>Улучшение характеристик</h2>
      <p className="tip">Распределите два очка. С согласия Мастера можно взять черту.</p>
      <AsiEditor label={label} value={c.asi[key]} scores={sheet.scores} onChange={(value) => upd((x) => {
        if (value) x.asi[key] = value;
        else delete x.asi[key];
      })} />
    </div>);
  }
  for (const { feature: f } of sheet.features) {
    if (!f.choice && !f.invocations && !grantedChoices(f).some((g) => !g.book)) continue;
    blocks.push(<div className="card" key={f.id}>
      <h2>{f.name}</h2>
      <Disclosure className="pick-detail"><DisclosureSummary>Как это работает</DisclosureSummary><RulesText paras={f.desc} /></Disclosure>
      <FeatureChoices f={f} c={c} sheet={sheet} edit={upd} />
    </div>);
  }
  for (const t of sheet.traits) {
    if (t.id === REVELATION) {
      blocks.push(<div className="card" key={t.id}><h2>{t.name}</h2><RevelationPicker c={c} upd={upd} /></div>);
      continue;
    }
    const opts = t.options?.map((o) => ({ id: o, name: catalog.traits[o]?.name ?? o })) ?? t.spellOptions?.map((o) => ({ id: o, name: catalog.spells[o]?.name ?? o }));
    if (t.profChoice) {
      const picked = c.choices[t.id] ?? [];
      blocks.push(<div className="card" key={t.id}><h2>{t.name}</h2><div className="chips">
        {t.profChoice.from.map((id) => <Button key={id} pressed={picked.includes(id)} className={`chip${picked.includes(id) ? " on" : ""}`}
          onClick={() => upd((x) => { x.choices[t.id] = picked.includes(id) ? picked.filter((v) => v !== id) : [...picked, id].slice(-t.profChoice!.n); })}>
          {catalog.ref.proficiencies[id]?.name ?? id}</Button>)}
      </div></div>);
    }
    if (!opts) continue;
    const picked = c.choices[t.id] ?? [];
    blocks.push(
      <div className="card" key={t.id}>
        <div className="head"><h2>{t.name}</h2><span className={`pill ${picked.length ? "good" : "warn"}`}>{picked.length}/1</span></div>
        <div className="game-group">
          {opts.map(o=><MechanicRow key={o.id} {...(t.spellOptions
            ? spellChoice(c,sheet,o.id,"trait:"+t.id)
            : {title:o.name,art:"feature:trait:"+o.id})} kind={t.spellOptions?"spell":"choice"}
            onTap={()=>upd(x=>{x.choices[t.id]=[o.id];})} selected={picked.includes(o.id)}
            price={picked.includes(o.id) && {kind:"selected"}}/> )}
        </div>
      </div>,
    );
  }
  const langN = languageBudget(c, sheet);
  if (langN > 0) {
    const known = new Set([...(catalog.races[c.raceId]?.languages ?? []), ...(customOf(c)?.languages ?? [])]);
    blocks.push(
      <div className="card" key="race-languages">
        <div className="head"><h2>Дополнительные языки</h2><span className={`pill ${c.languages.length >= langN ? "good" : "warn"}`}>{c.languages.length}/{langN}</span></div>
        <div className="chips">
          {catalog.ref.languages.filter((l) => !known.has(l.id)).map((l) => {
            const on = c.languages.includes(l.id);
            return (
              <Button pressed={on} key={l.id} className={`chip${on ? " on" : ""}`} onClick={() => upd((x) => {
                x.languages = on ? x.languages.filter((y) => y !== l.id) : [...x.languages, l.id].slice(-langN);
              })}>{l.name}</Button>
            );
          })}
        </div>
      </div>,
    );
  }
  for (const o of sheet.owners) {
    if (!o.effects.some((e) => CHOICE_KINDS.has(e.k))) continue;
    blocks.push(
      <div className="card" key={`effects:${o.id}`}>
        <h2>{o.name}</h2>
        <EffectChoices owner={o} c={c} sheet={sheet} onEdit={upd} />
      </div>,
    );
  }
  return <>{blocks}<div className="faint">Если сомневаетесь — выберите что нравится по описанию. Всё можно поменять на вкладке «Умения».</div></>;
}

// ---------- spells ----------
function SpellStep({ c, upd, sheet, onRecommend }: StepProps & { sheet: Sheet; onRecommend: (ids: string[]) => void }) {
  const [browse, setBrowse] = useState(false);
  const [read,setRead] = useState("");
  const classId = c.classes[0].classId;
  const caster = sheet.casting.find((k) => k.classId === classId);
  const recommended = suggestedSpells(c, sheet);
  const mine = c.spells.filter((s) => s.classId === classId);
  const cantrips = mine.filter((s) => catalog.spells[s.id]?.level === 0).length;
  const leveled = mine.length - cantrips;
  const takeRecommended = () => { onRecommend(recommended); upd(x => takeSpells(x, sheet)); };
  if (!caster) return <div className="faint">У класса пока нет заклинаний на этом уровне.</div>;
  const status = spellSelectionStatus(c, caster);
  const limit = caster.prepared ? `можно подготовить ${caster.prepared.value}` : caster.known != null ? `известно ${caster.known}` : "";
  return (
    <>
      <div className="card">
        <div className="row wrap" style={{ gap: 6 }}>
          {caster.cantrips > 0 && <span className={`pill ${cantrips === caster.cantrips ? "good" : "warn"}`}>Заговоры {cantrips}/{caster.cantrips}</span>}
          <span className="pill">Заклинания: {leveled}{limit ? ` (${limit})` : ""}</span>
        </div>
        {mine.length > 0 && status.issues.map((message) => <div key={message} className="warn-box">{message}</div>)}
        <div className="tip" style={{ marginTop: 6 }}>
          Заговоры не тратят ячейки. {caster.pact ? "Ячейки договора возвращаются после короткого или долгого отдыха." : "Обычные ячейки возвращаются после долгого отдыха."}
          {caster.prepared && (classId === "wizard"
            ? " Волшебник записывает заклинания в книгу и после отдыха готовит часть из них — сколько, видно выше."
            : " Ваш класс после долгого отдыха выбирает, какие заклинания подготовить из всего списка класса.")}
        </div>
      </div>
      {recommended.length > 0 && (
        <ApplyButton onClick={takeRecommended}>
          {mine.length ? "Дополнить набор" : "Взять стартовый набор"}
          <span className="spell-suggestions">{recommended.map((id) => catalog.spells[id].name).join(", ")}</span>
        </ApplyButton>
      )}
      {!mine.length && recommended.length > 0 && <div className="tip">Если нажать «Далее» без выбора, добавим этот набор.</div>}
      <Button onClick={() => setBrowse(true)}>Выбрать заклинания самому</Button>
      {mine.length > 0 && (
        <div className="card list">
          {mine.map((s) => {
            const sp = catalog.spells[s.id];
            return (
              <MechanicRow kind="spell" key={s.id} {...spellChoice(c,sheet,s.id,classId,
                !sp?.level ? undefined : caster.prepared ? s.prepared ? "Подготовлено" : "В книге" : "Изучено")}
                onTap={()=>setRead(s.id)} onInfo={()=>setRead(s.id)}
                control={<IconButton className="small ghost" aria-label="Убрать" onClick={()=>upd(x=>{
                  x.spells = x.spells.filter(y=>y.classId!==classId || y.id!==s.id);
                })}><SystemSymbol id="system:close"/></IconButton>}/>
            );
          })}
        </div>
      )}
      {sheet.features.map(({ feature: f }) => grantedChoices(f).some((g) => g.book) && <div className="card" key={f.id}>
        <h2>{f.name}</h2><FeatureChoices f={f} c={c} sheet={sheet} edit={upd} />
      </div>)}
      {read && <SpellRead id={read} c={c} classId={classId} onClose={()=>setRead("")}/>}
      {browse && <SpellBrowser caster={caster} c={c} onClose={() => setBrowse(false)} />}
    </>
  );
}

// ---------- appearance ----------
function rollBody(raceId: string, subraceId: string | null) {
  const b = (subraceId && guide.races[subraceId]?.body) || guide.races[raceId]?.body;
  if (!b) return null;
  const h = b.heightDice ? rollExpr(parseDice(b.heightDice)).total : 0;
  const w = b.weightDice ? rollExpr(parseDice(b.weightDice)).total : 1;
  const inches = b.baseIn + h;
  const lb = b.baseLb + h * w;
  // feet/inches as in the books, plus metric for convenience
  return {
    height: `${Math.floor(inches / 12)}'${inches % 12}" (${Math.round(inches * 2.54)} см)`,
    weight: `${lb} фнт (${Math.round(lb * 0.4536)} кг)`,
  };
}

export function LookStep({ c, upd, storyOpen }: StepProps & { storyOpen?: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  useEffect(() => () => { ++request.current; }, [c.id]);
  const [err, setErr] = useState<string | null>(null);
  const ap = c.appearance ?? {};
  const st = c.story ?? {};
  const age = (c.subraceId && guide.races[c.subraceId]?.age) || guide.races[c.raceId]?.age;
  const body = (c.subraceId && guide.races[c.subraceId]?.body) || guide.races[c.raceId]?.body;
  const setAp = (k: keyof NonNullable<Character["appearance"]>, v: string) => upd((x) => (x.appearance = { ...(x.appearance ?? {}), [k]: v }));
  const setSt = (k: keyof NonNullable<Character["story"]>, v: string) => upd((x) => (x.story = { ...(x.story ?? {}), [k]: v }));
  return (
    <>
      <div className="card row" style={{ gap: 14 }}>
        <Avatar c={c} size={72} />
        <div className="grow">
          <Button className="small" onClick={() => fileRef.current?.click()}>{c.portrait ? "Другой портрет" : "Загрузить портрет"}</Button>
          {c.portrait && <Button className="small ghost" onClick={() => {
            ++request.current;
            setErr(null);
            upd(x => { x.portrait = null; });
          }}>Убрать</Button>}
          <div className="tip" style={{ marginTop: 4 }}>Без картинки — герб класса и расы.</div>
          {err && <SystemMessage role="alert" className="bad-box" style={{ marginTop: 4 }}>{err}</SystemMessage>}
        </div>
        <FileField aria-label="Портрет героя" ref={fileRef} accept="image/*" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          e.currentTarget.value = "";
          const seq = ++request.current;
          try {
            const p = await imageToPortrait(f);
            if (seq !== request.current) return;
            upd((x) => (x.portrait = p));
            setErr(null);
          } catch {
            if (seq !== request.current) return;
            setErr("Не удалось открыть изображение. Выберите другой файл.");
          }
        }} />
      </div>
      <div className="card">
        <HeroName label="Имя" value={c.name === "Новый персонаж" ? "" : c.name} placeholder="Как зовут героя?" change={(name) => upd((x) => (x.name = name))} />
        <label style={{ marginTop: 10 }}>Мировоззрение</label>
        <SelectField aria-label="Мировоззрение" value={c.alignment ?? ""} onChange={(e) => upd((x) => (x.alignment = e.target.value || null))}>
          <option value="">— не важно —</option>
          {catalog.ref.alignments.map((a) => <option key={a.id} value={a.id}>{a.name}: {ALIGN_WHAT[a.id]}</option>)}
        </SelectField>
      </div>
      <div className="card">
        <div className="head">
          <h2>Внешность</h2>
          {body && (
            <Button className="small" onClick={() => { const r = rollBody(c.raceId, c.subraceId); if (r) upd((x) => (x.appearance = { ...(x.appearance ?? {}), ...r })); }}>
              Рост и вес
            </Button>
          )}
        </div>
        <div className="grid2">
          <div><label>Возраст</label><TextField aria-label="Возраст" value={ap.age ?? ""} placeholder={age ? `взрослеет к ${age.adult}, живёт до ${age.max}` : "лет"} onChange={(e) => setAp("age", e.target.value)} /></div>
          <div><label>Рост</label><TextField aria-label="Рост" value={ap.height ?? ""} onChange={(e) => setAp("height", e.target.value)} /></div>
          <div><label>Вес</label><TextField aria-label="Вес" value={ap.weight ?? ""} onChange={(e) => setAp("weight", e.target.value)} /></div>
          <div><label>Глаза</label><TextField aria-label="Глаза" value={ap.eyes ?? ""} onChange={(e) => setAp("eyes", e.target.value)} /></div>
          <div><label>Волосы</label><TextField aria-label="Волосы" value={ap.hair ?? ""} onChange={(e) => setAp("hair", e.target.value)} /></div>
          <div><label>Кожа</label><TextField aria-label="Кожа" value={ap.skin ?? ""} onChange={(e) => setAp("skin", e.target.value)} /></div>
        </div>
        {body && <div className="tip" style={{ marginTop: 4 }}>Рост и вес бросаются по таблице из книги для вашей расы.</div>}
      </div>
      <Disclosure className="card" open={storyOpen}>
        <DisclosureSummary><b>Характер и история</b> <span className="faint">— необязательно</span></DisclosureSummary>
        <label style={{ marginTop: 8 }}>Черты характера</label>
        <TextAreaField aria-label="Черты характера" style={{ minHeight: 60 }} value={st.personality ?? ""} placeholder="Как герой ведёт себя? Что в нём сразу замечают?" onChange={(e) => setSt("personality", e.target.value)} />
        <label>Идеалы</label>
        <TextAreaField aria-label="Идеалы" style={{ minHeight: 60 }} value={st.ideals ?? ""} placeholder="Во что он верит? Ради чего готов рискнуть?" onChange={(e) => setSt("ideals", e.target.value)} />
        <label>Привязанности</label>
        <TextAreaField aria-label="Привязанности" style={{ minHeight: 60 }} value={st.bonds ?? ""} placeholder="Кто или что ему дорого? Кому он должен?" onChange={(e) => setSt("bonds", e.target.value)} />
        <label>Слабости</label>
        <TextAreaField aria-label="Слабости" style={{ minHeight: 60 }} value={st.flaws ?? ""} placeholder="Чего он боится? Какая привычка мешает жить?" onChange={(e) => setSt("flaws", e.target.value)} />
        <label>Союзники и организации</label>
        <TextAreaField aria-label="Союзники и организации" style={{ minHeight: 60 }} value={st.allies ?? ""} placeholder="Учителя, друзья, орден или гильдия, враги" onChange={(e) => setSt("allies", e.target.value)} />
        <label>История</label>
        <TextAreaField aria-label="История" value={st.history ?? ""} placeholder="Откуда он и почему отправился в путь?" onChange={(e) => setSt("history", e.target.value)} />
      </Disclosure>
    </>
  );
}

// ---------- summary ----------
function SummaryStep({ c, sheet }: { c: Character; sheet: Sheet }) {
  const e0 = c.classes[0];
  const top = Object.entries(sheet.skills).filter(([, s])=>s.prof==="prof" || s.prof==="expert");
  const attacks = sheet.attacks.filter(a=>a.uid!=="unarmed");
  const todo = sheet.warnings.filter((w) => w.level === "info");
  return (
    <>
      <div className="card row" style={{ gap: 14 }}>
        <Avatar c={c} size={64} />
        <div className="grow" style={{ minWidth: 0 }}>
          <h2>{c.name && c.name !== "Новый персонаж" ? c.name : "Без имени"}</h2>
          <div className="muted">
            {catalog.subraces[c.subraceId ?? ""]?.name ?? catalog.races[c.raceId]?.name} · {catalog.classes[e0.classId].name} {e0.level}
            {e0.subclassId ? ` (${catalog.subclasses[e0.subclassId]?.name})` : ""}
            {backgroundOf(c) && <div className="bg-title">{backgroundOf(c)?.name}</div>}
          </div>
        </div>
      </div>
      <div className="grid4">
        <StatScore label="Хиты" value={sheet.hpMax.value}/>
        <StatScore label="КД" value={sheet.ac.value}/>
        <StatScore label="Иниц." value={sheet.initiative.value} signed/>
        <StatScore label="Скор." value={sheet.speed.value}/>
      </div>
      <div className="card">
        <div className="grid6">
          {ABILITIES.map(a=><StatScore key={a} label={SHORT[a]} value={sheet.mods[a]} signed base={sheet.scores[a].value}
            source={sheet.casting.filter(v=>v.ability===a).map(v=>v.className).join(", ")}/>)}
        </div>
        <h3>Навыки</h3>
        {top.length ? top.map(([id,s])=><div key={id} className="wiz-skill-preview">
          <ProficiencyMark prof={s.prof}/>
          <Facts items={{kind:"check",text:catalog.ref.skills.find(k=>k.id===id)?.name+" "+formatMod(s.calc.value)}}/>
        </div>) : "—"}
        <h3>Атаки</h3>
        {attacks.length ? attacks.map(a=>{
          const weapon = c.inventory.find(i=>i.uid===a.uid);
          return <MechanicRow key={a.uid} kind="weapon" art={weapon ? itemArt(weapon) : ""} title={a.name}
            effects={weaponEffects(a)} price={{kind:"attack",bonus:a.toHit.value}}/>;
        }) : "Только безоружный удар"}
        {sheet.casting.map(caster=><MechanicRow key={caster.classId} kind="class" title={caster.className}
          art={catalog.classes[caster.classId] ? "badge:"+caster.classId : ""}
          detail={[{kind:"check",text:"Сл заклинаний "+caster.dc.value},{kind:"attack",bonus:caster.attack.value}]}
          meta={"Выбрано заклинаний · "+c.spells.filter(s=>s.classId===caster.classId).length}/>)}
      </div>
      {todo.length > 0 && (
        <div className="info-box">
          Можно доделать позже:
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{todo.map((w, i) => <li key={i}>{w.text}</li>)}</ul>
        </div>
      )}
      <div className="faint">После создания: нажимайте на любое число, чтобы бросить кубы. Долгое нажатие покажет, откуда число взялось.</div>
    </>
  );
}
