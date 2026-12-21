import { SystemSymbol } from "../library/SystemSymbol";
import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState } from "react";
import { BASE_ACTIONS } from "../../rules/acts";
import { finishTurn, quoteAttempt, releaseAction, type AttemptType } from "../../rules/attempt";
import type { Character } from "../../rules/character";
import { formatMod } from "../../rules/dice";
import { type AttackInfo, type Sheet } from "../../rules/derive";
import { economyReason, newTurn, spendEconomy, spentLabel, turnMut, turnOf } from "../../rules/turn";
import { undoChanges } from "../../rules/undo";
import { blockedTurn, endIncapacitatedFeatures, endOwnTurnEffects, endSpellEffect, startOwnTurnEffects } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { ApplyButton, Facts, EconomyMark, MechanicCard, MechanicRow, weaponEffects } from "../library/Mechanics";
import { attackProfiles } from "../attackProfiles";
import { extraTurn, resumeTurn } from "../../rules/profiles/fighter";
import { needsRageEvent } from "../../rules/profiles/barbarian";
import { warrior } from "../../rules/profiles/warrior";
import { rollCheck } from "../roll";
import { weaponArt, withUndo } from "./useWeaponAttack";

type Hero = { c: Character; sheet: Sheet };
type Spending = "action" | "bonus" | "reaction";
type Special = "opportunity-attack" | "grapple" | "shove" | "ready";
type Shoot = (attack: AttackInfo, type: AttemptType) => void;
const eco = { action: "Действие", bonus: "Бонус", reaction: "Реакция" };
const special = (id: Special) => BASE_ACTIONS.find(b => b.id === id)!;

function jump(id: string) {
  const group = document.getElementById(id);
  group?.focus({ preventScroll: true });
  group?.scrollIntoView({ block: "start" });
}

function advance(x: Character) {
  if (turnOf(x).outsideTurn) {
    delete x.ready;
    if (x.pendingSpell?.stage === "ready") endSpellEffect(x, x.pendingSpell.spellId);
    startOwnTurnEffects(x);
    newTurn(x);
    for (const p of attackProfiles(x)) p.start?.(x);
  } else {
    for (const p of attackProfiles(x)) p.end?.(x);
    endOwnTurnEffects(x);
    if (extraTurn(x)) {
      resumeTurn(x);
      if (!x.hp.current) {
        if (x.concentration) endSpellEffect(x, x.concentration);
        endIncapacitatedFeatures(x);
      }
    } else finishTurn(turnMut(x));
  }
}

function changeTurn(c: Character, label: string, mut: (x: Character) => void) {
  const store = useStore.getState();
  if (store.chars[c.id] !== c) return;
  store.update(c.id, mut);
  withUndo(c, label);
}

