import { hitMatches } from "@garizs/dnd-core/acts";
import { Art, itemArt } from "../Art";
import { PersonalCombat } from "./PersonalCombat";
import { damagePlan } from "./attackDamage";
import { DamageType } from "../DamageType";
import { revelationAction } from "../../rules/aasimar";
import { useMemo, useState } from "react";
import { IconDice } from "@tabler/icons-react";
import type { Character } from "../../rules/character";
import type { AttackInfo, Sheet } from "../../rules/derive";
import { abilityShort, derive } from "../../rules/derive";
import { actCards, spellEconomy, type ActCard, type Economy } from "../../rules/acts";
import { actsFor, catalogFor } from "../../data/personal";
import { ATTACK_ACTION, type attackStep, planHit, turnOf, usedThisTurn, type Turn } from "../../rules/turn";
import { ActRow, applyCard, blocked, canPayResources, costText, EcoBadge, requestTableCards } from "../Acts";
import { listedSpells, spellListKey, type ListedSpell } from "../../rules/listedSpells";
import { SpellCard } from "./MagicTab";
import { currentActor, tableActs, useTable } from "../../table/bridge";
import { conditionById, damageTypeById } from "../../data/catalog";
import { add, formatDice, formatMod, parseDice } from "../../rules/dice";
import { useStore } from "../../state/store";
import { Counter, Sheet as Modal, RulesText, plural, useExplain, usePress } from "../common";
import { rollCheck, rollDamage, rollFree } from "../roll";
import { availableSlots, concentrationDC, divineSmiteDice, isStable, resolveConcentrationSave, resolveDeathSave, setCondition, setRage, stabilize, takeDamage, type SlotChoice } from "../../rules/combat";
import { undoChanges } from "../../rules/undo";
import { CombatLayout, SlotBalances } from "./CombatLayout";
import { attackOffer } from "./attackOffer";
import { BattleSpells } from "./BattleSpells";
import { HudMenu, type BattleControls, type Panel } from "./BattleHud";
import { ItemsTab } from "./ItemsTab";
import "./CombatTab.css";

interface CombatProps {
  c: Character;
  sheet: Sheet;
  controls?: BattleControls;
  onItems?: () => void;
  onRefill?: (ammoId: string, weaponUid: string) => void;
}

export function CombatTab(props: CombatProps) {
  const table = useTable();
  // The host owns the map both before initiative and during a fight.
  return table?.project || table?.fighting ? <TableCombat {...props} /> : <PersonalCombat key={props.c.id} {...props} />;
}

