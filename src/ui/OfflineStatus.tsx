import { SystemSymbol } from "./library/SystemSymbol";
import { SystemMessage } from "./library/Notice";
import { useEffect, useState } from "react";

/** A cached manifest alone is not enough. An installed worker has completed precaching. */
export function OfflineStatus() {
  const [status, setStatus] = useState<"loading" | "failed" | "ready">("loading");
  useEffect(() => {
    if (import.meta.env.DEV || !("serviceWorker" in navigator)) return;
    let cancelled=false;
    const timeout=setTimeout(()=>{ if (!cancelled) setStatus("failed"); }, 120000);
    void navigator.serviceWorker.ready.then(reg => {
      const ready=() => {
        if (!cancelled && reg.active?.state==="activated") {
          clearTimeout(timeout);
          setStatus("ready");
        }
      };
      if (reg.active?.state==="activated") ready();
      else reg.active?.addEventListener("statechange",ready,{once:true});
    }).catch(()=>{ if (!cancelled) setStatus("failed"); });
    return () => {cancelled=true;clearTimeout(timeout);};
  },[]);
  if (import.meta.env.DEV || typeof navigator==="undefined") return null;
  return <SystemMessage className="offline-state faint" role="status">
    {status==="ready" ? <><SystemSymbol id="system:cloud-check" size={18}/>Лист готов к игре без сети</> :
      !("serviceWorker" in navigator) || status==="failed" ? "Не удалось подтвердить офлайн-доступ. Проверьте подключение и свободную память." :
      <><SystemSymbol id="system:cloud-download" size={18}/>Сохраняем лист и рисунки для игры без сети…</>}
  </SystemMessage>;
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
