import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { Counter, TextAreaField } from "../library/Fields";
import { Button } from "../library/Button";
import { useRef, useState } from "react";
import { ApplyButton, ConfirmButtons, Facts, MechanicCard, MechanicPrice, MechanicRow, MechanicSummary } from "../library/Mechanics";
import { aimed, offHandAttack } from "../../rules/attempt";
import { profileWeapon } from "../attackProfiles";
import { gearLabels } from "../../data/gear-labels";
import { catalogFor } from "../../data/personal";
import type { AttuneChoice } from "../../rules/attune";
import type { Character, InvItem } from "../../rules/character";
import { derive, inventoryName, itemBase, type AttackInfo, type Sheet } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import { ITEM_EFFECTS } from "../../rules/itemEffects";
import { itemEquipment } from "../../rules/itemEquipment";
import { ammoFor, canUseBoth, offHandReason, packageSize, removeGear, replacing,
  selectAmmo, setGrip, setOffHand, unitWeight, unpackOne, wandId } from "../../rules/itemGear";
import type { Equipment } from "../../rules/types";
import { useStore } from "../../state/store";
import { useTable } from "../../table/bridge";
import { itemArt } from "../Art";
import { AttuneDialog } from "../Attune";
import { gearProfiles } from "../gearProfiles";
import { holder, linked } from "../../rules/profiles/artificer";
import { Breakdown, RulesText, srcLabel, UntranslatedBadge } from "../common";
import { RestDialog } from "../Rest";
import { ItemEditor } from "./ItemEditor";
import { AmmunitionChoice, EquipmentButton, EquipmentCondition, SecondHandChoice, TwoHandChoice, WeaponGrip } from "../library/ItemControls";
import { DamagePreview } from "../library/DamagePreview";
import { ItemUse } from "./ItemUse";
import { armorText, baseCost, equipGear, itemWeight, weaponBonus, previewGear, variantView } from "./ItemVisual";

type Hero = { c: Character; sheet: Sheet };
type ItemProps = Hero & { item: InvItem };
type WeaponProps = ItemProps & { base: Equipment; attack: AttackInfo; battle?: boolean; offhand?: boolean };

function WeaponInfo({ c, item, base, attack, battle, offhand }: WeaponProps) {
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
    <WeaponGrip item={item} secondAttack={offhand} proficient={attack.proficient}/>
    {!attack.proficient && <p className="faint">Бонус мастерства к атаке не добавляется.</p>}
    {weapon.dice ? <DamagePreview attack={attack} name={c.name} /> :
      <p>При попадании сеть опутывает существо Большого размера или меньше. Прямого урона нет.</p>}
    <Facts items={[
      !!attack.reach && {kind:"range", text: `Ближний бой · ${attack.reach} фт`},
      attack.ranged && {kind:"range", text: `${weapon.range === "melee" ? "Метание" : "Стрельба"} · ${[attack.ranged.normal, attack.ranged.long].filter(Boolean).join(" / ")} фт`},
    ]} />
    {properties.length > 0 && <div className="gear-traits">
      {properties.map(p => <Button key={p} variant="ghost" onClick={() => setProp(p)}>{cat.ref.weaponProps[p]?.name ?? p}</Button>)}
    </div>}
    {weapon.twoHanded && <TwoHandChoice selected={!!item.twoHanded} disabled={table?.fighting}
      dice={weapon.twoHanded} type={attack.damageType} reason={twoHandIssue}
      onSelect={v=>update(c.id, x=>{setGrip(x,item.uid,v);})}/>}
    {weapon.range === "melee" && weapon.props.includes("light") && (!battle || item.offHand || !offHandIssue) &&
      <SecondHandChoice selected={!!item.offHand} disabled={table?.fighting} reason={offHandIssue}
        onSelect={v=>update(c.id, x=>{setOffHand(x,item.uid,v);})}/>}
    {ammo && <AmmunitionChoice ammo={ammo} disabled={table?.fighting} nameOf={i=>inventoryName(i,cat)}
      onSelect={id=>update(c.id, x=>selectAmmo(x,item.uid,id))}/>}
    {(hit !== 0 || damage !== 0 || bonus !== 0) && <div className="gear-bonus-detail">
      Чары оружия · атака {formatMod(hit)}, урон {formatMod(damage)}
    </div>}
    {info && <MechanicCard kind="feature" mode="read" open title={info.name} onClose={() => setProp(undefined)}>
      <RulesText paras={info.desc} />
    </MechanicCard>}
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
    <Facts items={[types[armor.cat], {kind:"proficiency",text:trained ? "Есть владение" : "Нет владения"},
      {kind:"armor", text:armorText(armor)},
      {kind:"armor", text:`КД сейчас ${sheet.ac.value} → ${preview.ac.value} ${item.equipped ? "после снятия" : "после надевания"}`},
    ]} />
    <Disclosure><DisclosureSummary>Расчёт КД</DisclosureSummary><Breakdown calc={preview.ac} /></Disclosure>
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
  return <MechanicCard kind="item" mode="choose" open title="Заменить экипировку?" art={itemArt(item)} onClose={onClose}
    footer={<ConfirmButtons onCancel={onClose} onConfirm={onApply}>Заменить</ConfirmButtons>}>
    {old && <p>Снимется «{inventoryName(old, cat)}».</p>}
    <p>Будет надето «{inventoryName(item, cat)}».</p>
  </MechanicCard>;
}

