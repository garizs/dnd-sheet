import { useContext, useEffect, useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards, type ActCard } from "../../rules/acts";
import { usePoints } from "../../rules/abilityUse";
import { add, dice, flat, formatDice, formatMod, rollExpr } from "../../rules/dice";
import { fighter, warrior } from "../../rules/profiles/warrior";
import {
  DEFENDER, GIANT, GUARDED, MARK, PRECISION, PSI, RAPID, RIPOSTE, SECOND_WIND, SPIRIT, STRENGTH, STRIKE, SUPERIORITY, WARD,
  die, maneuver, ordinaryThisTurn, otherCreature, remaining, runeActive, surge,
} from "../../rules/profiles/fighter";
import { economyReason, markOnce, turnMut } from "../../rules/turn";
import { blockedTurn, healCharacter, markFeatureEffect, replaceTemp } from "../../rules/vitals";
import { repeatPayments, repeatUse } from "../../rules/resources";
import { spendEconomy } from "../../rules/turn";
import { useStore } from "../../state/store";
import type { AfterRollProps } from "./index";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import type { AfterRollProps as RollProps } from "../AfterRollAbilities";
import { useActInfo } from "../AbilityInfo";
import { applyCard, blocked } from "../Acts";
import { GameRow } from "../GameRow";
import { ResourcePrice } from "../Resources";
import { Sheet as Modal } from "../common";
import { rollDamage } from "../roll";
import { personalAttack, weaponArt } from "../tabs/useWeaponAttack";
import { WeaponShoot } from "../attackProfiles";
import { change, Confirmation, Positive, SaveAgain, Target, type Hero } from "./WarriorControls";

function charges(card: ActCard): string {
  const k = card.cost;
  return k && "res" in k ? k.left + "/" + k.max : "";
}
function skills({ c, sheet }: Hero) { return actCards(c, sheet, actsFor(c)); }

export function SurgeButton(props: Hero) {
  const { c, sheet } = props;
  const [visible, setVisible] = useState(false);
  const info = useActInfo(c, sheet);
  const card = skills(props).find(k => surge(k.key));
  if (!card) return null;
  const why = surgeReason(card, props);
  return <>
    <div className="game-group" data-act={card.key}>
      <GameRow title="Всплеск действий" detail={why || "Ещё одно действие"} art={"feature:" + card.key}
        price={charges(card)} onTap={() => setVisible(true)} muted={!!why} onInfo={() => info.showInfo(card)} />
    </div>
    {visible && <Surge {...props} card={card} onClose={() => setVisible(false)} onInfo={info.showInfo} />}
    {info.dialog}
  </>;
}

function surgeReason(card: ActCard, { c, sheet }: Hero) {
  return c.turn?.once?.[card.key] ? "Уже использован в этот ход" :
    c.pendingAttack ? "Завершите текущую атаку" : blocked(card, c, sheet);
}

function Surge({ c, sheet, card, onClose }: ProfileActionProps) {
  const cl = fighter(c)!;
  const [invite, setInvite] = useState(false);
  const [senses, setSenses] = useState(false);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const why = surgeReason(card, { c, sheet });
  const inspiration = cl.subclassId === "purple-dragon-knight" && cl.level >= 10;
  const allies = [...new Set(name.split(",").map(n => n.trim()).filter(Boolean))];
  const valid = allies.length > 0 && allies.length <= (cl.level >= 18 ? 2 : 1) && !allies.includes(c.name);
  const pass = senses && ready && valid;
  return <Modal open title="Всплеск действий" art={"feature:" + card.key}
    subtitle={charges(card) + " · до короткого отдыха"} onClose={onClose}
    footer={<button className="primary" disabled={!!why || invite && !pass} onClick={() => {
      if (applyCard(c, sheet, card, undefined, { effect(x) {
        if (invite && inspiration && pass) warrior(x).allies = allies.map(ally => ally + " · одна атака оружием за свою ◆").join(". ");
      } })) onClose();
    }}>Получить +1 действие</button>}>
    <div className="aa-form">
      <p>Только в ваш ход, раз за ход. Сохраните оставшиеся удары или завершите Атаку, прежде чем выбирать новое действие.</p>
      {cl.subclassId === "eldritch-knight" && cl.level >= 15 && <p>Чародейский рывок · телепортация до 30 фт.</p>}
      {inspiration && <Confirmation label="Вдохновляющий всплеск" checked={invite} set={setInvite} />}
      {invite && <>
        <Target label={cl.level >= 18 ? "До двух союзников" : "Союзник"} value={name} set={setName} />
        {!valid && <p>{cl.level >= 18 ? "Укажите одного или двух союзников через запятую." : "Выберите одного союзника."}</p>}
        <Confirmation label="В 30 фт, видит и слышит вас" checked={senses} set={setSenses} />
        <Confirmation label="Свободна реакция союзника" checked={ready} set={setReady} />
        <p>Союзник может сразу атаковать оружием один раз за свою реакцию. Ваша реакция сохраняется.</p>
      </>}
      {why && <div className="aa-reason">{why}</div>}
    </div>
  </Modal>;
}

