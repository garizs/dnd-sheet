import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { CheckboxField, TextField } from "../library/Fields";
import { useContext, useState } from "react";
import { catalogFor } from "../../data/personal";
import type { ActCard } from "../../rules/acts";
import { usePoints } from "../../rules/abilityUse";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { dice, formatDice, rollDie } from "../../rules/dice";
import { barbarian, warrior, type WarriorState } from "../../rules/profiles/warrior";
import { heavyArmor, startRage } from "../../rules/profiles/barbarian";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { endSpellEffect, markFeatureEffect, replaceTemp } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { applyCard, blocked } from "../Acts";
import {
  ApplyButton, EffectsPreview, MechanicCard, MechanicRow, MechanicSummary, weaponEffects,
} from "../library/Mechanics";
import { Balance, SlotPrice, slotName } from "../Cost";
import { resourceSlotPools, slotKey } from "../../rules/resourcesSlot";
import { ChoiceTile } from "../library/ChoiceTile";
import type { AfterRollProps } from "../AfterRollAbilities";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { rollDamage } from "../roll";
import { WeaponShoot } from "../attackProfiles";
import { personalAttack, weaponArt, withUndo } from "../tabs/useWeaponAttack";
import { change, Positive, SaveAgain, type Hero } from "./WarriorControls";

const surge = "path-of-wild-magic-wild-surge";
const shield = "ancestral-guardian-spirit-shield";
const retaliation = "retaliation";
const blade = "path-of-the-beast-form-of-the-beast";
const charge = "battlerager-charge";
const stormFury = "storm-herald-raging-storm";
const storm = "storm-herald-storm-aura";
const rage = "rage";
const call = "path-of-the-beast-call-the-hunt";
const bolster = "path-of-wild-magic-bolstering-magic";
const backlash = "path-of-wild-magic-unstable-backlash";
const terrain = { sea: "Море", desert: "Пустыня", tundra: "Тундра" };
const beasts = { claws: "Когти", bite: "Укус", tail: "Хвост" };
const divine = { radiant: "Излучение", necrotic: "Некротическая энергия" };
export const stormVariant = (id:keyof typeof terrain) => storm + "#" + ({desert:0,sea:1,tundra:2})[id];
function firstAura(c:Character,card:ActCard) {
  const state = c.profiles?.warrior;
  return !!(c.toggles.rage && state?.tempest && state.terrain && card.id === stormVariant(state.terrain));
}
export const beastArt = (id:keyof typeof beasts) => "beastact:" + id;
const tailGuard = "feature:" + blade + "#1";
const wild = [
  "Щупальца · некротическая энергия и временные хиты",
  "Телепортация до 30 фт · повтор бонусным действием",
  "Взрывающийся дух · повтор бонусным действием",
  "Метательное оружие · возвращается в руку",
  "Ответный урон силовым полем",
  "КД +1 вам и союзникам в 10 фт",
  "Труднопроходимая местность для врагов",
  "Луч света · повтор бонусным действием",
];
export const wildEffect = (n: number) => wild[n - 1];

function choose<T extends string>(title: string, values: Record<T, string>, art:(id:T)=>string, value: T | undefined, set: (id: T) => void) {
  return <div className="aa-form"><b>{title}</b>
    <div className="roll-techniques">{(Object.keys(values) as T[]).map(id =>
      <ChoiceTile key={id} title={values[id]} art={art(id)} selected={value===id} onTap={() => set(id)} />)}</div>
  </div>;
}

export function wildRoll(c: Character, repeat = false) {
  const old = c.profiles?.warrior?.surge;
  const controlled = (barbarian(c)?.level ?? 0) >= 14;
  const prior = c.profiles?.warrior?.surgeChoice;
  if (prior && (prior.length > 1 || repeat)) return;
  // A physical result supplies a sum only, so ask for each of these faces
  // separately. Closing the second prompt cannot change the first face.
  const pair = controlled && !prior && !useStore.getState().physicalDice;
  const valid = () => {
    const st = useStore.getState();
    const actor = st.chars[c.id];
    return st.currentId === c.id && actor?.toggles.rage && actor.profiles?.warrior?.surge === old ? actor : undefined;
  };
  rollDamage("Всплеск дикости", dice(pair ? 2 : 1, 8), {
    effectKind:"other",
    art: "feature:" + surge, verdict: controlled ?
      () => pair || prior ? "Выберите эффект в Бою. При дубле доступны все восемь." : "Первая грань сохранена. Введите вторую в Бою." : wildEffect,
    beforeRoll: () => {
      const actor = valid();
      if (!actor || (repeat && economyReason(actor, "reaction"))) return false;
      if (repeat) change(actor, "Нестабильная отдача", x => spendEconomy(turnMut(x), "reaction", "Нестабильная отдача"));
    },
    onResult: r => {
      const actor = valid();
      if (actor) change(actor, "Всплеск дикости", x => {
        const state = warrior(x);
        if (!controlled) state.surge = r.total;
        else {
          delete state.surge;
          state.surgeChoice = "terms" in r && pair ? r.terms[0].rolls : [...(prior ?? []), r.total];
        }
      });
    },
  });
}

