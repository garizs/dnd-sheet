import { symbolText } from "@garizs/dnd-ui/SystemSymbol";
import { useMemo, useState } from "react";
import { Button } from "@garizs/dnd-ui/Button";
import { NumericField } from "@garizs/dnd-ui/Fields";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { ApplyButton, Facts, MechanicCard, MechanicPrice, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { SlotPayment, slotPaymentPrice, useSlotChoice } from "@garizs/dnd-ui/SlotPayment";
import { cardArt } from "@garizs/dnd-ui/drawings";
import type { Fact, Price, TurnCost } from "@garizs/dnd-ui/model";
import { PassiveScore } from "@garizs/dnd-ui/StatScore";
import { Ask } from "../Ask";
import type { Actor, Command, Notice } from "@garizs/dnd-core/engine/world";
import type { Card } from "@garizs/dnd-core/engine/forecast";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { answer, decide, ownFight } from "../../table/personalFight";
import { slotOf } from "../../table/slotOf";
import { useStore } from "../../state/store";
import { PlayCard, type PlayInfo } from "../../table/PlayCard";
import { Effects } from "../Effects";
import { Vitals } from "../Vitals";
import { ResourcePanel } from "../Resources";
import { useExplain } from "../common";

type Hero = { c: Character; sheet: Sheet };
const caption: Partial<Record<Card["costs"][number]["kind"], string>> = { interaction: "Взаимодействие", item: "Предмет", feet: "Футы", hp: "Хиты", hitDice: "Кость хитов", pool: "Запас",
  legendary: "Легендарное действие", effect: "Эффект", exhaustion: "Истощение" };
const turn: Partial<Record<Card["costs"][number]["kind"], TurnCost>> = { attack: "action", action: "action", bonus: "bonus", reaction: "reaction" };
/** The part of a turn and the slot are drawn, the rest is named. A stock with the name of the card is not named twice. */
const price = (card: Card, slot?: Price): Price => ({ kind: "all", prices: [
  ...card.costs.flatMap((p): Price[] => turn[p.kind] ? [{ kind: turn[p.kind]!, text: "" }] : []), ...(slot ? [slot] : []) ] });
const spent = (card: Card) => card.costs.filter(p => caption[p.kind] && (p.name !== card.name || p.count > 1))
  .map(p => [p.name ?? caption[p.kind], p.count !== 1 && p.count].filter(Boolean).join(" "));

/** One row for one deed: the same spell with another slot is not another row. */
function deeds(cards: readonly Card[]): Card[][] {
  const found = new Map<string, Card[]>();
  for (const card of cards) {
    const key = slotOf(card.costs) ? JSON.stringify([card.actor, card.by, card.art, card.name, card.part, card.weapon, card.command.magic, card.command.item,
      card.costs.filter(p => p.kind !== "slot").map(p => [p.kind, p.name, p.count])]) : card.actor + card.id;
    found.set(key, [...found.get(key) ?? [], card]);
  }
  return [...found.values()];
}

/** Which slot pays for the spell. The same squares as in the book of spells. */
function SlotCard({ cards, unit, onCast, onClose }: { cards: readonly Card[]; unit: Actor; onCast(card: Card): void; onClose(): void }) {
  const payment = useSlotChoice(cards.map(card => ({ ...slotOf(card.costs, unit)!, card: card.id })));
  const first = cards[0]!, card = cards.find(c => c.id === payment.slot?.card), reason = card ? card.reason : payment.reason;
  return <MechanicCard open kind="spell" mode="apply" title={first.name} subtitle={first.part} art={cardArt(first)} onClose={onClose}
    footer={<ApplyButton disabled={!card || !!reason} price={card && price(card, slotPaymentPrice(payment.slot))} onClick={() => card && onCast(card)}>Применить</ApplyButton>}>
    <SlotPayment payment={payment}/>
    {reason && <SystemMessage role="status">{reason}</SystemMessage>}
  </MechanicCard>;
}

/** The outcome of the last deed, one line for each roll: equal damage in a row is counted, not repeated. */
function outcome(notices: readonly Notice[] = []): { text: string; count: number; facts: Fact[] }[] {
  const lines: { text: string; count: number; facts: Fact[] }[] = [];
  for (const n of notices) {
    if (n.kind === "hit" || n.kind === "miss") {
      const last = lines.at(-1), word = n.kind === "hit" ? "Попадание" : "Промах";
      if (last && last.facts.length === 1 && last.facts[0] === n.total) last.facts.push(word);
      else lines.push({ text: word, count: 1, facts: n.total === undefined ? [] : [n.total] });
      continue;
    }
    if (n.kind !== "roll" && n.kind !== "damage" && n.kind !== "heal") continue;
    const text = n.name ?? { roll: "Бросок", damage: "Урон", heal: "Лечение" }[n.kind], total = n.total ?? n.amount;
    const facts: Fact[] = [...(total === undefined ? [] : [total]), ...(n.damageType ? [{ kind: "damageType" as const, type: n.damageType }] : [])];
    const last = lines.at(-1);
    if (last && last.text === text && JSON.stringify(last.facts) === JSON.stringify(facts)) last.count++;
    else lines.push({ text, count: 1, facts });
  }
  return lines;
}

export function PersonalCombat({ c, sheet, onItems }: Hero & { onItems?: () => void; onRefill?: (ammo: string, uid: string) => void }) {
  const game = useMemo(() => ownFight(c, sheet), [c, sheet]);
  const { self, world, options, playing } = game;
  const state = world.state, me = state.actors[self]!, mine = state.clock.current === self;
  const [error, warn] = useState(""), [detail, read] = useState<PlayInfo>(), [paying, pay] = useState<string[]>();
  const pending = c.personal?.pending;
  const progress = pending && game.play(pending.command, pending.answers);
  const question = progress?.kind === "ask" && progress.questions[0];
  const edit = useStore(s => s.update);
  const update = async (change: (x: Character) => string | undefined, name: string) => {
    const result = await edit(c.id, change, name);
    warn(result.refusal ?? result.made ?? "");
  };
  const run = (cmd: Command, name: string) => void update(x => decide(x, cmd), name);
  const close = () => { void edit(c.id, x => { if (x.personal) delete x.personal.pending; }); warn(""); };
  const choose = (card: Card) => {
    const cmd = { ...card.command };
    if ((card.aim.kind === "target" || card.aim.kind === "either") && card.aim.targets?.length === 1) cmd.targets = card.aim.targets;
    run(cmd, card.name);
  };
  const paid = paying && options.filter(o => paying.includes(o.actor + o.id));
  const info = (card: Card): PlayInfo => card.command.weapon ? { weapon: card.command.weapon } :
    card.command.item ? { item: card.command.item } : card.category === "spell" ?
    { spell: card.art!, classId: card.command.magic ?? "" } : { use: card.art ?? card.command.skill };
  const groups = { attack: "Атаки", skill: "Умения", spell: "Заклинания", item: "Предметы", effect: "Эффекты", creature: "Спутники", common: "Действия" };
  const told = outcome(c.personal?.notices);
  return <div className="personal-combat">
    <Vitals c={c} sheet={sheet} begin={!playing && game.available ? () => run(game.command("start"), "Инициатива") : undefined}
      finish={playing ? () => run(game.command("stop"), "Закончить бой") : undefined}/>
    {(!game.available || playing || error || !!c.personal?.notices?.length) && <section className="game-group play-turn">
      {!game.available ? <SystemMessage role="status">Уровни 1–12</SystemMessage> :
        playing && <>
          <h2 className="game-heading">Раунд {state.clock.round} · {mine ? "Свой ход" : "Чужой ход"} · Инициатива {me.initiative}</h2>
          <div className="chips">
            {([["action", "Действие"], ["bonus", "Бонус"], ["reaction", "Реакция"]] as const).map(([kind, name]) =>
              <span key={kind} data-spent={!me.turn[kind] || undefined}><MechanicPrice value={{ kind, text: name + " " + me.turn[kind] }}/></span>)}
            {!!me.turn.attacks && <span>Атаки {me.turn.attacks}</span>}
          </div>
          <label>До цели, фт<NumericField type="number" min={5} step={5} value={c.personal?.feet ?? 5}
            onChange={e => { const feet = +e.target.value; void edit(c.id, x => { (x.personal ??= {}).feet = feet; }); }}/></label>
          <ApplyButton onClick={() => run(game.command("next"), "Ход")}>{mine ? "Закончить ход" : "Следующий ход"}</ApplyButton>
        </>}
      {error && <SystemMessage role="status">{error}</SystemMessage>}
      {told.length > 0 && <div className="play-told">{told.map((line, i) =>
        <div key={i}><span>{line.text}{line.count > 1 && " × " + line.count}</span><b><Facts items={line.facts}/></b></div>)}</div>}
    </section>}
    <Effects c={c} sheet={sheet} concentration/>
    <Effects c={c} sheet={sheet}/>
    {c.supplement && Object.entries(c.supplement.acts).filter(([id]) => sheet.features.some(x=>x.feature.id===id))
      .flatMap(([id,choices]) => (Array.isArray(choices) ? choices : [choices]).map((a,i) => <MechanicRow key={id+'/'+i} kind="feature" art={"feature:"+id} title={a.name ?? c.supplement!.features[id]!.name}
        source={a.summary} onInfo={()=>read({use:id})}/>))}
    {c.spells.filter(s=>s.prepared && c.supplement?.spells[s.id]).map(s =>
      <MechanicRow key={s.classId+"/"+s.id} kind="spell" art={"spell:"+s.id} title={c.supplement!.spells[s.id]!.name}
        onInfo={()=>read({spell:s.id,classId:s.classId})}/>)}

    {playing && (Object.keys(groups) as (keyof typeof groups)[]).map(group => {
      const rows = deeds(options.filter(k => k.category === group));
      return rows.length > 0 && <section key={group}><h2 className="game-heading">{groups[group]}</h2>
        <div className="game-group">{rows.map(cards => {
          const row = cards.find(k => !k.reason) ?? cards[0]!, slot = slotOf(row.costs, state.actors[row.actor]);
          const twin = !!row.part && rows.some(([k]) => k !== cards[0] && k!.name === row.name && k!.part !== row.part);
          return <MechanicRow key={row.actor + row.id} kind={group === "attack" ? "weapon" : group === "spell" ? "spell" : "ability"}
            title={twin ? row.name + " · " + row.part : row.name} art={cardArt(row)}
            source={[!twin && row.part, ...spent(row)].filter(Boolean).join(" · ")} reason={row.reason}
            price={price(row, slot && (cards.length > 1 ? { kind: "slot", level: Math.min(...cards.map(k => slotOf(k.costs)!.level)), minimum: true } : slotPaymentPrice(slot)))}
            onTap={() => row.reason ? read(info(row)) : cards.length > 1 ? pay(cards.map(k => k.actor + k.id)) : choose(row)} onInfo={() => read(info(row))}/>;
        })}</div>
      </section>;
    })}
    {onItems && <Button className="play-gear" onClick={onItems}>Снаряжение</Button>}
    <CombatStats c={c} sheet={sheet}/>
    {!!paid?.length && <SlotCard cards={paid} unit={state.actors[paid[0]!.actor]!} onClose={() => pay(undefined)}
      onCast={card => { pay(undefined); choose(card); }}/>}
    {detail && <PlayCard c={c} sheet={sheet} info={detail} onClose={() => read(undefined)}/>}
    {question && <Ask key={question.key} question={question} close={close}
      submit={value => void update(x => answer(x, question.key, value), question.title)}/>}
    {progress?.kind === "invalid" && <MechanicCard open title={progress.reason} mode="blocked" kind="action" onClose={close}/>}
  </div>;
}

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