function SecondWind({ c, sheet, card, onClose }: ProfileActionProps) {
  const [names, setNames] = useState("");
  const cl = fighter(c)!;
  const formula = add(dice(1, 10), flat(cl.level));
  const reason = blocked(card, c, sheet);
  const allies = [...new Set(names.split(",").map(s => s.trim()).filter(Boolean))];
  const invalid = allies.length > 3 || allies.includes(c.name);
  const hp = c.hp.current;
  const fire = () => {
    if (reason || invalid) return;
    onClose();
    rollDamage("Второе дыхание", formula, {
      art: "feature:second-wind", subtitle: "Лечение", damageType: "healing",
      note: allies.length ? allies.join(", ") + " · каждому +" + cl.level + " хитов" : undefined,
      beforeRoll: () => !!applyCard(c, sheet, card, undefined, { quiet: true, insteadOfRoll() {} }),
      verdict: n => "Хиты " + hp + " → " + Math.min(sheet.hpMax.value, hp + n) + "/" + sheet.hpMax.value,
      onResult: r => {
        const st = useStore.getState();
        if (st.currentId === c.id) st.update(c.id, x => { healCharacter(x, sheet, r.total); }, card.name);
      },
    });
  };
  return <Modal open title="Второе дыхание" art="feature:second-wind" subtitle={charges(card) + " · бонусное действие"} onClose={onClose}
    footer={<button className="primary" disabled={!!reason || invalid} onClick={fire}>Лечиться на {formatDice(formula)}</button>}>
    <div className="aa-form">
      <b>Хиты {hp}/{sheet.hpMax.value}</b>
      <p>Кость лечения к10 и уровень воина +{cl.level}. Кости Хитов не расходуются.</p>
      {cl.subclassId === "purple-dragon-knight" && <>
        <Target label="До трёх союзников в 60 фт, видящих или слышащих вас" value={names} set={setNames} />
        <p>Имена через запятую. Каждому из них по {cl.level} хитов.</p>
        {invalid && <p>Выберите до трёх других существ.</p>}
      </>}
      {reason && <div className="aa-reason">{reason}</div>}
    </div>
  </Modal>;
}

function Spirit({ c, sheet, card, onClose }: ProfileActionProps) {
  const [keep, setKeep] = useState(true);
  const level = fighter(c)!.level;
  const amount = level >= 15 ? 15 : level >= 10 ? 10 : 5;
  const reason = blocked(card, c, sheet);
  return <Modal open title="Боевой дух" art={"feature:" + card.key} subtitle={charges(card) + " · бонусное действие"} onClose={onClose}
    footer={<button className="primary" disabled={!!reason} onClick={() => {
      if (applyCard(c, sheet, card, undefined, { quiet: true, insteadOfRoll() {}, effect(x) {
        if (!x.hp.temp || !keep) replaceTemp(x, amount);
        warrior(x).spirit = true;
      } })) onClose();
    }}>Применить Боевой дух</button>}>
    <div className="aa-form">
      <p>Преимущество на атаки оружием до конца хода. Временные хиты сохранятся.</p>
      {c.hp.temp ? <>
        <button className="secondary" aria-pressed={keep} onClick={() => setKeep(true)}>Оставить {c.hp.temp}</button>
        <button className="secondary" aria-pressed={!keep} onClick={() => setKeep(false)}>Взять {amount}</button>
      </> : <b>+{amount} временных хитов</b>}
      {reason && <div className="aa-reason">{reason}</div>}
    </div>
  </Modal>;
}

