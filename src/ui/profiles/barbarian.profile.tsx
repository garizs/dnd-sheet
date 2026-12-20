import { useContext, useState } from "react";
import { catalogFor } from "../../data/personal";
import type { ActCard } from "../../rules/acts";
import { usePoints } from "../../rules/abilityUse";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { dice, formatDice, formatMod, rollDie } from "../../rules/dice";
import { barbarian, warrior, type WarriorState } from "../../rules/profiles/warrior";
import { heavyArmor, startRage } from "../../rules/profiles/barbarian";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { endSpellEffect, markFeatureEffect, replaceTemp } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { applyCard, blocked } from "../Acts";
import { GameRow } from "../GameRow";
import type { AfterRollProps } from "../AfterRollAbilities";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { Sheet as Modal } from "../common";
import { rollDamage } from "../roll";
import { WeaponShoot } from "../attackProfiles";
import { personalAttack, weaponArt, withUndo } from "../tabs/useWeaponAttack";
import { change, Confirmation, Positive, SaveAgain, Target, type Hero } from "./WarriorControls";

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
const wild = [
  "Щупальца · некротическая энергия и временные хиты",
  "Телепортация до 30 фт · повтор за ▲",
  "Взрывающийся дух · повтор за ▲",
  "Метательное оружие · возвращается в руку",
  "Ответный урон силовым полем",
  "КД +1 вам и союзникам в 10 фт",
  "Труднопроходимая местность для врагов",
  "Луч света · повтор за ▲",
];
export const wildEffect = (n: number) => wild[n - 1];

function choose<T extends string>(title: string, values: Record<T, string>, value: T | undefined, set: (id: T) => void) {
  return <div className="aa-form"><b>{title}</b>
    {(Object.keys(values) as T[]).map(id => <button key={id} type="button" className="secondary"
      aria-pressed={value === id} onClick={() => set(id)}>{values[id]}</button>)}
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
  return <Modal open title="Впасть в ярость" art="feature:rage" subtitle="Бонусное действие · 1 минута" onClose={onClose}
    footer={<button className="primary" disabled={!!why || incomplete || invalidHunt} onClick={() => {
      if (!why && !incomplete && !invalidHunt && enter(card, c, sheet, { frenzy, beast, terrain: element, divine: type },
        calling ? targets : undefined, keep)) onClose();
    }}>Впасть в ярость</button>}>
    <div className="aa-form">
      {c.concentration && <p className="warn-box">Прервётся {catalogFor(c).spells[c.concentration]?.name ?? c.concentration}. Ячейка останется потраченной.</p>}
      {heavyArmor(sheet) && <p className="warn-box">Тяжёлый доспех исключает преимущество СИЛ, прибавку к урону и сопротивления. Накладывать заклинания в ярости нельзя.</p>}
      {path === "berserker" && <>
        <Confirmation label="Бешенство" checked={frenzy} set={setFrenzy} />
        <p>Со следующего хода одна рукопашная атака за ▲. По окончании ярости истощение +1.</p>
      </>}
      {path === "path-of-the-beast" && choose("Форма зверя", beasts, beast, setBeast)}
      {pool && <><label className="row"><input type="checkbox" disabled={pool.used >= pool.max}
        checked={calling} onChange={e => setCalling(e.target.checked)} />Зов охоты · {pool.max - pool.used}/{pool.max}</label>
        {calling && <>
          <Target label={"Видимые согласные союзники в 30 фт, до " + limit + " имён через запятую"} value={invited} set={setInvited} />
          {invalidHunt ? <p>Укажите от 1 до {limit} других существ.</p> : <b>{targets.length * 5} временных хитов</b>}
          {!!c.hp.temp && <Confirmation label={"Оставить прежние временные хиты · " + c.hp.temp} checked={keep} set={setKeep} />}
        </>}
      </>}
      {path === "storm-herald" && canChooseTerrain(c) && choose("Аура бури · среда до нового уровня варвара", terrain, element, setElement)}
      {path === "zealot" && !state?.divine && choose("Божественный гнев · выберите тип при получении умения", divine, type, setType)}
      {why && <div className="aa-reason">{why}</div>}
    </div>
  </Modal>;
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
    rollDamage(title, dice(1 + Number(level >= 10) + Number(level >= 15) + Number(level >= 20), 6), {
      damageType: "lightning", art: "feature:" + storm + "#1", beforeRoll: paid,
      note: target.trim() + " · ЛОВ против " + dc,
      verdict: n => "Провал · " + n + " электричеством. Успех · " + Math.floor(n / 2),
    });
  }
  return <Modal open title={title} art={"feature:" + storm} subtitle={cost} onClose={onClose}
    footer={<button className="primary" disabled={!valid} onClick={activate}>Применить ауру</button>}>
    <div className="aa-form">
      {sea ? <>
        <Target value={target} set={setTarget} />
        <Confirmation label="Другое видимое существо в 10 фт" checked={inRange} set={setInRange} />
        <p>ЛОВ против {dc} · при успехе половина урона.</p>
      </> : <p>{type === "desert" ? "Остальным в 10 фт · " + total + " огнём" : "Выбранным существам в 10 фт · " + total + " временных хитов"}</p>}
      {type === "tundra" && level >= 14 && <p>Неистовство бури · одна видимая цель в ауре, СИЛ против {dc}.
        При провале скорость 0 до начала вашего следующего хода.</p>}
      <Confirmation label="Полное укрытие" checked={covered} set={setCovered} />
      {(reason || covered) && <div className="aa-reason">{reason || "Аура не проходит сквозь полное укрытие."}</div>}
    </div>
  </Modal>;
}

