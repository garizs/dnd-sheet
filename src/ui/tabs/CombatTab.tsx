import { damageId, DamageType } from "../DamageType";
import { revelationAction } from "../../rules/aasimar";
import { useMemo, useState } from "react";
import { IconDice } from "@tabler/icons-react";
import type { Character } from "../../rules/character";
import type { AttackInfo, Sheet } from "../../rules/derive";
import { abilityShort, derive } from "../../rules/derive";
import { actCards, spellEconomy, type ActCard, type Economy, type OnHit } from "../../rules/acts";
import { actsFor, catalogFor } from "../../data/personal";
import { ATTACK_ACTION, attackStep, markOnce, newTurn, spendEconomy, spentLabel, turnMut, turnOf, usedThisTurn, type Turn } from "../../rules/turn";
import { ActRow, applyCard, blocked, costText, EcoBadge, requestTableCards, spendCost } from "../Acts";
import { listedSpells, spellListKey, type ListedSpell } from "../../rules/listedSpells";
import { SpellCard } from "./MagicTab";
import { currentActor, tableActs, useTable } from "../../table/bridge";
import { conditionById, damageTypeById } from "../../data/catalog";
import { add, dice, flat, formatDice, formatMod, parseDice } from "../../rules/dice";
import { useStore } from "../../state/store";
import { Counter, Hint, Sheet as Modal, RulesText, plural, useExplain, usePress } from "../common";
import { rollCheck, rollDamage, rollFree, type DamageGroup } from "../roll";
import { availableSlots, concentrationDC, divineSmiteDice, finishRestEffects, isStable, resolveConcentrationSave, resolveDeathSave, setCondition, setRage, spendSlot, stabilize, takeDamage, type SlotChoice } from "../../rules/combat";
import { undoChanges } from "../../rules/undo";
import { CombatLayout, SlotBalances } from "./CombatLayout";
import { attackOffer } from "./attackOffer";
import { BattleSpells } from "./BattleSpells";
import { HudMenu, type BattleControls, type Panel } from "./BattleHud";
import { ItemsTab } from "./ItemsTab";
import "./CombatTab.css";