export function TurnBar({ c, resume, undoFlurry }: { c: Character; resume: () => void; undoFlurry?: () => void }) {
  const [fix, setFix] = useState<Spending>();
  const [checkRage, setCheckRage] = useState(false);
  const [previous, setPrevious] = useState<{ before: Character; after: Character }>();
  const t = turnOf(c);
  function next(event?: "idle" | "attacked" | "damaged") {
    if (c.pendingAttack) return resume();
    if (c.pendingSpell && ["attack", "damage", "explode"].includes(c.pendingSpell.stage)) {
      jump("battle-spells");
      return useStore.getState().notify({ text: "Завершите бросок заклинания до конца хода." });
    }
    const st = useStore.getState();
    if (st.chars[c.id] !== c) return;
    if (needsRageEvent(c) && !event) return setCheckRage(true);
    setCheckRage(false);
    st.update(c.id, x => {
      if (event && event !== "idle") warrior(x)[event] = true;
      advance(x);
    });
    // The persistent undo below belongs to the turn. A transient reminder
    // across the header would conceal the roll mode for the first reaction.
    if (t.outsideTurn) withUndo(c, "Начался ваш ход");
    setPrevious({ before: c, after: useStore.getState().chars[c.id] });
    window.scrollTo(0, 0);
  }
  function open(key: Spending) {
    if (key === "reaction") {
      const bard = document.querySelector<HTMLElement>("[data-act^='cutting-words']");
      if (!t.outsideTurn && !t.reaction && bard) bard.scrollIntoView({ block: "center" });
      else jump("combat-reactions");
    } else if (c.pendingAttack && t[key]) resume();
    else if (t[key]) setFix(key);
    else jump(key === "bonus" ? "combat-bonus" : "combat-attacks");
  }
  return <>
    {extraTurn(c) && <MechanicRow kind="effect" art="feature:samurai-strength-before-death" title="Стойкость перед смертью" detail="Дополнительный ход" />}
    <div className="play-budget" aria-label={t.outsideTurn ? "Чужой ход" : "Ваш ход"}>
      {(["action", "bonus", "reaction"] as const).map(k => {
        const extra = k === "action" ? t.extraActions : undefined;
        const reason = economyReason(c, k);
        const spent = t[k];
        return <Button key={k} type="button" className="play-mark" data-kind={k} data-spent={!!reason}
          title={spent ? spentLabel(spent) : reason ?? undefined}
          aria-label={eco[k] + (spent ? " · " + spentLabel(spent) : reason ? " · " + reason : " · свободно")}
          onClick={() => open(k)}>
          <span><EconomyMark kind={k} spent={!!reason} /> {eco[k]}{extra ? " +" + extra : ""}</span>
          {spent && <small>{spentLabel(spent)}</small>}
        </Button>;
      })}
      <ApplyButton intent="secondary" className="play-next" onClick={() => next()}>
        {t.outsideTurn ? "Следующий ход" : extraTurn(c) ? "Продолжить прерванный ход" : "Завершить ход"} <SystemSymbol id="system:next-turn"/>
      </ApplyButton>
    </div>
    {t.outsideTurn && <div className="play-outside">
      <span>Чужой ход · {t.reaction ? "реакция потрачена" : "доступны реакции"}</span>
      {previous && JSON.stringify(c.turn) === JSON.stringify(previous.after.turn) &&
        <ApplyButton intent="secondary" onClick={() => {
          useStore.getState().update(c.id, x => undoChanges(x, previous.before, previous.after));
          setPrevious(undefined);
          useStore.getState().dismissNotice();
        }}>Отменить переход</ApplyButton>}
    </div>}
    {checkRage && <MechanicCard kind="effect" mode="choose" open title="Сохранить ярость?" art="feature:rage" onClose={() => setCheckRage(false)}>
      <div className="aa-form">
        <p>Если с прошлого хода вы атаковали противника или получили урон, отметьте событие.</p>
        <ApplyButton intent="secondary" onClick={() => next("attacked")}>Атаковал врага</ApplyButton>
        <ApplyButton intent="secondary" onClick={() => next("damaged")}>Получил урон</ApplyButton>
        <ApplyButton onClick={() => next("idle")}>Закончить ход и ярость</ApplyButton>
      </div>
    </MechanicCard>}
    {fix && <MechanicCard kind="action" mode="edit" open title={eco[fix]} onClose={() => setFix(undefined)}
      footer={<ApplyButton onClick={() => {
        changeTurn(c, "Отметка снята", x => {
          if (fix === "action") delete x.ready;
          releaseAction(turnMut(x), fix);
        });
        setFix(undefined);
      }}>Освободить</ApplyButton>}>
      <strong>{spentLabel(t[fix] ?? "")}</strong>
      <p>Снимется отметка и сбросятся оставшиеся попытки. Потраченные ресурсы сохранятся.</p>
      {fix === "bonus" && undoFlurry && <ApplyButton intent="secondary" onClick={() => {
        undoFlurry(); setFix(undefined);
      }}>Отменить Шквал и вернуть 1 ци</ApplyButton>}
    </MechanicCard>}
  </>;
}

