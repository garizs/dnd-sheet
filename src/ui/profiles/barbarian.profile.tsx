import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { ActCard } from "../../rules/acts";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { dice } from "../../rules/dice";
import { barbarian, warrior, type WarriorState } from "../../rules/profiles/warrior";
import { heavyArmor, startRage } from "../../rules/profiles/barbarian";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { endSpellEffect } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { applyCard, blocked } from "../Acts";
import { GameRow } from "../GameRow";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { Sheet as Modal } from "../common";
import { rollDamage } from "../roll";
import { withUndo } from "../tabs/useWeaponAttack";
import { change, Confirmation, Positive, SaveAgain, Target, type Hero } from "./WarriorControls";

const surge = "path-of-wild-magic-wild-surge";
const shield = "ancestral-guardian-spirit-shield";
const storm = "storm-herald-storm-aura";
const rage = "rage";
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
  const valid = () => {
    const st = useStore.getState();
    const actor = st.chars[c.id];
    return st.currentId === c.id && actor?.toggles.rage && actor.profiles?.warrior?.surge === old ? actor : undefined;
  };
  rollDamage("Всплеск дикости", dice(1, 8), {
    art: "feature:" + surge, verdict: wildEffect,
    beforeRoll: () => {
      const actor = valid();
      if (!actor || (repeat && economyReason(actor, "reaction"))) return false;
      if (repeat) change(actor, "Нестабильная отдача", x => spendEconomy(turnMut(x), "reaction", "Нестабильная отдача"));
    },
    onResult: r => {
      const actor = valid();
      if (actor) change(actor, "Всплеск дикости", x => { warrior(x).surge = r.total; });
    },
  });
}

function enter(card: ActCard, c: Character, sheet: Sheet, choice: Partial<WarriorState> = {}) {
  const spell = c.concentration;
  const done = applyCard(c, sheet, card, undefined, { quiet: true, effect: x => {
    if (spell) endSpellEffect(x, spell);
    startRage(x, choice);
  } });
  if (done) withUndo(c, "Ярость · 10 раундов");
  if (done && barbarian(c)?.subclassId === "path-of-wild-magic") wildRoll(useStore.getState().chars[c.id]);
  return !!done;
}

function RageChoice({ c, sheet, card, onClose }: ProfileActionProps) {
  const [frenzy, setFrenzy] = useState(false);
  const state = c.profiles?.warrior;
  const [beast, setBeast] = useState<WarriorState["beast"]>();
  const [element, setElement] = useState(state?.terrain);
  const [type, setType] = useState(state?.divine);
  const path = barbarian(c)?.subclassId;
  const why = blocked(card, c, sheet);
  const incomplete = (path === "path-of-the-beast" && !beast) || (path === "storm-herald" && !element) || (path === "zealot" && !type);
  return <Modal open title="Впасть в ярость" art="feature:rage" subtitle="Бонусное действие · 1 минута" onClose={onClose}
    footer={<button className="primary" disabled={!!why || incomplete} onClick={() => {
      if (!why && !incomplete && enter(card, c, sheet, { frenzy, beast, terrain: element, divine: type })) onClose();
    }}>Впасть в ярость</button>}>
    <div className="aa-form">
      {c.concentration && <p className="warn-box">Прервётся {catalogFor(c).spells[c.concentration]?.name ?? c.concentration}. Ячейка останется потраченной.</p>}
      {heavyArmor(sheet) && <p className="warn-box">Тяжёлый доспех исключает преимущество СИЛ, прибавку к урону и сопротивления. Накладывать заклинания в ярости нельзя.</p>}
      {path === "berserker" && <>
        <Confirmation label="Бешенство" checked={frenzy} set={setFrenzy} />
        <p>Со следующего хода одна рукопашная атака за ▲. По окончании ярости истощение +1.</p>
      </>}
      {path === "path-of-the-beast" && choose("Форма зверя", beasts, beast, setBeast)}
      {path === "storm-herald" && !state?.terrain && choose("Аура бури · среда до нового уровня варвара", terrain, element, setElement)}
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

const contextual = ["reckless-attack", "battlerager-armor", "frenzy", "zealot-divine-fury",
  "zealot-fanatical-focus", surge, "path-of-the-beast-form-of-the-beast", storm, "indomitable-might"];
export default {
  classId: "barbarian",
  handles: k => contextual.includes(k.key) || [rage, shield, backlash].includes(k.key),
  instant(card, c, sheet) {
    if (card.key !== rage || c.concentration || heavyArmor(sheet)) return false;
    const p = barbarian(c)?.subclassId;
    if (p === "berserker" || p === "path-of-the-beast" || (p === "storm-herald" && !c.profiles?.warrior?.terrain) ||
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
    if (contextual.includes(entry.key)) return { hideInCombat: true };
    if (entry.key === shield) return { title: "Щит предков", detail: c.toggles.rage ? "Союзник в 30 фт · " + entry.cards[0].dice?.text : "Требуется ярость" };
  },
  reason(card, c) {
    if ([shield, backlash, storm].includes(card.key) && !c.toggles.rage) return "Требуется ярость";
    return undefined;
  },
  Action(props) {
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
    if (kind === "check" && cl.level >= 18 && ability === "str" && total < sheet.scores.str.value) {
      return <GameRow title="Неукротимая мощь" detail={"Использовать СИЛ · " + sheet.scores.str.value}
        art="feature:indomitable-might" onTap={() => onBonus(sheet.scores.str.value - total, "Неукротимая мощь")} />;
    }
    if (kind === "save" && cl.level >= 6 && cl.subclassId === "zealot" && c.toggles.rage && !c.profiles?.warrior?.zeal) {
      return <SaveAgain {...props} label="Фанатичная решимость" art="feature:zealot-fanatical-focus" detail="Раз за ярость"
        pay={x => warrior(x).zeal = true} />;
    }
    return null;
  },
} satisfies AbilityProfile;
