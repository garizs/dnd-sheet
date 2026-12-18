import { useMemo, useState } from "react";
import { ACTS } from "../data/acts";
import { catalog } from "../data/catalog";
import { actCards } from "../rules/acts";
import type { Character } from "../rules/character";
import { derive, optionalKey, type Sheet as CharacterSheet } from "../rules/derive";
import { formatMod, rollDie } from "../rules/dice";
import { grantedChoices, optionalFeature } from "../rules/featureOptions";
import { advance, applyLevel, cannotAddClass, hasAsi, levelFeatures, optionProblem } from "../rules/levelUp";
import { spellSelectionStatus, subclassSpellAccess } from "../rules/spellselection";
import { ABILITIES } from "../rules/types";
import { useStore } from "../state/store";
import { ActCardView } from "./Acts";
import { AsiEditor, subclassLevel } from "./Editor";
import { choiceName, FeatureChoices, type EditCharacter } from "./FeatureChoices";
import { REVELATION, revelationChoice } from "../rules/aasimar";
import { RevelationPicker } from "./Aasimar";
import { RulesText, Sheet } from "./common";
import { EffectChoices, missingFeature, pendingChoices } from "./tabs/FeaturesTab";
import { SpellBrowser, SpellPreview } from "./tabs/MagicTab";
import "./levelup.css";

const titles = {
  level: "Класс и хиты", asi: "Характеристики или черта", features: "Умения и навыки",
  spells: "Заклинания", review: "Проверьте изменения",
};
type Stage = keyof typeof titles;
const abilityNames = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };

function SlotChanges({ before, sheet }: { before: CharacterSheet; sheet: CharacterSheet }) {
  return <div className="up-stats">
    {sheet.slots.map((n, i) => n !== (before.slots[i] ?? 0) && <div key={i}><span>Ячейки {i + 1} ур.</span><b>{before.slots[i] ?? 0} → {n}</b></div>)}
    {sheet.pact && (before.pact?.level !== sheet.pact.level || before.pact?.count !== sheet.pact.count) &&
      <div><span>Ячейки договора</span><b>{sheet.pact.count} × {sheet.pact.level} ур.</b></div>}
  </div>;
}

