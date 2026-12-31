import { SelectField, TextAreaField, TextField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { symbolText } from "@garizs/dnd-ui/SystemSymbol";
import { useState } from "react";
import { catalog as baseCatalog, skillById } from "../data/catalog";
import { catalogFor } from "../data/personal";
import { copyBackground, customOf, isTool } from "../rules/background";
import { useCommit, type CommitHero } from "./useCommit";
import type { Character, CustomBackground } from "../rules/character";
import { Art } from "@garizs/dnd-ui/Art";
import { ApplyButton, MechanicCard } from "@garizs/dnd-ui/Mechanics";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "ru");
const tools = Object.entries(baseCatalog.ref.proficiencies)
  .filter(([, p]) => isTool(p.type)).map(([id, p]) => ({ id, name: p.name })).sort(byName);

type Props = { c: Character; upd: (f: (x: Character) => void) => void };
const changedElsewhere = "Герой изменился. Проверьте предысторию и сохраните ещё раз.";

export function BackgroundActions({ c, upd, showSummary = true, commit }: Props & { showSummary?: boolean; commit?: CommitHero }) {
  const { pending, status, send, forget } = useCommit(commit);
  const catalog = catalogFor(c);
  const [draft, setDraft] = useState<CustomBackground | null>(null);
  const active = customOf(c);
  const book = c.backgroundId ? catalog.backgrounds[c.backgroundId] : undefined;
  const save = () => {
    if (!draft?.name.trim()) return;
    const write = (x: Character) => {
      x.backgroundId = null;
      x.skills = x.skills.filter((id) => !draft.skills.includes(id));
      x.customBackground = { ...draft, name: draft.name.trim(), description: draft.description.trim(), feature: draft.feature.trim() };
    };
    if (commit) return send(x => { write(x); return true; }, changedElsewhere, () => setDraft(null));
    upd(write);
    setDraft(null);
  };
  const close = () => { setDraft(null); forget(); };
  return (
    <div className="bg-actions">
      {active && showSummary && (
        <div className="info-box">
          <b>{active.name}</b>
          <div>{active.skills.map((s) => skillById[s]?.name).join(" · ") || "Навыки не выбраны"}</div>
          {active.description && <div className="bg-snippet">{active.description}</div>}
        </div>
      )}
      <Button className={active ? "primary" : ""} onClick={() => setDraft(c.customBackground ?? copyBackground(c))}>
        {active ? "Изменить свою предысторию" : c.customBackground ? "Вернуться к своей предыстории" : `${symbolText("system:increase")} Своя предыстория`}
      </Button>
      {book && <Button onClick={() => setDraft(copyBackground(c, book))}>Изменить «{book.name}»</Button>}
      {draft && (
        <MechanicCard kind="character" mode="edit" open onClose={close} title="Своя предыстория" footer={<>
            {status}
            <Button onClick={close}>Отмена</Button>
            <ApplyButton className="grow" pending={pending} disabled={!draft.name.trim()} onClick={save}>Сохранить</ApplyButton>
        </>}>
          <BackgroundForm c={c} draft={draft} change={(patch) => setDraft({ ...draft, ...patch })} />
        </MechanicCard>
      )}
    </div>
  );
}

