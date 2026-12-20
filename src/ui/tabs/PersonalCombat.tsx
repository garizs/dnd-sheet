import { useState } from "react";
import type { Character } from "../../rules/character";
import { attemptsLeft, sunAttack } from "../../rules/attempt";
import { DivineGroups } from "../profiles/cleric";
import { BeastActions } from "../profiles/druid";
import type { AttackInfo, Sheet } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import { primaryResource } from "../../rules/resources";
import { turnOf } from "../../rules/turn";
import { undoChanges } from "../../rules/undo";
import { useStore } from "../../state/store";
import { CombatActions } from "../Acts";
import { RogueStatus } from "../RogueStatus";
import { Effects } from "../Effects";
import { attackProfiles, WeaponShoot } from "../attackProfiles";
import { ResourceBar, ResourcePanel } from "../Resources";
import { Vitals } from "../Vitals";
import { Sheet as Modal, plural, useExplain } from "../common";
import { BattleSpells, MagicStats } from "./BattleSpells";
import { ItemInfo } from "./ItemsTab";
import { TurnBar, useSpecialActions } from "./TurnBar";
import { AttackRow, WeaponDice, Weapons } from "./Weapons";
import { useWeaponAttack, weaponArt } from "./useWeaponAttack";

type Hero = { c: Character; sheet: Sheet };

function CombatStats({ c, sheet }: Hero) {
  const { setExplain, node } = useExplain();
  const [panel, setPanel] = useState(false);
  const st = useStore(s => s.update);
  return <section id="combat-stats" tabIndex={-1}>
    <h2 className="game-heading">Показатели в бою</h2>
    <div className="game-group play-stats">
      {sheet.dcs.map((d, i) => <button key={i} type="button"
        onClick={() => setExplain({ title: d.name, calc: d.calc })}>
        <span>{d.name} <small>{d.source}</small></span> <b>Сл {d.calc.value}</b>
      </button>)}
      <button type="button" onClick={() => setExplain({ title: "Скорость", calc: sheet.speed })}>
        Скорость <b>{sheet.speed.value} фт</b>
      </button>
      <button type="button" aria-pressed={c.inspiration} onClick={() => st(c.id, x => { x.inspiration = !x.inspiration; })}>
        Вдохновение игрока <b>{c.inspiration ? "Есть" : "Нет"}</b>
      </button>
      {!!sheet.resources.length && <button type="button" onClick={() => setPanel(true)}>Все запасы <b>›</b></button>}
    </div>
    {node}
    {panel && <Modal open title="Запасы" onClose={() => setPanel(false)}><ResourcePanel c={c} sheet={sheet} /></Modal>}
  </section>;
}

/** The primary class sets the reading order. Each real group is mounted only
 * once, with stable keys so changing turn never resets a spell filter. */
function groupOrder(first: string, outside: boolean) {
  const order = first === "wizard" ? ["magic", "reaction", "weapon", "bonus"]
    : first === "paladin" ? ["weapon", "reaction", "action", "bonus", "magic"]
    : first === "bard" ? ["bonus", "reaction", "magic", "weapon"]
      : ["warlock", "sorcerer", "cleric", "druid"].includes(first) ? ["reaction", "magic", "bonus", "weapon"]
        : first === "barbarian" ? ["bonus", "weapon", "reaction", "magic"]
          : ["weapon", "bonus", "reaction", "magic"];
  return outside ? ["reaction", ...order.filter(group => group !== "reaction")] : order;
}

