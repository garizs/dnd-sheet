import { Fragment, useEffect, useRef, useState } from "react";
import { copyName, nameProblem, renumbered, totalLevel, type Character } from "../rules/character";
import { decodeSave } from "../state/legacyText";
import { exportFile } from "../state/download";
import { useStore } from "../state/store";
import { Button } from "@garizs/dnd-ui/Button";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { ApplyButton, ConfirmButtons, MechanicCard } from "@garizs/dnd-ui/Mechanics";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { CheckboxField, FileField, TextField } from "@garizs/dnd-ui/Fields";
import { catalogWarnings, homeReason, tableReason, NoBooks, wayToTable, type CatalogWarning } from "../table/catalogWarnings";
import { type TableFile, useTable } from "../table/bridge";
import { writeHeroFile } from "../table/heroFile";
import { addHero, earlierHeroes, NoRoomForHim, openFile, openForTable, type OpenedFile, replaceHero, returnEarlier } from "../table/heroHome";
import "./heroFiles.css";

/** "24 декабря, 21:43", and the year when it is another one */
export const fileTime = (at: number) => {
  const day = new Date(at), year = day.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return day.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year }) + ", " + day.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
};
const say = (text: string) => useStore.getState().notify({ text });

function useSave(c: Character) {
  const [error, setError] = useState("");
  const save = async () => {
    setError("");
    try {
      await exportFile(writeHeroFile(c), `${c.name.trim() || "Герой"}.dnd.json`);
    } catch (e) {
      setError(`${(e as Error).message} Резервная копия сохранит героя как есть.`);
    }
  };
  return { save, failed: error && <SystemMessage role="alert" className="bad-box">{error}</SystemMessage> };
}

export function SaveHero({ c }: { c: Character }) {
  const { save, failed } = useSave(c);
  return <>
    <Button variant="ghost" className="li tap hero-file-action" onClick={save} data-testid="hero-save">
      <SystemSymbol id="system:file-download" size={21}/>
      <span><b>Сохранить в файл</b><span className="faint">Герой целиком, с портретом и дневником</span></span>
    </Button>
    {failed}
  </>;
}

/** There is no room for the hero of today among the earlier ones: first a file, and to lose him takes a press of its own. */
function SaveFirst({ c, onLose, children }: { c: Character; onLose(): void; children: string }) {
  const { save, failed } = useSave(c);
  return <>
    <ApplyButton onClick={save} data-testid="hero-save-first">Сохранить в файл</ApplyButton>
    {failed}
    <ApplyButton intent="danger" onClick={onLose} data-testid="hero-lose">{children}</ApplyButton>
  </>;
}

/** The heroes that a file or a return has replaced. */
export function EarlierHeroes({ c, done }: { c: Character; done: () => void }) {
  // Read again whenever the record changes.
  useStore(s => s.transfers?.[c.id]);
  const [error, setError] = useState<{ at: number; reason: Error } | null>(null);
  const earlier = earlierHeroes(c.id);
  if (!earlier.length) return null;
  const bring = (at: number, lose?: true) => {
    let kept: boolean;
    try { kept = returnEarlier(c.id, at, lose); }
    catch (e) { return setError({ at, reason: e as Error }); }
    // The open menu would cover the message.
    done();
    say("Прежний герой возвращён. " + (kept ? "Нынешний — в «Прежних версиях»." : "Нынешний на устройстве не сохранён."));
  };
  return <>
    <Disclosure className="earlier-heroes" data-testid="earlier-heroes">
      <DisclosureSummary>Прежние версии · {earlier.length}</DisclosureSummary>
      {earlier.map(({ at, why, hero }) => <Fragment key={at}><div className="li">
        <span className="grow">{fileTime(at)} · {totalLevel(hero)} ур.<span className="faint">{why}</span></span>
        <Button variant="secondary" onClick={() => bring(at)}>Вернуть</Button>
      </div>
      {error?.at === at && <div className="vital-stack">
        <SystemMessage role="alert" className="bad-box">{error.reason.message}</SystemMessage>
        {error.reason instanceof NoRoomForHim && <>
          <SaveFirst c={c} onLose={() => bring(at, true)}>Вернуть без нынешней версии</SaveFirst>
          <Button variant="ghost" onClick={() => setError(null)}>Отмена</Button>
        </>}
      </div>}
      </Fragment>)}
    </Disclosure>
  </>;
}

