import { useSubclassAccess } from "./SubclassAccess";
import { Art } from "./Art";
import { GameRow } from "./GameRow";
import { useTable } from "../table/bridge";
import { requestFeature } from "./featureFocus";
import { GrowthFeature, GrowthRows } from "./LevelUpSummary";
import { changedGrowthInputs } from "../rules/levelUpPreview";
import { CHOICE_KINDS } from "../rules/effects";
import { useMemo, useRef, useState } from "react";
import { catalog } from "../data/catalog";
import { clearForgottenInfusions } from "../rules/profiles/artificer";
import type { Character } from "../rules/character";
import { derive, optionalKey, type Sheet as CharacterSheet } from "../rules/derive";
import { formatMod, rollDie } from "../rules/dice";
import { grantedChoices, optionalFeature } from "../rules/featureOptions";
import { advance, applyLevel, refreshGrowth, cannotAddClass, hasAsi, levelFeatures, optionProblem } from "../rules/levelUp";
import { spellSelectionStatus, subclassSpellAccess } from "../rules/spellselection";
import { ABILITIES } from "../rules/types";
import { useStore } from "../state/store";
import { AsiEditor, subclassLevel } from "./Editor";
import { choiceName, FeatureChoices, type EditCharacter } from "./FeatureChoices";
import { REVELATION, revelationChoice } from "../rules/aasimar";
import { RevelationPicker } from "./Aasimar";
import { RulesText, Sheet } from "./common";
import { EffectChoices, missingFeature, pendingChoices } from "./tabs/FeaturesTab";
import { SpellBrowser, SpellRead } from "./tabs/MagicTab";
import "./levelup.css";

const titles = {
  level: "Класс и хиты", asi: "Характеристики или черта", features: "Умения и навыки",
  spells: "Заклинания", book: "Выбор из книги", review: "Сейчас → После",
};
type Stage = keyof typeof titles;
const abilityNames = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };

interface Props {
  c: Character;
  before: CharacterSheet;
  onClose: () => void;
  onEdit?: () => void;
  onFeatures?: () => void;
}
export function LevelUp(props: Props) {
  const linked = !!useTable()?.project;
  if (linked || props.c.supplement || props.before.level >= 20) return <Sheet open title="Повышение уровня" onClose={props.onClose}>
    {props.before.level >= 20 ? "Уже достигнут 20 уровень." : "Завершите сеанс и измените личный лист."}
  </Sheet>;
  return <LevelDraft key={props.c.id} {...props} />;
}

