import { useId, useRef, useState } from "react";
import { catalogFor } from "../../data/personal";
import { newId, type Character, type InvItem } from "../../rules/character";
import { inventoryName, itemBase } from "../../rules/derive";
import { itemArt } from "../Art";
import { ApplyButton, EffectsPreview, MechanicRow } from "../library/Mechanics";
import { formatDice, parseDice } from "../../rules/dice";
import { replacing, unitWeight } from "../../rules/itemGear";
import { equipmentAction } from "../../rules/itemEquipment";
import { holder, linked } from "../../rules/profiles/artificer";
import { isolateCopy } from "../../rules/attune";
import { DamagePreview, equipGear, previewGear, weaponBonus } from "./ItemVisual";
import { itemFormula, itemStats, MAX_EXTRA_DAMAGE, validItemDice } from "../../rules/itemStats";
import { useStore } from "../../state/store";
import "./ItemEditor.css";

type Props = { c: Character; item?: InvItem; preset?: InvItem; onClose: () => void; onCancel?: () => void; onSaved?: (uid: string) => void };
const displayDice = (value?: string | null) => value?.replaceAll("d", "к") ?? "";
const numberText = (value: string) => value.trim().replace(",", ".").replace("−", "-");
const optional = (value: number, fallback: number) => value === fallback ? undefined : value;
type FormulaName = "dice" | "both" | "effectDice";
const diceHint = "1–20 кубов, к2–к100.";