function SpiritShield({ c, card, onClose }: ProfileActionProps) {
  const [target, setTarget] = useState("");
  const [visible, setVisible] = useState(false);
  const [amount, setAmount] = useState(0);
  const [distance, setDistance] = useState(0);
  const [attack, setAttack] = useState(true);
  const level = barbarian(c)!.level;
  const reason = !c.toggles.rage ? "Требуется ярость" : target.trim() === c.name ? "Нужно другое существо" :
    distance > 30 ? "Дальше 30 фт" : economyReason(c, "reaction");
  return <Modal open title={card.name} art={"feature:" + shield} subtitle="Реакция" onClose={onClose}
    footer={<button className="primary" disabled={!target.trim() || !!reason || !visible || !amount} onClick={() => {
      onClose();
      rollDamage(card.name, dice(level >= 14 ? 4 : level >= 10 ? 3 : 2, 6), {
        art: "feature:" + shield, subtitle: "Снижение урона",
        beforeRoll: () => change(c, card.name, x => spendEconomy(turnMut(x), "reaction", card.name)),
        note: target.trim() + " · " + distance + " фт",
        verdict: n => amount + " − " + Math.min(n, amount) + " = " + Math.max(0, amount - n) + " до сопротивления" +
          (level >= 14 && attack ? " · ответ " + Math.min(n, amount) + " силовым полем" : ""),
      });
    }}>Заслонить союзника</button>}>
    <div className="aa-form">
      <Target label="Союзник" value={target} set={setTarget} />
      <Positive label="Расстояние, фт" value={distance} set={setDistance} />
      <Positive label="Урон до сопротивления" value={amount} set={setAmount} />
      <Confirmation label="Вижу союзника" checked={visible} set={setVisible} />
      {level >= 14 && <Confirmation label="Урон от атаки" checked={attack} set={setAttack} />}
      {reason && <div className="aa-reason">{reason}</div>}
    </div>
  </Modal>;
}

const roman = ["I","II","III"];
function spentSlots(c: Character, sheet: Sheet, limit: number) {
  const options = roman.flatMap((level, i) => i < limit && c.slotsUsed[i] > 0 && sheet.slots[i] > 0 ?
    [{ name:"Обычная " + level, index:i }] : []);
  const pact = sheet.pact;
  if (pact && pact.level <= limit && c.pactUsed > 0) options.push({ name:"Договор " + roman[pact.level - 1], index:-1 });
  return options;
}

