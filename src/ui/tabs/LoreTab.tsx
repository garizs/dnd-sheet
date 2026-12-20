import { SystemSymbol } from "../library/SystemSymbol";
import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { Button } from "../library/Button";
import { useState } from "react";
import { BackgroundActions } from "../CustomBackground";
import { backgroundOf, customOf } from "../../rules/background";
import type { Character } from "../../rules/character";
import { catalogFor } from "../../data/personal";
import { SectionNav } from "../library/Navigation";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { MechanicCard } from "../library/Mechanics";
import { Avatar } from "../Avatar";
import { Art } from "../Art";
import { LookStep } from "../Wizard";
import "./LoreTab.css";

const APPEARANCE = { age: "Возраст", height: "Рост", weight: "Вес", eyes: "Глаза", hair: "Волосы", skin: "Кожа" };
const TRAITS = { personality: "Черты характера", ideals: "Идеалы", bonds: "Привязанности", flaws: "Слабости" };
const keys = <T extends object>(obj: T) => Object.keys(obj) as Array<keyof T>;

export function LoreTab({ c }: { c: Character }) {
  const update = useStore(s => s.update);
  const locked = !!useTable()?.project || !!c.supplement;
  const [edit, setEdit] = useState(false);
  const catalog = catalogFor(c);
  const ap = c.appearance ?? {};
  const fields = keys(APPEARANCE).filter(k => ap[k]?.trim());
  const story = c.story ?? {};
  const traits = keys(TRAITS).filter(k => story[k]?.trim());
  const align = catalog.ref.alignments.find(a => a.id === c.alignment)?.name;
  const bg = backgroundOf(c, catalog);
  const custom = customOf(c);
  const sections = [
    { label: "Характер", id: "lore-traits", visible: traits.length > 0 },
    { label: "Союзники", id: "lore-allies", visible: !!story.allies?.trim() },
    { label: "История", id: "lore-history", visible: !!story.history?.trim() },
  ].filter(s => s.visible);
  const showLinks = sections.length > 1 && Object.values(story).join("").length > 480;
  const upd = (f: (x: Character) => void) => update(c.id, f);

  return <div className="lore-tab">
    <section className="card lore-profile">
      <div className="lore-profile-main">
        <div className="lore-avatar">
          <Avatar c={c} size={84} />
          {!c.portrait && <span className="lore-origin" aria-label={catalog.races[c.raceId]?.name} role="img">
            <Art art={"race:" + (c.subraceId ?? c.raceId)} size={30} />
          </span>}
        </div>
        <div>
          <h2>{c.name.trim() || "Без имени"}</h2>
          <dl className="lore-labels">
            <div>
              <dt><SystemSymbol id="system:lucide-scale" size={16}/>Мировоззрение</dt>
              <dd>{align || "Не указано"}</dd>
            </div>
            <div>
              <dt><SystemSymbol id="system:lucide-scroll-text" size={16}/>Предыстория</dt>
              <dd>{bg?.name || "Не указано"}</dd>
            </div>
          </dl>
          {!locked && <Button className="small" onClick={() => setEdit(true)}>Изменить</Button>}
        </div>
      </div>
      {fields.length > 0 && <dl className="lore-appearance">{fields.map(k => <div key={k}>
        <dt>{APPEARANCE[k]}</dt><dd>{ap[k]}</dd>
      </div>)}</dl>}
      {locked && <p className="tip">Измените профиль в личном листе и снова возьмите героя на игру. Личные заметки доступны и за столом.</p>}
    </section>

    {showLinks && <SectionNav className="lore-links" buttonClassName="small ghost" label="Рассказ героя" items={sections}/>}
    {!sections.length && !locked && <section className="card">
      <h2>Характер и история</h2>
      <p>Запишите привычки героя, его цели и союзников.</p>
      <Button variant="primary" onClick={() => setEdit(true)}>Заполнить</Button>
    </section>}
    {traits.length > 0 && <section className="card" id="lore-traits" tabIndex={-1}>
      {traits.map(k => <div className="lore-passage" key={k}>
        <h2>{TRAITS[k]}</h2>
        <div className="lore-text">{story[k]}</div>
      </div>)}
    </section>}
    {story.allies?.trim() && <section className="card" id="lore-allies" tabIndex={-1}>
      <h2>Союзники и организации</h2>
      <div className="lore-text">{story.allies}</div>
    </section>}
    {story.history?.trim() && <section className="card" id="lore-history" tabIndex={-1}>
      <h2>История</h2>
      <div className="lore-text">{story.history}</div>
    </section>}
    {(custom || !locked) && <section className="card">
      {custom && <>
        <h2 className="bg-title">{custom.name}</h2>
        {custom.description && <div className="lore-text">{custom.description}</div>}
        {custom.feature && <><h3>Особенность</h3><div className="lore-text">{custom.feature}</div></>}
      </>}
      {!locked && <Disclosure open={!!custom}>
        <DisclosureSummary>{bg ? "Изменить предысторию" : "Добавить предысторию"}</DisclosureSummary>
        <BackgroundActions c={c} upd={upd} showSummary={false} />
      </Disclosure>}
    </section>}
    {edit && !locked && <MechanicCard kind="character" mode="edit" open onClose={() => setEdit(false)} title="О персонаже">
      <div className="lore-editor"><LookStep c={c} upd={upd} storyOpen /></div>
    </MechanicCard>}
  </div>;
}
