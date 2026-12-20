import { useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { criticalDice, add, dice, flat, formatDice, formatMod } from "../../rules/dice";
import { barbarian, warrior } from "../../rules/profiles/warrior";
import { barbarianEnd, barbarianStart, endRage, heavyArmor, natural, spikedArmor } from "../../rules/profiles/barbarian";
import { economyReason, markOnce, spendEconomy, turnMut, turnOf } from "../../rules/turn";
import { blockedTurn, healCharacter } from "../../rules/vitals";
import { useActInfo } from "../AbilityInfo";
import { GameRow } from "../GameRow";
import { Sheet as Modal, plural } from "../common";
import type { AttackProfile, HitContext, Shoot } from "../attackProfiles";
import { change, Target, type Hero } from "./WarriorControls";
import { StormAction, wildEffect, wildRoll } from "./barbarian.profile";

const reckless = "reckless-attack";
const ancestor = "ancestral-guardian-ancestral-protectors";
const beast = "path-of-the-beast-form-of-the-beast";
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
      onTap={() => change(c, card.name, x => { warrior(x).reckless = !state?.reckless; })} />
    {info.dialog}
  </div>;
}

function NamedEnemy({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [name, setName] = useState(value);
  return <Target label="Первый противник, по которому попали" value={name} set={v => { setName(v); onChange(v); }} />;
}
function Status({ c, sheet }: Hero) {
  const [panel, setPanel] = useState<"storm" | "target">();
  const [target, setTarget] = useState("");
  const info = useActInfo(c, sheet);
  const state = c.profiles?.warrior;
  const path = barbarian(c)?.subclassId;
  const rounds = Math.ceil((c.vitals?.rageSeconds ?? 60) / 6);
  const active = !!c.toggles.rage;
  const risk = state?.first && state.reckless;
  if (!active && !risk && !state?.ended) return null;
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
    <div className="game-group">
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
      {active && state?.ancestors && <GameRow title={"Древние защитники · " + state.ancestors}
        detail="До начала хода · атаки по другим с помехой, при попадании у них сопротивление"
        art={"feature:" + ancestor} onInfo={() => show(ancestor)} onTap={() => {
          setTarget(state.ancestors ?? ""); setPanel("target");
        }} />}
      {active && path === "path-of-wild-magic" && <GameRow title={state?.surge ? "Всплеск дикости · " + state.surge : "Бросить к8 · Всплеск дикости"}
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
    if (!turnOf(x).outsideTurn) state.first = true;
    state.attacked = true;
  },
  allow: card => !["zealot-divine-fury", "ancestral-guardian-ancestral-protectors"].includes(card.key),
  riders(ctx) {
    if (!firstSpirit(ctx)) return [];
    const card = actCards(ctx.c, ctx.sheet, actsFor(ctx.c)).find(k => k.key === ancestor);
    let name = "";
    return [{
      id: ancestor, art: "feature:" + ancestor, label: "Древние защитники", sub: "Первое попадание · указать цель",
      onInfo: card && (() => ctx.showInfo?.(card)),
      control: <NamedEnemy value={name} onChange={v => { name = v; }} />,
      apply: x => { warrior(x).ancestors = name.trim() || "Первая цель"; },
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
    const sheet = deriveForBite(x);
    if (x.hp.current <= sheet.hpMax.value / 2) {
      healCharacter(x, sheet, sheet.prof.value);
      markOnce(turnMut(x), "rage:bite");
    }
  },
} satisfies AttackProfile;
import { derive as deriveForBite } from "../../rules/derive";
