import { damagePreview } from "../../rules/weaponDamage";
import { SystemSymbol, symbolText } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { CheckboxField, FieldGroup, NumericField, SelectField, TextAreaField, TextField } from "@garizs/dnd-ui/Fields";
import { Button, IconButton, Segmented } from "@garizs/dnd-ui/Button";
import { useId, useRef, useState } from "react";
import { sheetBook } from "../../rules/sheetBook";
import { catalogFor } from "../../data/personal";
import { newId, type Character, type InvItem } from "../../rules/character";
import { inventoryName, itemBase } from "../../rules/derive";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { ConfirmButtons, EffectsPreview, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { parseDice } from "../../rules/dice";
import { replacing, unitWeight } from "../../rules/itemGear";
import { itemEquipment } from "../../rules/itemEquipment";
import { EquipmentMark } from "@garizs/dnd-ui/ItemControls";
import { DamagePreview } from "@garizs/dnd-ui/DamagePreview";
import { holder, linked } from "../../rules/profiles/artificer";
import { isolateCopy } from "../../rules/attune";
import { equipGear, manualEffect, previewGear, weaponBonus } from "./ItemVisual";
import { itemFormula, itemStats, MAX_EXTRA_DAMAGE, validItemDice } from "../../rules/itemStats";
import { useStore } from "../../state/store";
import { useEdit } from "../useEdit";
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
  const { pending, edit } = useEdit(c.id);
  const stats = item?.stats;
  const [component,setComponent] = useState(stats?.component ?? "");
  const [gold,setGold] = useState(String(stats?.gold ?? 0));
  const original = item && itemBase(item, catalog, true);
  const magic = item?.magicId ? catalog.magicItems[item.magicId] : undefined;
  const enchantment = item ? weaponBonus(item) : 0;
  const [draftUid] = useState(() => item?.uid ?? newId());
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
  const modifiers = {
    effect: effect.trim() || undefined,
    effectDice: effectDice.trim() || undefined,
    acBonus: Number(numberText(acBonus)) || undefined,
    abilityBonuses: hasScores ? Object.fromEntries(Object.entries(scores)
      .filter(([, n]) => Number(n) > 0).map(([id, n]) => [id, Number(n)])) : undefined,
  };
  const action = itemEquipment({equipped, attuned:!!item?.attuned, stats:modifiers},
    base, magic ?? null, linked(c, draftUid).length > 0);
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
    <SystemMessage role="alert" className="bad-box" id={errorId}>{error}</SystemMessage>;
  const formulaInput = (name: FormulaName, value: string, set: (next: string) => void, placeholder?: string) =>
    <TextField name={name} value={value} maxLength={48} placeholder={placeholder}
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
      ...modifiers,
      ...(own && component && { component, gold:Number(numberText(gold)) }),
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
    if (pending) return;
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
    const store = useStore.getState();
    // At the table the hero lies on the server: the storage of the phone takes no part in the edit.
    if (store.seated?.id !== c.id && (store.storageError || store.storageReadBlocked)) return setError("Не удалось сохранить предмет на устройстве. Введённые данные оставлены в форме.");
    edit(hero => {
      if (!existing) hero.inventory.push(next);
      else {
        const live = hero.inventory.find(i => i.uid === existing.uid);
        if (!live) return false;
        if (split) isolateCopy(hero, live);
        if (next.stats) live.stats = next.stats;
        else delete live.stats;
        live.custom = next.custom;
      }
      // Editing a label must not pick up a dropped item or touch an old mark.
      if (!existing || next.equipped !== existing.equipped)
        equipGear(hero, next.uid, next.equipped);
      return true;
    }, undefined, saved => {
      if (!saved) return setError("Предмет исчез из инвентаря. Замена не создана.");
      onSaved?.(next.uid);
      onClose();
    });
  }

  const options = catalog.equipmentList.filter(e => type === "weapon" ? e.weapon : e.armor)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  return <form ref={form} className="item-editor" onSubmit={e => { e.preventDefault(); save(); }}>
    {!item && <>
      <Segmented label="Вид предмета" value={type}
        options={[{value:"gear", label:"Вещь"}, {value:"weapon", label:"Оружие"}, {value:"armor", label:"Доспех"}]}
        onChange={kind => choose(({gear:"", weapon:"longsword", armor:"leather-armor"})[kind])}/>
      {base && <label>Основа предмета
        <SelectField value={template} onValueChange={choose}>
          {options.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </SelectField>
      </label>}
      {weapon && <div className="faint">Владение, дистанция и свойства хвата берутся от основы.</div>}
    </>}
    {base && <MechanicRow kind={weapon ? "weapon" : "item"} size={42} title={title ?? base.name}
      art={item ? itemArt(item) : `item:${base.id}`} detail={{kind:"source",text:`Основа · ${base.name}`}} />}
    <label>Название<TextField name="title" value={name ?? originalName} maxLength={128} placeholder={base?.name ?? "Медальон бабушки"} onValueChange={value => { setName(value); if (rowError == null) setError(""); }} /></label>
    {existing && existing.qty > 1 && <label className="row"><CheckboxField checked={split} onCheckedChange={setSplit} />Выделить один из {existing.qty} экземпляров</label>}
    {canEquip && <EquipmentMark action={action} equipped={equipped} onToggle={setEquipped}/>}
    {previous && <p className="faint">После сохранения снимется «{inventoryName(previous, catalog)}».</p>}
    {weapon && <FieldGroup legend="Атака оружием">
      <div className="item-damage-base">
        <label>Кубы урона{formulaInput("dice", dice, setDice, "1к8")}</label>
        <label>Тип урона<SelectField value={damageType} onValueChange={setDamageType}>
          {!initialType && <option value="">Не указан</option>}
          {catalog.ref.damageTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </SelectField></label>
        {alertFor("dice")}
      </div>
      {weapon.twoHanded && <>
        <label>Урон двумя руками{formulaInput("both", twoHanded, setTwoHanded, "1к10")}</label>
        {alertFor("both")}
      </>}
      {extra.map((part, i) => <div className="item-damage" key={i}>
        <label>Доп. урон {i + 1}<TextField name={`extra-${i}`} aria-invalid={rowError === i && !validItemDice(part.dice)} aria-label={`Дополнительный урон ${i + 1}`} placeholder="3к6" maxLength={48} value={part.dice}
          aria-describedby={rowError === i && !validItemDice(part.dice) ? errorId : undefined}
          onChange={e => changeExtra(extra.map((p, j) => j === i ? { ...p, dice: e.target.value } : p))} /></label>
        <label>Тип<SelectField name={`type-${i}`} aria-invalid={rowError === i && validItemDice(part.dice) && !part.type} aria-label={`Тип дополнительного урона ${i + 1}`} value={part.type}
          aria-describedby={rowError === i && validItemDice(part.dice) && !part.type ? errorId : undefined}
          onChange={e => changeExtra(extra.map((p, j) => j === i ? { ...p, type: e.target.value } : p))}>
          <option value="">Выберите тип</option>
          {catalog.ref.damageTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </SelectField></label>
        <IconButton type="button" variant="danger" aria-label={`Удалить дополнительный урон ${i + 1}`}
          onClick={() => changeExtra(extra.filter((_, j) => j !== i))}><SystemSymbol id="system:close"/></IconButton>
        {alertFor(i)}
      </div>)}
      {extra.length < MAX_EXTRA_DAMAGE && <Button type="button"
        onClick={() => changeExtra([...extra, { dice: "", type: "" }])}>{symbolText("system:increase")} Дополнительный урон</Button>}
      {!!extra.length && <div className="faint">При попадании все кубы бросаются вместе. Крит удваивает только кубы.</div>}
      {attack && <DamagePreview {...damagePreview(attack)} small />}
      <label className="row"><CheckboxField checked={magical} onCheckedChange={setMagical} />Магическое оружие</label>
      <Segmented className="item-enchant" label="Зачарование" layout="separate"
        value={magical && hit === damage ? hit : ""}
        options={[0, 1, 2, 3].map(n=>({value:String(n), label:n ? `+${n}` : "Без бонуса"}))}
        onChange={n=>{setHit(n); setDamage(n); setMagical(true);}}/>
      <div className="grid2">
        <label>Бонус к атаке<TextField data-mod value={hit} onValueChange={setHit} /></label>
        <label>Бонус к урону<TextField data-mod value={damage} onValueChange={setDamage} /></label>
      </div>
      <label>Характеристика<SelectField value={ability} onValueChange={setAbility}>
        <option value="">Автоматически</option>
        {catalog.ref.abilities.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </SelectField></label>
      <div className="faint">Галочка не меняет бонусы. Модификатор характеристики лист добавит сам.</div>
    </FieldGroup>}
    <div className="grid2">
      <label>Вес, фнт<NumericField name="weight" inputMode="decimal" value={weight} onValueChange={setWeight} /></label>
      <label>Бонус к КД<TextField data-mod inputMode="text" value={acBonus} onValueChange={setAcBonus} /></label>
    </div>
    {armor && <label>{armor.cat === "shield" ? "КД от щита" : "Базовый КД доспеха"}
      <NumericField inputMode="numeric" value={ac} onValueChange={setAc} />
    </label>}
    {(item?.custom || (!item && !base)) && <Disclosure open={!!stats?.component}>
      <DisclosureSummary>Материальный компонент</DisclosureSummary>
      <label>Заклинание<SelectField value={component} onValueChange={setComponent}>
        <option value="">Нет</option>
        {catalog.spellList.map(s=>{
          const key = "spell:" + s.id;
          const m = sheetBook().of("spell",key)?.material;
          if (!m || s.level>6 || m.what && [m.what].flat().some(w=>w.kind==="blow")) return null;
          return <option key={key} value={key}>{s.name}{m.gold ? " · "+m.gold+" зм" : ""}</option>;
        })}
      </SelectField></label>
      {component && <label>Цена, зм<NumericField inputMode="decimal" value={gold} onValueChange={setGold}/></label>}
    </Disclosure>}
    <Disclosure open={!!stats?.abilityBonuses}>
      <DisclosureSummary>Бонусы к характеристикам</DisclosureSummary>
      <div className="grid3">
        {catalog.ref.abilities.map(a => <label key={a.id}>{a.short}
          <NumericField inputMode="numeric" aria-label={"Бонус · " + a.name} placeholder="0" value={scores[a.id] ?? ""}
            onChange={e => setScores({ ...scores, [a.id]: e.target.value })} />
        </label>)}
      </div>
      <div className="faint">Пока предмет надет, он повышает выбранные характеристики до 30 максимум.</div>
    </Disclosure>
    {(item?.custom || (!item && !base)) && <label>Описание<TextAreaField maxLength={2048} value={description} onValueChange={setDescription} /></label>}
    <label>Уникальный эффект<TextAreaField maxLength={2048} placeholder="Что происходит и при каком условии" value={effect} onValueChange={setEffect} /></label>
    <label>Кубы эффекта{formulaInput("effectDice", effectDice, setEffectDice, "Например, 2к6 + 1")}</label>
    {alertFor("effectDice")}
    {validItemDice(effectDice) && <EffectsPreview parts={[manualEffect(parseDice(itemFormula(effectDice)), "Вручную")]} />}
    <div className="faint">Эффект разыгрывается вручную. Бросайте его кубы из карточки вещи{weapon && " или рядом с атакой в «Бою»"}.</div>
    <div className="item-save">
      {error && rowError == null && <SystemMessage className="bad-box" role="alert">{error}</SystemMessage>}
      <div className="row">
        <ConfirmButtons className="grow" type="submit" disabled={pending} onCancel={onCancel}>
          {existing ? "Сохранить" : "Добавить"}
        </ConfirmButtons>
      </div>
    </div>
  </form>;
}