export function PersonalCombat({ c, sheet, onItems }: Hero & { onItems?: () => void }) {
  const [weaponInfo, setWeaponInfo] = useState<AttackInfo & { reason?: string }>();
  const [series, setSeries] = useState<{ before: Character; after: Character }>();
  const [spell, setSpell] = useState<string>();
  const [act, setAct] = useState<string>();
  const hero = { c, sheet };
  const weapons = useWeaponAttack(c, sheet, setWeaponInfo);
  const special = useSpecialActions({ ...hero, shoot: weapons.shoot });
  const t = turnOf(c);
  const first = c.classes[0]?.classId;
  const bard = first === "bard" && !t.outsideTurn;
  const main = primaryResource(sheet);
  const beast = !!c.vitals?.form;
  const divine = ["cleric", "druid"].includes(first);
  const simpleFighter = first === "fighter" && !main && !sheet.casting.length;
  const unarmed = !beast && (first === "rogue" || first === "fighter") && sheet.attacks.some(a => a.uid !== "unarmed") &&
    !c.classes.some(cl => cl.classId === "monk") && sheet.attacks.find(a => a.uid === "unarmed");
  const side = beast ? null : divine ? <MagicStats {...hero} /> :
    simpleFighter ? <button className="ghost" onClick={() => document.getElementById("combat-attacks")?.focus()}>
      Атаки · {attemptsLeft(t, sheet.attacksPerAction)} из {sheet.attacksPerAction}
    </button> : main ? <ResourceBar {...hero} id={main} compact /> :
    first === "rogue" ? <RogueStatus {...hero} /> : <MagicStats {...hero} />;
  const pending = c.pendingAttack;
  const form = t.revelation && sheet.traits.find(tr => tr.id === t.revelation?.form);
  const attack = (mode: "flurry" | "martial" | "sun") => {
    const punch = mode === "sun" ? sunAttack(sheet) : sheet.attacks.find(a => a.uid === "unarmed");
    if (!punch) return;
    weapons.shoot(punch);
    if (mode === "flurry" && !c.turn?.bonus) {
      const after = useStore.getState().chars[c.id];
      if (after?.turn?.bonus === "Шквал ударов") setSeries({ before: c, after });
    }
  };
  const undoFlurry = series && !pending && series.before.id === c.id && !t.outsideTurn &&
    JSON.stringify(t) === JSON.stringify(series.after.turn) && c.used.ki === series.after.used.ki ? () => {
      const st = useStore.getState();
      if (st.chars[c.id] === c) st.update(c.id, x => undoChanges(x, series.before, series.after), "Отмена · Шквал ударов");
      setSeries(undefined);
    } : undefined;
  const actions = { ...hero, onAttack: attack, pending: !!pending };
  const armed = { ...hero, weapons, onItems,
    onInfo: (a: AttackInfo, reason?: string) => setWeaponInfo({ ...a, reason }) };
  const bases = <>{unarmed && <AttackRow {...armed} a={unarmed} thrown={false} long={false} />}{special.base}</>;
  const closeSpell = () => setSpell(undefined);
  const reactions = <BattleSpells {...hero} group="reaction" openSpell={spell} onClose={closeSpell} />;
  const groups = {
    action: <section key="action" id="combat-abilities" tabIndex={-1}>
      <CombatActions group="action" show={first === "paladin" ? "class" : undefined} {...actions} baseActions={bases} />
    </section>,
    weapon: beast ? null : <Weapons key="weapon" {...armed} hideUnarmed={!!unarmed} hideCounter={simpleFighter} />,
    bonus: <div key="bonus" id="combat-bonus" tabIndex={-1}>
      {first === "bard" && <ResourceBar {...hero} id="bardic-inspiration" />}
      <CombatActions group="bonus" {...actions} />
    </div>,
    reaction: <section key="reaction" id="combat-reactions" className={bard ? "play-opportunity" : undefined} tabIndex={-1} aria-label="Реакции">
      {!bard && <h2 className="game-heading"><span className="play-diamond" aria-hidden>◆</span> Реакции</h2>}
      {first === "artificer" && reactions}
      <CombatActions group="reaction" {...actions} openKey={act} onClose={() => setAct(undefined)} />
      {first !== "artificer" && reactions}
      {beast ? <BeastActions {...hero} reaction /> : special.reactions}
    </section>,
    magic: <div key="magic" className="play-magic">
      <Effects {...hero} concentration onSpell={setSpell} />
      <BattleSpells {...hero} group="main" openSpell={spell} onClose={closeSpell} />
    </div>,
  };
  return <WeaponShoot.Provider value={weapons.shoot}><div className="personal-combat">
    <Vitals {...hero} side={side} onSpell={setSpell} onAct={setAct} />
    <TurnBar c={c} resume={weapons.resume} undoFlurry={undoFlurry} />
    <Effects {...hero} onSpell={setSpell} />
    {beast && <div id="combat-attacks" tabIndex={-1}><BeastActions {...hero} /></div>}
    <DivineGroups {...hero} />
    {attackProfiles(c).map(({ classId, Status }) => Status && <Status key={classId} {...hero} shoot={weapons.shoot} />)}
    {form && t.revelation && <div className="play-state">
      {form.name} · {t.revelation.rounds} {plural(t.revelation.rounds, ["раунд", "раунда", "раундов"])}
      {sheet.otherSpeeds.fly != null && " · Полёт " + sheet.otherSpeeds.fly + " фт"}
    </div>}
    {pending && <div className="play-pending">
      <button type="button" className="primary" onClick={weapons.resume}>
        {pending.damage ? "Продолжить бросок урона" : "Продолжить атаку · " + pending.last.total}
      </button>
      {!pending.damage && !sheet.attacks.some(a => a.uid === pending.uid) &&
        <button type="button" className="ghost" onClick={() => weapons.miss(pending.last.id)}>
          Промах
        </button>}
    </div>}
    {groupOrder(first, !!t.outsideTurn).map(group => groups[group as keyof typeof groups])}
    {first !== "paladin" ? groups.action : <CombatActions group="action" show="base" {...actions} baseActions={special.base} />}
    <CombatActions group="other" {...actions} />
    <CombatStats {...hero} />
    {weapons.dialog}
    {special.dialog}
    {weaponInfo && (!c.inventory.some(i => i.uid === weaponInfo.uid) ?
      <Modal open title={weaponInfo.name} art={weaponArt(c, weaponInfo)} onClose={() => setWeaponInfo(undefined)}>
        {weaponInfo.reason && <p className="warn-box">{weaponInfo.reason}</p>}
        <h3>На попадание · к20 {formatMod(weaponInfo.toHit.value)}</h3>
        {weaponInfo.toHit.parts.map((p, i) => <p key={i}>{p.label} <b>{formatMod(p.value)}</b></p>)}
        <h3>Урон</h3>
        <WeaponDice a={weaponInfo} />
        <p>{weaponInfo.damageParts.join(" ")}</p>
        {weaponInfo.notes.map((n, i) => <p key={i}>{n}</p>)}
      </Modal>
      : <ItemInfo {...hero} uid={weaponInfo.uid} reason={weaponInfo.reason} onClose={() => setWeaponInfo(undefined)} battle />)}
  </div></WeaponShoot.Provider>;
}
