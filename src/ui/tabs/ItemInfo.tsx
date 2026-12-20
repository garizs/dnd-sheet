import { useRef, useState } from "react";
import { IconArrowUpRight, IconHandStop, IconShieldCheck, IconSword, IconWeight } from "@tabler/icons-react";
import { catalogFor } from "../../data/personal";
import type { AttuneChoice } from "../../rules/attune";
import type { Character, InvItem } from "../../rules/character";
import { derive, inventoryName, itemBase, type AttackInfo, type Sheet } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import { ITEM_EFFECTS } from "../../rules/itemEffects";
import { ammoFor, canUseBoth, formatWeight, offHandReason, packageSize, removeGear, replacing,
  selectAmmo, setGrip, setOffHand, unitWeight, unpackOne, wandId } from "../../rules/itemGear";
import type { Equipment } from "../../rules/types";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { Art, itemArt } from "../Art";
import { AttuneDialog } from "../Attune";
import { gearProfiles } from "../gearProfiles";
import { holder, linked } from "../../rules/profiles/artificer";
import { Breakdown, Counter, RulesText, Sheet as Modal, srcLabel, UntranslatedBadge } from "../common";
import { RestDialog } from "../Rest";
import { ItemEditor } from "./ItemEditor";
import { ItemUse } from "./ItemUse";
import { armorText, Cost, DamagePreview, equipGear, equippable, weaponBonus, previewGear } from "./ItemVisual";

type Hero = { c: Character; sheet: Sheet };
type ItemProps = Hero & { item: InvItem };
type WeaponProps = ItemProps & { base: Equipment; attack: AttackInfo; battle?: boolean };

function WeaponInfo({ c, item, base, attack, battle }: WeaponProps) {
  const cat = catalogFor(c);
  const table = useTable();
  const update = useStore(s => s.update);
  const [prop, setProp] = useState<string>();
  const weapon = base.weapon!;
  const info = prop && cat.ref.weaponProps[prop];
  const twoHandIssue = canUseBoth(c, item.uid);
  const offHandIssue = offHandReason(c, item.uid);
  const ammo = ammoFor(c, item.uid);
  const bonus = weaponBonus(item);
  const hit = item.stats?.attackBonus ?? bonus;
  const damage = item.stats?.damageBonus ?? bonus;
  const properties = weapon.props.filter(p => !["thrown", "ammunition", "monk"].includes(p));
  return <>
    <div className="gear-status">
      <span className={attack.proficient ? "gear-positive" : undefined}><IconShieldCheck size={17} />
        {attack.proficient ? "Есть владение" : "Нет владения"}</span>
      <span><IconHandStop size={17} />{!item.equipped ? "В рюкзаке" : item.twoHanded ? "В двух руках" : item.offHand ? "Во второй руке" : "В руке"}</span>
    </div>
    {!attack.proficient && <p className="faint">Бонус мастерства к атаке не добавляется.</p>}
    {weapon.dice ? <DamagePreview attack={attack} name={c.name} /> :
      <p>При попадании сеть опутывает существо Большого размера или меньше. Прямого урона нет.</p>}
    <div className="gear-reach">
      {!!attack.reach && <div><IconSword size={17} /> Ближний бой <b>{attack.reach} фт</b></div>}
      {attack.ranged && <div><IconArrowUpRight size={18} />{attack.melee ? "Метание" : "Стрельба"}
        <b>{[attack.ranged.normal, attack.ranged.long].filter(Boolean).join(" / ")} фт</b>
      </div>}
    </div>
    {properties.length > 0 && <div className="gear-traits">
      {properties.map(p => <button key={p} className="ghost" onClick={() => setProp(p)}>{cat.ref.weaponProps[p]?.name ?? p}</button>)}
    </div>}
    {weapon.twoHanded && <>
      <label className="gear-check"><input type="checkbox" disabled={table?.fighting || !!twoHandIssue}
        checked={!!item.twoHanded && !twoHandIssue} onChange={e => {
          const v = e.target.checked;
          update(c.id, x => { setGrip(x, item.uid, v); });
        }} />Держать двумя руками · {weapon.twoHanded.replaceAll("d", "к")}</label>
      {twoHandIssue && <p className="faint">{twoHandIssue}</p>}
    </>}
    {weapon.range === "melee" && weapon.props.includes("light") && (!battle || item.offHand || !offHandIssue) && <>
      <label className="gear-check"><input type="checkbox" disabled={table?.fighting || (!!offHandIssue && !item.offHand)}
        checked={!!item.offHand} onChange={e => {
          const v = e.target.checked;
          update(c.id, x => { setOffHand(x, item.uid, v); });
        }} />Во второй руке</label>
      <p className="faint">{offHandIssue ?? "После атаки первым оружием можно за ▲ атаковать вторым."}</p>
    </>}
    {ammo && <div className="gear-ammo">
      <Art art={ammo.selected ? itemArt(ammo.selected) : `item:${ammo.id}`} size={32} />
      {ammo.options.length > 1 ? <label>Боеприпас<select disabled={table?.fighting} value={ammo.selected?.uid} onChange={e => {
        const id = e.target.value;
        update(c.id, x => selectAmmo(x, item.uid, id));
      }}>{ammo.options.map(i => <option value={i.uid} key={i.uid}>{inventoryName(i, cat)} ×{i.qty}</option>)}</select></label>
      : <span>{ammo.name} ×{ammo.qty}{!ammo.qty && " · пополните запас для выстрела"}</span>}
    </div>}
    {(hit !== 0 || damage !== 0 || bonus !== 0) && <div className="gear-bonus-detail">
      Чары оружия · атака {formatMod(hit)}, урон {formatMod(damage)}
    </div>}
    {info && <Modal open title={info.name} onClose={() => setProp(undefined)}>
      <RulesText paras={info.desc} />
    </Modal>}
  </>;
}

