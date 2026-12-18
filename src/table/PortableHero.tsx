import { useRef, useState } from "react";
import { derive } from "../rules/derive";
import { totalLevel, type Character } from "../rules/character";
import { decodeSave } from "../state/legacyText";
import { fileJson } from "../state/fileJson";
import { exportFile } from "../state/download";
import { parseCharacterImport, type CharacterImport } from "../state/saves";
import { useStore } from "../state/store";
import { Sheet as Modal } from "../ui/common";
import { catalogWarnings, type CatalogWarning } from "./catalogWarnings";
import { useTable } from "./bridge";
import { heroSupplement } from "./heroSupplement";
import { ResultPanel, ReturnButton } from "./GameFiles";
import { gameFileSize, previewReturn } from "./transfer";

function pick<T extends object, K extends keyof T>(value: T, ...keys: K[]): Pick<T, K> {
  return Object.fromEntries(keys.map((key) => [key, value[key]])) as Pick<T, K>;
}

/** The existing single-character format. Keep device and table metadata out of the file. */
function heroJson(c: Character) {
  const turn = c.turn;
  const hero: Character = {
    ...pick(c, "v", "id", "name", "player", "createdAt", "updatedAt", "created", "portrait",
      "raceId", "subraceId", "backgroundId", "customBackground", "alignment", "base", "raceBonusChoice",
      "classes", "hpMethod", "asi", "skills", "expertise", "extraProfs", "languages", "choices", "spells",
      "inventory", "money", "xp", "hitDiceUsed", "slotsUsed", "pactUsed", "used", "conditions", "exhaustion",
      "concentration", "concentrationSlot", "inspiration", "toggles", "notes", "log", "appearance", "story"),
    supplement: heroSupplement(c),
    hp: pick(c.hp, "current", "temp", "maxOverride"),
    deathSaves: pick(c.deathSaves, "ok", "fail", "stable"),
    turn: turn && {
      ...pick(turn, "action", "bonus", "reaction", "attacks", "extraActions", "outsideTurn", "once"),
      pool: turn.pool && pick(turn.pool, "left", "label", "kind"),
      revelation: turn.revelation && pick(turn.revelation, "form", "rounds"),
      spells: turn.spells?.map((s) => pick(s, "economy", "level")),
    },
  };
  const text = fileJson(hero, 2);
  parseCharacterImport(text); // Check the actual file is readable before handing it to the OS.
  return text;
}

export function SaveHero({ c }: { c: Character }) {
  const notify = useStore((s) => s.notify);
  const save = async () => {
    try {
      await exportFile(heroJson(c), `${c.name || "персонаж"}.json`);
    } catch (e) {
      notify({ text: `Не удалось сохранить героя. ${(e as Error).message}` });
    }
  };
  return (
    <button className="li tap ghost" onClick={save} style={{ textAlign: "left" }}>
      <span aria-hidden>⇩</span>
      <span>Сохранить героя<br /><span className="faint">Экспорт в файл JSON вместе с заметками и портретом</span></span>
    </button>
  );
}

function ImportScores({ hero }: { hero: Character }) {
  // Show the calculated scores with ancestry and ASIs before adding a copy.
  let scores;
  try { scores = derive(hero).scores; }
  catch { return <p role="alert">Не удалось рассчитать характеристики для предпросмотра.</p>; }
  return <div className="row wrap faint" data-testid="import-scores">
    <span>СИЛ {scores.str.value}</span><span>ЛОВ {scores.dex.value}</span><span>ТЕЛ {scores.con.value}</span>
    <span>ИНТ {scores.int.value}</span><span>МДР {scores.wis.value}</span><span>ХАР {scores.cha.value}</span>
  </div>;
}

function ImportWarnings({ warnings }: { warnings: CatalogWarning[] }) {
  if (!warnings.length) return null;
  return (
    <div className="warn-box" role="alert" style={{ overflowWrap: "anywhere", marginBottom: 10 }}>
      <b>В каталоге этой версии нет части записей.</b>
      {warnings.map(({ hero, summary }, i) => <div key={i}><b>{hero}</b> · {summary}</div>)}
      <div style={{ marginTop: 6 }}>
        Лист может не показать некоторые способности и предметы или иначе рассчитать характеристики.
        Откройте исходный файл в полном личном листе и выберите «Сохранить героя». Новая копия включит записи для этого героя.
      </div>
    </div>
  );
}

