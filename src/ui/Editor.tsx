import { growthNumbers } from "../rules/levelUpPreview";
import { useSubclassAccess } from "./SubclassAccess";
import { abilityImprovements, cannotAddClass } from "../rules/levelUp";
import { AASIMAR, REVELATION, raceSize } from "../rules/aasimar";
import { AasimarOptions, defaultBonuses, RevelationPicker } from "./Aasimar";
import { BackgroundActions } from "./CustomBackground";
import { backgroundOf, customOf } from "../rules/background";
import { useMemo, useRef, useState } from "react";
import { STANDARD_ARRAY, totalLevel, type AsiChoice, type Character } from "../rules/character";
import { derive } from "../rules/derive";
import { Art } from "./Art";
import { ApplyButton, Facts, MechanicPrice, MechanicRow } from "./library/Mechanics";
import { StatScore, ProficiencyMark } from "./library/StatScore";
import { growthFacts } from "./LevelUpSummary";
import { assignGroup, expiredBuild, finishEditing, rollAbilityGroup, type AssignedGroup } from "./Editor.model";
import "./Editor.css";
import { defaultSubrace } from "../rules/choices";
import { ABILITIES, type Ability } from "../rules/types";
import { catalog } from "../data/catalog";
import { rollDie } from "../rules/dice";
import { useStore } from "../state/store";
import { Counter, RulesText } from "./common";
import { bookLabel } from "./tabs/FeaturesTab";
import { PointBuy, useAbilityMethod } from "./PointBuy";
import { pointBuyState, type AbilityMethod as Method } from "../rules/pointbuy";

