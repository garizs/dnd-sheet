import { IconInfoCircle } from "@tabler/icons-react";
import { useState } from "react";
import { catalog as baseCatalog, skillById, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { Feature } from "../rules/types";
import { affinities, divineMagic, featureCount, grantedChoices, matchesGrant, optionRestriction, pickedGrants, type GrantedChoice } from "../rules/featureOptions";
import { GameRow } from "./GameRow";
import { RulesText, Sheet as Modal } from "./common";
import { SpellRead } from "./tabs/MagicTab";
import "./choices.css";

export type EditCharacter = (change: (x: Character) => void) => void;
type Props = { c: Character; sheet: Sheet; edit: EditCharacter };
const shortName = (f: Feature) => f.name.replace(/^[^:]+:\s*/, "");

export function choiceName(id: string) {
  return catalogChoiceName(baseCatalog, id);
}

export function catalogChoiceName(catalog: Catalog, id: string) {
  return catalog.features[id] ? shortName(catalog.features[id]) : skillById[id]?.name ?? catalog.spells[id]?.name ??
    catalog.ref.proficiencies[id]?.name ?? id;
}

function GrantPicker({ grant: g, f, c, sheet, edit }: Props & { grant: GrantedChoice; f: Feature }) {
  const catalog = catalogFor(c);
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState("");
  const [pageSize, setPageSize] = useState(12);
  const picked = pickedGrants(c, g);
  const caster = sheet.casting.find((k) => k.classId === f.class || k.classId === `owner:${f.id}`);
  const list = catalog.spellList.filter((s) => matchesGrant(g, s, c) && (!g.book || c.spells.some((k) => k.classId === "wizard" && k.id === s.id)) && (s.name + " " + s.en).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, "ru"));
  const select = (id: string) => edit((x) => {
    x.choices[g.key] = picked.includes(id) ? picked.filter((v) => v !== id) : g.count === 1 ? [id] : [...picked, id];
  });
  return <div className="granted-spells">
    <div className="head"><b>{g.title}</b><span className={`pill ${picked.length === g.count ? "good" : "warn"}`}>{picked.length}/{g.count}</span></div>
    {picked.map((id) => <button key={id} className="chip on" onClick={() => select(id)}>{catalog.spells[id].name} ×</button>)}
    {g.key === divineMagic && <p className="tip">Выберите склонность. С повышением уровня можно заменить это заклинание на другое из списка жреца.</p>}
    {g.book && <p className="tip">{f.id === "spell-mastery" ? "Подготовьте выбранное заклинание, чтобы накладывать его без ячейки на базовом уровне." : "Каждое всегда подготовлено и доступно один раз без ячейки до короткого или продолжительного отдыха."}</p>}
    {g.ritualOnly && <p className="tip">При наличии Книги теней эти заклинания доступны только как ритуалы.</p>}
    {g.arcanum && <p className="tip">Без ячейки, один раз за продолжительный отдых.</p>}
    <input type="search" aria-label={`Поиск · ${g.title}`} placeholder="Поиск заклинания" value={query}
      onChange={(e) => { setQuery(e.target.value); setPageSize(12); }} />
    {list.slice(0, pageSize).map((sp) => {
      const on = picked.includes(sp.id);
      const taken = !on && !g.book && (c.spells.some((s) => s.classId === f.class && s.id === sp.id) ||
        sheet.racialSpells.some((s) => s.classId === f.class && s.spellId === sp.id));
      const limit = !on && g.count > 1 && picked.length >= g.count;
      return <GameRow key={sp.id} art={"spell:" + sp.id} title={sp.name}
        detail={[g.key === divineMagic && affinities[sp.id], sp.level ? sp.level + " ур." : "Заговор", sp.cast].filter(Boolean).join(" · ")}
        onTap={() => setPreview(sp.id)} onInfo={() => setPreview(sp.id)} muted={!on && (limit || taken)}
        control={<button className="small" disabled={taken || limit} aria-pressed={on}
          aria-label={(on ? "Убрать" : "Выбрать") + " · " + sp.name} onClick={() => select(sp.id)}>
          {taken ? "Уже есть" : on ? "Убрать" : "Выбрать"}
        </button>} />;
    })}
    {preview && <SpellRead id={preview} c={c} classId={caster?.classId ?? f.class} onClose={() => setPreview("")} />}
    {!list.length && <div className="tip">{g.book && !query ? "Сначала добавьте заклинания этого уровня в книгу." : "Ничего не найдено"}</div>}
    {list.length > pageSize && <button className="small" onClick={() => setPageSize(pageSize + 12)}>Показать ещё</button>}
  </div>;
}

