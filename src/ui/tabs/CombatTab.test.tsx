import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { TableProvider, type TableBridge } from "../../table/bridge";
import { enter } from "../../test/play";
import { field } from "../../test/round";
import { CombatTab } from "./CombatTab";

const draw = (bridge: TableBridge | null, c = blankCharacter()) => {
  const tab = <CombatTab c={c} sheet={derive(c)} toSheet={() => {}} />;
  return renderToStaticMarkup(bridge ? <TableProvider value={bridge}>{tab}</TableProvider> : tab);
};
const Battle = () => <main>Бой</main>;

it("gives the whole screen to the map of the table, in a fight and between fights", () => {
  for (const more of [{ fighting: true, called: true }, { called: true }, {}]) {
    const screen = draw({ seated: true, Battle, ...more });
    expect(screen).toContain('class="combat-battle"');
    expect(screen).toContain("Бой");
    expect(screen).toContain("Поверните телефон");
    expect(screen).not.toContain("hero-marks");
  }
});

it("says why the fight or a question of the table has taken the screen of an upright phone", () => {
  const words = (more: object) => draw({ seated: true, Battle, ...more }).match(/Вопрос стола|Идёт бой|Мастер собирает инициативу/g);
  expect([{}, { called: true }, { called: true, gathering: true }, { called: true, fighting: true }, { called: true, fighting: true, asked: 1 }].map(words))
    .toEqual([null, null, ["Мастер собирает инициативу"], ["Идёт бой"], ["Вопрос стола"]]);
});

/* В-45 and В-46: the former panel with «Атаки», «Умения», «Магия» is nowhere, whatever the table says. */
it("shows the hit points and the marks when there is no map, and never the attacks of the personal fight", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "warlock", level: 5, subclassId: "fiend", hpRolls: [] }];
  c.hp.current = 12;
  c.hp.temp = 7;
  for (const more of [{}, { fighting: true }, { called: true }, { fighting: true, called: true }]) {
    const screen = draw({ seated: true, ...more }, c);
    expect(screen).toContain('data-testid="hero-marks"');
    expect(screen).toContain("Хиты 12 из");
    expect(screen).toContain("+7 врем.");
    expect(screen).toContain("Запасы");
    expect(screen).not.toMatch(/combat-battle|combat-attacks|combat-abilities|battle-spells|На карту/);
    expect(screen.includes(">Отдых<")).toBe(!more.fighting);
  }
});

it("keeps the personal fight at home and after the place is closed", () => {
  for (const bridge of [null, {}, { seated: true, ended: true }]) {
    const screen = draw(bridge);
    expect(screen).toContain("personal-combat");
    expect(screen).toContain("Инициатива");
    expect(screen).not.toContain("hero-marks");
  }
});

it("Ячейки II и III открыты, I исчерпаны. Ответ на чужую атаку живёт отдельно от действия", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", level:5, subclassId:"evocation", hpRolls:[] }];
  c.spells = ["shield","burning-hands"].map(id=>({id,classId:"wizard",prepared:true}));
  c.slotsUsed[0] = 4;
  const f = field(c), me = f.world.state.actors.self!;
  const slots = () => f.menu().filter(k=>k.art==="burning-hands" && !k.reason);
  expect(slots().map(k=>k.command.slot)).toEqual([2,3]);
  expect(slots()[0]?.costs.map(p=>p.kind)).toEqual(expect.arrayContaining(["slot","action"]));
  me.turn.action = 0;
  expect(slots()).toHaveLength(0);
  const react = () => {
    const a = field(c);
    a.world.state.actors.self!.turn.action = 0;
    a.world.state.clock.current = "other";
    a.world.state.actors.other!.npc = false;
    return a.act({type:"attack",actor:"other",weapon:"unarmed-strike",targets:["self"]},q =>
      q.kind==="roll" && q.sides===20 ? 15 : undefined).questions.filter(q=>q.source==="spell:shield");
  };
  expect(react()).not.toHaveLength(0);
  c.slotsUsed[1] = 3; c.slotsUsed[2] = 2;
  expect(react()).toHaveLength(0);
});

it("Заклинание колдуна и общее поднимаются раздельно. У расовой реакции нет меню кругов", () => {
  const c = blankCharacter();
  c.raceId = "tiefling";
  c.classes = [
    { classId:"wizard", level:5, subclassId:"evocation", hpRolls:[] },
    { classId:"warlock", level:3, subclassId:"fiend", hpRolls:[] }
  ];
  c.spells = [{id:"magic-missile",classId:"wizard",prepared:true}];
  const higher = () => {
    const rows = field(c).menu();
    expect(rows.filter(k=>k.art==="hellish-rebuke")).toHaveLength(0);
    return rows.filter(k=>k.art==="magic-missile" && !k.reason && k.level!>1)
      .map(k=>k.command.pact ? "pact:"+k.level : String(k.level)).sort();
  };
  expect(higher()).toEqual(["2","3","pact:2"]);
  c.slotsUsed[1] = 3;
  expect(higher()).toEqual(["3","pact:2"]);
});

it("Две атаки за действие. Просмотр не тратит вторую и не отдаёт её в чужой ход", () => {
  const c = blankCharacter();
  c.classes = [{ classId:"fighter", level:5, subclassId:"champion", hpRolls:[] }];
  const f = field(c);
  const hit = () => f.use("strike",{weapon:"unarmed-strike",targets:["other"]});
  const menu = () => f.menu().filter(k=>!k.reason && k.command.weapon==="unarmed-strike" && k.art==="strike");
  const first = hit();
  expect(first.hero.turn).toMatchObject({action:0, attacks:1});
  const saved = structuredClone(f.world.state);
  expect(menu()).toHaveLength(1);
  expect(f.world.state).toEqual(saved);
  f.world.state.clock.current = "other";
  expect(menu()).toHaveLength(0);
  f.world.state.clock.current = "self";
  expect(hit().hero.turn).toMatchObject({action:0, attacks:0});
  expect(menu()).toHaveLength(0);
});

it("Своё сражение: одно заклинание — одна строка, у оружия и общих дел есть рисунок", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", level: 5, subclassId: "evocation", hpRolls: [] }];
  c.spells = [{ id: "magic-missile", classId: "wizard", prepared: true }];
  c.hp.current = 20;
  // Предел в 32 буквы — у стола. Дома герой с любым именем открывает «Бой».
  c.name = "Александрина Златопольская-Воронцова";
  enter(c);
  const screen = draw(null, c), rows = [...screen.matchAll(/game-row-title">([^<]*)/g)].map(m => m[1]);
  expect(rows.filter(name => name === "Волшебная стрела")).toHaveLength(1);
  expect(new Set(rows).size).toBe(rows.length);
  expect(screen).not.toContain("data-without-art");
});
