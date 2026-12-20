import { useRef, useState } from "react";
import { holder, linked } from "../../rules/profiles/artificer";
import { IconInfoCircle, IconSearch } from "@tabler/icons-react";
import { catalogFor } from "../../data/personal";
import { attuneLimit } from "../../rules/attune";
import type { Character, InvItem } from "../../rules/character";
import { inventoryName, type Sheet } from "../../rules/derive";
import { searchRank } from "../../rules/itemCatalog";
import { formatWeight, recoverArrows, replacing, unitWeight } from "../../rules/itemGear";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { itemArt } from "../Art";
import { ApplyButton, MechanicCard, MechanicPrice, MechanicRow } from "../library/Mechanics";
import { gearProfiles } from "../gearProfiles";
import { GearStep } from "../StartingGear";
import { ItemCatalog } from "./ItemCatalog";
import { ItemBond, ItemInfo, SwapGear } from "./ItemInfo";
import { equipGear, equippable, itemView } from "./ItemVisual";
import "./ItemsTab.css";

export { ItemInfo } from "./ItemInfo";

const COIN: { id: keyof Character["money"]; name: string }[] = [
  { id: "pp", name: "пм" }, { id: "gp", name: "зм" }, { id: "ep", name: "эм" }, { id: "sp", name: "см" }, { id: "cp", name: "мм" },
];

function CoinInput({ c, coin, connected }: { c: Character; coin: typeof COIN[number]; connected: boolean }) {
  const update = useStore(s => s.update);
  const [draft, setDraft] = useState<{ text: string; start: number }>();
  const value = c.money[coin.id];
  const stale = draft && draft.start !== value;
  function edit(text: string) {
    const next = Math.min(1_000_000_000, Number(text) || 0);
    if (connected) setDraft({ text: text === "" ? "" : String(next), start: draft?.start ?? value });
    else update(c.id, x => { x.money[coin.id] = next; });
  }
  function save() {
    if (!draft || stale) return;
    setDraft(undefined);
    if (!connected || Number(draft.text) === value) return;
    update(c.id, x => {
      if (draft.start !== x.money[coin.id]) throw new Error("Баланс изменился. Сверьте его перед правкой.");
      x.money[coin.id] = Number(draft.text);
    });
  }
  return <div className={stale ? "gear-stale" : ""}>
    <label>{coin.name}<input aria-label={coin.name} data-testid={"hero-money-" + coin.id} inputMode="numeric" enterKeyHint="done"
      value={draft?.text ?? value} onChange={e => edit(e.target.value.replace(/\D/g, ""))}
      onBlur={save} onKeyDown={e => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") { e.stopPropagation(); setDraft(undefined); }
      }} /></label>
    {stale && <>
      <p role="alert">Баланс изменился. За столом {value} {coin.name}. Сверьте введённую сумму.</p>
      <div className="gear-buttons"><button onClick={() => setDraft(undefined)}>Принять {value}</button>
        <button onClick={() => setDraft({ ...draft, start: value })}>Продолжить правку</button></div>
    </>}
  </div>;
}

type Props = { c: Character; sheet: Sheet; battle?: boolean };
type Layer = "catalog" | "start" | "weight" | "bond" | "swap" | "info" | "arrows";

