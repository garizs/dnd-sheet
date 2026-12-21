import { symbolText } from "../library/SystemSymbol";
import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { CheckboxField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { spellEconomy } from "../../rules/acts";
import { availablePoints, sorcery, spellPointCosts, type SpellDraft } from "../../rules/spellAction";
import { seriesNames } from "./spellRoll";
import { damageForms } from "../../rules/spellPlan";
import { awakened, knowsFeature } from "../../rules/profiles/caster";
import { draconicType, specialSource, tempest } from "../../rules/profiles/arcaneSpells";
import { specialSpellNames } from "../../rules/spellPlan";
import { economyReason, turnOf } from "../../rules/turn";
import type { Hero } from "./SpellView";
import { Balance } from "../Cost";
import { EconomyMark, EffectsPreview, MechanicRow } from "../library/Mechanics";
import styles from "./Spells.module.css";

export function TargetNames({ max, title, names, setNames, exclude }: {
  max: number; title: string; names?: string[]; setNames: (names: string[]) => void; exclude?: string;
}) {
  const [name, edit] = useState("");
  const clean = name.trim();
  const values = names ?? [];
  const norm = (s: string) => s.toLowerCase().replaceAll("ё", "е");
  const self = exclude && [exclude, "я", "себя"].some(v => norm(v) === norm(clean));
  const duplicate = values.some(v => norm(v) === norm(clean));
  return <>
    <div className={styles.line}><span>{title} · <Balance left={values.length} max={max} /></span></div>
    <div className={styles.choices}>{values.map(value => <Button key={value} onClick={() => setNames(values.filter(v => v !== value))}>{value} {symbolText("system:remove")}</Button>)}</div>
    <div className={styles.line}><TextField aria-label={title} placeholder="Имя или метка" value={name} maxLength={48} onValueChange={edit} />
      <Button className={styles.addTarget} disabled={!!self || duplicate || !clean || values.length >= max} onClick={() => { setNames([...values, clean]); edit(""); }}>Добавить цель</Button></div>
    {self ? <small>Себя выбрать нельзя</small> : duplicate && <small>Цель уже добавлена</small>}
  </>;
}

export function ArcaneChoices({ c, sheet, draft: d, patch }: Hero & { draft: SpellDraft; patch: (next: Partial<SpellDraft>) => void }) {
  const s = catalogFor(c).spells[d.spellId];
  const knows = (id: string) => knowsFeature(sheet, id);
  const available = availablePoints(sheet, sorcery);
  const special = specialSource(c, sheet, d.classId, s);
  const type = draconicType(c, sheet, d);
  const overload = (c.profiles?.arcana?.overloads ?? 0) + 1;
  const wizard = d.classId === "wizard";
  const fire = wizard && !!s.dmg?.length && s.school === "evocation";
  const cost = (d.special || d.resist) && spellPointCosts(d)[sorcery];
  const canFly = knows(tempest) && !!s.level && !turnOf(c).outsideTurn;
  const blocked = !!economyReason(c, "bonus") || d.meta === "quickened" || !!d.ready || spellEconomy(s.cast).economy === "bonus";
  if (d.repeat) return null;
  if (d.ritual) return wizard && knows(awakened) ? <MechanicRow kind="ability" art={"feature:" + awakened}
    title="Пробуждённая книга заклинаний в руках" price={{kind:"stock",compact:true,id:awakened,c,sheet,left:c.used[awakened] ? 0 : 1,max:1}}
    detail={c.used[awakened] ? "До долгого отдыха" : "Убрать 10 минут"} muted={!!c.used[awakened]}
    control={<label className={styles.check}><CheckboxField aria-label="Пробуждённая книга заклинаний в руках" checked={!!d.book}
      disabled={!!c.used[awakened]} onChange={e => patch({ book:e.target.checked })} /></label>} /> : null;
  return <>
    {special && <div className={styles.choices}>
      <Button pressed={!d.special} onClick={() => patch({ special: undefined })}>За ячейку</Button>
      <MechanicRow kind="ability" art={"feature:" + (special === "eyes" ? "shadow-magic-eyes-of-the-dark" : "aberrant-mind-psionic-sorcery")}
        title={specialSpellNames[special]}
        price={{kind:"resource",id:sorcery,n:s.level,c,sheet}}
        selected={d.special === special} disabled={s.level > available} reason={s.level > available ? "Не хватает единиц" : undefined}
        onTap={() => patch({special})} />
      {d.special && <small>{special === "eyes" ? "Вижу сквозь свою тьму" : "Без слов и жестов. Нужны только расходуемые материалы."}</small>}
    </div>}
    {type && <MechanicRow kind="ability" art="feature:elemental-affinity" title="Родство со стихией"
      detail={[{kind:"damageType",type,text:"Сопротивление урону " + damageForms[type]},{kind:"duration",text:"1 ч"}]}
      price={{kind:"resource",id:sorcery,c,sheet}} muted={!available}
      control={<label className={styles.check}><CheckboxField aria-label={"Родство со стихией · сопротивление урону " + damageForms[type]}
        checked={!!d.resist} disabled={!available} onChange={e => patch({resist:e.target.checked})} /></label>} />}
    {!!cost && <small>Чародейство · <Balance compact id={sorcery} c={c} sheet={sheet} left={available} delta={-cost} /></small>}
    {canFly && <div className={styles.choices}>
      <span><EconomyMark kind="bonus" /> Бурная магия · полёт без провоцированных атак</span>
      {[5, 10].map(n => <Button key={n} disabled={blocked && !d.tempest} pressed={d.tempest === n}
        onClick={() => patch({ tempest: d.tempest === n ? undefined : n })}>{n} фт</Button>)}
      {blocked && <small>Нужно свободное бонусное действие</small>}
    </div>}
    {fire && knows("empowered-evocation") && <label className={styles.line}>
      <CheckboxField checked={!d.omitInt} onChange={e => patch({ omitInt: !e.target.checked })} />
      Усиленное воплощение · ИНТ к одному броску
    </label>}
    {wizard && !!s.dmg?.length && !!d.slot && d.slot <= 5 && knows("overchannel") &&
      <label className={styles.line}><CheckboxField checked={!!d.overchannel} onChange={e => patch({ overchannel: e.target.checked })}/>
        <span>Перегрузка · максимум урона<br/>{overload > 1 ? <>Герою <EffectsPreview parts={[{formula:overload * d.slot + "к12",type:"necrotic"}]} /> без защиты</> : "Впервые за день · без вреда"}</span>
      </label>}
    {s.school === "evocation" && !!s.save && knows("sculpt-spells") && <Disclosure indicator="chevron" className={styles.expand}>
      <DisclosureSummary>Построение заклинаний{d.sculpt?.length ? " · " + d.sculpt.length : ""}</DisclosureSummary>
      <p>Только другие видимые существа. Автоуспех и 0 урона вместо половины.</p>
      <TargetNames max={1 + d.slot} title="Защита" exclude={c.name} names={d.sculpt} setNames={sculpt => patch({ sculpt })}/>
      {d.sculpt?.length ? <small>{seriesNames(d.sculpt)}</small> : null}
    </Disclosure>}
    {d.meta === "careful" && <TargetNames title="Автоуспех" exclude={c.name} max={Math.max(1, sheet.mods.cha)} names={d.protected} setNames={names => patch({protected:names})} />}
    {d.meta === "heightened" && <TargetNames title="Помеха первому спасброску" max={1} names={d.protected} setNames={names => patch({protected:names})} />}
    {s.id === "minor-illusion" && knows("illusion-improved-minor-illusion") && <p>Улучшенная малая иллюзия · звук и образ одновременно за одно действие.</p>}
  </>;
}
