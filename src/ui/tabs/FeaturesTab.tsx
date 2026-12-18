import { catalogChoiceName, FeatureChoices, type EditCharacter } from "../FeatureChoices";
import { featureCount, grantedChoices, optionalFeature, pickedGrants } from "../../rules/featureOptions";
import { DamageType } from "../DamageType";
import { AASIMAR, REVELATION, aasimarBonuses, raceSize, revelationChoice } from "../../rules/aasimar";
import { RevelationPicker } from "../Aasimar";
import { isTool } from "../../rules/background";
import { backgroundOf, customOf } from "../../rules/background";
import { useMemo, useState } from "react";
import { actCards, ECONOMY_RU, type ActCard, type Economy } from "../../rules/acts";
import { actsFor, catalogFor } from "../../data/personal";
import { AbilityLine, ActCardView, CardsBlock, EcoBadge, mainEconomy } from "../Acts";
import type { Character } from "../../rules/character";
import { optionalKey, type Sheet } from "../../rules/derive";
import { ABILITIES, type Feature } from "../../rules/types";
import { CHOICE_KINDS, choiceKey, type Effect, type EffectOwner } from "../../rules/effects";
import { useStore } from "../../state/store";
import { Sheet as Modal, RulesText, srcLabel, UntranslatedBadge } from "../common";

