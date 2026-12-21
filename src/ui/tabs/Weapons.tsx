import { SystemSymbol } from "../library/SystemSymbol";
import { SystemMessage } from "../library/Notice";
import { CheckboxField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState } from "react";
import { aimed, attemptsLeft, canSkip, otherHandOptions, quoteAttempt, sunAttack } from "../../rules/attempt";
import type { Character } from "../../rules/character";
import type { AttackInfo, Sheet } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import { ammoFor } from "../../rules/itemGear";
import { turnMut, turnOf } from "../../rules/turn";
import { useStore } from "../../state/store";
import { ApplyButton, EconomyMark, MechanicRow, weaponEffects, type FactList } from "../library/Mechanics";
import { ammunitionArt } from "../library/ItemControls";
import { attackProfiles, profileWeapon } from "../attackProfiles";
import { ItemUse } from "./ItemUse";
import { damageLabel } from "../library/damage";
import { weaponArt, weaponBlock, withUndo, type WeaponInfo, type useWeaponAttack } from "./useWeaponAttack";

interface Props {
  c: Character;
  sheet: Sheet;
  onInfo: (a: WeaponInfo, reason?: string) => void;
  onItems?: () => void;
  weapons: ReturnType<typeof useWeaponAttack>;
}

export function AttackRow({ a, thrown, long, c, sheet, onInfo, weapons }: Props & { a: AttackInfo; thrown: boolean; long: boolean }) {
  const attack = profileWeapon(c, sheet, aimed(a, sheet, thrown));
  const turn = turnOf(c);
  const offer = quoteAttempt(turn, sheet, attack);
  const specialPool = "payment" in offer && offer.payment.from === "pool" &&
    offer.payment.label === "Шквал ударов" && c.classes.some(cl =>
      cl.classId === "monk" && (cl.subclassId === "mercy" || cl.subclassId === "drunken-master" && cl.level >= 17));
  const blocked = weaponBlock(c, a);
  const exhausted = !blocked && "error" in offer && !turn.outsideTurn &&
    (turn.attacks ?? 0) >= sheet.attacksPerAction && !attemptsLeft(turn, sheet.attacksPerAction);
  const why = exhausted ? "Атаки закончились" : blocked ?? ("error" in offer ? offer.error :
    specialPool ? "Выберите удар в серии «Шквал ударов»" : null);
  const reason = exhausted ? null : why;
  const ammo = ammoFor(c, a.uid);
  const hand = sheet.items.find(({ item }) => item.uid === a.uid)?.item;
  const concise = ["rogue", "fighter"].includes(c.classes[0]?.classId) && attack.melee && (attack.reach ?? 5) === 5 && attack.proficient && !hand?.offHand && !hand?.twoHanded;
  const range = attack.melee ? "Ближний бой, " + (attack.reach || 5) + "\u00a0фт" :
    (thrown ? "Метание, " : "") + attack.range;
  const desc: FactList = a.uid !== "unarmed" && !concise && [
    { kind: "range", text: range },
    "payment" in offer && offer.payment.from === "claws" && "дополнительный удар",
    long && { kind:"warning", text:"помеха" }, !a.proficient && { kind:"proficiency", text:"без владения" },
    hand?.offHand && { kind:"grip", text:"вторая рука" }, hand?.twoHanded && { kind:"grip", text:"две руки" },
    ammo && { kind: "uses", art: ammunitionArt(ammo), text: ammo.name + " × " + ammo.qty },
  ];
  const drill = () => onInfo(attack, why ?? undefined);
  const effects = weaponEffects(attack);
  return <div className="play-attack" data-attack={a.uid}>
    <MechanicRow kind="weapon" art={weaponArt(c, a)} title={a.name} label={[
      "Атака " + a.name, "к20 " + formatMod(attack.toHit.value),
      ...effects.map(effect => [effect.formula, effect.type && damageLabel(effect.type)].filter(Boolean).join(" ")),
      range, long && "помеха", !a.proficient && "без владения",
      ammo && ammo.name + " × " + ammo.qty, why,
    ].filter(Boolean).join(" · ")}
      effects={effects} detail={concise && { kind:"range", text:"5\u00a0фт" }}
      meta={desc} reason={reason} price={{ kind:"attack", bonus:attack.toHit.value }}
      onTap={why ? drill : () => weapons.shoot(a, "attack", thrown, long)}
      onInfo={drill} infoLabel={"Об атаке · " + a.name}
      muted={!!why} />
    {hand && <ItemUse c={c} item={hand} />}
  </div>;
}