function LevelDraft({ c: current, before: active, onClose, onEdit, onFeatures }: Props) {
  const [base, setBase] = useState(() => ({ c: current, before: active }));
  const { c, before } = base;
  const changed = current === c ? [] : changedGrowthInputs(c, current);
  const submitted = useRef(false);
  const [warning, setWarning] = useState("");
  const [confirmChange, setConfirmChange] = useState<{ text: string; accept: () => void }>();
  const [spellId, setSpellId] = useState("");
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState(() => advance(c, c.classes[0].classId));
  const [stage, setStage] = useState<Stage>("level");
  const update = useStore((s) => s.update);
  const edit: EditCharacter = (mutate) => setDraft((prev) => {
    const next = structuredClone(prev);
    mutate(next);
    // Changing a new skill must also invalidate its pending expertise choice.
    const fresh = Object.keys(next.choices).filter((id) => catalog.features[id]?.choice?.kind === "expertise" && !c.choices[id]?.length);
    if (fresh.length) {
      const profs = derive(next).profs;
      for (const key of fresh) {
        const removed = next.choices[key].filter((id) => !profs.has(id === "thieves-tools" ? id : "skill-" + id));
        next.choices[key] = next.choices[key].filter((id) => !removed.includes(id));
        next.expertise = next.expertise.filter((id) => !removed.includes(id));
      }
    }
    return next;
  });
  const sheet = useMemo(() => derive(draft), [draft]);
  const e = draft.classes[index];
  const cls = catalog.classes[e.classId];
  const old = c.classes[index];
  const roll = e.hpRolls[e.level - 1];
  const chooseSub = !old?.subclassId && e.level >= subclassLevel(cls.id);
  const sub = catalog.subclasses[e.subclassId ?? ""];
  const accessTo = useSubclassAccess();
  const subclasses = accessTo.visible(cls.subclasses, e.subclassId);
  const optional = Object.values(catalog.features).filter((f) => optionalFeature(f) && f.class === cls.id && f.level === e.level);
  const optKey = optionalKey(cls.id);
  const enabled = draft.choices[optKey] ?? [];
  const key = `${cls.id}:${e.level}`;
  const pick = draft.asi[key];
  const feat = pick?.kind === "feat" ? catalog.feats[pick.featId] : undefined;
  const owner = feat && sheet.owners.find((o) => o.id === "feat:" + feat.id);
  const duplicate = feat && before.feats.some((v) => v.id === feat.id);
  const asiReady = owner ? !duplicate && !pendingChoices(owner, draft) :
    pick?.kind === "asi" && Object.values(pick.abilities).reduce((a, b) => a + b, 0) === 2;
  const gained = levelFeatures(before, sheet, draft, cls.id);
  const revelation = before.level < 3 ? sheet.traits.find(t => t.id === REVELATION) : undefined;
  const form = revelation && revelationChoice(draft, revelation.options);
  const bookPicks = gained.filter((f) => grantedChoices(f).some((g) => g.book));
  const features = gained.filter(f => !bookPicks.includes(f) &&
    (f.choice || f.invocations || grantedChoices(f).length || f.effects?.some(e => CHOICE_KINDS.has(e.k))));
  const automatic = gained.filter(f => !features.includes(f) && !bookPicks.includes(f)
    && !before.features.some(oldFeature => oldFeature.feature.id === f.id) && !f.parent);
  const lost = before.features.filter(({ feature }) => !sheet.features.some(v => v.feature.id === feature.id));
  const bookPending = bookPicks.reduce((n, f) => n + missingFeature(f, draft), 0);
  const skillCount = old ? 0 : cls.multiSkill;
  const extraSkills = draft.skills.filter((id) => !c.skills.includes(id));
  const skillPool = catalog.ref.skills.filter((s) => !sheet.profs.has("skill-" + s.id) || extraSkills.includes(s.id));
  const allowed = skillPool.filter((s) => cls.skillChoice?.from.includes(s.id));
  const skillOptions = allowed.length >= skillCount ? allowed : skillPool;
  const missing = features.reduce((n, f) => n + missingFeature(f, draft), 0) + Math.min(skillCount, skillOptions.length) - extraSkills.length;
  const problems = gained.map((f) => optionProblem(f, draft, e.level, c)).filter(Boolean);
  const caster = sheet.casting.find((v) => v.classId === cls.id);
  const status = caster && spellSelectionStatus(draft, caster, c);
  const access = subclassSpellAccess(draft, cls.id);
  const prior = subclassSpellAccess(c, cls.id);
  const newGranted = [...access.always, ...access.expanded].filter((id) => !prior.always.has(id) && !prior.expanded.has(id));
  const newSpells = draft.spells.filter((s) => s.classId === cls.id && !c.spells.some((p) => p.classId === cls.id && p.id === s.id && p.prepared === s.prepared));
  const oldSpells = c.spells.filter(s => s.classId === cls.id && !draft.spells.some(k => k.classId === cls.id && k.id === s.id));
  const spellsChanged = newSpells.length > 0 || oldSpells.length > 0;
  const steps: Stage[] = ["level"];
  if (hasAsi(cls.id, e.level)) steps.push("asi");
  if (features.length || skillCount || revelation) steps.push("features");
  const priorCaster = before.casting.find(k => k.classId === cls.id);
  // Fixing a missing cantrip removes the last issue. Keep the step in the
  // route through review so the player can also go back and revise the fix.
  const learn = !!caster?.list && (stage === "spells" || spellsChanged || !!status?.book ||
    !!status?.known || !!status?.issues.length || (priorCaster?.cantrips ?? 0) < caster.cantrips);
  if (learn) steps.push("spells");
  if (bookPicks.length) steps.push("book");
  steps.push("review");
  const pos = steps.indexOf(stage);
  const reason = {
    level: chooseSub && !sub ? "Выберите подкласс, чтобы увидеть его умения." : "",
    asi: duplicate ? "Такая черта уже есть у персонажа." : !asiReady ? "Распределите два очка или завершите выбор черты." : "",
    features: revelation && !form ? "Выберите небесное откровение." : problems[0] || (missing > 0 ? `Осталось сделать выборов · ${missing}` : ""),
    spells: status?.issues.join(" ") || "",
    book: bookPending ? "Выберите заклинания из книги для нового умения." : "",
    review: "",
  };
  const blocked = stage === "review" ? steps.find((s) => reason[s]) : undefined;
  const scoreChanges = ABILITIES.map((a) => before.scores[a].value !== sheet.scores[a].value &&
    <div key={a}><span>{abilityNames[a]}</span><b>{before.scores[a].value} ({formatMod(before.mods[a])}) → {sheet.scores[a].value} ({formatMod(sheet.mods[a])})</b></div>);

  const go = (target: Stage) => {
    setStage(target);
  };
  const chooseClass = (id: string) => {
    const accept = () => {
      const next = advance(c, id);
      setIndex(next.classes.findIndex(v => v.classId === id));
      setDraft(next);
      setWarning("");
    };
    if (roll || spellsChanged || pick || (chooseSub && sub) || JSON.stringify(draft.choices) !== JSON.stringify(c.choices))
      setConfirmChange({ text: "Смена класса сбросит выборы и бросок хитов этого повышения.", accept });
    else accept();
  };
  const switchSub = (id: string) => {
    if (id === e.subclassId) return;
    const accept = () => edit(x => {
      if (sub?.casting) x.spells = [...x.spells.filter(s => s.classId !== cls.id), ...c.spells.filter(s => s.classId === cls.id)];
      x.classes[index].subclassId = id || null;
    });
    if (sub && (spellsChanged || JSON.stringify(draft.choices) !== JSON.stringify(c.choices))) {
      const removed = newSpells.map(s => choiceName(s.id)).join(", ");
      setConfirmChange({ text: "При смене специализации будут потеряны её выборы" + (removed ? " · " + removed : "."), accept });
    } else accept();
  };
  const refresh = () => {
    const id = current.classes.some(k => k.classId === cls.id) || !cannotAddClass(current, active, cls.id)
      ? cls.id : current.classes[0].classId;
    const { fresh: refreshed, reset } = refreshGrowth(c, draft, current, id);
    setIndex(refreshed.classes.findIndex(v => v.classId === id));
    setBase({ c: current, before: active });
    setDraft(refreshed);
    setWarning(reset ? "Уровень или связанные выборы изменились. Повторите выбор на обновлённом листе." : "Итоги пересчитаны. Проверьте их перед сохранением.");
    go("level");
  };
  const finish = () => {
    if (blocked) return go(blocked);
    if (stage !== "review") return go(steps[pos + 1]);
    if (submitted.current) return;
    const store = useStore.getState();
    const hero = store.chars[c.id];
    if (store.currentId !== c.id || !hero || changedGrowthInputs(c, hero).length) {
      setWarning("Лист изменился. Перепроверьте условия повышения.");
      return;
    }
    update(c.id, x => {
      submitted.current = applyLevel(x, draft, before, sheet);
      if (submitted.current && cls.id === "artificer") clearForgottenInfusions(x);
    });
    if (!submitted.current) {
      setWarning("Повышение недоступно. Откройте актуальный лист.");
      return;
    }
    const ability = automatic[0] ?? gained[0];
    onClose();
    store.notify({
      text: cls.name + " · уровень " + e.level + (ability ? " · " + ability.name : ""),
      action: onFeatures && ability ? { label: "Умение", run: () => {
        if (useStore.getState().currentId !== c.id) return;
        requestFeature(ability.id);
        onFeatures();
      } } : undefined,
    });
  };
  if (stage === "spells" && caster && !changed.length) return <SpellBrowser c={draft} caster={caster} before={c} onEdit={edit}
    onClose={() => go(steps[pos - 1])} onDone={() => go(steps[pos + 1])} />;
  const footer = changed.length ? <button className="primary" onClick={refresh}>Пересчитать</button> : <>
    <button onClick={pos ? () => go(steps[pos - 1]) : onClose}>{pos ? "Назад" : "Отмена"}</button>
    <button className="primary grow" disabled={!!reason[stage]} onClick={finish}>
      {blocked ? titles[blocked] : stage === "review" ? "Повысить уровень" : "Далее"}
    </button>
  </>;
  return (
    <Sheet key={stage} open onClose={onClose} title={(c.name || "Герой") + " · " + cls.name + " " + (old?.level ?? 0) + "\u00a0→\u00a0" + e.level}
      subtitle={draft.classes.length > 1 ? "Уровень героя " + before.level + " → " + sheet.level : undefined} art={"badge:" + (e.subclassId || cls.id)}
      footer={footer}>
      <div className="level-up" data-step={stage}>
        {confirmChange && <Sheet open title="Изменить выбор?" onClose={() => setConfirmChange(undefined)}
          footer={<><button onClick={() => setConfirmChange(undefined)}>Отмена</button>
            <button className="primary" onClick={() => { confirmChange.accept(); setConfirmChange(undefined); }}>Изменить</button></>}>
          {confirmChange.text}
        </Sheet>}
        {changed.length > 0 && <div className="warn-box" role="alert">Изменился исходный лист · {changed.join(", ")}. Повышение приостановлено.</div>}
        {warning && <div role="status" className="info-box">{warning}</div>}
        <div>
          <div className="up-track" aria-hidden>{steps.map((s, i) => <span key={s} className={i <= pos ? "done" : ""} />)}</div>
          <div className="head"><h2>{titles[stage]}</h2><span className="faint">{pos + 1} из {steps.length}</span></div>
        </div>
        {stage === "level" ? <>
          <label>Повысить уровень класса
            <select aria-label="Повысить уровень класса" value={cls.id} onChange={ev => chooseClass(ev.target.value)}>
              {c.classes.map((v) => <option key={v.classId} value={v.classId}>{catalog.classes[v.classId].name} · {v.level} → {v.level + 1}</option>)}
              <optgroup label="Новый класс · с согласия Мастера">
                {catalog.classList.filter((v) => !c.classes.some((entry) => entry.classId === v.id)).map((v) => {
                  const why = cannotAddClass(c, before, v.id);
                  return <option key={v.id} value={v.id} disabled={!!why}>{v.name}{why ? " · нужно " + why : " · 1"}</option>;
                })}
              </optgroup>
            </select>
          </label>
          <details className="growth-classes">
            <summary>Новый класс · требования</summary>
            <p className="tip">Согласуйте с Мастером. Для первого уровня нового класса нужны характеристики каждого класса героя.</p>
            <div className="game-group">{catalog.classList.filter(v => !c.classes.some(entry => entry.classId === v.id)).map(v => {
              const why = cannotAddClass(c, before, v.id);
              return <GameRow key={v.id} art={"badge:" + v.id} title={v.name} detail={why ? "Нужно " + why : "Можно добавить"}
                muted={!!why} onTap={why ? undefined : () => chooseClass(v.id)} />;
            })}</div>
          </details>
          {!old && <p className="tip">Мультиклассирование согласуйте с Мастером. Умения и доступные заклинания зависят от уровня каждого класса.</p>}
          <div className="head"><b>Максимум хитов</b><span className="pill accent">{before.hpMax.value} → {sheet.hpMax.value}</span></div>
          {c.hp.maxOverride != null ? <div className="warn-box">Максимум хитов задан вручную в редакторе.
            {onEdit && <button className="small" onClick={() => { onClose(); onEdit(); }}>В редактор без повышения</button>}</div> : <>
            <div className="row">
              <button className={roll == null ? "grow primary" : "grow"} onClick={() => edit((x) => { x.classes[index].hpRolls[e.level - 1] = null; })}>Среднее · {cls.hitDie / 2 + 1}</button>
              <button className={roll != null ? "grow primary" : "grow"} onClick={() => {
                const result = rollDie(cls.hitDie);
                edit((x) => { x.hpMethod = "rolled"; x.classes[index].hpRolls[e.level - 1] = result; });
              }}>{roll != null ? `к${cls.hitDie} · выпало ${roll}` : `Бросить к${cls.hitDie}`}</button>
            </div>
            <div className="tip">Добавляется модификатор Телосложения ({formatMod(sheet.mods.con)}). Минимальная прибавка за уровень — 1 хит.</div>
          </>}
          {chooseSub && accessTo.approval(cls.subclasses, e.subclassId)}
          {chooseSub && <label>Подкласс
            <select aria-label="Подкласс" value={e.subclassId ?? ""} onChange={ev => switchSub(ev.target.value)}>
              <option value="">Выберите подкласс</option>
              {subclasses.map((s) => <option key={s} value={s}>{catalog.subclasses[s].name}</option>)}
            </select>
          </label>}
          {chooseSub && <div className="game-group">{subclasses.map(id =>
            <GameRow key={id} art={"badge:" + id} title={catalog.subclasses[id].name}
              detail={catalog.subclasses[id].source?.toUpperCase()} selected={e.subclassId === id} onTap={() => switchSub(id)} />
          )}</div>}
          {chooseSub && sub && <div className="up-desc"><RulesText paras={sub.desc} /></div>}
          <GrowthRows c={draft} before={before} sheet={sheet} group="preview" />
          {automatic.map(f => <GrowthFeature key={f.id} f={f} c={draft} />)}
          {optional.length > 0 && <details className="pick-detail">
            <summary>Варианты из «Котла Таши» · {optional.length}</summary>
            <p className="tip">Включайте с согласия Мастера. Некоторые умения заменяют обычные.</p>
            {optional.map((f) => <div key={f.id}><label className="pick-line"><input type="checkbox" checked={enabled.includes(f.id)}
              onChange={() => edit((x) => { x.choices[optKey] = enabled.includes(f.id) ? enabled.filter((id) => id !== f.id) : [...enabled, f.id]; })} /><Art art={"feature:" + f.id} size={36} /> {f.name}</label>
              <RulesText paras={f.desc} /></div>)}
          </details>}
        </> : <div className="tip">{cls.name} · {e.level}{sub && " · " + sub.name}</div>}
        {stage === "asi" && <>
          <p className="tip">Прибавьте 2 к одной характеристике или по 1 к двум разным, максимум до 20. С согласия Мастера можно взять черту.</p>
          <AsiEditor label="Улучшение" value={pick} scores={sheet.scores} onChange={(value) => edit((x) => {
            if (value) x.asi[key] = value;
            else delete x.asi[key];
          })} />
          {owner && !duplicate && <EffectChoices owner={owner} c={draft} sheet={sheet} onEdit={edit} />}
          <div className="up-stats">{scoreChanges}</div>
        </>}
        {stage === "features" && <>
          {revelation && <div className="card">
            <h3>{revelation.name}</h3>
            <RevelationPicker c={draft} upd={edit} />
          </div>}
          {skillCount > 0 && <section>
            <h3>Навык нового класса · {extraSkills.length}/{skillCount}</h3>
            {skillOptions.map((s) => <label key={s.id} className="pick-line">
              <input type="radio" name="multiclass-skill" checked={extraSkills.includes(s.id)} onChange={() => edit((x) => { x.skills = [...c.skills, s.id]; })} />
              <span>{s.name}<span className="tip">{s.desc?.[0]}</span></span></label>)}
          </section>}
          {features.map((f) => {
            const need = missingFeature(f, draft);
            return <section key={f.id} data-feature={f.id}>
              <GrowthFeature c={draft} f={f} embedded />
              {need > 0 && <div className="tip">Осталось выбрать · {need}</div>}
              {(f.choice || f.invocations || grantedChoices(f).length > 0) &&
                <FeatureChoices f={f} c={draft} sheet={sheet} edit={edit} before={c} />}
              {f.effects?.length ? <EffectChoices owner={{ id: f.id, name: f.name, classId: cls.id, effects: f.effects }} c={draft} sheet={sheet} onEdit={edit} /> : null}
            </section>;
          })}
        </>}
        {stage === "book" && bookPicks.map(f => <section key={f.id}>
          <h3>{f.name}</h3>
          <FeatureChoices f={f} c={draft} sheet={sheet} edit={edit} before={c} />
        </section>)}
        {stage === "review" && <>
          <GrowthRows c={draft} before={before} sheet={sheet} group="numbers" onEdit={() => go("level")} />
          {revelation && form && <GameRow title={sheet.traits.find(t => t.id === form)?.name} art={"feature:trait:" + form}
            detail={revelation.name} onTap={() => go("features")} price="Изменить" />}
          {feat && <GameRow title={feat.name} art={"feature:feat:" + feat.id} onTap={() => go("asi")} price="Изменить" />}
          {gained.length > 0 && <div><h3>Умения</h3>
            {[...automatic, ...features, ...bookPicks].map(f => <GrowthFeature key={f.id} c={draft} f={f}
              onEdit={features.includes(f) ? () => go("features") : bookPicks.includes(f) ? () => go("book") : undefined} />)}
          </div>}
          {lost.map(({ feature }) => <GrowthFeature key={feature.id} c={c} f={feature} lost />)}
          <GrowthRows c={draft} before={before} sheet={sheet} group="resources" />
          {oldSpells.length > 0 && <div className="warn-box">Убраны при замене · {oldSpells.map(s => choiceName(s.id)).join(", ")}. При отмене сохранятся.</div>}
          {newSpells.length > 0 && <div><h3>Выбранные заклинания</h3>
            {newSpells.map(s => <GameRow key={s.id} title={choiceName(s.id)} art={"spell:" + s.id}
              detail={!catalog.spells[s.id]?.level ? "Заговор" : !caster?.prepared ? "Изучено" : s.prepared ? "Подготовлено" : "В книге · не подготовлено"}
              onInfo={() => setSpellId(s.id)} onTap={() => setSpellId(s.id)}
              control={<button className="small" onClick={() => go("spells")}>Изменить</button>} />)}
          </div>}
          {newGranted.length > 0 && <div><h3>{access.expanded.size ? "Добавлено в список класса" :
            caster?.known != null ? "Сверх лимита известных" : "Всегда подготовлены"}</h3>
            {newGranted.map(id => <GameRow key={id} title={choiceName(id)} art={"spell:" + id}
              detail={access.name} onTap={() => setSpellId(id)} />)}
          </div>}
          {spellId && <SpellRead c={draft} id={spellId} classId={cls.id} onClose={() => setSpellId("")} />}
          <div className="tip">Потерянные хиты и потраченные ресурсы сохранятся. До подтверждения можно вернуться назад или закрыть окно без сохранения.</div>
        </>}
        {reason[stage] && <div className="info-box" role="status">{reason[stage]}</div>}
      </div>
    </Sheet>
  );
}
