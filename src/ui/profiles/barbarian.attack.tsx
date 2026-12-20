import { TextField } from "../library/Fields";
import { ECO_ICON } from "../library/Economy";
import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { usePoints } from "../../rules/abilityUse";
import { derive } from "../../rules/derive";
import { criticalDice, add, dice, flat, formatDice } from "../../rules/dice";
import { barbarian, warrior } from "../../rules/profiles/warrior";
import { barbarianEnd, barbarianStart, endRage, heavyArmor, natural, spikedArmor } from "../../rules/profiles/barbarian";
import { economyReason, markOnce, spendEconomy, turnMut, turnOf } from "../../rules/turn";
import { blockedTurn, healCharacter, replaceTemp } from "../../rules/vitals";
import { useActInfo } from "../AbilityInfo";
import { ApplyButton, EffectsPreview, MechanicCard, MechanicRow, MechanicSummary, weaponEffects, type Fact } from "../library/Mechanics";
import { rollDamage } from "../roll";
import { plural } from "../common";
import type { AttackProfile, HitContext, Shoot } from "../attackProfiles";
import { change, type Hero } from "./WarriorControls";
import { OtherTurn } from "./rogue.attack";
import { beastArt, RestoreSlot, StormAction, stormVariant, wildEffect, wildRoll } from "./barbarian.profile";

const reckless = "reckless-attack";
const ancestor = "ancestral-guardian-ancestral-protectors";
const soul = "path-of-the-beast-bestial-soul";
const infection = "path-of-the-beast-infectious-fury";
const ragingStorm = "storm-herald-raging-storm";
const spikes = "battlerager-armor";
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
    <MechanicRow kind="choice" title="Безрассудная атака" selected={!!state?.reckless} art={"feature:" + reckless}
      reason={why} detail={!why && (state?.reckless ? "Выбрано · преимущество вблизи через СИЛ" : "По вам тоже с преимуществом")}
      onInfo={() => info.showInfo(card)} muted={!!why}
      onTap={why ? () => info.showInfo(card) : () => change(c, card.name, x => { warrior(x).reckless = !state?.reckless; })} />
    {info.dialog}
  </div>;
}

function NamedEnemy({ inputs }: Pick<HitContext, "inputs">) {
  const [name, setName] = useState(inputs.ancestor ?? "");
  return <TextField maxLength={80} label="Первый противник, по которому попали" value={name} onValueChange={v => { setName(v); inputs.ancestor = v; }}/>;
}
const movement = { swim:"Плавание и дыхание под водой", climb:"Лазание по потолку", jump:"Прыжки · + Атлетика раз за ход" };
function BeastMovement({ c, sheet }: Hero) {
  const mode = c.profiles?.warrior?.movement;
  if (mode) return <MechanicRow kind="feature" title="Звериная душа" art={"feature:" + soul}
    detail={movement[mode] + (mode === "jump" ? "" : " · " + sheet.speed.value + " фт")} meta="До следующего отдыха" />;
  return <Disclosure className="aa-base"><DisclosureSummary>Звериная душа · выбрать после отдыха</DisclosureSummary>
    <div className="aa-form">{(Object.keys(movement) as (keyof typeof movement)[]).map(id =>
      <ApplyButton intent="secondary" key={id} onClick={() => change(c, "Звериная душа", x => { warrior(x).movement = id; })}>
        {movement[id]}</ApplyButton>)}</div>
  </Disclosure>;
}