function Respond({ c, sheet, card, onClose }: ProfileActionProps) {
  const [melee, setMelee] = useState(false);
  const [distance, setDistance] = useState(5);
  const shoot = useContext(WeaponShoot) ?? personalAttack(c, sheet).shoot;
  const vigilant = card.key === DEFENDER;
  const other = c.profiles?.warrior?.otherTurn || 1;
  const first = vigilant && !c.turn?.outsideTurn;
  const reason = c.pendingAttack ? "Завершите атаку" : vigilant ? (first ? "Только в чужой ход" :
    ordinaryThisTurn(c) ? "В этом ходу уже потрачена обычная реакция" :
      c.profiles?.warrior?.special ? "Особая реакция уже потрачена" : null) : blocked(card, c, sheet);
  const title = vigilant ? "Особая реакция" : "Ответный удар";
  return <Modal open title={title} subtitle={vigilant ? "Только провоцированная атака" : "Реакция · одна кость превосходства"}
    art={"feature:" + card.key} onClose={onClose}>
    <div className="aa-form">
      {vigilant && !first && <button className="secondary" disabled={!!c.pendingAttack} onClick={() => {
        change(c, "Следующее существо", otherCreature); setMelee(false);
      }}>Следующее существо · сейчас ход {other}</button>}
      <Confirmation label={vigilant ? "Видимый враг выходит из досягаемости" : "Враг промахнулся рукопашной атакой"}
        checked={melee} set={setMelee} />
      <Positive label="Расстояние до врага, фт" value={distance} set={setDistance} />
      {reason && <div className="aa-reason">{reason}</div>}
      <div className="game-group">{sheet.attacks.filter(a => a.melee).map(a => {
        const why = reason || !melee || distance > (a.reach || 5);
        return <GameRow key={a.uid} art={weaponArt(c, a)} title={a.name}
          detail={distance > (a.reach || 5) ? "Вне досягаемости" : formatDice(a.damage) + (vigilant ? "" : " + 1к" + die(c))}
          price={"◆ " + formatMod(a.toHit.value)} muted={!!why}
          onTap={why ? undefined : () => { onClose(); shoot(a, vigilant ? "vigilance" : "riposte"); }} />;
      })}</div>
    </div>
  </Modal>;
}

function Guard({ c, sheet, card, onClose }: ProfileActionProps) {
  const [target, setTarget] = useState(c.name);
  const [ok, setOk] = useState(false);
  const armed = sheet.attacks.some(a => a.melee && a.uid !== "unarmed") ||
    sheet.items.some(i => i.item.equipped && i.base?.armor?.cat === "shield");
  const reason = !armed ? "Нужно рукопашное оружие или щит" :
    c.profiles?.warrior?.special ? "В этом ходу уже была особая реакция" : blocked(card, c, sheet);
  return <Modal open title={card.name} art={"feature:" + card.key} subtitle={charges(card) + " · реакция"} onClose={onClose}
    footer={<button className="primary" disabled={!target.trim() || !ok || !!reason} onClick={() => {
      onClose();
      rollDamage(card.name, dice(1, 8), {
        art: "feature:" + card.key, subtitle: "К классу доспеха", note: target.trim() + " · если всё же попали, есть сопротивление урону",
        verdict: n => "КД +" + n + " против этой атаки",
        beforeRoll: () => !!applyCard(c, sheet, card, undefined, { quiet: true, insteadOfRoll() {} }),
      });
    }}>Защитить</button>}>
    <div className="aa-form"><Target value={target} set={setTarget} />
      <Confirmation label="Попали по мне или видимому существу в 5 фт" checked={ok} set={setOk} />
      {reason && <div className="aa-reason">{reason}</div>}
    </div>
  </Modal>;
}

