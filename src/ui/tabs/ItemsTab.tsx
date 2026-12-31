import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { NumericField, SearchField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { useRef, useState } from "react";
import { create } from "zustand";
import { holder, linked, replicated } from "../../rules/profiles/artificer";
import { HelpTrigger } from "@garizs/dnd-ui/Help";
import { SystemSymbol, symbolText } from "@garizs/dnd-ui/SystemSymbol";
import { catalogFor } from "../../data/personal";
import { attuneLimit } from "../../rules/attune";
import type { Character, InvItem } from "../../rules/character";
import { inventoryName, type Sheet } from "../../rules/derive";
import { searchRank } from "../../rules/itemCatalog";
import { formatWeight, packageSize, recoverArrows, replacing, shotArrows, unitWeight } from "../../rules/itemGear";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { ApplyButton, ConfirmButtons, MechanicCard, MechanicPrice, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { gearProfiles } from "../gearProfiles";
import { GearStep } from "../StartingGear";
import { AmmunitionPack, ItemCatalog } from "./ItemCatalog";
import { ItemBond, ItemInfo, SwapGear } from "./ItemInfo";
import { itemEquipment } from "../../rules/itemEquipment";
import { equipGear, itemView, itemWeight } from "./ItemVisual";
import { hasItemControls, ItemControls } from "@garizs/dnd-ui/ItemControls";
import "./ItemsTab.css";

export { ItemInfo } from "./ItemInfo";

const COIN: { id: keyof Character["money"]; name: string }[] = [
  { id: "pp", name: "пм" }, { id: "gp", name: "зм" }, { id: "ep", name: "эм" }, { id: "sp", name: "см" }, { id: "cp", name: "мм" },
];

/** What the player makes of one kind of coin at the table. base: what the table showed when he began. taken: how much of
 * his change the table has made since. What the GM gives meanwhile is in neither and stays. */
type Count = { base: number; taken: number; sum: number };
/** The sums the table has not answered yet. Outside the field: the player may turn to another tab and come back. */
const useCounts = create<Record<string, Count | undefined>>(() => ({}));
const mostCoins = 1_000_000_000;

/** One edit at a time: a sum typed before the answer waits for it, or it would count on a change the table may refuse. */
async function countCoins(id: string, coin: keyof Character["money"], count: Count, sum: number) {
  const key = id + ":" + coin;
  count.sum = sum;
  if (useCounts.getState()[key]) return;
  useCounts.setState({ [key]: count });
  // Away from the table the same number is the hero of this device.
  while (useStore.getState().seated?.id === id) {
    const sent = count.sum, delta = sent - count.base - count.taken;
    if (!delta) break;
    const { refusal } = await useStore.getState().update(id, x => { x.money[coin] = Math.min(mostCoins, Math.max(0, x.money[coin] + delta)); });
    if (refusal === undefined) count.taken += delta;
    else if (count.sum === sent) break;
  }
  useCounts.setState({ [key]: undefined });
}

function CoinInput({ c, coin, connected }: { c: Character; coin: typeof COIN[number]; connected: boolean }) {
  const update = useStore(s => s.update);
  const sent = useCounts(s => connected ? s[c.id + ":" + coin.id] : undefined);
  const [draft, setDraft] = useState<{ text: string; count: Count }>();
  const value = c.money[coin.id];
  function edit(text: string) {
    const sum = Math.min(mostCoins, Number(text) || 0);
    if (connected) setDraft({ text: text === "" ? "" : String(sum), count: draft?.count ?? sent ?? { base: value, taken: 0, sum: value } });
    else update(c.id, x => { x.money[coin.id] = sum; });
  }
  function save() {
    setDraft(undefined);
    if (draft) void countCoins(c.id, coin.id, draft.count, Number(draft.text));
  }
  return <div>
    <label>{coin.name}<NumericField aria-label={coin.name} data-testid={"hero-money-" + coin.id} inputMode="numeric" enterKeyHint="done"
      value={draft?.text ?? sent?.sum ?? value} onChange={e => edit(e.target.value.replace(/\D/g, ""))}
      onBlur={save} onKeyDown={e => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") { e.stopPropagation(); setDraft(undefined); }
      }} /></label>
  </div>;
}

type Props = { c: Character; sheet: Sheet; addAmmo?:string; onAmmoHandled?:()=>void };
type Layer = "catalog" | "start" | "weight" | "bond" | "swap" | "info" | "arrows";

export function ItemsTab({ c, sheet, addAmmo, onAmmoHandled }: Props) {
  const cat = catalogFor(c);
  const table = useTable();
  const connected = !!table?.seated;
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
  const refill = addAmmo && packageSize(addAmmo)>1 && cat.equipment[addAmmo];
  const { total, capacity } = sheet.weight;
  const overflow = total > capacity;
  const arrows = c.used[shotArrows] ?? 0;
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
    const wearer=holder(c,it.uid);
    const ground=c.profiles?.divine?.ground?.includes(it.uid);
    const links=linked(c,it.uid);
    const action = itemEquipment(it, base, magic, links.length > 0, ground);
    const onOpen = () => open("info", it.uid);
    return <div key={it.uid} className="gear-entry" data-gear-uid={it.uid}>
      <MechanicRow kind={base?.weapon ? "weapon" : "item"} art={itemArt(it)} size={featured ? 44 : 40}
        className={`li item-line${featured ? " gear-highlight" : ""}`}
        title={it.qty > 1 ? `${name} ×${it.qty}` : name}
        {...itemView(c, it, base)}
        meta={[
          ground && "На земле · вес не учитывается",
          wearer && `У союзника · ${wearer}`,
          ...links.map(i => {
            const copy=replicated(i.id);
            return {kind:"uses" as const,art:copy&&cat.magicItems[copy]?"item:"+copy:"feature:"+i.id,
              text:(cat.features[i.id]?.name??"Инфузия")+(i.charges!==undefined?" · "+i.charges+" зар.":"")};
          }),
          featured && base.name,
          featured && mass != null && itemWeight(mass),
          magic && {kind: "rarity", rarity: magic.rarity, text: magic.rarityName},
        ]}
        hideInfo onTap={onOpen} onInfo={onOpen} control={!wearer && hasItemControls(action, magic?.attune) ?
          <ItemControls name={name} action={action} equipped={it.equipped} attuned={it.attuned}
            requiresAttunement={magic?.attune} onBond={() => open("bond", it.uid)}
            onToggle={() => !it.equipped && replacing(c, it) ? open("swap", it.uid) : toggle(it)} /> : undefined} />
    </div>;
  }

  return <div className="inventory" ref={root}>
    <div className="gear-summary">
      <Button className="stat" data-over={overflow || undefined} onClick={() => open("weight")}>
        <span>Вес</span><b>{formatWeight(total)}</b><small>из {capacity} фнт</small>
      </Button>
      <HelpTrigger className="stat" onInfo={() => open("bond")}>
        <span>Настройка <SystemSymbol id="system:info-circle" size={14} /></span>
        <b><MechanicPrice value={{kind:"stock", left:sheet.attuned, max:attuneLimit(c)}} /></b><small>предметы</small>
      </HelpTrigger>
      <Button className="stat" onClick={toMoney}><span>Золото</span><b>{c.money.gp}</b><small>зм</small></Button>
    </div>
    {overflow && <SystemMessage as="p" className="gear-warning" role="status">Перегруз на {formatWeight(total - capacity)} фнт</SystemMessage>}
    <div className="gear-search">
      <label><SystemSymbol id="system:search" size={18}/><SearchField aria-label="Найти в вещах" placeholder="Найти в вещах"
        value={query} onValueChange={setQuery} /></label>
      <Button variant="secondary" onClick={toMoney}>Опыт и деньги</Button>
    </div>
    {empty && !!query && <div className="gear-buttons">Нет совпадений <Button onClick={() => setQuery("")}>Сбросить поиск</Button></div>}
    {groups.map((group, i) => <section key={i} className="game-group gear-group">
      <div className="gear-heading">
        <h2 className="game-heading">{i ? "Снаряжение" : "Надето и в руках"} <span>{group.length}</span></h2>
        {!!i && <Button variant="primary" onClick={() => open("catalog")}>{symbolText("system:increase")} Добавить</Button>}
      </div>
      {group.map(row)}
      {!group.length && !query && <div className="gear-empty faint">{i ? "В рюкзаке ничего нет." : "Ничего не надето."}</div>}
      {!!i && !c.inventory.length && !c.startingGear &&
        <Button variant="secondary" className="gear-start-button" onClick={() => open("start")}>Стартовое снаряжение</Button>}
    </section>)}
    {arrows > 0 && <MechanicRow kind="action" art="item:arrow" title="Поиск стрел"
      detail={`потрачено ${arrows}`} price={{kind:"time",text:"1 мин"}} onTap={() => open("arrows")} />}
    {arrowResult && <SystemMessage as="p" role="status">{arrowResult}</SystemMessage>}
    {!query && gearProfiles(c).map(({ classId, Section }) => Section && <Section key={classId} c={c} sheet={sheet} />)}
    <section className="game-group gear-money" ref={money}>
      <h2 className="game-heading">Опыт и деньги</h2>
      <label>Опыт<NumericField aria-label="Опыт" inputMode="numeric" readOnly={connected}
        value={c.xp ?? 0} onChange={e => {
          const xp = Math.min(1_000_000_000, Number(e.target.value.replace(/\D/g, "")) || 0);
          update(c.id, x => { x.xp = xp; });
        }} />{connected && <span className="faint">Начисляет мастер</span>}</label>
      <div className="gear-coins">{COIN.map(coin => <CoinInput key={coin.id} c={c} coin={coin} connected={connected} />)}</div>
      <small>1 пм = 10 зм, 1 зм = 2 эм = 10 см = 100 мм.</small>
    </section>
    {layer === "catalog" && <ItemCatalog c={c} onClose={close} onSaved={id => { lastAdded.current = id; }} />}
    {refill && onAmmoHandled && <AmmunitionPack key={c.id+":"+refill.id} c={c} base={refill} onClose={onAmmoHandled} />}
    {layer === "info" && <ItemInfo c={c} uid={uid} sheet={sheet} onClose={close} />}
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
          detail={elsewhere ?? (mass == null ? "Не учтён" : itemWeight(mass, i.qty))} />;
      })}
    </MechanicCard>}
    {layer === "start" && <MechanicCard kind="item" mode="choose" open title="Стартовое снаряжение" onClose={close}
      footer={<ApplyButton disabled={!ready} onClick={() => { take.current?.(); close(); }}>Взять</ApplyButton>}>
      <GearStep c={c} sheet={sheet} upd={fn => update(c.id, fn)} initialGold={c.money.gp} takeRef={take} onReady={setReady} packed />
    </MechanicCard>}
    {layer === "arrows" && <MechanicCard kind="action" mode="apply" price={{kind:"time",text:"1 мин"}} open title="Поиск стрел" onClose={close} art="item:arrow"
      footer={<ConfirmButtons onCancel={close} onConfirm={() => {
          update(c.id, x => { recoverArrows(x); }, "Поиск стрел");
          setArrowResult(`Возвращено стрел · ${Math.floor(arrows / 2)}`);
          close();
        }}>Минута прошла</ConfirmButtons>}>
      После боя потратьте минуту на поиски. Из {arrows} потраченных обычных стрел можно вернуть {Math.floor(arrows / 2)}.
    </MechanicCard>}
  </div>;
}