function WildChoice({ c, values }: { c: Hero["c"]; values: number[] }) {
  const duplicate = values[0] === values[1];
  if (values.length === 1) return <ApplyButton intent="secondary" onClick={() => wildRoll(c)}>
    Первая грань · {values[0]}. Ввести вторую к8</ApplyButton>;
  const options = duplicate ? [1,2,3,4,5,6,7,8] : values;
  return <div className="aa-form">
    <b>Всплеск дикости · {values.join(" и ")}{duplicate && " · любой эффект"}</b>
    {options.map(n => <ApplyButton intent="secondary" type="button" key={n} onClick={() => change(c, "Всплеск дикости · " + n, x => {
      const state = warrior(x); state.surge = n; delete state.surgeChoice;
    })}>{n} · {wildEffect(n)}</ApplyButton>)}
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
    const card = actCards(c, sheet, actsFor(c)).find(k => k.key === key || k.id === key);
    if (card) info.showInfo(card);
  };
  const shield:Fact[] = heavyArmor(sheet) ? [] :
    sheet.features.some(o => o.feature.id === "totem-warrior-totem-spirit-bear") ?
      ["Сопротивление всему, кроме", { kind:"damageType", type:"psychic", text:"психического урона" }] :
      ["Сопротивление", { kind:"damageType", type:"bludgeoning", text:"дробящему" },
        { kind:"damageType", type:"piercing", text:"колющему" }, { kind:"damageType", type:"slashing", text:"рубящему" }];
  const effect = state?.terrain === "sea" ? "Море" : state?.terrain === "desert" ? "Пустыня" : "Тундра";
  const storm = state?.terrain && stormVariant(state.terrain);
  const close = () => setPanel(undefined);
  return <>
    {state?.restoreLimit && <RestoreSlot c={c} sheet={sheet} />}
    {active && c.turn?.outsideTurn && !c.classes.some(cl => cl.classId === "rogue" || cl.subclassId === "cavalier") &&
      <OtherTurn c={c} />}
    {moving && <BeastMovement c={c} sheet={sheet} />}
    <div className="game-group">
      {ward && <MechanicRow kind="effect" title={"Душа бури · " + effect} art="feature:storm-herald-storm-soul"
        detail={[{kind:"damageType", type:ward === "sea" ? "lightning" : ward === "desert" ? "fire" : "cold",
          text:"Сопротивление " + (ward === "sea" ? "электричеству" : ward === "desert" ? "огню" : "холоду") },
          ward === "sea" ? "Плавание 30 фт, дыхание под водой" : ward === "desert" ? "Защита от жары" : "Защита от сильного холода"]}
        meta={active && level >= 10 ? "Также выбранным союзникам в ауре, 10 фт" : "Сохраняется вне ярости"}
        onInfo={() => show("storm-herald-storm-soul")} />}
      {active && state?.hunt && <MechanicRow kind="effect" title="Зов охоты" art="feature:path-of-the-beast-call-the-hunt"
        detail={{kind:"target",text:state.hunt.join(", ")}} effects={[{kind:"damage",formula:"1к6",conditional:true}]}
        meta="Каждому при попадании раз в ход, пока длится ярость"
        onInfo={() => show("path-of-the-beast-call-the-hunt")} />}
      {state?.infected && <div className="aa-form">
        <MechanicSummary detail={["Заразная ярость", {kind:"save", ability:"МДР", dc:8 + sheet.prof.value + sheet.mods.con}]} />
        <ApplyButton intent="secondary" onClick={() => change(c, "Спасбросок успешен", x => { delete warrior(x).infected; })}>Успех цели</ApplyButton>
        <ApplyButton intent="secondary" onClick={() => change(c, "Провал · атака цели", x => { delete warrior(x).infected; })}>Провал · цель атакует за свою реакцию</ApplyButton>
        <ApplyButton intent="secondary" aria-label="Провал · 2к12 психического урона" onClick={() => rollDamage("Заразная ярость", dice(2, 12), {
          damageType:"psychic", art:"feature:" + infection, beforeRoll:() => change(c, "Заразная ярость", x => { delete warrior(x).infected; }),
        })}>Провал · <EffectsPreview parts={[{kind:"damage",type:"psychic",formula:formatDice(dice(2,12))}]} /></ApplyButton>
      </div>}
      {state?.ended && <MechanicRow kind="effect" title="Ярость завершена" art="feature:rage" detail={state.ended}
        onTap={() => change(c, "Ярость завершена", x => { delete warrior(x).ended; })} price="×" size={28} />}
      {active && <MechanicRow kind="effect" title={"Ярость · " + rounds + " " + plural(rounds, ["раунд", "раунда", "раундов"])}
        art="feature:rage" size={36}
        detail={heavyArmor(sheet) ? "Тяжёлый доспех · без базовых преимуществ" :
          "+" + sheet.rageDamage + " вблизи через СИЛ · преимущество на проверки и спасброски СИЛ"}
        meta={[...shield, state?.attacked && "Враг атакован", state?.damaged && "Получен урон",
          state?.frenzy && "Бешенство"]} onInfo={() => show("rage")} />}
      {risk && <MechanicRow kind="effect" title="По вам с преимуществом" art={"feature:" + reckless} size={26}
        detail="До начала вашего следующего хода" onInfo={() => show(reckless)} />}
      {active && state?.abandonOffer && <div className="aa-form">
        <b>Полное безрассудство · до конца ярости</b>
        <ApplyButton intent="secondary" onClick={() => abandon(true)}>Взять {hp} временных хитов</ApplyButton>
        <ApplyButton intent="secondary" onClick={() => abandon(false)}>{c.hp.temp ? "Оставить прежние · " + c.hp.temp : "Пропустить"}</ApplyButton>
      </div>}
      {active && path === "battlerager" && level >= 14 && spikedArmor(c, sheet) && !blockedTurn(c) &&
        <MechanicRow kind="effect" title="Возмездие шипами" art="feature:battlerager-spiked-retribution"
          detail="Если враг в 5 фт попал вблизи" effects={[{kind:"damage",type:"piercing",formula:"3",conditional:true}]} meta="Без траты реакции"
          onInfo={() => show("battlerager-spiked-retribution")} />}
      {active && state?.ancestors && <MechanicRow kind="effect" title={"Древние защитники · " + state.ancestors}
        detail="До начала хода · атаки по другим с помехой, при попадании у них сопротивление"
        art={"feature:" + ancestor} onInfo={() => show(ancestor)} onTap={() => {
          setTarget(state.ancestors ?? ""); setPanel("target");
        }} />}
      {active && state?.surgeChoice && <WildChoice c={c} values={state.surgeChoice} />}
      {active && path === "path-of-wild-magic" && !state?.surgeChoice && <MechanicRow kind="effect" title={state?.surge ? "Всплеск дикости · " + state.surge : "Бросить к8 · Всплеск дикости"}
        detail={state?.surge && wildEffect(state.surge)} art={"feature:" + wild}
        onInfo={() => show(wild)} onTap={() => state?.surge ? show(wild) : wildRoll(c)} />}
      {active && path === "storm-herald" && storm && <MechanicRow kind="ability" title={"Аура бури · " + effect}
        art={"feature:" + storm} detail={state?.tempest ? "При входе в ярость" : {kind:"range",text:"10 фт"}}
        reason={state?.tempest ? null : why} price={state?.tempest ? undefined : {kind:"bonus",text:""}} onInfo={() => show(storm)} onTap={() => setPanel("storm")} />}
      {active && <div className="aa-form">
        <ApplyButton intent="secondary" reason={why} aria-label={`${ECO_ICON.bonus} Завершить ярость`} onClick={() => change(c, "Завершить ярость", x => {
          spendEconomy(turnMut(x), "bonus", "Завершить ярость");
          endRage(x, "stop");
        })} price={{kind:"bonus",text:""}}>Завершить ярость</ApplyButton>
      </div>}
    </div>
    {panel === "target" && <MechanicCard kind="effect" mode="edit" open title="Древние защитники" onClose={close} art={"feature:" + ancestor}
      footer={<ApplyButton disabled={!target.trim()} onClick={() => {
        change(c, "Древние защитники", x => { warrior(x).ancestors = target.trim(); }); close();
      }}>Сохранить цель</ApplyButton>}>
      <TextField label="Цель" maxLength={80} value={target} onValueChange={setTarget}/>
    </MechanicCard>}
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
    <MechanicRow kind="weapon" title={spiked ? a.name : "Бешенство · " + a.name} key={a.uid} art={"feature:" + (spiked ? spikes : "frenzy")}
      detail={{kind:"range", text:(a.reach || 5) + "\u00a0фт"}} effects={weaponEffects(a)}
      reason={why} price={{kind:"all", prices:[{kind:"bonus",text:""},{kind:"attack",bonus:a.toHit.value}]}} onTap={why ? undefined : () => shoot(a, "bonus", false, false, spiked ? a.name : "Бешенство")} />)}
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
  art: (_c, a) => a.uid === "rage:spikes" ? "feature:" + spikes :
    a.uid === "rage:bite" ? beastArt("bite") : a.uid === "rage:tail" ? beastArt("tail") :
    a.uid === "rage:claws" ? beastArt("claws") : undefined,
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
        id: infection, art: "feature:" + infection, label: "Заразная ярость", detail:{kind:"save",ability:"МДР",dc},
        disabled: !!why, price:{kind:"resource", id:infection,c,sheet}, reason: why,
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
        detail:[{kind:"range",text:"Цель в ауре, 10 фт"},{kind:"save",ability:"СИЛ",dc}], price:{kind:"reaction",text:""}, reason:why ?? undefined, disabled:!!why,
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
      id: ancestor, art: "feature:" + ancestor, label: "Древние защитники", detail:"Первое попадание · указать цель",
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