function TableCombat({ c, sheet, controls }: CombatProps) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const catalog = catalogFor(c);
  const table = useTable();
  const update = useStore((s) => s.update);
  const upd = (f: (x: Character) => void) => update(c.id, f);
  const { setExplain, node } = useExplain();
  const [amount, setAmount] = useState("");
  const [smite, setSmite] = useState<Hit | null>(null);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [condInfo, setCondInfo] = useState<string | null>(null);
  const max = sheet.hpMax.value;
  // max can drop (level down, exhaustion 4): never show more current than maximum
  const cur = Math.min(c.hp.current, max);
  const n = Number(amount) || 0;

  const damage = () => {
    if (!n) return;
    upd((x) => takeDamage(x, n, max));
    // dropping to 0 already ended concentration above: no save to roll
    const dropsToZero = Math.min(c.hp.current, max) + c.hp.temp <= n;
    if (c.concentration && !dropsToZero) {
      const dc = concentrationDC(n);
      rollCheck(`Концентрация: спасбросок ТЕЛ, Сл ${dc}`, sheet.saves.con.calc, {
        context: { character: c, sheet, kind: "save", ability: "con" },
        note: `Сл = 10 или половина урона (${Math.floor(n / 2)}), что больше. Провал — концентрация на «${catalog.spells[c.concentration]?.name}» прерывается.`,
        onResult: (check) => {
          if (check.total >= dc) return;
          const before = useStore.getState().chars[c.id];
          let ended = false;
          upd((x) => {
            if (x.concentration === c.concentration && x.concentrationSlot === c.concentrationSlot)
              ended = resolveConcentrationSave(x, check.total, dc);
          });
          const after = useStore.getState().chars[c.id];
          // A table change is confirmed elsewhere and must not create a local undo.
          if (ended && before && after && before !== after) {
            useStore.getState().notify({ text: "Спасбросок провален: концентрация прервана", action: { label: "Отменить", run: () => useStore.getState().update(c.id, (x) => undoChanges(x, before, after)) } });
          }
        },
      });
    }
    setAmount("");
  };
  const heal = () => {
    if (!n) return;
    upd((x) => {
      x.hp.current = Math.min(max, x.hp.current + n);
      if (x.hp.current > 0) x.deathSaves = { ok: 0, fail: 0 };
    });
    setAmount("");
  };
  const temp = () => {
    if (!n) return;
    // PHB: temporary hit points don't stack, keep the higher
    upd((x) => (x.hp.temp = Math.max(x.hp.temp, n)));
    setAmount("");
  };

  const deathSave = () => {
    // dead stays dead, a stable creature stops rolling
    if (c.deathSaves.fail >= 3 || isStable(c)) return;
    rollCheck("Спасбросок от смерти", sheet.deathSave, {
      context: { character: c, sheet, kind: "save" },
      onResult: (result) => {
        const r = result.kept;
        upd((x) => resolveDeathSave(x, r, result.total));
        const last = useStore.getState().lastRoll;
        const note = r === 20 ? "20: вы приходите в себя с 1 хитом." : r === 1 ? "1: два провала." : result.total >= 10 ? "Успех." : "Провал.";
        if (last) useStore.setState({ lastRoll: { ...last, note: [last.note, note].filter(Boolean).join(" · ") } });
      },
    });
  };

  const cards = useMemo(() => actCards(c, sheet, actsFor(c)), [c, sheet]);
  const turn = turnOf(c);
  const revelation = turn.revelation && sheet.traits.find(t => t.id === turn.revelation?.form);

  const { attack, finishDamage } = combatAttacks(c, sheet, cards, setSmite);
  const rage = cards.find((k) => k.key === "rage");

  const pct = max ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  const down = cur <= 0;
  const spells = useMemo(() => listedSpells(c, sheet).filter(l =>
    l.prepared || l.always || !l.spell.level), [c, sheet]);
  const initiative = () => {
    if (table?.focusInitiative) {
      setPanel(null);
      table.focusInitiative();
    } else {
      rollCheck("Инициатива", sheet.initiative, { context: { character: c, sheet, kind: "check", ability: "dex" } });
    }
  };
  const explainInitiative = () => setExplain({ title: "Инициатива", calc: sheet.initiative, signed: true });
  const initiativePress = usePress(initiative, explainInitiative);
  const initiativeButton = <button type="button" className="roll-initiative" {...initiativePress}>
    <IconDice size={21} aria-hidden />
    {table?.focusInitiative ? "К броску инициативы" : "Бросить инициативу"}
    <b>к20 {formatMod(sheet.initiative.value)}</b>
  </button>;
  const showSlots = !!sheet.pact || sheet.slots.some((count) => count > 0);
  const hasResources = showSlots || sheet.resources.length > 0;
  const turnControls = table?.Turn && <table.Turn c={c} sheet={sheet} />;

  return (
    <CombatLayout
      onMap c={c} sheet={sheet} hp={cur} {...{ panel, setPanel, controls }}
      board={table && <table.Combat c={c} sheet={sheet} />}
      hasSpells={spells.length > 0}
      reactions={(panel === "reactions") && <ReactionPlate c={c} sheet={sheet} cards={cards} turn={turn} battle
        spells={spells.filter(l => spellEconomy(l.spell.cast).economy === "reaction")} />}
      onResources={hasResources ? () => setResourcesOpen(true) : undefined}
    >
      {panel === "more" && controls && <HudMenu controls={controls} />}
      {panel === "turn" && <>
        {initiativeButton}
        <div className="hud-turn-status">
          <span>Действие · {turn.extraActions ? "+" + turn.extraActions : turn.action || "свободно"}</span>
          <span>Бонусное действие · {turn.bonus || "свободно"}</span>
          <span>Реакция · {turn.reaction || "свободна"}</span>
          {turn.outsideTurn && <span>Сейчас чужой ход. Доступны реакции.</span>}
        </div>
        {turnControls}
      </>}
      {panel === "items" && <>
        {table?.Turn && <table.Turn c={c} sheet={sheet} interactionOnly />}
        <ItemsTab c={c} sheet={sheet} battle />
      </>}
      {(panel === "hp") && <>
      <div className="card" id="combat-hp" tabIndex={-1}>
        <div className="head">
          <h2>Хиты</h2>
          <span className="faint" onClick={() => setExplain({ title: "Максимум хитов", calc: sheet.hpMax })} style={{ cursor: "pointer" }}>
            максимум {max} ⓘ
          </span>
        </div>
        <div className="row" style={{ alignItems: "baseline" }}>
          <span style={{ fontSize: 34, fontWeight: 700 }}>{cur}</span>
          <span className="muted">/ {max}</span>
          {c.hp.temp > 0 && (
            <span className="pill accent">
              +{c.hp.temp} врем.
              <button type="button" className="pill-x" aria-label="Убрать временные хиты" onClick={() => upd((x) => (x.hp.temp = 0))}>×</button>
            </span>
          )}
          <span className="grow" />
          <button className="small" onClick={() => upd((x) => { x.hp.current = max; x.deathSaves = { ok: 0, fail: 0 }; })}>Полностью</button>
        </div>
        <div className="hp-bar" style={{ margin: "6px 0 10px" }}><div className={pct < 34 ? "low" : ""} style={{ width: `${pct}%` }} /></div>
        <div className="hp-controls">
          <input inputMode="numeric" placeholder="Число" aria-label="Сколько хитов" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => e.key === "Enter" && damage()} />
          <button className="danger" onClick={damage}>Урон</button>
          <button onClick={heal}>Лечение</button>
          <button onClick={temp} title="Временные хиты">Врем.</button>
        </div>
        {c.concentration && (
          <div className="info-box row" style={{ marginTop: 8 }}>
            <span className="grow">Концентрация: <b>{catalog.spells[c.concentration]?.name}</b></span>
            <button className="small" onClick={() => upd((x) => (x.concentration = null))}>Прервать</button>
          </div>
        )}
        {down && (
          <div className="death-panel">
            <div className="death-saves">
              <div className="row">
                <span className="ds-label">Успехи</span>
                {[0, 1, 2].map((i) => (
                  <button key={i} type="button" aria-label={`Успехов: ${i + 1}`} className={`dot big ${c.deathSaves.ok > i ? "on" : ""}`}
                    onClick={() => upd((x) => { x.deathSaves.stable = false; x.deathSaves.ok = x.deathSaves.ok === i + 1 ? i : i + 1; if (x.deathSaves.ok >= 3) stabilize(x); })} />
                ))}
              </div>
              <div className="row">
                <span className="ds-label">Провалы</span>
                {[0, 1, 2].map((i) => (
                  <button key={i} type="button" aria-label={`Провалов: ${i + 1}`} className={`dot big ${c.deathSaves.fail > i ? "fail" : ""}`}
                    onClick={() => upd((x) => { if (isStable(x)) x.deathSaves = { ok: 0, fail: 0 }; x.deathSaves.fail = x.deathSaves.fail === i + 1 ? i : i + 1; })} />
                ))}
              </div>
              <div className="row"><button className="primary grow" disabled={c.deathSaves.fail >= 3 || isStable(c)} onClick={deathSave}>Спасбросок от смерти</button><button disabled={c.deathSaves.fail >= 3 || isStable(c)} onClick={() => upd(stabilize)}>Стабилизировать</button></div>
            </div>
            {c.deathSaves.fail < 3 && !isStable(c) && <details className="faint">
              <summary>При 0 хитов бросьте к20 в начале хода</summary>
              10 и выше — успех. Три успеха стабилизируют героя, три провала означают смерть.
              Урон даёт один провал, критическое попадание — два. Нажмите на кружок, чтобы исправить отметку.
            </details>}
            {c.deathSaves.fail >= 3 && <div className="bad-box" style={{ marginTop: 6 }}>Три провала — персонаж погиб.</div>}
            {isStable(c) && <div className="info-box" style={{ marginTop: 6 }}>Персонаж стабилизирован. При получении урона спасброски возобновятся.</div>}
          </div>
        )}
      </div>

      <div className="grid4">
        <Tile label="КД" value={String(sheet.ac.value)} onTap={() => setExplain({ title: "Класс Доспеха", calc: sheet.ac, note: sheet.acNote })} />
        {<Tile label="Инициатива" value={formatMod(sheet.initiative.value)} onTap={initiative} onLong={explainInitiative} />}
        <Tile label="Скорость" value={`${sheet.speed.value} фт`} onTap={() => setExplain({ title: "Скорость", calc: sheet.speed })} />
        <Tile label="Вдохновение" value={c.inspiration ? "★" : "☆"} onTap={() => upd((x) => (x.inspiration = !x.inspiration))} />
      </div>

      </>}
      {turn.revelation && revelation && (
        <div className="row card" style={{ flexWrap: "wrap" }}>
          <b className="grow">{revelation.name}</b>
          {sheet.otherSpeeds.fly != null && <span className="pill">Полёт {sheet.otherSpeeds.fly} фт</span>}
          <span className="pill">Ещё {turn.revelation.rounds} {plural(turn.revelation.rounds, ["раунд", "раунда", "раундов"])}</span>
        </div>
      )}

      {(panel === "attacks") && <div className="card" id="combat-attacks" tabIndex={-1}>
        <div className="head">
          <h2><EcoBadge economy="action" small /> Атаки{turn.action?.includes(ATTACK_ACTION) ? <span className="pill accent" style={{ marginLeft: 6 }}>{Math.min(turn.attacks ?? 0, sheet.attacksPerAction)}/{sheet.attacksPerAction}</span> : sheet.attacksPerAction > 1 ? <span className="faint" style={{ marginLeft: 6 }}>{sheet.attacksPerAction} за действие</span> : null}</h2>
          {sheet.resources.some((r) => r.id === "rage") && (
            <label className="row" style={{ margin: 0 }}>
              <input type="checkbox" checked={!!c.toggles.rage}
                disabled={!!tableActs() && !c.toggles.rage && (!rage || !!blocked(rage, c, sheet))}
                onChange={(e) => {
                  const checked = e.target.checked;
                  if (checked && tableActs()) {
                    if (rage) applyCard(c, sheet, rage);
                  } else upd((x) => setRage(x, checked));
                }} /> Ярость
            </label>
          )}
        </div>
        <div className="list">
          {sheet.attacks.map((a) => {
            const offer = attackOffer(c, sheet, a);
            const info = () => setExplain({ title: `${a.name}: бонус атаки`, calc: a.toHit, signed: true,
              note: <>Урон: {a.damageParts.join(" ")} {a.damageType && <DamageType type={a.damageType} />}
                {a.extra.map((e, i) => <span key={i}> + {e.dice} <DamageType type={e.type} />{e.when && ` (${e.when})`}</span>)}. {a.notes.join(" ")}</> });
            const item = c.inventory.find(i => i.uid === a.uid);
            return <AttackRow key={a.uid} a={a} art={item ? itemArt(item) : a.uid === "unarmed" ? "feature:unarmed-strike" : ""} offer={offer} onTap={offer?.blocked ? info : () => attack(a)} onLong={info} />;
          })}
        </div>
        {sheet.attacks.length <= 1 && <div className="faint">Экипируйте оружие на вкладке «Вещи», и атаки появятся здесь.</div>}
        {sheet.breath && !cards.some((k) => k.key === "trait:breath-weapon") && (
          <div className="li tap" onClick={() => {
            if ((c.used["breath-weapon"] ?? 0) >= 1) return; // once per short or long rest
            const b = sheet.breath!;
            rollDamage(`Оружие дыхания (${damageTypeById[b.type ?? ""]?.name ?? ""})`, parseDice(b.dice), { damageType: b.type ?? undefined, note: `Спасбросок ${abilityShort(b.save)} Сл ${b.dc.value}, при успехе половина урона. ${b.area.type === "line" ? "Линия 5 × 30 фт" : "Конус 15 фт"}.` });
            upd((x) => (x.used["breath-weapon"] = 1));
          }}>
            <span className="grow">
              <b>Оружие дыхания</b>
              <div className="faint">
                {formatDice(parseDice(sheet.breath.dice))} · спас Сл {sheet.breath.dc.value}
                {(c.used["breath-weapon"] ?? 0) >= 1 && " · использовано, вернётся после отдыха"}
              </div>
            </span>
            <span className="val">{formatDice(parseDice(sheet.breath.dice))}</span>
          </div>
        )}
      </div>}

      {panel === "spells" && <BattleSpells c={c} sheet={sheet} spells={spells} />}
      {(panel === "abilities") && <ActGroups c={c} sheet={sheet} cards={cards} />}

      {(panel === "abilities") && sheet.dcs.length > 0 && (
        <div className="card">
          <h2>Сл умений</h2>
          <div className="list">
            {sheet.dcs.map((d, i) => (
              <div className="li" key={i}>
                <span className="grow">{d.name} <span className="faint">{d.source}</span></span>
                <span className="val">Сл {d.calc.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}


      {(panel === "hp") && <div className="card">
        <div className="head">
          <h2>Состояния</h2>
          <div className="row">
            <span className="faint">Истощение</span>
            <Counter value={c.exhaustion} max={6} onChange={(v) => upd((x) => {
              // A lower maximum also lowers current HP; lifting it cannot heal the character.
              x.hp.current = Math.min(x.hp.current, max);
              x.exhaustion = v;
              x.hp.current = Math.min(x.hp.current, derive(x).hpMax.value);
            })} />
          </div>
        </div>
        <div className="chips">
          {catalog.ref.conditions.filter((x) => x.id !== "exhaustion").map((cd) => {
            const on = c.conditions.includes(cd.id);
            return (
              <ChipPress
                key={cd.id}
                on={on}
                label={cd.name}
                onTap={() => upd((x) => setCondition(x, cd.id, !on))}
                onLong={() => setCondInfo(cd.id)}
              />
            );
          })}
        </div>
        {c.exhaustion > 0 && <div className="warn-box" style={{ marginTop: 8 }}>{EXHAUSTION[c.exhaustion - 1]}</div>}
        {c.conditions.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {c.conditions.map((id) => (
              <details key={id} style={{ marginBottom: 6 }}>
                <summary><b>{conditionById[id]?.name}</b></summary>
                <RulesText paras={conditionById[id]?.desc} />
              </details>
            ))}
          </div>
        )}
        <div className="faint" style={{ marginTop: 6 }}>Долгое нажатие на состояние — что оно делает.</div>
      </div>}

      {hasResources && (
        <Modal open={resourcesOpen} onClose={() => setResourcesOpen(false)} title="Ресурсы">
          {showSlots && <div className="combat-slots"><SlotBalances c={c} sheet={sheet} /></div>}
          <div className="list">
            {sheet.resources.map((r) => (
              <div className="li" key={r.id}>
                <span className="grow">
                  {r.name} {r.die && <span className="pill accent">{r.die}</span>}
                  <div className="faint">{r.reset === "short" ? "Короткий отдых" : "Продолжительный отдых"}{r.note ? ` · ${r.note}` : ""}</div>
                </span>
                {r.unlimited ? (
                  <span className="pill good">без ограничений</span>
                ) : (
                  <Counter value={Math.max(0, r.max - r.used)} max={r.max} suffix={`/${r.max}`} onChange={(v) => upd((x) => (x.used[r.id] = r.max - v))} />
                )}
              </div>
            ))}
          </div>
        </Modal>
      )}

      {smite && <SmiteDialog c={c} sheet={sheet} crit={smite.crit} onClose={() => setSmite(null)} onApply={(slot, undead) => finishDamage(smite, slot, undead)} />}
      <Modal open={!!condInfo} onClose={() => setCondInfo(null)} title={condInfo ? conditionById[condInfo]?.name : ""}>
        {condInfo && <RulesText paras={conditionById[condInfo]?.desc} />}
      </Modal>
      {node}
    </CombatLayout>
  );
}

interface Hit {
  a: AttackInfo;
  crit: boolean;
  chosen: ActCard[];
  offered: string[];
  session: ReturnType<typeof tableActs>;
}

/** Keep the attack, on-hit choice and damage roll in one hero's session. */
export function combatAttacks(c: Character, sheet: Sheet, cards: ActCard[], setSmite: (hit: Hit | null) => void) {
  const finishDamage = ({ a, crit, chosen, offered, session }: Hit, slot?: SlotChoice, undead = false) => {
    if (!session || session !== tableActs()) {
      setSmite(null);
      return;
    }
    const current = currentActor(c);
    if (!current) return;
    // The hit dialog can remain open while resources/turns change. Validate again before spending.
    if (!canPayResources(current, chosen) || chosen.some((k) => blocked(k, current, sheet) || (k.perTurn && usedThisTurn(turnOf(current), k.key) >= k.perTurn))) {
      useStore.getState().notify({ text: "Умение больше недоступно: проверьте ресурсы и текущий ход." });
      return;
    }
    const smiting = chosen.some((k) => k.key === "divine-smite");
    if (smiting && (!slot || !availableSlots(current, sheet).some((s) => s.level === slot.level && s.source === slot.source))) {
      useStore.getState().notify({ text: "Выбранная ячейка уже потрачена. Выберите доступную." });
      return;
    }
    const plan = planHit(turnOf(current), chosen, sheet.attacksPerAction, !!current.toggles.rage, availableSlots(current, sheet), slot);
    if (!plan) {
      useStore.getState().notify({ text: "Проверьте действия и оставшиеся ячейки. Для двух кар нужны две ячейки." });
      return;
    }
    const resolved = chosen.map((k) => {
      if (k.key !== "divine-smite" || !slot || !k.dice) return k;
      const expr = divineSmiteDice(slot.level, undead);
      return { ...k, name: `${k.name}, ячейка ${slot.level}${undead ? ", нежить/исчадие" : ""}`, dice: { ...k.dice, expr, text: formatDice(expr) } };
    });
    const roll = () => {
      rollAttackDamage(a, crit, sheet, resolved, offered);
      setSmite(null);
    };
    if (chosen.length) requestTableCards(current, sheet, chosen, roll, slot);
    else roll();
  };

  const rollAttack = (a: AttackInfo, s: ReturnType<typeof attackStep> | null, session: Hit["session"]) => {
    if (!session || session !== tableActs()) return;
    const actor = currentActor(c);
    if (!actor) return;
    const fromPool = s?.from === "pool";
    const riders = cards.filter((k) => k.on && hitMatches(k.on, a, fromPool));
    const t = turnOf(actor);
    const note = s
      ? s.from === "pool"
        ? `${s.hint}: бонусная атака`
        : s.from === "none"
          ? `Не в счёт хода: ${s.hint}. Подходит для атаки по возможности; для новой атаки — «Новый ход».`
          : `${sheet.attacksPerAction > 1 ? `Атака ${Math.min(s.n, s.of)} из ${s.of}` : "Действие Атака"}${s.hint ? ` · ${s.hint}` : ""}`
      : undefined;
    rollCheck(`Атака: ${a.name}`, a.toHit, {
      context: { character: actor, sheet, kind: "attack", ability: a.ability },
      critFrom: a.critFrom,
      note,
      riders: riders.map((k) => {
        const why = blocked(k, actor, sheet);
        const once = k.perTurn ? usedThisTurn(t, k.key) >= k.perTurn : false;
        return { id: k.id, critOnly: /^критическ/i.test(k.when ?? ""), label: k.name, sub: why ?? (once ? "уже было в этом ходу" : [k.dice?.text, costText(k)?.replace(/ · .*$/, ""), k.save ? `спас ${abilityShort(k.save.ability)}` : null].filter(Boolean).join(", ")), disabled: !!why || once };
      }),
      onHit: {
        label: "Урон",
        run: (crit, picked) => {
          const chosen = riders.filter((k) => picked.includes(k.id));
          const offered = riders.map((k) => k.name);
          if (session !== tableActs()) return;
          const hit = { a, crit, chosen, offered, session };
          if (chosen.some((k) => k.key === "divine-smite")) setSmite(hit);
          else finishDamage(hit);
        },
      },
    });
  };

  const attack = (a: AttackInfo) => {
    const session = tableActs();
    if (!session) return;
    session({ kind: "attack", attackId: a.uid }, ({ from, n }) => {
      const step = from === "pool"
        ? { from, n: 0, of: 0, hint: turnOf(c).pool?.label ?? "Умение" }
        : from === "action" && n ? { from, n, of: sheet.attacksPerAction, hint: null } : null;
      rollAttack(a, step, session);
    });
  };
  return { attack, finishDamage };
}

function SmiteDialog({ c, sheet, crit, onClose, onApply }: { c: Character; sheet: Sheet; crit: boolean; onClose: () => void; onApply: (slot: SlotChoice, undead: boolean) => void }) {
  const slots = availableSlots(c, sheet);
  const [selected, setSelected] = useState("");
  const [undead, setUndead] = useState(false);
  const key = (s: SlotChoice) => `${s.source}:${s.level}`;
  const slot = slots.find((s) => key(s) === selected) ?? slots[0];
  const expr = slot ? divineSmiteDice(slot.level, undead) : null;
  return (
    <Modal open onClose={onClose} title="Божественная кара">
      <p className="muted">Выберите ячейку после попадания. Урон излучением добавится к урону оружия.</p>
      <label htmlFor="smite-slot">Затратить ячейку</label>
      <select id="smite-slot" value={slot ? key(slot) : ""} onChange={(e) => setSelected(e.target.value)}>
        {slots.map((s) => <option key={key(s)} value={key(s)}>{s.level} уровень{s.source === "pact" ? " · Магия договора" : " · Использование заклинаний"} · осталось {s.left}</option>)}
      </select>
      <label className="row" style={{ margin: "14px 0" }}>
        <input type="checkbox" checked={undead} onChange={(e) => setUndead(e.target.checked)} /> Цель — нежить или исчадие (+1к8)
      </label>
      {expr && <div className="info-box">Кара: <b>{formatDice(expr)}</b> излучением{crit ? " · критическое попадание: все кубы удвоятся" : ""}.</div>}
      {!slot && <p className="bad-box">Нет доступных ячеек.</p>}
      <button className="primary" style={{ width: "100%", marginTop: 12 }} disabled={!slot} onClick={() => slot && onApply(slot, undead)}>Затратить ячейку и бросить урон</button>
    </Modal>
  );
}

// PHB Appendix A, Exhaustion: effects are cumulative
const EXHAUSTION = [
  "1: помеха на проверки характеристик.",
  "2: помеха на проверки, скорость уменьшена вдвое.",
  "3: помеха на проверки, атаки и спасброски, скорость вдвое меньше.",
  "4: всё выше, максимум хитов уменьшен вдвое.",
  "5: всё выше, скорость 0.",
  "6: смерть.",
];

function rollAttackDamage(a: AttackInfo, crit: boolean, sheet: Sheet, riders: ActCard[] = [], offered: string[] = []) {
  const parts = damagePlan({ ...a, extra: a.extra.filter(e => !offered.some(n => e.when?.startsWith(n))) }, crit, sheet, riders);
  // The table protocol expects a single normalized formula, including the selected dice.
  const expr = add(parts.expr, ...parts.extra.map(e => e.expr));
  rollDamage(`Урон: ${a.name}${a.damageType ? ` (${damageTypeById[a.damageType]?.name ?? ""})` : ""}`, expr, {
    crit, damageType: parts.type, criticalExtra: parts.criticalExtra,
    partsText: parts.parts, note: [formatDice(expr), parts.note].filter(Boolean).join(" · "),
  });
}

function Tile({ label, value, onTap, onLong }: { label: string; value: string; onTap: () => void; onLong?: () => void }) {
  const press = usePress(onTap, onLong ?? onTap);
  return (
    <div className="stat" {...press} role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } }}>
      <div className="lb">{label}</div>
      <div className="vl">{value}</div>
    </div>
  );
}