function enter(card: ActCard, c: Character, sheet: Sheet, choice: Partial<WarriorState> = {}, hunt?: string[], keepTemp = false) {
  const spell = c.concentration;
  const done = applyCard(c, sheet, card, undefined, { quiet: true, effect: x => {
    if (spell) endSpellEffect(x, spell);
    startRage(x, choice);
    if (hunt?.length && usePoints(x, sheet, call, 1)) {
      warrior(x).hunt = hunt;
      if (!keepTemp) replaceTemp(x, hunt.length * 5);
    }
  } });
  if (done) withUndo(c, "Ярость · 10 раундов");
  if (done && barbarian(c)?.subclassId === "path-of-wild-magic") wildRoll(useStore.getState().chars[c.id]);
  return !!done;
}

function canChooseTerrain(c: Character) {
  const level = c.profiles?.warrior?.terrainLevel;
  return !level || level < (barbarian(c)?.level ?? 0);
}

function RageChoice({ c, sheet, card, onClose }: ProfileActionProps) {
  const [frenzy, setFrenzy] = useState(false);
  const state = c.profiles?.warrior;
  const [beast, setBeast] = useState<WarriorState["beast"]>();
  const [element, setElement] = useState(state?.terrain);
  const [type, setType] = useState(state?.divine);
  const [calling, setCalling] = useState(false);
  const [invited, setInvited] = useState("");
  const [keep, setKeep] = useState(!!c.hp.temp);
  const targets = [...new Set(invited.split(",").map(v => v.trim()).filter(Boolean))];
  const pool = sheet.resources.find(r => r.id === call);
  const limit = Math.max(1, sheet.mods.con);
  const invalidHunt = calling && (!targets.length || targets.length > limit || targets.includes(c.name) || !pool || pool.used >= pool.max);
  const path = barbarian(c)?.subclassId;
  const why = blocked(card, c, sheet);
  const incomplete = (path === "path-of-the-beast" && !beast) || (path === "storm-herald" && !element) || (path === "zealot" && !type);
  return <MechanicCard kind="ability" mode={why ? "blocked" : "choose"} open title="Впасть в ярость" art="feature:rage"
    price={{kind:"all",prices:[{kind:"bonus",text:"Бонусное действие"},{kind:"resource",id:rage,c,sheet}]}}
    detail={{kind:"duration",text:"1 минута"}} reason={why} onClose={onClose}
    footer={<ApplyButton disabled={!!why || incomplete || invalidHunt} onClick={() => {
      if (!why && !incomplete && !invalidHunt && enter(card, c, sheet, { frenzy, beast, terrain: element, divine: type },
        calling ? targets : undefined, keep)) onClose();
    }}>Впасть в ярость</ApplyButton>}>
    <div className="aa-form">
      {c.concentration && <p className="warn-box">Прервётся {catalogFor(c).spells[c.concentration]?.name ?? c.concentration}. Ячейка останется потраченной.</p>}
      {heavyArmor(sheet) && <p className="warn-box">Тяжёлый доспех исключает преимущество СИЛ, прибавку к урону и сопротивления. Накладывать заклинания в ярости нельзя.</p>}
      {path === "berserker" && <>
        <CheckboxField labelClassName="row" label="Бешенство" checked={frenzy} onCheckedChange={setFrenzy}/>
        <MechanicSummary detail={["Со следующего хода одна рукопашная атака",
          {kind:"price",price:{kind:"bonus",text:"за бонусное действие"}},"По окончании ярости истощение +1."]} />
      </>}
      {path === "path-of-the-beast" && choose("Форма зверя", beasts, beastArt, beast, setBeast)}
      {pool && <><label className="row"><CheckboxField disabled={pool.used >= pool.max}
        checked={calling} onCheckedChange={setCalling} />Зов охоты · <Balance id={pool.id} c={c} sheet={sheet} left={pool.max - pool.used} max={pool.max} /></label>
        {calling && <>
          <TextField maxLength={80} label={"Видимые согласные союзники в 30 фт, до " + limit + " имён через запятую"} value={invited} onValueChange={setInvited}/>
          {invalidHunt ? <p>Укажите от 1 до {limit} других существ.</p> : <EffectsPreview parts={[{kind:"temp",formula:String(targets.length * 5)}]} />}
          {!!c.hp.temp && <CheckboxField labelClassName="row" label={"Оставить прежние временные хиты · " + c.hp.temp} checked={keep} onCheckedChange={setKeep}/>}
        </>}
      </>}
      {path === "storm-herald" && canChooseTerrain(c) && choose("Аура бури · среда до нового уровня варвара", terrain, id => "feature:" + stormVariant(id), element, setElement)}
      {path === "zealot" && !state?.divine && choose("Божественный гнев · выберите тип при получении умения", divine, id => "damage:" + id, type, setType)}
    </div>
  </MechanicCard>;
}