function ReadyForm({ c, sheet, close }: Hero & { close: () => void }) {
  const [trigger, setTrigger] = useState("");
  const [response, setResponse] = useState("");
  const [uid, setUid] = useState("");
  const attack = sheet.attacks.find(a => a.uid === uid);
  const answer = attack ? "Атака · " + attack.name : response.trim();
  const reason = economyReason(c, "action") ?? (c.ready || c.pendingSpell?.stage === "ready" ? "Ответ уже подготовлен" : null);
  return <>
    <label>Какое событие вы заметите?
      <TextField value={trigger} maxLength={250} onValueChange={setTrigger} placeholder="Противник подходит к двери" />
    </label>
    <label>Действие в ответ
      <SelectField value={uid} onValueChange={setUid}>
        <option value="">Действие или перемещение</option>
        {sheet.attacks.map(a => <option key={a.uid} value={a.uid}>Атака · {a.name}</option>)}
      </SelectField>
    </label>
    {!attack && <label>Ваш ответ
      <TextField value={response} maxLength={250} onValueChange={setResponse} />
    </label>}
    <p className="muted">Подготовка заклинания доступна в его карточке. Нужна концентрация.</p>
    <ApplyButton reason={reason} disabled={!trigger.trim() || !answer || !!reason} onClick={() => {
      changeTurn(c, "Подготовлено · " + answer, x => {
        spendEconomy(turnMut(x), "action", "Подготовка");
        x.ready = { trigger: trigger.trim(), response: answer, attackId: attack?.uid };
      });
      close();
    }}><EconomyMark kind="action" /> Подготовить действие</ApplyButton>
  </>;
}

function Contest({ c, sheet, kind, close }: Hero & { kind: "grapple" | "shove"; close: () => void }) {
  const title = special(kind).name;
  const fist = sheet.attacks.find(a => a.uid === "unarmed")!;
  const plan = quoteAttempt(turnOf(c), sheet, fist, "contest");
  const why = blockedTurn(c) ?? ("error" in plan ? plan.error : null);
  const checks = ["Цель в пределах досягаемости", "Цель крупнее не более чем на один размер"];
  if (kind === "grapple") checks.push("Есть свободная рука");
  const [allowed, setAllowed] = useState(true);
  const [push, setPush] = useState(false);
  const [incapacitated, setIncapacitated] = useState(false);
  const attempt = () => {
    if ("error" in plan || !allowed || why) return;
    const beforeRoll = () => {
      if (useStore.getState().chars[c.id] !== c) return false;
      changeTurn(c, title + " · " + plan.payment.label, x => { x.turn = plan.next; });
    };
    const outcome = kind === "grapple" ? "схватить цель" : push ? "оттолкнуть на 5 фт" : "сбить с ног";
    if (incapacitated) {
      if (beforeRoll() !== false) useStore.getState().notify({ text: "Цель недееспособна. Успех без проверки · " + outcome });
    } else {
      rollCheck(title + " · Атлетика", sheet.skills.athletics.calc, {
        art: "feature:base:" + kind, beforeRoll,
        context: { character: c, sheet, kind: "check", ability: "str", skillId: "athletics" },
        note: plan.payment.label + ". Цель выбирает Атлетику или Акробатику. При успехе — " + outcome + ".",
      });
    }
    close();
  };
  return <>
    {kind === "shove" && <label>При успехе
      <SelectField value={push ? "push" : "prone"} onChange={e => setPush(e.target.value === "push")}>
        <option value="prone">Сбить с ног</option><option value="push">Оттолкнуть на 5 фт</option>
      </SelectField>
    </label>}
    <label className="row"><CheckboxField checked={allowed} onCheckedChange={setAllowed} />
      {checks.join(" · ")}</label>
    <label className="row"><CheckboxField checked={incapacitated} onCheckedChange={setIncapacitated} />
      Цель недееспособна</label>
    <ApplyButton reason={why} disabled={!!why || !allowed} onClick={attempt}>
      {incapacitated ? "Заменить одну атаку" : <Facts items={{kind:"check",text:"Атлетика · к20 " + formatMod(sheet.skills.athletics.calc.value)}} />}
    </ApplyButton>
  </>;
}

function Opportunity({ c, sheet, shoot, close }: Hero & { shoot: Shoot; close: () => void }) {
  const [event, setEvent] = useState("exit");
  const reason = economyReason(c, "reaction") ?? (event === "exit" ? null : "Обычная провоцированная атака недоступна.");
  return <>
    <label>Условие
      <SelectField value={event} onValueChange={setEvent}>
        <option value="exit">Видимый враг выходит из досягаемости</option>
        <option value="disengage">Отход</option>
        <option value="teleport">Телепортация</option>
        <option value="forced">Перемещён без затрат движения, действия или реакции</option>
        <option value="unseen">Враг не виден</option>
      </SelectField>
    </label>
    {reason && <p className="warn-box">{reason}</p>}
    <div className="game-group">
      {sheet.attacks.filter(a => a.melee).map(a =>
        <MechanicRow kind="weapon" key={a.uid} art={weaponArt(c, a)} title={a.name}
          detail={{kind:"range",text:(a.reach || 5) + "\u00a0фт"}} effects={weaponEffects(a)}
          price={{kind:"all",prices:[{kind:"reaction",text:""},{kind:"attack",bonus:a.toHit.value}]}} muted={!!reason}
          onTap={reason ? undefined : () => { shoot(a, "opportunity"); close(); }} />)}
    </div>
  </>;
}

