import { AfterRoll as FighterResponse } from "./fighter.profile";
import { AfterRoll as ClericResponse } from "./cleric";
import { AfterRoll as DruidResponse } from "./druid";
import { AfterRoll as PaladinResponse } from "./paladin";
import { AfterRoll as WarlockResponse } from "./warlock";
import type { ComponentType } from "react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import type { RollResult } from "../../state/store";

export interface AfterRollProps {
  c: Character;
  sheet: Sheet;
  roll: RollResult;
  onBonus: (value: number, source: string) => void;
}

// A multiclass character can have more than one response to the same roll.
// Each feature checks eligibility against the current sheet before charging it.
const afterRoll: Record<string, ComponentType<AfterRollProps>> = {
  cleric: ClericResponse,
  druid: DruidResponse,
  fighter: FighterResponse,
  paladin: PaladinResponse,
  warlock: WarlockResponse,
};

export function ProfileResponses(props: AfterRollProps) {
  return <>{props.c.classes.map(({ classId }) => {
    const Response = afterRoll[classId];
    return Response && <Response key={classId} {...props} />;
  })}</>;
}