export function RestoreSlot({ c, sheet }: Hero) {
  const limit = c.profiles?.warrior?.restoreLimit;
  if (!limit) return null;
  const slots = spentSlots(c, sheet, limit);
  return <div className="aa-form"><b>Поддерживающая магия · до {roman[limit - 1]}</b>
    {slots.length ? slots.map(slot => <button key={slot.name} className="secondary"
      onClick={() => change(c, "Восстановлена ячейка · " + slot.name, x => {
        if (slot.index < 0) x.pactUsed -= 1;
        else x.slotsUsed[slot.index] -= 1;
        delete warrior(x).restoreLimit;
      })}>Восстановить · {slot.name}</button>) : <p>Подходящих потраченных ячеек нет.</p>}
    <button className="ghost" onClick={() => change(c, "Без восстановления", x => { delete warrior(x).restoreLimit; })}>
      Пропустить</button>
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
  return <Modal open title={card.name} art={"feature:" + card.key} subtitle="Действие · касание" onClose={onClose}
    footer={<button className="primary" disabled={!name || !!why} onClick={apply}>
      {restore ? "Бросить к3 для ячейки" : "Дать прибавку на 10 минут"}</button>}>
    <div className="aa-form">
      <Target label="Получатель" value={target} set={set} />
      <button className="secondary" aria-pressed={!restore} onClick={() => chooseSlot(false)}>+1к3 к атакам и проверкам</button>
      <button className="secondary" aria-pressed={restore} onClick={() => chooseSlot(true)}>Вернуть ячейку</button>
      {restore && <p>Одна потраченная ячейка до выпавшего уровня. Повторно получить можно только после своего продолжительного отдыха.</p>}
      {why && <p className="aa-reason">{why}</p>}
      {!!others.length && <details><summary>Получили восстановление</summary>
        {others.map(n => <button className="secondary" key={n} onClick={() =>
          change(c, n + " · продолжительный отдых", x => { warrior(x).restoredOthers = others.filter(v => v !== n); })}>
          {n} · завершён продолжительный отдых</button>)}
      </details>}
    </div>
  </Modal>;
}

function SupportDie({ onBonus, applied }: AfterRollProps) {
  const physical = useStore(s => s.physicalDice);
  const [face, set] = useState(0);
  if (applied?.includes("Поддерживающая магия")) return null;
  return <div className="aa-form">
    {physical && <Positive value={face} set={set} label="Грань к3" />}
    <button type="button" className="secondary" disabled={physical && (face < 1 || face > 3)}
      onClick={() => onBonus(physical ? face : rollDie(3), "Поддерживающая магия")}>Поддерживающая магия · +1к3</button>
  </div>;
}

function Retaliate({ c, sheet, card, onClose }: ProfileActionProps) {
  const [near, setNear] = useState(false);
  const shoot = useContext(WeaponShoot) ?? personalAttack(c, sheet).shoot;
  const why = c.pendingAttack ? "Завершите атаку" : economyReason(c, "reaction");
  return <Modal open title={card.name} art={"feature:" + retaliation} onClose={onClose} subtitle="Реакция · один удар">
    <div className="aa-form">
      <Confirmation checked={near} set={setNear} label="Получен урон от существа в 5 фт" />
      <p>Рукопашная атака по этому существу. Ярость не тратится.</p>
      {why && <div className="aa-reason">{why}</div>}
      <div className="game-group">{sheet.attacks.filter(a => a.melee).map(a =>
        <GameRow key={a.uid} title={a.name} art={weaponArt(c, a)}
          detail={formatDice(a.damage)} price={"◆ " + formatMod(a.toHit.value)} muted={!!why || !near}
          onTap={why || !near ? undefined : () => { onClose(); shoot(a, "opportunity", false, false, "Возмездие берсерка"); }} />)}
      </div>
    </div>
  </Modal>;
}