export function StormAction({ c, sheet, onClose }: Hero & { onClose: () => void }) {
  const state = c.profiles?.warrior;
  const type = state?.terrain;
  const [target, setTarget] = useState("");
  const [covered, setCovered] = useState(false);
  const [inRange, setInRange] = useState(false);
  if (!type) return null;
  const level = barbarian(c)!.level;
  const dc = 8 + sheet.prof.value + sheet.mods.con;
  const sea = type === "sea";
  const reason = !c.toggles.rage ? "Требуется ярость" : state?.tempest ? null : economyReason(c, "bonus");
  const cost = state?.tempest ? "При входе в ярость" : "Бонусное действие";
  const valid = !reason && !covered && (!sea || inRange && target.trim() && target.trim() !== c.name);
  const total = 2 + Math.floor(level / 5);
  const title = "Аура бури · " + terrain[type];
  const art = "feature:" + stormVariant(type);
  const bolt = dice(1 + Number(level >= 10) + Number(level >= 15) + Number(level >= 20), 6);
  function activate() {
    if (!valid) return;
    const paid = () => change(c, title, x => {
      if (!state?.tempest) spendEconomy(turnMut(x), "bonus", title);
      delete warrior(x).tempest;
    });
    if (!sea) {
      if (paid()) onClose();
      return;
    }
    onClose();
    rollDamage(title, bolt, {
      damageType: "lightning", art, beforeRoll: paid,
      note: target.trim() + " · ЛОВ против " + dc,
      verdict: n => "Провал · " + n + " электричеством. Успех · " + Math.floor(n / 2),
    });
  }
  return <MechanicCard kind="ability" mode={reason || covered ? "blocked" : "apply"} open title={title}
    art={art} subtitle={cost} onClose={onClose}
    reason={reason || (covered ? "Аура не проходит сквозь полное укрытие." : undefined)}
    effects={[sea ? {kind:"damage",formula:formatDice(bolt),type:"lightning"} : type === "desert" ?
      {kind:"damage",formula:String(total),type:"fire"} : {kind:"temp",formula:String(total)}]}
    detail={sea ? [{kind:"save",ability:"ЛОВ",dc}, "При успехе половина урона"] :
      {kind:"area",text:type === "desert" ? "Остальным в 10 фт" : "Выбранным существам в 10 фт"}}
    footer={<ApplyButton disabled={!valid} onClick={activate}>Применить ауру</ApplyButton>}>
    <div className="aa-form">
      {sea ? <>
        <TextField label="Цель" maxLength={80} value={target} onValueChange={setTarget}/>
        <CheckboxField labelClassName="row" label="Другое видимое существо в 10 фт" checked={inRange} onCheckedChange={setInRange}/>
      </> : null}
      {type === "tundra" && level >= 14 && <MechanicSummary detail={[
        "Неистовство бури · одна видимая цель в ауре", {kind:"save",ability:"СИЛ",dc},
        "При провале скорость 0 до начала вашего следующего хода.",
      ]} />}
      <CheckboxField labelClassName="row" label="Полное укрытие" checked={covered} onCheckedChange={setCovered}/>
    </div>
  </MechanicCard>;
}