function Precision(props: RollProps & { card: ActCard }) {
  const { c, sheet, card, onBonus, applied } = props;
  const [ask, setAsk] = useState(false);
  const [input, setInput] = useState(0);
  const info = useActInfo(c, sheet);
  const physical = useStore(s => s.physicalDice);
  const n = die(c);
  const attack = card.key === PRECISION;
  const why = !remaining(c, sheet, SUPERIORITY) ? "Кости закончились" :
    applied?.includes(card.name) || attack && c.profiles?.warrior?.precisionUsed ? "Уже применено" : "";
  function apply() {
    if (why) return;
    if (physical && !ask) return setAsk(true);
    if (physical && (!input || input > n)) return;
    const value = physical ? input : rollExpr(dice(1, n)).total;
    let paid = false;
    if (!change(c, card.name, x => {
      paid = usePoints(x, sheet, SUPERIORITY, 1);
      if (paid && attack) {
        warrior(x).precisionUsed = true;
        delete warrior(x).precision;
      }
    }) || !paid) return;
    onBonus(value, card.name);
    const roll = useStore.getState().lastRoll;
    if (roll && attack) {
      const riders = roll.riders?.map(r => maneuver(r.id) ? { ...r, disabled: true, reason: "Уже применена Точная атака" } : r);
      useStore.setState({ lastRoll: { ...roll, riders, picked: roll.picked?.filter(id => !maneuver(id)) } });
    }
    setAsk(false);
  }
  useEffect(() => {
    if (attack && c.profiles?.warrior?.precision && !why) apply();
  }, [c.pendingAttack?.last.id]);
  return <>
    <h3>К броску</h3>
    <div className="game-group">
    <GameRow title={card.name} art={"feature:" + card.key} price={<ResourcePrice id={SUPERIORITY} n={1} />}
      detail={why || "+1к" + n + (attack ? " к попаданию" : " к проверке")} muted={!!why}
      onTap={apply} onInfo={() => info.showInfo(card)} size={32} />
    {ask && <div className="aa-form"><Positive label={"Грань к" + n} value={input} set={setInput} />
      <button className="primary" disabled={!input || input > n} onClick={apply}>Прибавить к броску</button></div>}
    {info.dialog}
  </div></>;
}

export function AfterRoll({ c, sheet, roll }: AfterRollProps) {
  const [ok, setOk] = useState(false);
  const info = useActInfo(c, sheet);
  const state = c.profiles?.warrior;
  if (roll.id === state?.fireRoll) {
    const dc = 8 + sheet.prof.value + sheet.mods.con;
    return <div className="aa-form">
      <b>Огненная руна · СИЛ цели против {dc}</b>
      <p>Огонь уже учтён в уроне. Укажите исход спасброска цели.</p>
      <div className="aa-line">{[false, true].map(failed => <button className="secondary" key={String(failed)}
        aria-pressed={state.restrained === failed} onClick={() => change(c, failed ? "Оковы" : "Цель свободна", x => {
          warrior(x).restrained = failed;
        })}>{failed ? "Провал" : "Успех"}</button>)}</div>
      {state.restrained !== undefined && <p>{state.restrained ?
        "Оковы на 1 минуту. В начале каждого хода цель получает 2к6 огня, в конце повторяет спасбросок." :
        "Оков нет. Урон огнём остаётся."}</p>}
    </div>;
  }
  if (roll.id !== state?.psionic || c.turn?.outsideTurn || !roll.attackId || roll.total <= 0) return null;
  const card = skills({ c, sheet }).find(k => k.id === STRIKE + "#1");
  if (!card?.dice) return null;
  const exp = card.dice.expr;
  const why = !remaining(c, sheet, PSI) ? "Псионические кости закончились" : "";
  const level = fighter(c)!.level;
  return <div className="aa-form">
    <GameRow title="Псионический удар" art={"feature:" + STRIKE + "#1"} detail={why || card.dice.text + " силовым полем"}
      price={<ResourcePrice id={PSI} />} onTap={() => setOk(!ok)} onInfo={() => info.showInfo(card)} muted={!!why} selected={ok} />
    {ok && <button className="secondary" disabled={!!why} onClick={() => {
      rollDamage("Псионический удар", exp, {
        art: "feature:" + STRIKE + "#1", damageType: "force",
        note: level >= 7 ? "Телекинетический толчок · СИЛ против " + (8 + sheet.prof.value + sheet.mods.int) + ". При провале сбить с ног или переместить на 10 фт." : "",
        beforeRoll: () => change(c, card.name, x => {
          usePoints(x, sheet, PSI, 1); markOnce(turnMut(x), "psionic-strike"); delete warrior(x).psionic;
        }),
      });
    }}>Цель в 30 фт · нанести урон</button>}
    {info.dialog}
  </div>;
}

