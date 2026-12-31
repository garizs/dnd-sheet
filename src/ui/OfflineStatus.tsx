import { useTable } from "../table/bridge";
import { applyUpdate, checkUpdates, saveArt, useUpdates } from "../updates";
import { Button } from "@garizs/dnd-ui/Button";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";

function Download({ label, files }: { label: string; files?: { done: number; total: number } }) {
  return <div className="sheet-download">
    <div>{label}{files && files.total > 0 && <b>{files.done} / {files.total}</b>}</div>
    <progress aria-label={label} value={files?.done} max={files?.total || 1} />
  </div>;
}

/** Visible even in an open character. Checking in the background never moves the sheet. */
export function UpdateProgress() {
  const status = useUpdates(s => s.status);
  const files = useUpdates(s => s.files);
  if (status !== "downloading") return null;
  return <div className="update-banner faint">
    <Download label="Загружаем обновление" files={files} />
  </div>;
}

const messages = {
  checking: "Проверяем обновления…",
  current: "Установлена последняя версия",
  installing: "Сохраняем лист для игры без сети",
  downloading: "Загружаем обновление",
  ready: "Новая версия готова",
  applying: "Применяем обновление…",
  failed: "Не удалось проверить или загрузить обновление. Проверьте соединение и свободную память.",
  offline: "Нет сети. Проверим обновления при подключении.",
  reload: "Версия обновлена в другой вкладке",
};

export function OfflineStatus() {
  const { status, files, art, cached } = useUpdates();
  // The hero of a page of the table lives with the GM: there is no playing offline, and the phone has nothing to update.
  const atTable = !!useTable()?.GameImport;
  if (atTable || import.meta.env.DEV || typeof navigator === "undefined") return null;
  if (!("serviceWorker" in navigator)) return <SystemMessage className="offline-state faint">
    Этот браузер не поддерживает обновления и игру без сети.
  </SystemMessage>;
  const busy = ["checking", "installing", "downloading", "applying"].includes(status);
  const canApply = status === "ready" || status === "reload";
  const complete = art && art.done === art.total && !art.failed;
  return <div className="offline-state faint">
    <SystemMessage>{messages[status]}</SystemMessage>
    {status === "installing" || status === "downloading"
      ? <Download label="Файлы листа" files={files} />
      : <Button variant={canApply ? "primary" : "secondary"} pending={busy}
          onClick={canApply ? applyUpdate : checkUpdates}>
          {status === "reload" ? "Перезагрузить" : canApply ? "Обновить" : "Проверить обновления"}
        </Button>}
    {cached && (complete || import.meta.env.VITE_STANDALONE_SHEET !== "true"
      ? <div><SystemSymbol id="system:cloud-check" size={18}/>Лист готов к игре без сети</div>
      : <>
          <Download label="Рисунки для игры без сети" files={art} />
          {art?.failed && <>
            <SystemMessage>Лист доступен без сети. Часть рисунков не загрузилась.</SystemMessage>
            <Button onClick={saveArt}>Докачать рисунки</Button>
          </>}
        </>)}
  </div>;
}

export function Credits() {
  return <div className="faint sheet-credits">
    Неофициальный лист персонажа. Проект не одобрен и не спонсируется правообладателями.
    Часть материалов © Wizards of the Coast LLC.
    Изображения из Baldur’s Gate 3 © Larian Studios и Wizards of the Coast.
    <a href="https://bg3.wiki/wiki/Main_Page" rel="noreferrer" target="_blank">Изображения из BG3 Wiki</a>
    <a href="https://company.wizards.com/en/legal/fancontentpolicy" rel="noreferrer" target="_blank">Правила для фанатских работ</a>
    <a href="https://baldursgate3.game/bg3-fan-content-terms/" rel="noreferrer" target="_blank">Условия BG3</a>
    <p>52 рисунка созданы для листа с помощью ИИ.</p>
    Телега из набора Medieval Cart от Remos. Bleed's Game Art - patreon.com/bleed.
    Убраны прозрачные поля, изменены размер и формат.
    <a href="https://remos.itch.io/medieval-cart-isometric-top-down" rel="noreferrer" target="_blank">Набор Medieval Cart</a>
    <a href="https://creativecommons.org/licenses/by/4.0/" rel="noreferrer" target="_blank">Лицензия CC BY 4.0</a>
  </div>;
}