function AttackRow({ a, art, onTap, onLong, offer }: { a: AttackInfo; art: string; offer: ReturnType<typeof attackOffer> | null; onTap: () => void; onLong: () => void }) {
  const press = usePress(onTap, onLong);
  const effect = a.itemEffectDice;
  return (
    <div className="li tap">
      <Art art={art} />
      <div className="grow item-line" {...press} role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } }}>
        <b>{a.name}</b>
        {offer && (offer.blocked ? <div className="act-why">{offer.blocked}</div>
          : <div className="spell-price">{offer.price} · {formatMod(a.toHit.value)} к атаке</div>)}
        <div className="faint">
          {offer && !a.damageType ? "Эффект вручную" : formatDice(a.damage)} {a.damageType && <DamageType type={a.damageType} />}
          {a.extra.map((e, i) => <span key={i}> + {e.dice} {e.type && <DamageType type={e.type} />}</span>)} · {a.range}
          {!a.proficient && " · без владения"}
          {a.magical && " · магическое"}
        </div>
        {a.itemEffect && <div className="item-note faint">{a.itemEffect}</div>}
      </div>
      {effect && <button className="small" type="button" style={{ maxWidth: "35%" }}
        aria-label={"Бросить эффект · " + a.name}
        onClick={() => rollFree(effect, "Эффект · " + a.name)}>Эффект<br />{formatDice(effect)}</button>}
      {offer ? <button type="button" className="small" aria-label={"Как рассчитана атака " + a.name}
        onClick={e => { e.stopPropagation(); onLong(); }}>ⓘ</button> : <span className="val">{formatMod(a.toHit.value)}</span>}
    </div>
  );
}