function Tail({ c, sheet }: Hero) {
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);
  const why = economyReason(c, "reaction");
  const title = "Хвост · отражение";
  const close = () => { setOpen(false); setNear(false); };
  return <div className="game-group">
    <GameRow title={title} art={"feature:" + blade} detail={why || "Когда по вам попали · +1к8 к КД"}
      price="◆" muted={!!why} onTap={() => setOpen(true)} onInfo={() => setOpen(true)} />
    {open && <Modal open title={title} art={"feature:" + blade} subtitle="Реакция · только на эту атаку" onClose={close}
      footer={<button className="primary" disabled={!near || !!why} onClick={() => {
        close();
        rollDamage(title, dice(1,8), {
          art:"feature:" + blade, subtitle:"К классу доспеха", verdict:n => "КД " + sheet.ac.value + " → " + (sheet.ac.value + n) + " против этой атаки",
          beforeRoll:() => !economyReason(c, "reaction") && change(c, title, x => spendEconomy(turnMut(x), "reaction", title)),
        });
      }}>Прибавить 1к8 к КД</button>}>
      <Confirmation checked={near} set={setNear} label="Видимый враг в 10 фт попал по мне" />
      {why && <p className="aa-reason">{why}</p>}
    </Modal>}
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
      return {
        title: "Впасть в ярость", hideInCombat: !!c.toggles.rage,
        detail: c.toggles.rage ? "Действует" : why ? (card.cost && "res" in card.cost && !card.cost.unlimited && !card.cost.left ? "После продолжительного отдыха" : why) :
          c.concentration ? "Прервётся " + (catalogFor(c).spells[c.concentration]?.name || c.concentration) : "До 1 минуты",
      };
    }
    if (entry.key === stormFury) return {
      hideInCombat: !c.toggles.rage || c.profiles?.warrior?.terrain !== "desert" || entry.cards[0].id !== stormFury + "#0",
    };
    if (entry.key === charge) return { title:"Рывок", detail: c.toggles.rage ? "+" + sheet.speed.value + " фт" : "Требуется ярость" };
    if (contextual.includes(entry.key)) return { hideInCombat: true };
    if (entry.key === shield) return { title: "Щит предков", detail: c.toggles.rage ? "Союзник в 30 фт · " + entry.cards[0].dice?.text : "Требуется ярость" };
  },
  reason(card, c) {
    if ([shield, backlash, storm, charge, stormFury].includes(card.key) && !c.toggles.rage) return "Требуется ярость";
    return undefined;
  },
  Action(props) {
    const { c, sheet, card, onClose } = props;
    if (card.key === bolster) return <Bolster {...props} />;
    if (card.key === retaliation) return <Retaliate {...props} />;
    if (card.key === charge || card.key === stormFury) {
      const dash = card.key === charge;
      const why = !c.toggles.rage ? "Требуется ярость" : blocked(card, c, sheet);
      return <Modal open title={dash ? "Рывок" : card.name} onClose={onClose} art={"feature:" + card.id}
        footer={<button className="primary" disabled={!!why} onClick={() => {
          if (applyCard(c, sheet, card, undefined, { insteadOfRoll() {} })) onClose();
        }}>{dash ? "Переместиться ещё на " + sheet.speed.value + " фт" : "Потратить реакцию"}</button>}>
        <p>{dash ? "Бонусное действие в ярости" : "Атакующий попал по вам в ауре. ЛОВ против " +
          (8 + sheet.mods.con + sheet.prof.value) + ". При провале " + Math.floor(barbarian(c)!.level / 2) + " огнём."}</p>
        {why && <p className="aa-reason">{why}</p>}
      </Modal>;
    }
    if (props.card.key === shield) return <SpiritShield {...props} />;
    if (props.card.key === storm) return <StormAction {...props} />;
    if (props.card.key === backlash) return <Modal open title={props.card.name} onClose={props.onClose} art={"feature:" + backlash}>
      <p>Вы получили урон или провалили спасбросок. Новый всплеск заменит действующий.</p>
      <button className="primary" disabled={!props.c.toggles.rage || !!economyReason(props.c, "reaction")} onClick={() => {
        props.onClose(); wildRoll(props.c, true);
      }}>Бросить к8</button>
    </Modal>;
    return <RageChoice {...props} />;
  },
  AfterRoll(props) {
    const { c, sheet, kind, total, ability, onBonus } = props;
    const cl = barbarian(c);
    if (!cl) return null;
    const support = kind !== "save" && c.vitals?.features?.some(f => f.id === bolster) && <SupportDie {...props} />;
    if (kind === "check" && cl.level >= 18 && ability === "str" && total < sheet.scores.str.value) {
      return <>{support}<GameRow title="Неукротимая мощь" detail={"Использовать СИЛ · " + sheet.scores.str.value}
        art="feature:indomitable-might" onTap={() => onBonus(sheet.scores.str.value - total, "Неукротимая мощь")} /></>;
    }
    if (kind === "save" && cl.level >= 6 && cl.subclassId === "zealot" && c.toggles.rage && !c.profiles?.warrior?.zeal) {
      return <SaveAgain {...props} label="Фанатичная решимость" art="feature:zealot-fanatical-focus" detail="Раз за ярость"
        pay={x => warrior(x).zeal = true} />;
    }
    return support || null;
  },
} satisfies AbilityProfile;