function ArmorInfo({ c, sheet, item, base }: ItemProps & { base: Equipment }) {
  const armor = base.armor!;
  const preview = previewGear(c, item, !item.equipped);
  const trained = item.magicId === "elven-chain" || (armor.cat === "shield" ? sheet.profs.has("shields") :
    sheet.profs.has(`${armor.cat}-armor`) || sheet.profs.has("all-armor"));
  const mithral = item.magicId === "mithral-armor";
  const types = { light: "Лёгкий", medium: "Средний", heavy: "Тяжёлый", shield: "Щит" };
  return <div className="gear-armor">
    <div className="gear-status"><strong>{types[armor.cat]}</strong> · {trained ? "Есть владение" : "Нет владения"}</div>
    <p>{armorText(armor)}</p>
    <strong>КД сейчас {sheet.ac.value} → {preview.ac.value} {item.equipped ? "после снятия" : "после надевания"}</strong>
    <details><summary>Расчёт КД</summary><Breakdown calc={preview.ac} /></details>
    {!mithral && !!armor.str && <p>Требуется СИЛ {armor.str}.</p>}
    {!mithral && armor.stealth && <p>Помеха на Скрытность.</p>}
  </div>;
}

export function ItemBond({ c, sheet, item, onClose }: Hero & { item?: InvItem; onClose: () => void }) {
  const [other, setOther] = useState<string>();
  const [rest, setRest] = useState<AttuneChoice>();
  if (rest) return <RestDialog c={c} sheet={sheet} kind="short" attune={rest} onClose={onClose} />;
  return <>
    <AttuneDialog c={c} item={item} onItem={setOther} onRest={setRest} onClose={onClose} />
    {other && <ItemInfo c={c} sheet={sheet} uid={other} onClose={() => setOther(undefined)} />}
  </>;
}

export function SwapGear({ c, item, onClose, onApply }: {
  c: Character; item: InvItem; onClose: () => void; onApply: () => void;
}) {
  const cat = catalogFor(c);
  const old = replacing(c, item);
  return <Modal open title="Заменить экипировку?" art={itemArt(item)} onClose={onClose}
    footer={<><button className="secondary" onClick={onClose}>Отмена</button>
      <button className="primary" onClick={onApply}>Заменить</button></>}>
    {old && <p>Снимется «{inventoryName(old, cat)}».</p>}
    <p>Будет надето «{inventoryName(item, cat)}».</p>
  </Modal>;
}

type InfoProps = { c: Character; uid: string; onClose: () => void; battle?: boolean; sheet?: Sheet; returnLabel?: string; reason?: string };