function ChipPress({ on, label, onTap, onLong }: { on: boolean; label: string; onTap: () => void; onLong: () => void }) {
  const press = usePress(onTap, onLong);
  return <span className={`chip${on ? " on" : ""}`} {...press} role="button" aria-pressed={on} tabIndex={0}
    onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } }}>{label}</span>;
}

const SECTIONS: { eco: Economy; title: string; hint?: string }[] = [
  { eco: "bonus", title: "Бонусные действия" },
  { eco: "action", title: "Действия" },
  { eco: "none", title: "Без действия", hint: "Срабатывают по условию. Те, что «при попадании», предлагаются прямо в броске атаки." },
];

function ActGroups({ c, sheet, cards }: { c: Character; sheet: Sheet; cards: ActCard[] }) {
  return (
    <>
      {SECTIONS.map((sec) => {
        const own = cards.filter((k) => {
          if (k.key.startsWith("base:")) return false;
          if (k.economy !== sec.eco && !(sec.eco === "none" && k.economy === "free")) return false;
          const action = revelationAction(k);
          if (!action || tableActs()) return true;
          return action === "start" ? !c.turn?.revelation : !!c.turn?.revelation;
        });
        const base = cards.filter((k) => k.economy === sec.eco && k.key.startsWith("base:"));
        if (!own.length && !base.length) return null;
        return (
          <div className="card" key={sec.eco} data-eco={sec.eco} tabIndex={-1}>
            <div className="head">
              <h2><EcoBadge economy={sec.eco} small /> {sec.title}</h2>
            </div>
            {sec.hint && <div className="faint" style={{ marginBottom: 4 }}>{sec.hint}</div>}
            <div className="list">
              {own.map((k) => <ActRow key={k.id} card={k} c={c} sheet={sheet} />)}
            </div>
            {base.length > 0 && (
              <details className="act-more">
                <summary>Базовые действия · {base.length}</summary>
                <div className="list">{base.map((k) => <ActRow key={k.id} card={k} c={c} sheet={sheet} />)}</div>
              </details>
            )}
          </div>
        );
      })}
    </>
  );
}

