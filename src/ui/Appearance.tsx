import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { ColorField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { MechanicCard } from "@garizs/dnd-ui/Mechanics";
import "./Appearance.css";

const modes = [
  ["system", "Система", "system:device-desktop"],
  ["light", "Светлая", "system:sun"],
  ["dark", "Тёмная", "system:moon"],
] as const;
const palette = [
  ["Кремовый", "#f4deb7"], ["Песочный", "#d9b685"], ["Бежевый", "#d0bca9"],
  ["Пудровый", "#e7b6c1"], ["Персиковый", "#fab899"], ["Айвори", "#f3efda"],
] as const;
type Preferences = { mode: typeof modes[number][0]; tint: string | null };
const key = "dnd-sheet-appearance";
const defaults: Preferences = { mode: "dark", tint: null };
const hexColor = /^#[0-9a-f]{6}$/i;

function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (modes.some(([mode]) => mode === saved?.mode) &&
      (saved.tint === null || (typeof saved.tint === "string" && hexColor.test(saved.tint)))) return saved;
  } catch { /* The sheet also works when storage is disabled. */ }
  return defaults;
}

const OpenAppearance = createContext<() => void>(() => {});

export function AppearanceButton({ closeMenu }: { closeMenu?: () => void }) {
  const open = useContext(OpenAppearance);
  return <Button type="button" className={closeMenu ? "li tap ghost" : "appearance-button"} aria-haspopup="dialog"
    onClick={() => { closeMenu?.(); open(); }}>
    <SystemSymbol id="system:palette" size={19}/> Оформление
  </Button>;
}

export function Appearance({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(readPreferences);
  const [open, setOpen] = useState(false);
  const [temporary, setTemporary] = useState(false);
  const { mode, tint } = prefs;

  useLayoutEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const root = document.documentElement;
    function apply() {
      const dark = mode === "system" ? system.matches : mode === "dark";
      root.dataset.theme = dark ? "dark" : "light";
      root.toggleAttribute("data-tinted", dark && !!tint);
      root.style.setProperty("--tint", tint);
      const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (bar) bar.content = getComputedStyle(document.body).backgroundColor;
    }
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [mode, tint]);

  function change(next: Preferences) {
    setPrefs(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setTemporary(false);
    } catch { setTemporary(true); }
  }
  function choose(color: string | null) {
    change({ mode: "dark", tint: color });
  }

  return <OpenAppearance.Provider value={() => setOpen(true)}>
    {children}
    <MechanicCard kind="settings" mode="edit" open={open} onClose={() => setOpen(false)} title="Оформление">
      <div className="appearance">
        <div className="appearance-modes" role="group" aria-label="Тема">
          {modes.map(([value, name, iconId]) =>
            <Button key={value} pressed={mode === value} onClick={() => change({ ...prefs, mode: value })}>
              <SystemSymbol id={iconId} size={18}/>{name}
            </Button>)}
        </div>
        <div>
          <h3>Оттенок тёмной темы</h3>
          <div className="faint">Выберите цвет, чтобы включить тёмную тему.</div>
        </div>
        <div className="appearance-colors" role="group" aria-label="Пастельные оттенки">
          {palette.map(([name, color]) => <Button key={color} pressed={tint === color} onClick={() => choose(color)}>
            <span style={{ backgroundColor: color }}>{tint === color && <SystemSymbol id="system:check" size={19}/>}</span>
            {name}
          </Button>)}
        </div>
        <label className="appearance-custom">
          <ColorField aria-label="Свой цвет" value={tint ?? "#b98cf0"} onValueChange={choose} />
          <span className="grow">Свой цвет</span>
          <code>{(tint ?? "#b98cf0").toUpperCase()}</code>
        </label>
        {temporary && <SystemMessage role="status" className="faint">Хранилище недоступно. Тема действует до перезагрузки.</SystemMessage>}
        <div className="row">
          <Button variant="ghost" onClick={() => choose(null)}>Классическая тёмная</Button>
          <Button variant="primary" className="grow" onClick={() => setOpen(false)}>Готово</Button>
        </div>
      </div>
    </MechanicCard>
  </OpenAppearance.Provider>;
}
