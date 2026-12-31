import { afterEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DamageBreakdown } from "@garizs/dnd-ui/EffectsPreview";
import { rollDamage } from "../ui/roll";
import { normalizeSavedState } from "./saves";
import { useStore } from "./store";

const state = useStore.getState;
const initial = state();
const roll = () => state().lastRoll!;
afterEach(() => {
  vi.restoreAllMocks();
  useStore.setState(initial);
});

it("shows both dice of one type in the dialog and saved history without using up the next d20 mode", () => {
  useStore.setState({rollMode:"advantage", physicalDice:false});
  rollDamage("Огненный снаряд",{dice:[{d:10,n:2},{d:8,n:1}],flat:3},{damageType:"fire",maxDice:true});
  expect(roll().total).toBe(31);
  expect(state().rollMode).toBe("advantage");
  const saved=normalizeSavedState(JSON.parse(JSON.stringify({chars:{},history:state().history})));
  for (const history of [false,true]) {
    const html=renderToStaticMarkup(createElement(DamageBreakdown,{roll:history?saved.history![0]:roll(),history}));
    expect(html).toContain("2к10 + 1к8 + 3");
  }
});