function BackgroundForm({ c, draft: d, change }: {
  c: Character; draft: CustomBackground; change: (patch: Partial<CustomBackground>) => void;
}) {
  const catalog = catalogFor(c);
  const books = Object.values(catalog.backgrounds).sort(byName);
  const count = d.languages.length + d.tools.length;
  const known = new Set([...(catalog.races[c.raceId]?.languages ?? []), ...c.languages]);
  const kit = d.equipmentId ? catalog.backgrounds[d.equipmentId] : null;
  const remove = (field: "skills" | "languages" | "tools", id: string, name: string) => (
    <Button key={field + id} className="chip on" aria-label={`Убрать: ${name}`}
      onClick={() => change({ [field]: d[field].filter((x) => x !== id) })}>{name} {symbolText("system:remove")}</Button>
  );
  return (
    <div className="bg-form">
      <div className="tip">Согласуйте предысторию с Мастером. Можно взять умение из книги или описать своё.</div>
      <label>Название предыстории<TextField value={d.name} placeholder="Например, Картограф" onChange={(e) => change({ name: e.target.value })} /></label>
      <label>Описание<TextAreaField value={d.description} placeholder="Чем вы занимались до приключений?" onChange={(e) => change({ description: e.target.value })} /></label>
      <label>Взять особенность из книги
        <SelectField value="" onChange={(e) => {
          const f = catalog.backgrounds[e.target.value].feature;
          change({ feature: [f.name, ...f.desc].join("\n") });
        }}>
          <option disabled value="">Выбрать или написать ниже</option>
          {books.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.feature.name}</option>)}
        </SelectField>
      </label>
      <label>Особенность предыстории<TextAreaField value={d.feature} placeholder="Какие связи или возможности это даёт?" onChange={(e) => change({ feature: e.target.value })} /></label>
      <SelectField label={"Навыки · " + d.skills.length + "/2"} aria-label="Добавить навык" value=""
        reason={d.skills.length >= 2 ? "Чтобы выбрать другой навык, уберите один из двух." : null}
        onValueChange={skill => change({ skills: [...d.skills, skill] })}>
          <option disabled value="">Выберите навык</option>
          {[...catalog.ref.skills].sort(byName).filter((s) => !d.skills.includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </SelectField>
      {d.skills.length > 0 && <div className="chips">{d.skills.map((s) => remove("skills", s, skillById[s]?.name ?? s))}</div>}
      {d.skills.some((s) => c.skills.includes(s)) && <div className="warn-box">Совпадающий навык перейдёт в предысторию. В навыках класса освободится место для замены.</div>}
      <SelectField label={"Языки и инструменты · " + count + "/2"} aria-label="Добавить язык или инструмент" value=""
        reason={count >= 2 ? "Чтобы выбрать другое владение, уберите одно из двух." : null}
        onValueChange={value => {
          const [field, id] = value.split(":");
          if (field === "tools") change({ tools: [...d.tools, id] });
          else change({ languages: [...d.languages, id] });
        }}>
          <option disabled value="">Выберите владение</option>
          <optgroup label="Языки">{[...catalog.ref.languages].sort(byName).filter((l) => !known.has(l.id) && !d.languages.includes(l.id)).map((l) =>
            <option key={l.id} value={`languages:${l.id}`}>{l.name}</option>)}</optgroup>
          <optgroup label="Инструменты и транспорт">{tools.filter((t) => !d.tools.includes(t.id)).map((t) =>
            <option key={t.id} value={`tools:${t.id}`}>{t.name}</option>)}</optgroup>
      </SelectField>
      {count > 0 && <div className="chips">
        {d.languages.map((l) => remove("languages", l, catalog.ref.languages.find((v) => v.id === l)?.name ?? l))}
        {d.tools.map((t) => remove("tools", t, catalog.ref.proficiencies[t]?.name ?? t))}
      </div>}
      <label>Снаряжение предыстории
        <SelectField value={d.equipmentId ?? ""} onChange={(e) => change({ equipmentId: e.target.value || null })}>
          <option value="">Без набора</option>
          {books.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.gold} зм</option>)}
        </SelectField>
      </label>
      {kit && <div className="tip row">
        <Art art={"background:" + kit.id} size={38} />
        <span>{kit.equipment.map(it => catalog.equipment[it.id]?.name).filter(Boolean).join(", ")} · {kit.gold ?? 0} зм</span>
      </div>}
      {(d.skills.length < 2 || count < 2) && <div className="tip">По правилам можно выбрать два навыка и два владения языками или инструментами. Выбор можно дополнить позже.</div>}
      <div className="tip">Набор выдаётся со стартовым снаряжением. Уже полученные вещи и монеты сохранятся.</div>
    </div>
  );
}