export function useSpecialActions({ c, sheet, shoot }: Hero & { shoot: Shoot }) {
  const [show, setShow] = useState<Special>();
  const [release, setRelease] = useState(false);
  const close = () => setShow(undefined);
  const hero = { c, sheet, close };
  const reaction = economyReason(c, "reaction");
  const ready = c.ready;
  const meleeWeapons = sheet.attacks.filter(a => a.melee && a.uid !== "unarmed");
  const singleWeapon = meleeWeapons.length === 1 ? meleeWeapons[0] : undefined;
  const melee = singleWeapon ?? sheet.attacks.find(a => a.melee);
  const trigger = (id: Special) => () => setShow(id);
  const used = c.turn?.reaction;
  const reactions = <>
    {used && <Button variant="ghost" className="play-release" type="button" onClick={() => setRelease(true)}>
      <EconomyMark kind="reaction" spent /> {spentLabel(used)} · Освободить
    </Button>}
    {ready && <div className="game-group">
      <MechanicRow kind="action" title={ready.response} detail={ready.trigger} meta={{kind:"duration",text:"До начала вашего хода"}}
        reason={reaction} art="feature:base:ready" price={{kind:"reaction",text:""}} onTap={() => {
          if (reaction) return;
          if (ready.attackId) {
            const a = sheet.attacks.find(a => a.uid === ready.attackId);
            if (a) shoot(a, "ready");
            else useStore.getState().notify({ text: "Верните оружие в руки для ответа." });
          } else changeTurn(c, ready.response, x => {
            spendEconomy(turnMut(x), "reaction", ready.response);
            delete x.ready;
          });
        }} />
      <ApplyButton intent="secondary" onClick={() =>
        changeTurn(c, "Подготовка завершена", x => { delete x.ready; })}>Пропустить</ApplyButton>
    </div>}
    {melee && <div className="game-group" data-act="base:opportunity-attack">
      <MechanicRow kind="action" title="Провоцированная атака" art={singleWeapon ? weaponArt(c, singleWeapon) : "feature:base:opportunity-attack"}
        detail={reaction ?? (["fighter", "rogue"].includes(c.classes[0]?.classId) ? melee.name + " · один удар" : melee.name + " · враг покидает досягаемость")}
        price={{kind:"all",prices:[{kind:"reaction",text:""},{kind:"attack",bonus:melee.toHit.value}]}} muted={!!reaction}
        onInfo={trigger("opportunity-attack")} onTap={trigger("opportunity-attack")} />
    </div>}
  </>;
  const base = (["grapple", "shove", "ready"] as const).map(kind => <div key={kind} data-act={"base:" + kind}>
    <MechanicRow kind="action" title={special(kind).name} art={"feature:base:" + kind} onTap={trigger(kind)} onInfo={trigger(kind)}
      detail={kind === "ready" ? "Действие сейчас, реакция по событию" : "Вместо одной атаки · Атлетика"} />
  </div>);
  const dialog = <>
    {show && <MechanicCard kind="action" mode="choose" open title={show === "opportunity-attack" ? "Провоцированная атака" : special(show).name}
      art={"feature:base:" + show} onClose={close} className="play-special">
      <p>{special(show).desc[0]}</p>
      {show === "opportunity-attack" ? <Opportunity {...hero} shoot={shoot} /> :
        show === "ready" ? <ReadyForm {...hero} /> : <Contest {...hero} kind={show} />}
    </MechanicCard>}
    {release && <MechanicCard kind="action" mode="edit" open title="Реакция" onClose={() => setRelease(false)}
      footer={<ApplyButton type="button" onClick={() => {
        changeTurn(c, "Реакция освобождена", x => releaseAction(turnMut(x), "reaction"));
        setRelease(false);
      }}>Освободить</ApplyButton>}>
      <strong>{used}</strong>
      <p>Потраченные ресурсы сохранятся.</p>
    </MechanicCard>}
  </>;
  return { reactions, base, dialog };
}
