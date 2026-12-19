import { useState } from "react";
import { IconDownload, IconFileCheck } from "@tabler/icons-react";
import { totalLevel, type Character } from "../rules/character";
import { useStore } from "../state/store";
import { departure, type Selection } from "./gameResult";
import { exportGameFile, type previewReturn } from "./transfer";
import "./gameFiles.css";

export function TakeToGame({ c }: { c: Character }) {
  const pending = useStore(s => s.transfers?.[c.id]);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState("");
  const record = departure.safeParse(pending);

  function save() {
    setError("");
    if (!replace && record.success && !record.data.applied) {
      setReplace(true);
      return;
    }
    setReplace(false);
    try {
      exportGameFile(c, (c.name || "Герой") + "-игра.dnd.json");
      useStore.getState().notify({ text: "Откройте QR стола камерой телефона и выберите скачанный файл." });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return <>
    {c.inventory.some(i => i.stats) && <div className="warn-box">
      Для изменённых предметов нужен обновлённый стол. Он получит игровые параметры. Личные названия, тексты эффектов и заметки останутся в листе.
    </div>}
    {replace ? <div className="warn-box">
      <b>Заменить файл для игры?</b>
      <p>После замены личный лист примет итоги только от нового файла. Сначала верните итоги предыдущей игры, если они у вас есть.</p>
      <div className="row wrap">
        <button className="grow" onClick={() => setReplace(false)}>Отмена</button>
        <button className="primary" onClick={save}>Заменить файл</button>
      </div>
    </div> : <button className="li tap ghost game-file-action" onClick={save} data-testid="game-export">
      <IconDownload size={21} aria-hidden />
      <span><b>Взять на игру</b><span className="faint">Личный файл одного героя с умениями, заклинаниями, снаряжением и портретом. Заметки и история останутся здесь.</span></span>
    </button>}
    {error && <div role="alert" className="bad-box">{error}</div>}
  </>;
}

export function ReturnButton({ menu, disabled, pick }: { menu: boolean; disabled: boolean; pick: () => void }) {
  return <button disabled={disabled} onClick={pick} data-testid="game-return"
    className={menu ? "li tap ghost game-file-action" : "game-file-action"}>
    <IconFileCheck size={21} aria-hidden />
    <span><b>Вернуть итоги</b>
      <span className="faint">{menu ? "Сверить изменения с личным листом" : "Файл итогов или новый герой, созданный за столом"}</span>
    </span>
  </button>;
}

export function ResultPanel({ preview, close }: { preview: ReturnType<typeof previewReturn>; close: () => void }) {
  const { hero, exportedAt, changes, created } = preview;
  const [selection, setSelection] = useState<Selection>({});
  const [error, setError] = useState("");
  const unresolved = changes.filter((change, i) => change.conflict && !selection[i]).length;
  function apply() {
    try {
      preview.apply(selection);
      close();
      useStore.getState().notify({ text: created ? "Герой добавлен в личный лист." : "Итоги сохранены в личном листе." });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return <div className="transfer-result" data-testid="result-preview">
    <div className="transfer-result-details">
      <div className="game-subject">
        <h2>{hero.name || "Без имени"} · {totalLevel(hero)} ур.</h2>
        <div className="muted">{created ? "За столом" : "Экспорт"} · {new Date(exportedAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}</div>
        {created && <p>Хиты {hero.hp.current} · Опыт {hero.xp ?? 0} · Золото {hero.money.gp} · Предметов {hero.inventory.length}</p>}
      </div>
      {created ? <p>В личном листе появится новый герой с тем же идентификатором.</p>
        : !changes.length ? <p>Изменений для переноса нет. Можно закрыть эту игру.</p>
        : <p>Сверьте значения. Личные записи останутся в листе.</p>}
      {changes.map((change, i) => (
        <div key={i} className={change.conflict ? "warn-box" : "card"} data-testid="result-change">
          <b>{change.label}</b>
          {change.conflict && <div className="muted">До игры — {change.base}. Значение изменилось и дома, и за столом. Выберите, что сохранить.</div>}
          <div className="game-compare">
            {(["home", "table"] as const).map(source => {
              const title = source === "home" ? "В листе" : "За столом";
              return change.conflict
                ? <label className="game-choice" key={source}>
                  <input type="radio" name={"decision-" + i} value={source} checked={selection[i] === source}
                    onChange={() => setSelection({ ...selection, [i]: source })} />
                  <span><span className="faint">{title}</span>{change[source]}</span>
                </label>
                : <div key={source}><span className="faint">{title}</span>{change[source]}</div>;
            })}
          </div>
        </div>
      ))}
    </div>
    <div className="game-footer">
      {error && <div role="alert" className="bad-box">{error}</div>}
      {!!unresolved && <div className="muted" role="status">Осталось выбрать · {unresolved}</div>}
      <div className="row wrap">
        <button onClick={close}>Отмена</button>
        <button className="primary grow" data-testid="result-apply" disabled={!!unresolved || !!error} onClick={apply}>
          {created ? "Добавить героя" : changes.length ? "Сохранить итоги" : "Завершить"}
        </button>
      </div>
    </div>
  </div>;
}
