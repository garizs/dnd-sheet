import { Outside } from "../Outside";
import { isOutside } from "../../rules/ownCards";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { RadioField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { FeatureChoices, spellChoice, SpellPicks, type EditCharacter } from "../FeatureChoices";
import { InfusionList } from "../profiles/artificer.gear";
import { artKnown, artLimit } from "../../rules/profiles/artificer";
import { featureCount, taughtFeature, grantedChoices, optionalFeature, pickedGrants } from "../../rules/featureOptions";
import { ApplyButton, Facts, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { AASIMAR, REVELATION, aasimarBonuses, raceSize, revelationChoice } from "../../rules/aasimar";
import { RevelationPicker } from "../Aasimar";
import { isTool } from "../../rules/background";
import { backgroundOf, customOf } from "../../rules/background";
import { useEffect, useMemo, useState } from "react";
import { Balance } from "@garizs/dnd-ui/Cost";
import { SpellRead } from "./MagicTab";
import { featureRows } from "../../rules/featureRows";
import { catalogFor } from "../../data/personal";
import { FeaturesTabRows } from "./FeaturesTabRows";
import { consumeFeature } from "../featureFocus";
import { RestDialog } from "../Rest";
import { useFighting, useTable } from "../../table/bridge";
import type { Character } from "../../rules/character";
import { derive, optionalKey, type Sheet } from "../../rules/derive";
import { ABILITIES, type Feature } from "../../rules/types";
import { CHOICE_KINDS, choiceKey, fitsSpellChoice, type Effect, type EffectOwner } from "../../rules/effects";
import { useStore } from "../../state/store";
import { RulesText, srcLabel, UntranslatedBadge } from "../common";
import "../Abilities.css";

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

export function FeaturesTab({ c, sheet, onCombat }: { c: Character; sheet: Sheet; onCombat?: (key: string) => void }) {
  const catalog = catalogFor(c);
  const update = useStore((s) => s.update);
  const [opened, setOpened] = useState<string | null>(null);
  const [rest, setRest] = useState<"short" | "long" | null>(null);
  const [restPicker, setRestPicker] = useState(false);
  const table = useTable();
  const fighting = useFighting(c);
  const [bgOpen, setBgOpen] = useState(false);
  const setChoice = (id: string, values: string[]) => update(c.id, (x) => (x.choices[id] = values));
  const rows = useMemo(() => featureRows(c, sheet), [c, sheet]);
  const row = rows.find(r => r.key === opened);
  const key = row?.key.replace(/^(feat|trait):/, "");
  const resting = row?.when === "short" || row?.when === "long";
  const outside = key && !resting && !fighting && isOutside("skill", key) ? key : undefined;
  const feature = sheet.features.find(({feature: f}) => row?.key === f.id)?.feature;
  const race = catalog.races[c.raceId];
  const breath = rows.find(r=>r.key==="trait:breath-weapon");
  const bg = backgroundOf(c);
  const close = () => setOpened(null);

  useEffect(() => {
    const key = consumeFeature();
    if (!key) return;
    if (key === bg?.id || key === "background") return setBgOpen(true);
    const target = rows.find(x => [key,"trait:" + key,"feat:" + key].includes(x.key));
    if (target) setOpened(target.key);
  }, [rows,bg?.id]);

  function need(key: string) {
    if (key.startsWith("trait:")) {
      const t = catalog.traits[key.slice(6)];
      if (!t) return 0;
      const picked = t.id === REVELATION ? revelationChoice(c,t.options) : c.choices[t.id]?.length;
      const count = t.profChoice ? Math.max(0,t.profChoice.n - (c.choices[t.id]?.length ?? 0))
        : (t.options || t.spellOptions) && !picked && !(t.id === REVELATION && sheet.level < 3) ? 1 : 0;
      return count + pendingChoices(t,c);
    }
    if (key.startsWith("feat:")) return pendingChoices(sheet.owners.find(o => o.id === key) ?? { id: key }, c);
    const f = catalog.features[key];
    return f ? missingFeature(f,c) : 0;
  }

  const background = bg && <>
    <b>{bg.name}</b>
    {bg.effects?.length ? <EffectChoices owner={{ id: bg.id, name: bg.name, effects: bg.effects }} c={c} sheet={sheet} /> : null}
    {customOf(c) ? <div className="lore-text">{customOf(c)?.feature || "Особенность не указана"}</div> : (
      <><b>{bg.feature.name}</b><RulesText paras={bg.feature.desc} /></>
    )}
  </>;
  const support = (source:string) => {
    const additional = rows.filter(r => r.sourceOnly && need(r.key) > 0);
    return <div className="aa-options">
      {!source && additional.map(r => <MechanicRow kind="feature" key={r.key} title={r.title} art={r.art}
        onTap={() => setOpened(r.key)} hideInfo detail={{kind:"warning",text:"Выбрать ещё "+need(r.key)}} price={{kind:"choose"}}/> )}
      {c.classes.filter(x => !source || x.classId === source).map(e =>
        <OptionalFeatures key={e.classId} classId={e.classId} c={c} />)}
      {(!source || source === "race" || source === "subrace") && race && <Disclosure open={!!source || race.id === AASIMAR}>
        <DisclosureSummary>Раса · {race.name}{c.subraceId && ", " + catalog.subraces[c.subraceId]?.name}</DisclosureSummary>
        <div className="chips">{raceSummary(c).map(s => <span key={s} className="pill">{s}</span>)}</div>
        {race.id === AASIMAR && sheet.level < 3 && <div className="tip">На 3-м уровне здесь появится выбор небесного откровения.</div>}
        <Facts items={[
          ...sheet.senses.map(s=>({kind:"range" as const,text:s.name+" "+s.range+" фт"})),
          ...sheet.resists.map(type=>({kind:"damageType" as const,type})),
          ...Object.entries(sheet.otherSpeeds).map(([mode,n])=>({kind:"speed" as const,
            text:(({fly:"Полёт",swim:"Плавание",climb:"Лазание",burrow:"Копание"} as Record<string,string>)[mode] ?? mode)+" "+n+" фт"})),
        ]}/>
        {sheet.breath && breath && <MechanicRow kind="feature" title={breath.title} art={breath.art}
          detail={{kind:"save",ability:ABILITY_RU[sheet.breath.save],dc:sheet.breath.dc.value}}
          effects={[{kind:"damage",type:sheet.breath.type,formula:sheet.breath.dice}]} onTap={() => setOpened(breath.key)}/>}
      </Disclosure>}
      {(!source || source === "background") && bg && <Disclosure open={!!source}>
        <DisclosureSummary>Предыстория · {bg.name}{pendingChoices(bg,c) > 0 && " · Выбрать ещё " + pendingChoices(bg,c)}</DisclosureSummary>
        {background}
      </Disclosure>}
    </div>;
  };

  const destination = () => {
    if (!row || row.when === "passive") return;
    if (row.when === "short" || row.when === "long") {
      close();
      return setRest(row.when);
    }
    close();
    onCombat?.(row.key);
  };
  const infusions = feature?.id === "artificer-infuse-item";
  const editable = row && feature && <>
    {infusions && <InfusionList c={c} sheet={sheet} known/>}
    <EffectChoices owner={{id:feature.id,name:feature.name,classId:feature.class,effects:feature.effects ?? []}} c={c} sheet={sheet}/>
    {(!infusions || artKnown(c).length<artLimit(c).known) &&
      <FeatureChoices f={feature} c={c} sheet={sheet} edit={change => update(c.id,change)}/>}
  </>;
  const title = row && <>{row.title} {feature && <UntranslatedBadge tr={feature.tr}/>}</>;
  const controls = outside ? <Outside {...{ c, sheet, close }} kind="skill" id={outside}/> :
    row && row.when !== "passive" && !(resting && fighting) &&
      <Button variant="secondary" onClick={destination}>{resting ? "К отдыху" : table?.seated && !table.called && !fighting ? "К карте" : "К бою"}</Button>;
  const feat = row?.key.startsWith("feat:") ? catalog.feats[row.key.slice(5)] : undefined;
  const extras = <>
    {editable}
    {row && feat && <>
      {feat.prereqText && <div className="aa-note">Требование · {feat.prereqText}</div>}
      <EffectChoices owner={sheet.owners.find(o => o.id === row.key) ?? { id: row.key, name: feat.name, effects: [] }} c={c} sheet={sheet}/>
    </>}
    {row?.key.startsWith("trait:") && <TraitOptions id={row.key.slice(6)} {...{c,sheet,setChoice}}/>}
  </>;
  return <>
    <FeaturesTabRows c={c} sheet={sheet} rows={rows} onRest={fighting ? undefined : () => table?.Rest ? setRest("short") : setRestPicker(true)}
      onOpen={r => setOpened(r.key)} pending={need} showSupporting={support}/>
    {row && <MechanicCard open kind="feature" mode={outside ? "apply" : "read"} title={title} art={row.art}
        onClose={close} footer={controls}
        subtitle={feature && <>{catalog.classes[feature.class]?.name} · {feature.level} ур. · {srcLabel(feature.src)}</>}>
        <RulesText paras={feature?.desc ?? feat?.desc ?? catalog.traits[row.key.slice(6)]?.desc}/>
        {extras}
        {feat && <div className="aa-note">{srcLabel(feat.src as string | undefined)}</div>}
      </MechanicCard>}
    {bgOpen && <MechanicCard kind="character" mode="read" open title="Предыстория" onClose={() => setBgOpen(false)}>{background}</MechanicCard>}
    {restPicker && <MechanicCard kind="action" mode="choose" open title="Отдых" onClose={() => setRestPicker(false)}>
      <div className="aa-form">{(["short","long"] as const).map(kind =>
          <ApplyButton intent="secondary" key={kind} onClick={() => { setRestPicker(false); setRest(kind); }}>
          {kind === "short" ? "Короткий отдых" : "Долгий отдых"}
          </ApplyButton>)}</div>
    </MechanicCard>}
    {rest && <RestDialog {...{c,sheet}} kind={rest} onClose={() => setRest(null)}/>}
  </>;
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
  const replacements: Record<string,string> = {
    "favored-foe":"Избранный враг", "deft-explorer":"Исследователь природы",
    "ranger-primal-awareness":"Первозданная осведомлённость", "natures-veil":"Маскировка на виду",
    "blessed-strikes":"Божественный удар или Могущественное колдовство",
  };
  const change = (id:string) => {
    update(c.id, x => {
      const ids = new Set(x.choices[key] ?? []);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      x.choices[key] = [...ids];
    });
    setInfo(null);
  };
  return <Disclosure>
    <DisclosureSummary>Необязательные умения · {catalog.classes[classId]?.name} · {list.filter(f=>on.has(f.id)).length}</DisclosureSummary>
    <p className="aa-note">Из «Котла Таши». Включайте с согласия мастера.</p>
    <div className="aa-form">
      {list.map(f => <MechanicRow key={f.id} kind="feature" art={"feature:"+f.id} title={f.name}
        detail={f.level+" ур."} selected={on.has(f.id)} onTap={()=>setInfo(f)} hideInfo
        reason={f.level > cl ? "Нужен уровень" : undefined} price={on.has(f.id)?{kind:"selected",text:"Включено"}:{kind:"next"}}/>)}
    </div>
    {info && <MechanicCard open kind="feature" mode="edit" onClose={() => setInfo(null)} title={info.name} art={"feature:" + info.id}
      subtitle={catalog.classes[classId]?.name + " · " + info.level + " ур."}
      footer={<ApplyButton disabled={info.level > cl && !on.has(info.id)} onClick={() => change(info.id)}>
        {on.has(info.id) ? "Отключить умение" : "Включить умение"}
      </ApplyButton>}>
      {replacements[info.id] && <div className="aa-reason">
        {on.has(info.id) ? "Вернётся" : "Заменит"} «{replacements[info.id]}»
      </div>}
      {info.level > cl && <div className="aa-reason">Доступно с {info.level} уровня класса.</div>}
      <RulesText paras={info.desc}/>
      <div className="aa-note">{srcLabel(info.src)}</div>
    </MechanicCard>}
  </Disclosure>;
}

export function missingFeature(f: Feature, c: Character) {
  const catalog = catalogFor(c);
  const count = featureCount(f, clevelOf(c, f.class), catalog);
  const grants = grantedChoices(f, catalog).reduce((n, g) => n + g.count - pickedGrants(c, g).length, 0);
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
        if (e.k === "featureChoice") {
          const f = taughtFeature(c, key, e, catalog);
          return f && <FeatureChoices key={key} f={f} {...{ c, sheet, edit }}/>;
        }
        if (e.k === "spellChoice") {
          const schools = catalog.ref.schools.filter((s) => e.schools?.includes(s.id)).map((s) => s.name.toLowerCase());
          return <SpellPicks key={i} c={c} sheet={sheet} count={n} picked={picked.filter((id) => catalog.spells[id])} classId={"owner:" + owner.id}
            title={e.level ? `Заклинание ${e.level} уровня` : "Заговор"}
            spells={catalog.spellList.filter((s) => fitsSpellChoice(e, s))} onPick={(ids) => edit((x) => { x.choices[key] = ids; })}>
            {!!schools.length && <p className="tip">Школа · {schools.join(" или ")}</p>}
          </SpellPicks>;
        }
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
          options = (e.from ?? ABILITIES).map((a) => ({ id: a, name: ABILITY_RU[a] + " " + sheet.scores[a].value, // At the cap the choice still says which ability the spells of the feat follow.
            disabled: sheet.scores[a].value >= (e.max ?? 20) && !owner.effects.some((x) => "raised" in x && x.raised) }));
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
            <div className="row"><b className="grow">{title}</b><span className={`pill ${picked.length === n ? "good" : "warn"}`}><Balance left={picked.length} max={n}/></span></div>
            <div className={e.k==="featChoice"?"game-group":"chips aa-choice-text"} style={{ marginTop: 4 }}>
              {options.map((o) => e.k==="featChoice" ? (
                <MechanicRow kind="choice" key={o.id} title={o.name} label={o.name} art={"feature:feat:"+o.id}
                  selected={picked.includes(o.id)} onTap={()=>toggle(o.id)} hideInfo
                  price={picked.includes(o.id)?{kind:"selected"}:undefined}
                  muted={!picked.includes(o.id) && (o.disabled || picked.length>=n && n>1)}
                  disabled={!picked.includes(o.id) && (o.disabled || picked.length>=n && n>1)}/>
              ) : (
                <Button key={o.id} className={`chip${picked.includes(o.id) ? " on" : ""}`} pressed={picked.includes(o.id)}
                  disabled={!picked.includes(o.id) && (o.disabled || (n > 1 && picked.length >= n))} onClick={() => toggle(o.id)}>
                  {o.name}
                </Button>
              ))}
            </div>
            {e.k === "skillChoice" && <Disclosure className="pick-detail"><DisclosureSummary>Что дают навыки</DisclosureSummary>
              {options.map((o) => <p key={o.id}><b>{o.name}.</b> {o.desc}</p>)}
            </Disclosure>}
            {e.k === "featChoice" && picked.map((id) => <RulesText key={id} paras={catalog.feats[id]?.desc ?? []} />)}
          </div>
        );
      })}
    </div>
  );
}