function SpiritShield({ c, card, onClose }: ProfileActionProps) {
  const [target, setTarget] = useState("");
  const [visible, setVisible] = useState(false);
  const [amount, setAmount] = useState(0);
  const [distance, setDistance] = useState(0);
  const [attack, setAttack] = useState(true);
  const level = barbarian(c)!.level;
  const reduction = dice(level >= 14 ? 4 : level >= 10 ? 3 : 2, 6);
  const reason = !c.toggles.rage ? "Требуется ярость" : target.trim() === c.name ? "Нужно другое существо" :
    distance > 30 ? "Дальше 30 фт" : economyReason(c, "reaction");
  return <MechanicCard kind="ability" mode={reason ? "blocked" : "apply"} open title={card.name} art={"feature:" + shield}
    price={{kind:"reaction",text:"Реакция"}} reason={reason} onClose={onClose}
    effects={[{kind:"other",formula:formatDice(reduction),note:"снижение урона до сопротивления"}]}
    footer={<ApplyButton disabled={!target.trim() || !!reason || !visible || !amount} onClick={() => {
      onClose();
      rollDamage(card.name, reduction, {
        effectKind:"other",
        art: "feature:" + shield, subtitle: "Снижение урона",
        beforeRoll: () => change(c, card.name, x => spendEconomy(turnMut(x), "reaction", card.name)),
        note: target.trim() + " · " + distance + " фт",
        verdict: n => amount + " − " + Math.min(n, amount) + " = " + Math.max(0, amount - n) + " до сопротивления" +
          (level >= 14 && attack ? " · ответ " + Math.min(n, amount) + " силовым полем" : ""),
      });
    }}>Заслонить союзника</ApplyButton>}>
    <div className="aa-form">
      <TextField maxLength={80} label="Союзник" value={target} onValueChange={setTarget}/>
      <Positive label="Расстояние, фт" value={distance} set={setDistance} />
      <Positive label="Урон до сопротивления" value={amount} set={setAmount} />
      <CheckboxField labelClassName="row" label="Вижу союзника" checked={visible} onCheckedChange={setVisible}/>
      {level >= 14 && <CheckboxField labelClassName="row" label="Урон от атаки" checked={attack} onCheckedChange={setAttack}/>}
    </div>
  </MechanicCard>;
}

const roman = ["I","II","III"];
function spentSlots(c: Character, sheet: Sheet, limit: number) {
  return resourceSlotPools(c,sheet).filter(slot => !slot.created && slot.level <= limit && slot.left < slot.max);
}

export function RestoreSlot({ c, sheet }: Hero) {
  const limit = c.profiles?.warrior?.restoreLimit;
  if (!limit) return null;
  const slots = spentSlots(c, sheet, limit);
  return <div className="aa-form"><b>Поддерживающая магия · до {roman[limit - 1]}</b>
    {slots.length ? slots.map(slot => <ApplyButton key={slotKey(slot)} intent="secondary" aria-label={"Восстановить · " + slotName(slot)}
      onClick={() => change(c, "Восстановлена ячейка · " + slotName(slot), x => {
        if (slot.source === "pact") x.pactUsed -= 1;
        else x.slotsUsed[slot.level - 1] -= 1;
        delete warrior(x).restoreLimit;
      })}>Восстановить · <SlotPrice slot={slot} mode="cost" /></ApplyButton>) : <p>Подходящих потраченных ячеек нет.</p>}
    <ApplyButton intent="secondary" onClick={() => change(c, "Без восстановления", x => { delete warrior(x).restoreLimit; })}>
      Пропустить</ApplyButton>
  </div>;
}