const leap = "psi-warrior-telekinetic-adept";
const wall = "psi-warrior-bulwark-of-force";
const psiAct = (k: ActCard) => k.id === leap + "#0" || k.key === wall;
function psiReason(k: ActCard, { c, sheet }: Hero) {
  const first = remaining(c, sheet, "act:" + k.key);
  return economyReason(c, "bonus") ?? (!first && !remaining(c, sheet, PSI) ? "Нужна псионическая кость" : null);
}
function PsiAction({ c, sheet, card, onClose }: ProfileActionProps) {
  const id = "act:" + card.key;
  const first = remaining(c, sheet, id);
  const another = repeatPayments(c, sheet, id, card)[0];
  const [targets, setTargets] = useState(c.name);
  const list = [...new Set(targets.split(",").map(v => v.trim()).filter(Boolean))];
  const jump = card.key === leap;
  const why = psiReason(card, { c, sheet }) ||
    (!jump && (!list.length || list.length > Math.max(1, sheet.mods.int)) ? "Уточните число целей" : undefined);
  function apply() {
    if (why || !first && !another) return;
    let paid = false;
    change(c, card.name, x => {
      if (first) {
        if (!usePoints(x, sheet, id, 1)) return;
        spendEconomy(turnMut(x), "bonus", card.name);
      } else if (!repeatUse(x, sheet, card, another)) return;
      paid = true;
      markFeatureEffect(x, card.key, card.name, jump ? 0 : 60,
        jump ? "Полёт " + sheet.speed.value * 2 + " фт до конца хода" : list.join(", ") + " · укрытие наполовину, КД и спасбросок ЛОВ +2");
    });
    if (paid) onClose();
  }
  return <Modal open title={card.name} onClose={onClose} art={"feature:" + card.key} subtitle="Бонусное действие"
    footer={<button type="button" className="primary" disabled={!!why} onClick={apply}>
      {first ? "Применить без кости" : "Потратить 1 псионическую кость"}</button>}>
    <div className="aa-form">
      {jump ? <p>Полёт {sheet.speed.value * 2} фт до конца хода. Первое применение после короткого отдыха бесплатно.</p> :
        <><Target label={"Видимые цели в 30 фт, до " + Math.max(1, sheet.mods.int) + " имён через запятую"} value={targets} set={setTargets} />
          <p>Укрытие наполовину на минуту. Первое применение после продолжительного отдыха бесплатно.</p></>}
      {why && <div className="aa-reason">{why}</div>}
    </div>
  </Modal>;
}

