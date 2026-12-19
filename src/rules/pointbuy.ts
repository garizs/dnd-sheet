import type { AbilityMethod, AbilityScores } from "@garizs/dnd-core/pointbuy";
export * from "@garizs/dnd-core/pointbuy";

/** Keep each method's draft without normalizing or discarding imported/manual scores. */
export function switchAbilityDraft(drafts: Partial<Record<AbilityMethod, AbilityScores>>, from: AbilityMethod, to: AbilityMethod, base: AbilityScores) {
  return { drafts: { ...drafts, [from]: { ...base } }, base: { ...(drafts[to] ?? base) } };
}