export function ItemInfo({ c, uid, onClose, battle, sheet: supplied, returnLabel, reason }: InfoProps) {
  const cat = catalogFor(c);
  const table = useTable();
  const update = useStore(s => s.update);
  const writeNotes = useStore(s => s.writeNotes);
  const notes = useStore(s => s.chars[c.id]?.inventory.find(i => i.uid === uid)?.notes);
  const [layer, setLayer] = useState<"edit" | "delete" | "attune" | "replace" | "inspect">();
  const live = c.inventory.find(i => i.uid === uid);
  const snapshot = useRef(live);
  if (live) snapshot.current = live;
  const item = live ?? (layer === "edit" ? snapshot.current : undefined);
  if (!item) return null;
  const sheet = supplied ?? derive(c);
  const base = itemBase(item, cat);
  const magic = item.magicId ? cat.magicItems[item.magicId] : null;
  const name = inventoryName(item, cat);
  const stats = item.stats;
  const mass = unitWeight(item, cat);
  const effect = ITEM_EFFECTS[item.magicId ?? ""];
  const active = item.equipped && (!magic?.attune || item.attuned);
  const isHold = !!base?.weapon || magic?.cat === "wand" || magic?.cat === "staff";
  const wearer=holder(c,uid);
  const ground=c.profiles?.divine?.ground?.includes(uid);
  const canEquip = !wearer&&(equippable(item, base, magic)||linked(c,uid).length>0);
  const weapon = base?.weapon;
  const personal = !table?.project;
  const locked = !!table?.fighting;
  const attack = weapon && (sheet.attacks.find(a => a.uid === uid) ?? previewGear(c, item, true).attacks.find(a => a.uid === uid));
  const armor = base?.armor;
  const showBond = magic?.attune;
  const returnTo = returnLabel ?? (battle ? "Вернуться в бой" : "");
  const use = () => {
    update(c.id, x => equipGear(x, uid, !item.equipped));
    setLayer(undefined);
  };
  const wear = !canEquip || battle ? null :
    <button className="primary" disabled={locked} onClick={() => {
      if (!item.equipped && replacing(c, item)) setLayer("replace");
      else use();
    }}>{ground?isHold?"Подобрать и взять в руку":"Подобрать и надеть":isHold ? item.equipped ? "Убрать" : "Взять в руку" : item.equipped ? "Снять" : "Надеть"}</button>;
  const subtitle = weapon ? (stats?.magical ?? !!magic) ? "Магическое оружие" : "Оружие" :
    armor ? armor.cat === "shield" ? "Щит" : "Доспех" : magic ? "Магический предмет" : item.custom ? "Своя вещь" : "Снаряжение";
  const setItem = (mut: (it: InvItem) => void) => update(c.id, x => {
    const found = x.inventory.find(i => i.uid === uid);
    if (found) mut(found);
  });
  const closeLayer = () => setLayer(undefined);
  return <Modal open className="item-card" art={itemArt(item)} title={name}
    subtitle={<>{subtitle}{magic && <span className="item-rarity" data-rarity={magic.rarity}> · {magic.rarityName}</span>}</>}
    onClose={onClose} footer={wear || returnTo ? <>
      {returnTo && <button className="secondary" onClick={onClose}>{returnTo}</button>}{wear}
    </> : undefined}>
    {reason && <p className="warn-box">{reason}</p>}
    {attack && base && <WeaponInfo c={c} item={item} sheet={sheet} attack={attack} base={base} battle={battle} />}
    {armor && !wearer && <ArmorInfo c={c} sheet={sheet} item={item} base={base} />}
    {c.profiles?.divine?.forge===uid&&<div className="gear-effect">
      <strong>Благословение кузницы · {weapon?"+1 к атаке и урону":"+1 к КД"}</strong>
    </div>}
    {showBond && <div className="gear-bond">
      {magic.id === "hammer-of-thunderbolts" && <p>Бонус +1 к атаке и урону действует отдельно. Настройка для особых свойств.</p>}
      {!active && <p>{!item.equipped && !item.attuned ? "Нужно надеть и настроить." : !item.equipped ? "Нужно надеть." : "Нужна настройка."}</p>}
      <button className="secondary" disabled={locked} onClick={() => setLayer("attune")}>{item.attuned ? "Настроен · прекратить связь" : "Настроить"}</button>
    </div>}
    {effect && <div className="gear-effect">
      <strong>{active ? "Учтено в расчёте" : "Свойство предмета"}</strong>
      <p>{stats?.attackBonus != null || stats?.damageBonus != null ? "Бонусы оружия изменены в редакторе." : effect.ruleText}</p>
      {active && effect.mods.some(m => ["ac", "save", "armor"].includes(m.k)) && <button onClick={() => setLayer("inspect")}>Показать расчёт</button>}
    </div>}
    {ground?<p>Предмет остался на земле. Вес не учитывается.</p>:<ItemUse c={c} item={item} />}
    {gearProfiles(c).map(({ classId, Item }) => Item && <Item key={classId} c={c} sheet={sheet} item={item} />)}
    {stats?.acBonus != null && <div>Бонус к КД {formatMod(stats.acBonus)}</div>}
    {cat.ref.abilities.map(a => stats?.abilityBonuses?.[a.id] ? <div key={a.id}>{a.name} +{stats.abilityBonuses[a.id]}</div> : null)}
    <div className="gear-basis">
      {base && <span>{weapon && <IconSword size={16} />}{base.name}</span>}
      <span><IconWeight size={16} />{mass != null ? `${formatWeight(mass)} фнт` : "Вес не учтён"}</span>
    </div>
    {base?.cat === "tools" && <p>{sheet.profs.has(base.id) ? "Есть владение инструментом" : "Нет владения инструментом"}</p>}
    {base?.cost && !battle && <div className="faint">Цена основы · <Cost base={base} />{packageSize(base.id) > 1 && ` за ${packageSize(base.id)} шт.`}</div>}
    {!battle && <>
      <div className="gear-quantity"><span>Количество</span>
        <Counter value={item.qty} min={1} onChange={n => setItem(i => { i.qty = n; })} />
      </div>
      {base?.contents && <>
        <h3>Содержимое набора</h3>
        {base.contents.map(p => <div className="gear-component" key={p.id}><Art art={`item:${p.id}`} size={30} />{cat.equipment[p.id]?.name ?? p.id} ×{p.qty}</div>)}
        <button className="secondary" disabled={locked} onClick={() => {
          update(c.id, x => unpackOne(x, uid));
          onClose();
        }}>Распаковать один</button>
      </>}
    </>}
    {magic && <details open={!effect && !weapon && !armor && magic.id !== wandId && !magic.id.startsWith("potion-of-healing")}>
      <summary>{effect || magic.id === wandId || magic.id.startsWith("potion-of-healing") ? "Полное правило" : "Вручную · правило предмета"}</summary>
      <UntranslatedBadge tr={magic.tr} /><RulesText paras={magic.desc} />
      <div className="faint">{srcLabel(magic.src)}</div>
    </details>}
    {base?.id.startsWith("barding-") && <p>Для животного. КД владельца остаётся прежним.</p>}
    {base?.desc && !battle && <><UntranslatedBadge tr={base.tr} /><RulesText paras={base.desc} /></>}
    {!battle && <>
      {item.custom && <label>Описание
        {personal ? <textarea value={item.custom.desc ?? ""} maxLength={2048} onChange={e => {
          const desc = e.target.value; setItem(i => { i.custom!.desc = desc; });
        }} /> : <textarea key={item.custom.desc} defaultValue={item.custom.desc ?? ""} maxLength={2048}
          onBlur={e => { const desc = e.target.value; setItem(i => { i.custom!.desc = desc; }); }} />}
      </label>}
      <label>Личная заметка<textarea value={notes ?? ""} placeholder="Где нашли, кому обещали отдать…"
        onChange={e => writeNotes(c.id, e.target.value, uid)} /></label>
      {!personal && <p className="faint">Заметку видите только вы. Редактор характеристик будет доступен после отключения.</p>}
      <div className="gear-buttons">
        {personal && <button className="secondary" onClick={() => setLayer("edit")}>Изменить предмет</button>}
        <button className="danger" disabled={locked && (item.equipped || item.attuned)} onClick={() => setLayer("delete")}>Удалить</button>
      </div>
    </>}
    {layer === "edit" && personal && <Modal open title="Изменить предмет" onClose={closeLayer}>
      <ItemEditor c={c} item={item} onClose={closeLayer} />
    </Modal>}
    {layer === "delete" && <Modal open title={`Удалить «${name}»?`} onClose={closeLayer}
      footer={<><button className="secondary" onClick={closeLayer}>Отмена</button>
        <button className="danger" disabled={locked && (item.equipped || item.attuned)} onClick={() => {
          update(c.id, x => removeGear(x, uid)); onClose();
        }}>Удалить</button></>}>
      Количество · {item.qty}. {notes && "Личная заметка будет удалена вместе с предметом."}
      {linked(c,uid).length>0&&<p>Инфузия на этой вещи прекратится.</p>}
      {c.profiles?.artificer?.stored?.uid===uid&&<p>Запись заклинания исчезнет.</p>}
    </Modal>}
    {layer === "attune" && <ItemBond c={c} sheet={sheet} item={item} onClose={closeLayer} />}
    {layer === "replace" && <SwapGear c={c} item={item} onClose={closeLayer} onApply={use} />}
    {layer === "inspect" && <Modal open title={name} onClose={closeLayer}>
      <h3>Класс Доспеха</h3><Breakdown calc={sheet.ac} />
      {effect?.mods.some(m => m.k === "save") && <><h3>Спасбросок Ловкости</h3><Breakdown calc={sheet.saves.dex.calc} signed /></>}
    </Modal>}
  </Modal>;
}
