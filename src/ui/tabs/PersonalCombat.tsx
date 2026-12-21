import { symbolText } from "../library/SystemSymbol";
import { Button } from "../library/Button";
import { useState } from "react";
import type { Character } from "../../rules/character";
import { attemptsLeft, sunAttack } from "../../rules/attempt";
import { DivineGroups } from "../profiles/cleric";
import { BeastActions } from "../profiles/druid";
import type { Sheet } from "../../rules/derive";
import { CalcParts } from "../library/Dice";
import { ApplyButton, EconomyMark, MechanicCard, MechanicRow, weaponEffects } from "../library/Mechanics";
import { PassiveScore } from "../library/StatScore";
import { primaryResource } from "../../rules/resources";
import { turnOf } from "../../rules/turn";
import { undoChanges } from "../../rules/undo";
import { useStore } from "../../state/store";
import { CombatActions } from "../Acts";
import { flashStockId, inventorReactions } from "../reactions";
import { RogueStatus } from "../RogueStatus";
import { Effects } from "../Effects";
import { attackProfiles, WeaponShoot } from "../attackProfiles";
import { ResourceBar, ResourcePanel } from "../Resources";
import { Vitals } from "../Vitals";
import { plural, useExplain } from "../common";
import { BattleSpells, MagicStats } from "./BattleSpells";
import { ItemInfo } from "./ItemsTab";
import { TurnBar, useSpecialActions } from "./TurnBar";
import { AttackRow, Weapons } from "./Weapons";
import { useWeaponAttack, weaponArt, type WeaponInfo } from "./useWeaponAttack";

type Hero = { c: Character; sheet: Sheet };