export function ItemsTab({ c, sheet, battle }: Props) {
  const cat = catalogFor(c);
  const table = useTable();
  const connected = !!table?.project;
  const update = useStore(s => s.update);
  const [query, setQuery] = useState("");
  const [layer, setLayer] = useState<Layer>();
  const [uid, setUid] = useState("");
  const [ready, setReady] = useState(false);
  const [arrowResult, setArrowResult] = useState("");
  const take = useRef<(() => void) | null>(null);
  const money = useRef<HTMLElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const lastAdded = useRef("");
  const item = c.inventory.find(i => i.uid === uid);
  const { total, capacity } = sheet.weight;
  const overflow = total > capacity;
  const arrows = c.used["gear:shot:arrow"] ?? 0;
  const locked = !!table?.fighting;
  const equip = sheet.items.filter(x => x.item.equipped);
  const rest = sheet.items.filter(x => !x.item.equipped);
  const matches = ({ item: it, base, magic }: Sheet["items"][number]) =>
    !query.trim() || [base, magic, { name: inventoryName(it, cat), en: "" }].some(v => v && Number.isFinite(searchRank(v, query)));
  const groups = [equip.filter(matches), rest.filter(matches)];
  const empty = !groups.some(g => g.length);
  function open(next: Layer, id = "") { setUid(id); setLayer(next); }
  function focus(id: string, check = false) {
    requestAnimationFrame(() => {
      const row = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-gear-uid]") ?? []).find(r => r.dataset.gearUid === id);
      const control = row?.querySelector<HTMLElement>(check ? "input" : ".game-row-main");
      control?.focus({ preventScroll: true });
      control?.scrollIntoView({ block: "nearest" });
    });
  }
  function close() {
    setLayer(undefined);
    if (layer === "catalog" && lastAdded.current) {
      focus(lastAdded.current);
      lastAdded.current = "";
    }
  }
  function toggle(it: InvItem) {
    if (locked) return;
    update(c.id, x => equipGear(x, it.uid, !it.equipped));
    setLayer(undefined);
    focus(it.uid, true);
  }
  function toMoney() {
    money.current?.scrollIntoView({ block: "start" });
    money.current?.querySelector<HTMLInputElement>("[data-testid=hero-money-gp]")?.focus({ preventScroll: true });
  }

  function row({ item: it, base, magic }: Sheet["items"][number]) {
    const name = inventoryName(it, cat);
    const featured = it.equipped && !!base?.weapon && !!it.stats?.name;
    const mass = unitWeight(it, cat);
    const held = equippable(it, base, magic)||linked(c,it.uid).length>0;
    const wearer=holder(c,it.uid);
    const ground=c.profiles?.divine?.ground?.includes(it.uid);
    const links=linked(c,it.uid);
    const onOpen = () => open("info", it.uid);
    return <div key={it.uid} className="gear-entry" data-gear-uid={it.uid}>
      <MechanicRow kind={base?.weapon ? "weapon" : "item"} art={itemArt(it)} size={featured ? 44 : 40}
        className={`li item-line${featured ? " gear-highlight" : ""}`}
        title={it.qty > 1 ? `${name} ×${it.qty}` : name}
        {...itemView(c, it, base)}
        meta={[
          ground && "На земле · вес не учитывается",
          wearer && `У союзника · ${wearer}`,
          ...links.map(i => `${cat.features[i.id]?.name}${i.charges !== undefined ? " · " + i.charges + " зар." : ""}`),
          featured && base.name,
          featured && mass != null && {kind: "weight", text: `${formatWeight(mass)} фнт`},
          magic && {kind: "rarity", rarity: magic.rarity, text: magic.rarityName},
        ]}
        hideInfo onTap={onOpen} onInfo={onOpen} control={!battle && !wearer && (held || magic?.attune) ? <>
          {magic?.attune && <button type="button" className="gear-bond-button" aria-pressed={it.attuned} disabled={locked}
            aria-label={`${it.attuned ? "Настроен" : "Настроить"} · ${name}`}
            onClick={() => open("bond", it.uid)}>{it.attuned ? "Настроен" : "Настроить"}</button>}
          {held && <label className="gear-equipped">
            <input type="checkbox" disabled={locked} checked={it.equipped}
              title={ground?"Подобрать и надеть":"Надето / в руках"} aria-label={`${ground?"Подобрать и надеть":"Надето или в руках"} · ${name}`}
              onChange={() => !it.equipped && replacing(c, it) ? open("swap", it.uid) : toggle(it)} />
          </label>}
        </> : undefined} />
    </div>;
  }

  return <div className="inventory" ref={root}>
    {!battle && <>
      <div className="gear-summary">
        <button className="stat" data-over={overflow || undefined} onClick={() => open("weight")}>
          <span>Вес</span><b>{formatWeight(total)}</b><small>из {capacity} фнт</small>
        </button>
        <button className="stat" onClick={() => open("bond")}>
          <span>Настройка <IconInfoCircle size={14} aria-hidden /></span>
          <b><MechanicPrice value={{kind:"stock", left:sheet.attuned, max:attuneLimit(c)}} /></b><small>предметы</small>
        </button>
        <button className="stat" onClick={toMoney}><span>Золото</span><b>{c.money.gp}</b><small>зм</small></button>
      </div>
      {overflow && <p className="gear-warning" role="status">Перегруз на {formatWeight(total - capacity)} фнт</p>}
      <div className="gear-search">
        <label><IconSearch size={18} aria-hidden /><input type="search" aria-label="Найти в вещах" placeholder="Найти в вещах"
          value={query} onChange={e => setQuery(e.target.value)} /></label>
        <button className="secondary" onClick={toMoney}>Опыт и деньги</button>
      </div>
      {locked && <p className="faint">Экипировка, хват и настройка доступны после боя за столом. Монеты можно тратить сейчас.</p>}
      {empty && !!query && <div className="gear-buttons">Нет совпадений <button onClick={() => setQuery("")}>Сбросить поиск</button></div>}
    </>}
    {groups.map((group, i) => <section key={i} className="game-group gear-group">
      <div className="gear-heading">
        <h2 className="game-heading">{i ? "Снаряжение" : "Надето и в руках"} <span>{group.length}</span></h2>
        {!!i && !battle && <button className="primary" onClick={() => open("catalog")}>+ Добавить</button>}
      </div>
      {group.map(row)}
      {!group.length && !query && <div className="gear-empty faint">{i ? "В рюкзаке ничего нет." : "Ничего не надето."}</div>}
      {!!i && !battle && !c.inventory.length && !c.startingGear && !connected &&
        <button className="secondary gear-start-button" onClick={() => open("start")}>Стартовое снаряжение</button>}
    </section>)}
    {!battle && <>
      {arrows > 0 && !connected && <MechanicRow kind="action" art="item:arrow" title="Поиск стрел"
        detail={`потрачено ${arrows}`} price={{kind:"time",text:"1 мин"}} onTap={() => open("arrows")} />}
      {arrowResult && <p role="status">{arrowResult}</p>}
      {!query && gearProfiles(c).map(({ classId, Section }) => Section && <Section key={classId} c={c} sheet={sheet} />)}
      <section className="game-group gear-money" ref={money}>
        <h2 className="game-heading">Опыт и деньги</h2>
        <label>Опыт<input aria-label="Опыт" inputMode="numeric" readOnly={connected}
          value={c.xp ?? 0} onChange={e => {
            const xp = Math.min(1_000_000_000, Number(e.target.value.replace(/\D/g, "")) || 0);
            update(c.id, x => { x.xp = xp; });
          }} />{connected && <span className="faint">Начисляет мастер</span>}</label>
        <div className="gear-coins">{COIN.map(coin => <CoinInput key={coin.id} c={c} coin={coin} connected={connected} />)}</div>
        <small>1 пм = 10 зм, 1 зм = 2 эм = 10 см = 100 мм.</small>
      </section>
    </>}
    {layer === "catalog" && <ItemCatalog c={c} onClose={close} onSaved={id => { lastAdded.current = id; }} />}
    {layer === "info" && <ItemInfo c={c} uid={uid} sheet={sheet} onClose={close} battle={battle} />}
    {layer === "swap" && item && <SwapGear c={c} item={item} onClose={close} onApply={() => toggle(item)} />}
    {layer === "bond" && <ItemBond c={c} sheet={sheet} item={item} onClose={close} />}
    {layer === "weight" && <MechanicCard kind="stat" mode="read" open title="Вес снаряжения" onClose={close}
      subtitle={`${formatWeight(total)} из ${capacity} фнт · СИЛ ${sheet.scores.str.value} × 15`}>
      {overflow && <p className="gear-warning">Перегруз на {formatWeight(total - capacity)} фнт</p>}
      {c.inventory.map(i => {
        const mass = unitWeight(i, cat);
        const elsewhere = holder(c,i.uid) ?? (c.profiles?.divine?.ground?.includes(i.uid) ? "На земле" : undefined);
        return <MechanicRow kind="item" className="gear-component" key={i.uid} art={itemArt(i)} size={32}
          title={`${inventoryName(i, cat)} ×${i.qty}`}
          detail={elsewhere ?? (mass == null ? "Не учтён" : {kind:"weight", text: `${formatWeight(mass * i.qty)} фнт`})} />;
      })}
    </MechanicCard>}
    {layer === "start" && <MechanicCard kind="item" mode="choose" open title="Стартовое снаряжение" onClose={close}
      footer={<ApplyButton disabled={!ready} onClick={() => { take.current?.(); close(); }}>Взять</ApplyButton>}>
      <GearStep c={c} sheet={sheet} upd={fn => update(c.id, fn)} initialGold={c.money.gp} takeRef={take} onReady={setReady} packed />
    </MechanicCard>}
    {layer === "arrows" && <MechanicCard kind="action" mode="apply" price={{kind:"time",text:"1 мин"}} open title="Поиск стрел" onClose={close} art="item:arrow"
      footer={<><ApplyButton intent="secondary" onClick={close}>Отмена</ApplyButton>
        <ApplyButton onClick={() => {
          update(c.id, x => { recoverArrows(x); }, "Поиск стрел");
          setArrowResult(`Возвращено стрел · ${Math.floor(arrows / 2)}`);
          close();
        }}>Минута прошла</ApplyButton></>}>
      После боя потратьте минуту на поиски. Из {arrows} потраченных обычных стрел можно вернуть {Math.floor(arrows / 2)}.
    </MechanicCard>}
  </div>;
}
