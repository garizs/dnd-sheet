import { heroLevelLimit } from "@garizs/dnd-core/progression";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { CheckboxField, RadioField, SelectField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { useSubclassAccess } from "./SubclassAccess";
import { ApplyButton, ConfirmButtons, Facts, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { Balance } from "@garizs/dnd-ui/Cost";
import { useTable } from "../table/bridge";
import { requestFeature } from "./featureFocus";
import { GrowthFeature, GrowthRows } from "./LevelUpSummary";
import { changedGrowthInputs } from "../rules/levelUpPreview";
import { CHOICE_KINDS } from "../rules/effects";
import { useEffect, useMemo, useRef, useState } from "react";
import { catalogFor } from "../data/personal";
import { library, needsBooks } from "../table/heroSupplement";
import { clearForgottenInfusions } from "../rules/profiles/artificer";
import { cloneHero, type Character } from "../rules/character";
import { derive, optionalKey, type Sheet as CharacterSheet } from "../rules/derive";
import { formatMod } from "../rules/dice";
import { grantedChoices, optionalFeature } from "../rules/featureOptions";
import { advance, applyLevel, raiseLevel, refreshGrowth, cannotAddClass, grownOver, hasAsi, levelFeatures, optionProblem } from "../rules/levelUp";
import { spellSelectionStatus, subclassSpellAccess } from "../rules/spellselection";
import { ABILITIES } from "../rules/types";
import { useStore } from "../state/store";
import { AsiEditor, subclassLevel } from "./Editor";
import { catalogChoiceName, FeatureChoices, spellChoice, type EditCharacter } from "./FeatureChoices";
import { REVELATION, revelationChoice } from "../rules/aasimar";
import { RevelationPicker } from "./Aasimar";
import { Aside } from "@garizs/dnd-ui/Sheet";
import { RulesText } from "./common";
import { EffectChoices, missingFeature, pendingChoices } from "./tabs/FeaturesTab";
import { SpellBrowser, SpellRead } from "./tabs/MagicTab";
import { begunLevel, dropLevel, keepLevel, restLevel } from "./levelMemory";
import { useCommit, type CommitHero } from "./useCommit";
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
  /** At the table: the level goes there, and the window waits for the answer. */
  commit?: CommitHero;
  /** Something else has the screen: nothing is shown, and everything chosen stays. */
  hidden?: boolean;
}
export const LevelUp = ({ hidden = false, ...props }: Props) => <Aside on={hidden}><Level {...props} /></Aside>;

type Shown = Omit<Props, "hidden">;
function Level(props: Shown) {
  // Without `commit` nobody asks the GM, and at the table the level is his to give.
  const locked = !!useTable()?.seated && !props.commit;
  if (locked || props.before.level >= heroLevelLimit) return <MechanicCard kind="class" mode="blocked" open title="Повышение уровня" onClose={props.onClose}>
    {props.before.level >= heroLevelLimit ? "Предел уровня · " + heroLevelLimit : "Новый уровень за столом даёт мастер."}
  </MechanicCard>;
  return <LevelDraft key={props.c.id} {...props} />;
}

function LevelDraft({ c: current, before: active, onClose: shut, onEdit, onFeatures, commit }: Shown) {
  // The page may have been closed in the middle of the choice.
  const [begun] = useState(() => begunLevel(current));
  const onClose = () => { restLevel(); shut(); };
  const [base, setBase] = useState(() => ({ c: current, before: active }));
  const { pending, status: answer, send, forget } = useCommit(commit);
  // The answer of the table brings the hero of the new level before the window closes: it is not an outside change.
  const changed = pending || current === base.c ? [] : changedGrowthInputs(base.c, current, !!commit);
  // Hits and slots go on changing at the table. The comparison shows them as they are.
  const follows = !!commit && !pending && !changed.length;
  const { c, before } = follows ? { c: current, before: active } : base;
  const submitted = useRef(false);
  const [warning, setWarning] = useState("");
  const [confirmChange, setConfirmChange] = useState<{ text: string; accept: () => void }>();
  const [spellId, setSpellId] = useState("");
  const [index, setIndex] = useState(begun?.index ?? 0);
  const [proposed, setDraft] = useState(() => begun ? grownOver(c, begun.growth) : advance(c, c.classes[0].classId));
  const draft = useMemo(() => follows ? grownOver(current, proposed) : proposed, [follows, current, proposed]);
  const catalog = catalogFor(draft);
  const [stage, setStage] = useState<Stage>(begun && begun.stage in titles ? begun.stage as Stage : "level");
  useEffect(() => { if (!submitted.current) keepLevel(c, proposed, index, stage); }, [proposed, index, stage]);
  const update = useStore((s) => s.update);
  const edit: EditCharacter = (mutate) => setDraft((prev) => {
    const next = cloneHero(prev);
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
  const chooseSub = !old?.subclassId && e.level >= subclassLevel(cls.id, catalog);
  const sub = catalog.subclasses[e.subclassId ?? ""];
  const accessTo = useSubclassAccess(catalog);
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
  const bookPicks = gained.filter((f) => grantedChoices(f, catalog).some((g) => g.book));
  const features = gained.filter(f => !bookPicks.includes(f) &&
    (f.choice || f.invocations || grantedChoices(f, catalog).length || f.effects?.some(e => CHOICE_KINDS.has(e.k))));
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
  if (hasAsi(cls.id, e.level, catalog)) steps.push("asi");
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
  // Without the book the hero would grow and silently miss what his subclass gives. Another class of his is no hindrance.
  const noBook = needsBooks({ ...draft, classes: [e] });
  const reason = {
    level: noBook ? "Для повышения нужен новый файл из дома: данных книги нет." : chooseSub && !sub ? "Выберите подкласс, чтобы увидеть его умения." : "",
    asi: duplicate ? "Такая черта уже есть у персонажа." : !asiReady ? "Распределите два очка или завершите выбор черты." : "",
    features: revelation && !form ? "Выберите небесное откровение." : problems[0] || (missing > 0 ? `Осталось сделать выборов · ${missing}` : ""),
    spells: status?.issues.join(" ") || "",
    book: bookPending ? "Выберите заклинания из книги для нового умения." : "",
    review: "",
  };
  const blocked = stage === "review" ? steps.find((s) => reason[s]) : undefined;
  const scoreChanges = ABILITIES.map((a) => before.scores[a].value !== sheet.scores[a].value &&
    <div key={a}><span>{abilityNames[a]}</span><Facts items={before.scores[a].value+" ("+formatMod(before.mods[a])+") → "+sheet.scores[a].value+" ("+formatMod(sheet.mods[a])+")"}/></div>);

  const go = (target: Stage) => {
    if (pending) return;
    forget();
    setStage(target);
  };
  const chooseClass = (id: string) => {
    const accept = () => {
      const next = advance(c, id);
      setIndex(next.classes.findIndex(v => v.classId === id));
      setDraft(next);
      setWarning("");
    };
    if (spellsChanged || pick || (chooseSub && sub) || JSON.stringify(draft.choices) !== JSON.stringify(c.choices))
      setConfirmChange({ text: "Смена класса сбросит выборы этого повышения.", accept });
    else accept();
  };
  const switchSub = (id: string) => {
    if (id === e.subclassId) return;
    const accept = () => edit(x => {
      if (sub?.casting) x.spells = [...x.spells.filter(s => s.classId !== cls.id), ...c.spells.filter(s => s.classId === cls.id)];
      x.classes[index].subclassId = id || null;
    });
    if (sub && (spellsChanged || JSON.stringify(draft.choices) !== JSON.stringify(c.choices))) {
      const removed = newSpells.map(s => catalogChoiceName(catalog, s.id)).join(", ");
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
    const accepted = () => {
      const ability = automatic[0] ?? gained[0];
      submitted.current = true;
      dropLevel();
      shut();
      store.notify({
        about: "level",
        text: cls.name + " · уровень " + e.level + (ability ? " · " + ability.name : ""),
        action: onFeatures && ability ? { label: "Умение", run: () => {
          if (useStore.getState().currentId !== c.id) return;
          requestFeature(ability.id);
          onFeatures();
        } } : undefined,
      });
    };
    const raise = (x: Character) => {
      const taken = commit ? raiseLevel(x, c, draft, before, sheet) : applyLevel(x, draft, before, sheet);
      if (taken && cls.id === "artificer") clearForgottenInfusions(x);
      return taken;
    };
    const closed = "Повышение недоступно. Откройте актуальный лист.";
    if (commit) {
      // What the player confirms stays on the screen until the answer.
      setBase({ c, before });
      setDraft(draft);
      send(raise, closed, accepted);
      return;
    }
    const hero = store.chars[c.id];
    if (store.currentId !== c.id || !hero || changedGrowthInputs(c, hero).length) {
      setWarning("Лист изменился. Перепроверьте условия повышения.");
      return;
    }
    update(c.id, x => { submitted.current = raise(x); });
    if (submitted.current) accepted();
    else setWarning(closed);
  };
  if (stage === "spells" && caster && !changed.length) return <SpellBrowser c={draft} caster={caster} before={c} onEdit={edit}
    onClose={() => go(steps[pos - 1])} onDone={() => go(steps[pos + 1])} />;
  const footer = changed.length ? <ApplyButton onClick={refresh}>Пересчитать</ApplyButton> : <>
    {/* Right by the button it holds: a page of choices may be long. */}
    {reason[stage] && !(noBook && stage === "level") && <p className="up-reason" role="status">{reason[stage]}</p>}
    <Button disabled={pending} onClick={pos ? () => go(steps[pos - 1]) : () => { dropLevel(); shut(); }}>{pos ? "Назад" : "Отмена"}</Button>
    <ApplyButton className="grow" pending={pending} disabled={!!reason[stage]} onClick={finish}>
      {blocked ? titles[blocked] : stage === "review" ? "Повысить уровень" : "Далее"}
    </ApplyButton>
  </>;
  return (
    <MechanicCard kind="class" mode={changed.length?"blocked":stage==="review"?"apply":"choose"} key={stage} open onClose={onClose} title={(c.name || "Герой") + " · " + cls.name + " " + (old?.level ?? 0) + "\u00a0→\u00a0" + e.level}
      subtitle={draft.classes.length > 1 ? "Уровень героя " + before.level + " → " + sheet.level : undefined} art={"badge:" + (e.subclassId || cls.id)}
      footer={footer}>
      <div className="level-up" data-step={stage}>
        {confirmChange && <MechanicCard kind="choice" mode="apply" open title="Изменить выбор?" onClose={() => setConfirmChange(undefined)}
          footer={<ConfirmButtons onCancel={() => setConfirmChange(undefined)}
            onConfirm={() => { confirmChange.accept(); setConfirmChange(undefined); }}>Изменить</ConfirmButtons>}>
          {confirmChange.text}
        </MechanicCard>}
        {changed.length > 0 && <SystemMessage className="warn-box" role="alert">Изменился исходный лист · {changed.join(", ")}. Повышение приостановлено.</SystemMessage>}
        {warning && <SystemMessage role="status" className="info-box">{warning}</SystemMessage>}
        <div>
          <div className="up-track" aria-hidden>{steps.map((s, i) => <span key={s} className={i <= pos ? "done" : ""} />)}</div>
          <div className="head"><h2>{titles[stage]}</h2><span className="faint">{pos + 1} из {steps.length}</span></div>
        </div>
        {stage === "level" ? <>
          {noBook && <SystemMessage className="warn-box" role="status">{reason.level}</SystemMessage>}
          <label>Повысить уровень класса
            <SelectField aria-label="Повысить уровень класса" value={cls.id} onValueChange={chooseClass}>
              {c.classes.map((v) => <option key={v.classId} value={v.classId}>{catalog.classes[v.classId].name} · {v.level} → {v.level + 1}</option>)}
              <optgroup label="Новый класс · с согласия Мастера">
                {catalog.classList.filter((v) => !c.classes.some((entry) => entry.classId === v.id)).map((v) => {
                  const why = cannotAddClass(c, before, v.id);
                  return <option key={v.id} value={v.id} disabled={!!why}>{v.name}{why ? " · нужно " + why : " · 1"}</option>;
                })}
              </optgroup>
            </SelectField>
          </label>
          {!old && !library && <p className="tip">Подклассы из книг появятся дома: здесь их нет в программе.</p>}
          <Disclosure className="growth-classes">
            <DisclosureSummary>Новый класс · требования</DisclosureSummary>
            <p className="tip">Согласуйте с Мастером. Для первого уровня нового класса нужны характеристики каждого класса героя.</p>
            <div className="game-group">{catalog.classList.filter(v => !c.classes.some(entry => entry.classId === v.id)).map(v => {
              const why = cannotAddClass(c, before, v.id);
              return <MechanicRow kind="class" key={v.id} art={"badge:" + v.id} title={v.name}
                detail={!why && (e.classId===v.id?"Новый класс · 1":"Можно добавить")} reason={why ? "Нужно "+why : undefined}
                price={{kind:"die",die:v.hitDie}} selected={e.classId===v.id} disabled={!!why} onTap={()=>{if (!why) chooseClass(v.id);}} />;
            })}</div>
          </Disclosure>
          {!old && <p className="tip">Мультиклассирование согласуйте с Мастером. Умения и доступные заклинания зависят от уровня каждого класса.</p>}
          <div className="head"><b>Максимум хитов</b><Balance left={before.hpMax.value} delta={sheet.hpMax.value-before.hpMax.value}/></div>
          {c.hp.maxOverride != null ? <div className="warn-box">Максимум хитов задан вручную в редакторе.
            {onEdit && <Button className="small" onClick={() => { onClose(); onEdit(); }}>В редактор без повышения</Button>}</div> : <div className="tip">Среднее {cls.hitDie / 2 + 1}, Телосложение {formatMod(sheet.mods.con)}{cls.hitDie / 2 + 1 + sheet.mods.con < 1 && ", но не меньше 1"}</div>}
          {chooseSub && accessTo.approval(cls.subclasses, e.subclassId)}
          {chooseSub && <label>Подкласс
            <SelectField aria-label="Подкласс" value={e.subclassId ?? ""} onValueChange={switchSub}>
              <option value="">Выберите подкласс</option>
              {subclasses.map((s) => <option key={s} value={s}>{catalog.subclasses[s].name}</option>)}
            </SelectField>
          </label>}
          {chooseSub && <div className="game-group">{subclasses.map(id =>
            <MechanicRow kind="class" key={id} art={"badge:" + id} title={catalog.subclasses[id].name}
              source={catalog.subclasses[id].source?.toUpperCase()} price={e.subclassId===id && {kind:"selected"}} selected={e.subclassId === id} onTap={() => switchSub(id)} />
          )}</div>}
          {chooseSub && sub && <div className="up-desc"><RulesText paras={sub.desc} /></div>}
          <GrowthRows original={c} c={draft} before={before} sheet={sheet} group="preview" />
          {automatic.map(f => <GrowthFeature key={f.id} f={f} c={draft} />)}
          {optional.length > 0 && <Disclosure className="pick-detail">
            <DisclosureSummary>Варианты из «Котла Таши» · {optional.length}</DisclosureSummary>
            <p className="tip">Включайте с согласия Мастера. Некоторые умения заменяют обычные.</p>
            {optional.map(f=>{
              const checked = enabled.includes(f.id);
              const toggle = () => edit(x=>{ x.choices[optKey] = checked ? enabled.filter(id=>id!==f.id) : [...enabled,f.id]; });
              return <div key={f.id}>
                <MechanicRow kind="choice" art={"feature:"+f.id} title={f.name} selected={checked} onTap={toggle}
                  control={<label className="pick-toggle"><CheckboxField aria-label={f.name} checked={checked} onChange={toggle}/></label>}/>
                <RulesText paras={f.desc}/>
              </div>;
            })}
          </Disclosure>}
        </> : <div className="tip">{cls.name} · {e.level}{sub && " · " + sub.name}</div>}
        {stage === "asi" && <>
          <p className="tip">Прибавьте 2 к одной характеристике или по 1 к двум разным, максимум до 20. С согласия Мастера можно взять черту.</p>
          <AsiEditor label="Улучшение" value={pick} scores={sheet.scores} catalog={catalog} onChange={(value) => edit((x) => {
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
            <h3>Навык нового класса · <Balance left={extraSkills.length} max={skillCount}/></h3>
            {skillOptions.map((s) => <label key={s.id} className="pick-line">
              <RadioField name="multiclass-skill" checked={extraSkills.includes(s.id)} onChange={() => edit((x) => { x.skills = [...c.skills, s.id]; })} />
              <span>{s.name}<span className="tip">{(s.desc?.[0] ?? "").split(". ")[0].replace(/\.+$/, "")}.</span></span></label>)}
          </section>}
          {features.map((f) => {
            const need = missingFeature(f, draft);
            return <section key={f.id} data-feature={f.id}>
              <GrowthFeature c={draft} f={f} embedded />
              {need > 0 && <div className="tip">Осталось выбрать · {need}</div>}
              {(f.choice || f.invocations || grantedChoices(f, catalog).length > 0) &&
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
          <GrowthRows original={c} c={draft} before={before} sheet={sheet} group="numbers" onEdit={() => go("level")} />
          {revelation && form && <MechanicRow kind="feature" title={sheet.traits.find(t => t.id === form)?.name ?? revelation.name} art={"feature:trait:" + form}
            detail={revelation.name} onTap={() => go("features")} price={{kind:"next",text:"Изменить"}} />}
          {feat && <MechanicRow kind="feature" title={feat.name} art={"feature:feat:" + feat.id} onTap={() => go("asi")} price={{kind:"next",text:"Изменить"}} />}
          {gained.length > 0 && <div><h3>Умения</h3>
            {[...automatic, ...features, ...bookPicks].map(f => <GrowthFeature key={f.id} c={draft} f={f}
              onEdit={features.includes(f) ? () => go("features") : bookPicks.includes(f) ? () => go("book") : undefined} />)}
          </div>}
          {lost.map(({ feature }) => <GrowthFeature key={feature.id} c={c} f={feature} lost />)}
          <GrowthRows original={c} c={draft} before={before} sheet={sheet} group="resources" />
          {oldSpells.length > 0 && <div className="warn-box">Убраны при замене · {oldSpells.map(s => catalogChoiceName(catalog, s.id)).join(", ")}. При отмене сохранятся.</div>}
          {newSpells.length > 0 && <div><h3>Выбранные заклинания</h3>
            {newSpells.map(s => <MechanicRow kind="spell" key={s.id}
              {...spellChoice(draft,sheet,s.id,cls.id,!catalog.spells[s.id]?.level ? undefined : !caster?.prepared ? "Изучено" : s.prepared ? "Подготовлено" : "В книге · не подготовлено")}
              onInfo={() => setSpellId(s.id)} onTap={() => setSpellId(s.id)}
              control={<Button className="small" onClick={() => go("spells")}>Изменить</Button>} />)}
          </div>}
          {newGranted.length > 0 && <div><h3>{access.expanded.size ? "Добавлено в список класса" :
            caster?.known != null ? "Сверх лимита известных" : "Всегда подготовлены"}</h3>
            {newGranted.map(id => <MechanicRow kind="spell" key={id}
              {...spellChoice(draft,sheet,id,cls.id,access.name)} onTap={() => setSpellId(id)} />)}
          </div>}
          {spellId && <SpellRead c={draft} id={spellId} classId={cls.id} onClose={() => setSpellId("")} />}
          <div className="tip">Потерянные хиты и потраченные ресурсы сохранятся. До подтверждения можно вернуться назад или закрыть окно без сохранения.</div>
        </>}
        {answer}
      </div>
    </MechanicCard>
  );
}
