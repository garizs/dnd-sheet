import { createContext, type ComponentType, type ReactNode } from "react";
import type { ActCard } from "../rules/acts";
import type { AttemptType, Payment } from "../rules/attempt";
import type { RollMode } from "../rules/dice";
import type { Character } from "../rules/character";
import type { AttackInfo, Sheet } from "../rules/derive";
import type { AttackInputs, PaidDamage, PendingAttack } from "../rules/pendingAttack";
import type { RollResult } from "../state/store";

export interface WeaponContext {
  c: Character;
  sheet: Sheet;
  a: AttackInfo;
}
export interface HitContext extends WeaponContext {
  payment: Payment;
  /** Detached, editable form state shared by a roll's controls and their callbacks. */
  inputs: AttackInputs;
  saved?: PendingAttack;
  showInfo?: (card: ActCard) => void;
}
export type AttackRider = NonNullable<RollResult["riders"]>[number] & {
  /** Called only for a chosen rider. Recheck costs on the draft before paying.
   * Return a message to reject ALL changes, including the other riders. */
  apply: (draft: Character, damage: PaidDamage, picked: string[]) => string | void;
};
/** The roll stores its rider nodes once. Read uncontrolled field defaults at
 * mount time, including when a choice is deselected and selected again. */
export function RiderField({ children }: { children: () => ReactNode }) {
  return children();
}
export type Shoot = (a: AttackInfo, type?: AttemptType, thrown?: boolean, long?: boolean, label?: string) => void;
/** The combat screen owns the detail dialogs, even for attacks started from a
 * prompt that unmounts as soon as the player chooses their weapon. */
export const WeaponShoot = createContext<Shoot | null>(null);

export interface AttackProfile {
  classId: string;
  /** Grants from someone else, e.g. Valor inspiration, depend on the current
   * recipient and can apply without a level in the originating class. */
  applies?: (c: Character) => boolean;
  /** Auras and other persistent, class-specific state just below Effects. */
  Status?: ComponentType<{ c: Character; sheet: Sheet; shoot: Shoot }>;
  Header?: ComponentType<{ c: Character; sheet: Sheet }>;
  /** Compact pre-attack controls, next to the action counter. */
  Before?: ComponentType<{ c: Character; sheet: Sheet; shoot: Shoot }>;
  /** Additional selections below the weapon rows. For type "bonus" provide a bonusLabel. */
  After?: ComponentType<{ c: Character; sheet: Sheet; shoot: Shoot }>;
  Reaction?: ComponentType<{ c: Character; sheet: Sheet; shoot: Shoot }>;
  extraWeapon?: (c: Character, sheet: Sheet, uid: string) => AttackInfo | undefined;
  attemptReason?: (ctx: HitContext) => string | undefined;
  art?: (c: Character, a: AttackInfo) => string | undefined;
  sneakOptions?: (rider: NonNullable<RollResult["riders"]>[number], mode: RollMode, ctx: HitContext) => NonNullable<RollResult["riders"]>[number];
  bonusLabel?: (ctx: WeaponContext) => string | undefined;
  /** Called on the row, first attack and resume. Return a copy, never mutate the original. */
  weapon?: (ctx: WeaponContext) => AttackInfo;
  advantage?: (ctx: HitContext) => string | undefined;
  disadvantage?: (ctx: HitContext) => string | undefined;
  /** After d20 acceptance, together with the attack cost. */
  attempt?: (draft: Character, ctx: HitContext) => void;
  /** Remove default riders that this profile replaces or limits. */
  allow?: (card: ActCard, ctx: HitContext) => boolean;
  riders?: (ctx: HitContext) => AttackRider[];
  /** Called after all selected options on confirmed hit. No effects on a miss. */
  hit?: (draft: Character, damage: PaidDamage, ctx: HitContext, picked: string[]) => string | void;
  miss?: (draft: Character) => void;
  /** Physical or digital damage was rolled. Read the frozen selection in pending.last.picked. */
  damage?: (draft: Character, pending: PendingAttack, roll: RollResult) => void;
  /** end runs before resetting per-turn flags, start after resetting them. */
  end?: (draft: Character) => void;
  start?: (draft: Character) => void;
}
export function attackProfiles(c: Character): AttackProfile[] {
  const profiles = import.meta.glob<{ default: AttackProfile }>("./profiles/*.attack.tsx", { eager: true });
  return Object.values(profiles).map(m => m.default)
    .filter(p => p.applies ? p.applies(c) : c.classes.some(cl => cl.classId === p.classId));
}

export function profileWeapon(c: Character, sheet: Sheet, attack: AttackInfo): AttackInfo {
  return attackProfiles(c).reduce((a, p) => p.weapon?.({ c, sheet, a }) ?? a, attack);
}