/** refused: none of these heroes opens, so there is no sheet that could show less of him. */
function ImportWarnings({ warnings, refused }: { warnings: CatalogWarning[]; refused: boolean }) {
  const atTable = !!useTable()?.GameImport;
  if (!warnings.length) return null;
  return (
    <SystemMessage className="warn-box" role="alert" style={{ overflowWrap: "anywhere", marginBottom: 10 }}>
      <b>В каталоге этой версии нет части записей.</b>
      {warnings.map(({ hero, summary }, i) => <div key={i}><b>{hero}</b> · {summary}</div>)}
      <div style={{ marginTop: 6 }}>
        {!refused && "Лист может не показать некоторые способности и предметы или иначе рассчитать характеристики. "}
        {atTable ? "Откройте исходный файл в полном личном листе и выберите «Сохранить в файл». Новый файл включит записи для этого героя."
          // At home this is a personal sheet already: the one that has the books is where the hero came from.
          : `Откройте ${warnings.length > 1 ? "каждого из этих героев" : "этого героя"} в том личном листе, где он сохранён, и выберите «Сохранить в файл»: новый файл привезёт недостающее с собой. `
            + "Или обновите этот лист: «Проверить обновления» внизу списка персонажей."}
      </div>
    </SystemMessage>
  );
}

/** Bigger than any backup copy: the page would only choke on it. */
const largest = 64 * 1024 * 1024;
const alone = ({ characters, quarantined }: OpenedFile) => characters.length === 1 && !quarantined.length ? characters[0] : undefined;
type Opened = OpenedFile & { text: string; warnings: CatalogWarning[]; original?: boolean };

const FromFile = ({ name, level, saved, undated, noTexts }: { name: string; level: number } & Pick<OpenedFile, "saved" | "undated" | "noTexts">) => <>
  <h2>{name || "Без имени"} · {level} ур.</h2>
  {!!saved && <p>{undated ? "Герой в файле изменён" : "Файл от"} {fileTime(saved)}.</p>}
  {noTexts && <p className="warn-box">Файл сохранил мастер: дневника, заметок и истории в нём нет.</p>}
</>;

/** The same question at the table, where the hero goes to the computer of the GM. Nothing of the file stays here.
 * cancel: what the way out is called, if it is not a mere refusal. */
export function SeatFileCard({ hero, saved = 0, undated, noTexts, nights, seat, cancel = "Отмена", onClose, onDone }: {
  hero: Character; seat: TableFile; cancel?: string; onClose(): void; onDone(): void;
} & Pick<OpenedFile, "saved" | "undated" | "noTexts" | "nights">) {
  const now = useStore(s => s.seated ? s.chars[s.seated.id] : undefined), same = now?.id === hero.id;
  const [taken, setTaken] = useState(false), [error, setError] = useState(""), [going, setGoing] = useState<"replace" | "copy">();
  // A name the table does not take is mended here, the file keeps its own.
  const [name, setName] = useState(hero.name), wrong = name.trim() ? nameProblem(name) : "Напишите имя героя.";
  // Asked again after a lost answer, he is the same copy.
  const copy = useRef<Character>(undefined), asked = useRef<Character>(undefined), known = same || taken;
  // The answer has been lost, and the player is he already. The table says itself who is played now.
  const late = !going && !!asked.current && now?.id === asked.current.id;
  useEffect(() => { if (late) onDone(); }, [late]);
  const act = (way: "replace" | "copy") => async () => {
    let sent = { ...hero, name: name.trim() };
    if (way === "copy" && known) sent = copy.current = { ...copy.current ?? renumbered(hero), name: copyName(sent.name, seat.names.map(name => ({ name }))) };
    asked.current = way === "copy" ? sent : undefined;
    setError("");
    setGoing(way);
    const refusal = await seat.take(way, sent, undated ? 0 : saved, nights);
    setGoing(undefined);
    if (refusal) {
      setTaken(refusal.taken ?? false);
      return setError(refusal.taken ? "" : refusal.why);
    }
    asked.current = undefined;
    onDone();
    if (way === "replace") say("Герой взят из файла. Мастер видит это в журнале.");
  };
  const off = !!seat.blocked || !!wrong || !!going;
  return <MechanicCard open kind="character" mode="choose" title={known ? "Такой герой уже есть" : "Герой из файла"} onClose={() => { if (!going) onClose(); }}
    footer={<div className="vital-stack">
      {error && <SystemMessage role="alert" className="bad-box">{error}</SystemMessage>}
      {seat.blocked && <SystemMessage role="status" className="warn-box" data-testid="hero-file-blocked">{seat.blocked}</SystemMessage>}
      {same && <ApplyButton onClick={act("replace")} disabled={off} pending={going === "replace"} data-testid="hero-replace">Заменить</ApplyButton>}
      <ApplyButton intent={same ? "secondary" : "primary"} onClick={act("copy")} disabled={off} pending={going === "copy"} data-testid={known ? "hero-copy" : "hero-add"}>
        {known ? "Добавить копией" : "Играть за него"}
      </ApplyButton>
      <Button variant="ghost" disabled={!!going} onClick={onClose} data-testid="hero-file-cancel">{cancel}</Button>
    </div>}>
    <div className="hero-file-card" data-testid="hero-file-card">
      <FromFile name={hero.name} level={totalLevel(hero)} {...{ saved, undated, noTexts }}/>
      {(wrong || name !== hero.name) && <><label>Имя героя</label><TextField aria-label="Имя героя" value={name} onValueChange={setName} error={wrong}/></>}
      {same ? <p className="muted">«Заменить» возьмёт из файла всё: уровень, хиты, запасы{noTexts ? " и вещи. Ваши записи за столом сотрутся" : ", вещи и записи"}. Место на карте останется. «Добавить копией» даст второго героя, прежний останется в кампании.</p>
        : taken ? <p className="muted">Он уже есть в этой кампании, но сейчас вы играете за другого. Чтобы заменить его, вернитесь к нему по нику и откройте файл ещё раз.</p>
        : <p className="muted">Герой появится в кампании, и вы станете играть за него.{now && ` «${now.name}» останется в кампании, вернуться к нему можно по нику.`}</p>}
    </div>
  </MechanicCard>;
}