export function LoadHero({ targetId, done }: { targetId?: string; done?: () => void } = {}) {
  const table = useTable();
  const personal = !table?.GameImport;
  const expectResult = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const importFile = useStore((s) => s.importFile);
  const notify = useStore((s) => s.notify);
  const [reading, setReading] = useState(false);
  const [returned, setReturned] = useState<ReturnType<typeof previewReturn> | null>(null);
  const [preview, setPreview] = useState<(CharacterImport & { text: string; original?: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<CatalogWarning[]>([]);

  const read = async (file: File) => {
    setError(null);
    setReading(true);
    let text = "";
    try {
      if ((expectResult.current || targetId) && file.size > gameFileSize) throw new Error("Слишком большой файл итогов.");
      text = await file.arrayBuffer().then(buffer => decodeSave(new Uint8Array(buffer))).catch(() => {
        throw new Error("Не удалось прочитать файл. Сохраните его на устройстве и выберите снова.");
      });
      if (personal && (targetId || expectResult.current || /"kind"\s*:\s*"dnd-(?:result|created)"/.test(text))) {
        setReturned(previewReturn(text, targetId));
        return;
      }
      const parsed = parseCharacterImport(text);
      if (!parsed.characters.length && !parsed.quarantined.length) throw new Error("В файле нет героев.");
      setWarnings(catalogWarnings(parsed));
      setPreview({ ...parsed, text });
    } catch (e) {
      setWarnings(catalogWarnings(text));
      setError(`Импорт не выполнен. ${(e as Error).message}`);
    } finally {
      setReading(false);
    }
  };
  const confirm = () => {
    if (!preview) return;
    setPreview(null);
    try {
      const result = importFile(preview.text, !preview.original);
      notify({ text: `Импортировано героев: ${result.imported}.${result.isolated ? ` Отложено для проверки: ${result.isolated}. Исходники доступны в списке персонажей.` : ""}` });
    } catch (e) {
      setError(`Импорт не выполнен. ${(e as Error).message}`);
    }
  };

  return (
    <>
      {personal && <ReturnButton menu={!!targetId} disabled={reading} pick={() => {
        expectResult.current = true;
        fileRef.current?.click();
      }} />}
      {!targetId && <button disabled={reading} onClick={() => {
        expectResult.current = false;
        fileRef.current?.click();
      }}>
        {reading ? "Проверяем файл…" : "Загрузить героя"}<br />
        <span className="faint">Герой или резервная копия в формате JSON (.json или .txt)</span>
      </button>}
      <input ref={fileRef} data-testid="result-input" type="file" accept="application/json,text/plain,.json,.txt" hidden onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void read(file);
      }} />
      {error && <div className="bad-box" role="alert">{error}</div>}
      {error && <ImportWarnings warnings={warnings} />}
      {returned && (
        <Modal open title={returned.created ? "Герой со стола" : "Итоги игры"} onClose={() => setReturned(null)}>
          <ResultPanel preview={returned} close={() => { setReturned(null); done?.(); }} />
        </Modal>
      )}
      {preview && (
        <Modal open title="Загрузка из файла" onClose={() => setPreview(null)}>
          <p>Импорт добавит копии. Существующие герои останутся без изменений.</p>
          {(preview.recovered || preview.original) && <div className="warn-box">
            <label><input type="checkbox" checked={!preview.original} onChange={() => {
              const parsed = parseCharacterImport(preview.text, !!preview.original);
              setWarnings(catalogWarnings(parsed));
              setPreview({ ...parsed, text: preview.text, original: !preview.original });
            }} /> Восстановить кириллицу</label>
            <p>В файле нарушена кодировка. Проверьте имя, описание и предметы после импорта. Часть букв могла измениться.</p>
          </div>}
          <ImportWarnings warnings={warnings} />
          <div className="list" style={{ overflowWrap: "anywhere" }}>
            {preview.characters.map((hero, i) => (
              <div key={i} className="li">
                <b className="grow">{hero.name || "Без имени"}</b>
                <span>Ур. {totalLevel(hero)} · Хиты {hero.hp.current}</span>
              </div>
            ))}
          </div>
          {preview.characters.length === 1 && !warnings.length && <ImportScores hero={preview.characters[0]} />}
          {preview.quarantined.length > 0 && (
            <div className="bad-box" style={{ overflowWrap: "anywhere" }}>
              Сохраним отдельно для проверки
              {preview.quarantined.map((q) => <div key={q.id}>{q.name} · {q.reason}</div>)}
            </div>
          )}
          <div className="row wrap" style={{ marginTop: 12 }}>
            <button onClick={() => setPreview(null)}>Отмена</button>
            <button className="primary grow" onClick={confirm}>
              {!preview.characters.length ? "Сохранить для проверки" : preview.characters.length === 1 ? "Добавить копию" : "Добавить копии"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
