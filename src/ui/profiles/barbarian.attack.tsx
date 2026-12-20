import { useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { usePoints } from "../../rules/abilityUse";
import { derive } from "../../rules/derive";
import { criticalDice, add, dice, flat, formatDice, formatMod } from "../../rules/dice";
import { barbarian, warrior } from "../../rules/profiles/warrior";
import { barbarianEnd, barbarianStart, endRage, heavyArmor, natural, spikedArmor } from "../../rules/profiles/barbarian";
import { economyReason, markOnce, spendEconomy, turnMut, turnOf } from "../../rules/turn";
import { blockedTurn, healCharacter, replaceTemp } from "../../rules/vitals";
import { useActInfo } from "../AbilityInfo";
import { GameRow } from "../GameRow";
import { ResourcePrice } from "../Resources";
import { rollDamage } from "../roll";
import { Sheet as Modal, plural } from "../common";
import type { AttackProfile, HitContext, Shoot } from "../attackProfiles";
import { change, Target, type Hero } from "./WarriorControls";
import { OtherTurn } from "./rogue.attack";
import { RestoreSlot, StormAction, wildEffect, wildRoll } from "./barbarian.profile";

const reckless = "reckless-attack";
const ancestor = "ancestral-guardian-ancestral-protectors";
const beast = "path-of-the-beast-form-of-the-beast";
const soul = "path-of-the-beast-bestial-soul";
const infection = "path-of-the-beast-infectious-fury";
const ragingStorm = "storm-herald-raging-storm";
const spikes = "battlerager-armor";
const storm = "storm-herald-storm-aura";
const wild = "path-of-wild-magic-wild-surge";
const own = ({ c, payment }: HitContext) => !turnOf(c).outsideTurn && payment.from !== "reaction";
const able = ({ c }: Hero) => c.toggles.rage && !turnOf(c).outsideTurn;

function Before({ c, sheet }: Hero) {
  const info = useActInfo(c, sheet);
  const state = c.profiles?.warrior;
  const card = actCards(c, sheet, actsFor(c)).find(k => k.key === reckless);
  if (!card || turnOf(c).outsideTurn || (state?.first && state.reckless)) return null;
  const why = state?.first ? "Только перед первой атакой" : blockedTurn(c) || (c.pendingAttack ? "Завершите атаку" : null);
  return <div className="game-group" data-act={reckless}>
    <GameRow title="Безрассудная атака" selected={!!state?.reckless} art={"feature:" + reckless}
      detail={why || (state?.reckless ? "Выбрано · преимущество вблизи через СИЛ" : "По вам тоже с преимуществом")}
      onInfo={() => info.showInfo(card)} muted={!!why}
      onTap={why ? () => info.showInfo(card) : () => change(c, card.name, x => { warrior(x).reckless = !state?.reckless; })} />
    {info.dialog}
  </div>;
}

function NamedEnemy({ inputs }: Pick<HitContext, "inputs">) {
  const [name, setName] = useState(inputs.ancestor ?? "");
  return <Target label="Первый противник, по которому попали" value={name} set={v => { setName(v); inputs.ancestor = v; }} />;
}
const movement = { swim:"Плавание и дыхание под водой", climb:"Лазание по потолку", jump:"Прыжки · + Атлетика раз за ход" };
function BeastMovement({ c, sheet }: Hero) {
  const mode = c.profiles?.warrior?.movement;
  if (mode) return <GameRow title="Звериная душа" art={"feature:" + soul}
    detail={movement[mode] + (mode === "jump" ? "" : " · " + sheet.speed.value + " фт")} meta="До следующего отдыха" />;
  return <details className="aa-base"><summary>Звериная душа · выбрать после отдыха</summary>
    <div className="aa-form">{(Object.keys(movement) as (keyof typeof movement)[]).map(id =>
      <button className="secondary" key={id} onClick={() => change(c, "Звериная душа", x => { warrior(x).movement = id; })}>
        {movement[id]}</button>)}</div>
  </details>;
}

function WildChoice({ c, values }: { c: Hero["c"]; values: number[] }) {
  const duplicate = values[0] === values[1];
  if (values.length === 1) return <button type="button" className="secondary" onClick={() => wildRoll(c)}>
    Первая грань · {values[0]}. Ввести вторую к8</button>;
  const options = duplicate ? [1,2,3,4,5,6,7,8] : values;
  return <div className="aa-form">
    <b>Всплеск дикости · {values.join(" и ")}{duplicate && " · любой эффект"}</b>
    {options.map(n => <button className="secondary" type="button" key={n} onClick={() => change(c, "Всплеск дикости · " + n, x => {
      const state = warrior(x); state.surge = n; delete state.surgeChoice;
    })}>{n} · {wildEffect(n)}</button>)}
  </div>;
}

function Status({ c, sheet }: Hero) {
  const [panel, setPanel] = useState<"storm" | "target">();
  const [target, setTarget] = useState("");
  const info = useActInfo(c, sheet);
  const state = c.profiles?.warrior;
  const path = barbarian(c)?.subclassId;
  const level = barbarian(c)!.level;
  const moving = path === "path-of-the-beast" && level >= 6;
  const ward = path === "storm-herald" && level >= 6 && state?.terrain;
  const rounds = Math.ceil((c.vitals?.rageSeconds ?? 60) / 6);
  const active = !!c.toggles.rage;
  const hp = Math.max(1, sheet.mods.con);
  const abandon = (take: boolean) => change(c, "Полное безрассудство", x => {
    if (take) {
      replaceTemp(x, hp);
      warrior(x).abandon = hp;
    }
    delete warrior(x).abandonOffer;
  });
  const risk = state?.first && state.reckless;
  if (!active && !risk && !state?.ended && !moving && !ward && !state?.restoreLimit) return null;
  const why = economyReason(c, "bonus") || (c.pendingAttack ? "Завершите атаку" : null);
  const show = (key: string) => {
    const card = actCards(c, sheet, actsFor(c)).find(k => k.key === key);
    if (card) info.showInfo(card);
  };
  const shield = sheet.features.some(o => o.feature.id === "totem-warrior-totem-spirit-bear") ?
    "Сопротивление всему, кроме психического урона" : "Сопротивление дробящему, колющему и рубящему";
  const effect = state?.terrain === "sea" ? "Море" : state?.terrain === "desert" ? "Пустыня" : "Тундра";
  const close = () => setPanel(undefined);
  return <>
    {state?.restoreLimit && <RestoreSlot c={c} sheet={sheet} />}
    {active && c.turn?.outsideTurn && !c.classes.some(cl => cl.classId === "rogue" || cl.subclassId === "cavalier") &&
      <OtherTurn c={c} />}
    {moving && <BeastMovement c={c} sheet={sheet} />}
    <div className="game-group">
      {ward && <GameRow title={"Душа бури · " + effect} art="feature:storm-herald-storm-soul"
        detail={"Сопротивление " + (ward === "sea" ? "электричеству · плавание 30 фт, дыхание под водой" :
          ward === "desert" ? "огню и защита от жары" : "холоду и защита от сильного холода")}
        meta={active && level >= 10 ? "Также выбранным союзникам в ауре, 10 фт" : "Сохраняется вне ярости"}
        onInfo={() => show("storm-herald-storm-soul")} />}
      {active && state?.hunt && <GameRow title="Зов охоты" art="feature:path-of-the-beast-call-the-hunt"
        detail={state.hunt.join(", ")} meta="Каждому +1к6 к урону при попадании раз в ход, пока длится ярость"
        onInfo={() => show("path-of-the-beast-call-the-hunt")} />}
      {state?.infected && <div className="aa-form">
        <b>Заразная ярость · МДР против {8 + sheet.prof.value + sheet.mods.con}</b>
        <button className="secondary" onClick={() => change(c, "Спасбросок успешен", x => { delete warrior(x).infected; })}>Успех цели</button>
        <button className="secondary" onClick={() => change(c, "Провал · атака цели", x => { delete warrior(x).infected; })}>Провал · цель атакует за свою реакцию</button>
        <button className="secondary" onClick={() => rollDamage("Заразная ярость", dice(2, 12), {
          damageType:"psychic", art:"feature:" + infection, beforeRoll:() => change(c, "Заразная ярость", x => { delete warrior(x).infected; }),
        })}>Провал · 2к12 психического урона</button>
      </div>}
      {state?.ended && <GameRow title="Ярость завершена" art="feature:rage" detail={state.ended}
        onTap={() => change(c, "Ярость завершена", x => { delete warrior(x).ended; })} price="×" size={28} />}
      {active && <GameRow title={"Ярость · " + rounds + " " + plural(rounds, ["раунд", "раунда", "раундов"])}
        art="feature:rage" size={36}
        detail={heavyArmor(sheet) ? "Тяжёлый доспех · без базовых преимуществ" :
          "+" + sheet.rageDamage + " вблизи через СИЛ · преимущество на проверки и спасброски СИЛ"}
        meta={[heavyArmor(sheet) ? "" : shield, state?.attacked ? "Враг атакован" : "", state?.damaged ? "Получен урон" : "",
          state?.frenzy ? "Бешенство" : ""].filter(Boolean).join(" · ")} onInfo={() => show("rage")} />}
      {risk && <GameRow title="По вам с преимуществом" art={"feature:" + reckless} size={26}
        detail="До начала вашего следующего хода" onInfo={() => show(reckless)} />}
      {active && state?.abandonOffer && <div className="aa-form">
        <b>Полное безрассудство · до конца ярости</b>
        <button className="secondary" onClick={() => abandon(true)}>Взять {hp} временных хитов</button>
        <button className="ghost" onClick={() => abandon(false)}>{c.hp.temp ? "Оставить прежние · " + c.hp.temp : "Пропустить"}</button>
      </div>}
      {active && path === "battlerager" && level >= 14 && spikedArmor(c, sheet) && !blockedTurn(c) &&
        <GameRow title="Возмездие шипами" art="feature:battlerager-spiked-retribution"
          detail="Если враг в 5 фт попал вблизи, он получает 3 колющего урона" meta="Без траты реакции"
          onInfo={() => show("battlerager-spiked-retribution")} />}
      {active && state?.ancestors && <GameRow title={"Древние защитники · " + state.ancestors}
        detail="До начала хода · атаки по другим с помехой, при попадании у них сопротивление"
        art={"feature:" + ancestor} onInfo={() => show(ancestor)} onTap={() => {
          setTarget(state.ancestors ?? ""); setPanel("target");
        }} />}
      {active && state?.surgeChoice && <WildChoice c={c} values={state.surgeChoice} />}
      {active && path === "path-of-wild-magic" && !state?.surgeChoice && <GameRow title={state?.surge ? "Всплеск дикости · " + state.surge : "Бросить к8 · Всплеск дикости"}
        detail={state?.surge && wildEffect(state.surge)} art={"feature:" + wild}
        onInfo={() => show(wild)} onTap={() => state?.surge ? show(wild) : wildRoll(c)} />}
      {active && path === "storm-herald" && state?.terrain && <GameRow title={"Аура бури · " + effect}
        art={"feature:" + storm} detail={state?.tempest ? "При входе в ярость" : why || "10 фт"}
        muted={!state?.tempest && !!why} price={state?.tempest ? undefined : "▲"} onInfo={() => show(storm)} onTap={() => setPanel("storm")} />}
      {active && <button type="button" className="ghost" disabled={!!why} onClick={() => change(c, "Завершить ярость", x => {
        spendEconomy(turnMut(x), "bonus", "Завершить ярость");
        endRage(x, "stop");
      })}>▲ Завершить ярость{why && " · " + why}</button>}
    </div>
    {panel === "target" && <Modal open title="Древние защитники" onClose={close} art={"feature:" + ancestor}
      footer={<button className="primary" disabled={!target.trim()} onClick={() => {
        change(c, "Древние защитники", x => { warrior(x).ancestors = target.trim(); }); close();
      }}>Сохранить цель</button>}>
      <Target value={target} set={setTarget} />
    </Modal>}
    {panel === "storm" && <StormAction c={c} sheet={sheet} onClose={close} />}
    {info.dialog}
  </>;
}

function After({ c, sheet, shoot }: Hero & { shoot: Shoot }) {
  const state = c.profiles?.warrior;
  const path = barbarian(c)?.subclassId;
  if (!able({ c, sheet })) return null;
  const spiked = path === "battlerager";
  if (!spiked && !state?.furious) return null;
  const attacks = spiked ? [natural(sheet, "spikes")] : sheet.attacks.filter(a => a.melee);
  const why = economyReason(c, "bonus") || (spiked && !spikedArmor(c, sheet) ? "Наденьте шипованный доспех" : undefined);
  return <div className="game-group">{attacks.map(a =>
    <GameRow title={spiked ? a.name : "Бешенство · " + a.name} key={a.uid} art={"feature:" + (spiked ? spikes : "frenzy")}
      detail={why || formatDice(a.damage) + (spiked ? " колющего" : "") + " · " + (a.reach || 5) + " фт"}
      muted={!!why} price={"▲ " + formatMod(a.toHit.value)} onTap={why ? undefined : () => shoot(a, "bonus", false, false, spiked ? a.name : "Бешенство")} />)}
  </div>;
}

function firstSpirit({ c, payment }: HitContext) {
  return c.toggles.rage && barbarian(c)?.subclassId === "ancestral-guardian" &&
    !c.turn?.outsideTurn && payment.from !== "reaction" && !c.profiles?.warrior?.ancestors;
}
export default {
  classId: "barbarian",
  Status, Before, After,
  start: barbarianStart, end: barbarianEnd,
  art: (_c, a) => a.uid === "rage:spikes" ? "feature:" + spikes : a.uid.startsWith("rage:") ? "feature:" + beast : undefined,
  extraWeapon: (c, s, uid) => uid === "rage:spikes" && c.toggles.rage && spikedArmor(c, s) ? natural(s, "spikes") : undefined,
  bonusLabel({ c, sheet, a }) {
    if (!able({ c, sheet }) || !a.melee) return;
    if (a.uid === "rage:spikes" && barbarian(c)?.subclassId === "battlerager" && spikedArmor(c, sheet)) return a.name;
    if (c.profiles?.warrior?.furious) return "Бешенство";
  },
  advantage: ctx => own(ctx) && ctx.c.profiles?.warrior?.reckless && ctx.a.melee && ctx.a.ability === "str" ? "Безрассудная атака" : undefined,
  attempt(x) {
    const state = warrior(x);
    if (!turnOf(x).outsideTurn) {
      const cl = barbarian(x)!;
      if (x.toggles.rage && !state.first && state.reckless && cl.subclassId === "battlerager" && cl.level >= 6)
        state.abandonOffer = true;
      state.first = true;
    }
    state.attacked = true;
  },
  allow: card => !["zealot-divine-fury", ancestor, infection, ragingStorm].includes(card.key),
  riders(ctx) {
    const { c, sheet, a } = ctx;
    const dc = 8 + sheet.mods.con + sheet.prof.value;
    if (c.toggles.rage && a.uid.startsWith("rage:") && c.profiles?.warrior?.beast) {
      const resource = sheet.resources.find(r => r.id === infection);
      if (!resource) return [];
      const card = actCards(c, sheet, actsFor(c)).find(k => k.key === infection);
      const why = c.profiles.warrior.infected ? "Решите исход предыдущей Заразной ярости" :
        resource.used >= resource.max ? "До продолжительного отдыха" : undefined;
      return [{
        id: infection, art: "feature:" + infection, label: "Заразная ярость", sub: "МДР цели против " + dc,
        disabled: !!why, price:<ResourcePrice id={infection} />, reason: why,
        onInfo: card && (() => ctx.showInfo?.(card)),
        apply(x, d) {
          if (!x.toggles.rage || x.profiles?.warrior?.infected || !usePoints(x, sheet, infection, 1)) return "Заразная ярость недоступна";
          d.note += "\nЗаразная ярость · МДР против " + dc + ". При провале цель атакует за реакцию или получает 2к12 психического урона.";
          warrior(x).infected = true;
        },
      }];
    }
    if (c.toggles.rage && c.profiles?.warrior?.terrain === "sea" && barbarian(c)!.level >= 14) {
      const why = economyReason(c,"reaction");
      const card = actCards(c, sheet, actsFor(c)).find(k => k.id === ragingStorm + "#1");
      return [{
        id:ragingStorm, label:"Неистовство бури · море", art:"feature:" + ragingStorm + "#1",
        sub:"Цель в ауре, 10 фт · СИЛ против " + dc, price:"◆", reason:why ?? undefined, disabled:!!why,
        onInfo:card && (() => ctx.showInfo?.(card)),
        apply(x,d) {
          if (!x.toggles.rage || economyReason(x,"reaction")) return "Неистовство бури недоступно";
          spendEconomy(turnMut(x),"reaction","Неистовство бури");
          d.note += "\nНеистовство бури · СИЛ против " + dc + ". При провале цель сбита с ног.";
        },
      }];
    }
    if (!firstSpirit(ctx)) return [];
    const card = actCards(ctx.c, ctx.sheet, actsFor(ctx.c)).find(k => k.key === ancestor);
    const { inputs } = ctx;
    return [{
      id: ancestor, art: "feature:" + ancestor, label: "Древние защитники", sub: "Первое попадание · указать цель",
      onInfo: card && (() => ctx.showInfo?.(card)),
      control: <NamedEnemy inputs={inputs} />,
      apply: x => { warrior(x).ancestors = inputs.ancestor?.trim() || "Первая цель"; },
    }];
  },
  hit(x, d, ctx) {
    if (!x.toggles.rage || !own(ctx)) return;
    const path = barbarian(x)!;
    const state = warrior(x);
    if (firstSpirit(ctx)) {
      state.ancestors ??= "Первая цель";
      d.note += "\nДревние защитники · " + state.ancestors + " · до начала следующего хода";
    }
    if (path.subclassId === "zealot" && !turnOf(x).once?.["zealot-divine-fury"] && ctx.a.uid !== "sun-soul-radiant-sun-bolt") {
      const type = state.divine ?? "radiant";
      const label = type === "radiant" ? "Излучение" : "Некротическая энергия";
      const expr = add(dice(1, 6), flat(Math.floor(path.level / 2)));
      d.extra.push({ expr, type, label });
      d.note += "\nБожественный гнев · +" + formatDice(criticalDice(expr, d.crit)) + " · " + label;
      markOnce(turnMut(x), "zealot-divine-fury");
    }
  },
  damage(x, pending, result) {
    if (pending.uid !== "rage:bite" || result.total <= 0 || x.turn?.once?.["rage:bite"]) return;
    const sheet = derive(x);
    if (x.hp.current <= sheet.hpMax.value / 2) {
      healCharacter(x, sheet, sheet.prof.value);
      markOnce(turnMut(x), "rage:bite");
    }
  },
} satisfies AttackProfile;