function CombatStats({ c, sheet }: Hero) {
  const { setExplain, node } = useExplain();
  const [panel, setPanel] = useState(false);
  const st = useStore(s => s.update);
  return <section id="combat-stats" tabIndex={-1}>
    <h2 className="game-heading">Показатели в бою</h2>
    <div className="game-group play-stats">
      {sheet.dcs.map((d, i) => {
        const owner = sheet.features.find(f => f.feature.name === d.source);
        const trait = sheet.traits.find(t => t.name === d.source);
        const art = owner ? "feature:" + owner.feature.id : trait ? "feature:trait:" + trait.id : "die:D20";
        return <MechanicRow key={i} kind="stat" title={d.name} art={art} source={d.source}
          detail={{ kind:"save", ability:"", dc:d.calc.value }} onTap={() => setExplain({ title: d.name, calc: d.calc })} />;
      })}
      <PassiveScore label="Скорость, фт" value={sheet.speed.value}
        onTap={() => setExplain({ title: "Скорость", calc: sheet.speed })} />
      <MechanicRow kind="choice" art="resource:inspiration" title="Вдохновение игрока" selected={c.inspiration}
        price={{ kind:"label", text:c.inspiration ? "Есть" : "Нет" }}
        onTap={() => st(c.id, x => { x.inspiration = !x.inspiration; })} />
      {!!sheet.resources.length && <Button type="button" className="play-stocks" onClick={() => setPanel(true)}>Все запасы <b>{symbolText("system:more")}</b></Button>}
    </div>
    {node}
    {panel && <MechanicCard kind="resource" mode="edit" open title="Запасы" onClose={() => setPanel(false)}><ResourcePanel c={c} sheet={sheet} /></MechanicCard>}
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

export function PersonalCombat({ c, sheet, onItems, onRefill }: Hero & {
  onItems?: () => void;
  onRefill?: (ammoId: string, weaponUid: string) => void;
}) {
  const [weaponInfo, setWeaponInfo] = useState<WeaponInfo>();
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
  const smith = first==="artificer" && c.classes[0].subclassId==="battle-smith";
  const unarmed = !beast && (first === "rogue" || first === "fighter" || smith) && sheet.attacks.some(a => a.uid !== "unarmed") &&
    !c.classes.some(cl => cl.classId === "monk") && sheet.attacks.find(a => a.uid === "unarmed");
  const side = beast ? null : divine ? <MagicStats {...hero} /> :
    simpleFighter ? <Button variant="ghost" onClick={() => document.getElementById("combat-attacks")?.focus()}>
      Атаки · {attemptsLeft(t, sheet.attacksPerAction)} из {sheet.attacksPerAction}
    </Button> : main ? <ResourceBar {...hero} id={main} compact /> :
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
    onInfo: (a: WeaponInfo, reason?: string) => setWeaponInfo({ ...a, reason }) };
  const bases = <>{unarmed && <AttackRow {...armed} a={unarmed} thrown={false} long={false} />}{special.base}</>;
  const closeSpell = () => setSpell(undefined);
  const priority = first==="artificer" ? inventorReactions : undefined;
  const reactionSpell = { ...hero, openSpell:spell, onClose:closeSpell };
  const reactionAct = { ...actions, openKey:act, onClose:()=>setAct(undefined) };
  const opportunity = beast ? <BeastActions {...hero} reaction /> : special.reactions;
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
      {!bard && <h2 className="game-heading"><EconomyMark kind="reaction" /> Реакции
        {priority && <> · {c.name}<ResourceBar {...hero} id={flashStockId} compact/></>}
      </h2>}
      {priority && <>
        <CombatActions group="reaction" {...reactionAct} reactionSet={priority.actions.first}/>
        <BattleSpells group="reaction" {...reactionSpell} reactionSet={priority.spells.first}/>
      </>}
      {attackProfiles(c).map(({classId,Reaction})=>Reaction && <Reaction key={classId} {...hero} shoot={weapons.shoot} />)}
      {priority && opportunity}
      <CombatActions group="reaction" {...reactionAct} reactionSet={priority?.actions.rest}/>
      <BattleSpells group="reaction" {...reactionSpell} reactionSet={priority?.spells.rest}/>
      {!priority && opportunity}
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
    {form && t.revelation && <MechanicRow kind="effect" className="play-state" art={"feature:trait:" + form.id}
      title={form.name + " · " + t.revelation.rounds + " " + plural(t.revelation.rounds, ["раунд", "раунда", "раундов"])}
      detail={sheet.otherSpeeds.fly != null && {kind:"speed",text:"Полёт " + sheet.otherSpeeds.fly + " фт"}} />}
    {pending && <div className="play-pending">
      <ApplyButton onClick={weapons.resume}>
        {pending.damage ? "Продолжить бросок урона" : "Продолжить атаку · " + pending.last.total}
      </ApplyButton>
      {!pending.damage && !sheet.attacks.some(a => a.uid === pending.uid) &&
        <ApplyButton intent="secondary" onClick={() => weapons.miss(pending.last.id)}>
          Промах
        </ApplyButton>}
    </div>}
    {groupOrder(first, !!t.outsideTurn).map(group => groups[group as keyof typeof groups])}
    {first !== "paladin" ? groups.action : <CombatActions group="action" show="base" {...actions} baseActions={special.base} />}
    <CombatActions group="other" {...actions} />
    <CombatStats {...hero} />
    {weapons.dialog}
    {special.dialog}
    {weaponInfo && (!c.inventory.some(i => i.uid === weaponInfo.uid) ?
      <MechanicCard open kind="weapon" mode={weaponInfo.reason ? "blocked" : "read"} title={weaponInfo.name}
        art={weaponArt(c, weaponInfo)} reason={weaponInfo.reason} onClose={() => setWeaponInfo(undefined)}
        effects={weaponEffects(weaponInfo)} detail={{ kind:"attack", bonus:weaponInfo.toHit.value }}>
        <CalcParts calc={weaponInfo.toHit} signed layout="paragraphs"/>
        <p>{weaponInfo.damageParts.join(" ")}</p>
        {weaponInfo.notes.map((n, i) => <p key={i}>{n}</p>)}
      </MechanicCard>
      : <ItemInfo {...hero} uid={weaponInfo.uid} offhand={weaponInfo.offhand} thrown={!weaponInfo.melee && !!weaponInfo.ranged}
        reason={weaponInfo.reason} onClose={() => setWeaponInfo(undefined)} onRefill={onRefill} battle />)}
  </div></WeaponShoot.Provider>;
}
