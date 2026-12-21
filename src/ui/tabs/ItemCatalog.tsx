import { SystemSymbol } from "../library/SystemSymbol";
import { SystemMessage } from "../library/Notice";
import { Counter, NumericField, SearchField, SelectField, TextAreaField, TextField } from "../library/Fields";
import { Button, Segmented } from "../library/Button";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { inventoryName, itemBase } from "../../rules/derive";
import { magicBase, magicOptions, searchRank } from "../../rules/itemCatalog";
import { gearItem, packageSize, unitWeight } from "../../rules/itemGear";
import { ITEM_BASE_WEAPON } from "../../rules/itemEffects";
import type { Equipment, MagicItem } from "../../rules/types";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { itemArt } from "../Art";
import { ApplyButton, ConfirmButtons, MechanicCard, MechanicPrice, MechanicRow } from "../library/Mechanics";
import { ItemEditor } from "./ItemEditor";
import { baseCost, itemView, itemWeight } from "./ItemVisual";

const rarityOrder = ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact", "Varies"];
const rarityRU: Record<string, string> = { Common: "Обычные", Uncommon: "Необычные", Rare: "Редкие", "Very Rare": "Очень редкие", Legendary: "Легендарные", Artifact: "Артефакты", Varies: "Разные" };
const categories = ["all", "weapon", "armor", "adventuring-gear", "tools", "mounts-and-vehicles"];

function PlainItem({ c, onClose }: { c: Character; onClose: () => void }) {
  const [custom, setCustom] = useState({ name: "", desc: "", weight: "" });
  const [error, setError] = useState("");
  const update = useStore(s => s.update);
  return <form className="item-editor" onSubmit={e => {
    e.preventDefault();
    const { name, desc } = custom;
    const value = custom.weight.trim().replace(",", ".") || "0";
    const weight = Number(value);
    if (!name.trim()) return setError("Введите название предмета.");
    if (!/^\d+(?:\.\d+)?$/.test(value) || weight > 1_000_000) return setError("Проверьте вес. Допустимо от 0 до 1 000 000 фнт.");
    const item = gearItem(null);
    item.custom = { name: name.trim(), desc, weight };
    update(c.id, x => x.inventory.push(item));
    onClose();
  }}>
    <label>Название<TextField value={custom.name} maxLength={128} onChange={e => setCustom({ ...custom, name: e.target.value })} placeholder="Медальон бабушки" /></label>
    <label>Описание<TextAreaField value={custom.desc} maxLength={2048} onChange={e => setCustom({ ...custom, desc: e.target.value })} /></label>
    <label>Вес, фнт<NumericField inputMode="decimal" value={custom.weight} onChange={e => setCustom({ ...custom, weight: e.target.value })} /></label>
    <div className="faint">За столом можно добавить простую вещь. Личные характеристики доступны после отключения.</div>
    {error && <SystemMessage as="p" role="alert">{error}</SystemMessage>}
    <ApplyButton type="submit">Добавить</ApplyButton>
  </form>;
}

/** A direct link from an empty weapon stack. Both views use the same catalogue
 * entry, package size and weight. Recording ammunition is not a purchase. */
export function AmmunitionPack({c,base,onClose}:{c:Character;base:Equipment;onClose:()=>void}) {
  const update=useStore(s=>s.update);
  const pack=packageSize(base.id);
  const [entry]=useState(()=>gearItem(base.id,null,pack));
  const [qty,setQty]=useState(pack);
  const cost=baseCost(base);
  const weight=unitWeight(entry,catalogFor(c));
  function add(){
    update(c.id,x=>{
      if(!x.inventory.some(i=>i.uid===entry.uid))x.inventory.push({...entry,qty});
    },base.name+" ×"+qty);
    onClose();
  }
  return <MechanicCard kind="item" mode="apply" title={base.name} art={itemArt(entry)}
    open onClose={onClose} subtitle="Пополнить боеприпасы"
    detail={weight!=null&&itemWeight(weight,qty)}
    footer={<ConfirmButtons onCancel={onClose} onConfirm={add}>Добавить ×{qty}</ConfirmButtons>}>
    <div className="gear-quantity"><span>Количество</span>
      <Counter label="Количество боеприпасов" value={qty} min={1} onChange={setQty} />
    </div>
    {cost&&<p className="faint">Цена за {pack} шт. · <MechanicPrice value={cost}/>. Монеты не списываются.</p>}
  </MechanicCard>;
}