export function LevelUp({ c, before, onClose }: { c: Character; before: CharacterSheet; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState(() => advance(c, c.classes[0].classId));
  const [stage, setStage] = useState<Stage>("level");
  const [browse, setBrowse] = useState(false);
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
  const features = gained.filter((f) => !bookPicks.includes(f));
  const bookPending = bookPicks.reduce((n, f) => n + missingFeature(f, draft), 0);
  const cards = useMemo(() => stage === "features" ? actCards(draft, sheet, ACTS) : [], [draft, sheet, stage]);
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
  const steps: Stage[] = ["level"];
  if (hasAsi(cls.id, e.level)) steps.push("asi");
  if (features.length || skillCount || revelation) steps.push("features");
  if (caster) steps.push("spells");
  steps.push("review");
  const pos = steps.indexOf(stage);
  const reason = {
    level: chooseSub && !sub ? "Выберите подкласс, чтобы увидеть его умения." : "",
    asi: duplicate ? "Такая черта уже есть у персонажа." : !asiReady ? "Распределите два очка или завершите выбор черты." : "",
    features: revelation && !form ? "Выберите небесное откровение." : problems[0] || (missing > 0 ? `Осталось сделать выборов · ${missing}` : ""),
    spells: status?.issues.join(" ") || (bookPending ? "Выберите заклинания из книги для нового умения." : ""),
    review: "",
  };
  const blocked = stage === "review" ? steps.find((s) => reason[s]) : undefined;
  const scoreChanges = ABILITIES.map((a) => before.scores[a].value !== sheet.scores[a].value &&
    <div key={a}><span>{abilityNames[a]}</span><b>{before.scores[a].value} ({formatMod(before.mods[a])}) → {sheet.scores[a].value} ({formatMod(sheet.mods[a])})</b></div>);

  if (browse && caster) return <SpellBrowser c={draft} caster={caster} before={c} onEdit={edit} onClose={() => setBrowse(false)} />;
  return (
    <Sheet key={stage} open onClose={onClose} title={`Новый уровень · ${before.level} → ${sheet.level}`}>
      <div className="level-up" data-step={stage}>
        <div>
          <div className="up-track" aria-hidden>{steps.map((s, i) => <span key={s} className={i <= pos ? "done" : ""} />)}</div>
          <div className="head"><h2>{titles[stage]}</h2><span className="faint">{pos + 1} из {steps.length}</span></div>
        </div>
        {stage === "level" ? <>
          <label>Повысить уровень класса
            <select aria-label="Повысить уровень класса" value={cls.id} onChange={(ev) => {
              const next = advance(c, ev.target.value);
              setIndex(next.classes.findIndex((v) => v.classId === ev.target.value));
              setDraft(next);
            }}>
              {c.classes.map((v) => <option key={v.classId} value={v.classId}>{catalog.classes[v.classId].name} · {v.level} → {v.level + 1}</option>)}
              <optgroup label="Новый класс · с согласия Мастера">
                {catalog.classList.filter((v) => !c.classes.some((entry) => entry.classId === v.id)).map((v) => {
                  const why = cannotAddClass(c, before, v.id);
                  return <option key={v.id} value={v.id} disabled={!!why}>{v.name}{why ? " · нужно " + why : " · 1"}</option>;
                })}
              </optgroup>
            </select>
          </label>
          {!old && <p className="tip">Мультиклассирование согласуйте с Мастером. Умения и доступные заклинания зависят от уровня каждого класса.</p>}
          <div className="head"><b>Максимум хитов</b><span className="pill accent">{before.hpMax.value} → {sheet.hpMax.value}</span></div>
          {c.hp.maxOverride != null ? <div className="warn-box">Максимум хитов задан вручную в редакторе.</div> : <>
            <div className="row">
              <button className={roll == null ? "grow primary" : "grow"} onClick={() => edit((x) => { x.classes[index].hpRolls[e.level - 1] = null; })}>Среднее · {cls.hitDie / 2 + 1}</button>
              <button className={roll != null ? "grow primary" : "grow"} onClick={() => {
                const result = rollDie(cls.hitDie);
                edit((x) => { x.hpMethod = "rolled"; x.classes[index].hpRolls[e.level - 1] = result; });
              }}>{roll != null ? `к${cls.hitDie} · выпало ${roll}` : `Бросить к${cls.hitDie}`}</button>
            </div>
            <div className="tip">Добавляется модификатор Телосложения ({formatMod(sheet.mods.con)}). Минимальная прибавка за уровень — 1 хит.</div>
          </>}
          {chooseSub && <label>Подкласс
            <select aria-label="Подкласс" value={e.subclassId ?? ""} onChange={(ev) => {
              const id = ev.target.value;
              edit((x) => {
                // Backtracking from an Eldritch Knight or Arcane Trickster must
                // not leave new spells on a different, non-casting subclass.
                if (sub?.casting && id !== sub.id) {
                  x.spells = [...x.spells.filter((s) => s.classId !== cls.id), ...c.spells.filter((s) => s.classId === cls.id)];
                }
                x.classes[index].subclassId = id || null;
              });
            }}>
              <option value="">Выберите подкласс</option>
              {cls.subclasses.map((s) => <option key={s} value={s}>{catalog.subclasses[s].name}</option>)}
            </select>
          </label>}
          {chooseSub && sub && <div className="up-desc"><RulesText paras={sub.desc} /></div>}
          {optional.length > 0 && <details className="pick-detail">
            <summary>Варианты из «Котла Таши» · {optional.length}</summary>
            <p className="tip">Включайте с согласия Мастера. Некоторые умения заменяют обычные.</p>
            {optional.map((f) => <div key={f.id}><label className="pick-line"><input type="checkbox" checked={enabled.includes(f.id)}
              onChange={() => edit((x) => { x.choices[optKey] = enabled.includes(f.id) ? enabled.filter((id) => id !== f.id) : [...enabled, f.id]; })} />{f.name}</label>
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
            const ownCards = cards.filter((k) => k.key === f.id);
            const need = missingFeature(f, draft);
            return <section key={f.id} data-feature={f.id}>
              {ownCards.length ? ownCards.map((card) => <ActCardView key={card.id} card={card} c={draft} sheet={sheet} showUse={false} />)
                : <details className="up-desc"><summary>{f.name}</summary><RulesText paras={f.desc} /></details>}
              {need > 0 && <div className="tip">Осталось выбрать · {need}</div>}
              {(f.choice || f.invocations || grantedChoices(f).length > 0) &&
                <FeatureChoices f={f} c={draft} sheet={sheet} edit={edit} before={c} />}
              {f.effects?.length ? <EffectChoices owner={{ id: f.id, name: f.name, classId: cls.id, effects: f.effects }} c={draft} sheet={sheet} onEdit={edit} /> : null}
            </section>;
          })}
        </>}
        {stage === "spells" && wizardSpells()}
        {stage === "review" && <>
          <div className="up-stats">
            <div><span>Максимум хитов</span><b>{before.hpMax.value} → {sheet.hpMax.value}</b></div>
            {before.prof.value !== sheet.prof.value && <div><span>Бонус мастерства</span><b>+{before.prof.value} → +{sheet.prof.value}</b></div>}
            {before.ac.value !== sheet.ac.value && <div><span>Класс Доспеха</span><b>{before.ac.value} → {sheet.ac.value}</b></div>}
            {scoreChanges}
            {catalog.ref.skills.map((s) => before.skills[s.id].prof !== sheet.skills[s.id].prof &&
              <div key={s.id}><span>{s.name}</span><b>{formatMod(before.skills[s.id].calc.value)} → {formatMod(sheet.skills[s.id].calc.value)}</b></div>)}
          </div>
          <SlotChanges before={before} sheet={sheet} />
          {revelation && form && <div><b>{revelation.name}</b> · {sheet.traits.find(t => t.id === form)?.name}</div>}
          {feat && <div><b>Черта</b> · {feat.name}</div>}
          {gained.length > 0 && <div><h3>Умения</h3>{gained.map((f) => <div key={f.id}>{f.name}
            {draft.choices[f.id]?.length ? " · " + draft.choices[f.id].map(choiceName).join(", ") : ""}</div>)}</div>}
          {newSpells.length > 0 && <div><h3>Выбранные заклинания</h3>{newSpells.map((s) => choiceName(s.id)).join(", ")}</div>}
          {newGranted.length > 0 && <div><h3>{access.expanded.size ? "Добавлено в список класса" : "Всегда подготовлены"}</h3>{newGranted.map(choiceName).join(", ")}</div>}
          <div className="tip">Потерянные хиты и потраченные ресурсы сохранятся. До подтверждения можно вернуться назад или закрыть окно без сохранения.</div>
        </>}
        {reason[stage] && <div className="info-box" role="status">{reason[stage]}</div>}
      </div>
      <div className="bg-save">
        <button onClick={pos ? () => setStage(steps[pos - 1]) : onClose}>{pos ? "Назад" : "Отмена"}</button>
        <button className="primary grow" disabled={!!reason[stage]} onClick={() => {
          if (blocked) return setStage(blocked);
          if (stage !== "review") return setStage(steps[pos + 1]);
          update(c.id, (x) => applyLevel(x, draft, before, sheet));
          onClose();
        }}>{blocked ? titles[blocked] : stage === "review" ? "Повысить уровень" : "Далее"}</button>
      </div>
    </Sheet>
  );

  function wizardSpells() {
    if (!caster || !status) return null;
    return <>
      <div className="up-stats">
        <div><span>Доступный уровень</span><b>{caster.maxLevel}</b></div>
        <div><span>Спасбросок / атака</span><b>Сл {caster.dc.value} / {formatMod(caster.attack.value)}</b></div>
        {status.cantrips.limit > 0 && <div><span>Заговоры</span><b>{status.cantrips.count}/{status.cantrips.limit}</b></div>}
        {status.known && <div><span>Известные</span><b>{status.known.count}/{status.known.limit}</b></div>}
        {status.book && <div><span>В книге</span><b>{status.book.count}/{status.book.limit}</b></div>}
        {status.prepared && <div><span>Подготовлены</span><b>{status.prepared.count}/{status.prepared.limit}</b></div>}
      </div>
      <SlotChanges before={before} sheet={sheet} />
      {status.prepared && <p className="tip">Дневную подготовку можно изменить после продолжительного отдыха. Заполнять весь список сейчас необязательно.</p>}
      <button className="primary" onClick={() => setBrowse(true)}>Выбрать заклинания</button>
      {bookPicks.map((f) => <section key={f.id}><h3>{f.name}</h3>
        <FeatureChoices f={f} c={draft} sheet={sheet} edit={edit} before={c} />
      </section>)}
      {newGranted.length > 0 && <section>
        <h3>{access.expanded.size ? "Расширенный список" : "Всегда подготовлены"}</h3>
        <p className="tip">{access.expanded.size ? "Эти заклинания можно выучить за счёт лимита известных." : "Заклинания подкласса доступны сверх лимита подготовки."}</p>
        {newGranted.map((id) => <details key={id} className="up-desc"><summary>{choiceName(id)}</summary>
          <SpellPreview c={draft} caster={caster} spell={catalog.spells[id]} /></details>)}
      </section>}
    </>;
  }
}