function TraitOptions({ id, c, sheet, setChoice }: { id: string; c: Character; sheet: Sheet; setChoice: (id: string, v: string[]) => void }) {
  const catalog = catalogFor(c);
  const update = useStore(s => s.update);
  const t = catalog.traits[id];
  const [preview,setPreview]=useState<string>();
  const picked = c.choices[id] ?? [];
  const options = t.options?.map((o) => ({ id: o, name: catalog.traits[o]?.name ?? o })) ?? t.spellOptions?.map((o) => ({ id: o, name: catalog.spells[o]?.name ?? o })) ?? [];
  return (
    <>
      <EffectChoices owner={{ id: t.id, name: t.name, effects: t.effects ?? [] }} c={c} sheet={sheet} />
      {t.profChoice && (
        <div style={{ margin: "8px 0" }}>
          <div className="row"><b className="grow">Владение на выбор</b><span className={`pill ${picked.length === t.profChoice.n ? "good" : "warn"}`}><Balance left={picked.length} max={t.profChoice.n}/></span></div>
          <div className="chips aa-choice-text" style={{ marginTop: 4 }}>
            {t.profChoice.from.map((p) => (
              <Button type="button" pressed={picked.includes(p)} key={p} className={`chip${picked.includes(p) ? " on" : ""}`} onClick={() => setChoice(id, picked.includes(p) ? picked.filter((x) => x !== p) : [...picked, p].slice(-t.profChoice!.n))}>
                {catalog.ref.proficiencies[p]?.name ?? p}
              </Button>
            ))}
          </div>
        </div>
      )}
      {id === REVELATION ? <RevelationPicker c={c} upd={change => update(c.id, change)} /> : options.length > 0 && (
        <>
          <h3 style={{ margin: "10px 0 6px" }}>Выберите один вариант</h3>
          <div className="game-group">
            {options.map(o=>{
              const chosen=picked.includes(o.id);
              const choose=()=>setChoice(id,[o.id]);
              const control=<label className="pick-toggle">
                <RadioField name={id} checked={chosen} aria-label={o.name} onChange={choose}/>
              </label>;
              if (t.spellOptions) return <MechanicRow key={o.id} kind="spell"
                {...spellChoice(c,sheet,o.id,"race")} selected={chosen}
                onTap={()=>setPreview(o.id)} onInfo={()=>setPreview(o.id)} label={"Описание · "+o.name} control={control}/>;
              // Compute the exact area, save and damage of this prospective
              // ancestry without mutating the open character or spending its use.
              const draft={...c,choices:{...c.choices,[id]:[o.id]}};
              const breath = catalog.traits[o.id]?.breath && derive(draft).breath;
              return <MechanicRow key={o.id} kind="choice" title={o.name} art={"feature:trait:"+o.id}
                detail={breath ? [{ kind: "save", ability: ABILITY_RU[breath.save], dc: breath.dc.value },
                  { kind: "range", text: breath.area.size + " фт" }] : undefined}
                effects={breath ? [{ kind: "damage", formula: breath.dice, type: breath.type }] : undefined}
                selected={chosen} onTap={choose} control={control}/>;
            })}
          </div>
          {preview && <SpellRead c={c} id={preview} classId="race" onClose={()=>setPreview(undefined)}/>}
        </>
      )}
      <div className="faint">{srcLabel(t.src as string | undefined)}</div>
    </>
  );
}