export function ItemCatalog({ c, onClose, onSaved }: { c: Character; onClose: () => void; onSaved: (uid: string) => void }) {
  const cat = catalogFor(c);
  const connected = !!useTable()?.project;
  const update = useStore(s => s.update);
  const [tab, setTab] = useState<"gear" | "magic" | "custom">("gear");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [rarity, setRarity] = useState("fit");
  const [pick, setPick] = useState<MagicItem>();
  const [preset, setPreset] = useState<InvItem>();
  const [added, setAdded] = useState<{ name: string; count: number }>();
  const level = c.classes.reduce((sum, k) => sum + k.level, 0);
  const rank = (r: Equipment | MagicItem) => searchRank(r, query);
  const byName = (a: Equipment | MagicItem, b: Equipment | MagicItem) => a.name.localeCompare(b.name, "ru");
  const gear = tab === "gear" ? cat.equipmentList.filter(e => (category === "all" || e.cat === category) && Number.isFinite(rank(e)))
    .sort((a, b) => rank(a) - rank(b) || byName(a, b)) : [];
  const magic = tab === "magic" ? cat.magicItemList.filter(m => !m.variants.length && Number.isFinite(rank(m)) &&
    (rarity === "fit" ? !!query.trim() || (m.minLevel <= level && m.rarity !== "Artifact") : rarity === "all" || m.rarity === rarity))
    .sort((a, b) => rank(a) - rank(b) || rarityOrder.indexOf(a.rarity) - rarityOrder.indexOf(b.rarity) || byName(a, b)) : [];

  function row(eq?: Equipment, m?: MagicItem) {
    const baseId = eq?.id ?? (m && !ITEM_BASE_WEAPON[m.id] ? magicBase(m) : null);
    const qty = eq && !m ? packageSize(eq.id) : 1;
    const id = m?.id ?? null;
    const sample: InvItem = { baseId, magicId: id, uid: "", custom: null, qty, equipped: false, attuned: false };
    const base = itemBase(sample, cat);
    const options = m && !eq && magicOptions(cat, m);
    const title = (eq ?? m)!.name;
    const edit = !!base?.weapon && !connected;
    const mass = unitWeight(sample, cat);
    const fresh = () => gearItem(baseId, id, qty);
    const add = () => {
      if (m && options) return setPick(m);
      const next = fresh();
      update(c.id, x => { x.inventory.push(next); });
      onSaved(next.uid);
      setPick(undefined);
      const name = inventoryName(next, cat);
      setAdded(a => ({ name, count: a?.name === name ? a.count + 1 : 1 }));
    };
    const configure = () => edit ? setPreset(fresh()) : add();
    const view = itemView(c, sample, base);
    const cost = eq && !m && baseCost(eq);
    return <MechanicRow kind={base?.weapon ? "weapon" : "item"} key={(eq ?? m)!.id} className={`catalog-item li tap${edit ? " preset-name" : ""}`}
      art={itemArt(sample)} title={qty > 1 ? `${title} ×${qty}` : title} onTap={configure}
      label={edit ? `Изменить «${title}»` : options ? `Выбрать основу «${title}»` : `Добавить «${title}»`}
      {...view}
      detail={[...(view.detail ?? []),
        cost && { kind: "price", price: cost },
        cost && mass != null && itemWeight(mass, qty),
        m && !eq && { kind: "rarity", rarity: m.rarity, text: m.rarityName },
        m && !eq && m.attune && "настройка",
        m && !eq && m.minLevel > level && `обычно с ${m.minLevel} ур.`,
      ]}
      meta={edit ? "Изменить" : options ? "Выбрать основу" : undefined}
      control={<ApplyButton intent="secondary" type="button" className="preset-add" onClick={add}
        aria-label={options ? `Основа для «${title}»` : `Сразу добавить «${title}»`}><SystemSymbol id={options ? "system:more" : "system:increase"}/></ApplyButton>} />;
  }

  return <MechanicCard kind="item" mode={tab === "custom" ? "edit" : "choose"} open onClose={onClose} className="item-catalog" title="Добавить вещь">
    <div className="item-catalog-filters">
      <Segmented label="Каталог предметов" value={tab} onChange={key => { setTab(key); setAdded(undefined); }}
        options={[{value:"gear", label:"Снаряжение"}, {value:"magic", label:"Магические"}, {value:"custom", label:"Своё"}]}/>
      {tab !== "custom" && <SearchField placeholder="Поиск" aria-label="Поиск в каталоге" value={query}
        onChange={e => { setQuery(e.target.value); setAdded(undefined); }} />}
      {tab === "gear" && <SelectField aria-label="Категория" value={category} onValueChange={setCategory}>
        {categories.map(k => <option value={k} key={k}>{k === "all" ? "Все категории" : cat.ref.categories[k] ?? k}</option>)}
      </SelectField>}
      {tab === "magic" && <SelectField aria-label="Редкость" value={rarity} onValueChange={setRarity}>
        <option value="fit">Для {level} уровня</option>
        <option value="all">Все редкости</option>
        {rarityOrder.map(r => <option key={r} value={r}>{rarityRU[r]}</option>)}
      </SelectField>}
      {added && <SystemMessage className="gear-positive" role="status">Добавлено · {added.name}{added.count > 1 && ` ×${added.count}`}</SystemMessage>}
    </div>
    {tab === "custom" ? connected ? <PlainItem c={c} onClose={onClose} /> :
      <ItemEditor c={c} onClose={onClose} onSaved={onSaved} /> :
      <div className="catalog-results">
        {!gear.length && !magic.length && <p>Ничего не найдено. <Button onClick={() => {
          setCategory("all"); setRarity("all"); setQuery("");
        }}>Сбросить</Button></p>}
        {gear.map(e => row(e))}{magic.map(m => row(undefined, m))}
      </div>}
    {pick && <MechanicCard kind="item" mode="choose" open title={`${pick.name} · основа`} art={`item:${pick.id}`} className="item-catalog"
      onClose={() => setPick(undefined)}>
      <div className="catalog-results">{magicOptions(cat, pick)?.map(e => row(e, pick))}</div>
    </MechanicCard>}
    {preset && !connected && <MechanicCard kind="weapon" mode="edit" open title="Параметры оружия" onClose={() => setPreset(undefined)}>
      <ItemEditor c={c} preset={preset} onClose={onClose} onSaved={onSaved} onCancel={() => setPreset(undefined)} />
    </MechanicCard>}
  </MechanicCard>;
}
