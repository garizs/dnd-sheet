import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { Button } from "@garizs/dnd-ui/Button";
import { useState } from "react";
import { BackgroundActions } from "../CustomBackground";
import { backgroundOf, customOf } from "../../rules/background";
import { cloneHero, nameProblem, type Character } from "../../rules/character";
import { catalogFor } from "../../data/personal";
import { SectionNav } from "@garizs/dnd-ui/Navigation";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { ApplyButton, MechanicCard } from "@garizs/dnd-ui/Mechanics";
import { useCommit } from "../useCommit";
import { Avatar } from "../Avatar";
import { Art } from "@garizs/dnd-ui/Art";
import { LookStep } from "../Wizard";
import { recordsAtTable } from "./NotesTab.model";
import "./LoreTab.css";

const APPEARANCE = { age: "Возраст", height: "Рост", weight: "Вес", eyes: "Глаза", hair: "Волосы", skin: "Кожа" };
const TRAITS = { personality: "Черты характера", ideals: "Идеалы", bonds: "Привязанности", flaws: "Слабости" };
const keys = <T extends object>(obj: T) => Object.keys(obj) as Array<keyof T>;

/** At the table the words go there while they are typed. Everybody sees the name and the picture, so these two go together,
 * when the player is done, and the window says why when the table does not take them. */
function LookEditor({ c, onClose }: { c: Character; onClose: () => void }) {
  const update = useStore(s => s.update), writeTexts = useStore(s => s.writeTexts), table = useTable(), seated = !!table?.seated;
  const [look, setLook] = useState<Partial<Pick<Character, "name" | "portrait">>>({});
  const { pending, status, send } = useCommit(table?.commit);
  const shown = seated ? { ...c, ...look } : c, name = look.name !== undefined && look.name !== c.name, picture = "portrait" in look && look.portrait !== c.portrait;
  const change = (f: (x: Character) => void) => {
    if (!seated) return void update(c.id, f);
    const next = cloneHero(shown);
    f(next);
    if (next.name !== shown.name || next.portrait !== shown.portrait) setLook(was => ({ ...was,
      ...(next.name !== shown.name && { name: next.name }), ...(next.portrait !== shown.portrait && { portrait: next.portrait }) }));
    else writeTexts(c.id, f);
  };
  const bad = name && !!nameProblem(shown.name);
  const finish = () => {
    if (!name && !picture) return onClose();
    send(x => { Object.assign(x, name && { name: look.name }, picture && { portrait: look.portrait }); return true; }, "", onClose);
  };
  return <MechanicCard kind="character" mode="edit" open onClose={onClose} title="О персонаже"
    footer={seated && (name || picture || pending) ? <>
      {status}
      <Button onClick={() => setLook({})} disabled={pending}>Вернуть как было</Button>
      <ApplyButton className="grow" pending={pending} disabled={bad} onClick={finish}>Сохранить имя и портрет</ApplyButton>
    </> : undefined}>
    <div className="lore-editor" inert={pending}><LookStep c={shown} upd={change} storyOpen /></div>
  </MechanicCard>;
}

export function LoreTab({ c }: { c: Character }) {
  const update = useStore(s => s.update), table = useTable(), seated = !!table?.seated;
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
          <Button className="small" onClick={() => setEdit(true)}>Изменить</Button>
        </div>
      </div>
      {fields.length > 0 && <dl className="lore-appearance">{fields.map(k => <div key={k}>
        <dt>{APPEARANCE[k]}</dt><dd>{ap[k]}</dd>
      </div>)}</dl>}
      {seated && <p className="tip">{recordsAtTable}</p>}
    </section>

    {showLinks && <SectionNav className="lore-links" buttonClassName="small ghost" label="Рассказ героя" items={sections}/>}
    {!sections.length && <section className="card">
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
    <section className="card">
      {custom && <>
        <h2 className="bg-title">{custom.name}</h2>
        {custom.description && <div className="lore-text">{custom.description}</div>}
        {custom.feature && <><h3>Особенность</h3><div className="lore-text">{custom.feature}</div></>}
      </>}
      <Disclosure open={!!custom}>
        <DisclosureSummary>{bg ? "Изменить предысторию" : "Добавить предысторию"}</DisclosureSummary>
        <BackgroundActions c={c} upd={upd} showSummary={false} commit={seated ? table?.commit : undefined} />
      </Disclosure>
    </section>
    {edit && <LookEditor c={c} onClose={() => setEdit(false)} />}
  </div>;
}
