import { IconNotes } from "@tabler/icons-react";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { inventoryName } from "../../rules/derive";
import { useStore } from "../../state/store";

export function NotesTab({ c }: { c: Character }) {
  const write = useStore(s => s.writeNotes);
  const items = c.inventory.filter(i => i.notes?.trim());
  return <>
    <section className="card">
      <div className="head">
        <h2 className="row"><IconNotes size={20} aria-hidden />Заметки</h2>
        <span className="faint">Личные</span>
      </div>
      <textarea className="hero-journal" aria-label="Заметки персонажа" placeholder="Имена, зацепки, планы на следующую встречу…"
        value={c.notes} onChange={event => write(c.id, event.target.value)} />
      <div className="faint">Сохраняются в этом браузере и в личном файле героя. Мастер и другие игроки их не видят.</div>
    </section>
    {items.length > 0 && <section className="card">
      <h2>Заметки о вещах</h2>
      {items.map(i => <div key={i.uid} className="item-note">
        <b>{inventoryName(i, catalogFor(c))}</b>
        <div>{i.notes}</div>
      </div>)}
    </section>}
  </>;
}