function Bolster({ c, sheet, card, onClose }: ProfileActionProps) {
  const [target, set] = useState(c.name);
  const [restore, chooseSlot] = useState(false);
  const state = c.profiles?.warrior;
  const others = state?.restoredOthers ?? [];
  const name = target.trim();
  const self = name.toLocaleLowerCase() === c.name.trim().toLocaleLowerCase();
  const spent = self ? state?.restoredSelf : others.some(n => n.toLocaleLowerCase() === name.toLocaleLowerCase());
  const why = blocked(card,c,sheet) || (restore && (spent ? "Только после продолжительного отдыха получателя" :
    self && !spentSlots(c,sheet,3).length ? "Нет потраченных ячеек I–III" : undefined));
  function apply() {
    if (!name || why) return;
    if (!restore) {
      if (applyCard(c, sheet, card, undefined, {effect:x =>
        markFeatureEffect(x, self ? bolster : bolster + "#" + name, card.name, 600, name + " · +1к3 к атакам и проверкам"),
      })) onClose();
      return;
    }
    onClose();
    rollDamage(card.name, dice(1,3), {
      effectKind:"other",
      art:"feature:" + card.key, subtitle:name + " · уровень ячейки",
      beforeRoll: () => !!applyCard(c,sheet,card,undefined,{quiet:true}),
      verdict:n => name + " · одна потраченная ячейка до " + roman[n-1] +
        (self ? ". Выберите в Бою." : ". Получатель отмечает её в своём листе."),
      onResult:r => {
        const st = useStore.getState();
        if (st.currentId === c.id) st.update(c.id,x => {
          const w = warrior(x);
          if (self) {
            w.restoredSelf = true;
            if (spentSlots(x,sheet,r.total).length) w.restoreLimit = r.total;
          } else w.restoredOthers = [...others, name];
        }, "Поддерживающая магия · " + name);
      },
    });
  }
  return <MechanicCard kind="ability" mode={why ? "blocked" : "choose"} open title={card.name} art={"feature:" + card.key}
    reason={why || undefined} price={{kind:"all",prices:[{kind:"action",text:"Действие"},{kind:"resource",id:bolster,c,sheet}]}}
    detail={{kind:"range",text:"Касание"}} onClose={onClose}
    footer={<ApplyButton disabled={!name || !!why} onClick={apply}>
      {restore ? "Бросить к3 для ячейки" : "Дать прибавку на 10 минут"}</ApplyButton>}>
    <div className="aa-form">
      <TextField maxLength={80} label="Получатель" value={target} onValueChange={set}/>
      <ApplyButton intent="secondary" aria-pressed={!restore} onClick={() => chooseSlot(false)}><EffectsPreview parts={[{kind:"other",formula:"1к3",note:"к атакам и проверкам"}]} /></ApplyButton>
      <ApplyButton intent="secondary" aria-pressed={restore} onClick={() => chooseSlot(true)}>Вернуть ячейку</ApplyButton>
      {restore && <p>Одна потраченная ячейка до выпавшего уровня. Повторно получить можно только после своего продолжительного отдыха.</p>}
      {!!others.length && <Disclosure><DisclosureSummary>Получили восстановление</DisclosureSummary>
        {others.map(n => <ApplyButton intent="secondary" key={n} onClick={() =>
          change(c, n + " · продолжительный отдых", x => { warrior(x).restoredOthers = others.filter(v => v !== n); })}>
          {n} · завершён продолжительный отдых</ApplyButton>)}
      </Disclosure>}
    </div>
  </MechanicCard>;
}

function SupportDie({ onBonus, applied }: AfterRollProps) {
  const physical = useStore(s => s.physicalDice);
  const [face, set] = useState(0);
  if (applied?.includes("Поддерживающая магия")) return null;
  return <div className="aa-form">
    {physical && <Positive value={face} set={set} label="Грань к3" />}
    <ApplyButton intent="secondary" disabled={physical && (face < 1 || face > 3)}
      onClick={() => onBonus(physical ? face : rollDie(3), "Поддерживающая магия")}>Поддерживающая магия · <EffectsPreview parts={[{kind:"other",formula:"1к3"}]} /></ApplyButton>
  </div>;
}

function Retaliate({ c, sheet, card, onClose }: ProfileActionProps) {
  const [near, setNear] = useState(false);
  const shoot = useContext(WeaponShoot) ?? personalAttack(c, sheet).shoot;
  const why = c.pendingAttack ? "Завершите атаку" : economyReason(c, "reaction");
  return <MechanicCard kind="ability" mode={why ? "blocked" : "choose"} open title={card.name}
    art={"feature:" + retaliation} onClose={onClose} reason={why} price={{kind:"reaction", text:"Реакция · один удар"}}>
    <div className="aa-form">
      <CheckboxField labelClassName="row" checked={near} onCheckedChange={setNear} label="Получен урон от существа в 5 фт"/>
      <p>Рукопашная атака по этому существу. Ярость не тратится.</p>
      <div className="game-group">{sheet.attacks.filter(a => a.melee).map(a =>
        <MechanicRow kind="weapon" key={a.uid} title={a.name} art={weaponArt(c, a)}
          effects={weaponEffects(a)} price={{kind:"attack",bonus:a.toHit.value}} muted={!!why || !near}
          onTap={why || !near ? undefined : () => { onClose(); shoot(a, "opportunity", false, false, "Возмездие берсерка"); }} />)}
      </div>
    </div>
  </MechanicCard>;
}