/** The same controls edit the creation wizard, an uncommitted level and an existing sheet. */
export function FeatureChoices({ f, c, sheet, edit, before }: Props & { f: Feature; before?: Character }) {
  const catalog = catalogFor(c);
  const level = c.classes.find((e) => e.classId === f.class)?.level ?? 0;
  const picked = c.choices[f.id] ?? [];
  const n = featureCount(f, level);
  const expert = f.choice?.kind === "expertise";
  const options = f.invocations ?? f.choice?.options;
  const [open, setOpen] = useState("");
  const [query, setQuery] = useState("");
  const toggle = (id: string) => edit((x) => {
    const next = picked.includes(id) ? picked.filter((v) => v !== id) : n === 1 ? [id] : [...picked, id];
    x.choices[f.id] = next;
    if (expert) x.expertise = [...x.expertise.filter((v) => !picked.includes(v)), ...next];
  });
  const previous = before?.choices[f.id] ?? [];
  const known = catalog.ref.skills.filter((s) => sheet.skills[s.id].prof === "prof" || picked.includes(s.id));
  const expertiseIds = known.map((s) => s.id);
  if (f.class === "rogue" && sheet.profs.has("thieves-tools") && (!c.expertise.includes("thieves-tools") || picked.includes("thieves-tools"))) expertiseIds.push("thieves-tools");
  const text = f.choice?.kind === "terrain" || f.choice?.kind === "enemy";
  const candidates = (options ?? []).map((id) => catalog.features[id ?? ""]).filter(Boolean)
    .map((opt) => ({ opt, reason: optionRestriction(c, f, opt, level) }))
    .filter(({ opt }) => (opt.name + " " + opt.en).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(!!a.reason) - Number(!!b.reason));
  return <div className="feature-picks" data-owner={f.id}>
    {n > 0 && <div className="head"><b>{expert ? "Удвоить мастерство" : f.invocations ? "Воззвания" : "Выберите"}</b>
      <span className={`pill ${picked.length === n ? "good" : "warn"}`}>{picked.length}/{n}</span></div>}
    {text ? <label>{f.name}<input value={picked[0] ?? ""} placeholder={f.choice?.kind === "enemy" ? "Например, нежить" : "Например, лес"}
      onChange={(e) => { const value = e.target.value; edit((x) => { x.choices[f.id] = value.trim() ? [value] : []; }); }} /></label>
    : expert ? <>
      <div className="tip">Выберите владения, ещё не получившие удвоенный бонус. Сейчас это +{sheet.prof.value} к проверке сверх обычного владения.</div>
      {expertiseIds.map((id) => <label key={id} className="pick-line"><input type="checkbox" checked={picked.includes(id)}
        disabled={!picked.includes(id) && picked.length >= n} onChange={() => toggle(id)} />
        <span>{catalogChoiceName(catalog, id)}<span className="tip">{skillById[id]?.desc?.[0]}</span></span></label>)}
      {expertiseIds.length < n && <p className="warn-box">Сначала добавьте владения навыками.</p>}
    </> : options && <>
      {options.length > 8 && <input type="search" aria-label={`Поиск · ${f.name}`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск умения" />}
      {picked.length > 0 && options.length > 8 && <div className="tip">Выбрано · {picked.map(id => catalogChoiceName(catalog, id)).join(", ")}</div>}
      {candidates.map(({ opt, reason }) => {
        const on = picked.includes(opt.id);
        const limit = !on && n > 1 && picked.length >= n;
        const locked = previous.includes(opt.id) && previous.some((id) => !picked.includes(id));
        const spells = f.id === "circle-of-the-land" ? catalog.subclasses.land.spells.filter((s) => s.feature === opt.id) : [];
        const unavailable = limit || (on ? locked : !!reason);
        const note = reason ?? (locked && on ? "За уровень можно заменить только один прежний вариант." : limit ? "Сначала освободите место." : undefined);
        const read = () => setOpen(opt.id);
        return <div key={opt.id} className={on ? "pick-selected" : ""}>
          <GameRow art={"feature:" + opt.id} title={shortName(opt)} detail={note}
            muted={unavailable} onTap={read} onInfo={read} label={"Описание · " + shortName(opt)}
            control={<>
              <button type="button" className="game-row-info" aria-label={"Правила · " + shortName(opt)} aria-haspopup="dialog" onClick={read}>
                <IconInfoCircle size={19} stroke={1.7} aria-hidden />
              </button>
              <label className="pick-toggle"><input type={n === 1 ? "radio" : "checkbox"}
              aria-label={shortName(opt)} checked={on} disabled={unavailable} onChange={() => toggle(opt.id)} /></label></>} />
          {open === opt.id && <Modal open onClose={() => setOpen("")} title={shortName(opt)} art={"feature:" + opt.id}
            subtitle={f.name}>
            {note && <p className="info-box">{note}</p>}
            {spells.length ? spells.map(s => <div key={s.spell}>{s.level} ур. · {catalog.spells[s.spell].name}</div>)
              : <RulesText paras={opt.desc} />}
          </Modal>}
        </div>;
      })}
      {!candidates.length && <div className="tip">Ничего не найдено</div>}
    </>}
    {grantedChoices(f).map((g) => <GrantPicker key={g.key} grant={g} f={f} c={c} sheet={sheet} edit={edit} />)}
  </div>;
}
