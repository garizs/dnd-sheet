import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { newId, type Character, type InvItem } from "../../rules/character";
import { inventoryName, itemBase } from "../../rules/derive";
import { ITEM_EFFECTS } from "../../rules/itemEffects";
import { itemFormula, itemStats, validItemDice } from "../../rules/itemStats";
import { useStore } from "../../state/store";
import "./ItemEditor.css";

type Props = { c: Character; item?: InvItem; onClose: () => void };
const displayDice = (value?: string | null) => value?.replaceAll("d", "к") ?? "";
const numberText = (value: string) => value.trim().replace(",", ".").replace("−", "-");
const optional = (value: number, fallback: number) => value === fallback ? undefined : value;

export function ItemEditor({ c, item, onClose }: Props) {
  const catalog = catalogFor(c);
  const update = useStore(s => s.update);
  const stats = item?.stats;
  const original = item && itemBase(item, catalog, true);
  const magic = item?.magicId ? catalog.magicItems[item.magicId] : undefined;
  const enchantment = magic ? ITEM_EFFECTS[magic.id]?.mods.reduce((sum, m) => sum + (m.k === "weapon" ? m.v : 0), 0) ?? 0 : 0;
  const originalName = item ? inventoryName({ ...item, stats: undefined }, catalog) : "";
  const [name, setName] = useState(item ? inventoryName(item, catalog) : "");
  const [template, setTemplate] = useState(original?.id ?? "");
  const base = template ? catalog.equipment[template] : null;
  const weapon = base?.weapon;
  const armor = base?.armor;
  const type = weapon ? "weapon" : armor ? "armor" : "gear";
  const [weight, setWeight] = useState(String(stats?.weight ?? item?.custom?.weight ?? original?.weight ?? 0));
  const [description, setDescription] = useState(item?.custom?.desc ?? "");
  const [effect, setEffect] = useState(stats?.effect ?? "");
  const [effectDice, setEffectDice] = useState(displayDice(stats?.effectDice));
  const [ac, setAc] = useState(String(stats?.ac ?? armor?.base ?? 0));
  const [acBonus, setAcBonus] = useState(String(stats?.acBonus ?? 0));
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(stats?.abilityBonuses ?? {}).map(([id, n]) => [id, String(n)])));
  const hasScores = Object.values(scores).some(v => Number(v) > 0);
  const [dice, setDice] = useState(displayDice(stats?.dice ?? weapon?.dice ?? "1"));
  const [twoHanded, setTwoHanded] = useState(displayDice(stats?.twoHanded ?? weapon?.twoHanded));
  const initialType = magic?.id === "sun-blade" ? "radiant" : weapon?.type;
  const [damageType, setDamageType] = useState(stats?.damageType ?? initialType ?? "");
  const [ability, setAbility] = useState<string>(stats?.ability ?? "");
  const [hit, setHit] = useState(String(stats?.attackBonus ?? enchantment));
  const [damage, setDamage] = useState(String(stats?.damageBonus ?? enchantment));
  const [magical, setMagical] = useState(stats?.magical ?? !!magic);
  const [equipped, setEquipped] = useState(item?.equipped ?? false);
  const [error, setError] = useState("");

  function choose(id: string) {
    const b = catalog.equipment[id];
    setTemplate(id);
    setWeight(String(b?.weight ?? 0));
    setAc(String(b?.armor?.base ?? 0));
    setDice(displayDice(b?.weapon?.dice ?? "1"));
    setTwoHanded(displayDice(b?.weapon?.twoHanded));
    setDamageType(b?.weapon?.type ?? "");
    setError("");
  }

  function save() {
    const title = name.trim() || originalName || base?.name;
    if (!title) return setError("Введите название предмета.");
    if (!/^\d+(?:\.\d+)?$/.test(numberText(weight)) || Number(numberText(weight)) > 1_000_000)
      return setError("Проверьте вес. Допустимо число от 0 до 1 000 000.");
    const numbers = [acBonus, ...(weapon ? [hit, damage] : []), ...(armor ? [ac] : [])];
    if (numbers.some(n => !/^[+-]?\d+$/.test(numberText(n)) || Math.abs(Number(numberText(n))) > 99) || (armor && Number(numberText(ac)) < 0))
      return setError("Укажите целые бонусы от −99 до 99. КД не может быть отрицательным.");
    if ((weapon && (!validItemDice(dice) || (weapon.twoHanded && !validItemDice(twoHanded)))) ||
      (effectDice.trim() && !validItemDice(effectDice)))
      return setError("Проверьте кубы. Подойдут 1к8, 2d6 + 1к4 + 3 или число. До 20 кубов, от к2 до к100.");
    const own = !!item?.custom || (!item && !base);
    if (Object.values(scores).some(n => n.trim() && (!/^\+?\d+$/.test(n.trim()) || Number(n) > 29)))
      return setError("К характеристике можно добавить от 0 до 29. Итоговое значение ограничено 30.");
    const mass = Number(numberText(weight));
    const values = {
      name: !own && title !== (originalName || base?.name) ? title : undefined,
      weight: own ? undefined : optional(mass, base?.weight ?? 0),
      effect: effect.trim() || undefined,
      effectDice: effectDice.trim() || undefined,
      acBonus: Number(numberText(acBonus)) || undefined,
      abilityBonuses: hasScores ? Object.fromEntries(Object.entries(scores)
        .filter(([, n]) => Number(n) > 0).map(([id, n]) => [id, Number(n)])) : undefined,
      ac: armor ? optional(Number(numberText(ac)), armor.base) : undefined,
      ...(weapon && {
        dice: itemFormula(dice) !== (weapon.dice ?? "1") ? dice : undefined,
        twoHanded: weapon.twoHanded && itemFormula(twoHanded) !== weapon.twoHanded ? twoHanded : undefined,
        damageType: damageType && damageType !== initialType ? damageType : undefined,
        ability: ability || undefined,
        attackBonus: optional(Number(numberText(hit)), enchantment),
        damageBonus: optional(Number(numberText(damage)), enchantment),
        magical: magical !== !!magic ? magical : undefined,
      }),
    };
    const result = itemStats.safeParse(Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)));
    if (!result.success) return setError("Проверьте название и свойства предмета.");
    const next: InvItem = item ? { ...item } : {
      uid: newId(), baseId: base?.id ?? null, magicId: null, custom: null, qty: 1, equipped: false, attuned: false,
    };
    if (own) next.custom = { name: title, weight: mass, desc: description };
    if (Object.keys(result.data).length) next.stats = result.data;
    else delete next.stats;
    next.equipped = canEquip && equipped;
    update(c.id, hero => {
      if (!item) hero.inventory.push(next);
      else {
        const index = hero.inventory.findIndex(i => i.uid === item.uid);
        if (index >= 0) hero.inventory[index] = next;
      }
    });
    onClose();
  }

  const canEquip = !!(weapon || armor || magic || hasScores || Number(numberText(acBonus)) || effect.trim() || effectDice.trim());
  const options = catalog.equipmentList.filter(e => type === "weapon" ? e.weapon : e.armor)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  return <form className="item-editor" onSubmit={e => { e.preventDefault(); save(); }}>
    {!item && <>
      <div className="seg" role="group" aria-label="Вид предмета">
        {([["gear", "Вещь", ""], ["weapon", "Оружие", "longsword"], ["armor", "Доспех", "leather-armor"]] as const)
          .map(([kind, label, id]) => <button key={kind} type="button" className={type === kind ? "on" : ""}
            aria-pressed={type === kind} onClick={() => { if (type !== kind) choose(id); }}>{label}</button>)}
      </div>
      {base && <label>Основа предмета
        <select value={template} onChange={e => choose(e.target.value)}>
          {options.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>}
      {weapon && <div className="faint">Владение, дистанция и свойства хвата берутся от основы.</div>}
    </>}
    <label>Название<input value={name} maxLength={128} placeholder={base?.name ?? "Медальон бабушки"} onChange={e => setName(e.target.value)} /></label>
    <div className="grid2">
      <label>Вес, фнт<input inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} /></label>
      <label>Бонус к КД<input inputMode="text" value={acBonus} onChange={e => setAcBonus(e.target.value)} /></label>
    </div>
    {armor && <label>{armor.cat === "shield" ? "КД от щита" : "Базовый КД доспеха"}
      <input inputMode="numeric" value={ac} onChange={e => setAc(e.target.value)} />
    </label>}
    {weapon && <fieldset>
      <legend>Атака оружием</legend>
      <div className="grid2">
        <label>Кубы урона<input placeholder="1к8" maxLength={48} value={dice} onChange={e => setDice(e.target.value)} /></label>
        <label>Тип урона<select value={damageType} onChange={e => setDamageType(e.target.value)}>
          {!initialType && <option value="">Не указан</option>}
          {catalog.ref.damageTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
      </div>
      {weapon.twoHanded && <label>Урон двумя руками<input value={twoHanded} maxLength={48} onChange={e => setTwoHanded(e.target.value)} /></label>}
      <label>Характеристика<select value={ability} onChange={e => setAbility(e.target.value)}>
        <option value="">Автоматически</option>
        {catalog.ref.abilities.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>
      <div className="grid2">
        <label>Бонус к атаке<input value={hit} onChange={e => setHit(e.target.value)} /></label>
        <label>Бонус к урону<input value={damage} onChange={e => setDamage(e.target.value)} /></label>
      </div>
      <div className="item-enchant">
        <span>Зачарование</span>
        {[1, 2, 3].map(n => <button type="button" key={n} aria-pressed={magical && hit === String(n) && damage === String(n)}
          onClick={() => { setHit(String(n)); setDamage(String(n)); setMagical(true); }}>+{n}</button>)}
      </div>
      <label className="row"><input type="checkbox" checked={magical} onChange={e => setMagical(e.target.checked)} />Магическое оружие</label>
      <div className="faint">«+1» даёт +1 к атаке и урону. Для магической атаки без бонуса достаточно галочки. Модификатор характеристики лист добавит сам.</div>
    </fieldset>}
    <details open={!!stats?.abilityBonuses}>
      <summary>Бонусы к характеристикам</summary>
      <div className="grid3">
        {catalog.ref.abilities.map(a => <label key={a.id}>{a.short}
          <input inputMode="numeric" aria-label={"Бонус · " + a.name} placeholder="0" value={scores[a.id] ?? ""}
            onChange={e => setScores({ ...scores, [a.id]: e.target.value })} />
        </label>)}
      </div>
      <div className="faint">Пока предмет надет, он повышает выбранные характеристики до 30 максимум.</div>
    </details>
    {(item?.custom || (!item && !base)) && <label>Описание<textarea maxLength={2048} value={description} onChange={e => setDescription(e.target.value)} /></label>}
    <label>Уникальный эффект<textarea maxLength={2048} placeholder="Что происходит и при каком условии" value={effect} onChange={e => setEffect(e.target.value)} /></label>
    <label>Кубы эффекта<input maxLength={48} placeholder="Например, 2к6 + 1" value={effectDice} onChange={e => setEffectDice(e.target.value)} /></label>
    <div className="faint">Эффект разыгрывается вручную. Бросайте его кубы из карточки вещи{weapon && " или рядом с атакой в «Бою»"}.</div>
    {canEquip && <label className="row"><input type="checkbox" checked={equipped} onChange={e => setEquipped(e.target.checked)} />Надето или в руках</label>}
    <div className="item-save">
      {error && <div className="bad-box" role="alert">{error}</div>}
      <div className="row">
        <button type="button" onClick={onClose}>Отмена</button>
        <button className="primary grow" type="submit">{item ? "Сохранить" : "Добавить"}</button>
      </div>
    </div>
  </form>;
}