function SpellRow({ l, c, sheet, onOpen }: { l: ListedSpell; c: Character; sheet: Sheet; onOpen: () => void }) {
  const eco = spellEconomy(l.spell.cast);
  const res = l.resourceId ? sheet.resources.find((r) => r.id === l.resourceId) : undefined;
  const cost = l.spell.level === 0 ? "заговор" : res ? `${res.max - res.used}/${res.max}` : l.fixedSlot ? `${l.fixedSlot} ур.` : `ячейка ${l.spell.level}+`;
  return (
    <div className="li act-row tap" onClick={onOpen} data-spell={l.spell.id} role="button" tabIndex={0}
      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}>
      <EcoBadge economy={eco.economy} small />
      <span className="grow" style={{ minWidth: 0 }}>
        <b>{l.spell.name}</b> <span className="pill">{cost}</span>
        <div className="faint act-short">{sheet.casting.find((s) => s.classId === l.classId)?.className ?? l.note ?? "Особое умение"} · {eco.when ? `${eco.when}. ` : ""}{l.spell.range}{l.spell.conc ? " · концентрация" : ""}</div>
      </span>
      <span className="faint">›</span>
    </div>
  );
}

/** Reactions live at the bottom of the screen: they happen on other creatures' turns */
function ReactionPlate({ c, sheet, cards, turn, battle, spells }: { c: Character; sheet: Sheet; cards: ActCard[]; turn: Turn; battle: boolean; spells: ListedSpell[] }) {
  const [open, setOpen] = useState(battle);
  const [spell, setSpell] = useState<ListedSpell | null>(null);
  const list = cards.filter((k) => k.economy === "reaction");
  const n = list.length + spells.length;
  if (!n) return battle ? <div className="card">Нет особых реакций. Обычную реакцию можно отметить в разделе «Действия».</div> : null;
  const spent = turn.reaction;
  return (
    <div className={`react-plate${open ? " open" : ""}${spent ? " spent" : ""}`}>
      <button type="button" className="react-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <EcoBadge economy="reaction" small />
        <span className="grow">
          <b>Реакции</b> <span className="faint">{spent ? `потрачена: ${spent}` : `свободна · ${n}`}</span>
        </span>
        <span className="faint">{open ? "▾" : "▴"}</span>
      </button>
      {open && (
        <div className="list react-list">
          {list.map((k) => <ActRow key={k.id} card={k} c={c} sheet={sheet} />)}
          {spells.map((l) => <SpellRow key={spellListKey(l)} l={l} c={c} sheet={sheet} onOpen={() => setSpell(l)} />)}
        </div>
      )}
      {spell && <SpellCard key={spellListKey(spell)} l={spell} c={c} sheet={sheet} onClose={() => setSpell(null)} />}
    </div>
  );
}