export function CombatTab({ c, sheet, controls }: { c: Character; sheet: Sheet; controls?: BattleControls }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const catalog = catalogFor(c);
  const table = useTable();
  const update = useStore((s) => s.update);
  const upd = (f: (x: Character) => void) => update(c.id, f);
  const { setExplain, node } = useExplain();
  const [amount, setAmount] = useState("");
  const [smite, setSmite] = useState<Hit | null>(null);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [rest, setRest] = useState<null | "short" | "long">(null);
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
  // Initiative changes the rules of a turn, never the layout of a bound map.
  const onMap = !!table?.project || !!table?.fighting;
  const spells = useMemo(() => listedSpells(c, sheet).filter(l =>
    (l.prepared || l.always || !l.spell.level) &&
    (onMap || (!l.ritualOnly && spellEconomy(l.spell.cast).economy !== "passive"))), [c, sheet, onMap]);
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
  const showSlots = onMap && (!!sheet.pact || sheet.slots.some((count) => count > 0));
  const hasResources = showSlots || sheet.resources.length > 0;
  const turnControls = table?.Turn ? <table.Turn c={c} sheet={sheet} /> : <TurnStrip c={c} turn={turn} perAction={sheet.attacksPerAction} />;

  return (
    <CombatLayout
      onMap={onMap} c={c} sheet={sheet} hp={cur} {...{ panel, setPanel, controls }}
      board={onMap && table && <table.Combat c={c} sheet={sheet} />}
      hasSpells={spells.length > 0}
      reactions={(!onMap || panel === "reactions") && <ReactionPlate c={c} sheet={sheet} cards={cards} turn={turn} battle={onMap}
        spells={spells.filter(l => spellEconomy(l.spell.cast).economy === "reaction")} />}
      onResources={hasResources ? () => setResourcesOpen(true) : undefined}
    >
      {onMap && panel === "more" && controls && <HudMenu controls={controls} />}
      {onMap && panel === "turn" && <>
        {initiativeButton}
        <div className="hud-turn-status">
          <span>Действие · {turn.extraActions ? "+" + turn.extraActions : turn.action || "свободно"}</span>
          <span>Бонусное действие · {turn.bonus || "свободно"}</span>
          <span>Реакция · {turn.reaction || "свободна"}</span>
          {turn.outsideTurn && <span>Сейчас чужой ход. Доступны реакции.</span>}
        </div>
        {turnControls}
      </>}
      {onMap && panel === "items" && <>
        {table?.Turn && <table.Turn c={c} sheet={sheet} interactionOnly />}
        <ItemsTab c={c} sheet={sheet} battle />
      </>}
      {!onMap && initiativeButton}
      {!onMap && <Hint id="combat">Нажмите на атаку, чтобы бросить попадание. После броска появится кнопка «Урон», при критическом попадании кубы удвоятся сами.</Hint>}
      {(!onMap || panel === "hp") && <>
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

      <div className={onMap ? "grid4" : "grid3"}>
        <Tile label="КД" value={String(sheet.ac.value)} onTap={() => setExplain({ title: "Класс Доспеха", calc: sheet.ac, note: sheet.acNote })} />
        {onMap && <Tile label="Инициатива" value={formatMod(sheet.initiative.value)} onTap={initiative} onLong={explainInitiative} />}
        <Tile label="Скорость" value={`${sheet.speed.value} фт`} onTap={() => setExplain({ title: "Скорость", calc: sheet.speed })} />
        <Tile label="Вдохновение" value={c.inspiration ? "★" : "☆"} onTap={() => upd((x) => (x.inspiration = !x.inspiration))} />
      </div>

      </>}
      {!onMap && turnControls}
      {turn.revelation && revelation && (
        <div className="row card" style={{ flexWrap: "wrap" }}>
          <b className="grow">{revelation.name}</b>
          {sheet.otherSpeeds.fly != null && <span className="pill">Полёт {sheet.otherSpeeds.fly} фт</span>}
          <span className="pill">Ещё {turn.revelation.rounds} {plural(turn.revelation.rounds, ["раунд", "раунда", "раундов"])}</span>
        </div>
      )}

      {(!onMap || panel === "attacks") && <div className="card" id="combat-attacks" tabIndex={-1}>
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
            const offer = onMap ? attackOffer(c, sheet, a) : null;
            const info = () => setExplain({ title: `${a.name}: бонус атаки`, calc: a.toHit, signed: true,
              note: <>Урон: {a.damageParts.join(" ")} {a.damageType && <DamageType type={a.damageType} />}
                {a.extra.map((e, i) => <span key={i}> + {e.dice} <DamageType type={e.type} />{e.when && ` (${e.when})`}</span>)}. {a.notes.join(" ")}</> });
            return <AttackRow key={a.uid} a={a} offer={offer} onTap={offer?.blocked ? info : () => attack(a)} onLong={info} />;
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

      {!onMap && spells.length > 0 && <section className="card" id="combat-spells" tabIndex={-1} aria-label="Заклинания">
        <h2>Заклинания</h2>
        <BattleSpells c={c} sheet={sheet} spells={spells} />
      </section>}
      {onMap && panel === "spells" && <BattleSpells c={c} sheet={sheet} spells={spells} />}
      {(!onMap || panel === "abilities") && <ActGroups c={c} sheet={sheet} cards={cards} />}

      {(!onMap || panel === "abilities") && sheet.dcs.length > 0 && (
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


      {!onMap && <div className="card">
        <h2>Кости Хитов</h2>
        <div className="list">
          {sheet.hitDice.map((h) => (
            <div className="li" key={h.die}>
              <span className="grow">к{h.die}: осталось {h.total - h.used} из {h.total}</span>
              <button
                className="small"
                disabled={h.total - h.used <= 0}
                onClick={() => {
                  rollDamage(`Кость Хитов к${h.die} + ТЕЛ`, add(dice(1, h.die), flat(sheet.mods.con)), {
                    onResult: (r) => upd((x) => {
                      const used = x.hitDiceUsed[h.die] ?? 0;
                      if (used >= h.total) return;
                      x.hitDiceUsed[h.die] = used + 1;
                      x.hp.current = Math.min(max, x.hp.current + Math.max(0, r.total));
                      if (x.hp.current > 0) x.deathSaves = { ok: 0, fail: 0 };
                    }),
                  });
                }}
              >
                Потратить
              </button>
            </div>
          ))}
        </div>
        <div className="row rest-actions" style={{ marginTop: 8 }}>
          <button className="grow" onClick={() => setRest("short")}>Короткий отдых</button>
          <button className="grow" onClick={() => setRest("long")}>Продолжительный отдых</button>
        </div>
      </div>}

      {(!onMap || panel === "hp") && <div className="card">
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
      <RestDialog kind={rest} c={c} sheet={sheet} onClose={() => setRest(null)} />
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
    if (session !== tableActs()) {
      setSmite(null);
      return;
    }
    const current = currentActor(c);
    if (!current) return;
    // The hit dialog can remain open while resources/turns change. Validate again before spending.
    if (chosen.some((k) => blocked(k, current, sheet) || (k.perTurn && usedThisTurn(turnOf(current), k.key) >= k.perTurn))) {
      useStore.getState().notify({ text: "Умение больше недоступно: проверьте ресурсы и текущий ход." });
      return;
    }
    const smiting = chosen.some((k) => k.key === "divine-smite");
    if (smiting && (!slot || !availableSlots(current, sheet).some((s) => s.level === slot.level && s.source === slot.source))) {
      useStore.getState().notify({ text: "Выбранная ячейка уже потрачена. Выберите доступную." });
      return;
    }
    // Both smites can be selected after one hit. Reserve two pact slots
    // before changing anything if the player chose pact magic for both.
    if (smiting && slot?.source === "pact" && chosen.some((k) => k.key === "eldritch-smite")
      && (sheet.pact?.count ?? 0) - current.pactUsed < 2) {
      useStore.getState().notify({ text: "Для двух кар нужны две ячейки. Выберите другую ячейку или одну кару." });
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
    if (chosen.length) {
      if (requestTableCards(current, sheet, chosen, roll, slot)) return;
      const snap = structuredClone(current);
      const spent: string[] = [];
      useStore.getState().update(c.id, (x) => {
        const tt = turnMut(x);
        for (const k of chosen) {
          if (k.key === "divine-smite" && slot) {
            spendSlot(x, sheet, slot);
            spent.push(`ячейка ${slot.source === "pact" ? "колдуна " : ""}${slot.level} уровня`);
          } else {
            const what = spendCost(x, sheet, k);
            if (what) spent.push(what);
          }
          if (k.perTurn) markOnce(tt, k.key);
          spendEconomy(tt, k.economy, k.name);
        }
      });
      const after = structuredClone(useStore.getState().chars[c.id]);
      useStore.getState().notify({
        text: `${chosen.map((k) => k.name).join(", ")}${spent.length ? ` · −${spent.join(", ")}` : ""}`,
        action: { label: "Отменить", run: () => useStore.getState().update(c.id, (x) => undoChanges(x, snap, after)) },
      });
    }
    roll();
  };

  const rollAttack = (a: AttackInfo, s: ReturnType<typeof attackStep> | null, session: Hit["session"]) => {
    const actor = session ? currentActor(c) : c;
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
    if (session) {
      session({ kind: "attack", attackId: a.uid }, ({ from, n }) => {
        const step = from === "pool"
          ? { from, n: 0, of: 0, hint: turnOf(c).pool?.label ?? "Умение" }
          : from === "action" && n ? { from, n, of: sheet.attacksPerAction, hint: null } : null;
        rollAttack(a, step, session);
      });
      return;
    }
    let step: ReturnType<typeof attackStep> | null = null;
    useStore.getState().update(c.id, (x) => {
      step = attackStep(turnMut(x), sheet.attacksPerAction, a.uid === "unarmed" ? "unarmed" : "weapon");
    });
    rollAttack(a, step, session);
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

/** an "on hit" card fits this attack: unarmed strikes are melee weapon attacks, but not weapons (Sneak Attack) */
function hitMatches(on: OnHit, a: AttackInfo, fromPool = false): boolean {
  const unarmed = a.uid === "unarmed";
  switch (on) {
    case "hit": return true;
    case "hit-melee": return a.melee;
    case "hit-melee-weapon": return a.melee;
    case "hit-weapon": return !unarmed;
    case "hit-unarmed": return unarmed;
    case "hit-pool-unarmed": return unarmed && fromPool;
    case "hit-ranged-weapon": return !a.melee && !unarmed;
  }
}

function rollAttackDamage(a: AttackInfo, crit: boolean, sheet: Sheet, riders: ActCard[] = [], offered: string[] = []) {
  const extras: DamageGroup[] = [];
  const notes: string[] = [];
  for (const e of a.extra) {
    // an extra die that is also offered as a chip (Divine Strike) is added only when picked
    if (offered.some((n) => e.when?.startsWith(n))) continue;
    extras.push({ expr: parseDice(e.dice), label: damageTypeById[e.type]?.name ?? e.type });
    if (e.when) notes.push(`+${e.dice} ${damageTypeById[e.type]?.instr ?? ""} (${e.when})`);
  }
  for (const k of riders) {
    if (k.dice?.kind === "damage") {
      const type = damageId(k.dice.type);
      extras.push({ expr: k.dice.expr, label: type ? damageTypeById[type].name : k.dice.type || k.name });
      notes.push(`+${k.dice.text}${k.dice.type ? ` ${k.dice.type}` : ""} (${k.name})`);
    } else if (!k.save) notes.push(k.name);
    if (k.save) notes.push(`${k.name}: спасбросок ${abilityShort(k.save.ability)} Сл ${k.save.dc}${k.save.effect ? ` — ${k.save.effect}` : ""}`);
  }
  // Brutal Critical: "roll one additional weapon damage die when determining the extra damage for a critical hit with a melee attack"
  const brutal = crit && a.melee ? sheet.brutalDice : 0;
  if (brutal && a.damage.dice[0]) {
    notes.push(`Сильный критический удар: +${brutal}к${a.damage.dice[0].d}`);
  }
  // The table protocol expects a single normalized formula.
  const mixed = extras.length > 0 && !tableActs();
  const expr = mixed ? a.damage : add(a.damage, ...extras.map(e => e.expr));
  rollDamage(`Урон: ${a.name}${!mixed && a.damageType ? ` (${damageTypeById[a.damageType]?.name ?? ""})` : ""}`, expr, {
    crit,
    extraDamage: mixed ? extras : undefined,
    damageType: a.damageType ?? undefined,
    criticalExtra: brutal && a.damage.dice[0] ? dice(brutal, a.damage.dice[0].d) : undefined,
    partsText: a.damageParts,
    note: [...(mixed ? a.damageParts : [formatDice(expr)]), ...notes].join(" · "),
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

function AttackRow({ a, onTap, onLong, offer }: { a: AttackInfo; offer: ReturnType<typeof attackOffer> | null; onTap: () => void; onLong: () => void }) {
  const press = usePress(onTap, onLong);
  const effect = a.itemEffectDice;
  return (
    <div className="li tap">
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

function RestDialog({ kind, c, sheet, onClose }: { kind: null | "short" | "long"; c: Character; sheet: Sheet; onClose: () => void }) {
  const update = useStore((s) => s.update);
  if (!kind) return null;
  const apply = () => {
    update(c.id, (x) => {
      for (const r of sheet.resources) {
        if (r.reset === "short" || kind === "long") delete x.used[r.id];
      }
      x.pactUsed = 0;
      // a rest is out of combat: the next fight starts with a fresh turn
      newTurn(x);
      finishRestEffects(x, x.concentration ? catalogFor(x).spells[x.concentration]?.dur : undefined, kind === "short" ? 60 : 8 * 60);
      if (kind === "long") {
        // the rest also lowers exhaustion: going 4 -> 3 lifts the halving of max HP
        x.hp.current = x.exhaustion === 4
          ? sheet.hpMax.value + sheet.hpMax.parts.filter((p) => p.label.startsWith("Истощение 4")).reduce((s, p) => s - p.value, 0)
          : sheet.hpMax.value;
        // PHB: temporary hit points last until depleted or until you finish a long rest
        x.hp.temp = 0;
        x.slotsUsed = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        x.deathSaves = { ok: 0, fail: 0 };
        // PHB: regain spent Hit Dice up to half of total (minimum 1)
        let regain = Math.max(1, Math.floor(sheet.level / 2));
        for (const h of sheet.hitDice) {
          const back = Math.min(regain, x.hitDiceUsed[h.die] ?? 0);
          x.hitDiceUsed[h.die] = (x.hitDiceUsed[h.die] ?? 0) - back;
          regain -= back;
        }
        if (x.exhaustion > 0) x.exhaustion -= 1;
      }
    });
    onClose();
  };
  const restored = sheet.resources.filter((r) => r.reset === "short" || kind === "long").map((r) => r.name);
  if (sheet.pact) restored.push("ячейки колдуна");
  return (
    <Modal open onClose={onClose} title={kind === "short" ? "Короткий отдых" : "Продолжительный отдых"}>
      {kind === "short" ? (
        <p className="muted">Минимум 1 час. Можно тратить Кости Хитов: каждая восстанавливает кость + модификатор ТЕЛ хитов. Кнопки «Потратить» — в блоке «Кости Хитов».</p>
      ) : (
        <p className="muted">Минимум 8 часов, не чаще раза в 24 часа. Хиты восстанавливаются полностью, возвращается половина Костей Хитов (минимум 1), все ячейки заклинаний, истощение уменьшается на 1.</p>
      )}
      <div className="faint" style={{ marginBottom: 10 }}>Восстановится: {restored.length ? restored.join(", ") : "ничего из ресурсов"}{kind === "long" ? ", хиты, ячейки заклинаний" : ""}.</div>
      {kind === "long" && c.hp.current <= 0 && (
        <div className="bad-box" style={{ marginBottom: 10 }}>При 0 хитов продолжительный отдых не даёт эффекта: нужно хотя бы 1 хит в начале отдыха. Сначала вылечитесь или стабилизируйтесь и восстановите 1 хит.</div>
      )}
      <button className="primary" style={{ width: "100%" }} disabled={kind === "long" && c.hp.current <= 0} onClick={apply}>Отдохнуть</button>
    </Modal>
  );
}

// ---------------- the turn ----------------

function TurnStrip({ c, turn, perAction }: { c: Character; turn: Turn; perAction: number }) {
  const update = useStore((s) => s.update);
  const notify = useStore((s) => s.notify);
  const withUndo = (text: string, f: (x: Character) => void) => {
    const snap = structuredClone(useStore.getState().chars[c.id]);
    update(c.id, f);
    const after = structuredClone(useStore.getState().chars[c.id]);
    notify({ text, action: { label: "Отменить", run: () => useStore.getState().update(c.id, (x) => undoChanges(x, snap, after)) } });
  };
  const slot = (eco: Economy, key: "action" | "bonus" | "reaction", label: string) => {
    const v = turn[key];
    const extra = key === "action" && (turn.extraActions ?? 0) > 0 ? ` +${turn.extraActions}` : "";
    return (
      <button
        type="button"
        className={`turn-slot ${eco}${v ? " spent" : ""}`}
        aria-label={`${label}: ${v ? `потрачено на ${v}` : "свободно"}`}
        onClick={() => v && withUndo(`${label} снова свободно`, (x) => {
          const t = turnMut(x);
          t[key] = null;
          t.spells = t.spells?.filter((s) => s.economy !== eco);
          if (key === "bonus") t.pool = null;
          if (key === "action") t.attacks = 0;
        })}
      >
        <span className="turn-ic"><EcoBadge economy={eco} small /></span>
        <span className="turn-lb">{label}{extra}</span>
        <span className="turn-v">
          {v ? spentLabel(v) : "свободно"}
          {key === "action" && v?.includes(ATTACK_ACTION) && perAction > 1 ? ` ${Math.min(turn.attacks ?? 0, perAction)}/${perAction}` : ""}
        </span>
      </button>
    );
  };
  return (
    <div className="card turn">
      <div className="head">
        <h2>{turn.outsideTurn ? "Чужой ход" : "Ваш ход"}</h2>
        <div className="row">{!turn.outsideTurn && <button className="small" onClick={() => withUndo("Ваш ход завершён. Реакция восстановится в начале нового хода.", (x) => { const t = turnMut(x); t.outsideTurn = true; t.spells = []; t.pool = null; })}>Завершить ход</button>}
        <button className="small" onClick={() => withUndo("Новый ход: действие, бонусное и реакция снова свободны", newTurn)}>Новый ход</button></div>
      </div>
      <div className="turn-slots">
        {slot("action", "action", "Действие")}
        {slot("bonus", "bonus", "Бонусное")}
        {slot("reaction", "reaction", "Реакция")}
      </div>
      {turn.pool && (
        <div className="info-box" style={{ marginTop: 8 }}>
          {turn.pool.label}: {turn.pool.left === 1 ? "остался 1 удар" : `осталось ${turn.pool.left} удара`}{turn.pool.kind === "unarmed" ? " — только безоружные удары" : ""} — бросайте в «Атаках».
        </div>
      )}
      <div className="faint" style={{ marginTop: 6 }}>Атаки и «Исп.» отмечают траты сами. Нажмите на потраченное, чтобы освободить.</div>
    </div>
  );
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