const newFile = "Дома откройте меню героя, выберите «Сохранить в файл» и откройте здесь новый файл.";
/** A file without the books of the hero: whose it is and why no button works. */
function NoBooksCard({ error: { message, who }, onClose }: { error: NoBooks; onClose(): void }) {
  return <MechanicCard open kind="character" mode="choose" title="Герой из файла" onClose={onClose} footer={<div className="vital-stack">
    <SystemMessage role="alert" className="bad-box">{message}</SystemMessage>
    <ApplyButton disabled data-testid="hero-replace">Заменить</ApplyButton>
    <ApplyButton intent="secondary" disabled data-testid="hero-copy">Добавить копией</ApplyButton>
    <Button variant="ghost" onClick={onClose}>Отмена</Button>
  </div>}>
    <div className="hero-file-card" data-testid="hero-file-card">
      <FromFile {...who!}/>
      {who!.bare && <p className="muted">{newFile}</p>}
    </div>
  </MechanicCard>;
}

/** What to do with the file. A hero this sheet does not have is not asked about, unless something is wrong with him. */
function FileCard({ file, onRecover, onClose, onDone }: { file: Opened; onRecover(): void; onClose(): void; onDone(): void }) {
  const { characters, quarantined, saved, undated, noTexts, warnings, original } = file, hero = alone(file), atTable = !!useTable()?.GameImport;
  const current = useStore(s => hero && Object.hasOwn(s.chars, hero.id) ? s.chars[hero.id] : undefined);
  const [error, setError] = useState<Error | null>(null);
  const act = (work: () => string) => () => {
    let told: string;
    try { told = work(); }
    catch (e) { return setError(e as Error); }
    onDone();
    say(told);
  };
  const add = act(() => {
    if (hero) {
      addHero(hero);
      return current ? "Копия героя добавлена." : "Герой добавлен.";
    }
    const { imported, isolated } = useStore.getState().importFile(file.text, !original);
    return `Добавлено героев: ${imported}.` + (isolated ? ` Отложено для проверки: ${isolated}. Исходники доступны в списке персонажей.` : "");
  });
  const replace = (lose?: true) => act(() => "Герой взят из файла. "
    + (replaceHero(hero!, lose) ? "Прежний — в «Прежних версиях»." : "Прежний на устройстве не сохранён."));

  return <MechanicCard open kind="character" mode="choose" title={current ? "Такой герой уже есть" : hero ? "Герой из файла" : "Резервная копия"}
    onClose={onClose} footer={<>
      {error && <SystemMessage role="alert" className="bad-box">{error.message}</SystemMessage>}
      {current ? <div className="vital-stack">
        {error instanceof NoRoomForHim ? <SaveFirst c={current} onLose={replace(true)}>Заменить без прежней версии</SaveFirst>
          : <ApplyButton onClick={replace()} data-testid="hero-replace">Заменить</ApplyButton>}
        <ApplyButton intent="secondary" onClick={add} data-testid="hero-copy">Добавить копией</ApplyButton>
        <Button variant="ghost" onClick={onClose}>Отмена</Button>
      </div> : <ConfirmButtons onCancel={onClose} onConfirm={add} data-testid="hero-add">
        {hero ? "Добавить героя" : characters.length ? "Добавить героев" : "Сохранить для проверки"}
      </ConfirmButtons>}
    </>}>
    <div className="hero-file-card" data-testid="hero-file-card">
      {hero ? <>
        <FromFile name={hero.name} level={totalLevel(hero)} {...{ saved, undated, noTexts }}/>
        {current && <p className="muted">Герой в листе изменён {fileTime(current.updatedAt)}.</p>}
      </> : <p>Герои из файла добавятся к вашим. Кто уже есть в листе, останется как был, а из файла придёт его копия.</p>}
      {(file.recovered || original) && <div className="warn-box">
        <label><CheckboxField checked={!original} onChange={onRecover}/> Восстановить кириллицу</label>
        <p>В файле нарушена кодировка. Проверьте имя, описание и предметы. Часть букв могла измениться.</p>
      </div>}
      <ImportWarnings warnings={warnings} refused={!catalogWarnings({ characters, quarantined: [] }).length}/>
      {!hero && <div className="list">
        {characters.map((c, i) => <div key={i} className="li">
          <b className="grow">{c.name || "Без имени"}</b>
          <span>{totalLevel(c)} ур.</span>
        </div>)}
      </div>}
      {quarantined.length > 0 && <div className="bad-box">
        Сохраним отдельно для проверки
        {quarantined.map(q => <div key={q.id}>{q.name} · {(atTable ? tableReason : homeReason)(q.reason, q.raw)}</div>)}
        {atTable && <div style={{ marginTop: 6 }}>{wayToTable}</div>}
      </div>}
    </div>
  </MechanicCard>;
}

