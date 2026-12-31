import * as rules from "@garizs/dnd-core/plan";
import type { RollInput, RollPlan } from "@garizs/dnd-core/mechanic";
import { DiceEntry, DiceModeChoice } from "@garizs/dnd-ui/DiceEntry";
import { russian } from "@garizs/dnd-ui/labels";
import { UiRoot } from "@garizs/dnd-ui/Root";
import { rollDie } from "../rules/dice";
import { useStore, type PhysicalPrompt } from "../state/store";

/** Away from the table it is the sheet itself that rolls and counts. */
export const words = {
  byTable: "Кинет лист",
  diceMode: { ...russian.diceMode, table: "Кидает лист" },
  diceModeAbout: { table: "Бросает и считает", hand: "Вводишь, что выпало. Прибавки считает лист", self: "Вводишь готовый итог с прибавками" },
};

/** The same window as at the table. Until the answer is complete nothing is spent. */
export function OwnDice({ request, plan }: { request: PhysicalPrompt; plan: RollPlan }) {
  const own = useStore(s => s.ownTotals);
  const close = () => useStore.setState({ physicalPrompt: null });
  function answer(input: RollInput) {
    if (request !== useStore.getState().physicalPrompt) return;
    close();
    request.onRoll?.(input);
  }
  return <UiRoot labels={words}><DiceEntry plan={plan} mode={own ? "self" : "hand"} rules={rules} art={request.art} onSubmit={answer} onClose={close}
    onTable={() => answer({ by: "table", faces: rules.rollFaces(plan, sides => rollDie(sides)) })}/></UiRoot>;
}

/** Who rolls and who counts. The device remembers it for all its heroes. */
export function OwnDiceMode() {
  const physical = useStore(s => s.physicalDice), own = useStore(s => s.ownTotals);
  return <UiRoot className="dice-setting" labels={words}><DiceModeChoice mode={!physical ? "table" : own ? "self" : "hand"}
    onChange={mode => useStore.setState({ physicalDice: mode !== "table", ownTotals: mode === "self" })}/></UiRoot>;
}
