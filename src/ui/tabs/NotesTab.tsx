import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { SearchField, TextAreaField } from "@garizs/dnd-ui/Fields";
import { Button, IconButton } from "@garizs/dnd-ui/Button";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { inventoryName } from "../../rules/derive";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { ItemInfo } from "./ItemsTab";
import { noteExcerpt, occurrences, recordsAtTable, textStates } from "./NotesTab.model";
import "./NotesTab.css";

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
  const table = useTable(), state = table?.texts?.state;
  const [search, setSearch] = useState(false);
  const [text, setText] = useState("");
  const [uid, setUid] = useState<string>();
  const editor = useRef<HTMLTextAreaElement>(null);
  const query = useRef<HTMLInputElement>(null);
  const show = useRef<HTMLButtonElement>(null);
  const needle = text.trim();
  const journal = occurrences(c.notes, needle);
  const catalog = catalogFor(c);
  const items = c.inventory.flatMap(item => {
    const notes = item.notes;
    if (!notes?.trim()) return [];
    const name = inventoryName(item, catalog);
    const titleMatches = occurrences(name, needle);
    const matches = occurrences(notes, needle);
    if (needle && !titleMatches.length && !matches.length) return [];
    return [{ item, name, notes, titleMatches, matches }];
  });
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
        <IconButton variant="ghost" type="button" ref={show} onClick={switchSearch} expanded={search}
          aria-label={search ? "Закрыть поиск" : "Искать в заметках"}>
          {search ? <SystemSymbol id="system:lucide-x" size={20}/> : <SystemSymbol id="system:lucide-search" size={20}/>}
        </IconButton>
      </div>
      {search && <div className="notes-query">
        <SystemSymbol id="system:lucide-search" size={18}/>
        <SearchField ref={query} aria-label="Текст или предмет" placeholder="Текст или предмет"
          value={text} onValueChange={setText}
          onKeyDown={e => { if (e.key === "Escape" && !text) switchSearch(); }} />
        {text && <IconButton variant="ghost" aria-label="Очистить запрос" onClick={() => {
          setText("");
          query.current?.focus();
        }}><SystemSymbol id="system:lucide-x" size={17}/></IconButton>}
      </div>}
    </section>

    <section className="card">
      <h2>Личные заметки</h2>
      <SystemMessage role="status" className="notes-status">
        {needle && (!journal.length && !items.length ? "Совпадений нет"
          : !journal.length ? "Совпадения только в вещах"
            : "Найдено в личных записях — " + journal.length)}
        {needle && <span className="main-visually-hidden">В вещах — {items.length}</span>}
      </SystemMessage>
      {needle && journal.map(([start, end]) => {
        const excerpt = noteExcerpt(c.notes, start, end);
        return <Button type="button" key={start} className="notes-hit" onClick={() => {
          flushSync(() => { setText(""); setSearch(false); });
          if (editor.current) reveal(editor.current, start, end);
        }}>
          {excerpt.before}<mark>{excerpt.match}</mark>{excerpt.after}
        </Button>;
      })}
      {/* Keep the actual editing field and its caret while search results are open. */}
      <div hidden={!!needle}>
        <TextAreaField ref={editor} className="hero-journal" aria-label="Заметки персонажа"
          placeholder="Имена, зацепки, планы…"
          value={c.notes} onChange={event => write(c.id, event.target.value)} />
        <p className="faint">{table?.seated ? recordsAtTable
          : "Сохраняются в этом браузере и в личном файле героя. Мастер и другие игроки их не видят."}</p>
        {table?.seated && state && <SystemMessage as="p" role="status" className="faint">{textStates[state]}</SystemMessage>}
      </div>
    </section>
    {(items.length > 0 || needle) && <section className="card">
      <h2>Заметки о вещах{needle && " · " + items.length}</h2>
      {items.map(({ item, name, notes, titleMatches, matches }) =>
        <MechanicRow key={item.uid} mainClassName="item-note"
          kind={item.baseId && catalog.equipment[item.baseId]?.weapon ? "weapon" : "item"}
          art={itemArt(item)} title={name} titleMatches={titleMatches}
          detail={[{kind:"match", text:notes, matches}]} price={{kind:"next"}}
          onTap={() => setUid(item.uid)} />)}
    </section>}
    {current && <ItemInfo c={c} uid={current.uid} returnLabel="Вернуться к заметкам"
      onClose={() => {
        if (!items.some(i => i.item.uid === uid)) (query.current ?? show.current)?.focus({ preventScroll: true });
        setUid(undefined);
      }} />}
  </div>;
}