function Tail({ c, sheet }: Hero) {
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);
  const why = economyReason(c, "reaction");
  const title = "Хвост · отражение";
  const die = dice(1,8);
  const effects = [{kind:"other", formula:formatDice(die), label:"к КД"}] as const;
  const close = () => { setOpen(false); setNear(false); };
  return <div className="game-group">
    <MechanicRow kind="ability" title={title} art={tailGuard} detail="Когда по вам попали"
      effects={effects} price={{kind:"reaction",text:""}} reason={why} onTap={() => setOpen(true)} onInfo={() => setOpen(true)} />
    {open && <MechanicCard kind="ability" mode={why ? "blocked" : "apply"} open title={title} art={tailGuard}
      reason={why} price={{kind:"reaction",text:"Реакция"}} detail="Только на эту атаку" onClose={close}
      effects={effects}
      footer={<ApplyButton disabled={!near || !!why} onClick={() => {
        close();
        rollDamage(title, die, {
          effectKind:"other",
          art:tailGuard, subtitle:"К классу доспеха", verdict:n => "КД " + sheet.ac.value + " → " + (sheet.ac.value + n) + " против этой атаки",
          beforeRoll:() => !economyReason(c, "reaction") && change(c, title, x => spendEconomy(turnMut(x), "reaction", title)),
        });
      }}>Прибавить <EffectsPreview parts={effects}/></ApplyButton>}>
      <CheckboxField labelClassName="row" checked={near} onCheckedChange={setNear} label="Видимый враг в 10 фт попал по мне"/>
    </MechanicCard>}
  </div>;
}

const contextual = ["reckless-attack", "battlerager-armor", "frenzy", "zealot-divine-fury",
  "zealot-fanatical-focus", "path-of-the-beast-infectious-fury", "battlerager-reckless-abandon", surge, blade, call, storm, "indomitable-might"];
