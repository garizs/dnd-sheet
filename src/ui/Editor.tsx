import { heroLevelLimit } from "@garizs/dnd-core/progression";
import { SystemSymbol, symbolText } from "@garizs/dnd-ui/SystemSymbol";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { CheckboxField, Counter, NumericField, SelectField, TextField } from "@garizs/dnd-ui/Fields";
import { Button, Segmented } from "@garizs/dnd-ui/Button";
import { stormPath, terrain, type Terrain } from "@garizs/dnd-core/data/storm";
import { canChooseTerrain } from "../rules/profiles/barbarian";
import { warrior } from "../rules/profiles/warrior";
import { growthNumbers } from "../rules/levelUpPreview";
import { useSubclassAccess } from "./SubclassAccess";
import { abilityImprovements, cannotAddClass } from "../rules/levelUp";
import { AASIMAR, REVELATION, raceSize } from "../rules/aasimar";
import { AasimarOptions, defaultBonuses, RevelationPicker } from "./Aasimar";
import { BackgroundActions } from "./CustomBackground";
import { backgroundOf, customOf } from "../rules/background";
import { useMemo, useRef, useState } from "react";
import { STANDARD_ARRAY, cloneHero, totalLevel, type AsiChoice, type Character } from "../rules/character";
import { derive } from "../rules/derive";
import { Art } from "@garizs/dnd-ui/Art";
import { ApplyButton, Facts, MechanicPrice, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { StatScore, ProficiencyMark } from "@garizs/dnd-ui/StatScore";
import { growthFacts } from "./LevelUpSummary";
import { HeroName } from "./HeroName";
import { assignGroup, editedElsewhere, expiredBuild, finishEditing, overLevel, rollAbilityGroup, type AssignedGroup } from "./Editor.model";
import { useCommit, type CommitHero } from "./useCommit";
import "./Editor.css";
import { defaultSubrace } from "../rules/choices";
import { ABILITIES, type Ability } from "../rules/types";
import { catalog as shared, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { rollDie } from "../rules/dice";
import { SectionNav, focusSection } from "@garizs/dnd-ui/Navigation";
import { useStore } from "../state/store";
import { RulesText } from "./common";
import { bookLabel } from "./tabs/FeaturesTab";
import { PointBuy, useAbilityMethod } from "./PointBuy";
import { pointBuyState } from "../rules/pointbuy";

const FULL: Record<Ability, string> = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };
const SHORT: Record<Ability, string> = { str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", int: "ИНТ", wis: "МДР", cha: "ХАР" };

const changedElsewhere = "Пока вы редактировали героя, лист изменился. Закройте редактор и откройте его на обновлённых данных.";
const byMaster = "Уровень за столом даёт мастер.";

/** class level at which the subclass is chosen (first level that lists a subclass feature) */
export function subclassLevel(classId: string, catalog = shared): number {
  const subs = catalog.classes[classId]?.subclasses ?? [];
  const lv = Math.min(...subs.map((s) => catalog.subclasses[s]?.levels[0]?.level ?? 99));
  return Number.isFinite(lv) && lv < 99 ? lv : 3;
}

interface Props {
  c: Character;
  fresh?: boolean;
  onDone: () => void;
  /** At the table: the build goes there, and the editor waits for the answer. */
  commit?: CommitHero;
  /** The level of the hero may not exceed it. */
  maxLevel?: number;
}
export function Editor({ c: source, fresh = false, onDone, commit, maxLevel }: Props) {
  const update = useStore((s) => s.update);
  const notify = useStore((s) => s.notify);
  const [original] = useState(source);
  const [c, setDraft] = useState(() => cloneHero(source));
  const catalog = catalogFor(c);
  const accessTo = useSubclassAccess(catalog);
  const { pending, status: answer, send } = useCommit(commit);
  const [manual, setManual] = useState<Partial<Record<Ability, string>>>({});
  const [assigned, setAssigned] = useState<AssignedGroup>({});
  const [rolled, setRolled] = useState<ReturnType<typeof rollAbilityGroup>[]>();
  const submitted = useRef(false);
  const upd = (f: (x: Character) => void) => {
    const next = cloneHero(c);
    f(next);
    setDraft(next);
  };
  const { method, changeMethod: setMethod } = useAbilityMethod(c, upd);
  const before = useMemo(() => derive(original), [original]);
  const sheet = useMemo(() => derive(c), [c]);
  const removed = expiredBuild(c, sheet);
  const validScore = (value: string) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 30;
  const manualInvalid = method === "manual" && Object.values(manual).some(value => !validScore(value));
  const pointBuyInvalid = method === "pointbuy" && !pointBuyState(c.base).valid;
  // The answer of the table brings the edited hero before the editor closes: that is not somebody else.
  const stale = commit ? !pending && editedElsewhere(original, c, source) : original !== source;
  const over = overLevel(c, Math.min(maxLevel ?? Infinity, Math.max(heroLevelLimit, totalLevel(source))));
  const invalid = pointBuyInvalid || manualInvalid || stale || over;
  const finish = () => {
    if (invalid || submitted.current) return;
    const accepted = () => {
      if (removed.summary) notify({
        text: "Убраны недоступные выборы · " + removed.summary,
        action: { label: "Отменить", run: () => update(c.id, x => {
          x.choices = { ...removed.choices, ...x.choices };
          x.asi = { ...removed.asi, ...x.asi };
        }) },
      });
      onDone();
    };
    if (commit) {
      send(hero => !editedElsewhere(original, c, hero) && !!finishEditing(hero, c, fresh), changedElsewhere, accepted);
      return;
    }
    const current = useStore.getState();
    if (current.currentId !== original.id || current.chars[original.id] !== original) return;
    submitted.current = true;
    update(c.id, hero => { finishEditing(hero, c, fresh); });
    accepted();
  };
  const race = catalog.races[c.raceId];
  const level = totalLevel(c);
  const limit = Math.min(heroLevelLimit, maxLevel ?? heroLevelLimit);

  const usedStd = (a: Ability) => ABILITIES.filter((b) => b !== a).map((b) => c.base[b]);
  const stdOk = [...ABILITIES.map((a) => c.base[a])].sort((x, y) => y - x).join() === STANDARD_ARRAY.join();

  const rollStats = () => {
    setRolled(Array.from({ length: 6 }, () => rollAbilityGroup(Array.from({ length: 4 }, () => rollDie(6)))));
    setAssigned({});
  };



  // skills
  const first = catalog.classes[c.classes[0]?.classId];
  const bg = backgroundOf(c);
  const fixedSkills = new Set(
    [...(bg?.profs ?? []), ...(race?.profs ?? []), ...sheet.traits.flatMap((t) => t.profs)].filter((p) => p.startsWith("skill-")).map((p) => p.slice(6)),
  );
  const skillBudget =
    (first?.skillChoice?.n ?? 0) +
    (race?.profChoice ? race.profChoice.n : 0) +
    c.classes.slice(1).reduce((s, e) => s + (catalog.classes[e.classId]?.multiSkill ?? 0), 0) +
    (bg ? 0 : 2);
  const toggleSkill = (id: string) =>
    upd((x) => {
      x.skills = x.skills.includes(id) ? x.skills.filter((s) => s !== id) : [...x.skills, id];
      x.expertise = x.expertise.filter((e) => x.skills.includes(e) || fixedSkills.has(e) || e === "thieves-tools");
    });

  // languages
  const raceLangs = new Set([...(race?.languages ?? []), ...(customOf(c)?.languages ?? [])]);
  const langBudget = (race?.languageChoice?.n ?? 0) + (c.subraceId ? catalog.subraces[c.subraceId]?.languageChoice?.n ?? 0 : 0) + (bg?.languageChoice?.n ?? 0) + (sheet.traits.some((t) => t.id === "extra-language") ? 1 : 0) + (bg ? 0 : 2);

  const asiSlots = abilityImprovements(c);
  const sectionNames = {
    race: "Раса", classes: "Классы", abilities: "Характеристики", improvements: "Улучшения",
    background: "Предыстория", skills: "Навыки", languages: "Языки", hp: "Хиты",
  };
  const jump = (id:string) => focusSection("edit-" + id);
  const lost = before.features.filter(f => !sheet.features.some(g => g.feature.id === f.feature.id));
  const changes = growthNumbers(c, before, sheet);
  const firstChange = changes.find(v => v.from !== v.to);
  const raceLabel = (x: Character) => [catalog.races[x.raceId]?.name,
    x.subraceId && catalog.subraces[x.subraceId]?.name].filter(Boolean).join(", ");
  const comparison = (a: string | number, b: string | number) =>
    a === b ? null : <div className="editor-summary">{a} → {b}</div>;
  const blocked = pointBuyInvalid || manualInvalid;
  const scoreSummary = ABILITIES.filter(id => before.scores[id].value !== sheet.scores[id].value)
    .map(id => SHORT[id] + " " + before.scores[id].value + " → " + sheet.scores[id].value).join(" · ");

  return (
    <div className="hero-editor">
      <div className="topbar">
        <Button type="button" variant="ghost" className="small" onClick={onDone}>Отмена</Button>
        <div className="title"><b>Редактор</b><span>{c.name} · ур. {level}</span></div>
        <ApplyButton className="small" onClick={finish} pending={pending} disabled={invalid}>Готово</ApplyButton>
        {answer && <div className="editor-answer">{answer}</div>}
      </div>
      <div className="content" inert={pending}>
        <Disclosure className="editor-jump">
          <DisclosureSummary>Разделы редактора</DisclosureSummary>
          <SectionNav label="Разделы редактора" items={Object.entries(sectionNames)
            .filter(([id]) => id !== "improvements" || asiSlots.length)
            .map(([id,label])=>({id:"edit-"+id,label}))}/>
        </Disclosure>
        {firstChange && <SystemMessage className="editor-summary" role="status">
          {firstChange.label} <Facts items={growthFacts(firstChange,{original,c,before,sheet})}/>
        </SystemMessage>}
        {over && <Button variant="secondary" onClick={() => jump("classes")}>{byMaster}</Button>}
        {blocked && <Button variant="secondary" onClick={() => jump("abilities")}>
          {pointBuyInvalid ? "Проверьте покупку характеристик" : "Введите значения от 1 до 30"}
        </Button>}
        {stale && <SystemMessage className="warn-box" role="alert">{changedElsewhere}</SystemMessage>}
        {(removed.summary || lost.length > 0) && <SystemMessage className="warn-box editor-loss" role="status">
          {removed.summary && <div>При сохранении будут убраны выборы · {removed.summary}.</div>}
          {lost.length > 0 && <Disclosure><DisclosureSummary>Умения, которые станут недоступны · {lost.length}</DisclosureSummary>
            {lost.map(({ feature }) => <div key={feature.id}>{feature.name}</div>)}
          </Disclosure>}
          <div>«Отмена» вернёт исходный лист.</div>
          <Button className="small" onClick={() => jump("classes")}>Проверить классы</Button>
          <Button className="small" onClick={() => jump("race")}>Проверить расу</Button>
        </SystemMessage>}
        <div className="card" id="edit-identity" tabIndex={-1}>
          <HeroName label="Имя персонажа" value={c.name} change={(name) => upd((x) => (x.name = name))} />
          <div className="grid2" style={{ marginTop: 8 }}>
            <div>
              <label>Игрок</label>
              <TextField aria-label="Игрок" value={c.player} onChange={(e) => upd((x) => (x.player = e.target.value))} />
            </div>
            <div>
              <label>Мировоззрение</label>
              <SelectField aria-label="Мировоззрение" value={c.alignment ?? ""} onChange={(e) => upd((x) => (x.alignment = e.target.value || null))}>
                <option value="">—</option>
                {catalog.ref.alignments.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </SelectField>
            </div>
          </div>
        </div>

        <div className="card" id="edit-race" tabIndex={-1}>
          <div className="head">
            <h2>Раса</h2>
            <Art art={"race:" + (c.subraceId ?? c.raceId)} size={36} />
          </div>
          {comparison(raceLabel(original), raceLabel(c))}
          <div className={race?.subraces.length ? "grid2" : undefined}>
            <SelectField aria-label="Раса"
              value={c.raceId}
              onChange={(e) => upd((x) => {
                x.raceId = e.target.value;
                x.subraceId = defaultSubrace(e.target.value, catalog);
                x.raceBonusChoice = x.raceId === AASIMAR ? defaultBonuses(x.classes[0].classId) : [];
                if (x.turn) delete x.turn.revelation;
              })}
            >
              {[...catalog.raceList].sort((a, b) => a.name.localeCompare(b.name, "ru")).map((r) => (
                <option key={r.id} value={r.id}>{r.name}{r.source && r.source !== "srd" ? ` (${bookLabel(r.source)})` : ""}</option>
              ))}
            </SelectField>
            {race?.subraces.length ? (
              <SelectField aria-label="Разновидность" value={c.subraceId ?? ""} onChange={(e) => upd((x) => { x.subraceId = e.target.value || null; })}>
                {!race.subraces.some((s) => catalog.subraces[s]?.source === "srd") && <option value="">Обычный</option>}
                {race.subraces.map((s) => (
                  <option key={s} value={s}>{catalog.subraces[s]?.name}{catalog.subraces[s]?.source !== "srd" ? ` (${bookLabel(catalog.subraces[s]?.source)})` : ""}</option>
                ))}
              </SelectField>
            ) : null}
          </div>
          <div className="faint" style={{ marginTop: 6 }}>
            {Object.entries({ ...(c.subraceId && catalog.subraces[c.subraceId]?.replaceBonuses ? {} : race?.bonuses), ...(c.subraceId ? catalog.subraces[c.subraceId]?.bonuses : {}) }).map(([a, v]) => `${SHORT[a as Ability]} +${v}`).join(", ")}
            {` · скорость ${(c.subraceId && catalog.subraces[c.subraceId]?.speed) || race?.speed} фт · ${raceSize(c, race)}`}
            {c.subraceId && catalog.subraces[c.subraceId]?.replaceBonuses && " · характеристики на выбор — на вкладке «Умения»"}
          </div>
          {race?.id === AASIMAR && <AasimarOptions c={c} upd={upd} />}
          {sheet.traits.some(t => t.id === REVELATION) && <RevelationPicker c={c} upd={upd} />}
          {race?.bonusChoice && (
            <div style={{ marginTop: 8 }}>
              <label>Ещё +{race.bonusChoice.bonus} к {race.bonusChoice.n} характеристикам на выбор</label>
              <div className="chips">
                {race.bonusChoice.from.map((a) => (
                  <Button key={a} pressed={c.raceBonusChoice.includes(a)} className={`chip${c.raceBonusChoice.includes(a) ? " on" : ""}`} onClick={() => upd((x) => {
                    x.raceBonusChoice = x.raceBonusChoice.includes(a) ? x.raceBonusChoice.filter((y) => y !== a) : [...x.raceBonusChoice, a].slice(-race.bonusChoice!.n);
                  })}>{SHORT[a]}</Button>
                ))}
              </div>
            </div>
          )}
          <Disclosure style={{ marginTop: 8 }}>
            <DisclosureSummary className="faint">О расе</DisclosureSummary>
            <RulesText paras={[...(race?.desc ?? []), race?.age, race?.alignment, race?.sizeDesc, race?.languageDesc].filter(Boolean) as string[]} />
          </Disclosure>
        </div>

        <div className="card" id="edit-classes" tabIndex={-1}>
          <div className="head"><h2>Классы</h2><span className="faint">Уровень {before.level === level ? level : before.level + " → " + level}</span></div>
          <SystemMessage className="editor-summary" role="status">
            Хиты {before.hpMax.value}{before.hpMax.value !== sheet.hpMax.value && " → " + sheet.hpMax.value}
            {" · "}КД {before.ac.value}{before.ac.value !== sheet.ac.value && " → " + sheet.ac.value}
          </SystemMessage>
          {c.classes.map((e, i) => {
            const cls = catalog.classes[e.classId];
            const subLv = subclassLevel(e.classId, catalog);
            return (
              <div key={i} className="li" style={{ flexWrap: "wrap" }}>
                <MechanicRow kind="class" title={cls.name+" · "+e.level} art={"badge:"+(e.subclassId || e.classId)} size={38}
                  detail={i ? "Спасброски даёт первый класс" : "Первый класс · спасброски " + cls.saves.map(s => SHORT[s]).join(", ")}
                  price={{kind:"die",die:cls.hitDie,text:"Кость Хитов к"+cls.hitDie}}/>
                <SelectField aria-label={"Класс " + (i + 1)} className="editor-career" value={e.classId} onChange={(ev) => upd((x) => { x.classes[i] = { classId: ev.target.value, subclassId: null, level: x.classes[i].level, hpRolls: [] }; })}>
                  {catalog.classList.map((k) => <option key={k.id} value={k.id} disabled={k.id !== e.classId && c.classes.some((y) => y.classId === k.id)}>{k.name}</option>)}
                </SelectField>
                <Counter label={"Уровень · " + cls.name} value={e.level} min={1} max={Math.max(e.level, limit - (level - e.level))} onChange={(v) => upd((x) => {
                  x.classes[i].level = v;
                  if (v < subLv) x.classes[i].subclassId = null;
                })} />
                {i > 0 && <ApplyButton intent="danger" className="small" aria-label={"Убрать класс " + cls.name} onClick={() => upd((x) => x.classes.splice(i, 1))}><SystemSymbol id="system:close"/></ApplyButton>}
                {e.level >= subLv && accessTo.approval(cls.subclasses, e.subclassId)}
                {e.level >= subLv ? (
                  <SelectField aria-label={"Подкласс · " + cls.name} value={e.subclassId ?? ""} onChange={(ev) => upd((x) => (x.classes[i].subclassId = ev.target.value || null))}>
                    <option value="">— подкласс не выбран —</option>
                    {accessTo.visible(cls.subclasses, e.subclassId).map((s) => (
                      <option key={s} value={s}>{catalog.subclasses[s]?.name} ({bookLabel(catalog.subclasses[s]?.source)})</option>
                    ))}
                  </SelectField>
                ) : (
                  <span className="faint">Подкласс выбирается на {subLv} уровне.</span>
                )}
                {e.level >= subLv && stormPath(e.subclassId) && <label>Аура бури
                  <SelectField aria-label="Аура бури" value={(canChooseTerrain(original, e.level) ? c : original).profiles?.warrior?.terrain ?? ""} disabled={!canChooseTerrain(original, e.level)}
                    onChange={ev => upd(x => { Object.assign(warrior(x), { terrain: ev.target.value as Terrain, terrainLevel: e.level }); })}>
                    <option value="" disabled>Среда</option>
                    {Object.entries(terrain).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                  </SelectField>
                </label>}
              </div>
            );
          })}
          {maxLevel !== undefined && level >= limit && level < heroLevelLimit && <div className="faint" style={{ marginTop: 6 }}>{byMaster}</div>}
          {level < limit && (
            <Disclosure style={{ marginTop: 8 }}>
              <DisclosureSummary className="faint">{symbolText("system:increase")} Мультикласс</DisclosureSummary>
              <div className="faint" style={{ margin: "6px 0" }}>Нужно значение 13 в основных характеристиках и старого, и нового класса (Книга игрока, «Мультиклассирование»).</div>
              <div className="game-group">
                {catalog.classList.filter((k) => !c.classes.some((e) => e.classId === k.id)).map((k) => {
                  const why = cannotAddClass(c, sheet, k.id);
                  return (
                    <MechanicRow kind="class" key={k.id} art={"badge:"+k.id} title={k.name} label={why ? k.name+" · нужно "+why : k.name}
                      price={{kind:"die",die:k.hitDie}} reason={why ? "Нужно "+why : undefined}
                      disabled={!!why} onTap={()=>{if (!why) upd(x=>x.classes.push({classId:k.id,subclassId:null,level:1,hpRolls:[]}));}}/>
                  );
                })}
              </div>
            </Disclosure>
          )}
          <div className="faint" style={{ marginTop: 6 }}>В скобках — книга: SRD, КИ (Книга игрока), Занатар, Таша и другие.</div>
        </div>

        <div className="card" id="edit-abilities" tabIndex={-1}>
          <div className="head"><h2>Характеристики</h2></div>
          {scoreSummary && <div className="editor-summary">{scoreSummary}</div>}
          <Segmented label="Способ определения характеристик" className="ability-methods" layout="separate"
            value={method} onChange={setMethod} options={[
              { value:"standard", label:"Стандарт" }, { value:"pointbuy", label:"Покупка" },
              { value:"roll", label:"Бросок" }, { value:"manual", label:"Вручную" },
            ]}/>
          {method === "standard" && (
            <div className={stdOk ? "faint" : "info-box"} style={{ marginBottom: 6 }}>
              Распределите 15, 14, 13, 12, 10, 8. Если значение уже занято ({symbolText("system:swap")}), характеристики поменяются местами.
              {!stdOk && <Button className="small" style={{ marginLeft: 8 }} onClick={() => upd((x) => ABILITIES.forEach((b, i) => (x.base[b] = STANDARD_ARRAY[i])))}>Заполнить по порядку</Button>}
            </div>
          )}
          {method === "pointbuy" && <PointBuy c={c} upd={upd} sheet={sheet} />}
          {method === "roll" && (
            <div style={{ marginBottom: 8 }}>
              <ApplyButton intent="secondary" onClick={rollStats} price={{kind:"die",die:6,text:"4к6 × 6"}}>Бросить </ApplyButton>
              {rolled && (
                <ol className="editor-rolls">
                  {rolled.map(({ faces, dropped, value }, i) => {
                    const owner = ABILITIES.find(a => assigned[a] === i);
                    return <li key={i}>
                      <small>№{i + 1}</small>
                      {faces.map((face, j) => <span key={j} className={"face" + (j === dropped ? " excluded" : "")}>
                        {j===dropped ? <del><MechanicPrice value={{kind:"die",die:6,text:String(face)}}/></del>
                          : <MechanicPrice value={{kind:"die",die:6,text:String(face)}}/>}
                      </span>)}
                      <b> = {value}</b>{owner && <span>{SHORT[owner]}</span>}
                    </li>;
                  })}
                </ol>
              )}
            </div>
          )}
          {manualInvalid && <SystemMessage as="p" role="alert" className="warn-box">Введите целое число от 1 до 30 в выделенных полях.</SystemMessage>}
          {method !== "pointbuy" && <div className="list">
            {ABILITIES.map((a) => {
              const final = sheet.scores[a].value;
              return (
                <div className="li editor-score" key={a}>
                  <span className="editor-score-name">{FULL[a]}</span>
                  {method === "standard" ? (
                    <SelectField
                      value={c.base[a]}
                      aria-label={FULL[a]}
                      onChange={(e) => upd((x) => {
                        // picking a value another ability holds swaps the two
                        const v = Number(e.target.value);
                        const other = ABILITIES.find((b) => b !== a && x.base[b] === v);
                        if (other) x.base[other] = x.base[a];
                        x.base[a] = v;
                      })}
                      style={{ width: 80 }}
                    >
                      {[...new Set([c.base[a], ...STANDARD_ARRAY])].map((v) => (
                        <option key={v} value={v}>{v}{usedStd(a).includes(v) && v !== c.base[a] ? ` ${symbolText("system:swap")}` : ""}</option>
                      ))}
                    </SelectField>
                  ) : method === "roll" && rolled ? (
                    <SelectField aria-label={"Бросок · " + FULL[a]} value={assigned[a] ?? ""} onChange={(e) => {
                      const next = assignGroup(assigned, a, Number(e.target.value));
                      setAssigned(next);
                      upd(x => { for (const b of ABILITIES) if (next[b] != null) x.base[b] = rolled[next[b]].value; });
                    }} style={{ maxWidth: "8rem" }}>
                      <option value="" disabled>Выбрать</option>
                      {rolled.map(({ value }, i) => <option key={i} value={i}>{value} · №{i + 1}</option>)}
                    </SelectField>
                  ) : method === "manual" ? (
                    <NumericField className="editor-number" inputMode="numeric" aria-label={"База · " + FULL[a]}
                      aria-invalid={!validScore(manual[a] ?? String(c.base[a]))} value={manual[a] ?? c.base[a]}
                      onChange={e => {
                        const value = e.target.value;
                        setManual({ ...manual, [a]: value });
                        if (validScore(value)) upd(x => { x.base[a] = Number(value); });
                      }} />
                  ) : (
                    <Counter label={FULL[a]} value={c.base[a]} min={1} max={30} onChange={(v) => upd((x) => (x.base[a] = v))} />
                  )}
                  <div className="editor-score-result">
                    <StatScore label="Итог" value={sheet.mods[a]} signed base={final}
                      source={sheet.casting.filter(v=>v.ability===a).map(v=>v.className).join(", ")}/>
                  </div>
                </div>
              );
            })}
          </div>}
        </div>

        {asiSlots.length > 0 && (
          <div className="card" id="edit-improvements" tabIndex={-1}>
            <h2>Увеличение характеристик</h2>
            {scoreSummary && <div className="editor-summary">{scoreSummary}</div>}
            <div className="faint" style={{ marginBottom: 6 }}>+2 к одной или +1 к двум характеристикам (не выше 20), либо черта вместо этого.</div>
            {asiSlots.map((s) => <AsiEditor key={s.key} label={s.label} value={c.asi[s.key]} scores={sheet.scores} catalog={catalog} onChange={(v) => upd((x) => { if (v) x.asi[s.key] = v; else delete x.asi[s.key]; })} />)}
            <div className="faint">Выборы внутри черты (характеристика, навыки) — на вкладке «Умения».</div>
          </div>
        )}

        <div className="card" id="edit-background" tabIndex={-1}>
          <div className="head"><h2>Предыстория</h2>{c.backgroundId && <Art art={"background:" + c.backgroundId} size={36} />}</div>
          {comparison(backgroundOf(original)?.name ?? "Без предыстории", bg?.name ?? "Без предыстории")}
          <SelectField aria-label="Предыстория" value={c.backgroundId ?? ""} onChange={(e) => upd((x) => (x.backgroundId = e.target.value || null))}>
            {Object.values(catalog.backgrounds).sort((a, b) => a.name.localeCompare(b.name, "ru")).map((b) => (
              <option key={b.id} value={b.id}>{b.name} ({bookLabel(b.source)})</option>
            ))}
            <option value="">{c.customBackground?.name ?? "Своя предыстория"}</option>
          </SelectField>
          <BackgroundActions c={c} upd={upd} />
          {!customOf(c) && <div className="faint" style={{ marginTop: 6 }}>
            {bg
              ? `Навыки: ${bg.profs.filter((p) => p.startsWith("skill-")).map((p) => catalog.ref.skills.find((s) => `skill-${s.id}` === p)?.name).join(", ")} · ${bg.gold} зм. Выбор инструментов и языков — на вкладке «Умения».`
              : "По правилу «Настройка предыстории» из Книги игрока: два любых навыка и два языка или инструмента. Отметьте их ниже."}
          </div>}
        </div>

        <div className="card" id="edit-skills" tabIndex={-1}>
          <div className="head">
            <h2>Навыки</h2>
            <span className={`pill ${c.skills.length > skillBudget ? "bad" : c.skills.length === skillBudget ? "good" : ""}`}>{c.skills.length}/{skillBudget}</span>
          </div>
          {comparison(original.skills.length, c.skills.length)}
          {first?.skillChoice && (
            <div className="faint" style={{ marginBottom: 6 }}>
              {first.name}: {first.skillChoice.n} из {first.skillChoice.from.map((s) => catalog.ref.skills.find((k) => k.id === s)?.name).join(", ")}.
              {race?.profChoice ? ` ${race.name}: ещё ${race.profChoice.n} любых.` : ""}
            </div>
          )}
          <div className="chips">
            {catalog.ref.skills.map((s) => {
              const fixed = fixedSkills.has(s.id);
              const on = fixed || c.skills.includes(s.id);
              const fromClass = first?.skillChoice?.from.includes(s.id);
              return (
                <Button pressed={on} disabled={fixed} key={s.id} className={`chip${on ? " on" : ""}`} style={{ opacity: fixed ? 0.7 : 1, fontWeight: fromClass ? 600 : 400 }} onClick={() => !fixed && toggleSkill(s.id)}>
                  <ProficiencyMark prof={sheet.skills[s.id].prof}/> {s.name}{fixed ? ` ${symbolText("system:fixed")}` : ""}
                </Button>
              );
            })}
          </div>
          <div className="faint" style={{ marginTop: 6 }}>{symbolText("system:fixed")} — от расы или предыстории. Жирным — навыки из списка класса.</div>
        </div>

        <div className="card" id="edit-languages" tabIndex={-1}>
          <div className="head"><h2>Языки</h2><span className="pill">{c.languages.length}/{langBudget} на выбор</span></div>
          <div className="chips">
            {comparison(original.languages.length, c.languages.length)}
            {catalog.ref.languages.map((l) => {
              const fixed = raceLangs.has(l.id);
              const on = fixed || c.languages.includes(l.id);
              return (
                <Button pressed={on} disabled={fixed} key={l.id} className={`chip${on ? " on" : ""}`} style={{ opacity: fixed ? 0.7 : 1 }} onClick={() => !fixed && upd((x) => (x.languages = x.languages.includes(l.id) ? x.languages.filter((y) => y !== l.id) : [...x.languages, l.id]))}>
                  {l.name}{fixed ? ` ${symbolText("system:fixed")}` : ""}
                </Button>
              );
            })}
          </div>
        </div>

        <div className="card" id="edit-hp" tabIndex={-1}>
          <h2>Хиты</h2>
          {comparison(before.hpMax.value, sheet.hpMax.value)}
          <div className="faint">1 уровень — максимум Кости Хитов. Дальше среднее значение (половина кости + 1) + модификатор ТЕЛ.</div>
          {c.hpMethod === "rolled" && c.classes.some(e => e.hpRolls.some(n => n != null)) && <div className="row wrap" style={{ marginTop: 8 }}>
            <span>Прежние уровни этого героя посчитаны по броскам.</span>
            <Button className="small" onClick={() => upd(x => { x.hpMethod = "average"; })}>Считать по среднему</Button>
          </div>}
          <div style={{ marginTop: 8 }}>Максимум хитов: <b>{sheet.hpMax.value}</b></div>
          <label style={{ marginTop: 8 }}>
            <CheckboxField checked={c.hp.maxOverride != null} onChange={(e) => upd((x) => (x.hp.maxOverride = e.target.checked ? sheet.hpMax.value : null))} /> Задать максимум вручную
          </label>
          {c.hp.maxOverride != null && (
            <NumericField aria-label="Максимум хитов" inputMode="numeric" value={c.hp.maxOverride} onChange={(e) => upd((x) => (x.hp.maxOverride = Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)))} />
          )}
        </div>

        <ApplyButton onClick={finish} pending={pending} disabled={invalid}>
          Готово
        </ApplyButton>
      </div>
    </div>
  );
}

export function AsiEditor({ label, value, scores, catalog = shared, onChange }: { label: string; value: AsiChoice | undefined; scores: Record<Ability, { value: number }>; catalog?: Catalog; onChange: (v: AsiChoice | null) => void }) {
  const kind = value?.kind ?? "asi";
  const abilities = value?.kind === "asi" ? value.abilities : {};
  const spent = Object.values(abilities).reduce((s, v) => s + (v ?? 0), 0);
  return (
    <div className="li" style={{ flexWrap: "wrap" }}>
      <b className="grow" style={{ flexBasis: 116 }}>{label}</b>
      <Segmented label={label} value={kind}
        options={[{value:"asi", label:"Характеристики"}, {value:"feat", label:"Черта"}]}
        onChange={next => onChange(next === "asi" ? {kind:"asi", abilities:{}}
          : {kind:"feat", featId:value?.kind === "feat" ? value.featId : ""})}/>
      <div style={{ flexBasis: "100%" }} />
      {kind === "asi" ? (
        <div className="chips">
          {ABILITIES.map((a) => (
            <Button key={a} pressed={!!abilities[a]} className={`chip${abilities[a] ? " on" : ""}`} disabled={!abilities[a] && (spent >= 2 || scores[a].value >= 20)} onClick={() => {
              const cur = abilities[a] ?? 0;
              const next = { ...abilities };
              if (cur && (cur === 2 || spent >= 2 || scores[a].value >= 20)) delete next[a];
              else if (spent < 2 && scores[a].value < 20) next[a] = cur + 1;
              onChange({ kind: "asi", abilities: next });
            }}>
              {SHORT[a]}{abilities[a] ? ` +${abilities[a]}` : ""}
            </Button>
          ))}
          <Facts items={[{kind:"uses",text:"Распределено "+spent+" из 2"},
            spent===2 && {kind:"reason",text:"Чтобы изменить выбор, снимите одно из улучшений."},
            ...ABILITIES.filter(a=>scores[a].value>=20 && !abilities[a]).map(a=>({kind:"reason" as const,text:SHORT[a]+" · достигнут предел 20"}))]}/>
        </div>
      ) : (
        <>
          <SelectField aria-label="Выберите черту" value={value?.kind === "feat" ? value.featId : ""} onChange={(e) => onChange({ kind: "feat", featId: e.target.value })}>
            <option disabled value="">Выберите черту</option>
            {Object.values(catalog.feats).sort((a, b) => a.name.localeCompare(b.name, "ru")).map((f) => {
              const unmet = f.prereq.some((p) => scores[p.ability].value < p.min);
              return (
                <option key={f.id} value={f.id} disabled={unmet}>
                  {f.name}{f.prereq.length ? ` (${f.prereq.map((p) => `${SHORT[p.ability]} ${p.min}`).join(", ")})` : ""}{f.prereqText ? " *" : ""}
                </option>
              );
            })}
          </SelectField>
          {value?.kind === "feat" && catalog.feats[value.featId] && <div className="feat-description"><MechanicRow kind="feature" title={catalog.feats[value.featId].name} art={"feature:feat:" + value.featId} price={{kind:"selected"}}/><RulesText paras={catalog.feats[value.featId].desc} /></div>}
          {value?.kind === "feat" && catalog.feats[value.featId]?.prereqText && <div className="faint">Требование: {catalog.feats[value.featId].prereqText}</div>}
        </>
      )}
    </div>
  );
}
