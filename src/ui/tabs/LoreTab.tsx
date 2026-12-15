import { BackgroundActions } from "../CustomBackground";
import { backgroundOf, customOf } from "../../rules/background";
// "Лор": who the character is — portrait, appearance, personality, allies and backstory,
// shown in full so the player can glance at it while roleplaying.
import { useState } from "react";
import type { Character } from "../../rules/character";
import { catalog } from "../../data/catalog";
import { useStore } from "../../state/store";
import { Sheet as Modal } from "../common";
import { Avatar } from "../Avatar";
import { LookStep } from "../Wizard";

const AP_LABEL: Record<string, string> = { age: "Возраст", height: "Рост", weight: "Вес", eyes: "Глаза", hair: "Волосы", skin: "Кожа" };
/** order on the tab: what you need mid-scene first, the long backstory last */
const ST_ORDER: { key: keyof NonNullable<Character["story"]>; label: string }[] = [
  { key: "personality", label: "Черты характера" },
  { key: "ideals", label: "Идеалы" },
  { key: "bonds", label: "Привязанности" },
  { key: "flaws", label: "Слабости" },
  { key: "allies", label: "Союзники и организации" },
  { key: "history", label: "История" },
];

export function LoreTab({ c }: { c: Character }) {
  const update = useStore((s) => s.update);
  const [edit, setEdit] = useState(false);
  const ap = Object.entries(c.appearance ?? {}).filter(([k, v]) => v && AP_LABEL[k]);
  const story = c.story ?? {};
  const filled = ST_ORDER.filter((s) => story[s.key]?.trim());
  const align = catalog.ref.alignments.find((a) => a.id === c.alignment)?.name;
  const bg = backgroundOf(c)?.name;
  const custom = customOf(c);

  return (
    <>
      <div className="card">
        <div className="lore-head">
          <Avatar c={c} size={112} />
          <div className="grow" style={{ minWidth: 0 }}>
            <h2>{c.name || "Без имени"}</h2>
            <div className="muted">{[align, bg && `Предыстория: ${bg}`].filter(Boolean).join(" · ")}</div>
            <button className="small" style={{ marginTop: 8 }} onClick={() => setEdit(true)}>Изменить</button>
          </div>
        </div>
        {ap.length > 0 && (
          <div className="lore-ap">
            {ap.map(([k, v]) => (
              <div key={k}><span className="faint">{AP_LABEL[k]}</span><div>{v}</div></div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        {custom && <>
          <h2 className="bg-title">{custom.name}</h2>
          {custom.description && <div className="lore-text">{custom.description}</div>}
          {custom.feature && <><h3 style={{ marginTop: 8 }}>Особенность</h3><div className="lore-text">{custom.feature}</div></>}
        </>}
        <BackgroundActions c={c} upd={(f) => update(c.id, f)} showSummary={false} />
      </div>
      {filled.length === 0 && !custom && (
        <div className="card empty">
          <div>Здесь будет всё о герое: характер, союзники и история.</div>
          <button className="primary" style={{ marginTop: 8 }} onClick={() => setEdit(true)}>Заполнить</button>
        </div>
      )}
      {filled.map((s) => (
        <div className="card" key={s.key}>
          <h2>{s.label}</h2>
          <div className="lore-text">{story[s.key]}</div>
        </div>
      ))}

      {edit && (
        <Modal open onClose={() => setEdit(false)} title="О персонаже">
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <LookStep c={c} upd={(f) => update(c.id, f)} storyOpen />
          </div>
        </Modal>
      )}
    </>
  );
}