export default {
  classId: "barbarian",
  handles: k => contextual.includes(k.key) || [rage, shield, backlash, retaliation, charge, stormFury, bolster].includes(k.key),
  Section({ c, sheet, group }) {
    return group === "reaction" && c.toggles.rage && c.profiles?.warrior?.beast === "tail" ? <Tail c={c} sheet={sheet} /> : null;
  },
  instant(card, c, sheet) {
    if (card.key !== rage || c.concentration || heavyArmor(sheet)) return false;
    const p = barbarian(c)?.subclassId;
    if (p === "berserker" || p === "path-of-the-beast" || (p === "storm-herald" && canChooseTerrain(c)) ||
      (p === "zealot" && !c.profiles?.warrior?.divine)) return false;
    return enter(card, c, sheet);
  },
  row(entry, c, sheet) {
    if (entry.key === rage) {
      const card = entry.cards[0];
      const why = blocked(card, c, sheet);
      const empty = card.cost && "res" in card.cost && !card.cost.unlimited && !card.cost.left;
      return {
        title: "Впасть в ярость", hideInCombat: !!c.toggles.rage,
        reason: c.toggles.rage ? undefined : empty ? "Не хватает ресурса" : why,
        detail: c.toggles.rage ? "Действует" : empty ? "После продолжительного отдыха" : why ? undefined :
          c.concentration ? {kind:"warning", text:"Прервётся " + (catalogFor(c).spells[c.concentration]?.name || c.concentration)} :
            {kind:"duration",text:"До 1 минуты"},
      };
    }
    if (entry.key === stormFury) return {
      hideInCombat: !c.toggles.rage || c.profiles?.warrior?.terrain !== "desert" || entry.cards[0].id !== stormFury + "#0",
    };
    if (entry.key === charge) return { title:"Рывок", detail:{kind:"speed",text:"+" + sheet.speed.value + " фт"},
      reason:c.toggles.rage ? blocked(entry.cards[0],c,sheet) : "Требуется ярость" };
    if (entry.key === storm && firstAura(c,entry.cards[0])) return {when:"free",hideInCombat:true};
    if (contextual.includes(entry.key)) return { hideInCombat: true };
    if (entry.key === shield) return { title: "Щит предков", detail: {kind:"range",text:"Союзник в 30 фт"},
      effects:entry.cards[0].dice ? [{kind:"other",formula:formatDice(entry.cards[0].dice.expr),note:"снижение урона"}] : undefined,
      reason:c.toggles.rage ? undefined : "Требуется ярость" };
  },
  reason(card, c) {
    if ([shield, backlash, storm, charge, stormFury].includes(card.key) && !c.toggles.rage) return "Требуется ярость";
    if (card.key === storm) {
      const environment = c.profiles?.warrior?.terrain;
      if (environment && card.id !== stormVariant(environment)) return "Выбрана другая среда · " + terrain[environment];
      if (firstAura(c,card)) return null;
    }
    return undefined;
  },
  Action(props) {
    const { c, sheet, card, onClose } = props;
    if (card.key === bolster) return <Bolster {...props} />;
    if (card.key === retaliation) return <Retaliate {...props} />;
    if (card.key === charge || card.key === stormFury) {
      const dash = card.key === charge;
      const why = !c.toggles.rage ? "Требуется ярость" : blocked(card, c, sheet);
      return <MechanicCard kind="ability" mode={why ? "blocked" : "apply"} open title={dash ? "Рывок" : card.name}
        onClose={onClose} art={"feature:" + card.id} reason={why}
        price={dash ? {kind:"bonus",text:"Бонусное действие"} : {kind:"reaction",text:"Реакция"}}
        detail={dash ? {kind:"speed",text:"Ещё " + sheet.speed.value + " фт в ярости"} :
          ["Атакующий попал по вам в ауре", {kind:"save",ability:"ЛОВ",dc:8 + sheet.mods.con + sheet.prof.value}]}
        effects={dash ? undefined : [{kind:"damage",type:"fire",formula:String(Math.floor(barbarian(c)!.level / 2)),note:"при провале",conditional:true}]}
        footer={<ApplyButton disabled={!!why} onClick={() => {
          if (applyCard(c, sheet, card, undefined, { insteadOfRoll() {} })) onClose();
        }}>{dash ? "Переместиться ещё на " + sheet.speed.value + " фт" : "Потратить реакцию"}</ApplyButton>}>
      </MechanicCard>;
    }
    if (props.card.key === shield) return <SpiritShield {...props} />;
    if (props.card.key === storm) return <StormAction {...props} />;
    if (props.card.key === backlash) return <MechanicCard kind="ability" mode="apply" open title={props.card.name} onClose={props.onClose}
      price={{kind:"reaction",text:"Реакция"}} reason={!c.toggles.rage ? "Требуется ярость" : economyReason(c,"reaction")}
      art={"feature:" + backlash}>
      <p>Вы получили урон или провалили спасбросок. Новый всплеск заменит действующий.</p>
      <ApplyButton disabled={!props.c.toggles.rage || !!economyReason(props.c, "reaction")} onClick={() => {
        props.onClose(); wildRoll(props.c, true);
      }}>Бросить к8</ApplyButton>
    </MechanicCard>;
    return <RageChoice {...props} />;
  },
  AfterRoll(props) {
    const { c, sheet, kind, total, ability, onBonus } = props;
    const cl = barbarian(c);
    if (!cl) return null;
    const support = kind !== "save" && c.vitals?.features?.some(f => f.id === bolster) && <SupportDie {...props} />;
    if (kind === "check" && cl.level >= 18 && ability === "str" && total < sheet.scores.str.value) {
      return <>{support}<MechanicRow kind="ability" title="Неукротимая мощь" detail={"Использовать СИЛ · " + sheet.scores.str.value}
        art="feature:indomitable-might" onTap={() => onBonus(sheet.scores.str.value - total, "Неукротимая мощь")} /></>;
    }
    if (kind === "save" && cl.level >= 6 && cl.subclassId === "zealot" && c.toggles.rage && !c.profiles?.warrior?.zeal) {
      return <SaveAgain {...props} label="Фанатичная решимость" art="feature:zealot-fanatical-focus" detail="Раз за ярость"
        pay={x => warrior(x).zeal = true} />;
    }
    return support || null;
  },
} satisfies AbilityProfile;