export function Weapons(props: Props & { hideUnarmed?: boolean; hideCounter?: boolean }) {
  const { c, sheet, weapons } = props;
  const [ranges, setRanges] = useState<Record<string, "melee" | "normal" | "long">>({});
  const t = turnOf(c);
  const max = sheet.attacksPerAction;
  const left = attemptsLeft(t, max);
  const skip = () => {
    if (c.pendingAttack) return weapons.resume();
    const st = useStore.getState();
    if (st.chars[c.id] !== c || !canSkip(turnOf(c), max)) return;
    st.update(c.id, x => { turnMut(x).attacks = max; });
    withUndo(c, "Действие Атака завершено");
  };
  const throws = sheet.attacks.filter(a => a.melee && a.ranged);
  const sun = sunAttack(sheet);
  const profiles = attackProfiles(c);
  const attacks = sun ? [...sheet.attacks, sun] : sheet.attacks.filter(a => !props.hideUnarmed || a.uid !== "unarmed");
  const other = otherHandOptions(c, sheet);
  const toggle = (uid: string, value: "melee" | "normal" | "long") => setRanges(old => ({ ...old, [uid]: value }));
  return <section id="combat-attacks" className="play-weapons" data-act="attack" tabIndex={-1} aria-label="Атаки">
    <h2 className="game-heading"><EconomyMark kind="action" /> Атаки
      {profiles.map(({ classId, Header }) => Header && <Header key={classId} c={c} sheet={sheet} />)}
      {!props.hideCounter && <SystemMessage as="span" liveOnly className="play-left" aria-live="polite">
        {Array.from({ length: max }, (_, i) => <span key={i} data-paid={i >= left} aria-hidden="true" />)}
        {left} из {max}
      </SystemMessage>}
    </h2>
    {profiles.map(({ classId, Before }) => Before && <Before key={classId} c={c} sheet={sheet} shoot={weapons.shoot} />)}
    <div className="game-group">
      {attacks.map(a => <AttackRow key={a.uid} {...props} a={a}
        thrown={!!(a.melee && a.ranged && ranges[a.uid] && ranges[a.uid] !== "melee")}
        long={ranges[a.uid] === "long"} />)}
      {c.inventory.filter(i => i.equipped && i.magicId === "wand-of-magic-missiles" && !sheet.attacks.some(a => a.uid === i.uid))
        .map(i => <ItemUse c={c} item={i} key={i.uid} />)}
    </div>
    {profiles.map(({ classId, After }) => After && <After key={classId} c={c} sheet={sheet} shoot={weapons.shoot} />)}
    {other.length > 0 && <div className="game-group play-hand">
      {other.map(a => {
        const quote = quoteAttempt(t, sheet, a, "offhand");
        const why = weaponBlock(c, a) ?? ("error" in quote ? quote.error : null);
        const thrown = !!(a.ranged && ranges[a.uid] && ranges[a.uid] !== "melee");
        const attack = profileWeapon(c, sheet, aimed(a, sheet, thrown));
        return <MechanicRow kind="weapon" key={a.uid} title={"Вторая рука · " + a.name} art={weaponArt(c, a)}
          reason={why} effects={weaponEffects(attack)}
          price={{kind:"all", prices:[{kind:"bonus",text:""},{kind:"attack",bonus:attack.toHit.value}]}}
          onInfo={() => props.onInfo({ ...attack, offhand:true }, why ?? undefined)} onTap={() => weapons.shoot(a, "offhand", thrown, ranges[a.uid] === "long")} />;
      })}
    </div>}
    <div className="play-modes">
      {throws.map(a => {
        const name = sheet.items.find(x => x.item.uid === a.uid)?.base?.name.toLowerCase() ?? a.name;
        const active = !!ranges[a.uid] && ranges[a.uid] !== "melee";
        return <Button key={a.uid} variant="ghost" type="button" pressed={active}
          onClick={() => toggle(a.uid, active ? "melee" : "normal")}>
          {active ? <SystemSymbol id="system:sword" size={17}/> : <SystemSymbol id="system:arrow-up-right" size={17}/>}
          {active ? "Ближний бой" : "Метнуть " + name}
        </Button>;
      })}
      {canSkip(t, max) && <ApplyButton intent="secondary" onClick={skip}>
        {left === 1 ? `Пропустить ${max}-ю атаку` : "Завершить Атаку"}
      </ApplyButton>}
      {sheet.attacks.every(a => a.uid === "unarmed") && props.onItems &&
        <Button type="button" variant="ghost" onClick={props.onItems}>Экипировать оружие <SystemSymbol id="system:more"/></Button>}
    </div>
    {sheet.attacks.filter(a => a.ranged?.long && (!a.melee || ranges[a.uid] === "normal" || ranges[a.uid] === "long")).map(a =>
      <label key={a.uid} className="play-long"><CheckboxField checked={ranges[a.uid] === "long"}
        onChange={e => toggle(a.uid, e.target.checked ? "long" : "normal")} />
        {a.name} · {a.ranged!.normal + 1}–{a.ranged!.long} фт, помеха
      </label>)}
  </section>;
}