const FULL: Record<Ability, string> = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };
const SHORT: Record<Ability, string> = { str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", int: "ИНТ", wis: "МДР", cha: "ХАР" };

/** class level at which the subclass is chosen (first level that lists a subclass feature) */
export function subclassLevel(classId: string): number {
  const subs = catalog.classes[classId]?.subclasses ?? [];
  const lv = Math.min(...subs.map((s) => catalog.subclasses[s]?.levels[0]?.level ?? 99));
  return Number.isFinite(lv) && lv < 99 ? lv : 3;
}

export function Editor({ c: source, fresh = false, onDone }: { c: Character; fresh?: boolean; onDone: () => void }) {
  const update = useStore((s) => s.update);
  const notify = useStore((s) => s.notify);
  const [original] = useState(source);
  const accessTo = useSubclassAccess();
  const [c, setDraft] = useState(() => structuredClone(source));
  const [manual, setManual] = useState<Partial<Record<Ability, string>>>({});
  const [assigned, setAssigned] = useState<AssignedGroup>({});
  const [rolled, setRolled] = useState<ReturnType<typeof rollAbilityGroup>[]>();
  const submitted = useRef(false);
  const upd = (f: (x: Character) => void) => {
    const next = structuredClone(c);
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
  const stale = original !== source;
  const invalid = pointBuyInvalid || manualInvalid || stale;
  const finish = () => {
    if (invalid || submitted.current) return;
    const current = useStore.getState();
    if (current.currentId !== original.id || current.chars[original.id] !== original) return;
    submitted.current = true;
    update(c.id, hero => { finishEditing(hero, c, fresh); });
    if (removed.summary) notify({
      text: "Убраны недоступные выборы · " + removed.summary,
      action: { label: "Отменить", run: () => update(c.id, x => {
        x.choices = { ...removed.choices, ...x.choices };
        x.asi = { ...removed.asi, ...x.asi };
      }) },
    });
    onDone();
  };
  const race = catalog.races[c.raceId];
  const level = totalLevel(c);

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
  const jump = (id: string) => {
    const section = document.getElementById("edit-" + id);
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "start" });
  };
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
        <button type="button" className="ghost small" onClick={onDone}>Отмена</button>
        <div className="title"><b>Редактор</b><span>{c.name} · ур. {level}</span></div>
        <ApplyButton className="small" onClick={finish} disabled={invalid}>Готово</ApplyButton>
      </div>
      <div className="content">
        <details className="editor-jump">
          <summary>Разделы редактора</summary>
          <nav aria-label="Разделы редактора">{Object.entries(sectionNames)
            .filter(([id]) => id !== "improvements" || asiSlots.length)
            .map(([id, name]) => <button type="button" key={id} onClick={() => jump(id)}>{name}</button>)}</nav>
        </details>
        {firstChange && <div className="editor-summary" role="status">
          {firstChange.label} <Facts items={growthFacts(firstChange)}/>
        </div>}
        {blocked && <button className="secondary" onClick={() => jump("abilities")}>
          {pointBuyInvalid ? "Проверьте покупку характеристик" : "Введите значения от 1 до 30"}
        </button>}
        {stale && <div className="warn-box" role="alert">Пока вы редактировали героя, лист изменился. Закройте редактор и откройте его на обновлённых данных.</div>}
        {(removed.summary || lost.length > 0) && <div className="warn-box editor-loss" role="status">
          {removed.summary && <div>При сохранении будут убраны выборы · {removed.summary}.</div>}
          {lost.length > 0 && <details><summary>Умения, которые станут недоступны · {lost.length}</summary>
            {lost.map(({ feature }) => <div key={feature.id}>{feature.name}</div>)}
          </details>}
          <div>«Отмена» вернёт исходный лист.</div>
          <button className="small" onClick={() => jump("classes")}>Проверить классы</button>
          <button className="small" onClick={() => jump("race")}>Проверить расу</button>
        </div>}
        <div className="card" id="edit-identity" tabIndex={-1}>
          <label>Имя персонажа</label>
          <input aria-label="Имя персонажа" value={c.name} onChange={(e) => upd((x) => (x.name = e.target.value))} />
          <div className="grid2" style={{ marginTop: 8 }}>
            <div>
              <label>Игрок</label>
              <input aria-label="Игрок" value={c.player} onChange={(e) => upd((x) => (x.player = e.target.value))} />
            </div>
            <div>
              <label>Мировоззрение</label>
              <select aria-label="Мировоззрение" value={c.alignment ?? ""} onChange={(e) => upd((x) => (x.alignment = e.target.value || null))}>
                <option value="">—</option>
                {catalog.ref.alignments.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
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
            <select aria-label="Раса"
              value={c.raceId}
              onChange={(e) => upd((x) => {
                x.raceId = e.target.value;
                x.subraceId = defaultSubrace(e.target.value);
                x.raceBonusChoice = x.raceId === AASIMAR ? defaultBonuses(x.classes[0].classId) : [];
                if (x.turn) delete x.turn.revelation;
              })}
            >
              {[...catalog.raceList].sort((a, b) => a.name.localeCompare(b.name, "ru")).map((r) => (
                <option key={r.id} value={r.id}>{r.name}{r.source && r.source !== "srd" ? ` (${bookLabel(r.source)})` : ""}</option>
              ))}
            </select>
            {race?.subraces.length ? (
              <select aria-label="Разновидность" value={c.subraceId ?? ""} onChange={(e) => upd((x) => { x.subraceId = e.target.value || null; })}>
                {!race.subraces.some((s) => catalog.subraces[s]?.source === "srd") && <option value="">Обычный</option>}
                {race.subraces.map((s) => (
                  <option key={s} value={s}>{catalog.subraces[s]?.name}{catalog.subraces[s]?.source !== "srd" ? ` (${bookLabel(catalog.subraces[s]?.source)})` : ""}</option>
                ))}
              </select>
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
                  <button key={a} aria-pressed={c.raceBonusChoice.includes(a)} className={`chip${c.raceBonusChoice.includes(a) ? " on" : ""}`} onClick={() => upd((x) => {
                    x.raceBonusChoice = x.raceBonusChoice.includes(a) ? x.raceBonusChoice.filter((y) => y !== a) : [...x.raceBonusChoice, a].slice(-race.bonusChoice!.n);
                  })}>{SHORT[a]}</button>
                ))}
              </div>
            </div>
          )}
          <details style={{ marginTop: 8 }}>
            <summary className="faint">О расе</summary>
            <RulesText paras={[...(race?.desc ?? []), race?.age, race?.alignment, race?.sizeDesc, race?.languageDesc].filter(Boolean) as string[]} />
          </details>
        </div>

        <div className="card" id="edit-classes" tabIndex={-1}>
          <div className="head"><h2>Классы</h2><span className="faint">Уровень {before.level === level ? level : before.level + " → " + level}</span></div>
          <div className="editor-summary" role="status">
            Хиты {before.hpMax.value}{before.hpMax.value !== sheet.hpMax.value && " → " + sheet.hpMax.value}
            {" · "}КД {before.ac.value}{before.ac.value !== sheet.ac.value && " → " + sheet.ac.value}
          </div>
          {c.classes.map((e, i) => {
            const cls = catalog.classes[e.classId];
            const subLv = subclassLevel(e.classId);
            return (
              <div key={i} className="li" style={{ flexWrap: "wrap" }}>
                <MechanicRow kind="class" title={cls.name+" · "+e.level} art={"badge:"+(e.subclassId || e.classId)} size={38}
                  detail={i ? "Спасброски даёт первый класс" : "Первый класс · спасброски " + cls.saves.map(s => SHORT[s]).join(", ")}
                  price={{kind:"die",die:cls.hitDie,text:"Кость Хитов к"+cls.hitDie}}/>
                <select aria-label={"Класс " + (i + 1)} className="editor-career" value={e.classId} onChange={(ev) => upd((x) => { x.classes[i] = { classId: ev.target.value, subclassId: null, level: x.classes[i].level, hpRolls: [] }; })}>
                  {catalog.classList.map((k) => <option key={k.id} value={k.id} disabled={k.id !== e.classId && c.classes.some((y) => y.classId === k.id)}>{k.name}</option>)}
                </select>
                <Counter value={e.level} min={1} max={20 - (level - e.level)} onChange={(v) => upd((x) => {
                  x.classes[i].level = v;
                  if (v < subLv) x.classes[i].subclassId = null;
                })} />
                {i > 0 && <ApplyButton intent="danger" className="small" aria-label={"Убрать класс " + cls.name} onClick={() => upd((x) => x.classes.splice(i, 1))}>✕</ApplyButton>}
                {e.level >= subLv && accessTo.approval(cls.subclasses, e.subclassId)}
                {e.level >= subLv ? (
                  <select aria-label={"Подкласс · " + cls.name} value={e.subclassId ?? ""} onChange={(ev) => upd((x) => (x.classes[i].subclassId = ev.target.value || null))}>
                    <option value="">— подкласс не выбран —</option>
                    {accessTo.visible(cls.subclasses, e.subclassId).map((s) => (
                      <option key={s} value={s}>{catalog.subclasses[s]?.name} ({bookLabel(catalog.subclasses[s]?.source)})</option>
                    ))}
                  </select>
                ) : (
                  <span className="faint">Подкласс выбирается на {subLv} уровне.</span>
                )}
              </div>
            );
          })}
          {level < 20 && (
            <details style={{ marginTop: 8 }}>
              <summary className="faint">+ Мультикласс</summary>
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
            </details>
          )}
          <div className="faint" style={{ marginTop: 6 }}>В скобках — книга: SRD, КИ (Книга игрока), Занатар, Таша и другие.</div>
        </div>

        <div className="card" id="edit-abilities" tabIndex={-1}>
          <div className="head"><h2>Характеристики</h2></div>
          {scoreSummary && <div className="editor-summary">{scoreSummary}</div>}
          <div className="ability-methods" aria-label="Способ определения характеристик">
            {(["standard", "pointbuy", "roll", "manual"] as Method[]).map((m) => (
              <button key={m} className={method === m ? "on" : ""} aria-pressed={method === m} onClick={() => setMethod(m)}>
                {{ standard: "Стандарт", pointbuy: "Покупка", roll: "Бросок", manual: "Вручную" }[m]}
              </button>
            ))}
          </div>
          {method === "standard" && (
            <div className={stdOk ? "faint" : "info-box"} style={{ marginBottom: 6 }}>
              Распределите 15, 14, 13, 12, 10, 8. Если значение уже занято (⇄), характеристики поменяются местами.
              {!stdOk && <button className="small" style={{ marginLeft: 8 }} onClick={() => upd((x) => ABILITIES.forEach((b, i) => (x.base[b] = STANDARD_ARRAY[i])))}>Заполнить по порядку</button>}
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
          {manualInvalid && <p role="alert" className="warn-box">Введите целое число от 1 до 30 в выделенных полях.</p>}
          {method !== "pointbuy" && <div className="list">
            {ABILITIES.map((a) => {
              const final = sheet.scores[a].value;
              return (
                <div className="li editor-score" key={a}>
                  <span className="editor-score-name">{FULL[a]}</span>
                  {method === "standard" ? (
                    <select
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
                        <option key={v} value={v}>{v}{usedStd(a).includes(v) && v !== c.base[a] ? " ⇄" : ""}</option>
                      ))}
                    </select>
                  ) : method === "roll" && rolled ? (
                    <select aria-label={"Бросок · " + FULL[a]} value={assigned[a] ?? ""} onChange={(e) => {
                      const next = assignGroup(assigned, a, Number(e.target.value));
                      setAssigned(next);
                      upd(x => { for (const b of ABILITIES) if (next[b] != null) x.base[b] = rolled[next[b]].value; });
                    }} style={{ maxWidth: "8rem" }}>
                      <option value="" disabled>Выбрать</option>
                      {rolled.map(({ value }, i) => <option key={i} value={i}>{value} · №{i + 1}</option>)}
                    </select>
                  ) : method === "manual" ? (
                    <input className="editor-number" inputMode="numeric" aria-label={"База · " + FULL[a]}
                      aria-invalid={!validScore(manual[a] ?? String(c.base[a]))} value={manual[a] ?? c.base[a]}
                      onChange={e => {
                        const value = e.target.value;
                        setManual({ ...manual, [a]: value });
                        if (validScore(value)) upd(x => { x.base[a] = Number(value); });
                      }} />
                  ) : (
                    <Counter value={c.base[a]} min={1} max={30} onChange={(v) => upd((x) => (x.base[a] = v))} />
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
            {asiSlots.map((s) => <AsiEditor key={s.key} label={s.label} value={c.asi[s.key]} scores={sheet.scores} onChange={(v) => upd((x) => { if (v) x.asi[s.key] = v; else delete x.asi[s.key]; })} />)}
            <div className="faint">Выборы внутри черты (характеристика, навыки) — на вкладке «Умения».</div>
          </div>
        )}

        <div className="card" id="edit-background" tabIndex={-1}>
          <div className="head"><h2>Предыстория</h2>{c.backgroundId && <Art art={"background:" + c.backgroundId} size={36} />}</div>
          {comparison(backgroundOf(original)?.name ?? "Без предыстории", bg?.name ?? "Без предыстории")}
          <select aria-label="Предыстория" value={c.backgroundId ?? ""} onChange={(e) => upd((x) => (x.backgroundId = e.target.value || null))}>
            {Object.values(catalog.backgrounds).sort((a, b) => a.name.localeCompare(b.name, "ru")).map((b) => (
              <option key={b.id} value={b.id}>{b.name} ({bookLabel(b.source)})</option>
            ))}
            <option value="">{c.customBackground?.name ?? "Своя предыстория"}</option>
          </select>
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
                <button aria-pressed={on} disabled={fixed} key={s.id} className={`chip${on ? " on" : ""}`} style={{ opacity: fixed ? 0.7 : 1, fontWeight: fromClass ? 600 : 400 }} onClick={() => !fixed && toggleSkill(s.id)}>
                  <ProficiencyMark prof={sheet.skills[s.id].prof}/> {s.name}{fixed ? " ✓" : ""}
                </button>
              );
            })}
          </div>
          <div className="faint" style={{ marginTop: 6 }}>✓ — от расы или предыстории. Жирным — навыки из списка класса.</div>
        </div>

        <div className="card" id="edit-languages" tabIndex={-1}>
          <div className="head"><h2>Языки</h2><span className="pill">{c.languages.length}/{langBudget} на выбор</span></div>
          <div className="chips">
            {comparison(original.languages.length, c.languages.length)}
            {catalog.ref.languages.map((l) => {
              const fixed = raceLangs.has(l.id);
              const on = fixed || c.languages.includes(l.id);
              return (
                <button aria-pressed={on} disabled={fixed} key={l.id} className={`chip${on ? " on" : ""}`} style={{ opacity: fixed ? 0.7 : 1 }} onClick={() => !fixed && upd((x) => (x.languages = x.languages.includes(l.id) ? x.languages.filter((y) => y !== l.id) : [...x.languages, l.id]))}>
                  {l.name}{fixed ? " ✓" : ""}
                </button>
              );
            })}
          </div>
        </div>

        <div className="card" id="edit-hp" tabIndex={-1}>
          <h2>Хиты</h2>
          {comparison(before.hpMax.value, sheet.hpMax.value)}
          <div className="seg" style={{ marginBottom: 8 }}>
            <button className={c.hpMethod === "average" ? "on" : ""} onClick={() => upd((x) => (x.hpMethod = "average"))}>Среднее</button>
            <button className={c.hpMethod === "rolled" ? "on" : ""} onClick={() => upd((x) => (x.hpMethod = "rolled"))}>Бросок</button>
          </div>
          <div className="faint">1 уровень — максимум Кости Хитов. Дальше {c.hpMethod === "average" ? "среднее значение (половина кости + 1)" : "результат броска за каждый уровень"} + модификатор ТЕЛ.</div>
          {c.hpMethod === "rolled" && c.classes.map((e, ci) => {
            const d = catalog.classes[e.classId].hitDie;
            // the first class's 1st level is always the maximum, so it is not rolled
            const levels = Array.from({ length: e.level }, (_, k) => k + 1).filter((lvl) => ci > 0 || lvl > 1);
            if (!levels.length) return null;
            return (
              <div key={ci} style={{ marginTop: 8 }}>
                <div className="faint">{catalog.classes[e.classId].name} <Facts items={{kind:"die",die:d}}/></div>
                <div className="row wrap">
                  {levels.map((lvl) => (
                    <div key={lvl} style={{ width: 64 }}>
                      <label>ур. {lvl}</label>
                      <input
                        inputMode="numeric"
                        value={e.hpRolls[lvl - 1] ?? ""}
                        placeholder={String(d / 2 + 1)}
                        onChange={(ev) => upd((x) => {
                          const n = Math.max(1, Math.min(d, Number(ev.target.value) || 0));
                          x.classes[ci].hpRolls[lvl - 1] = ev.target.value ? n : null;
                        })}
                      />
                    </div>
                  ))}
                  <ApplyButton intent="secondary" className="small" onClick={() => upd((x) => { for (const lvl of levels) x.classes[ci].hpRolls[lvl - 1] = rollDie(d); })}>Бросить все</ApplyButton>
                </div>
              </div>
            );
          })}
          <div style={{ marginTop: 8 }}>Максимум хитов: <b>{sheet.hpMax.value}</b></div>
          <label style={{ marginTop: 8 }}>
            <input type="checkbox" checked={c.hp.maxOverride != null} onChange={(e) => upd((x) => (x.hp.maxOverride = e.target.checked ? sheet.hpMax.value : null))} /> Задать максимум вручную
          </label>
          {c.hp.maxOverride != null && (
            <input inputMode="numeric" value={c.hp.maxOverride} onChange={(e) => upd((x) => (x.hp.maxOverride = Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)))} />
          )}
        </div>

        <ApplyButton onClick={finish} disabled={invalid}>
          Готово
        </ApplyButton>
      </div>
    </div>
  );
}