/** Features whose title is only a pointer ("Path feature", "Ability Score Improvement") are folded */
const isStub = (f: Feature) => /improvement-\d$|ability-score-improvement/.test(f.id) || /feature$/i.test(f.en);
const ABILITY_RU: Record<string, string> = { str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", int: "ИНТ", wis: "МДР", cha: "ХАР" };
const BOOK_RU: Record<string, string> = { srd: "SRD", phb: "КИ", xge: "Занатар", tce: "Таша", scag: "ППМ", eepc: "СЗ", vgm: "Воло", mpmm: "Монстры Мультивселенной", mtf: "Морденкайнен", dmg: "РМ" };
export const bookLabel = (s?: string) => (s ? BOOK_RU[s] ?? s : "");

/** What the race itself gives, so a race without traits (plain human) doesn't show an empty card */
export function raceSummary(c: Character): string[] {
  const catalog = catalogFor(c);
  const race = catalog.races[c.raceId];
  if (!race) return [];
  const sub = c.subraceId && race.id !== AASIMAR ? catalog.subraces[c.subraceId] : null;
  const b: Partial<Record<string, number>> = { ...(sub?.replaceBonuses ? {} : race.bonuses), ...aasimarBonuses(c) };
  for (const [k, v] of Object.entries(sub?.bonuses ?? {})) b[k] = (b[k] ?? 0) + (v ?? 0);
  if (race.bonusChoice) for (const a of c.raceBonusChoice) b[a] = (b[a] ?? 0) + race.bonusChoice.bonus;
  // picks made inside a trait (variant human: +1 to two abilities of your choice)
  const removed = new Set(sub?.removeTraits ?? []);
  for (const tid of [...race.traits.filter((t) => !removed.has(t)), ...(sub?.traits ?? [])])
    (catalog.traits[tid]?.effects ?? []).forEach((e, i) => {
      if (e.k === "abilityChoice") for (const a of c.choices[choiceKey(tid, i)] ?? []) b[a] = (b[a] ?? 0) + e.value;
    });
  const entries = ABILITIES.filter((a) => b[a]).map((a) => [a, b[a]!] as const);
  const out: string[] = [];
  if (entries.length === 6 && entries.every(([, v]) => v === entries[0][1])) out.push(`+${entries[0][1]} ко всем характеристикам`);
  else if (entries.length) out.push(entries.map(([a, v]) => `${ABILITY_RU[a]} ${v > 0 ? "+" : ""}${v}`).join(", "));
  if (race.bonusChoice && c.raceBonusChoice.length < race.bonusChoice.n) out.push(`ещё +${race.bonusChoice.bonus} к ${race.bonusChoice.n - c.raceBonusChoice.length} на выбор`);
  out.push(`скорость ${sub?.speed ?? race.speed} фт`);
  const size = raceSize(c, race);
  if (size) out.push(`размер: ${size.toLowerCase()}`);
  const langs = race.languages.map((l) => catalog.ref.languages.find((x) => x.id === l)?.name ?? l);
  const extra = (race.languageChoice?.n ?? 0) + (sub?.languageChoice?.n ?? 0);
  if (langs.length || extra) out.push(`языки: ${[...langs, ...(extra ? [`ещё ${extra} на выбор`] : [])].join(", ").toLowerCase()}`);
  return out;
}

const clevelOf = (c: Character, classId: string) => c.classes.find((e) => e.classId === classId)?.level ?? 0;

/** How many option picks are still missing on an owner (feature / trait / feat / background) */
export function pendingChoices(owner: { id: string; effects?: Effect[] }, c: Character): number {
  if (owner.id === "scout-survivalist") return 0;
  return (owner.effects ?? []).reduce((s, e, i) => (CHOICE_KINDS.has(e.k) ? s + Math.max(0, (e as { n: number }).n - (c.choices[choiceKey(owner.id, i)] ?? []).length) : s), 0);
}

export function FeaturesTab({ c, sheet }: { c: Character; sheet: Sheet }) {
  const catalog = catalogFor(c);
  const update = useStore((s) => s.update);
  const [open, setOpen] = useState<{ f: Feature; classId: string } | null>(null);
  const [traitOpen, setTraitOpen] = useState<string | null>(null);
  const [featOpen, setFeatOpen] = useState<string | null>(null);
  const setChoice = (id: string, values: string[]) => update(c.id, (x) => (x.choices[id] = values));
  const [flt, setFlt] = useState<Filter>("all");
  const cards = useMemo(() => actCards(c, sheet, actsFor(c)).filter((k) => !k.key.startsWith("base:")), [c, sheet]);
  const byKey = useMemo(() => {
    const m = new Map<string, ActCard[]>();
    for (const k of cards) m.set(k.key, [...(m.get(k.key) ?? []), k]);
    return m;
  }, [cards]);
  const of = (key: string) => byKey.get(key) ?? [];

  const optionIds = new Set(sheet.features.flatMap(({ feature }) => feature.choice?.kind === "feature" || feature.invocations ? c.choices[feature.id] ?? [] : []));
  const visible = sheet.features.filter(({ feature: f }) => !isStub(f) && (!optionIds.has(f.id) || f.choice || f.effects?.length || grantedChoices(f).length));
  const byClass = new Map<string, typeof visible>();
  for (const f of visible) byClass.set(f.classId, [...(byClass.get(f.classId) ?? []), f]);

  const race = catalog.races[c.raceId];
  const bg = backgroundOf(c);

  return (
    <>
      {sheet.toggles.length > 0 && (
        <div className="card">
          <h2>Состояния умений</h2>
          {sheet.toggles.map((t) => (
            <label key={t.id} className="li row" style={{ margin: 0 }}>
              <input type="checkbox" checked={!!c.toggles[t.id]} onChange={(e) => update(c.id, (x) => (x.toggles[t.id] = e.target.checked))} />
              <span className="grow">{t.name} <span className="faint">{t.source}</span></span>
            </label>
          ))}
          <div className="faint">Включите, когда умение активно, и его бонусы учтутся в листе.</div>
        </div>
      )}

      <FilterBar cards={cards} flt={flt} setFlt={setFlt} />
      {flt !== "all" && (
        <div className="card" data-filter={flt}>
          {(() => {
            const list = cards.filter((k) => inFilter(k.economy, flt));
            if (!list.length) return <div className="faint">Нет таких умений.</div>;
            return list.map((k) => <ActCardView key={k.id} card={k} c={c} sheet={sheet} />);
          })()}
        </div>
      )}
      {flt === "all" && (<>      {[...byClass.entries()].map(([classId, list]) => (
        <div className="card" key={classId}>
          <h2>{catalog.classes[classId]?.name}</h2>
          {(() => {
            const sorted = list.sort((a, b) => a.feature.level - b.feature.level);
            const row = ({ feature: f }: (typeof list)[number]) => {
              const picked = c.choices[f.id] ?? [];
              const need = missingFeature(f, c);
              return (
                <AbilityLine
                  key={f.id}
                  name={f.name}
                  cards={of(f.id)}
                  lead={<span className="pill" style={{ marginRight: 6 }}>{f.level}</span>}
                  onClick={() => setOpen({ f, classId })}
                  after={
                    <>
                      {!f.tr && <UntranslatedBadge tr={false} />}
                      {picked.length > 0 && <span className="faint" style={{ maxWidth: 90, textAlign: "right" }}>{picked.map((p) => catalogChoiceName(catalog, p)).join(", ")}</span>}
                      {need > 0 && <span className="pill warn">выбрать</span>}
                    </>
                  }
                />
              );
            };
            const isPassive = (f: Feature) => (mainEconomy(of(f.id)) ?? "passive") === "passive" && missingFeature(f, c) === 0;
            const active = sorted.filter((x) => !isPassive(x.feature));
            const passive = sorted.filter((x) => isPassive(x.feature));
            return (
              <>
                <div className="list">{active.map(row)}</div>
                {passive.length > 0 && (
                  <details className="act-more">
                    <summary>Пассивные · {passive.length}</summary>
                    <div className="list">{passive.map(row)}</div>
                  </details>
                )}
              </>
            );
          })()}
          <OptionalFeatures classId={classId} c={c} />
        </div>
      ))}

      <div className="card">
        <h2>Раса: {race?.name}{c.subraceId ? `, ${catalog.subraces[c.subraceId]?.name}` : ""}</h2>
        {race && <div className="chips" style={{ marginBottom: 6 }}>{raceSummary(c).map((s) => <span key={s} className="pill">{s}</span>)}</div>}
        {race?.id === AASIMAR && sheet.level < 3 && <div className="tip">На 3-м уровне здесь появится выбор небесного откровения.</div>}
        <div className="list">
          {sheet.traits.filter((t) => !t.parent).map((t) => {
            const needs = Boolean(t.options || t.spellOptions || t.profChoice);
            const form = t.id === REVELATION && revelationChoice(c, t.options);
            const picked = t.id === REVELATION ? (form ? [form] : []) : c.choices[t.id] ?? [];
            const pending = (needs && !picked.length ? 1 : 0) + pendingChoices(t, c);
            return (
              <AbilityLine
                key={t.id}
                name={t.name}
                cards={of(`trait:${t.id}`)}
                onClick={() => setTraitOpen(t.id)}
                after={
                  <>
                    {picked.length > 0 && <span className="faint" style={{ maxWidth: 110, textAlign: "right" }}>{picked.map((p) => catalog.traits[p]?.name ?? catalog.spells[p]?.name ?? p).join(", ")}</span>}
                    {pending > 0 && <span className="pill warn">выбрать</span>}
                  </>
                }
              />
            );
          })}
        </div>
        {(sheet.senses.length > 0 || sheet.resists.length > 0 || Object.keys(sheet.otherSpeeds).length > 0) && (
          <div className="faint" style={{ marginTop: 6 }}>
            {sheet.senses.map((s) => `${s.name} ${s.range} фт`).join(", ")}
            {sheet.resists.length > 0 && ` · сопротивление: ${sheet.resists.map((r) => catalog.ref.damageTypes.find((d) => d.id === r)?.name ?? r).join(", ")}`}
            {Object.entries(sheet.otherSpeeds).map(([m, v]) => ` · ${({ fly: "полёт", swim: "плавание", climb: "лазание", burrow: "копание" } as Record<string, string>)[m] ?? m} ${v} фт`).join("")}
          </div>
        )}
        {sheet.breath && (
          <div className="info-box" style={{ marginTop: 8 }}>
            Оружие дыхания: {sheet.breath.dice.replace("d", "к")} {sheet.breath.type && <DamageType type={sheet.breath.type} />} · спасбросок {ABILITY_RU[sheet.breath.save]} Сл {sheet.breath.dc.value} · бросок на вкладке «Бой».
          </div>
        )}
      </div>

      {sheet.feats.length > 0 && (
        <div className="card">
          <h2>Черты</h2>
          <div className="list">
            {sheet.feats.map((f) => (
              <AbilityLine
                key={f.id}
                name={f.name}
                cards={of(`feat:${f.id}`)}
                onClick={() => setFeatOpen(f.id)}
                after={pendingChoices({ id: `feat:${f.id}`, effects: f.effects }, c) > 0 ? <span className="pill warn">выбрать</span> : null}
              />
            ))}
          </div>
        </div>
      )}

      {bg && (
        <div className="card">
          <h2 className="bg-title">Предыстория: {bg.name}</h2>
          {bg.effects?.length ? <EffectChoices owner={{ id: bg.id, name: bg.name, effects: bg.effects }} c={c} sheet={sheet} /> : null}
          {customOf(c) ? <div className="lore-text">{customOf(c)?.feature || "Особенность не указана"}</div> : (
            <><b>{bg.feature.name}</b><RulesText paras={bg.feature.desc} /></>
          )}
        </div>
      )}

      </>)}
      {open && <FeatureSheet f={open.f} classId={open.classId} c={c} sheet={sheet} cards={of(open.f.id)} onClose={() => setOpen(null)} />}
      {traitOpen && <TraitSheet id={traitOpen} c={c} sheet={sheet} cards={of(`trait:${traitOpen}`)} onClose={() => setTraitOpen(null)} setChoice={setChoice} />}
      {featOpen && (
        <Modal open onClose={() => setFeatOpen(null)} title={catalog.feats[featOpen]?.name}>
          {catalog.feats[featOpen]?.prereqText && <div className="faint">Требование: {catalog.feats[featOpen].prereqText}</div>}
          <CardsBlock cards={of(`feat:${featOpen}`)} c={c} sheet={sheet} />
          {!of(`feat:${featOpen}`).length && <RulesText paras={catalog.feats[featOpen]?.desc} />}
          <EffectChoices owner={{ id: `feat:${featOpen}`, name: catalog.feats[featOpen]?.name ?? "", effects: catalog.feats[featOpen]?.effects ?? [] }} c={c} sheet={sheet} />
          <div className="faint">{srcLabel(catalog.feats[featOpen]?.src as string | undefined)}</div>
        </Modal>
      )}
    </>
  );
}

type Filter = "all" | "action" | "bonus" | "reaction" | "none" | "passive";
const FILTERS: { id: Filter; label: string; eco?: Economy }[] = [
  { id: "all", label: "Все" },
  { id: "action", label: "Действие", eco: "action" },
  { id: "bonus", label: "Бонусное", eco: "bonus" },
  { id: "reaction", label: "Реакция", eco: "reaction" },
  { id: "none", label: "По условию", eco: "none" },
  { id: "passive", label: "Пассивные", eco: "passive" },
];
const inFilter = (e: Economy, f: Filter) => f === "all" || e === f || (f === "none" && e === "free");

/** "What I can do": counts by economy, tap to see only those cards */
function FilterBar({ cards, flt, setFlt }: { cards: ActCard[]; flt: Filter; setFlt: (f: Filter) => void }) {
  return (
    <div className="feat-filters">
      <div className="chips" role="tablist" aria-label="Фильтр умений">
        {FILTERS.map((f) => {
          const n = f.id === "all" ? cards.length : cards.filter((k) => inFilter(k.economy, f.id)).length;
          if (f.id !== "all" && !n) return null;
          return (
            <button key={f.id} type="button" role="tab" aria-selected={flt === f.id} className={`chip${flt === f.id ? " on" : ""}`} onClick={() => { setFlt(f.id); window.scrollTo({ top: 0 }); }} title={f.eco ? ECONOMY_RU[f.eco] : undefined}>
              {f.eco && <EcoBadge economy={f.eco} small />} {f.label} <span className="faint">{n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Tasha's optional class features: off by default, the player (and the DM) decides */
function OptionalFeatures({ classId, c }: { classId: string; c: Character }) {
  const catalog = catalogFor(c);
  const update = useStore((s) => s.update);
  const [info, setInfo] = useState<Feature | null>(null);
  const list = Object.values(catalog.features).filter((f) => optionalFeature(f) && f.class === classId).sort((a, b) => a.level - b.level);
  if (!list.length) return null;
  const key = optionalKey(classId);
  const on = new Set(c.choices[key] ?? []);
  const cl = clevelOf(c, classId);
  return (
    <details style={{ marginTop: 8 }}>
      <summary className="faint">Необязательные умения класса ({list.filter((f) => on.has(f.id)).length} включено)</summary>
      <div className="faint" style={{ margin: "4px 0" }}>Из «Котла Таши». Включайте с согласия Мастера; некоторые заменяют обычные умения.</div>
      <div className="list">
        {list.map((f) => (
          <div className="li" key={f.id}>
            <input
              type="checkbox"
              checked={on.has(f.id)}
              onChange={() => update(c.id, (x) => {
                const cur = new Set(x.choices[key] ?? []);
                if (cur.has(f.id)) cur.delete(f.id);
                else cur.add(f.id);
                x.choices[key] = [...cur];
              })}
            />
            <span className="grow tap" onClick={() => setInfo(f)} style={{ opacity: f.level > cl ? 0.5 : 1 }}>
              {f.name} <span className="faint">{f.level} ур.{f.level > cl ? " — ещё не доступно" : ""}</span>
            </span>
          </div>
        ))}
      </div>
      {info && (
        <Modal open onClose={() => setInfo(null)} title={info.name}>
          <RulesText paras={info.desc} />
          <div className="faint">{srcLabel(info.src)}</div>
        </Modal>
      )}
    </details>
  );
}

export function missingFeature(f: Feature, c: Character) {
  const count = featureCount(f, clevelOf(c, f.class));
  const grants = grantedChoices(f).reduce((n, g) => n + g.count - pickedGrants(c, g).length, 0);
  return Math.max(0, count - (c.choices[f.id]?.length ?? 0)) + pendingChoices(f, c) + grants;
}

/** Pickers for every choice an effect owner asks for (skills, tools, languages, abilities, feats) */
export function EffectChoices({ owner, c, sheet, onEdit }: { owner: EffectOwner; c: Character; sheet: Sheet; onEdit?: EditCharacter }) {
  const catalog = catalogFor(c);
  const update = useStore((s) => s.update);
  const edit: EditCharacter = onEdit ?? ((change) => update(c.id, change));
  if (owner.id === "scout-survivalist") return <p className="tip">Компетентность в Природе и Выживании учтена автоматически.</p>;
  const blocks = owner.effects
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => CHOICE_KINDS.has(e.k));
  if (!blocks.length) return null;
  return (
    <div style={{ margin: "8px 0" }}>
      {blocks.map(({ e, i }) => {
        const key = choiceKey(owner.id, i);
        const picked = c.choices[key] ?? [];
        const n = (e as { n: number }).n;
        let options: { id: string; name: string; disabled?: boolean; desc?: string }[] = [];
        let title = "";
        if (e.k === "skillChoice") {
          title = "Навыки";
          const persuasionRequired = owner.id === "purple-dragon-knight-royal-envoy" &&
            (!sheet.profs.has("skill-persuasion") || picked.includes("persuasion"));
          const pool = catalog.ref.skills.filter((s) => persuasionRequired ? s.id === "persuasion" : !e.from || e.from.includes(s.id));
          const free = pool.filter((s) => !sheet.profs.has("skill-" + s.id) || picked.includes(s.id));
          // The PHB permits replacing a duplicate proficiency with one of the same kind.
          const eligible = free.length >= n ? free : catalog.ref.skills.filter((s) => !sheet.profs.has("skill-" + s.id) || picked.includes(s.id));
          options = eligible.map((s) => ({ id: s.id, name: s.name, desc: s.desc?.[0] }));
        } else if (e.k === "expertiseChoice") {
          title = "Компетентность";
          options = catalog.ref.skills
            .filter((s) => (!e.from || e.from.includes(s.id)) && (sheet.skills[s.id].prof === "prof" || picked.includes(s.id)))
            .map((s) => ({ id: s.id, name: s.name }));
        } else if (e.k === "toolChoice") {
          title = "Инструменты";
          const P = catalog.ref.proficiencies;
          const ids = e.from ?? Object.keys(P).filter((p) => isTool(P[p].type));
          options = ids.filter((id) => !sheet.profs.has(id) || picked.includes(id)).map((id) => ({ id, name: P[id]?.name ?? id }));
        } else if (e.k === "languageChoice") {
          title = "Языки";
          // languages the character already speaks are not offered again
          const known = new Set([...(catalog.races[c.raceId]?.languages ?? []), ...c.languages, ...sheet.effectLanguages, ...(customOf(c)?.languages ?? [])]);
          options = catalog.ref.languages.filter((l) => !known.has(l.id) || picked.includes(l.id)).map((l) => ({ id: l.id, name: l.name }));
        } else if (e.k === "abilityChoice") {
          title = `Характеристики (+${e.value})`;
          options = (e.from ?? ABILITIES).map((a) => ({ id: a, name: ABILITY_RU[a] + " " + sheet.scores[a].value, disabled: sheet.scores[a].value >= (e.max ?? 20) }));
        } else if (e.k === "featChoice") {
          title = "Черта";
          options = Object.values(catalog.feats)
            .sort((a, b) => a.name.localeCompare(b.name, "ru"))
            .map((f) => ({ id: f.id, name: `${f.name}${f.prereq.length ? ` (${f.prereq.map((p) => `${ABILITY_RU[p.ability]} ${p.min}`).join(", ")})` : ""}`, disabled: f.prereq.some((p) => sheet.scores[p.ability].value < p.min) }));
        }
        const toggle = (id: string) =>
          edit((x) => {
            const cur = x.choices[key] ?? [];
            x.choices[key] = cur.includes(id) ? cur.filter((v) => v !== id) : n === 1 ? [id] : [...cur, id].slice(-n);
          });
        return (
          <div key={i} style={{ marginBottom: 8 }}>
            <div className="row"><b className="grow">{title}</b><span className={`pill ${picked.length === n ? "good" : "warn"}`}>{picked.length}/{n}</span></div>
            <div className="chips" style={{ marginTop: 4 }}>
              {options.map((o) => (
                <button key={o.id} className={`chip${picked.includes(o.id) ? " on" : ""}`} aria-pressed={picked.includes(o.id)}
                  disabled={!picked.includes(o.id) && (o.disabled || (n > 1 && picked.length >= n))} onClick={() => toggle(o.id)}>
                  {o.name}
                </button>
              ))}
            </div>
            {e.k === "skillChoice" && <details className="pick-detail"><summary>Что дают навыки</summary>
              {options.map((o) => <p key={o.id}><b>{o.name}.</b> {o.desc}</p>)}
            </details>}
            {e.k === "featChoice" && picked.map((id) => <RulesText key={id} paras={catalog.feats[id]?.desc ?? []} />)}
          </div>
        );
      })}
    </div>
  );
}

function FeatureSheet({ f, classId, c, sheet, cards, onClose }: { f: Feature; classId: string; c: Character; sheet: Sheet; cards: ActCard[]; onClose: () => void }) {
  const catalog = catalogFor(c);
  const update = useStore((s) => s.update);
  return (
    <Modal open onClose={onClose} title={<>{f.name} <UntranslatedBadge tr={f.tr} /></>}>
      <div className="faint">{catalog.classes[classId]?.name} · {f.level} ур. · {srcLabel(f.src)}</div>
      <CardsBlock cards={cards} c={c} sheet={sheet} />
      {!cards.length && <RulesText paras={f.desc} />}
      <EffectChoices owner={{ id: f.id, name: f.name, classId, effects: f.effects ?? [] }} c={c} sheet={sheet} />
      <FeatureChoices f={f} c={c} sheet={sheet} edit={(change) => update(c.id, change)} />
    </Modal>
  );
}

function TraitSheet({ id, c, sheet, cards, onClose, setChoice }: { id: string; c: Character; sheet: Sheet; cards: ActCard[]; onClose: () => void; setChoice: (id: string, v: string[]) => void }) {
  const catalog = catalogFor(c);
  const update = useStore(s => s.update);
  const t = catalog.traits[id];
  const picked = c.choices[id] ?? [];
  const options = t.options?.map((o) => ({ id: o, name: catalog.traits[o]?.name ?? o })) ?? t.spellOptions?.map((o) => ({ id: o, name: catalog.spells[o]?.name ?? o })) ?? [];
  return (
    <Modal open onClose={onClose} title={t.name}>
      <CardsBlock cards={cards} c={c} sheet={sheet} />
      {!cards.length && <RulesText paras={t.desc} />}
      <EffectChoices owner={{ id: t.id, name: t.name, effects: t.effects ?? [] }} c={c} sheet={sheet} />
      {t.profChoice && (
        <div style={{ margin: "8px 0" }}>
          <div className="row"><b className="grow">Владение на выбор</b><span className={`pill ${picked.length === t.profChoice.n ? "good" : "warn"}`}>{picked.length}/{t.profChoice.n}</span></div>
          <div className="chips" style={{ marginTop: 4 }}>
            {t.profChoice.from.map((p) => (
              <span key={p} className={`chip${picked.includes(p) ? " on" : ""}`} onClick={() => setChoice(id, picked.includes(p) ? picked.filter((x) => x !== p) : [...picked, p].slice(-t.profChoice!.n))}>
                {catalog.ref.proficiencies[p]?.name ?? p}
              </span>
            ))}
          </div>
        </div>
      )}
      {id === REVELATION ? <RevelationPicker c={c} upd={change => update(c.id, change)} /> : options.length > 0 && (
        <>
          <h3 style={{ margin: "10px 0 6px" }}>Выберите один вариант</h3>
          <div className="list">
            {options.map((o) => (
              <div className="li tap" key={o.id} onClick={() => setChoice(id, [o.id])}>
                <input type="radio" readOnly checked={picked.includes(o.id)} />
                <span className="grow">{o.name}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="faint">{srcLabel(t.src as string | undefined)}</div>
    </Modal>
  );
}