export default {
  classId: "fighter",
  handles: k => psiAct(k) || [GUARDED, RAPID, STRENGTH, RIPOSTE, SECOND_WIND, PRECISION, MARK, DEFENDER, SPIRIT, WARD, GIANT].includes(k.key) ||
    surge(k.key) || k.key.startsWith("indomitable-") || k.key.startsWith("rune-") && !k.key.startsWith("rune-knight-"),
  row(entry, c, sheet) {
    const k = entry.cards[0];
    if (psiAct(k)) return { detail: psiReason(k, { c, sheet }) || (remaining(c, sheet, "act:" + k.key) ?
      "Первое применение без кости" : "Повтор за 1 псионическую кость") };
    if (surge(k.key) || k.key === GUARDED || k.key === RAPID || k.key === STRENGTH || k.key === PRECISION || k.key === MARK || k.key.startsWith("indomitable-")) return { hideInCombat: true };
    if (k.key === DEFENDER) return { title: "Особая реакция", detail: "Провоцированная атака · на каждом чужом ходу" };
    if (k.key === RIPOSTE) return { detail: economyReason(c, "reaction") ?? "После рукопашного промаха" };
    if (k.key === SECOND_WIND) return { detail: blocked(k, c, sheet) || k.dice?.text || "Лечение" };
    if (k.key === SPIRIT) return { detail: "Преимущество и временные хиты" };
  },
  price: k => [SECOND_WIND, SPIRIT, WARD, GIANT].includes(k.key) ? charges(k) : undefined,
  reason(k, c, sheet) {
    if (psiAct(k)) return psiReason(k, { c, sheet });
    if (surge(k.key)) return surgeReason(k, { c, sheet });
    if (k.key === DEFENDER) return !c.turn?.outsideTurn ? "На чужом ходу" : null;
    if (k.key.startsWith("rune-") && !k.key.startsWith("rune-knight-") && !runeActive(c, k.key)) return "Нанесите руну на предмет";
    return undefined;
  },
  Action(props) {
    const { c, sheet, card, onClose } = props;
    if (psiAct(card)) return <PsiAction {...props} />;
    if (surge(card.key)) return <Surge {...props} />;
    if (card.key === SECOND_WIND) return <SecondWind {...props} />;
    if (card.key === RIPOSTE || card.key === DEFENDER) return <Respond {...props} />;
    if (card.key === WARD) return <Guard {...props} />;
    if (card.key === SPIRIT) return <Spirit {...props} />;
    const inactive = card.key !== GIANT && !runeActive(c, card.key);
    return <Modal open title={card.name} art={"feature:" + card.key} onClose={onClose}>
      <p>{card.summary}</p>{inactive && <p>Нанесите руну на предмет.</p>}
      <button className="primary" disabled={!!blocked(card, c, sheet) || inactive} onClick={() => {
        if (applyCard(c, sheet, card, undefined, { insteadOfRoll() {}, effect(x) {
          if (card.key === GIANT) warrior(x).giant = 10;
        } })) onClose();
      }}>Применить</button>
    </Modal>;
  },
  AfterRoll(props) {
    const { c, sheet, kind, attackId, skillId } = props;
    const cards = skills(props);
    if (kind === "save") {
      const k = cards.find(k => k.key.startsWith("indomitable-"));
      if (!k || !remaining(c, sheet, "indomitable")) return null;
      const cl = fighter(c)!;
      const bulwark = cl.subclassId === "purple-dragon-knight" && cl.level >= 15 && !blockedTurn(c) &&
        ["int", "wis", "cha"].includes(props.ability ?? "");
      const detail = charges(k) + (bulwark ? " · Оплот. Союзник в 60 фт, который видит или слышит вас, может повторить проваленный спасбросок от того же эффекта. Новый итог обязателен." : "");
      return <SaveAgain {...props} label="Упорный" art={"feature:" + k.key} detail={detail}
        pay={x => usePoints(x, sheet, "indomitable", 1)} />;
    }
    const id = kind === "attack" && attackId && c.pendingAttack && !c.pendingAttack.last.fumble && c.pendingAttack.payment.label !== "Ответный удар"
      ? PRECISION : kind === "check" && skillId === "stealth" ? "maneuver-ambush" :
        kind === "check" && ["intimidation", "performance", "persuasion"].includes(skillId ?? "") ? "maneuver-commanding-presence" :
          kind === "check" && ["insight", "investigation", "history"].includes(skillId ?? "") ? "maneuver-tactical-assessment" : "";
    const card = cards.find(k => k.key === id);
    return card ? <Precision {...props} card={card} /> : null;
  },
} satisfies AbilityProfile;