export function ItemEditor({ c, item: existing, preset, onClose, onCancel = onClose, onSaved }: Props) {
  const item = existing ?? preset;
  const catalog = catalogFor(c);
  const update = useStore(s => s.update);
  const stats = item?.stats;
  const original = item && itemBase(item, catalog, true);
  const magic = item?.magicId ? catalog.magicItems[item.magicId] : undefined;
  const enchantment = item ? weaponBonus(item) : 0;
  const [draftUid] = useState(() => item?.uid ?? newId());
  const saving = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(stats?.name ?? item?.custom?.name);
  const [template, setTemplate] = useState(original?.id ?? "");
  const base = template ? catalog.equipment[template] : null;
  const weapon = base?.weapon;
  const armor = base?.armor;
  const type = weapon ? "weapon" : armor ? "armor" : "gear";
  const originalWeight = item ? unitWeight({ ...item, stats: undefined }, catalog) : base?.weight;
  const [weight, setWeight] = useState(String(stats?.weight ?? originalWeight ?? 0));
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
  const [extra, setExtra] = useState<{ dice: string; type: string }[]>(() =>
    stats?.extraDamage?.map(p => ({ dice: displayDice(p.dice), type: p.type })) ?? []);
  const [ability, setAbility] = useState<string>(stats?.ability ?? "");
  const [hit, setHit] = useState(String(stats?.attackBonus ?? enchantment));
  const [damage, setDamage] = useState(String(stats?.damageBonus ?? enchantment));
  const attackBonus = optional(Number(numberText(hit)), enchantment);
  const damageBonus = optional(Number(numberText(damage)), enchantment);
  const originalName = item ? inventoryName({ ...item, stats: { attackBonus, damageBonus } }, catalog) : "";
  const [magical, setMagical] = useState(stats?.magical ?? !!magic);
  const [equipped, setEquipped] = useState(item?.equipped ?? false);
  const [error, setError] = useState("");
  const [rowError, setRowError] = useState<number | FormulaName>();
  const errorId = useId();
  const [split, setSplit] = useState(!!existing && existing.qty > 1 && !existing.custom);
  const action = equipmentAction({
    base, magic, equipped, attuned: item?.attuned,
    infused: linked(c, draftUid).length > 0,
    modified: !!(hasScores || Number(numberText(acBonus)) || effect.trim() || effectDice.trim()),
  });
  const canEquip = !holder(c, draftUid) && !!action.checkbox;

  function fail(message: string, field: string, row?: number | FormulaName) {
    setError(message);
    setRowError(row);
    requestAnimationFrame(() => {
      const input = form.current?.querySelector<HTMLElement>(field);
      const section = input?.closest("details");
      if (section) section.open = true;
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: "center" });
    });
  }

  function clearError() {
    setRowError(undefined);
    setError("");
  }

  function changeExtra(parts: typeof extra) {
    clearError();
    setExtra(parts);
  }

  const alertFor = (row: number | FormulaName) => rowError === row &&
    <div role="alert" className="bad-box" id={errorId}>{error}</div>;
  const formulaInput = (name: FormulaName, value: string, set: (next: string) => void, placeholder?: string) =>
    <input name={name} value={value} maxLength={48} placeholder={placeholder}
      aria-invalid={rowError === name} aria-describedby={rowError === name ? errorId : undefined}
      onChange={e => { if (rowError === name) clearError(); set(e.target.value); }} />;

  function choose(id: string) {
    const b = catalog.equipment[id];
    setTemplate(id);
    setWeight(String(b?.weight ?? 0));
    setAc(String(b?.armor?.base ?? 0));
    setDice(displayDice(b?.weapon?.dice ?? "1"));
    setTwoHanded(displayDice(b?.weapon?.twoHanded));
    setDamageType(b?.weapon?.type ?? "");
    clearError();
  }

  const title = name?.trim() || originalName || base?.name;
  const own = !!item?.custom || (!item && !base);
  const mass = Number(numberText(weight));
  function draft(): InvItem | undefined {
    const values = {
      name: !own && title !== (originalName || base?.name) ? title : undefined,
      weight: own ? undefined : optional(mass, originalWeight ?? 0),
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
        extraDamage: extra.length ? extra : undefined,
        ability: ability || undefined,
        attackBonus,
        damageBonus,
        magical: magical !== !!magic ? magical : undefined,
      }),
    };
    const result = itemStats.safeParse(Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)));
    if (!result.success) return;
    const next: InvItem = item ? { ...item } : {
      uid: draftUid, baseId: base?.id ?? null, magicId: null, custom: null, qty: 1, equipped: false, attuned: false,
    };
    if (own) next.custom = { name: title ?? "", weight: mass, desc: description };
    if (Object.keys(result.data).length) next.stats = result.data;
    else delete next.stats;
    next.equipped = canEquip && equipped;
    return next;
  }

  const next = draft();
  const attack = weapon && weapon.dice && next && previewGear(c, next, true).attacks.find(a => a.uid === draftUid);
  const previous = armor && equipped && next && replacing(c, next);
  function save() {
    if (saving.current) return;
    if (!title) return fail("Введите название предмета.", "[name=title]");
    if (!/^\d+(?:\.\d+)?$/.test(numberText(weight)) || Number(numberText(weight)) > 1_000_000)
      return fail("Проверьте вес. Допустимо число от 0 до 1 000 000.", "[name=weight]");
    const numbers = [acBonus, ...(weapon ? [hit, damage] : []), ...(armor ? [ac] : [])];
    if (numbers.some(n => !/^[+-]?\d+$/.test(numberText(n)) || Math.abs(Number(numberText(n))) > 99) || (armor && Number(numberText(ac)) < 0))
      return fail("Укажите целые бонусы от −99 до 99. КД не может быть отрицательным.", "[data-mod]");
    if (weapon) for (const [i, part] of extra.entries()) {
      if (!validItemDice(part.dice))
        return fail(diceHint, `[name=extra-${i}]`, i);
      if (!part.type) return fail("Выберите тип урона.", `[name=type-${i}]`, i);
    }
    if (weapon && !validItemDice(dice)) return fail(diceHint, "[name=dice]", "dice");
    if (weapon?.twoHanded && !validItemDice(twoHanded)) return fail(diceHint, "[name=both]", "both");
    if (effectDice.trim() && !validItemDice(effectDice)) return fail(diceHint, "[name=effectDice]", "effectDice");
    if (Object.values(scores).some(n => n.trim() && (!/^\+?\d+$/.test(n.trim()) || Number(n) > 29)))
      return fail("К характеристике можно добавить от 0 до 29. Итоговое значение ограничено 30.", "details input");
    if (!next) return setError("Проверьте название и свойства предмета.");
    if (useStore.getState().storageError || useStore.getState().storageReadBlocked) return setError("Не удалось сохранить предмет на устройстве. Введённые данные оставлены в форме.");
    saving.current = true;
    let saved = false;
    update(c.id, hero => {
      if (!existing) hero.inventory.push(next);
      else {
        const live = hero.inventory.find(i => i.uid === existing.uid);
        if (!live) return;
        if (split) isolateCopy(hero, live);
        if (next.stats) live.stats = next.stats;
        else delete live.stats;
        live.custom = next.custom;
      }
      // Editing a label must not pick up a dropped item or touch an old mark.
      if (!existing || next.equipped !== existing.equipped)
        equipGear(hero, next.uid, next.equipped);
      saved = true;
    });
    if (!saved) {
      saving.current = false;
      return setError("Предмет исчез из инвентаря. Замена не создана.");
    }
    onSaved?.(next.uid);
    onClose();
  }

  const options = catalog.equipmentList.filter(e => type === "weapon" ? e.weapon : e.armor)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  return <form ref={form} className="item-editor" onSubmit={e => { e.preventDefault(); save(); }}>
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
    {base && <MechanicRow kind={weapon ? "weapon" : "item"} size={42} title={title ?? base.name}
      art={item ? itemArt(item) : `item:${base.id}`} detail={{kind:"source",text:`Основа · ${base.name}`}} />}
    <label>Название<input name="title" value={name ?? originalName} maxLength={128} placeholder={base?.name ?? "Медальон бабушки"} onChange={e => setName(e.target.value)} /></label>
    {existing && existing.qty > 1 && <label className="row"><input type="checkbox" checked={split} onChange={e => setSplit(e.target.checked)} />Выделить один из {existing.qty} экземпляров</label>}
    {canEquip && <label className="row"><input type="checkbox" title={action.command ?? undefined}
      checked={equipped} onChange={e => setEquipped(e.target.checked)} />{action.checkbox}</label>}
    {previous && <p className="faint">После сохранения снимется «{inventoryName(previous, catalog)}».</p>}
    {weapon && <fieldset>
      <legend>Атака оружием</legend>
      <div className="item-damage-base">
        <label>Кубы урона{formulaInput("dice", dice, setDice, "1к8")}</label>
        <label>Тип урона<select value={damageType} onChange={e => setDamageType(e.target.value)}>
          {!initialType && <option value="">Не указан</option>}
          {catalog.ref.damageTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
        {alertFor("dice")}
      </div>
      {weapon.twoHanded && <>
        <label>Урон двумя руками{formulaInput("both", twoHanded, setTwoHanded, "1к10")}</label>
        {alertFor("both")}
      </>}
      {extra.map((part, i) => <div className="item-damage" key={i}>
        <label>Доп. урон {i + 1}<input name={`extra-${i}`} aria-invalid={rowError === i && !validItemDice(part.dice)} aria-label={`Дополнительный урон ${i + 1}`} placeholder="3к6" maxLength={48} value={part.dice}
          aria-describedby={rowError === i && !validItemDice(part.dice) ? errorId : undefined}
          onChange={e => changeExtra(extra.map((p, j) => j === i ? { ...p, dice: e.target.value } : p))} /></label>
        <label>Тип<select name={`type-${i}`} aria-invalid={rowError === i && validItemDice(part.dice) && !part.type} aria-label={`Тип дополнительного урона ${i + 1}`} value={part.type}
          aria-describedby={rowError === i && validItemDice(part.dice) && !part.type ? errorId : undefined}
          onChange={e => changeExtra(extra.map((p, j) => j === i ? { ...p, type: e.target.value } : p))}>
          <option value="">Выберите тип</option>
          {catalog.ref.damageTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
        <button type="button" className="danger" aria-label={`Удалить дополнительный урон ${i + 1}`}
          onClick={() => changeExtra(extra.filter((_, j) => j !== i))}>✕</button>
        {alertFor(i)}
      </div>)}
      {extra.length < MAX_EXTRA_DAMAGE && <button type="button"
        onClick={() => changeExtra([...extra, { dice: "", type: "" }])}>+ Дополнительный урон</button>}
      {!!extra.length && <div className="faint">При попадании все кубы бросаются вместе. Крит удваивает только кубы.</div>}
      {attack && <DamagePreview attack={attack} small />}
      <label className="row"><input type="checkbox" checked={magical} onChange={e => setMagical(e.target.checked)} />Магическое оружие</label>
      <div className="item-enchant" role="group" aria-label="Зачарование">
        {[0, 1, 2, 3].map(n => <button type="button" key={n} aria-pressed={magical && hit === String(n) && damage === String(n)}
          onClick={() => { setHit(String(n)); setDamage(String(n)); setMagical(true); }}>{n ? `+${n}` : "Без бонуса"}</button>)}
      </div>
      <div className="grid2">
        <label>Бонус к атаке<input data-mod value={hit} onChange={e => setHit(e.target.value)} /></label>
        <label>Бонус к урону<input data-mod value={damage} onChange={e => setDamage(e.target.value)} /></label>
      </div>
      <label>Характеристика<select value={ability} onChange={e => setAbility(e.target.value)}>
        <option value="">Автоматически</option>
        {catalog.ref.abilities.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>
      <div className="faint">Галочка не меняет бонусы. Модификатор характеристики лист добавит сам.</div>
    </fieldset>}
    <div className="grid2">
      <label>Вес, фнт<input name="weight" inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} /></label>
      <label>Бонус к КД<input data-mod inputMode="text" value={acBonus} onChange={e => setAcBonus(e.target.value)} /></label>
    </div>
    {armor && <label>{armor.cat === "shield" ? "КД от щита" : "Базовый КД доспеха"}
      <input inputMode="numeric" value={ac} onChange={e => setAc(e.target.value)} />
    </label>}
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
    <label>Кубы эффекта{formulaInput("effectDice", effectDice, setEffectDice, "Например, 2к6 + 1")}</label>
    {alertFor("effectDice")}
    {validItemDice(effectDice) && <EffectsPreview parts={[
      {kind:"other", formula:formatDice(parseDice(itemFormula(effectDice))), label:"Вручную"},
    ]} />}
    <div className="faint">Эффект разыгрывается вручную. Бросайте его кубы из карточки вещи{weapon && " или рядом с атакой в «Бою»"}.</div>
    <div className="item-save">
      {error && rowError == null && <div className="bad-box" role="alert">{error}</div>}
      <div className="row">
        <ApplyButton type="button" intent="secondary" onClick={onCancel}>Отмена</ApplyButton>
        <ApplyButton className="grow" type="submit">{existing ? "Сохранить" : "Добавить"}</ApplyButton>
      </div>
    </div>
  </form>;
}