export function AsiEditor({ label, value, scores, onChange }: { label: string; value: AsiChoice | undefined; scores: Record<Ability, { value: number }>; onChange: (v: AsiChoice | null) => void }) {
  const kind = value?.kind ?? "asi";
  const abilities = value?.kind === "asi" ? value.abilities : {};
  const spent = Object.values(abilities).reduce((s, v) => s + (v ?? 0), 0);
  return (
    <div className="li" style={{ flexWrap: "wrap" }}>
      <b className="grow" style={{ flexBasis: 116 }}>{label}</b>
      <div className="seg">
        <button className={kind === "asi" ? "on" : ""} onClick={() => onChange({ kind: "asi", abilities: {} })}>Характеристики</button>
        <button className={kind === "feat" ? "on" : ""} onClick={() => onChange({ kind: "feat", featId: value?.kind === "feat" ? value.featId : "" })}>Черта</button>
      </div>
      <div style={{ flexBasis: "100%" }} />
      {kind === "asi" ? (
        <div className="chips">
          {ABILITIES.map((a) => (
            <button key={a} aria-pressed={!!abilities[a]} className={`chip${abilities[a] ? " on" : ""}`} disabled={!abilities[a] && (spent >= 2 || scores[a].value >= 20)} onClick={() => {
              const cur = abilities[a] ?? 0;
              const next = { ...abilities };
              if (cur && (cur === 2 || spent >= 2 || scores[a].value >= 20)) delete next[a];
              else if (spent < 2 && scores[a].value < 20) next[a] = cur + 1;
              onChange({ kind: "asi", abilities: next });
            }}>
              {SHORT[a]}{abilities[a] ? ` +${abilities[a]}` : ""}
            </button>
          ))}
          <Facts items={[{kind:"uses",text:"Распределено "+spent+" из 2"},
            spent===2 && {kind:"reason",text:"Чтобы изменить выбор, снимите одно из улучшений."},
            ...ABILITIES.filter(a=>scores[a].value>=20 && !abilities[a]).map(a=>({kind:"reason" as const,text:SHORT[a]+" · достигнут предел 20"}))]}/>
        </div>
      ) : (
        <>
          <select aria-label="Выберите черту" value={value?.kind === "feat" ? value.featId : ""} onChange={(e) => onChange({ kind: "feat", featId: e.target.value })}>
            <option disabled value="">Выберите черту</option>
            {Object.values(catalog.feats).sort((a, b) => a.name.localeCompare(b.name, "ru")).map((f) => {
              const unmet = f.prereq.some((p) => scores[p.ability].value < p.min);
              return (
                <option key={f.id} value={f.id} disabled={unmet}>
                  {f.name}{f.prereq.length ? ` (${f.prereq.map((p) => `${SHORT[p.ability]} ${p.min}`).join(", ")})` : ""}{f.prereqText ? " *" : ""}
                </option>
              );
            })}
          </select>
          {value?.kind === "feat" && catalog.feats[value.featId] && <div className="feat-description"><MechanicRow kind="feature" title={catalog.feats[value.featId].name} art={"feature:feat:" + value.featId} price={{kind:"selected"}}/><RulesText paras={catalog.feats[value.featId].desc} /></div>}
          {value?.kind === "feat" && catalog.feats[value.featId]?.prereqText && <div className="faint">Требование: {catalog.feats[value.featId].prereqText}</div>}
        </>
      )}
    </div>
  );
}
