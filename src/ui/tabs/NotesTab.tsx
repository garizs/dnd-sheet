import { Fragment, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronRight, Search, X } from "lucide-react";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { inventoryName } from "../../rules/derive";
import { useStore } from "../../state/store";
import { Art, itemArt } from "../Art";
import { ItemInfo } from "./ItemsTab";
import { noteExcerpt, occurrences } from "./NotesTab.model";
import "./NotesTab.css";

function highlight(text: string, query: string) {
  const ranges = occurrences(text, query);
  let index = 0;
  const result = ranges.map(([start, end]) => {
    const plain = text.slice(index, start);
    index = end;
    return <Fragment key={start}>{plain}<mark>{text.slice(start, end)}</mark></Fragment>;
  });
  return <>{result}{text.slice(index)}</>;
}

// Selection offsets are character positions. Measure wrapped lines with the
// textarea's font and width so a result far below the fold is visible, too.
function reveal(field: HTMLTextAreaElement, start: number, end: number) {
  field.focus({ preventScroll: true });
  field.setSelectionRange(start, end);
  const size = getComputedStyle(field);
  const mirror = document.createElement("div");
  Object.assign(mirror.style, {
    position: "absolute", visibility: "hidden", pointerEvents: "none", whiteSpace: "pre-wrap",
    overflowWrap: "anywhere", boxSizing: "border-box", width: field.clientWidth + "px",
    font: size.font, lineHeight: size.lineHeight, letterSpacing: size.letterSpacing, padding: size.padding,
  });
  mirror.textContent = field.value.slice(0, start) + " ";
  document.body.append(mirror);
  field.scrollTop = Math.max(0, mirror.offsetHeight - field.clientHeight / 2);
  mirror.remove();
  field.scrollIntoView({ block: "center" });
}

export function NotesTab({ c }: { c: Character }) {
  const write = useStore(s => s.writeNotes);
  const notify = useStore(s => s.notify);
  const [search, setSearch] = useState(false);
  const [text, setText] = useState("");
  const [uid, setUid] = useState<string>();
  const editor = useRef<HTMLTextAreaElement>(null);
  const query = useRef<HTMLInputElement>(null);
  const show = useRef<HTMLButtonElement>(null);
  const needle = text.trim();
  const journal = occurrences(c.notes, needle);
  const items = c.inventory.filter(i => i.notes?.trim()).map(item => ({
    item, name: inventoryName(item, catalogFor(c)), notes: item.notes!,
  })).filter(({ name, notes }) => !needle || occurrences(name, needle).length || occurrences(notes, needle).length);
  const current = uid && c.inventory.find(i => i.uid === uid);

  useEffect(() => {
    if (uid && !current) {
      setUid(undefined);
      notify({ text: "Предмет удалён из снаряжения." });
      (query.current ?? show.current)?.focus({ preventScroll: true });
    }
  }, [uid, current, notify]);

  const switchSearch = () => {
    flushSync(() => { setText(""); setSearch(!search); });
    (search ? show.current : query.current)?.focus();
  };

  return <div className="notes-tab">
    <section className="card">
      <div className="head">
        <h2>Все заметки</h2>
        <button className="ghost" type="button" ref={show} onClick={switchSearch} aria-expanded={search}
          aria-label={search ? "Закрыть поиск" : "Искать в заметках"}>
          {search ? <X aria-hidden size={20} /> : <Search aria-hidden size={20} />}
        </button>
      </div>
      {search && <div className="notes-query">
        <Search size={18} aria-hidden />
        <input type="search" ref={query} aria-label="Текст или предмет" placeholder="Текст или предмет"
          value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === "Escape" && !text) switchSearch(); }} />
        {text && <button className="ghost" aria-label="Очистить запрос" onClick={() => {
          setText("");
          query.current?.focus();
        }}><X size={17} aria-hidden /></button>}
      </div>}
    </section>

    <section className="card">
      <h2>Личные заметки</h2>
      <div role="status" className="notes-status">
        {needle && (!journal.length && !items.length ? "Совпадений нет"
          : !journal.length ? "Совпадения только в вещах"
            : "Найдено в личных записях — " + journal.length)}
        {needle && <span className="main-visually-hidden">В вещах — {items.length}</span>}
      </div>
      {needle && journal.map(([start, end]) => {
        const excerpt = noteExcerpt(c.notes, start, end);
        return <button type="button" key={start} className="notes-hit" onClick={() => {
          flushSync(() => { setText(""); setSearch(false); });
          if (editor.current) reveal(editor.current, start, end);
        }}>
          {excerpt.before}<mark>{excerpt.match}</mark>{excerpt.after}
        </button>;
      })}
      {/* Keep the actual editing field and its caret while search results are open. */}
      <div hidden={!!needle}>
        <textarea ref={editor} className="hero-journal" aria-label="Заметки персонажа"
          placeholder="Имена, зацепки, планы на следующую встречу…"
          value={c.notes} onChange={event => write(c.id, event.target.value)} />
        <p className="faint">Сохраняются в этом браузере и в личном файле героя. Мастер и другие игроки их не видят.</p>
      </div>
    </section>
    {(items.length > 0 || needle) && <section className="card">
      <h2>Заметки о вещах{needle && " · " + items.length}</h2>
      {items.map(({ item, name, notes }) =>
        <button type="button" key={item.uid} className="item-note" onClick={() => setUid(item.uid)}>
          <Art art={itemArt(item)} />
          <span><b>{highlight(name, needle)}</b>{highlight(notes, needle)}</span>
          <ChevronRight size={18} aria-hidden />
        </button>)}
    </section>}
    {current && <ItemInfo c={c} uid={current.uid} returnLabel="Вернуться к заметкам"
      onClose={() => {
        if (!items.some(i => i.item.uid === uid)) (query.current ?? show.current)?.focus({ preventScroll: true });
        setUid(undefined);
      }} />}
  </div>;
}
