import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { useStore } from "./state/store";
import "./styles.css";
import { SessionProvider } from "./table/vtt/client";
import "./table/vtt/client.css";

// A new version is downloaded in the background and waits: the player decides when to reload
// (all data is in local storage, nothing is lost, but a reload mid-fight closes open dialogs).
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    useStore.getState().notify({ text: "Доступна новая версия приложения", sticky: true, action: { label: "Обновить", run: () => void updateSW(true) } });
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    // an app kept open for a whole session still learns about updates
    const check = () => void reg.update().catch(() => {});
    setInterval(check, 60 * 60 * 1000);
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && check());
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionProvider><App /></SessionProvider>
  </StrictMode>,
);