type InfoProps = {
  c: Character; uid: string; onClose: () => void; battle?: boolean; sheet?: Sheet; returnLabel?: string;
  thrown?: boolean; offhand?: boolean; reason?: string;
  onRefill?: (ammoId: string, weaponUid: string) => void;
};

export function ItemInfo({ c, uid, onClose, battle, sheet: supplied, returnLabel, thrown = false, offhand = false, reason, onRefill }: InfoProps) {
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
  const wearer=holder(c,uid);
  const ground=c.profiles?.divine?.ground?.includes(uid);
  const action = itemEquipment(item, base, magic, linked(c,uid).length > 0, ground);
  const weapon = base?.weapon;
  const personal = !table?.project;
  const locked = !!table?.fighting;
  const held = weapon && ((offhand ? offHandAttack(c, sheet, uid) : undefined) ?? sheet.attacks.find(a => a.uid === uid));
  const calculated = !held && weapon ? previewGear(c, item, true) : sheet;
  const liveAttack = held || (weapon && calculated.attacks.find(a => a.uid === uid));
  const attack = liveAttack && profileWeapon(c, calculated, aimed(liveAttack, calculated, thrown));
  const armor = base?.armor;
  const showBond = magic?.attune;
  const returnTo = returnLabel ?? (battle ? "Вернуться в бой" : "");
  const ammunition = onRefill && battle ? ammoFor(c, uid) : undefined;
  const use = () => {
    update(c.id, x => {
      if (!action.pickupOnly) return equipGear(x, uid, !item.equipped);
      const druid = x.profiles?.divine;
      if (druid) druid.ground = druid.ground?.filter(id => id !== uid);
    });
    setLayer(undefined);
  };
  const wear = wearer || !action.command || battle ? null :
    <EquipmentButton action={action} disabled={locked} onClick={() => {
      if (!item.equipped && replacing(c, item)) setLayer("replace");
      else use();
    }}/>;
  const subtitle = weapon ? (stats?.magical ?? !!magic) ? "Магическое оружие" : "Оружие" :
    armor ? armor.cat === "shield" ? "Щит" : "Доспех" : magic ? "Магический предмет" : item.custom ? "Своя вещь" : "Снаряжение";
  const setItem = (mut: (it: InvItem) => void) => update(c.id, x => {
    const found = x.inventory.find(i => i.uid === uid);
    if (found) mut(found);
  });
  const closeLayer = () => setLayer(undefined);
  return <MechanicCard kind={weapon ? "weapon" : "item"} mode={reason ? "blocked" : "read"} open reason={reason} className="item-card" art={itemArt(item)} title={name}
    subtitle={<Facts items={[subtitle, magic && {kind:"rarity", rarity:magic.rarity, text:magic.rarityName}]} />}
    onClose={onClose} footer={wear || returnTo ? <>
      {returnTo && <Button variant="secondary" onClick={onClose}>{returnTo}</Button>}{wear}
      {onRefill && ammunition && !ammunition.qty &&
        <Button variant="primary" onClick={()=>onRefill(ammunition.id, uid)}>Пополнить в вещах</Button>}
    </> : undefined}>
    {magic && Object.hasOwn(gearLabels, magic.id) && typeof gearLabels[magic.id] !== "string" &&
      <MechanicSummary {...variantView(gearLabels[magic.id])} />}
    {attack && base && <WeaponInfo c={c} item={item} offhand={offhand} sheet={sheet} attack={attack} base={base} battle={battle} />}
    {armor && !wearer && <ArmorInfo c={c} sheet={sheet} item={item} base={base} />}
    {c.profiles?.divine?.forge===uid&&<div className="gear-effect">
      <strong>Благословение кузницы · {weapon?"+1 к атаке и урону":"+1 к КД"}</strong>
    </div>}
    {showBond && <div className="gear-bond">
      {magic.id === "hammer-of-thunderbolts" && <p>Бонус +1 к атаке и урону действует отдельно. Настройка для особых свойств.</p>}
      <EquipmentCondition action={action} readOnly={!wear}/>
      <ApplyButton intent="secondary" disabled={locked} onClick={() => setLayer("attune")}>{item.attuned ? "Настроен · прекратить связь" : "Настроить"}</ApplyButton>
    </div>}
    {effect && <div className="gear-effect">
      <strong>{active ? "Учтено в расчёте" : "Свойство предмета"}</strong>
      <p>{stats?.attackBonus != null || stats?.damageBonus != null ? "Бонусы оружия изменены в редакторе." : effect.ruleText}</p>
      {active && effect.mods.some(m => ["ac", "save", "armor"].includes(m.k)) && <Button onClick={() => setLayer("inspect")}>Показать расчёт</Button>}
    </div>}
    {ground?<p>Предмет остался на земле. Вес не учитывается.</p>:<ItemUse c={c} item={item} />}
    {gearProfiles(c).map(({ classId, Item }) => Item && <Item key={classId} c={c} sheet={sheet} item={item} />)}
    {stats?.acBonus != null && <div>Бонус к КД {formatMod(stats.acBonus)}</div>}
    {cat.ref.abilities.map(a => stats?.abilityBonuses?.[a.id] ? <div key={a.id}>{a.name} +{stats.abilityBonuses[a.id]}</div> : null)}
    <div className="gear-basis"><Facts items={[
      base && {kind:"source", text:base.name},
      mass != null ? itemWeight(mass) : {kind:"weight", text:"Вес не учтён"},
    ]} /></div>
    {base?.cat === "tools" && <p>{sheet.profs.has(base.id) ? "Есть владение инструментом" : "Нет владения инструментом"}</p>}
    {base?.cost && !battle && <div className="faint">Цена основы · <MechanicPrice value={baseCost(base)!} />{packageSize(base.id) > 1 && ` за ${packageSize(base.id)} шт.`}</div>}
    {!battle && <>
      <div className="gear-quantity"><span>Количество</span>
        <Counter label="Количество предметов" value={item.qty} min={1} onChange={n => setItem(i => { i.qty = n; })} />
      </div>
      {base?.contents && <>
        <h3>Содержимое набора</h3>
        {base.contents.map(p => <MechanicRow kind="item" className="gear-component" key={p.id} size={30}
          art={`item:${p.id}`} title={`${cat.equipment[p.id]?.name ?? p.id} ×${p.qty}`} />)}
        <ApplyButton intent="secondary" disabled={locked} onClick={() => {
          update(c.id, x => unpackOne(x, uid));
          onClose();
        }}>Распаковать один</ApplyButton>
      </>}
    </>}
    {magic && <Disclosure open={!effect && !weapon && !armor && magic.id !== wandId && !magic.id.startsWith("potion-of-healing")}>
      <DisclosureSummary>{effect || magic.id === wandId || magic.id.startsWith("potion-of-healing") ? "Полное правило" : "Вручную · правило предмета"}</DisclosureSummary>
      <UntranslatedBadge tr={magic.tr} /><RulesText paras={magic.desc} />
      <div className="faint">{srcLabel(magic.src)}</div>
    </Disclosure>}
    {base?.id.startsWith("barding-") && <p>Для животного. КД владельца остаётся прежним.</p>}
    {base?.desc && !battle && <><UntranslatedBadge tr={base.tr} /><RulesText paras={base.desc} /></>}
    {!battle && <>
      {item.custom && <label>Описание
        {personal ? <TextAreaField value={item.custom.desc ?? ""} maxLength={2048} onChange={e => {
          const desc = e.target.value; setItem(i => { i.custom!.desc = desc; });
        }} /> : <TextAreaField key={item.custom.desc} defaultValue={item.custom.desc ?? ""} maxLength={2048}
          onBlur={e => { const desc = e.target.value; setItem(i => { i.custom!.desc = desc; }); }} />}
      </label>}
      <label>Личная заметка<TextAreaField value={notes ?? ""} placeholder="Где нашли, кому обещали отдать…"
        onChange={e => writeNotes(c.id, e.target.value, uid)} /></label>
      {!personal && <p className="faint">Заметку видите только вы. Редактор характеристик будет доступен после отключения.</p>}
      <div className="gear-buttons">
        {personal && <Button variant="secondary" onClick={() => setLayer("edit")}>Изменить предмет</Button>}
        <ApplyButton intent="danger" disabled={locked && (item.equipped || item.attuned)} onClick={() => setLayer("delete")}>Удалить</ApplyButton>
      </div>
    </>}
    {layer === "edit" && personal && <MechanicCard kind="item" mode="edit" open title="Изменить предмет" onClose={closeLayer}>
      <ItemEditor c={c} item={item} onClose={closeLayer} />
    </MechanicCard>}
    {layer === "delete" && <MechanicCard kind="item" mode="apply" open title={`Удалить «${name}»?`} onClose={closeLayer}
      footer={<ConfirmButtons onCancel={closeLayer} intent="danger"
        disabled={locked && (item.equipped || item.attuned)} onConfirm={() => {
          update(c.id, x => removeGear(x, uid)); onClose();
        }}>Удалить</ConfirmButtons>}>
      Количество · {item.qty}. {notes && "Личная заметка будет удалена вместе с предметом."}
      {linked(c,uid).length>0&&<p>Инфузия на этой вещи прекратится.</p>}
      {c.profiles?.artificer?.stored?.uid===uid&&<p>Запись заклинания исчезнет.</p>}
    </MechanicCard>}
    {layer === "attune" && <ItemBond c={c} sheet={sheet} item={item} onClose={closeLayer} />}
    {layer === "replace" && <SwapGear c={c} item={item} onClose={closeLayer} onApply={use} />}
    {layer === "inspect" && <MechanicCard kind="stat" mode="read" open title={name} onClose={closeLayer}>
      <h3>Класс Доспеха</h3><Breakdown calc={sheet.ac} />
      {effect?.mods.some(m => m.k === "save") && <><h3>Спасбросок Ловкости</h3><Breakdown calc={sheet.saves.dex.calc} signed /></>}
    </MechanicCard>}
  </MechanicCard>;
}
