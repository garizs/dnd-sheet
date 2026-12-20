import { useState } from "react";
import { IconArrowUpRight, IconSword } from "@tabler/icons-react";
import { damageTypeById } from "../../data/catalog";
import { dieArt } from "../../data/art";
import { aimed, attemptsLeft, canSkip, otherHandOptions, quoteAttempt, sunAttack } from "../../rules/attempt";
import type { Character } from "../../rules/character";
import type { AttackInfo, Sheet } from "../../rules/derive";
import { formatDice, formatMod } from "../../rules/dice";
import { ammoFor } from "../../rules/itemGear";
import { turnMut, turnOf } from "../../rules/turn";
import { useStore } from "../../state/store";
import { Art } from "../Art";
import { damageColor } from "../DamageType";
import { GameRow } from "../GameRow";
import { attackProfiles, profileWeapon } from "../attackProfiles";
import { ItemUse } from "./ItemUse";
import { guaranteed } from "./attackDamage";
import { weaponArt, weaponBlock, withUndo, type useWeaponAttack } from "./useWeaponAttack";

interface Props {
  c: Character;
  sheet: Sheet;
  onInfo: (a: AttackInfo, reason?: string) => void;
  onItems?: () => void;
  weapons: ReturnType<typeof useWeaponAttack>;
}

const abbreviations: Record<string, string> = {
  piercing: "кол.", bludgeoning: "дроб.", slashing: "руб.", psychic: "псих.",
  necrotic: "некрот.", radiant: "излуч.", lightning: "электр.", force: "сил.",
};

function Damage({ type, text, compact }: { type: string | null; text: string; compact: boolean }) {
  const title = type && damageTypeById[type]?.name;
  if (!type || !title) return <span>{text} {type}</span>;
  const die = Number(text.match(/[кd](\d+)/i)?.[1]);
  const art = die && dieArt(die, type);
  return <span className="play-type" data-damage-type={type} style={{ color: damageColor(type) }} title={title}>
    {!!art && <Art art={art} size={17} />}
    <b>{text}</b><Art art={"damage:" + type} size={16} />
    <span className="play-type-label" aria-label={title}>{compact ? abbreviations[type] || title : title}</span>
  </span>;
}

export function WeaponDice({ a }: { a: AttackInfo }) {
  const extra = a.extra.filter(guaranteed);
  return <span className="play-damage">
    <Damage type={a.damageType} text={formatDice(a.damage)} compact={!!extra.length} />
    {extra.map((e, i) => <Damage key={i} type={e.type} text={"+" + e.dice} compact />)}
  </span>;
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
  const desc = a.uid !== "unarmed" && !concise && <>
    {attack.melee ? <IconSword size={15} aria-hidden /> : <IconArrowUpRight size={15} aria-hidden />}
    {attack.melee ? "Ближний бой, " + (a.reach || 5) + " фт" : (thrown ? "Метание, " : "") + attack.range}
    {"payment" in offer && offer.payment.from === "claws" && " · дополнительный удар"}
    {long && " · помеха"}{!a.proficient && " · без владения"}
    {hand?.offHand && " · вторая рука"}{hand?.twoHanded && " · две руки"}
    {ammo && " · " + ammo.name + " × " + ammo.qty}
  </>;
  const drill = () => onInfo(attack, why ?? undefined);
  return <div className="play-attack" data-attack={a.uid}>
    <GameRow art={weaponArt(c, a)} title={a.name} label={[
      "Атака " + a.name, "к20 " + formatMod(attack.toHit.value), formatDice(attack.damage),
      damageTypeById[attack.damageType ?? ""]?.name,
      ...attack.extra.filter(guaranteed).map(e => e.dice + " " + (damageTypeById[e.type]?.name ?? e.type)),
      why,
    ].filter(Boolean).join(" · ")}
      detail={<><WeaponDice a={attack} />{concise && " · 5\u00a0фт"}</>}
      meta={reason || desc ? <>{desc && <span className="play-range">{desc}</span>}{reason && <span className="play-reason">{reason}</span>}</> : undefined}
      price={<span className="play-hit"><Art art="die:D20" size={20} /><b>{formatMod(attack.toHit.value)}</b></span>}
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
    <h2 className="game-heading"><span className="play-dot" aria-hidden>●</span> Атаки
      {profiles.map(({ classId, Header }) => Header && <Header key={classId} c={c} sheet={sheet} />)}
      {!props.hideCounter && <span className="play-left" aria-live="polite">
        {Array.from({ length: max }, (_, i) => <span key={i} data-paid={i >= left} aria-hidden="true" />)}
        {left} из {max}
      </span>}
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
        return <GameRow key={a.uid} title={"Вторая рука · " + a.name} art={weaponArt(c, a)}
          detail={why || <WeaponDice a={a} />} muted={!!why} price={"▲ к20 " + formatMod(a.toHit.value)}
          onInfo={() => props.onInfo(a)} onTap={() => weapons.shoot(a, "offhand", thrown, ranges[a.uid] === "long")} />;
      })}
    </div>}
    <div className="play-modes">
      {throws.map(a => {
        const name = sheet.items.find(x => x.item.uid === a.uid)?.base?.name.toLowerCase() ?? a.name;
        const active = !!ranges[a.uid] && ranges[a.uid] !== "melee";
        return <button key={a.uid} className="ghost" type="button" aria-pressed={active}
          onClick={() => toggle(a.uid, active ? "melee" : "normal")}>
          {active ? <IconSword size={17} aria-hidden /> : <IconArrowUpRight size={17} aria-hidden />}
          {active ? "Ближний бой" : "Метнуть " + name}
        </button>;
      })}
      {canSkip(t, max) && <button type="button" className="ghost" onClick={skip}>
        {left === 1 ? `Пропустить ${max}-ю атаку` : "Завершить Атаку"}
      </button>}
      {sheet.attacks.every(a => a.uid === "unarmed") && props.onItems &&
        <button type="button" className="ghost" onClick={props.onItems}>Экипировать оружие ›</button>}
    </div>
    {sheet.attacks.filter(a => a.ranged?.long && (!a.melee || ranges[a.uid] === "normal" || ranges[a.uid] === "long")).map(a =>
      <label key={a.uid} className="play-long"><input type="checkbox" checked={ranges[a.uid] === "long"}
        onChange={e => toggle(a.uid, e.target.checked ? "long" : "normal")} />
        {a.name} · {a.ranged!.normal + 1}–{a.ranged!.long} фт, помеха
      </label>)}
  </section>;
}