export function LoadHero({ done }: { done?: () => void } = {}) {
  const table = useTable(), atTable = !!table?.GameImport, seat = table?.seated ? table.file : undefined;
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [error, setError] = useState("");
  const [lacks, setLacks] = useState<NoBooks>();
  const [warnings, setWarnings] = useState<CatalogWarning[]>([]);
  const view = (text: string, original = false): Opened => {
    const file = seat ? openForTable(text) : openFile(text, !original);
    // At the table a hero who does not open is named with the reason: there is no sheet of his that could lack something.
    return { ...file, text, original, warnings: catalogWarnings(atTable ? { ...file, quarantined: [] } : file) };
  };

  const read = async (blob: File) => {
    setError("");
    setWarnings([]);
    setReading(true);
    let text = "";
    try {
      if (blob.size > largest) throw new Error("Файл слишком большой для героя или резервной копии.");
      text = await blob.arrayBuffer().then(buffer => decodeSave(new Uint8Array(buffer))).catch(() => {
        throw new Error("Не удалось прочитать файл. Сохраните его на устройстве и выберите снова.");
      });
      if (atTable && !seat && /"kind"\s*:\s*"dnd-(hero|game)"/.test(text)) throw new Error("Это файл героя для стола. Нажмите «Выбрать файл героя» вверху.");
      const file = view(text), hero = alone(file);
      if (seat && !hero) throw new Error("За столом берут одного героя. Выберите файл с одним героем.");
      if (seat) return setOpened(file);
      if (!hero || file.recovered || file.warnings.length || Object.hasOwn(useStore.getState().chars, hero.id)) return setOpened(file);
      addHero(hero);
      done?.();
      say("Герой добавлен.");
    } catch (e) {
      if (seat && e instanceof NoBooks && e.who) return setLacks(e);
      const { message, cause } = e as Error, read = cause instanceof Error ? cause.message : message;
      const reason = atTable ? tableReason(read, text) : read;
      setWarnings(atTable ? [] : catalogWarnings(text));
      setError(reason === read ? `Файл не открыт. ${message}` : `${reason} ${seat ? newFile : wayToTable}`);
    } finally {
      setReading(false);
    }
  };

  return <>
    <Button variant={done ? "ghost" : undefined} className={(done ? "li tap " : "") + "hero-file-action"} pending={reading}
      onClick={() => fileRef.current?.click()} data-testid="hero-open">
      <SystemSymbol id="system:file-check" size={21}/>
      <span><b>{reading ? "Проверяем файл…" : "Открыть файл"}</b>
        <span className="faint">{seat ? "Герой из личного листа: заменить или добавить копией" : atTable ? "Резервная копия или прежний личный файл" : "Герой со стола или с другого устройства, резервная копия"}</span></span>
    </Button>
    <FileField ref={fileRef} aria-label="Файл героя или резервной копии" data-testid="hero-file" accept="application/json,text/plain,.json,.txt" hidden onChange={e => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) void read(file);
    }}/>
    {error && <SystemMessage className="bad-box" role="alert">{error}</SystemMessage>}
    {error && <ImportWarnings warnings={warnings} refused/>}
    {lacks && <NoBooksCard error={lacks} onClose={() => setLacks(undefined)}/>}
    {opened && seat && <SeatFileCard hero={alone(opened)!} {...opened} seat={seat} onClose={() => setOpened(null)} onDone={() => { setOpened(null); done?.(); }}/>}
    {opened && !seat && <FileCard file={opened} onClose={() => setOpened(null)} onDone={() => { setOpened(null); done?.(); }}
      onRecover={() => setOpened(view(opened.text, !opened.original))}/>}
  </>;
}
